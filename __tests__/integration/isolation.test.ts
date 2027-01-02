import { beforeEach, describe, expect, it } from 'vitest';
import type { OrgRole } from '@prisma/client';
import { testDb, resetDb, SEEDED_FRAMEWORK_VERSION_ID } from '../helpers/db';
import { withOrg, type OrgContext } from '../../lib/data/tenant';

// See tenant-layer.test.ts's identical helper for why this cast, not
// createOrgContext, is the right escape hatch here (Task 5, D-089).
function ctx(orgId: string, role: OrgRole): OrgContext {
  return { orgId, role } as OrgContext;
}

async function seed(slug: string) {
  const user = await testDb.user.create({
    data: { email: `${slug}@x.org`, name: slug, passwordHash: 'x' },
  });
  const org = await testDb.organization.create({ data: { name: slug, slug } });
  const project = await testDb.project.create({
    data: { orgId: org.id, name: `${slug} project`, createdById: user.id },
  });
  return { user, org, project };
}

describe('T1 — every tenant table has RLS enabled AND forced', () => {
  /**
   * The policy predicate is not decoration. Enabling RLS without creating a
   * policy denies all rows — safe, but it is the exact state the DDL event
   * trigger produces for a new tenant table, and the previous version of this
   * test could not see it: the trigger sets relrowsecurity AND
   * relforcerowsecurity to true, so both original disjuncts were satisfied and
   * T1 returned green while the table read empty for every user in every org,
   * with the trigger's RAISE NOTICE surfaced nowhere.
   *
   * It also could not see a DROPPED policy. `org_isolation` exists on seven
   * tables but only two (`projects`, `memberships`) are covered behaviourally
   * elsewhere; dropping it from `assessments` left the whole suite green while
   * every assessment read through withOrg silently returned zero rows.
   */
  it('finds no orgId table that is unprotected OR missing its org_isolation policy', async () => {
    const unprotected = await testDb.$queryRaw<{ relname: string; why: string }[]>`
      SELECT c.relname,
             CASE WHEN NOT c.relrowsecurity      THEN 'rls not enabled'
                  WHEN NOT c.relforcerowsecurity THEN 'rls not forced'
                  ELSE 'no org_isolation policy' END AS why
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind IN ('r','p','v','m')
        AND EXISTS (SELECT 1 FROM pg_attribute a
                    WHERE a.attrelid = c.oid AND a.attname = 'orgId'
                      AND a.attnum > 0 AND NOT a.attisdropped)
        AND (c.relrowsecurity = false
             OR c.relforcerowsecurity = false
             OR NOT EXISTS (SELECT 1 FROM pg_policies p
                            WHERE p.schemaname = 'public'
                              AND p.tablename = c.relname
                              AND p.policyname = 'org_isolation'))`;
    expect(unprotected).toEqual([]);
  });

  /**
   * `expect(unprotected).toEqual([])` above is also satisfied by a query that
   * matches nothing at all — an unmigrated or empty schema passes it happily.
   * This asserts the population is the one we expect, so T1 cannot be green by
   * virtue of finding no tables to check.
   */
  /**
   * Existence is not isolation. An adversarial review replaced
   * `invitations.org_isolation` with `FOR ALL USING (true) WITH CHECK (true)` —
   * every assertion above still passed, the full suite went green, and a live
   * invitation token was readable from another organization. A policy that is
   * `FOR SELECT` only, or scoped `TO` a role that is not the app role, or whose
   * predicate is simply wrong, was equally invisible.
   *
   * So assert the predicate itself. Every org_isolation policy is byte-identical
   * apart from the keyed column (`"orgId"` on the tenant tables, `id` on
   * `organizations`, which IS the tenant), which makes this cheap and exact.
   */
  it('requires every org_isolation policy to actually isolate, not merely exist', async () => {
    const policies = await testDb.$queryRaw<
      { tablename: string; cmd: string; roles: string; qual: string; with_check: string }[]
    >`
      SELECT tablename, cmd, roles::text AS roles,
             coalesce(qual, 'NULL') AS qual,
             coalesce(with_check, 'NULL') AS with_check
      FROM pg_policies
      WHERE schemaname = 'public' AND policyname = 'org_isolation'
      ORDER BY tablename`;

    // 7 through Plan 1b, +2 for Plan 1c Task 3's "evidence" and
    // "evidence_blobs" (prisma/migrations/20260808140048_evidence_tables) —
    // updated here because this count is a deliberate hardcoded tripwire
    // (see the test below), not a generated one; leaving it at 7 would have
    // silently stopped checking either new policy's predicate. v0.6.0 steps 2 and 3
    // (migrations 20261030000200_v060_02_identity: organization_agreements;
    // 20261030000300_v060_03_tenant: 18 tables) add one org_isolation each: 28
    // (00-contract.md revocation table, round 12, R12-6). The findings release adds finding_lines
    // (20261130100000_findings_area_lines; design §6.1): 29. Findings by type add four
    // (20261230100000_findings_by_type): 33.
    expect(policies).toHaveLength(33);
    const guc = `NULLIF(current_setting('app.current_org_id'::text, true), ''::text)`;
    for (const p of policies) {
      const column = p.tablename === 'organizations' ? 'id' : '"orgId"';
      const expected = `(${column} = ${guc})`;
      expect(`${p.tablename}:${p.cmd}`).toBe(`${p.tablename}:ALL`);
      expect(`${p.tablename}:${p.roles}`).toBe(`${p.tablename}:{public}`);
      expect(`${p.tablename}:${p.qual}`).toBe(`${p.tablename}:${expected}`);
      expect(`${p.tablename}:${p.with_check}`).toBe(`${p.tablename}:${expected}`);
    }
  });

  it('NFR-SEC-01: protects exactly the 32 orgId-bearing tables, so T1 cannot pass vacuously', async () => {
    const rows = await testDb.$queryRaw<{ relname: string }[]>`
      SELECT c.relname
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind IN ('r','p','v','m')
        AND EXISTS (SELECT 1 FROM pg_attribute a
                    WHERE a.attrelid = c.oid AND a.attname = 'orgId'
                      AND a.attnum > 0 AND NOT a.attisdropped)
      ORDER BY 1`;
    // 'evidence' and 'evidence_blobs' added by Plan 1c Task 3
    // (prisma/migrations/20260808140048_evidence_tables) — a hand-updated
    // snapshot on purpose (see the class comment above this describe block),
    // not something to make dynamic: its whole job is to force whoever adds
    // the next orgId-bearing table to touch this line consciously. The v0.6.0
    // tables (steps 2 and 3, 00-contract.md revocation table, R12-6) make 27; the findings release's
    // finding_lines (20261130100000_findings_area_lines) makes 28; findings by type (20261230100000_findings_by_type) make 32.
    expect(rows.map((r) => r.relname)).toEqual([
      'accepted_risks',
      'action_confirmations',
      'assessments',
      'decision_evidence',
      'decision_versions',
      'document_draft_fields',
      'document_events',
      'end_notice_log',
      'evidence',
      'evidence_blobs',
      'finding_events',
      'finding_lines',
      'findings',
      'invitations',
      'issued_document_seals',
      'issued_document_sources',
      'issued_documents',
      'item_decisions',
      'memberships',
      'mitigation_evidence',
      'mitigation_versions',
      'organisation_events',
      'organization_agreements',
      'project_facts',
      'project_metadata',
      'projects',
      'remediation_items',
      'reminder_log',
      'request_receipts',
      'seals',
      'stage_reviews',
      'tombstones',
    ]);
  });

  /**
   * organizations is invisible to the query above and always will be: it has no
   * orgId column because it IS the tenant. Task 5 protected it with a policy
   * keyed on "id" (closing D-062) and named this test as the carried-forward
   * obligation. Without it, dropping that policy leaves the whole suite green.
   */
  it('protects organizations, which no orgId enumeration can ever reach', async () => {
    const [row] = await testDb.$queryRaw<
      { relrowsecurity: boolean; relforcerowsecurity: boolean }[]
    >`
      SELECT c.relrowsecurity, c.relforcerowsecurity
      FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relname = 'organizations'`;
    expect(row.relrowsecurity).toBe(true);
    expect(row.relforcerowsecurity).toBe(true);

    // ADR-0009 adds the identity lane's policy beside org_isolation. Pinned as the
    // whole set, name -> roles, so a third policy, or identity_lane widened to
    // PUBLIC, fails here.
    const policies = await testDb.$queryRaw<{ policyname: string; roles: string }[]>`
      SELECT policyname::text AS policyname, roles::text AS roles FROM pg_policies
      WHERE schemaname = 'public' AND tablename = 'organizations'`;
    expect(Object.fromEntries(policies.map((p) => [p.policyname, p.roles]))).toEqual({
      org_isolation: '{public}',
      identity_lane: '{makrai_identity}',
    });
  });

  /**
   * ADR-0009's trade-off, held exactly: `identity_lane` is `USING (true) WITH CHECK
   * (true)` — the shape the adversarial review above used to break isolation — and is
   * safe only because it is scoped TO makrai_identity, on the three tables that role's
   * pre-organisation lookups need. v0.6.0 adds a fourth, organization_agreements, for
   * SELECT only (no WITH CHECK): the definers write it, the identity lane only reads it
   * (00-contract.md, OrganisationAgreement row and revocation table, R12-6). Any other
   * role, table, command or predicate fails here.
   */
  it('NFR-SEC-01: scopes identity_lane to makrai_identity on organizations, memberships and invitations, and on organization_agreements for SELECT only', async () => {
    const rows = await testDb.$queryRaw<
      { tablename: string; cmd: string; roles: string; qual: string; with_check: string; permissive: string }[]
    >`
      SELECT tablename::text AS tablename, cmd, roles::text AS roles, permissive,
             coalesce(qual, 'NULL') AS qual, coalesce(with_check, 'NULL') AS with_check
      FROM pg_policies WHERE schemaname = 'public' AND policyname = 'identity_lane'
      ORDER BY tablename`;
    const all = { cmd: 'ALL', roles: '{makrai_identity}', permissive: 'PERMISSIVE', qual: 'true', with_check: 'true' };
    expect(rows).toEqual([
      { tablename: 'invitations', ...all },
      { tablename: 'memberships', ...all },
      { tablename: 'organization_agreements', ...all, cmd: 'SELECT', with_check: 'NULL' },
      { tablename: 'organizations', ...all },
    ]);
  });

  /**
   * T1 above is a snapshot of tables that exist NOW. The event trigger is what
   * protects tables created LATER, and nothing else in this suite would notice
   * if it were dropped. All three tags are load-bearing: CREATE TABLE AS and
   * SELECT INTO raise different command_tags from CREATE TABLE, and a trigger
   * bound to only the first lets a tenant table ship with RLS silently off.
   *
   * evtenabled is pinned too, and is an addition to the plan's Step 1 code:
   * `ALTER EVENT TRIGGER ... DISABLE` leaves the pg_event_trigger row (and its
   * tags) fully intact while the guard stops firing, so existence + tags alone
   * is a check that passes while the thing it guards is off. evtenabled is
   * cast to text because it is Postgres's internal "char" type.
   */
  /**
   * A VIEW over a tenant table bypassed RLS completely, and every control on
   * this branch missed it. The table guard filters `object_type = 'table'`, so
   * `CREATE VIEW` skipped it; `ALTER DEFAULT PRIVILEGES ... ON TABLES` covers
   * views, so `makrai_app` was auto-granted; and because the view is owned by
   * the superuser and `security_invoker` defaults to false, the base table's RLS
   * was evaluated with the OWNER's rights. Verified before the fix: as
   * `makrai_app` with no org context, `SELECT count(*) FROM projects` returned 0
   * while the same query through a view returned 2 rows across two orgs —
   * inverting the fail-closed property the whole architecture rests on.
   */
  it('refuses a view that would run with its owner rights, and permits a safe one', async () => {
    await expect(
      testDb.$executeRawUnsafe('CREATE VIEW zz_unsafe AS SELECT id FROM projects'),
    ).rejects.toThrow(/security_invoker/);

    await testDb.$executeRawUnsafe(
      'CREATE VIEW zz_safe WITH (security_invoker = true) AS SELECT id FROM projects',
    );
    const [{ ok }] = await testDb.$queryRaw<{ ok: boolean }[]>`
      SELECT 'security_invoker=true' = ANY(reloptions) AS ok
      FROM pg_class WHERE relname = 'zz_safe'`;
    expect(ok).toBe(true);
    await testDb.$executeRawUnsafe('DROP VIEW zz_safe');
  });

  it('no longer auto-grants makrai_app rights on relations nobody reviewed', async () => {
    const [{ has_default }] = await testDb.$queryRaw<{ has_default: boolean }[]>`
      SELECT EXISTS (
        SELECT 1 FROM pg_default_acl d
        JOIN pg_namespace n ON n.oid = d.defaclnamespace
        WHERE n.nspname = 'public' AND d.defaclobjtype = 'r'
          AND array_to_string(d.defaclacl, ',') LIKE '%makrai_app%'
      ) AS has_default`;
    expect(has_default).toBe(false);
  });

  it('keeps the DDL guard installed and enabled, for all three table-creating tags', async () => {
    const [trg] = await testDb.$queryRaw<
      { evtname: string; evtenabled: string; evttags: string[] }[]
    >`
      SELECT evtname, evtenabled::text AS evtenabled, evttags FROM pg_event_trigger
      WHERE evtname = 'trg_enforce_rls_on_tenant_tables'`;
    expect(trg).toBeDefined();
    expect(trg.evtenabled).toBe('O');
    expect([...trg.evttags].sort()).toEqual(['CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO']);
  });
});

