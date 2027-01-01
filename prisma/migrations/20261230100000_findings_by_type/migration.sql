-- Findings by type: an open item is one question, in one type, from the answer that raised it. Its state is never stored; it is worked
-- out from the question's answers, the decisions recorded on it, the project's facts and the time (lib/findings/itemState.mjs).
--
-- Expand only (NFR-REL-07): every new column is nullable, and every write of the running v0.14.0 image still succeeds. Going back is
-- another matter: that image stops at a finding whose source is 'item', so once the first one is stored the way back is forward.
-- The pattern for tenant tables is that of 20261030000300_v060_03_tenant (policy, FORCE RLS, ENABLE ALWAYS triggers, grants).
--
-- Prisma sends this file as one query, because it holds function bodies, and PostgreSQL runs it as one transaction: it applies whole or
-- not at all. A lock it cannot get within 5 seconds fails the deploy.
SET lock_timeout = '5s';

-- ---------------------------------------------------------------------------------------
-- findings: the source 'item' with its type, and what a team was told from outside.
ALTER TABLE "findings"
  ADD COLUMN "type" TEXT CONSTRAINT "findings_type_check" CHECK ("type" IN ('unknown', 'concern', 'not_in_place', 'required', 'general')),
  ADD COLUMN "reportedBy" TEXT,
  ADD COLUMN "reportedBySalt" BYTEA,
  ALTER COLUMN "reportedBySalt" SET DEFAULT substring(uuid_send(gen_random_uuid()) FROM 1 FOR 6) || substring(uuid_send(gen_random_uuid()) FROM 1 FOR 6) || substring(uuid_send(gen_random_uuid()) FROM 1 FOR 4),
  ADD COLUMN "reportedHow" TEXT,
  ADD COLUMN "reportedHowSalt" BYTEA,
  ALTER COLUMN "reportedHowSalt" SET DEFAULT substring(uuid_send(gen_random_uuid()) FROM 1 FOR 6) || substring(uuid_send(gen_random_uuid()) FROM 1 FOR 6) || substring(uuid_send(gen_random_uuid()) FROM 1 FOR 4),
  ADD COLUMN "reportedOn" DATE,
  DROP CONSTRAINT "findings_source_check",
  ADD CONSTRAINT "findings_source_check" CHECK ("source" IN ('shortfall', 'team', 'area', 'item')),
  -- A finding of items has a type and an area. A problem that a check found has a finding of its own and names its question.
  ADD CONSTRAINT "findings_item_check" CHECK (("source" = 'item') = ("type" IS NOT NULL)
    AND ("source" <> 'item' OR ("riskArea" IS NOT NULL AND "decisionVersionId" IS NULL AND "title" IS NULL AND "description" IS NULL
      AND ("questionId" IS NOT NULL) = ("type" = 'concern')))),
  ADD CONSTRAINT "findings_reported_check" CHECK ("source" = 'team' OR num_nonnulls("reportedBy", "reportedHow", "reportedOn") = 0);
CREATE UNIQUE INDEX "findings_item_key" ON "findings"("orgId", "projectId", "stage", "riskArea", "type") WHERE "source" = 'item' AND "type" <> 'concern';
CREATE UNIQUE INDEX "findings_item_concern_key" ON "findings"("orgId", "projectId", "stage", "riskArea", "questionId") WHERE "source" = 'item' AND "type" = 'concern';

-- ---------------------------------------------------------------------------------------
-- finding_lines: an item, whose type, kind, rule and due point are those of the content version of the answer that raised it. A later
-- version cannot change an item by itself. A line of an area finding has none of the five.
ALTER TABLE "finding_lines"
  ADD COLUMN "type" TEXT CONSTRAINT "finding_lines_type_check" CHECK ("type" IN ('unknown', 'concern', 'not_in_place', 'required', 'general')),
  ADD COLUMN "kind" TEXT
    CONSTRAINT "finding_lines_kind_check" CHECK ("kind" IN ('examination', 'examination_without_result', 'safeguard', 'rule', 'record', 'general')),
  ADD COLUMN "ruleBehind" TEXT CONSTRAINT "finding_lines_ruleBehind_check" CHECK ("ruleBehind" IN ('exception', 'no_exception')),
  ADD COLUMN "due" TEXT CONSTRAINT "finding_lines_due_check" CHECK ("due" IN ('before_data', 'before_use', 'in_use')),
  ADD COLUMN "number" INTEGER CONSTRAINT "finding_lines_number_check" CHECK ("number" >= 1),
  ADD CONSTRAINT "finding_lines_item_check" CHECK (num_nonnulls("type", "kind", "number") IN (0, 3)
    AND ("type" IS NOT NULL OR num_nonnulls("ruleBehind", "due") = 0)
    AND ("type" IS NULL OR ("type" = 'required') = ("ruleBehind" IS NOT NULL)));
CREATE UNIQUE INDEX "finding_lines_orgId_id_key" ON "finding_lines"("orgId", "id");
-- A question stands once on an area finding, and on a finding of items once for each answer that raised it.
DROP INDEX "finding_lines_orgId_areaFindingId_questionId_key";
CREATE UNIQUE INDEX "finding_lines_area_question_key" ON "finding_lines"("orgId", "areaFindingId", "questionId") WHERE "type" IS NULL;
CREATE UNIQUE INDEX "finding_lines_orgId_areaFindingId_questionId_decisionVersio_key" ON "finding_lines"("orgId", "areaFindingId", "questionId", "decisionVersionId");
CREATE UNIQUE INDEX "finding_lines_item_number_key" ON "finding_lines"("orgId", "projectId", "questionId", "type", "number") WHERE "type" IS NOT NULL;

CREATE OR REPLACE FUNCTION finding_lines_check_refs() RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  f record;
  d record;
  rls_refuses boolean := row_security_active('public.finding_lines')
    AND NEW."orgId" IS DISTINCT FROM NULLIF(current_setting('app.current_org_id', true), '');
