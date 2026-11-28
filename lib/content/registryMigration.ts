/**
 * The text of a content version's `framework_versions` migration (NFR-MNT-07; SRS 9.5 step 8).
 *
 * Pure: it reads no file and writes none. The release command (scripts/content/) computes the
 * values and writes the file; this module only turns checked values into SQL. Every database
 * runs a migration as its owner role, so a value is written into the SQL only after it matches
 * a fixed pattern that admits no quote, no line break and no path separator. Anything else
 * throws, naming the field; nothing is escaped, trimmed or replaced.
 *
 * The output deprecates the earlier published rows and inserts the new one, with no GRANT, no
 * DELETE and no ON CONFLICT (makrai_app keeps SELECT only on framework_versions, and a row that
 * already exists must fail the migration loudly).
 *
 * From the first stamp after 5.2.0's on, both are one statement (a data-modifying WITH), so the migration applies
 * completely or changes nothing. Prisma 7.10.1's `migrate deploy` sends a migration file one
 * statement at a time, in autocommit, with no transaction around them (Postgres's statement log,
 * v0.12.0 rehearsal, Task 12 Step 3, database review M-1): with two statements, a failed INSERT
 * left the UPDATE committed and no version published. A BEGIN/COMMIT in the file is not used:
 * Prisma writes its failure record on the same connection, which a failed statement leaves in an
 * aborted transaction. Earlier stamps (5.0.0, 5.1.0 and 5.2.0, applied in production, which
 * Prisma checksums) keep the two-statement text of
 * prisma/migrations/20260827143754_framework_4_0_0_flat_weights/migration.sql, so CI's
 * regeneration check still compares them byte for byte.
 */

import { SEMVER_RE } from '@/lib/content/semver';

const CONTENT_HASH_RE = /^[0-9a-f]{64}$/;
const INSTANT_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const STAMP_RE = /^\d{14}$/;
/** The command line named in the header comment: one line of plain tokens, so the "--" comment cannot end early. */
const COMMAND_RE = /^[A-Za-z0-9 ._/-]+$/;
/**
 * The first stamp whose migration is one statement: the first after 20261125090000_content_5_2_0, the last content
 * migration applied in production. Not 5.2.1's own stamp: after a sign-off edit the unmerged folder is removed, and a
 * new stamp between the two would pass the order rule and bring back the two-statement form.
 */
const ONE_STATEMENT_FROM_STAMP = '20261125090001';

function checked(field: string, value: unknown, pattern: RegExp): string {
  if (typeof value !== 'string' || !pattern.test(value)) {
    throw new Error(`registry migration: ${field} ${JSON.stringify(value)} does not match ${pattern}`);
  }
  return value;
}

function underscored(semver: string): string {
  return checked('semver', semver, SEMVER_RE).replace(/[.-]/g, '_');
}

/** The registry id of a content version: `fv_5_0_0`, `fv_0_0_1_fixture` (the form of the existing `fv_4_0_0`). */
export function registryId(semver: string): string {
  return `fv_${underscored(semver)}`;
}

/** The migration folder of a content version, relative to the repository root (contract Services row `lib/content/validate.ts`). */
export function contentMigrationDir(stamp: string, semver: string): string {
  return `prisma/migrations/${checked('stamp', stamp, STAMP_RE)}_content_${underscored(semver)}`;
}

/**
 * The stamp and the underscored semver of a content migration folder name (`<stamp>_content_<semver with _>`), the
 * inverse of contentMigrationDir's last segment, or `null` for any other folder (the 3.0.1 folder
 * `20260818120000_framework_3_0_1_content_corrections` holds `_content_` and is not one).
 */
export function parseContentMigrationDir(name: string): { stamp: string; underscoredSemver: string } | null {
  const m = /^(\d{14})_content_([0-9A-Za-z_]+)$/.exec(name);
  return m === null ? null : { stamp: m[1], underscoredSemver: m[2] };
}

export function renderRegistryMigration(a: {
  semver: string;
  contentHash: string;
  publishedAt: string;
  deprecate: readonly string[];
  stamp: string;
  command: string;
}): string {
  const semver = checked('semver', a.semver, SEMVER_RE);
  const oneStatement = checked('stamp', a.stamp, STAMP_RE) >= ONE_STATEMENT_FROM_STAMP;
  const contentHash = checked('contentHash', a.contentHash, CONTENT_HASH_RE);
  const publishedAt = checked('publishedAt', a.publishedAt, INSTANT_RE);
  // The pattern admits 2026-02-30T...; the round trip refuses any value that is not the instant it names.
  if (Number.isNaN(Date.parse(publishedAt)) || new Date(publishedAt).toISOString() !== publishedAt) {
    throw new Error(`registry migration: publishedAt ${JSON.stringify(publishedAt)} is not a valid UTC instant`);
  }
  const command = checked('command', a.command, COMMAND_RE);
  if (!Array.isArray(a.deprecate)) throw new Error('registry migration: deprecate is not a list');
  // Array.from visits every index, so a hole is checked (and refused) rather than skipped as .map would.
  const deprecate = Array.from(a.deprecate, (v, i) => checked(`deprecate[${i}]`, v, SEMVER_RE));
  if (deprecate.includes(semver)) throw new Error(`registry migration: deprecate names ${semver}, the version being published`);

  const lines = [
    `-- Content version ${semver}: its framework_versions registry row (NFR-MNT-07, SRS 9.5 step 8).`,
    `-- Generated by: ${command}`,
    '-- Do not edit by hand (NFR-MNT-07). The command never overwrites this file with a different one:',
    '-- after a sign-off edit, remove the unmerged migration folder or make a new content version.',
    '',
  ];
  const update = `UPDATE "framework_versions" SET "status" = 'deprecated' WHERE "status" = 'published' AND "semver" IN (${deprecate.map((v) => `'${v}'`).join(', ')})`;
  const insert = `INSERT INTO "framework_versions" ("id", "semver", "contentHash", "publishedAt", "status") VALUES ('${registryId(semver)}', '${semver}', '${contentHash}', '${publishedAt}', 'published');`;
  if (deprecate.length === 0) lines.push(insert);
  else if (oneStatement) lines.push('WITH "deprecated" AS (', `  ${update}`, ')', insert);
  else lines.push(`${update};`, '', insert);
  return lines.join('\n') + '\n';
}