describe('T2 — RLS fails closed', () => {
  beforeEach(resetDb);
  it('returns zero rows, without throwing, when no org context is set', async () => {
    const a = await seed('t2-fc');
    expect(a.project.id).toBeTruthy();
    const { appClient } = await import('../../lib/data/tenant');
    const rows = await appClient.project.findMany();   // no withOrg wrapper
    expect(rows).toEqual([]);
  });
});

describe('isolation through withOrg, end to end', () => {
  beforeEach(resetDb);

  it('sees only the active org', async () => {
    const a = await seed('iso-a');
    await seed('iso-b');
    const rows = await withOrg(ctx(a.org.id, 'admin'), (tx) => tx.project.findMany());
    expect(rows).toHaveLength(1);
    expect(rows[0].name).toBe('iso-a project');
  });

  it('cannot read another org even by primary key', async () => {
    const a = await seed('iso-c');
    const b = await seed('iso-d');
    const found = await withOrg(ctx(a.org.id, 'admin'),
      (tx) => tx.project.findUnique({ where: { id: b.project.id } }));
    expect(found).toBeNull();
  });

  it('refuses a cross-org write via WITH CHECK', async () => {
    const a = await seed('iso-e');
    const b = await seed('iso-f');
    await expect(
      withOrg(ctx(a.org.id, 'admin'), (tx) =>
        tx.project.create({
          data: { orgId: b.org.id, name: 'smuggled', createdById: a.user.id },
        })),
    ).rejects.toThrow(/row-level security/i);
  });

  it('hides a membership belonging to another org', async () => {
    const a = await seed('iso-g');
    const b = await seed('iso-h');
    await testDb.membership.create({ data: { orgId: a.org.id, userId: a.user.id, role: 'owner' } });
    await testDb.membership.create({ data: { orgId: b.org.id, userId: a.user.id, role: 'viewer' } });
    const rows = await withOrg(ctx(a.org.id, 'admin'),
      (tx) => tx.membership.findMany({ where: { userId: a.user.id } }));
    expect(rows).toHaveLength(1);
    expect(rows[0].orgId).toBe(a.org.id);
  });

  /**
   * The behavioural half of D-062's closure. Before Task 5, organizations had no
   * policy, so this query returned every organization on the platform.
   */
  it('shows only the active organization, not every tenant on the platform', async () => {
    const a = await seed('iso-i');
    await seed('iso-j');
    const orgs = await withOrg(ctx(a.org.id, 'admin'),
      (tx) => tx.organization.findMany());
    expect(orgs).toHaveLength(1);
    expect(orgs[0].id).toBe(a.org.id);
  });

  /**
   * The identity lane reads every invitation (ADR-0009's trade-off). The app lane must
   * not: its policy is still org_isolation alone, because identity_lane is TO
   * makrai_identity. With the two side by side, this is the check that they did not
   * merge for makrai_app.
   */
  it('hides an invitation belonging to another org', async () => {
    const a = await seed('iso-k');
    const b = await seed('iso-l');
    for (const [org, user, n] of [[a.org, a.user, 'a'], [b.org, b.user, 'b']] as const) {
      await testDb.invitation.create({
        data: {
          orgId: org.id, email: `invitee-${n}@x.org`, role: 'viewer',
          tokenHash: n.repeat(64), invitedById: user.id, // 'a'/'b' are hex digits
          expiresAt: new Date(Date.now() + 86_400_000),
        },
      });
    }
    const rows = await withOrg(ctx(a.org.id, 'admin'), (tx) => tx.invitation.findMany());
    expect(rows.map((r) => r.orgId)).toEqual([a.org.id]);
  });
});

