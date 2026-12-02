-- Findings release (content 5.3.0), design §3 and §6.1 (`Claude outputs/2026-11-29-findings-release-design.md`):
-- an area finding is a findings row with source 'area', and each question on it is a row of the new append-only
-- tenant table finding_lines. Expand only (NFR-REL-07): the running v0.12.0 image writes only 'shortfall' and 'team'
-- findings and never reads finding_lines, so every one of its writes still succeeds. Nothing is written to any row.
-- The tenant-table pattern is 20261030000300_v060_03_tenant's (policy, FORCE RLS, ENABLE ALWAYS triggers, grants).

-- v0.12.0 keeps serving while this runs. A lock this file cannot get within 5 seconds fails the deploy, which can be
-- retried, instead of queueing every findings read and write behind a waiting ACCESS EXCLUSIVE request. Prisma 7.10.1
-- sends this file to PostgreSQL as one query, because it holds a function body, and PostgreSQL runs one query as one
-- implicit transaction. So the file applies all or nothing, and this SET holds for every statement below. Rehearsed on
-- 2 December 2026 with a failure forced at the function, at the grant and by a lock timeout: each left nothing applied.
SET lock_timeout = '5s';

-- ---------------------------------------------------------------------------------------
-- findings: the wider source CHECK (allow-listed in __tests__/lint/migration-expand-only.test.ts; every existing row
-- and v0.12.0 write meets it), and the shape of an area finding (allow-listed too: it binds only source 'area', which
-- no existing row has). The DROP and the two ADDs are one statement, so no moment exists without a source CHECK. The
-- ALTER takes ACCESS EXCLUSIVE on findings, and the file is one transaction, so that lock is held until the whole file
-- commits or fails, and the VALIDATEs scan the table under it. Every findings read and write waits for that time: 26 ms
-- at pilot size in the rehearsal. While the file waits for a lock on another table (the foreign keys below take one on
-- projects and on decision_versions), findings reads and writes wait with it, up to lock_timeout for each such lock; a
-- read of findings waited about 4 seconds in the rehearsal. Adding the CHECKs NOT VALID and validating them after no
-- longer shortens the lock; each VALIDATE still checks every existing row.
ALTER TABLE "findings"
  DROP CONSTRAINT "findings_source_check",
  ADD CONSTRAINT "findings_source_check" CHECK ("source" IN ('shortfall', 'team', 'area')) NOT VALID,
  ADD CONSTRAINT "findings_area_check"
    CHECK ("source" <> 'area' OR ("riskArea" IS NOT NULL AND "questionId" IS NULL AND "decisionVersionId" IS NULL
      AND "title" IS NULL AND "description" IS NULL)) NOT VALID;
ALTER TABLE "findings" VALIDATE CONSTRAINT "findings_source_check";
ALTER TABLE "findings" VALIDATE CONSTRAINT "findings_area_check";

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
-- decision version is a Partly or Not yet save of the line's project, stage and question. SECURITY INVOKER: it reads
-- under the writer's RLS, so it neither sees nor discloses another organisation's rows. A parent it cannot find is
-- refused here, with one exception: a makrai_app line carrying an organisation other than the session's, which the
-- org_isolation WITH CHECK refuses after this trigger (PostgreSQL applies it after BEFORE ROW triggers), so that case
-- keeps its row-level security error. Refusing every other not-found parent here, rather than leaving it to the
-- composite foreign key, matters: under READ COMMITTED the foreign-key check runs at the end of the statement on a
-- later snapshot, so a parent committed in between (a shortfall finding, or a version of another question) would pass
-- the key without ever being checked. Every parent is append-only (erasure nulls only text columns this does not
-- read), so what this checks at insert cannot change afterwards. Each refusal names this function as its constraint.
CREATE FUNCTION finding_lines_check_refs() RETURNS trigger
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
  SELECT x."source", x."projectId", x."stage" INTO f FROM public."findings" x
    WHERE x."orgId" = NEW."orgId" AND x."id" = NEW."areaFindingId";
  IF NOT FOUND THEN
    IF NOT rls_refuses THEN
      RAISE EXCEPTION 'finding_lines: area finding % not found', NEW."areaFindingId"
        USING ERRCODE = 'foreign_key_violation', CONSTRAINT = 'finding_lines_check_refs';
    END IF;
  ELSE
    IF f."source" IS DISTINCT FROM 'area' THEN
      RAISE EXCEPTION 'finding_lines: finding % is not an area finding', NEW."areaFindingId"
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
    IF d."status" IS NULL OR d."status" NOT IN ('partly', 'not_yet') THEN
      RAISE EXCEPTION 'finding_lines: decision version % is not a Partly or Not yet save', NEW."decisionVersionId"
        USING ERRCODE = 'check_violation', CONSTRAINT = 'finding_lines_check_refs';
    END IF;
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

-- The lock bound above is for this file only: Prisma runs later migrations of the same deploy on this session.
RESET lock_timeout;
