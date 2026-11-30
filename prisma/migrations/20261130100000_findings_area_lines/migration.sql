-- Findings release (content 5.3.0), design §3 and §6.1 (`Claude outputs/2026-11-29-findings-release-design.md`):
-- an area finding is a findings row with source 'area', and each question on it is a row of the new append-only
-- tenant table finding_lines. Expand only (NFR-REL-07): the running v0.12.0 image writes only 'shortfall' and 'team'
-- findings and never reads finding_lines, so every one of its writes still succeeds. Nothing is written to any row.
-- The tenant-table pattern is 20261030000300_v060_03_tenant's (policy, FORCE RLS, ENABLE ALWAYS triggers, grants).

-- ---------------------------------------------------------------------------------------
-- findings: the wider source CHECK (allow-listed in __tests__/lint/migration-expand-only.test.ts; every existing row
-- and v0.12.0 write meets it), and the shape of an area finding. Both are in one statement, so no moment exists
-- without a source CHECK. findings_area_check binds only source 'area', which no existing row has.
ALTER TABLE "findings"
  DROP CONSTRAINT "findings_source_check",
  ADD CONSTRAINT "findings_source_check" CHECK ("source" IN ('shortfall', 'team', 'area')),
  ADD CONSTRAINT "findings_area_check"
    CHECK ("source" <> 'area' OR ("riskArea" IS NOT NULL AND "questionId" IS NULL AND "decisionVersionId" IS NULL
      AND "title" IS NULL AND "description" IS NULL));

-- ---------------------------------------------------------------------------------------
-- finding_lines: one row per question on an area finding. decisionVersionId is the Partly or Not yet save that put
-- the question on the line; a question appears once per area finding. No request columns (written in the save's
-- transaction), no person named (so not in the personal export), nothing erasable (so no operator grant).
CREATE TABLE "finding_lines" (
  "id"                TEXT NOT NULL,
  "orgId"             TEXT NOT NULL,
  "projectId"         TEXT NOT NULL,
  "stage"             TEXT NOT NULL
    CONSTRAINT "finding_lines_stage_check" CHECK ("stage" IN ('pre-processing', 'in-processing', 'post-processing')),
  "areaFindingId"     TEXT NOT NULL,
  "questionId"        TEXT NOT NULL,
  "decisionVersionId" TEXT NOT NULL,
  "linkedAt"          TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "finding_lines_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "finding_lines_orgId_projectId_fkey" FOREIGN KEY ("orgId", "projectId")
    REFERENCES "projects"("orgId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT "finding_lines_orgId_areaFindingId_fkey" FOREIGN KEY ("orgId", "areaFindingId")
    REFERENCES "findings"("orgId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT "finding_lines_orgId_decisionVersionId_fkey" FOREIGN KEY ("orgId", "decisionVersionId")
    REFERENCES "decision_versions"("orgId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE UNIQUE INDEX "finding_lines_orgId_areaFindingId_questionId_key" ON "finding_lines"("orgId", "areaFindingId", "questionId");
CREATE INDEX "finding_lines_orgId_projectId_stage_idx" ON "finding_lines"("orgId", "projectId", "stage");
CREATE INDEX "finding_lines_orgId_decisionVersionId_idx" ON "finding_lines"("orgId", "decisionVersionId");

-- Integrity behind RLS (design §6.1): the area finding is an area finding of the line's project and stage, and the
-- decision version is of the line's project, stage and question. SECURITY INVOKER: it reads under the writer's RLS,
-- so it neither sees nor discloses another organisation's rows. A parent it cannot see is left to the two checks
-- that refuse it after this trigger: the org_isolation WITH CHECK (another organisation's row: PostgreSQL applies it
-- after BEFORE ROW triggers) and the composite foreign key (a missing row). Every parent is append-only, so what this
-- checks at insert cannot change afterwards.
CREATE FUNCTION finding_lines_check_refs() RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  f record;
  d record;
BEGIN
  SELECT x."source", x."projectId", x."stage" INTO f FROM public."findings" x
    WHERE x."orgId" = NEW."orgId" AND x."id" = NEW."areaFindingId";
  IF FOUND THEN
    IF f."source" <> 'area' THEN
      RAISE EXCEPTION 'finding_lines: finding % is not an area finding', NEW."areaFindingId"
        USING ERRCODE = 'check_violation';
    END IF;
    IF f."projectId" <> NEW."projectId" OR f."stage" <> NEW."stage" THEN
      RAISE EXCEPTION 'finding_lines: area finding % is of another project or stage', NEW."areaFindingId"
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  SELECT x."projectId", x."stage", x."questionId" INTO d FROM public."decision_versions" x
    WHERE x."orgId" = NEW."orgId" AND x."id" = NEW."decisionVersionId";
  IF FOUND AND (d."projectId" <> NEW."projectId" OR d."stage" <> NEW."stage" OR d."questionId" <> NEW."questionId") THEN
    RAISE EXCEPTION 'finding_lines: decision version % is of another project, stage or question', NEW."decisionVersionId"
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END
$$;

-- ---------------------------------------------------------------------------------------
-- Row-level security. The DDL event trigger already enabled and forced it (the table has "orgId"); stated here so
-- the file reads complete, with the policy on the pinned predicate and no TO clause.
ALTER TABLE "finding_lines" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "finding_lines" FORCE ROW LEVEL SECURITY;
CREATE POLICY "org_isolation" ON "finding_lines"
  USING ("orgId" = NULLIF(current_setting('app.current_org_id', true), ''))
  WITH CHECK ("orgId" = NULLIF(current_setting('app.current_org_id', true), ''));

-- ---------------------------------------------------------------------------------------
-- Triggers, every one ENABLE ALWAYS (a replica-mode session does not silence them).
CREATE TRIGGER "finding_lines_refuse_row" BEFORE UPDATE OR DELETE ON "finding_lines"
  FOR EACH ROW EXECUTE FUNCTION record_refuse_change();
CREATE TRIGGER "finding_lines_refuse_truncate" BEFORE TRUNCATE ON "finding_lines"
  FOR EACH STATEMENT EXECUTE FUNCTION record_refuse_change();
CREATE TRIGGER "finding_lines_db_time" BEFORE INSERT ON "finding_lines"
  FOR EACH ROW EXECUTE FUNCTION record_set_db_time('linkedAt');
CREATE TRIGGER "finding_lines_check_refs" BEFORE INSERT ON "finding_lines"
  FOR EACH ROW EXECUTE FUNCTION finding_lines_check_refs();
ALTER TABLE "finding_lines" ENABLE ALWAYS TRIGGER "finding_lines_refuse_row", ENABLE ALWAYS TRIGGER "finding_lines_refuse_truncate",
  ENABLE ALWAYS TRIGGER "finding_lines_db_time", ENABLE ALWAYS TRIGGER "finding_lines_check_refs";

-- ---------------------------------------------------------------------------------------
-- Grants: the app lane inserts and reads lines; no role updates or deletes them.
GRANT SELECT, INSERT ON "finding_lines" TO makrai_app;