describe('T4 — composite same-org FK blocks cross-tenant references', () => {
  beforeEach(resetDb);
  it('refuses a remediation item attached to another org assessment', async () => {
    const a = await seed('t4-a');
    const b = await seed('t4-b');
    const asmt = await testDb.assessment.create({
      data: {
        orgId: b.org.id,
        projectId: b.project.id,
        userId: b.user.id,
        frameworkVersionId: SEEDED_FRAMEWORK_VERSION_ID,
        engineState: {},
      },
    });
    await expect(
      testDb.remediationItem.create({
        data: { orgId: a.org.id, assessmentId: asmt.id, areaId: 'PO-03',
                areaName: 'Accountability', tier: 'gap', description: 'cross-tenant' },
      }),
    ).rejects.toThrow(/foreign key/i);
  });
});

it("Home's next step (plan 1B Task 9, slice 3): lastSavedBy and loadNextStep under ctx A return no row or name of B when B holds the newer save", async () => {
  // U is an assessor of A and of B and saves in B after A. Imports are local so the cases above keep theirs unchanged.
  await resetDb();
  const { useFixtureContent } = await import('../helpers/content');
  const { addDecision, addProject, buildOrg } = await import('../helpers/recordFixture');
  const { lastSavedBy } = await import('../../lib/home/queries');
  const { loadNextStep } = await import('../../lib/home/load');
  const cv = (await useFixtureContent('0.0.1-fixture')).contentVersionId;
  const a = await buildOrg({ label: 'iso-home-a' });
  const b = await buildOrg({ label: 'iso-home-b' });
  const u = a.members.assessor;
  await testDb.membership.create({ data: { orgId: b.org.id, userId: u.userId, role: 'assessor' } });
  const asUInB = { ...b, members: { ...b.members, assessor: { ...u, orgId: b.org.id, orgSlug: b.org.slug } } };
  const pa = await addProject(a, { name: 'Home isolation project of A' });
  const pb = await addProject(b, { name: 'Home isolation project of B' });
  const namesB = (value: unknown) => [pb.id, 'Home isolation project of B', b.org.id].some((s) => JSON.stringify(value).includes(s));

  // Saves only in B: under ctx A there is no last save, and the next step stays in A.
  await addDecision(asUInB, pb.id, { stage: 'pre-processing', questionId: 'Q-PP-05', contentVersionId: cv, status: 'done' });
  expect(await lastSavedBy(ctx(a.org.id, 'assessor'), u.userId)).toBeNull();
  const onlyB = await loadNextStep(ctx(a.org.id, 'assessor'), u.userId);
  expect(onlyB).toMatchObject({ projectId: pa.id, rule: 'first-open', lastSavedOn: null });
  expect(namesB(onlyB)).toBe(false);

  // A save in A, then a newer one in B: under ctx A, A's row and A's project only.
  await addDecision(a, pa.id, { stage: 'pre-processing', questionId: 'Q-PP-01', contentVersionId: cv, status: 'done' });
  await addDecision(asUInB, pb.id, { stage: 'pre-processing', questionId: 'Q-PP-06', contentVersionId: cv, status: 'done' });
  const saved = await lastSavedBy(ctx(a.org.id, 'assessor'), u.userId);
  const next = await loadNextStep(ctx(a.org.id, 'assessor'), u.userId);
  expect(saved).toMatchObject({ projectId: pa.id, questionId: 'Q-PP-01' });
  expect(next).toMatchObject({ projectId: pa.id, projectName: 'Home isolation project of A' });
  expect(namesB(saved)).toBe(false);
  expect(namesB(next)).toBe(false);
});