BEGIN
  SELECT x."source", x."projectId", x."stage", x."type", x."questionId" INTO f FROM public."findings" x
    WHERE x."orgId" = NEW."orgId" AND x."id" = NEW."areaFindingId";
  IF NOT FOUND THEN
    IF NOT rls_refuses THEN
      RAISE EXCEPTION 'finding_lines: area finding % not found', NEW."areaFindingId"
        USING ERRCODE = 'foreign_key_violation', CONSTRAINT = 'finding_lines_check_refs';
    END IF;
  ELSE
    IF f."source" IS NULL OR f."source" NOT IN ('area', 'item') THEN
      RAISE EXCEPTION 'finding_lines: finding % is not an area finding', NEW."areaFindingId"
        USING ERRCODE = 'check_violation', CONSTRAINT = 'finding_lines_check_refs';
    END IF;
    -- The type of an item is the type of its finding; a line of an area finding has none on either side.
    IF f."type" IS DISTINCT FROM NEW."type" THEN
      RAISE EXCEPTION 'finding_lines: finding % is of another type', NEW."areaFindingId"
        USING ERRCODE = 'check_violation', CONSTRAINT = 'finding_lines_check_refs';
    END IF;
    IF f."questionId" IS NOT NULL AND f."questionId" IS DISTINCT FROM NEW."questionId" THEN
      RAISE EXCEPTION 'finding_lines: finding % is about another question', NEW."areaFindingId"
        USING ERRCODE = 'check_violation', CONSTRAINT = 'finding_lines_check_refs';
    END IF;
    IF f."projectId" IS DISTINCT FROM NEW."projectId" OR f."stage" IS DISTINCT FROM NEW."stage" THEN
      RAISE EXCEPTION 'finding_lines: area finding % is of another project or stage', NEW."areaFindingId"
        USING ERRCODE = 'check_violation', CONSTRAINT = 'finding_lines_check_refs';
    END IF;
  END IF;
  SELECT x."projectId", x."stage", x."questionId", x."status" INTO d FROM public."decision_versions" x
    WHERE x."orgId" = NEW."orgId" AND x."id" = NEW."decisionVersionId";
  IF NOT FOUND THEN
    IF NOT rls_refuses THEN
      RAISE EXCEPTION 'finding_lines: decision version % not found', NEW."decisionVersionId"
        USING ERRCODE = 'foreign_key_violation', CONSTRAINT = 'finding_lines_check_refs';
    END IF;
  ELSE
    IF d."projectId" IS DISTINCT FROM NEW."projectId" OR d."stage" IS DISTINCT FROM NEW."stage"
       OR d."questionId" IS DISTINCT FROM NEW."questionId" THEN
      RAISE EXCEPTION 'finding_lines: decision version % is of another project, stage or question', NEW."decisionVersionId"
        USING ERRCODE = 'check_violation', CONSTRAINT = 'finding_lines_check_refs';
    END IF;
    -- An examination that was done can have found a problem, or too little to say.
    IF d."status" IS NULL OR (d."status" NOT IN ('partly', 'not_yet')
       AND NOT (d."status" = 'done' AND coalesce(NEW."type" IN ('concern', 'unknown'), false))) THEN
      RAISE EXCEPTION 'finding_lines: decision version % is not a Partly or Not yet save', NEW."decisionVersionId"
        USING ERRCODE = 'check_violation', CONSTRAINT = 'finding_lines_check_refs';
    END IF;
  END IF;
  RETURN NEW;
END
$$;

-- ---------------------------------------------------------------------------------------
-- decision_versions: the fifth answer, that a body with the authority waived what the question asks. It is stored as "Not yet".
ALTER TABLE "decision_versions"
  ADD COLUMN "answerCode" TEXT,
  ADD CONSTRAINT "decision_versions_answerCode_check" CHECK ("answerCode" IS NULL OR ("answerCode" = 'waived' AND coalesce("status" = 'not_yet', false)));

-- mitigation_versions: the party outside the team that has to act, and the day it was asked.
ALTER TABLE "mitigation_versions"
  ADD COLUMN "heldBy" TEXT,
  ADD COLUMN "heldBySalt" BYTEA,
  ALTER COLUMN "heldBySalt" SET DEFAULT substring(uuid_send(gen_random_uuid()) FROM 1 FOR 6) || substring(uuid_send(gen_random_uuid()) FROM 1 FOR 6) || substring(uuid_send(gen_random_uuid()) FROM 1 FOR 4),
  ADD COLUMN "askedOn" DATE;

ALTER TABLE "project_metadata"
  ADD COLUMN "dataCollectionStarted" BOOLEAN,
  -- Whether anybody has used the system or will; 'undecided' where the team has not decided.
  ADD COLUMN "useOfSystem" TEXT CONSTRAINT "project_metadata_use_check" CHECK ("useOfSystem" IN ('yes', 'nobody', 'undecided'));

-- ---------------------------------------------------------------------------------------
-- project_facts: what the project's form and its archive mark have said, one row for each change, with coded values only. Triggers
-- write it, so the image before this one writes it too, without a person.
CREATE TABLE "project_facts" (
  "id"        TEXT NOT NULL,
  "orgId"     TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "fact"      TEXT NOT NULL,
  "number"    INTEGER NOT NULL CONSTRAINT "project_facts_number_check" CHECK ("number" >= 1),
  "value"     TEXT,
  "byId"      TEXT,
  "at"        TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "project_facts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "project_facts_value_check" CHECK (CASE "fact"
    WHEN 'development_stage' THEN "value" IS NULL OR "value" IN ('concept', 'development', 'testing', 'deployed', 'retired')
    WHEN 'data_collection_started' THEN "value" IS NULL OR "value" IN ('true', 'false')
    WHEN 'uses_personal_data' THEN "value" IS NULL OR "value" IN ('true', 'false')
    WHEN 'use_of_system' THEN "value" IS NULL OR "value" IN ('yes', 'nobody', 'undecided')
    WHEN 'archived' THEN coalesce("value" IN ('true', 'false'), false)
    ELSE false END),
  -- A project without a record can be deleted, and its facts go with it, as its form does.
  CONSTRAINT "project_facts_orgId_projectId_fkey" FOREIGN KEY ("orgId", "projectId")
    REFERENCES "projects"("orgId", "id") ON DELETE CASCADE ON UPDATE RESTRICT
);
CREATE UNIQUE INDEX "project_facts_orgId_projectId_fact_number_key" ON "project_facts"("orgId", "projectId", "fact", "number");

-- One more row for a fact whose value is another one now. The row that changed is held, so two changes of one project wait for each other
-- and no two facts get one number; the unique index is the backstop.
CREATE FUNCTION project_metadata_facts() RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  o public."project_metadata";
BEGIN
  -- A new form has said nothing before.
  IF TG_OP = 'UPDATE' THEN o := OLD; END IF;
  INSERT INTO public."project_facts" ("id", "orgId", "projectId", "fact", "number", "value", "byId")
  SELECT gen_random_uuid()::text, NEW."orgId", NEW."projectId", x.fact,
    (SELECT coalesce(max(f."number"), 0) + 1 FROM public."project_facts" f WHERE f."orgId" = NEW."orgId" AND f."projectId" = NEW."projectId" AND f."fact" = x.fact),
    x.now_is, NULLIF(current_setting('app.actor_id', true), '')
  FROM (VALUES
    ('development_stage', o."developmentStage"::text, NEW."developmentStage"::text),
    ('data_collection_started', o."dataCollectionStarted"::text, NEW."dataCollectionStarted"::text),
    ('uses_personal_data', o."processesPersonalData"::text, NEW."processesPersonalData"::text),
    ('use_of_system', o."useOfSystem", NEW."useOfSystem")
  ) AS x(fact, was, now_is)
  WHERE x.was IS DISTINCT FROM x.now_is;
  RETURN NULL;
END
$$;

CREATE FUNCTION projects_archived_fact() RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public, pg_temp
AS $$
BEGIN
  IF (OLD."archivedAt" IS NULL) <> (NEW."archivedAt" IS NULL) THEN
    INSERT INTO public."project_facts" ("id", "orgId", "projectId", "fact", "number", "value", "byId")
    SELECT gen_random_uuid()::text, NEW."orgId", NEW."id", 'archived', coalesce(max(f."number"), 0) + 1,
      (NEW."archivedAt" IS NOT NULL)::text, NULLIF(current_setting('app.actor_id', true), '')
    FROM public."project_facts" f WHERE f."orgId" = NEW."orgId" AND f."projectId" = NEW."id" AND f."fact" = 'archived';
  END IF;
  RETURN NULL;
END
$$;

