import { readFileSync } from 'node:fs';
import type { OrgRole } from '@prisma/client';
import type { OrgContext } from '@/lib/data/tenant';
import type { DocumentType } from '@/types/record';
import { testDb } from './db';

/**
 * The v0.12.0 `/1` seal fixture (findings release Task 6, Review Focus 1): every row of one organisation as v0.12.0
 * (4a9d1671) wrote them, two `makrai.seal/1` seals that v0.12.0's builder made, and what v0.12.0 rendered from them
 * (`resolveFields`' output, plain text and PDF page runs under a fixed stamp, and the preview text). Built once by a
 * generator run against that commit; the file is the pin and is never regenerated.
 */
export interface Seal1Output {
  documentType: DocumentType; reviewId: string; sealId: string;
  resolved: unknown; plainText: string; pages: string[][]; previewText: string;
}
export interface Seal1Fixture {
  builtAt: string; stamp: string; orgId: string; projectId: string;
  seals: Array<{ id: string; fingerprint: string; reviewId: string }>;
  members: Record<OrgRole, string>;
  outputs: Seal1Output[];
  rows: Record<string, Record<string, unknown>[]>;
}

export const readSeal1Fixture = (): Seal1Fixture => JSON.parse(readFileSync('__tests__/fixtures/seal-1-v0.12.0.json', 'utf8')) as Seal1Fixture;

const ENABLE: Readonly<Record<string, string>> = { A: 'ENABLE ALWAYS', O: 'ENABLE', R: 'ENABLE REPLICA' };

/**
 * Writes the fixture's rows back as they were stored, in one transaction, as the test owner role: the times and sequence
 * numbers v0.12.0 sealed are trigger-written (`*_db_time`, `*_finding_seq`, all `ENABLE ALWAYS`, so replica mode does not stop
 * them), so each table's own triggers are disabled for its insert and put back in the mode they had, and foreign keys wait
 * for the end (replica mode). A failure rolls every change back, the trigger modes included. Call after `resetDb()`; the
 * content version rows are the harness's (`useFixtureContent`).
 */
export async function restoreSeal1Fixture(fx: Seal1Fixture): Promise<void> {
  await testDb.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`SET LOCAL session_replication_role = replica`);
    for (const [table, rows] of Object.entries(fx.rows)) {
      if (!/^[a-z_]+$/.test(table)) throw new Error(`seal1Fixture: table name ${table}`);
      const triggers = await tx.$queryRaw<{ name: string; mode: string }[]>`
        SELECT t.tgname::text AS name, t.tgenabled::text AS mode FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
        WHERE c.relname = ${table} AND c.relnamespace = 'public'::regnamespace AND NOT t.tgisinternal AND t.tgenabled <> 'D'`;
      for (const t of triggers) await tx.$executeRawUnsafe(`ALTER TABLE "${table}" DISABLE TRIGGER "${t.name}"`);
      const inserted = await tx.$executeRawUnsafe(
        `INSERT INTO "${table}" SELECT * FROM json_populate_recordset(NULL::"${table}", $1::json)`, JSON.stringify(rows),
      );
      if (inserted !== rows.length) throw new Error(`seal1Fixture: ${table}: inserted ${inserted} of ${rows.length} rows`);
      for (const t of triggers) {
        const mode = ENABLE[t.mode];
        if (mode === undefined) throw new Error(`seal1Fixture: trigger ${t.name} has mode ${t.mode}`);
        await tx.$executeRawUnsafe(`ALTER TABLE "${table}" ${mode} TRIGGER "${t.name}"`);
      }
    }
  }, { timeout: 30_000 });
}

/** The organisation context of a fixture role (a test-only cast, as `ctxFor` does). */
export const seal1Ctx = (fx: Seal1Fixture, role: OrgRole): OrgContext => ({ orgId: fx.orgId, role }) as OrgContext;