it("The project page's primary action (plan 1C C11, cut): under ctx A for B's project, lastSavedIn is null and loadContinueTarget gives the start target of an empty project, with no id of B's", async () => {
  await resetDb();
  const { useFixtureContent } = await import('../helpers/content');
  const { addDecision, addProject, buildOrg } = await import('../helpers/recordFixture');
  const { lastSavedIn } = await import('../../lib/home/queries');
  const { loadContinueTarget } = await import('../../lib/home/load');
  const cv = (await useFixtureContent('0.0.1-fixture')).contentVersionId;
  const a = await buildOrg({ label: 'iso-cont-a' });
  const b = await buildOrg({ label: 'iso-cont-b' });
  const u = a.members.assessor;
  await testDb.membership.create({ data: { orgId: b.org.id, userId: u.userId, role: 'assessor' } });
  const asUInB = { ...b, members: { ...b.members, assessor: { ...u, orgId: b.org.id, orgSlug: b.org.slug } } };
  const pb = await addProject(b, { name: 'Continue isolation project of B' });
  await addDecision(asUInB, pb.id, { stage: 'in-processing', questionId: 'Q-IP-01', contentVersionId: cv, status: 'done' });
  // Under B the person's save is found: the row exists, so A's null below is the policy's doing.
  expect(await lastSavedIn(ctx(b.org.id, 'assessor'), pb.id, u.userId)).toEqual({ stage: 'in-processing', questionId: 'Q-IP-01' });
  expect(await lastSavedIn(ctx(a.org.id, 'assessor'), pb.id, u.userId)).toBeNull();
  // Under B the person's save decides the target; under A, B's project is indistinguishable from one that does not exist.
  expect(await loadContinueTarget(ctx(b.org.id, 'assessor'), u.userId, { id: pb.id, archived: false })).toMatchObject({ stage: 'in-processing', label: 'continue' });
  const target = await loadContinueTarget(ctx(a.org.id, 'assessor'), u.userId, { id: pb.id, archived: false });
  expect(target).toEqual(await loadContinueTarget(ctx(a.org.id, 'assessor'), u.userId, { id: 'no-such-project', archived: false }));
  expect(target?.label).toBe('start');
  expect(JSON.stringify(target ?? null)).not.toContain(pb.id);
  expect(JSON.stringify(target ?? null)).not.toContain(b.org.id);
});