-- ---------------------------------------------------------------------------------------
-- item_decisions: what a person decided about an item, about a finding made before this release or raised by hand, or about a question.
CREATE TABLE "item_decisions" (
  "id"              TEXT NOT NULL,
  "orgId"           TEXT NOT NULL,
  "projectId"       TEXT NOT NULL,
  "stage"           TEXT NOT NULL
    CONSTRAINT "item_decisions_stage_check" CHECK ("stage" IN ('pre-processing', 'in-processing', 'post-processing')),
  "questionId"      TEXT,
  "itemId"          TEXT,
  "findingId"       TEXT,
  -- Within the item, the finding or the question, without gaps. The trigger gives it.
  "number"          INTEGER NOT NULL CONSTRAINT "item_decisions_number_check" CHECK ("number" >= 1),
  "kind"            TEXT NOT NULL,
  "code"            TEXT,
  "endsDecisionId"  TEXT,
  -- The answer that the person saw.
  "answerVersionId" TEXT,
  -- The number of the latest development stage then, 0 for none. The trigger gives it.
  "stageFact"       INTEGER NOT NULL DEFAULT 0,
  "bearer"          TEXT CONSTRAINT "item_decisions_bearer_check" CHECK ("bearer" IN ('project', 'other_people')),
  "covers"          TEXT CONSTRAINT "item_decisions_covers_check" CHECK ("covers" IN ('all', 'part', 'not_sure')),
  "goOn"            TEXT CONSTRAINT "item_decisions_goOn_check" CHECK ("goOn" IN ('gap_stated', 'replace', 'retire')),
  "decidedByUserId" TEXT,
  "decidedByRole"   TEXT
    CONSTRAINT "item_decisions_decidedByRole_check" CHECK ("decidedByRole" IN ('principal_investigator', 'supervisor',
      'ethics_committee', 'data_access_committee', 'institutional_dpo', 'funder', 'other')),
  "deciderRole"     "OrgRole",
  "decidedOn"       DATE,
  -- The last day it holds, and the moment after that day. None: it has no last day.
  "lastDay"         DATE,
  "endsAt"          TIMESTAMPTZ(3),
  "lookAgainOn"     DATE,
  -- Every typed text as one JSON text, exactly as sealed and erased.
  "texts"           TEXT,
  "textsSalt"       BYTEA DEFAULT substring(uuid_send(gen_random_uuid()) FROM 1 FOR 6) || substring(uuid_send(gen_random_uuid()) FROM 1 FOR 6) || substring(uuid_send(gen_random_uuid()) FROM 1 FOR 4),
  "evidenceId"      TEXT,
  "enteredById"     TEXT NOT NULL,
  "enteredByRole"   "OrgRole" NOT NULL,
  -- Only of a decision on a finding: its place among the finding's events, actions and accepted risks.
  "findingSeq"      INTEGER,
  "receivedAt"      TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "requestId"       UUID NOT NULL,
  "requestDigest"   TEXT NOT NULL,
  CONSTRAINT "item_decisions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "item_decisions_target_check" CHECK (num_nonnulls("itemId", "findingId") = 1
    OR (num_nonnulls("itemId", "findingId") = 0 AND "questionId" IS NOT NULL AND "kind" IN ('cannot_establish', 'ended'))),
  CONSTRAINT "item_decisions_item_check" CHECK ("itemId" IS NULL OR num_nonnulls("questionId", "answerVersionId") = 2),
  CONSTRAINT "item_decisions_seq_check" CHECK (("findingId" IS NOT NULL) = ("findingSeq" IS NOT NULL)),
  CONSTRAINT "item_decisions_decider_check" CHECK (num_nonnulls("decidedByUserId", "decidedByRole") <= 1),
  -- Texts by name, or NULL once erased. TEXT, not JSONB: a seal holds the digest of the stored characters.
  CONSTRAINT "item_decisions_texts_check" CHECK ("texts" IS JSON OBJECT),
  CONSTRAINT "item_decisions_end_check" CHECK (("lastDay" IS NULL) = ("endsAt" IS NULL)),
  -- Which fields each kind has, and which it must not have.
  CONSTRAINT "item_decisions_kind_check" CHECK (CASE "kind"
    WHEN 'accepted' THEN num_nonnulls("bearer", "lastDay") = 2 AND ("bearer" = 'project' OR "decidedOn" IS NOT NULL)
      AND num_nonnulls("covers", "code", "goOn", "endsDecisionId", "lookAgainOn") = 0
    WHEN 'exception' THEN num_nonnulls("itemId", "covers") = 2 AND num_nonnulls("bearer", "code", "goOn", "endsDecisionId", "lookAgainOn") = 0
    WHEN 'not_examining' THEN "itemId" IS NOT NULL AND num_nonnulls("bearer", "covers", "code", "goOn", "endsDecisionId", "lookAgainOn") = 0
    WHEN 'no_longer_applies' THEN "itemId" IS NOT NULL AND coalesce("code" IN ('not_done_any_more', 'recorded_by_mistake'), false)
      AND num_nonnulls("bearer", "covers", "goOn", "endsDecisionId", "lastDay", "lookAgainOn") = 0
    WHEN 'cannot_establish' THEN num_nonnulls("itemId", "findingId") = 0 AND "lookAgainOn" IS NOT NULL
      AND num_nonnulls("bearer", "covers", "code", "endsDecisionId", "lastDay") = 0
    WHEN 'ended' THEN "endsDecisionId" IS NOT NULL AND coalesce("code" IN ('worse', 'not_all', 'by_hand'), false)
      AND num_nonnulls("bearer", "covers", "goOn", "lastDay", "lookAgainOn", "decidedOn") = 0
    ELSE false END),
  CONSTRAINT "item_decisions_orgId_projectId_fkey" FOREIGN KEY ("orgId", "projectId")
    REFERENCES "projects"("orgId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT "item_decisions_orgId_itemId_fkey" FOREIGN KEY ("orgId", "itemId")
    REFERENCES "finding_lines"("orgId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT "item_decisions_orgId_findingId_fkey" FOREIGN KEY ("orgId", "findingId")
    REFERENCES "findings"("orgId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT "item_decisions_orgId_answerVersionId_fkey" FOREIGN KEY ("orgId", "answerVersionId")
    REFERENCES "decision_versions"("orgId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT "item_decisions_orgId_evidenceId_fkey" FOREIGN KEY ("orgId", "evidenceId")
    REFERENCES "evidence"("orgId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE UNIQUE INDEX "item_decisions_orgId_id_key" ON "item_decisions"("orgId", "id");
CREATE UNIQUE INDEX "item_decisions_orgId_requestId_key" ON "item_decisions"("orgId", "requestId");
CREATE UNIQUE INDEX "item_decisions_orgId_itemId_number_key" ON "item_decisions"("orgId", "itemId", "number");
CREATE UNIQUE INDEX "item_decisions_orgId_findingId_number_key" ON "item_decisions"("orgId", "findingId", "number");
CREATE UNIQUE INDEX "item_decisions_orgId_findingId_findingSeq_key" ON "item_decisions"("orgId", "findingId", "findingSeq");
CREATE UNIQUE INDEX "item_decisions_question_number_key" ON "item_decisions"("orgId", "projectId", "questionId", "number") WHERE "itemId" IS NULL AND "findingId" IS NULL;
-- A decision is ended once.
CREATE UNIQUE INDEX "item_decisions_orgId_endsDecisionId_key" ON "item_decisions"("orgId", "endsDecisionId");
CREATE INDEX "item_decisions_orgId_projectId_stage_idx" ON "item_decisions"("orgId", "projectId", "stage");
CREATE INDEX "item_decisions_orgId_answerVersionId_idx" ON "item_decisions"("orgId", "answerVersionId");
CREATE INDEX "item_decisions_orgId_evidenceId_idx" ON "item_decisions"("orgId", "evidenceId");
CREATE INDEX "item_decisions_lastDay_idx" ON "item_decisions"("orgId", "lastDay") WHERE "lastDay" IS NOT NULL;
ALTER TABLE "item_decisions" ADD CONSTRAINT "item_decisions_orgId_endsDecisionId_fkey" FOREIGN KEY ("orgId", "endsDecisionId")
  REFERENCES "item_decisions"("orgId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- What the CHECKs cannot see, because it stands in other rows. It reads under the writer's row-level security: another organisation's
-- item, finding, answer or decision is not found. The number and the stage are given here, so no writer can pass a wrong one.
CREATE FUNCTION item_decisions_check_insert() RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  t record;
  e record;
BEGIN
  IF current_setting('transaction_isolation') <> 'read committed' THEN
    RAISE EXCEPTION 'item_decisions: the number is given only at READ COMMITTED (this transaction is %)', current_setting('transaction_isolation')
      USING ERRCODE = 'feature_not_supported';
  END IF;
  -- Row-level security refuses the row after this trigger; the reads below would say "not found" of a row that may exist.
  IF row_security_active('public.item_decisions') AND NEW."orgId" IS DISTINCT FROM NULLIF(current_setting('app.current_org_id', true), '') THEN
    RETURN NEW;
  END IF;

  IF NEW."itemId" IS NOT NULL THEN
    SELECT x."projectId", x."stage", x."questionId", x."type", x."ruleBehind" INTO t FROM public."finding_lines" x WHERE x."orgId" = NEW."orgId" AND x."id" = NEW."itemId";
    IF NOT FOUND THEN
      RAISE EXCEPTION 'item_decisions: item % not found', NEW."itemId" USING ERRCODE = 'foreign_key_violation', CONSTRAINT = 'item_decisions_check_insert';
    END IF;
    IF t."type" IS NULL OR (t."projectId", t."stage", t."questionId") IS DISTINCT FROM (NEW."projectId", NEW."stage", NEW."questionId") THEN
      RAISE EXCEPTION 'item_decisions: % is not an item of this project, stage and question', NEW."itemId" USING ERRCODE = 'check_violation', CONSTRAINT = 'item_decisions_check_insert';
    END IF;
    IF (NEW."kind" = 'accepted' AND t."type" NOT IN ('concern', 'not_in_place', 'general'))
       OR (NEW."kind" = 'exception' AND t."ruleBehind" IS DISTINCT FROM 'exception')
       OR (NEW."kind" = 'not_examining' AND t."type" <> 'unknown') THEN
      RAISE EXCEPTION 'item_decisions: % is no decision for an item of type %', NEW."kind", t."type" USING ERRCODE = 'check_violation', CONSTRAINT = 'item_decisions_check_insert';
    END IF;
  ELSIF NEW."findingId" IS NOT NULL THEN
    SELECT x."projectId", x."stage", x."source" INTO t FROM public."findings" x WHERE x."orgId" = NEW."orgId" AND x."id" = NEW."findingId";
    IF NOT FOUND THEN
      RAISE EXCEPTION 'item_decisions: finding % not found', NEW."findingId" USING ERRCODE = 'foreign_key_violation', CONSTRAINT = 'item_decisions_check_insert';
    END IF;
    IF t."source" = 'item' OR (t."projectId", t."stage") IS DISTINCT FROM (NEW."projectId", NEW."stage") THEN
      RAISE EXCEPTION 'item_decisions: finding % is decided by its items, or is of another project or stage', NEW."findingId" USING ERRCODE = 'check_violation', CONSTRAINT = 'item_decisions_check_insert';
    END IF;
  END IF;

  IF NEW."answerVersionId" IS NOT NULL THEN
    SELECT x."projectId", x."questionId" INTO t FROM public."decision_versions" x WHERE x."orgId" = NEW."orgId" AND x."id" = NEW."answerVersionId";
    IF NOT FOUND THEN
      RAISE EXCEPTION 'item_decisions: answer % not found', NEW."answerVersionId" USING ERRCODE = 'foreign_key_violation', CONSTRAINT = 'item_decisions_check_insert';
    END IF;
    IF (t."projectId", t."questionId") IS DISTINCT FROM (NEW."projectId", NEW."questionId") THEN
      RAISE EXCEPTION 'item_decisions: answer % is of another project or question', NEW."answerVersionId" USING ERRCODE = 'check_violation', CONSTRAINT = 'item_decisions_check_insert';
    END IF;
  END IF;

  IF NEW."endsDecisionId" IS NOT NULL THEN
    SELECT x."kind", x."projectId", x."itemId", x."findingId", x."questionId" INTO e FROM public."item_decisions" x WHERE x."orgId" = NEW."orgId" AND x."id" = NEW."endsDecisionId";
    IF NOT FOUND THEN
      RAISE EXCEPTION 'item_decisions: decision % not found', NEW."endsDecisionId" USING ERRCODE = 'foreign_key_violation', CONSTRAINT = 'item_decisions_check_insert';
    END IF;
    IF e."kind" IN ('ended', 'no_longer_applies')
       OR (e."projectId", e."itemId", e."findingId", e."questionId") IS DISTINCT FROM (NEW."projectId", NEW."itemId", NEW."findingId", NEW."questionId") THEN
      RAISE EXCEPTION 'item_decisions: decision % cannot be ended, or is about something else', NEW."endsDecisionId" USING ERRCODE = 'check_violation', CONSTRAINT = 'item_decisions_check_insert';
    END IF;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('decisions:' || coalesce(NEW."itemId", NEW."findingId", NEW."projectId" || ':' || NEW."questionId"), 0));
  NEW."number" := 1 + coalesce((SELECT max(x."number") FROM public."item_decisions" x WHERE x."orgId" = NEW."orgId" AND x."projectId" = NEW."projectId"
    AND x."itemId" IS NOT DISTINCT FROM NEW."itemId" AND x."findingId" IS NOT DISTINCT FROM NEW."findingId"
    AND (num_nonnulls(NEW."itemId", NEW."findingId") = 1 OR x."questionId" = NEW."questionId")), 0);
  NEW."stageFact" := coalesce((SELECT max(f."number") FROM public."project_facts" f WHERE f."orgId" = NEW."orgId" AND f."projectId" = NEW."projectId" AND f."fact" = 'development_stage'), 0);
  RETURN NEW;
END
$$;

-- findingSeq runs over the decisions on a finding too.
CREATE OR REPLACE FUNCTION finding_seq_assign() RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  cur integer;
BEGIN
  IF current_setting('transaction_isolation') <> 'read committed' THEN
    RAISE EXCEPTION '%: findingSeq is assigned only at READ COMMITTED (this transaction is %)',
      TG_TABLE_NAME, current_setting('transaction_isolation')
      USING ERRCODE = 'feature_not_supported';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('finding:' || NEW."findingId", 0));
  SELECT coalesce(max(s), 0) INTO cur FROM (
    SELECT "findingSeq" AS s FROM public."finding_events" WHERE "orgId" = NEW."orgId" AND "findingId" = NEW."findingId"
    UNION ALL
    SELECT "findingSeq" FROM public."mitigation_versions" WHERE "orgId" = NEW."orgId" AND "findingId" = NEW."findingId"
    UNION ALL
    SELECT "findingSeq" FROM public."accepted_risks" WHERE "orgId" = NEW."orgId" AND "findingId" = NEW."findingId"
    UNION ALL
    SELECT "findingSeq" FROM public."item_decisions" WHERE "orgId" = NEW."orgId" AND "findingId" = NEW."findingId"
  ) AS x;
  IF NEW."findingSeq" IS NULL THEN
    NEW."findingSeq" := cur + 1;
  ELSIF NEW."findingSeq" <> cur + 1 THEN
    RAISE EXCEPTION USING
      ERRCODE = 'unique_violation',
      MESSAGE = format('%s: findingSeq %s of finding %s is not the next number (%s)',
                       TG_TABLE_NAME, NEW."findingSeq", NEW."findingId", cur + 1);
  END IF;
  RETURN NEW;
END
$$;

-- ---------------------------------------------------------------------------------------
-- action_confirmations: a second person says that an action was done. It changes no state.
CREATE TABLE "action_confirmations" (
  "id"              TEXT NOT NULL,
  "orgId"           TEXT NOT NULL,
  "versionId"       TEXT NOT NULL,
  "evidenceId"      TEXT,
  "confirmedById"   TEXT NOT NULL,
  "confirmedByRole" "OrgRole" NOT NULL,
  "receivedAt"      TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "requestId"       UUID NOT NULL,
  "requestDigest"   TEXT NOT NULL,
  CONSTRAINT "action_confirmations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "action_confirmations_orgId_versionId_fkey" FOREIGN KEY ("orgId", "versionId")
    REFERENCES "mitigation_versions"("orgId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT "action_confirmations_orgId_evidenceId_fkey" FOREIGN KEY ("orgId", "evidenceId")
    REFERENCES "evidence"("orgId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE UNIQUE INDEX "action_confirmations_orgId_requestId_key" ON "action_confirmations"("orgId", "requestId");
CREATE UNIQUE INDEX "action_confirmations_orgId_versionId_key" ON "action_confirmations"("orgId", "versionId");
CREATE INDEX "action_confirmations_orgId_evidenceId_idx" ON "action_confirmations"("orgId", "evidenceId");

CREATE FUNCTION action_confirmations_check_insert() RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v record;
BEGIN
  IF row_security_active('public.action_confirmations') AND NEW."orgId" IS DISTINCT FROM NULLIF(current_setting('app.current_org_id', true), '') THEN
    RETURN NEW;
  END IF;
  SELECT x."status", x."mitigationId" INTO v FROM public."mitigation_versions" x WHERE x."orgId" = NEW."orgId" AND x."id" = NEW."versionId";
  IF NOT FOUND THEN
    RAISE EXCEPTION 'action_confirmations: version % not found', NEW."versionId" USING ERRCODE = 'foreign_key_violation', CONSTRAINT = 'action_confirmations_check_insert';
  END IF;
  IF v."status" <> 'done' THEN
    RAISE EXCEPTION 'action_confirmations: version % is not done', NEW."versionId" USING ERRCODE = 'check_violation', CONSTRAINT = 'action_confirmations_check_insert';
  END IF;
  IF EXISTS (SELECT 1 FROM public."mitigation_versions" x WHERE x."orgId" = NEW."orgId" AND x."mitigationId" = v."mitigationId"
      AND (x."ownerUserId" = NEW."confirmedById" OR (x."status" = 'done' AND x."enteredById" = NEW."confirmedById"))) THEN
    RAISE EXCEPTION 'action_confirmations: the person owned the action or marked it done' USING ERRCODE = 'check_violation', CONSTRAINT = 'action_confirmations_check_insert';
  END IF;
  RETURN NEW;
END
$$;

-- ---------------------------------------------------------------------------------------
-- end_notice_log: the mail before the last day of an acceptance or an exception, reached only through systemContext, with the rules of
-- reminder_log: one success, and one row for each outcome of an attempt, so two runs cannot claim one.
CREATE TABLE "end_notice_log" (
  "id"          TEXT NOT NULL,
  "orgId"       TEXT NOT NULL,
  "projectId"   TEXT NOT NULL,
  "lastDay"     DATE NOT NULL,
  "userId"      TEXT NOT NULL,
  "attempt"     INTEGER NOT NULL CONSTRAINT "end_notice_log_attempt_check" CHECK ("attempt" >= 1),
  "outcome"     TEXT NOT NULL CONSTRAINT "end_notice_log_outcome_check" CHECK ("outcome" IN ('claimed', 'sent', 'failed', 'opted_out')),
  "failureCode" TEXT,
  "at"          TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "end_notice_log_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "end_notice_log_orgId_projectId_fkey" FOREIGN KEY ("orgId", "projectId")
    REFERENCES "projects"("orgId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE UNIQUE INDEX "end_notice_log_orgId_projectId_lastDay_userId_attempt_outco_key"
  ON "end_notice_log"("orgId", "projectId", "lastDay", "userId", "attempt", "outcome");
CREATE UNIQUE INDEX "end_notice_log_one_sent_key" ON "end_notice_log"("orgId", "projectId", "lastDay", "userId") WHERE "outcome" = 'sent';

-- ---------------------------------------------------------------------------------------
-- Row-level security, the append-only refusal, the database's clock, and the triggers above. Every trigger is ENABLE ALWAYS.
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['project_facts', 'item_decisions', 'action_confirmations', 'end_notice_log'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$CREATE POLICY "org_isolation" ON %I
      USING ("orgId" = NULLIF(current_setting('app.current_org_id', true), ''))
      WITH CHECK ("orgId" = NULLIF(current_setting('app.current_org_id', true), ''))$p$, t);
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION record_refuse_change()', t || '_refuse_row', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE TRUNCATE ON %I FOR EACH STATEMENT EXECUTE FUNCTION record_refuse_change()', t || '_refuse_truncate', t);
    EXECUTE format('ALTER TABLE %I ENABLE ALWAYS TRIGGER %I, ENABLE ALWAYS TRIGGER %I', t, t || '_refuse_row', t || '_refuse_truncate');
  END LOOP;
  FOREACH t IN ARRAY ARRAY['item_decisions', 'action_confirmations'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE INSERT ON %I FOR EACH ROW EXECUTE FUNCTION record_set_db_time(%L)', t || '_db_time', t, 'receivedAt');
    EXECUTE format('CREATE TRIGGER %I BEFORE INSERT ON %I FOR EACH ROW EXECUTE FUNCTION %I()', t || '_check_insert', t, t || '_check_insert');
    EXECUTE format('ALTER TABLE %I ENABLE ALWAYS TRIGGER %I, ENABLE ALWAYS TRIGGER %I', t, t || '_db_time', t || '_check_insert');
  END LOOP;
END $$;
-- The time of a fact is the database's too; the trigger for it comes with the next file, which writes the facts that a form holds already.
CREATE TRIGGER "end_notice_log_db_time" BEFORE INSERT ON "end_notice_log" FOR EACH ROW EXECUTE FUNCTION record_set_db_time('at');
ALTER TABLE "end_notice_log" ENABLE ALWAYS TRIGGER "end_notice_log_db_time";
CREATE TRIGGER "item_decisions_finding_seq" BEFORE INSERT ON "item_decisions"
  FOR EACH ROW WHEN (NEW."findingId" IS NOT NULL) EXECUTE FUNCTION finding_seq_assign();
ALTER TABLE "item_decisions" ENABLE ALWAYS TRIGGER "item_decisions_finding_seq";
CREATE TRIGGER "project_metadata_facts" AFTER INSERT OR UPDATE OF "developmentStage", "dataCollectionStarted", "processesPersonalData", "useOfSystem" ON "project_metadata"
  FOR EACH ROW EXECUTE FUNCTION project_metadata_facts();
ALTER TABLE "project_metadata" ENABLE ALWAYS TRIGGER "project_metadata_facts";
CREATE TRIGGER "projects_archived_fact" AFTER UPDATE OF "archivedAt" ON "projects"
  FOR EACH ROW EXECUTE FUNCTION projects_archived_fact();
ALTER TABLE "projects" ENABLE ALWAYS TRIGGER "projects_archived_fact";

-- ---------------------------------------------------------------------------------------
-- Grants. No role updates or deletes a row; the operator role clears typed texts.
GRANT SELECT, INSERT ON "project_facts", "item_decisions", "action_confirmations", "end_notice_log" TO makrai_app;
GRANT SELECT, UPDATE ("texts", "textsSalt", "requestDigest") ON "item_decisions" TO makrai_operator_fn;
GRANT SELECT, UPDATE ("requestDigest") ON "action_confirmations" TO makrai_operator_fn;
GRANT UPDATE ("reportedBy", "reportedBySalt", "reportedHow", "reportedHowSalt") ON "findings" TO makrai_operator_fn;
GRANT UPDATE ("heldBy", "heldBySalt") ON "mitigation_versions" TO makrai_operator_fn;

-- ---------------------------------------------------------------------------------------
-- Erasure (FR-REV-08): the functions keep their signature, owner and grants, and what they did before they still do. The bodies are those
-- of 20261229200000 with the texts of a decision, of a report from outside and of the party that holds an action.
CREATE OR REPLACE FUNCTION record_refuse_change() RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  pairs text[];
  has_digest boolean;
  o jsonb;
  n jsonb;
  k text;
  p text[];
  ot jsonb;
  nt jsonb;
  oe jsonb;
  ne jsonb;
  i int;
  ok boolean;
BEGIN
  -- A fact goes with its project, which the foreign key sees to (one trigger inside another), and in no other way.
  IF TG_TABLE_NAME = 'project_facts' AND TG_OP = 'DELETE' AND pg_trigger_depth() > 1 THEN
    IF NOT EXISTS (SELECT 1 FROM public."projects" x WHERE x."orgId" = OLD."orgId" AND x."id" = OLD."projectId") THEN
      RETURN OLD;
    END IF;
  END IF;
  IF current_user = 'makrai_operator_fn' AND TG_LEVEL = 'ROW' AND TG_OP IN ('UPDATE', 'DELETE') THEN
    IF TG_OP = 'DELETE' AND TG_TABLE_NAME = 'evidence_blobs' THEN
      RETURN OLD;
    END IF;

    -- The thirteen retry-keyed tables (lib/data/idempotency.ts, IdempotentTable).
    has_digest := TG_TABLE_NAME IN ('decision_versions', 'evidence', 'findings', 'finding_events',
      'mitigation_versions', 'accepted_risks', 'stage_reviews', 'seals', 'issued_documents', 'document_events',
      'request_receipts', 'item_decisions', 'action_confirmations');

    -- Each erasable column with the salt that is nulled with it ({col, col} when the
    -- column has no salt).
    pairs := CASE TG_TABLE_NAME
      WHEN 'decision_versions'   THEN ARRAY[['reason', 'reasonSalt'], ['partTexts', 'partTextsSalt']]
      WHEN 'evidence'            THEN ARRAY[['filename', 'filenameSalt'], ['url', 'urlSalt'], ['label', 'labelSalt']]
      WHEN 'findings'            THEN ARRAY[['title', 'titleSalt'], ['description', 'descriptionSalt'],
                                            ['reportedBy', 'reportedBySalt'], ['reportedHow', 'reportedHowSalt']]
      WHEN 'finding_events'      THEN ARRAY[['reason', 'reasonSalt']]
      WHEN 'mitigation_versions' THEN ARRAY[['what', 'whatSalt'], ['changeNote', 'changeNoteSalt'],
                                            ['closureNote', 'closureNoteSalt'], ['cancelReason', 'cancelReasonSalt'],
                                            ['heldBy', 'heldBySalt']]
      WHEN 'accepted_risks'      THEN ARRAY[['reason', 'reasonSalt'], ['lookAgainNote', 'lookAgainNoteSalt']]
      WHEN 'item_decisions'      THEN ARRAY[['texts', 'textsSalt']]
      WHEN 'stage_reviews'       THEN ARRAY[['preparedFor', 'preparedForSalt']]
      WHEN 'issued_documents'    THEN ARRAY[['pdf', 'pdf'], ['plainText', 'plainText']]
      WHEN 'consent_records'     THEN ARRAY[['ipAddress', 'ipAddress']]
    END;

    IF TG_OP = 'UPDATE' AND (pairs IS NOT NULL OR has_digest) THEN
      o := to_jsonb(OLD);
      n := to_jsonb(NEW);
      ok := true;

      -- Every changed column must be an erasable one, changed to null; typedFields may
      -- change only element by element, as below; "requestDigest" only to 'erased'.
      FOR k IN SELECT jsonb_object_keys(o) LOOP
        CONTINUE WHEN (o -> k) IS NOT DISTINCT FROM (n -> k);
        IF k = 'requestDigest' AND has_digest THEN
          IF jsonb_typeof(n -> k) IS DISTINCT FROM 'string' OR (n ->> k) <> 'erased' THEN
            ok := false;
          END IF;
        ELSIF k = 'typedFields' AND TG_TABLE_NAME = 'issued_documents' THEN
          ot := o -> k;
          nt := n -> k;
          IF jsonb_typeof(ot) <> 'array' OR jsonb_typeof(nt) <> 'array'
             OR jsonb_array_length(ot) <> jsonb_array_length(nt) THEN
            ok := false;
          ELSE
            FOR i IN 0 .. jsonb_array_length(ot) - 1 LOOP
              oe := ot -> i;
              ne := nt -> i;
              CONTINUE WHEN oe IS NOT DISTINCT FROM ne;
              -- Only "value" and "salt" may change, both to null, and both keys stay.
              IF jsonb_typeof(oe) <> 'object' OR jsonb_typeof(ne) <> 'object'
                 OR (oe - 'value' - 'salt') IS DISTINCT FROM (ne - 'value' - 'salt')
                 OR NOT (ne ? 'value' AND ne ? 'salt')
                 OR jsonb_typeof(ne -> 'value') <> 'null' OR jsonb_typeof(ne -> 'salt') <> 'null' THEN
                ok := false;
              END IF;
            END LOOP;
          END IF;
        ELSIF NOT EXISTS (SELECT 1 FROM unnest(pairs) AS c WHERE c = k)
              OR jsonb_typeof(n -> k) <> 'null' THEN
          ok := false;
        END IF;
        EXIT WHEN NOT ok;
      END LOOP;

      -- A text and its salt are erased together (SRS line 1306).
      IF ok AND pairs IS NOT NULL THEN
        FOREACH p SLICE 1 IN ARRAY pairs LOOP
          IF ((o -> p[1]) IS DISTINCT FROM (n -> p[1]) OR (o -> p[2]) IS DISTINCT FROM (n -> p[2]))
             AND (jsonb_typeof(n -> p[1]) <> 'null' OR jsonb_typeof(n -> p[2]) <> 'null') THEN
            ok := false;
          END IF;
        END LOOP;
      END IF;

      IF ok THEN RETURN NEW; END IF;
    END IF;
  END IF;

  RAISE EXCEPTION '% is append-only: % refused', TG_TABLE_NAME, TG_OP;
END
$$;

CREATE OR REPLACE FUNCTION erase_text_field(org_id text, target_table text, target_id text, field text,
                                 erasure_code text, instruction_reference text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  text_col  text;
  salt_col  text;
  n         bigint;
  v_text    text;
  v_salt    bytea;
  v_digest  text;
  t         text;
  prior_org text := current_setting('app.current_org_id', true);
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('makrai.erasure:' || org_id::text, 0));
  IF org_id IS NULL OR btrim(org_id) = '' THEN
    RAISE EXCEPTION 'erase_text_field: an organisation id is required';
  END IF;
  IF erasure_code IS NULL OR btrim(erasure_code) = '' OR instruction_reference IS NULL OR btrim(instruction_reference) = '' THEN
    RAISE EXCEPTION 'erase_text_field: an erasure code and an instruction reference are required';
  END IF;

  SELECT c.text_col, c.salt_col INTO text_col, salt_col
  FROM (VALUES
    ('decision_versions',   'reason',        'reason',        'reasonSalt'),
    ('decision_versions',   'partTexts',     'partTexts',     'partTextsSalt'),
    ('evidence',            'fileName',      'filename',      'filenameSalt'),
    ('evidence',            'url',           'url',           'urlSalt'),
    ('evidence',            'label',         'label',         'labelSalt'),
    ('findings',            'title',         'title',         'titleSalt'),
    ('findings',            'description',   'description',   'descriptionSalt'),
    ('findings',            'reportedBy',    'reportedBy',    'reportedBySalt'),
    ('findings',            'reportedHow',   'reportedHow',   'reportedHowSalt'),
    ('finding_events',      'reason',        'reason',        'reasonSalt'),
    ('mitigation_versions', 'what',          'what',          'whatSalt'),
    ('mitigation_versions', 'changeNote',    'changeNote',    'changeNoteSalt'),
    ('mitigation_versions', 'closureNote',   'closureNote',   'closureNoteSalt'),
    ('mitigation_versions', 'cancelReason',  'cancelReason',  'cancelReasonSalt'),
    ('mitigation_versions', 'heldBy',        'heldBy',        'heldBySalt'),
    ('item_decisions',      'texts',         'texts',         'textsSalt'),
    ('accepted_risks',      'reason',        'reason',        'reasonSalt'),
    ('accepted_risks',      'lookAgainNote', 'lookAgainNote', 'lookAgainNoteSalt'),
    ('stage_reviews',       'preparedFor',   'preparedFor',   'preparedForSalt')
  ) AS c(tbl, key, text_col, salt_col)
  WHERE c.tbl = target_table AND c.key = field;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'erase_text_field: % is not an erasable field of %', field, target_table;
  END IF;

  PERFORM set_config('app.current_org_id', org_id, true);

  EXECUTE format('SELECT count(*) FROM public.%I WHERE "orgId" = $1 AND "id" = $2', target_table)
    INTO n USING org_id, target_id;
  IF n <> 1 THEN
    RAISE EXCEPTION 'erase_text_field: % rows of % match % in organisation %; exactly one is required',
      n, target_table, target_id, org_id;
  END IF;

  EXECUTE format('SELECT %I, %I, "requestDigest" FROM public.%I WHERE "orgId" = $1 AND "id" = $2 FOR UPDATE',
                 text_col, salt_col, target_table)
    INTO v_text, v_salt, v_digest USING org_id, target_id;
  IF v_text IS NULL THEN
    RAISE EXCEPTION 'erase_text_field: %.% of % is already erased or was never written', target_table, field, target_id;
  END IF;
  IF v_salt IS NULL THEN
    RAISE EXCEPTION 'erase_text_field: %.% of % has no salt to digest with', target_table, field, target_id;
  END IF;

  EXECUTE format('UPDATE public.%I SET %I = NULL, %I = NULL WHERE "orgId" = $1 AND "id" = $2',
                 target_table, text_col, salt_col)
    USING org_id, target_id;

  INSERT INTO public."tombstones" ("id", "orgId", "targetTable", "targetId", "field", "digest", "erasureCode", "instructionReference")
  VALUES (gen_random_uuid()::text, org_id, target_table, target_id, field,
          encode(sha256(v_salt || '\x00'::bytea || convert_to(field, 'UTF8') || '\x00'::bytea
                        || convert_to(normalize(v_text, NFC), 'UTF8')), 'hex'),
          erasure_code, instruction_reference);

  UPDATE public."issued_documents" d SET "pdf" = NULL, "plainText" = NULL
  WHERE d."orgId" = org_id
    AND (d."pdf" IS NOT NULL OR d."plainText" IS NOT NULL)
    AND d."id" IN (SELECT s."documentId" FROM public."issued_document_sources" s
                   WHERE s."orgId" = org_id AND s."sourceTable" = target_table AND s."sourceId" = target_id
                     AND s."field" IN (erase_text_field.field, text_col));

  -- The request digest of every row of the same request in this organisation (rows made under
  -- derived request ids carry the same digest), replaced by 'erased'.
  IF v_digest IS NOT NULL AND v_digest <> 'erased' THEN
    FOREACH t IN ARRAY ARRAY['decision_versions', 'evidence', 'findings', 'finding_events', 'mitigation_versions',
                             'accepted_risks', 'stage_reviews', 'seals', 'issued_documents', 'document_events',
                             'request_receipts', 'item_decisions', 'action_confirmations'] LOOP
      EXECUTE format('UPDATE public.%I SET "requestDigest" = ''erased'' WHERE "orgId" = $1 AND "requestDigest" = $2', t)
        USING org_id, v_digest;
    END LOOP;
  END IF;

  PERFORM set_config('app.current_org_id', coalesce(prior_org, ''), true);
END
$$;

-- The other two erasing functions empty the digest of a request in every table that has one, so their lists get the two new tables too.
-- Nothing else of them changes.
CREATE OR REPLACE FUNCTION erase_evidence_bytes(org_id text, evidence_id text, erasure_code text, instruction_reference text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  n         bigint;
  v_digest  text;
  t         text;
  prior_org text := current_setting('app.current_org_id', true);
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('makrai.erasure:' || org_id::text, 0));
  IF org_id IS NULL OR btrim(org_id) = '' THEN
    RAISE EXCEPTION 'erase_evidence_bytes: an organisation id is required';
  END IF;
  IF erasure_code IS NULL OR btrim(erasure_code) = '' OR instruction_reference IS NULL OR btrim(instruction_reference) = '' THEN
    RAISE EXCEPTION 'erase_evidence_bytes: an erasure code and an instruction reference are required';
  END IF;

  PERFORM set_config('app.current_org_id', org_id, true);

  SELECT count(*), max(e."requestDigest") INTO n, v_digest FROM public."evidence" e WHERE e."orgId" = org_id AND e."id" = evidence_id;
  IF n <> 1 THEN
    RAISE EXCEPTION 'erase_evidence_bytes: % evidence rows match % in organisation %; exactly one is required',
      n, evidence_id, org_id;
  END IF;

  DELETE FROM public."evidence_blobs" b WHERE b."orgId" = org_id AND b."evidenceId" = evidence_id;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN
    RAISE EXCEPTION 'erase_evidence_bytes: evidence % has no bytes to erase (already erased, or a link)', evidence_id;
  END IF;

  INSERT INTO public."tombstones" ("id", "orgId", "targetTable", "targetId", "field", "digest", "erasureCode", "instructionReference")
  VALUES (gen_random_uuid()::text, org_id, 'evidence', evidence_id, NULL, NULL, erasure_code, instruction_reference);

  UPDATE public."issued_documents" d SET "pdf" = NULL, "plainText" = NULL
  WHERE d."orgId" = org_id
    AND (d."pdf" IS NOT NULL OR d."plainText" IS NOT NULL)
    AND d."id" IN (SELECT s."documentId" FROM public."issued_document_sources" s
                   WHERE s."orgId" = org_id AND s."sourceTable" = 'evidence' AND s."sourceId" = evidence_id
                     AND s."field" IS NULL);

  -- As erase_text_field: the upload request's digest, on every row of that request here.
  IF v_digest IS NOT NULL AND v_digest <> 'erased' THEN
    FOREACH t IN ARRAY ARRAY['decision_versions', 'evidence', 'findings', 'finding_events', 'mitigation_versions',
                             'accepted_risks', 'stage_reviews', 'seals', 'issued_documents', 'document_events',
                             'request_receipts', 'item_decisions', 'action_confirmations'] LOOP
      EXECUTE format('UPDATE public.%I SET "requestDigest" = ''erased'' WHERE "orgId" = $1 AND "requestDigest" = $2', t)
        USING org_id, v_digest;
    END LOOP;
  END IF;

  PERFORM set_config('app.current_org_id', coalesce(prior_org, ''), true);
END
$$;

CREATE OR REPLACE FUNCTION erase_typed_field(org_id text, document_id text, field_id text,
                                  erasure_code text, instruction_reference text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  n           bigint;
  v_project   text;
  v_type      text;
  v_fields    jsonb;
  v_digest    text;
  v_index     bigint;
  v_element   jsonb;
  v_value     text;
  v_salt      bytea;
  field_name  text;
  t           text;
  prior_org   text := current_setting('app.current_org_id', true);
BEGIN
  IF org_id IS NULL OR btrim(org_id) = '' THEN
    RAISE EXCEPTION 'erase_typed_field: an organisation id is required';
  END IF;
  IF field_id IS NULL OR btrim(field_id) = '' THEN
    RAISE EXCEPTION 'erase_typed_field: a field id is required';
  END IF;
  IF erasure_code IS NULL OR btrim(erasure_code) = '' OR instruction_reference IS NULL OR btrim(instruction_reference) = '' THEN
    RAISE EXCEPTION 'erase_typed_field: an erasure code and an instruction reference are required';
  END IF;
  field_name := 'typedFields.' || field_id;

  PERFORM set_config('app.current_org_id', org_id, true);

  SELECT count(*) INTO n FROM public."issued_documents" d WHERE d."orgId" = org_id AND d."id" = document_id;
  IF n <> 1 THEN
    RAISE EXCEPTION 'erase_typed_field: % documents match % in organisation %; exactly one is required', n, document_id, org_id;
  END IF;

  SELECT d."projectId", d."documentType", d."typedFields", d."requestDigest"
    INTO v_project, v_type, v_fields, v_digest
  FROM public."issued_documents" d WHERE d."orgId" = org_id AND d."id" = document_id
  FOR UPDATE;

  -- The one element with this field id that still holds a value: none means an unknown field id
  -- or one already erased, and two would make the erasure ambiguous.
  SELECT count(*) INTO n FROM jsonb_array_elements(v_fields) AS e(el)
  WHERE e.el ->> 'fieldId' = field_id AND jsonb_typeof(e.el -> 'value') = 'string';
  IF n <> 1 THEN
    RAISE EXCEPTION 'erase_typed_field: % typed fields % with a value in document %; exactly one is required', n, field_id, document_id;
  END IF;
  SELECT e.i - 1, e.el INTO v_index, v_element FROM jsonb_array_elements(v_fields) WITH ORDINALITY AS e(el, i)
  WHERE e.el ->> 'fieldId' = field_id AND jsonb_typeof(e.el -> 'value') = 'string';
  v_value := v_element ->> 'value';
  IF jsonb_typeof(v_element -> 'salt') IS DISTINCT FROM 'string' OR (v_element ->> 'salt') !~ '^[0-9a-f]{32}$' THEN
    RAISE EXCEPTION 'erase_typed_field: typed field % of document % has no 16-byte hex salt to digest with', field_id, document_id;
  END IF;
  v_salt := decode(v_element ->> 'salt', 'hex');

  UPDATE public."issued_documents" d
  SET "typedFields" = jsonb_set(d."typedFields", ARRAY[v_index::text], v_element || '{"value": null, "salt": null}'::jsonb),
      "pdf" = NULL, "plainText" = NULL
  WHERE d."orgId" = org_id AND d."id" = document_id;

  -- The draft holds what the team last typed; it is removed only when it is the erased text.
  UPDATE public."document_draft_fields" f SET "fieldValues" = f."fieldValues" - field_id
  WHERE f."orgId" = org_id AND f."projectId" = v_project AND f."documentType" = v_type
    AND f."fieldValues" ->> field_id = v_value;

  INSERT INTO public."tombstones" ("id", "orgId", "targetTable", "targetId", "field", "digest", "erasureCode", "instructionReference")
  VALUES (gen_random_uuid()::text, org_id, 'issued_documents', document_id, field_name,
          encode(sha256(v_salt || '\x00'::bytea || convert_to(field_name, 'UTF8') || '\x00'::bytea
                        || convert_to(normalize(v_value, NFC), 'UTF8')), 'hex'),
          erasure_code, instruction_reference);

  IF v_digest IS NOT NULL AND v_digest <> 'erased' THEN
    FOREACH t IN ARRAY ARRAY['decision_versions', 'evidence', 'findings', 'finding_events', 'mitigation_versions',
                             'accepted_risks', 'stage_reviews', 'seals', 'issued_documents', 'document_events',
                             'request_receipts', 'item_decisions', 'action_confirmations'] LOOP
      EXECUTE format('UPDATE public.%I SET "requestDigest" = ''erased'' WHERE "orgId" = $1 AND "requestDigest" = $2', t)
        USING org_id, v_digest;
    END LOOP;
  END IF;

  PERFORM set_config('app.current_org_id', coalesce(prior_org, ''), true);
END
$$;

-- The lock bound above is for this file only: Prisma runs later migrations of the same deploy on this session.
RESET lock_timeout;
