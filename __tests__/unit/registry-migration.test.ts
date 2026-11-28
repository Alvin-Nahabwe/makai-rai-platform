import { describe, expect, it } from 'vitest';
import * as registryMigration from '@/lib/content/registryMigration';
import { contentMigrationDir, registryId, renderRegistryMigration } from '@/lib/content/registryMigration';

/**
 * The text of a content version's framework_versions migration (NFR-MNT-07, SRS 9.5 step 8).
 * Every database runs it as the owner role, so the renderer accepts only values that match
 * fixed patterns and writes nothing but one deprecation and one insert.
 */
const OK = { semver: '5.0.0', contentHash: 'a'.repeat(64), publishedAt: '2026-10-30T20:30:00.000Z', deprecate: ['3.0.0', '3.0.1', '4.0.0'], stamp: '20261031230000', command: 'npx tsx scripts/content/release-version.ts 5.0.0 20261031230000' };

describe('renderRegistryMigration', () => {
  it('NFR-MNT-07: names follow the existing registry ids and the contract folder', () => {
    expect(registryId('5.0.0')).toBe('fv_5_0_0');
    expect(registryId('0.0.1-fixture')).toBe('fv_0_0_1_fixture');
    expect(contentMigrationDir('20261031230000', '5.0.0')).toBe('prisma/migrations/20261031230000_content_5_0_0');
  });
  it('NFR-MNT-07: one deprecation and one insert, in that order, matching the registry test regex', () => {
    const sql = renderRegistryMigration(OK);
    expect(sql.indexOf('UPDATE "framework_versions" SET "status" = \'deprecated\'')).toBeLessThan(sql.indexOf('INSERT INTO "framework_versions"'));
    expect(/INSERT INTO "framework_versions"[^;]*?VALUES\s*\(\s*'([^']+)'/.exec(sql)?.[1]).toBe('fv_5_0_0');
    expect(sql).toContain(`'${'a'.repeat(64)}'`); expect(sql).not.toMatch(/GRANT|DELETE|ON CONFLICT/i);
    expect(renderRegistryMigration(OK)).toBe(sql);
    // The first version of a registry deprecates nothing: the UPDATE is left out, the INSERT stays.
    const first = renderRegistryMigration({ ...OK, deprecate: [] });
    expect(first).not.toContain('UPDATE'); expect(first).toContain("VALUES ('fv_5_0_0', '5.0.0'");
  });
  it('NFR-MNT-07: from 5.2.1 on, the deprecation and the insert are one statement, so a failed insert leaves the published version published', () => {
    // Prisma 7.10.1's migrate deploy sends a migration file one statement at a time with no transaction around them
    // (Task 12 Step 3, database review M-1), so only a single statement is all-or-nothing. Values cannot hold ';'.
    const terminators = (sql: string) => sql.split('\n').filter((l) => !l.startsWith('--')).join('\n').split(';').length - 1;
    const sql = renderRegistryMigration({ ...OK, stamp: '20261128100000' });
    expect(terminators(sql)).toBe(1);
    expect(sql).toMatch(/^WITH "deprecated" AS \(\s*UPDATE "framework_versions" SET "status" = 'deprecated' WHERE "status" = 'published' AND "semver" IN \('3\.0\.0', '3\.0\.1', '4\.0\.0'\)\s*\)\s*INSERT INTO "framework_versions" /m);
    expect(sql.trimEnd().endsWith("'published');")).toBe(true);
    expect(/INSERT INTO "framework_versions"[^;]*?VALUES\s*\(\s*'([^']+)'/.exec(sql)?.[1]).toBe('fv_5_0_0');
    expect(sql).not.toMatch(/GRANT|DELETE|ON CONFLICT/i);
    expect(terminators(renderRegistryMigration({ ...OK, stamp: '29991231000000', deprecate: [] }))).toBe(1);
    // 5.0.0, 5.1.0 and 5.2.0 are applied in production and Prisma checksums them: a stamp before 5.2.1's keeps their two statements.
    expect(terminators(renderRegistryMigration({ ...OK, stamp: '20261125090000' }))).toBe(2);
  });
  it('NFR-MNT-07: any stamp after 5.2.0, the last content migration applied in production, renders one statement', () => {
    // After a sign-off edit the header advises removing the unmerged folder; a new stamp between 5.2.0's and 5.2.1's
    // then passes the order rule, and must not bring back the two-statement form.
    const terminators = (sql: string) => sql.split('\n').filter((l) => !l.startsWith('--')).join('\n').split(';').length - 1;
    for (const stamp of ['20261125090001', '20261126000000', '20261128095959'])
      expect(terminators(renderRegistryMigration({ ...OK, stamp })), stamp).toBe(1);
  });
  it('NFR-MNT-07: one parser reads a content migration folder name, the inverse of contentMigrationDir', () => {
    const parse = (registryMigration as Record<string, unknown>).parseContentMigrationDir as (name: string) => unknown;
    expect(parse).toBeTypeOf('function');
    expect(parse(contentMigrationDir('20261031230000', '5.0.0').slice('prisma/migrations/'.length))).toEqual({ stamp: '20261031230000', underscoredSemver: '5_0_0' });
    expect(parse('29991231000000_content_0_0_1_fixture')).toEqual({ stamp: '29991231000000', underscoredSemver: '0_0_1_fixture' });
    // the 3.0.1 folder holds `_content_` but is not a content migration; nor is a short stamp or another word
    for (const name of ['20260818120000_framework_3_0_1_content_corrections', '2026103123000_content_5_0_0', '20261031230000_contents_5_0_0', '20261031230000_content_', '20261031230000_content_5.0.0'])
      expect(parse(name), name).toBeNull();
  });
  it('NFR-MNT-07: the header says what the command says about a changed sign-off, not to run it again', () => {
    const header = renderRegistryMigration(OK).split('\n').filter((l) => l.startsWith('--')).join(' ');
    expect(header).toContain('Do not edit by hand (NFR-MNT-07).');
    expect(header).toMatch(/after a sign-off edit, remove the unmerged migration folder or make a new content version/);
    expect(header).not.toMatch(/run the command again/i);
  });
  it('NFR-MNT-07: the registry migration renderer refuses unsafe values', () => {
    for (const bad of [{ semver: "5.0.0'; DROP TABLE x; --" }, { semver: '../5.0.0' }, { contentHash: 'A'.repeat(64) }, { contentHash: 'a'.repeat(63) },
      { publishedAt: '2026-10-30' }, { stamp: '2026112810000' }, { stamp: "20261128100000'" }, { deprecate: ["4.0.0'"] }, { deprecate: ['5.0.0'] },
      // The command is written into a "--" comment line: a line break would end the comment.
      { command: 'npx tsx x.ts\nDROP TABLE "framework_versions";' }, { command: 'npx tsx x.ts\r' }, { command: '' },
      // Matches the pattern but is no instant: refused here rather than by the database on deploy day.
      { publishedAt: '2026-13-45T99:99:99.000Z' }, { publishedAt: '2026-02-30T00:00:00.000Z' }, { semver: '5.0.0\n' },
      // A hole in the list is not a version: .map would skip it and render "IN (, '4.0.0')".
      { deprecate: Object.assign(new Array<string>(2), { 1: '4.0.0' }) }, { deprecate: '4.0.0' as unknown as string[] }])
      expect(() => renderRegistryMigration({ ...OK, ...bad })).toThrow();
    for (const s of ['../5.0.0', "5.0.0'", '5.0.0/x', '']) expect(() => registryId(s)).toThrow();
    for (const [stamp, s] of [['../../x', '5.0.0'], ['2026103123000', '5.0.0'], ['20261031230000', '../5.0.0']])
      expect(() => contentMigrationDir(stamp, s)).toThrow();
  });
});
