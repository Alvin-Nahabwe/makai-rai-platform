import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client } from 'pg';
import { resetDb } from '../helpers/db';

/**
 * The three columns that hold the parts of an answer on `decision_versions`: what the database itself refuses, whoever writes. The
 * rules about questions and choices are the application's (`lib/decision/parts.ts`), because only the content knows them.
 */

let su: Client;
beforeAll(async () => {
  await resetDb();
  su = new Client({ connectionString: process.env.DATABASE_URL, options: '' });
  await su.connect();
  await su.query(`
    INSERT INTO users (id, email, name, "passwordHash", "updatedAt") VALUES ('ap_u', 'ap-seed@fixture.test', 'u', 'x', now());
    INSERT INTO organizations (id, name, slug, "updatedAt") VALUES ('ap_o', 'ap seed', 'ap-seed', now());
    INSERT INTO projects (id, "orgId", name, "createdById", "updatedAt") VALUES ('ap_p', 'ap_o', 'p', 'ap_u', now());
    INSERT INTO framework_versions (id, semver, "contentHash", "publishedAt", status) VALUES ('fv_ap', '0.0.0-ap', repeat('a', 64), now(), 'deprecated') ON CONFLICT (id) DO NOTHING;`);
});
afterAll(async () => {
  await resetDb();
  await su.query(`DELETE FROM framework_versions WHERE id = 'fv_ap'`);
  await su.end();
});

type Row = { partCodes: unknown; partTexts: string | null; salt: number | null };
/** Inserts one answer in a transaction that is always rolled back, optionally as another role, and returns what was stored. */
async function insert(columns: string, values: string, then?: string, role?: string): Promise<Row> {
  await su.query('BEGIN');
  try {
    if (role !== undefined) await su.query(`SET LOCAL ROLE ${role}; SELECT set_config('app.current_org_id', 'ap_o', true)`);
    await su.query(`INSERT INTO decision_versions (id, "orgId", "projectId", stage, "questionId", "contentVersionId", "versionNumber", status, "enteredById",
        "enteredByRole", "requestId", "requestDigest"${columns}) VALUES ('ap_d', 'ap_o', 'ap_p', 'in-processing', 'Q-IP-04', 'fv_ap', 1, 'done', 'ap_u', 'owner', gen_random_uuid(), 'd'${values})`);
    if (then !== undefined) await su.query(then);
    const { rows } = await su.query<Row>(`SELECT "partCodes", "partTexts", length("partTextsSalt") AS salt FROM decision_versions WHERE id = 'ap_d'`);
    return rows[0]!;
  } finally {
    await su.query('ROLLBACK');
  }
}

describe('FR-DEC-02: the columns of the parts of an answer', () => {
  it('an insert that does not name them, as the released application writes, stores no parts and a salt of 16 bytes', async () => {
    expect(await insert('', '')).toEqual({ partCodes: null, partTexts: null, salt: 16 });
  });
  it('codes and texts are stored as given; codes alone, and an empty set, too', async () => {
    expect(await insert(', "partCodes", "partTexts"', `, '{"result":"concern"}', '{"missing":"x"}'`)).toMatchObject({ partCodes: { result: 'concern' }, partTexts: '{"missing":"x"}' });
    expect(await insert(', "partCodes"', `, '{"result":"none"}'`)).toMatchObject({ partCodes: { result: 'none' }, partTexts: null });
    expect(await insert(', "partCodes"', `, '{}'`)).toMatchObject({ partCodes: {}, partTexts: null });
  });
  it.each([['a list', '[]'], ['a text', '"none"'], ['the JSON null', 'null'], ['a number as a code', '{"result":1}'], ['a list as a code', '{"result":["none"]}'], ['null as a code', '{"result":null}']])(
    '%s is no set of codes', async (_what, json) => {
      await expect(insert(', "partCodes"', `, '${json}'`)).rejects.toMatchObject({ code: '23514', constraint: 'decision_versions_partCodes_check' });
    });
  it('texts without a set of codes are refused', async () => {
    await expect(insert(', "partTexts"', `, '{"missing":"x"}'`)).rejects.toMatchObject({ code: '23514', constraint: 'decision_versions_partTexts_check' });
  });
  it.each([['a list', '[]'], ['a text', '"x"'], ['the JSON null', 'null'], ['words that are no JSON', 'x'], ['nothing', '']])('%s is no set of texts', async (_what, texts) => {
    await expect(insert(', "partCodes", "partTexts"', `, '{}', '${texts}'`)).rejects.toMatchObject({ code: '23514', constraint: 'decision_versions_partTexts_check' });
  });
  it('the exception for an erasure covers a text with its salt and nothing beside them, whatever the operator role may update', async () => {
    const erase = (more: string) => insert(', "partCodes", "partTexts", "withdrawalCode"', `, '{}', '{"missing":"x"}', 'entered_in_error'`,
      `GRANT UPDATE ON decision_versions TO makrai_operator_fn; SELECT set_config('app.current_org_id', 'ap_o', true); SET LOCAL ROLE makrai_operator_fn;
       UPDATE decision_versions SET "partTexts" = NULL, "partTextsSalt" = NULL${more} WHERE id = 'ap_d'; RESET ROLE`);
    expect(await erase('')).toEqual({ partCodes: {}, partTexts: null, salt: null });
    for (const more of [`, "withdrawalCode" = NULL`, `, "partCodes" = NULL`, `, "status" = NULL`, `, "reason" = 'other'`]) await expect(erase(more), more).rejects.toThrow(/append-only/);
  });
  it('the application can write them and never change them', async () => {
    expect(await insert(', "partCodes"', `, '{"result":"none"}'`, undefined, 'makrai_app')).toMatchObject({ partCodes: { result: 'none' } });
    await expect(insert('', '', `UPDATE decision_versions SET "partCodes" = '{}' WHERE id = 'ap_d'`, 'makrai_app')).rejects.toMatchObject({ code: '42501' });
  });
});
