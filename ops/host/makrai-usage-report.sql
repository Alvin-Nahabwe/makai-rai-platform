-- Usage report (D-431): read-only. The wrapper script sends the \set lines for the variables below, then this
-- file, inside BEGIN TRANSACTION READ ONLY ... ROLLBACK. This file holds no transaction control.
--
-- Variables, each read as a quoted literal: since, until (YYYY-MM-DD, Kampala days, inclusive), facilitated
-- (comma-separated YYYY-MM-DD, may be empty), stalled_days (integer, 0 or more), salt (keyed-hash salt),
-- synthetic_project_id, synthetic_org_slug, synthetic_email (the monitor's identity; each may be empty),
-- exclude_orgs (comma-separated organisation slugs, may be empty).
--
-- Output: one line, one JSON object. Projects and organisations appear only as the first 12 hex characters of
-- sha256(salt || id). No raw id, address, name or record text is selected into the output.
--
-- Rows: projects created in the window, or with a counted save in it; each row's figures cover the project's
-- whole life up to the end of the "until" day. The funnel counts the projects created in the window.
-- Left out: organisations with deletedAt set, the synthetic organisation, organisations in exclude_orgs, the
-- synthetic project, projects created by a platform admin or the synthetic user, the saves of those users, and
-- test entries (a test_entry withdrawal and the versions it withdrew). Members leave out those users too.
-- A document withdrawn after the "until" day still counts. Archived projects stay in. The legacy assessments table is never read.

-- The guard: a decision from a content version the count table below lacks stops the run. A DO body gets no psql
-- variables and needs none. The version list must equal the count table's versions (usage-report-counts.test.ts).
DO $guard$
DECLARE
  unknown_semver text;
BEGIN
  SELECT min(f.semver) INTO unknown_semver
  FROM decision_versions d
  JOIN framework_versions f ON f.id = d."contentVersionId"
  WHERE f.semver <> ALL (ARRAY[
    -- guard list start
    '5.0.0', '5.1.0', '5.2.0', '5.2.1', '5.3.0', '5.4.0'
    -- guard list end
  ]);
  IF unknown_semver IS NOT NULL THEN
    RAISE EXCEPTION 'usage report: content version % is not in the count table', unknown_semver;
  END IF;
END
$guard$;

WITH
win AS (
  SELECT (:'since')::date AS d0,
         (:'until')::date AS d1,
         ((:'since')::date)::timestamp AT TIME ZONE 'Africa/Kampala' AS t0,
         (((:'until')::date) + 1)::timestamp AT TIME ZONE 'Africa/Kampala' AS t1,
         (:'stalled_days')::int AS stalled_days,
         COALESCE((SELECT array_agg(DISTINCT trim(x)::date ORDER BY trim(x)::date)
                   FROM unnest(string_to_array(:'facilitated', ',')) AS x WHERE trim(x) <> ''), ARRAY[]::date[]) AS facilitated
),
-- Questions per content version and stage; gated = the questions that drop out when the gate answer is "no".
-- Checked against the content files by usage-report-counts.test.ts.
counts(semver, stage, questions, gated) AS (VALUES
  -- count table start
  ('5.0.0', 'pre-processing', 22, 2), ('5.0.0', 'in-processing', 22, 0), ('5.0.0', 'post-processing', 23, 0),
  ('5.1.0', 'pre-processing', 22, 2), ('5.1.0', 'in-processing', 22, 0), ('5.1.0', 'post-processing', 23, 0),
  ('5.2.0', 'pre-processing', 22, 2), ('5.2.0', 'in-processing', 22, 0), ('5.2.0', 'post-processing', 23, 0),
  ('5.2.1', 'pre-processing', 22, 2), ('5.2.1', 'in-processing', 22, 0), ('5.2.1', 'post-processing', 23, 0),
  ('5.3.0', 'pre-processing', 22, 2), ('5.3.0', 'in-processing', 22, 0), ('5.3.0', 'post-processing', 23, 0),
  ('5.4.0', 'pre-processing', 22, 2), ('5.4.0', 'in-processing', 22, 0), ('5.4.0', 'post-processing', 23, 0)
  -- count table end
),
-- gate start
gate AS (SELECT 'Q-PP-GATE-SENSITIVE'::text AS gate_id, ARRAY['Q-PP-13', 'Q-PP-14']::text[] AS gated_ids),
-- gate end
st(stage, key, ord) AS (VALUES ('pre-processing', 'pre', 1), ('in-processing', 'in', 2), ('post-processing', 'post', 3)),
excluded_users AS (
  SELECT id FROM users
  WHERE role = 'admin' OR (nullif(:'synthetic_email', '') IS NOT NULL AND lower(email) = lower(:'synthetic_email'))
),
skip_slugs AS (
  SELECT trim(x) AS slug FROM unnest(string_to_array(:'exclude_orgs', ',')) AS x WHERE trim(x) <> ''
),
scope AS (
  SELECT p.id, p."orgId", p."archivedAt" IS NOT NULL AS archived,
         p."createdAt" AT TIME ZONE 'UTC' AS created_at,
         m."developmentStage"::text AS development_stage,
         -- applicability start
         CASE m."developmentStage"::text
           WHEN 'concept' THEN ARRAY['pre-processing']
           WHEN 'development' THEN ARRAY['pre-processing', 'in-processing']
           WHEN 'testing' THEN ARRAY['pre-processing', 'in-processing', 'post-processing']
           WHEN 'deployed' THEN ARRAY['pre-processing', 'in-processing', 'post-processing']
           WHEN 'retired' THEN ARRAY['pre-processing', 'in-processing', 'post-processing']
           ELSE ARRAY['pre-processing', 'in-processing', 'post-processing']
         END AS applies_stages
         -- applicability end
  FROM projects p
  JOIN organizations o ON o.id = p."orgId"
  LEFT JOIN project_metadata m ON m."projectId" = p.id AND m."orgId" = p."orgId"
  CROSS JOIN win w
  WHERE o."deletedAt" IS NULL
    AND o.slug IS DISTINCT FROM nullif(:'synthetic_org_slug', '')
    AND o.slug NOT IN (SELECT slug FROM skip_slugs)
    AND p.id IS DISTINCT FROM nullif(:'synthetic_project_id', '')
    AND p."createdById" NOT IN (SELECT id FROM excluded_users)
    AND (p."createdAt" AT TIME ZONE 'UTC') < w.t1
),
dec AS (
  SELECT d."projectId", d."questionId", d.stage, d."versionNumber", d.status, d."scopeAnswer", d."withdrawalCode",
         d."enteredById", d."receivedAt", f.semver,
         -- Counted: entered by a counted user, and not a test entry. A test entry is a test_entry withdrawal and every
         -- version of that question below it and above the previous withdrawal of the question: the next withdrawal
         -- after a version decides, among those saved before the end of the "until" day.
         d."enteredById" NOT IN (SELECT id FROM excluded_users)
           AND NOT COALESCE((d.status = 'withdrawn' AND d."withdrawalCode" = 'test_entry'), false)
           AND NOT COALESCE(d.status IS DISTINCT FROM 'withdrawn' AND (SELECT n."withdrawalCode" = 'test_entry'
                             FROM decision_versions n
                             WHERE n."orgId" = d."orgId" AND n."projectId" = d."projectId" AND n."questionId" = d."questionId"
                               AND n."versionNumber" > d."versionNumber" AND n.status = 'withdrawn' AND n."receivedAt" < w.t1
                             ORDER BY n."versionNumber" LIMIT 1), false) AS counted,
         COALESCE(d.status = 'withdrawn', false) AS is_withdrawal
  FROM decision_versions d
  JOIN scope s ON s.id = d."projectId" AND s."orgId" = d."orgId"
  JOIN framework_versions f ON f.id = d."contentVersionId"
  CROSS JOIN win w
  WHERE d."receivedAt" < w.t1
),
-- The current decision per question: highest versionNumber over all stages (lib/data/decisions.ts).
cur AS (
  SELECT DISTINCT ON ("projectId", "questionId") *
  FROM dec
  ORDER BY "projectId", "questionId", "versionNumber" DESC
),
-- A gate "no" that the project form contradicts removes nothing, once a version whose findings have types (5.4.0 on) is the
-- published one, as in the application (lib/question/scopeThatCounts.ts). Releasing a version ends the one before it.
gate_no AS (
  SELECT c."projectId" FROM cur c JOIN gate g ON c."questionId" = g.gate_id
  WHERE c."scopeAnswer" = 'no'
    AND NOT (EXISTS (SELECT 1 FROM project_metadata m WHERE m."projectId" = c."projectId" AND m."processesPersonalData")
             AND EXISTS (SELECT 1 FROM framework_versions v WHERE v.status = 'published'
                         AND CASE WHEN v.semver ~ '^[0-9]+[.][0-9]+[.][0-9]+$' THEN string_to_array(v.semver, '.')::int[] >= ARRAY[5, 4, 0] ELSE false END))
),
-- Answered: the current version is not a withdrawal, carries a status or a scope answer, and its author is a
-- counted user (a later version by the platform admin or the synthetic user leaves the question unanswered); a
-- question the gate "no" removes counts nowhere.
answered AS (
  SELECT c.* FROM cur c
  WHERE ((c.status IS NOT NULL AND c.status <> 'withdrawn') OR c."scopeAnswer" IS NOT NULL)
    AND c.counted
    AND NOT (c."projectId" IN (SELECT "projectId" FROM gate_no) AND c."questionId" = ANY (SELECT unnest(gated_ids) FROM gate))
),
saves AS (
  SELECT "projectId", stage, "receivedAt", "versionNumber",
         lag("receivedAt") OVER (PARTITION BY "projectId", stage ORDER BY "receivedAt", "versionNumber") AS prev_at
  FROM dec WHERE counted AND NOT is_withdrawal
),
proj_ver AS (
  SELECT s.id AS "projectId",
         COALESCE(
           (SELECT d.semver FROM dec d WHERE d."projectId" = s.id ORDER BY d."receivedAt" DESC, d."versionNumber" DESC LIMIT 1),
           (SELECT semver FROM (SELECT DISTINCT semver FROM counts) v ORDER BY string_to_array(semver, '.')::int[] DESC LIMIT 1)
         ) AS semver
  FROM scope s
),
ps AS (
  SELECT s.id AS "projectId", st.stage, st.key, st.ord,
         st.stage = ANY (s.applies_stages) AS applies,
         (SELECT count(*) FROM answered a WHERE a."projectId" = s.id AND a.stage = st.stage)::int AS answered,
         (c.questions - CASE WHEN s.id IN (SELECT "projectId" FROM gate_no) THEN c.gated ELSE 0 END)::int AS recordable,
         (SELECT min((v."receivedAt" AT TIME ZONE 'Africa/Kampala')::date) FROM saves v WHERE v."projectId" = s.id AND v.stage = st.stage) AS first_save,
         (SELECT max((v."receivedAt" AT TIME ZONE 'Africa/Kampala')::date) FROM saves v WHERE v."projectId" = s.id AND v.stage = st.stage) AS last_save,
         COALESCE((SELECT sum(extract(epoch FROM v."receivedAt" - v.prev_at) / 60.0) FROM saves v
                   WHERE v."projectId" = s.id AND v.stage = st.stage AND v."receivedAt" - v.prev_at <= interval '30 minutes'), 0) AS active_minutes
  FROM scope s
  CROSS JOIN st
  JOIN proj_ver pv ON pv."projectId" = s.id
  JOIN counts c ON c.semver = pv.semver AND c.stage = st.stage
),
ps2 AS (
  SELECT ps.*, ps.applies AND ps.recordable > 0 AND ps.answered >= ps.recordable AS complete FROM ps
),
facts AS (
  SELECT s.id, s."orgId", s.archived, s.created_at, s.development_stage,
         (s.created_at AT TIME ZONE 'Africa/Kampala')::date AS created_on,
         (SELECT count(*) FROM memberships ms WHERE ms."orgId" = s."orgId" AND ms.status = 'active'
            AND ms."userId" NOT IN (SELECT id FROM excluded_users))::int AS members,
         (SELECT count(DISTINCT v."enteredById") FROM dec v WHERE v."projectId" = s.id AND v.counted AND NOT v.is_withdrawal)::int AS savers,
         (SELECT count(*) FROM dec v WHERE v."projectId" = s.id AND v.counted AND NOT v.is_withdrawal)::int AS saves,
         (SELECT count(*) FROM dec v WHERE v."projectId" = s.id AND v.counted AND v.is_withdrawal)::int AS withdrawals,
         (SELECT count(*) FROM answered a WHERE a."projectId" = s.id)::int AS answered_total,
         (SELECT count(*) FROM answered a WHERE a."projectId" = s.id AND a.status = 'done')::int AS mix_done,
         (SELECT count(*) FROM answered a WHERE a."projectId" = s.id AND a.status = 'partly')::int AS mix_partly,
         (SELECT count(*) FROM answered a WHERE a."projectId" = s.id AND a.status = 'not_yet')::int AS mix_not_yet,
         (SELECT count(*) FROM answered a WHERE a."projectId" = s.id AND a.status = 'not_applicable')::int AS mix_not_applicable,
         (SELECT count(*) FROM answered a WHERE a."projectId" = s.id AND a."scopeAnswer" IS NOT NULL)::int AS mix_gate,
         (SELECT count(DISTINCT (v."receivedAt" AT TIME ZONE 'Africa/Kampala')::date) FROM dec v
            WHERE v."projectId" = s.id AND v.counted AND NOT v.is_withdrawal)::int AS save_days,
         (SELECT count(DISTINCT (v."receivedAt" AT TIME ZONE 'Africa/Kampala')::date) FROM dec v
            WHERE v."projectId" = s.id AND v.counted AND NOT v.is_withdrawal
              AND NOT ((v."receivedAt" AT TIME ZONE 'Africa/Kampala')::date = ANY (w.facilitated)))::int AS save_days_outside_facilitated,
         (SELECT max((v."receivedAt" AT TIME ZONE 'Africa/Kampala')::date) FROM dec v
            WHERE v."projectId" = s.id AND v.counted AND NOT v.is_withdrawal) AS last_save_day,
         EXISTS (SELECT 1 FROM dec v WHERE v."projectId" = s.id AND v.counted AND NOT v.is_withdrawal AND v."receivedAt" >= w.t0) AS saved_in_window,
         (SELECT count(*) FROM findings f WHERE f."orgId" = s."orgId" AND f."projectId" = s.id AND f."raisedAt" < w.t1)::int AS findings,
         -- The latest version of each mitigation; closed statuses are done and cancelled (MitigationStatus).
         (SELECT count(*) FROM (
            SELECT DISTINCT ON (mv."mitigationId") mv.status
            FROM mitigation_versions mv
            JOIN findings f ON f."orgId" = mv."orgId" AND f.id = mv."findingId"
            WHERE f."orgId" = s."orgId" AND f."projectId" = s.id AND mv."receivedAt" < w.t1
            ORDER BY mv."mitigationId", mv."versionNumber" DESC) latest
          WHERE latest.status NOT IN ('done', 'cancelled'))::int AS open_mitigations,
         -- Rows recorded, whether they still stand or not: accepted_risks holds those of before findings had types, item_decisions the later ones.
         ((SELECT count(*) FROM accepted_risks ar
            JOIN findings f ON f."orgId" = ar."orgId" AND f.id = ar."findingId"
            WHERE f."orgId" = s."orgId" AND f."projectId" = s.id AND ar."receivedAt" < w.t1)
          + (SELECT count(*) FROM item_decisions i
            WHERE i."orgId" = s."orgId" AND i."projectId" = s.id AND i.kind = 'accepted' AND i."receivedAt" < w.t1))::int AS accepted_risks,
         (SELECT count(*) FROM evidence e WHERE e."orgId" = s."orgId" AND e."projectId" = s.id AND e."uploadedAt" < w.t1)::int AS evidence,
         (SELECT count(*) FROM stage_reviews r WHERE r."orgId" = s."orgId" AND r."projectId" = s.id AND r."openedAt" < w.t1)::int AS reviews,
         (SELECT count(*) FROM seals sl JOIN stage_reviews r ON r."orgId" = sl."orgId" AND r.id = sl."stageReviewId"
            WHERE r."orgId" = s."orgId" AND r."projectId" = s.id AND sl."sealedAt" < w.t1)::int AS seals,
         (SELECT count(*) FROM issued_documents d
            WHERE d."orgId" = s."orgId" AND d."projectId" = s.id AND d."issuedAt" < w.t1
              AND NOT EXISTS (SELECT 1 FROM document_events de
                              WHERE de."orgId" = d."orgId" AND de."documentId" = d.id AND de.kind = 'withdrawn' AND de.at < w.t1))::int AS documents,
         s."orgId" AS org_id, w.d1, w.stalled_days, w.t0, w.t1
  FROM scope s
  CROSS JOIN win w
),
cohort AS (
  SELECT f.*,
         f.created_at >= (SELECT t0 FROM win) AS created_in_window
  FROM facts f
),
rows_ AS (
  SELECT f.*,
         greatest(f.d1 - COALESCE(f.last_save_day, f.created_on), 0) AS days_since_last_save,
         (SELECT bool_and(p.complete) FROM ps2 p WHERE p."projectId" = f.id AND p.applies) AS all_applicable_complete
  FROM cohort f
  WHERE f.created_in_window OR f.saved_in_window
),
stage_json AS (
  SELECT p."projectId",
         json_object_agg(p.key, json_build_object(
           'applies', p.applies, 'answered', p.answered, 'recordable', p.recordable, 'complete', p.complete,
           'first_save', to_char(p.first_save, 'YYYY-MM-DD'), 'last_save', to_char(p.last_save, 'YYYY-MM-DD'),
           'active_minutes', round(p.active_minutes, 1),
           'minutes_per_answered', CASE WHEN p.answered = 0 THEN NULL ELSE round(p.active_minutes / p.answered, 1) END
         ) ORDER BY p.ord) AS stages
  FROM ps2 p GROUP BY p."projectId"
),
funnel AS (
  SELECT count(*) FILTER (WHERE c.created_in_window)::int AS created,
         count(*) FILTER (WHERE c.created_in_window AND c.answered_total > 0)::int AS answered_any,
         count(*) FILTER (WHERE c.created_in_window AND c.reviews > 0)::int AS review_started,
         count(*) FILTER (WHERE c.created_in_window AND c.seals > 0)::int AS sealed,
         count(*) FILTER (WHERE c.created_in_window AND c.documents > 0)::int AS document_issued,
         COALESCE((SELECT json_object_agg(k.key, k.n ORDER BY k.ord) FROM (
            SELECT p.key, p.ord, count(*) FILTER (WHERE p.answered > 0)::int AS n
            FROM ps2 p JOIN cohort c ON c.id = p."projectId" AND c.created_in_window GROUP BY p.key, p.ord) k),
          '{"pre":0,"in":0,"post":0}'::json) AS stage_started,
         COALESCE((SELECT json_object_agg(k.key, k.n ORDER BY k.ord) FROM (
            SELECT p.key, p.ord, count(*) FILTER (WHERE p.complete)::int AS n
            FROM ps2 p JOIN cohort c ON c.id = p."projectId" AND c.created_in_window GROUP BY p.key, p.ord) k),
          '{"pre":0,"in":0,"post":0}'::json) AS stage_complete
  FROM cohort c
)
SELECT json_build_object(
  'window', (SELECT json_build_object(
      'since', to_char(d0, 'YYYY-MM-DD'), 'until', to_char(d1, 'YYYY-MM-DD'), 'timezone', 'Africa/Kampala',
      'facilitated', COALESCE((SELECT json_agg(to_char(x, 'YYYY-MM-DD') ORDER BY x) FROM unnest(facilitated) AS x), '[]'::json)) FROM win),
  'funnel', (SELECT json_build_object(
      'created', created, 'answered_any', answered_any, 'stage_started', stage_started, 'stage_complete', stage_complete,
      'review_started', review_started, 'sealed', sealed, 'document_issued', document_issued) FROM funnel),
  'projects', COALESCE((SELECT json_agg(json_build_object(
      'project', substr(encode(sha256(convert_to(:'salt' || r.id, 'UTF8')), 'hex'), 1, 12),
      'org', substr(encode(sha256(convert_to(:'salt' || r.org_id, 'UTF8')), 'hex'), 1, 12),
      'archived', r.archived,
      'created_on', to_char(r.created_on, 'YYYY-MM-DD'),
      'development_stage', r.development_stage,
      'members', r.members, 'savers', r.savers, 'saves', r.saves, 'withdrawals', r.withdrawals,
      'saves_per_answered', CASE WHEN r.answered_total = 0 THEN NULL ELSE round(r.saves::numeric / r.answered_total, 2) END,
      'status_mix', json_build_object('done', r.mix_done, 'partly', r.mix_partly, 'not_yet', r.mix_not_yet,
                                      'not_applicable', r.mix_not_applicable, 'gate', r.mix_gate),
      'stages', sj.stages,
      'save_days', r.save_days, 'save_days_outside_facilitated', r.save_days_outside_facilitated,
      'findings', r.findings, 'open_mitigations', r.open_mitigations, 'accepted_risks', r.accepted_risks,
      'evidence', r.evidence, 'reviews', r.reviews, 'seals', r.seals, 'documents', r.documents,
      'days_since_last_save', r.days_since_last_save,
      'stalled', r.days_since_last_save > r.stalled_days AND NOT COALESCE(r.all_applicable_complete, false)
    ) ORDER BY r.created_on, r.id)
    FROM rows_ r JOIN stage_json sj ON sj."projectId" = r.id), '[]'::json)
);
