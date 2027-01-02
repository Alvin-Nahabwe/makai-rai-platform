-- One fact for each value that a project's form holds today, and one for each archived project. No person is named: who stated it, and
-- when, was not recorded. The rule of states reads the numbers of the facts, and of an archived project the moment, which is known.
-- The file before this one made the table and the triggers, so every change from now on writes its own row.
SET lock_timeout = '5s';

DO $$
DECLARE
  written bigint;
  held bigint;
BEGIN
  INSERT INTO "project_facts" ("id", "orgId", "projectId", "fact", "number", "value", "at")
  SELECT gen_random_uuid()::text, x."orgId", x."projectId", x.fact, 1, x.value, x.at
  FROM (
    SELECT m."orgId", m."projectId", 'development_stage' AS fact, m."developmentStage"::text AS value, CURRENT_TIMESTAMP AS at FROM "project_metadata" m
    UNION ALL
    SELECT m."orgId", m."projectId", 'uses_personal_data', m."processesPersonalData"::text, CURRENT_TIMESTAMP FROM "project_metadata" m
    UNION ALL
    SELECT p."orgId", p."id", 'archived', CASE WHEN p."archivedAt" IS NOT NULL THEN 'true' END, p."archivedAt" FROM "projects" p
  ) x
  WHERE x.value IS NOT NULL
    -- A change that came between the two files has written its own row.
    AND NOT EXISTS (SELECT 1 FROM "project_facts" f WHERE f."orgId" = x."orgId" AND f."projectId" = x."projectId" AND f."fact" = x.fact);
  GET DIAGNOSTICS written = ROW_COUNT;

  SELECT (SELECT count("developmentStage") + count("processesPersonalData") FROM "project_metadata") + (SELECT count("archivedAt") FROM "projects") INTO held;
  -- Every value that a form holds now has a fact that says the same. A role that row-level security binds would see and write nothing.
  IF held <> (
    SELECT count(*) FROM (SELECT DISTINCT ON ("orgId", "projectId", "fact") * FROM "project_facts" ORDER BY "orgId", "projectId", "fact", "number" DESC) f
    LEFT JOIN "project_metadata" m ON m."orgId" = f."orgId" AND m."projectId" = f."projectId"
    JOIN "projects" p ON p."orgId" = f."orgId" AND p."id" = f."projectId"
    WHERE f."value" = CASE f."fact" WHEN 'development_stage' THEN m."developmentStage"::text WHEN 'uses_personal_data' THEN m."processesPersonalData"::text
      WHEN 'archived' THEN CASE WHEN p."archivedAt" IS NOT NULL THEN 'true' END END
  ) THEN
    RAISE EXCEPTION 'first project facts: the forms hold % values, and % facts were written', held, written;
  END IF;
END $$;

-- From now on the time of a fact is the database's.
CREATE TRIGGER "project_facts_db_time" BEFORE INSERT ON "project_facts" FOR EACH ROW EXECUTE FUNCTION record_set_db_time('at');
ALTER TABLE "project_facts" ENABLE ALWAYS TRIGGER "project_facts_db_time";

RESET lock_timeout;
