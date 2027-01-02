-- The parts of an answer: coded choices, short texts, and the salt of the texts' fingerprint in a seal. Expand only (NFR-REL-07): the
-- columns are nullable, the running v0.14.0 image names none of them, and every one of its writes still succeeds.
--
-- One statement, so the change applies whole or not at all, and a retry after a failure starts clean. Adding a column that has no
-- default changes no stored row: every answer from before has NULL in all three. SET DEFAULT gives the salt to rows inserted from
-- now on and to no row before, where ADD COLUMN with this default would rewrite the table and fill every row.
--
-- The two rules hold for every stored row, whose columns are NULL. The check reads the table once under the ACCESS EXCLUSIVE lock
-- that the statement holds. A lock it cannot get within 5 seconds fails the deploy; the next one runs after this migration is marked
-- as rolled back (`prisma migrate resolve --rolled-back`, as docs/runbooks/deployment.md shows it in section 9.9).
SET lock_timeout = '5s';

ALTER TABLE "decision_versions"
  ADD COLUMN "partCodes" JSONB,
  ADD COLUMN "partTexts" TEXT,
  ADD COLUMN "partTextsSalt" BYTEA,
  ALTER COLUMN "partTextsSalt" SET DEFAULT substring(uuid_send(gen_random_uuid()) FROM 1 FOR 6) || substring(uuid_send(gen_random_uuid()) FROM 1 FOR 6) || substring(uuid_send(gen_random_uuid()) FROM 1 FOR 4),
  -- An object whose values are texts. A CHECK cannot use a subquery, so a path expression looks for any other value. "strict", because
  -- the default mode unpacks a list and would pass ["none"]; the last argument makes a value that is no object give NULL, not an error.
  ADD CONSTRAINT "decision_versions_partCodes_check"
    CHECK (jsonb_typeof("partCodes") = 'object' AND NOT jsonb_path_exists("partCodes", 'strict $.* ? (@.type() != "string")', '{}', true)),
  -- An answer without a set of codes has no parts, so it has no texts. NULL codes with NULL texts is every other answer. The texts stay
  -- TEXT, not JSONB, because a seal holds the digest of the stored characters.
  ADD CONSTRAINT "decision_versions_partTexts_check" CHECK ("partTexts" IS NULL OR ("partCodes" IS NOT NULL AND "partTexts" IS JSON OBJECT));

RESET lock_timeout;
