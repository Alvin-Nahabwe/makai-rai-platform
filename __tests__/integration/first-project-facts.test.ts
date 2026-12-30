import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { resetDb } from '../helpers/db';

/**
 * Migration 20261230110000_first_project_facts, run as it stands on forms that were filled in before the facts were kept. Each case is
 * one transaction, rolled back: in it the triggers that write facts are off while the forms are made, and the trigger that the file
 * adds is taken away before the file runs.
 */
const SQL = readFileSync('prisma/migrations/20261230110000_first_project_facts/migration.sql', 'utf8');
let owner: Client;
const [org, user] = [randomUUID(), randomUUID()];

beforeAll(async () => {
  await resetDb();
  owner = new Client({ connectionString: process.env.DATABASE_URL, options: '' });
  await owner.connect();
  await owner.query(`INSERT INTO users (id, email, name, "passwordHash", "updatedAt") VALUES ($1, $2, 'u', 'x', now())`, [user, `facts-${user}@fixture.test`]);
  await owner.query(`INSERT INTO organizations (id, name, slug, "updatedAt") VALUES ($1, 'facts', $2, now())`, [org, `facts-${org.slice(0, 8)}`]);
});
afterAll(async () => { await resetDb(); await owner.end(); });

async function before(run: () => Promise<void>) {
  await owner.query('BEGIN');
  try {
    const triggers = (await owner.query(`SELECT tgrelid::regclass::text AS t, tgname AS n FROM pg_trigger WHERE tgfoid IN ('project_metadata_facts'::regproc, 'projects_archived_fact'::regproc)`)).rows;
    expect(triggers).toHaveLength(2);
    for (const { t, n } of triggers) await owner.query(`ALTER TABLE ${t} DISABLE TRIGGER "${n}"`);
    await run();
  } finally { await owner.query('ROLLBACK'); }
}
const project = async (form: { stage?: string; personal?: boolean } | null, archivedAt: string | null = null) => {
  const id = randomUUID();
  await owner.query(`INSERT INTO projects (id, "orgId", name, "createdById", "updatedAt", "archivedAt") VALUES ($1, $2, 'p', $3, now(), $4)`, [id, org, user, archivedAt]);
  if (form) await owner.query(`INSERT INTO project_metadata (id, "projectId", "orgId", "developmentStage", "processesPersonalData", "updatedAt") VALUES ($1, $2, $3, $4, $5, now())`,
    [randomUUID(), id, org, form.stage ?? null, form.personal ?? null]);
  return id;
};
const migrate = async () => { await owner.query('DROP TRIGGER project_facts_db_time ON project_facts'); await owner.query(SQL); };
const factsOf = async (id: string) => (await owner.query(`SELECT fact, number, value, "byId", at FROM project_facts WHERE "projectId" = $1 ORDER BY fact`, [id])).rows;

describe('the first facts of a project', () => {
  it('FR-PRJ-01: are what its form says, one each, with no person; an empty field and an empty form give none', () => before(async () => {
    const [full, half, empty, none] = [await project({ stage: 'testing', personal: false }), await project({ personal: true }), await project({}), await project(null)];
    await migrate();
    expect((await factsOf(full)).map((f) => [f.fact, f.number, f.value, f.byId])).toEqual([['development_stage', 1, 'testing', null], ['uses_personal_data', 1, 'false', null]]);
    expect((await factsOf(half)).map((f) => [f.fact, f.value])).toEqual([['uses_personal_data', 'true']]);
    expect([await factsOf(empty), await factsOf(none)]).toEqual([[], []]);
  }));

  it('FR-PRJ-03: an archived project has its archiving, at the time of the archiving', () => before(async () => {
    const id = await project({ stage: 'deployed' }, '2026-10-05T08:09:10Z');
    await migrate();
    const archived = (await factsOf(id)).find((f) => f.fact === 'archived')!;
    expect([archived.value, archived.at.toISOString()]).toEqual(['true', '2026-10-05T08:09:10.000Z']);
  }));

  it('FR-PRJ-01: a change that was written before the file ran is kept, and is not written again', () => before(async () => {
    const id = await project({ stage: 'testing' });
    await owner.query(`INSERT INTO project_facts (id, "orgId", "projectId", fact, number, value, "byId") VALUES ($1, $2, $3, 'development_stage', 1, 'testing', $4)`, [randomUUID(), org, id, user]);
    await migrate();
    expect((await factsOf(id)).map((f) => [f.number, f.byId])).toEqual([[1, user]]);
  }));

  it('FR-PRJ-01: a form that no fact agrees with stops the file, so the deploy fails and nothing is kept', () => before(async () => {
    const id = await project({ stage: 'testing' });
    await owner.query(`INSERT INTO project_facts (id, "orgId", "projectId", fact, number, value) VALUES ($1, $2, $3, 'development_stage', 1, 'concept')`, [randomUUID(), org, id]);
    await expect(migrate()).rejects.toThrow(/first project facts: the forms hold 1 values/);
  }));
});