it("Home's changes and loader (plan 1B Task 9): changesSince and loadHome under ctx A return no row, id or name of B, whose changes are newer", async () => {
  // U is an assessor of A and of B. B holds newer changes, by U and by a member of B only. Imports are local so the cases
  // above keep theirs unchanged.
  await resetDb();
  const { useFixtureContent } = await import('../helpers/content');
  const { addDecision, addFinding, addProject, addSealRow, addStageReview, buildOrg } = await import('../helpers/recordFixture');
  const { changesSince } = await import('../../lib/home/queries');
  const { loadHome } = await import('../../lib/home/load');
  const cv = (await useFixtureContent('0.0.1-fixture')).contentVersionId;
  const a = await buildOrg({ label: 'iso-chg-a' });
  const b = await buildOrg({ label: 'iso-chg-b' });
  const u = a.members.assessor;
  await testDb.membership.create({ data: { orgId: b.org.id, userId: u.userId, role: 'assessor' } });
  const asUInB = { ...b, members: { ...b.members, assessor: { ...u, orgId: b.org.id, orgSlug: b.org.slug } } };
  const pa = await addProject(a, { name: 'Changes isolation project of A' });
  const pb = await addProject(b, { name: 'Changes isolation project of B' });
  const since = new Date(Date.now() - 60_000);
  await addDecision(a, pa.id, { stage: 'pre-processing', questionId: 'Q-PP-01', contentVersionId: cv, status: 'done', by: 'owner' });
  await addDecision(asUInB, pb.id, { stage: 'pre-processing', questionId: 'Q-PP-02', contentVersionId: cv, status: 'done' });
  await addDecision(b, pb.id, { stage: 'in-processing', questionId: 'Q-IP-01', contentVersionId: cv, status: 'done', by: 'owner' });
  await addFinding(b, pb.id, { stage: 'pre-processing', source: 'team', by: 'reviewer' });
  await addSealRow(b, (await addStageReview(b, pb.id, { stage: 'pre-processing' })).id);
  const namesB = (value: unknown) => [pb.id, 'Changes isolation project of B', b.org.id, b.members.owner.userId, b.members.owner.name,
    b.members.reviewer.userId, b.members.reviewer.name].some((s) => JSON.stringify(value).includes(s));

  // Under B, B's changes are found: the rows exist, so A's answers below are the policy's doing.
  const inB = await changesSince(ctx(b.org.id, 'viewer'), { since, excludeUserId: null, limitGroups: 10 });
  expect(inB.groups.map((g) => g.kind).sort()).toEqual(['decisions', 'decisions', 'finding', 'seal']);
  const inA = await changesSince(ctx(a.org.id, 'viewer'), { since, excludeUserId: null, limitGroups: 10 });
  expect(inA.groups.map((g) => [g.projectId, g.who?.userId])).toEqual([[pa.id, a.members.owner.userId]]);
  expect(namesB(inA)).toBe(false);
  for (const role of ['owner', 'admin', 'assessor', 'reviewer', 'viewer'] as const) {
    const userId = role === 'assessor' ? u.userId : a.members[role].userId;
    const data = await loadHome(ctx(a.org.id, role), { userId, name: 'Reader' }, { orgSlug: a.org.slug, welcome: false, today: '2026-11-15', now: new Date() });
    expect(namesB(data), role).toBe(false);
  }
});
