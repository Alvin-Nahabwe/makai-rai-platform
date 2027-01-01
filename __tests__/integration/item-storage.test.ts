import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHash, randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { resetDb } from '../helpers/db';

/**
 * What the database itself holds about findings by type: which rows it takes and refuses, whoever writes them. Writes go through
 * makrai_app in an organisation's context unless a case says otherwise; the owner role (a superuser: RLS does not apply, the triggers do)
 * seeds the parents.
 */
const FV = 'fv_item_storage';
const hex64 = (seed: string) => createHash('sha256').update(seed).digest('hex');
let owner: Client;
let app: Client;
type Org = { org: string; user: string; other: string; project: string; project2: string };
let A: Org;
let B: Org;

async function asApp<T = Record<string, unknown>>(orgId: string, sql: string, params: unknown[] = [], actor?: string): Promise<T[]> {
  await app.query('BEGIN');
  try {
    await app.query(`SELECT set_config('app.current_org_id', $1, true), set_config('app.actor_id', $2, true)`, [orgId, actor ?? '']);
    const rows = (await app.query(sql, params)).rows as T[];
    await app.query('COMMIT');
    return rows;
  } catch (e) { await app.query('ROLLBACK'); throw e; }
}
type Row = Record<string, unknown>;
async function insert(table: string, orgId: string, row: Row): Promise<string> {
  const all: Row = { id: randomUUID(), orgId, ...row };
  const keys = Object.keys(all);
  await asApp(orgId, `INSERT INTO ${table} (${keys.map((k) => `"${k}"`).join(', ')}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(', ')})`, Object.values(all));
  return all.id as string;
}
const request = () => { const r = randomUUID(); return { requestId: r, requestDigest: hex64(r) }; };
const project = (o: Org) => { const id = randomUUID(); return owner.query(`INSERT INTO projects (id, "orgId", name, "createdById", "updatedAt") VALUES ($1, $2, 'p', $3, now())`, [id, o.org, o.user]).then(() => id); };
async function buildOrg(label: string): Promise<Org> {
  const o: Org = { org: randomUUID(), user: randomUUID(), other: randomUUID(), project: '', project2: '' };
  for (const u of [o.user, o.other]) await owner.query(`INSERT INTO users (id, email, name, "passwordHash", "updatedAt") VALUES ($1, $2, 'u', 'x', now())`, [u, `is-${label}-${u}@fixture.test`]);
  await owner.query(`INSERT INTO organizations (id, name, slug, "updatedAt") VALUES ($1, $2, $3, now())`, [o.org, label, `is-${label}-${randomUUID().slice(0, 8)}`]);
  o.project = await project(o); o.project2 = await project(o);
  return o;
}
let version = 0;
const answer = (o: Org, questionId: string, status = 'partly', more: Row = {}) => insert('decision_versions', o.org, {
  projectId: o.project, stage: 'pre-processing', questionId, contentVersionId: FV, versionNumber: ++version, status, enteredById: o.user, enteredByRole: 'owner', ...request(), ...more });
const finding = (o: Org, type: string | null, more: Row = {}) => insert('findings', o.org, {
  projectId: o.project, stage: 'pre-processing', source: 'item', type, riskArea: `R-${randomUUID().slice(0, 6)}`, raisedById: o.user, ...request(), ...more });
const KIND: Record<string, string> = { unknown: 'examination', concern: 'examination', not_in_place: 'safeguard', required: 'rule', general: 'general' };
let n = 0;
const line = (o: Org, areaFindingId: string, questionId: string, decisionVersionId: string, type: string | null, more: Row = {}) => insert('finding_lines', o.org, {
  projectId: o.project, stage: 'pre-processing', areaFindingId, questionId, decisionVersionId,
  ...(type === null ? {} : { type, kind: KIND[type], number: ++n, ruleBehind: type === 'required' ? 'exception' : null }), ...more });
/** An item with its finding and the answer that raised it. */
async function item(o: Org, type: string, more: Row = {}): Promise<{ id: string; q: string; dv: string; f: string }> {
  const q = `Q-${randomUUID().slice(0, 8)}`;
  const dv = await answer(o, q);
  const f = await finding(o, type, type === 'concern' ? { questionId: q } : {});
  return { id: await line(o, f, q, dv, type, more), q, dv, f };
}
const decide = (o: Org, i: { id: string; q: string; dv: string }, kind: string, more: Row = {}) => insert('item_decisions', o.org, {
  projectId: o.project, stage: 'pre-processing', questionId: i.q, itemId: i.id, answerVersionId: i.dv, kind, enteredById: o.user, enteredByRole: 'owner', ...request(), ...more });
const END = { lastDay: '2027-06-30', endsAt: '2027-06-30T21:00:00Z' };
const one = async (sql: string, params: unknown[]) => (await owner.query(sql, params)).rows[0] as Row;

beforeAll(async () => {
  await resetDb();
  owner = new Client({ connectionString: process.env.DATABASE_URL, options: '' });
  app = new Client({ connectionString: process.env.APP_DATABASE_URL, options: '' });
  await Promise.all([owner.connect(), app.connect()]);
  await owner.query(`INSERT INTO framework_versions (id, semver, "contentHash", "publishedAt", status) VALUES ($1, '0.0.0-item-storage', $2, now(), 'deprecated') ON CONFLICT (id) DO NOTHING`, [FV, hex64('fv')]);
  A = await buildOrg('a'); B = await buildOrg('b');
});
afterAll(async () => {
  await resetDb();
  await owner.query(`DELETE FROM framework_versions WHERE id = $1`, [FV]);
  await Promise.all([owner.end(), app.end()]);
});

describe('a finding of items', () => {
  it('FR-FND-01: has a type and an area, and names its question exactly when a check found the problem', async () => {
    await finding(A, 'unknown');
    await finding(A, 'concern', { questionId: 'Q-1' });
    await expect(finding(A, 'concern')).rejects.toThrow(/findings_item_check/);
    await expect(finding(A, 'unknown', { questionId: 'Q-1' })).rejects.toThrow(/findings_item_check/);
    await expect(finding(A, null)).rejects.toThrow(/findings_item_check/);
    await expect(finding(A, 'unknown', { riskArea: null })).rejects.toThrow(/findings_item_check/);
    await expect(finding(A, 'unknown', { title: 'typed' })).rejects.toThrow(/findings_item_check/);
    await expect(finding(A, 'other')).rejects.toThrow(/findings_type_check/);
    await expect(finding(A, 'unknown', { source: 'area' })).rejects.toThrow(/findings_item_check/);
  });

  it('FR-FND-01: is one for each type in an area, and one for each question for a problem that a check found', async () => {
    await finding(A, 'unknown', { riskArea: 'X' });
    await finding(A, 'general', { riskArea: 'X' });
    await finding(A, 'unknown', { riskArea: 'X', projectId: A.project2 });
    await expect(finding(A, 'unknown', { riskArea: 'X' })).rejects.toThrow(/findings_item_key/);
    await finding(A, 'concern', { riskArea: 'X', questionId: 'Q-1' });
    await finding(A, 'concern', { riskArea: 'X', questionId: 'Q-2' });
    await expect(finding(A, 'concern', { riskArea: 'X', questionId: 'Q-2' })).rejects.toThrow(/findings_item_concern_key/);
  });

  it('FR-FND-01: only a finding raised by hand says that it was reported from outside', async () => {
    const team = { source: 'team', riskArea: null, title: 't', reportedBy: 'A clinic', reportedHow: 'phone', reportedOn: '2026-12-01' };
    const id = await finding(A, null, team);
    const row = await one(`SELECT "reportedBySalt" IS NOT NULL AS s, "reportedHowSalt" IS NOT NULL AS h FROM findings WHERE id = $1`, [id]);
    expect(row).toEqual({ s: true, h: true });
    await expect(finding(A, 'unknown', { reportedBy: 'A clinic' })).rejects.toThrow(/findings_reported_check/);
  });
});

describe('an item', () => {
  it('FR-FND-01: has a type, a kind and a number together, and a rule behind it exactly when something is required', async () => {
    const dv = await answer(A, 'Q-L1');
    const f = await finding(A, 'not_in_place');
    await expect(line(A, f, 'Q-L1', dv, 'not_in_place', { kind: null })).rejects.toThrow(/finding_lines_item_check/);
    await expect(line(A, f, 'Q-L1', dv, 'not_in_place', { number: null })).rejects.toThrow(/finding_lines_item_check/);
    await expect(line(A, f, 'Q-L1', dv, 'not_in_place', { ruleBehind: 'exception' })).rejects.toThrow(/finding_lines_item_check/);
    const r = await finding(A, 'required');
    await expect(line(A, r, 'Q-L1', dv, 'required', { ruleBehind: null })).rejects.toThrow(/finding_lines_item_check/);
    await line(A, r, 'Q-L1', dv, 'required', { due: 'before_data' });
    await expect(line(A, f, 'Q-L1', dv, 'not_in_place', { due: 'some day' })).rejects.toThrow(/finding_lines_due_check/);
  });

  it('FR-FND-01: has the type and, for a found problem, the question of its finding', async () => {
    const dv = await answer(A, 'Q-L2');
    const f = await finding(A, 'concern', { questionId: 'Q-L2' });
    await expect(line(A, f, 'Q-L2', dv, 'unknown')).rejects.toThrow(/of another type/);
    await expect(line(A, f, 'Q-L2', dv, null)).rejects.toThrow(/of another type/);
    const other = await answer(A, 'Q-L3');
    await expect(line(A, f, 'Q-L3', other, 'concern')).rejects.toThrow(/about another question/);
    await line(A, f, 'Q-L2', dv, 'concern');
  });

  it('FR-FND-01: "Yes" raises only a found problem or something not known', async () => {
    const yes = await answer(A, 'Q-L4', 'done');
    for (const type of ['not_in_place', 'required', 'general']) await expect(line(A, await finding(A, type), 'Q-L4', yes, type), type).rejects.toThrow(/is not a Partly or Not yet/i);
    await line(A, await finding(A, 'unknown'), 'Q-L4', yes, 'unknown');
    await line(A, await finding(A, 'concern', { questionId: 'Q-L4' }), 'Q-L4', yes, 'concern');
    const na = await answer(A, 'Q-L4', 'not_applicable');
    await expect(line(A, await finding(A, 'unknown'), 'Q-L4', na, 'unknown')).rejects.toThrow(/finding_lines/);
  });

  it('FR-FND-01: a question comes again on its finding with a later answer, not twice with one, and an area line stays the only one', async () => {
    const [d1, d2] = [await answer(A, 'Q-L5'), await answer(A, 'Q-L5')];
    const f = await finding(A, 'unknown');
    await line(A, f, 'Q-L5', d1, 'unknown');
    await expect(line(A, f, 'Q-L5', d1, 'unknown')).rejects.toThrow(/duplicate key/);
    await line(A, f, 'Q-L5', d2, 'unknown');
    await expect(line(A, f, 'Q-L5', await answer(A, 'Q-L5'), 'unknown', { number: n })).rejects.toThrow(/finding_lines_item_number_key/);
    const area = await finding(A, null, { source: 'area' });
    await line(A, area, 'Q-L5', d1, null);
    await expect(line(A, area, 'Q-L5', d2, null)).rejects.toThrow(/finding_lines_area_question_key/);
  });

  it('FR-DEC-01: "a body waived it" is stored with "Not yet" and with no other answer', async () => {
    await answer(A, 'Q-L6', 'not_yet', { answerCode: 'waived' });
    await expect(answer(A, 'Q-L6', 'partly', { answerCode: 'waived' })).rejects.toThrow(/answerCode_check/);
    await expect(answer(A, 'Q-L6', 'not_yet', { answerCode: 'other' })).rejects.toThrow(/answerCode_check/);
  });
});

describe('the facts of a project', () => {
  const facts = async (id: string) => (await owner.query(`SELECT fact, number, value, "byId" FROM project_facts WHERE "projectId" = $1 ORDER BY fact, number`, [id])).rows;
  const form = (id: string, set: string, actor?: string) => asApp(A.org, `UPDATE project_metadata SET ${set} WHERE "projectId" = $1`, [id], actor);

  it('FR-PRJ-01: each change of the form writes one row, a save that changes nothing writes none, and the writer is named when known', async () => {
    const id = await project(A);
    await insert('project_metadata', A.org, { projectId: id, developmentStage: 'concept', updatedAt: new Date() });
    await form(id, `"developmentStage" = 'concept', country = 'Uganda'`, A.user);
    await form(id, `"developmentStage" = 'testing', "dataCollectionStarted" = true`, A.user);
    await form(id, `"developmentStage" = NULL, "processesPersonalData" = false`, A.user);
    expect(await facts(id)).toEqual([
      { fact: 'data_collection_started', number: 1, value: 'true', byId: A.user },
      { fact: 'development_stage', number: 1, value: 'concept', byId: null },
      { fact: 'development_stage', number: 2, value: 'testing', byId: A.user },
      { fact: 'development_stage', number: 3, value: null, byId: A.user },
      { fact: 'uses_personal_data', number: 1, value: 'false', byId: A.user },
    ]);
  });

  it('FR-PRJ-03: archiving and bringing back write one row each', async () => {
    const id = await project(A);
    await asApp(A.org, `UPDATE projects SET "archivedAt" = now() WHERE id = $1`, [id], A.user);
    await asApp(A.org, `UPDATE projects SET "archivedAt" = now() WHERE id = $1`, [id], A.user);
    await asApp(A.org, `UPDATE projects SET "archivedAt" = NULL WHERE id = $1`, [id], A.user);
    expect((await facts(id)).map((f) => [f.fact, f.number, f.value, f.byId])).toEqual([['archived', 1, 'true', A.user], ['archived', 2, 'false', A.user]]);
  });

  it('NFR-SEC-09: a fact is never changed or removed by itself, and goes with a project that is deleted', async () => {
    const id = await project(A);
    await insert('project_metadata', A.org, { projectId: id, developmentStage: 'concept', updatedAt: new Date() });
    await expect(owner.query(`UPDATE project_facts SET value = 'testing' WHERE "projectId" = $1`, [id])).rejects.toThrow(/append-only/);
    await expect(owner.query(`DELETE FROM project_facts WHERE "projectId" = $1`, [id])).rejects.toThrow(/append-only/);
    await asApp(A.org, `DELETE FROM projects WHERE id = $1`, [id]);
    expect(await facts(id)).toEqual([]);
  });

  it('refuses a fact and a value that it does not know', async () => {
    const fact = (f: string, value: string | null) => insert('project_facts', A.org, { projectId: A.project, fact: f, number: 90, value });
    await expect(fact('mood', 'good')).rejects.toThrow(/value_check/);
    await expect(fact('development_stage', 'soon')).rejects.toThrow(/value_check/);
    await expect(fact('archived', null)).rejects.toThrow(/value_check/);
  });
});

describe('a decision', () => {
  it('FR-FND-07: each kind has its own fields and no others', async () => {
    const c = await item(A, 'concern');
    const u = await item(A, 'unknown');
    const r = await item(A, 'required');
    await decide(A, c, 'accepted', { bearer: 'project', ...END });
    await decide(A, c, 'accepted', { bearer: 'other_people', decidedOn: '2026-12-30', ...END });
    await decide(A, r, 'exception', { covers: 'part' });
    await decide(A, r, 'exception', { covers: 'all', ...END });
    await decide(A, u, 'not_examining', END);
    await decide(A, u, 'not_examining');
    await decide(A, c, 'no_longer_applies', { code: 'recorded_by_mistake' });
    const bad: [typeof c, string, Row][] = [
      [c, 'accepted', { bearer: 'project' }],
      [c, 'accepted', { bearer: 'other_people', ...END }],
      [c, 'accepted', END],
      [c, 'accepted', { bearer: 'project', covers: 'all', ...END }],
      [r, 'exception', {}],
      [r, 'exception', { covers: 'all', bearer: 'project' }],
      [u, 'not_examining', { code: 'x' }],
      [c, 'no_longer_applies', {}],
      [c, 'no_longer_applies', { code: 'other' }],
      [c, 'cannot_establish', { lookAgainOn: '2027-01-01' }],
      [c, 'ended', { code: 'worse' }],
      [c, 'other', {}],
    ];
    for (const [i, kind, more] of bad) await expect(decide(A, i, kind, more), `${kind} ${JSON.stringify(more)}`).rejects.toThrow(/item_decisions_kind_check/);
    await expect(decide(A, c, 'accepted', { bearer: 'project', lastDay: '2027-06-30' })).rejects.toThrow(/end_check/);
  });

  it('FR-FND-07: the texts are an object in JSON, which every page and document reads', async () => {
    const i = await item(A, 'concern');
    for (const texts of ['[]', '"x"', 'null', 'x', '']) await expect(decide(A, i, 'accepted', { bearer: 'project', texts, ...END }), texts).rejects.toThrow(/item_decisions_texts_check/);
    await decide(A, i, 'accepted', { bearer: 'project', texts: '{"reason":"Small."}', ...END });
  });

  it('FR-FND-07: a kind is refused on an item of a type that it does not fit', async () => {
    for (const type of ['unknown', 'required']) await expect(decide(A, await item(A, type), 'accepted', { bearer: 'project', ...END }), type).rejects.toThrow(/no decision for an item of type/);
    for (const type of ['concern', 'not_in_place', 'general']) await decide(A, await item(A, type), 'accepted', { bearer: 'project', ...END });
    for (const type of ['unknown', 'concern', 'not_in_place', 'general']) await expect(decide(A, await item(A, type), 'exception', { covers: 'all' }), type).rejects.toThrow(/no decision for an item of type/);
    await expect(decide(A, await item(A, 'required', { ruleBehind: 'no_exception' }), 'exception', { covers: 'all' })).rejects.toThrow(/no decision for an item of type/);
    for (const type of ['concern', 'required']) await expect(decide(A, await item(A, type), 'not_examining'), type).rejects.toThrow(/no decision for an item of type/);
  });

  it('FR-FND-07: the database gives the number and the stage of development, whatever the writer sends', async () => {
    const i = await item(A, 'concern');
    const first = await decide(A, i, 'accepted', { bearer: 'project', number: 7, stageFact: 9, ...END });
    await insert('project_metadata', A.org, { projectId: A.project, developmentStage: 'concept', updatedAt: new Date() });
    await asApp(A.org, `UPDATE project_metadata SET "developmentStage" = 'testing' WHERE "projectId" = $1`, [A.project]);
    const second = await decide(A, i, 'accepted', { bearer: 'project', ...END });
    const read = (id: string) => one(`SELECT number, "stageFact" FROM item_decisions WHERE id = $1`, [id]);
    expect([await read(first), await read(second)]).toEqual([{ number: 1, stageFact: 0 }, { number: 2, stageFact: 2 }]);
  });

  it('FR-FND-07: a decision is ended once, by one about the same item, and an ending is not ended', async () => {
    const [i, j] = [await item(A, 'concern'), await item(A, 'concern')];
    const d = await decide(A, i, 'accepted', { bearer: 'project', ...END });
    await expect(decide(A, j, 'ended', { code: 'by_hand', endsDecisionId: d })).rejects.toThrow(/cannot be ended, or is about something else/);
    const e = await decide(A, i, 'ended', { code: 'by_hand', endsDecisionId: d });
    await expect(decide(A, i, 'ended', { code: 'worse', endsDecisionId: d })).rejects.toThrow(/endsDecisionId_key/);
    await expect(decide(A, i, 'ended', { code: 'worse', endsDecisionId: e })).rejects.toThrow(/cannot be ended/);
  });

  it('FR-FND-07: names the answer that the person saw, which is one of the item’s question, and one decider at most', async () => {
    const [i, other] = [await item(A, 'concern'), await item(A, 'concern')];
    const more = { bearer: 'project', ...END };
    await expect(decide(A, i, 'accepted', { ...more, answerVersionId: null })).rejects.toThrow(/item_decisions_item_check/);
    await expect(decide(A, { ...i, dv: other.dv }, 'accepted', more)).rejects.toThrow(/of another project or question/);
    await expect(decide(A, i, 'accepted', { ...more, decidedByUserId: A.other, decidedByRole: 'funder' })).rejects.toThrow(/item_decisions_decider_check/);
  });

  it('FR-FND-07: two people who decide about one item at the same time get two numbers', async () => {
    const i = await item(A, 'concern');
    const [one_, two] = [0, 1].map(() => new Client({ connectionString: process.env.APP_DATABASE_URL, options: '' }));
    await Promise.all([one_.connect(), two.connect()]);
    try {
      const sql = `INSERT INTO item_decisions (id, "orgId", "projectId", stage, "questionId", "itemId", "answerVersionId", kind, bearer, "lastDay", "endsAt", "enteredById", "enteredByRole", "requestId", "requestDigest")
        VALUES (gen_random_uuid()::text, $1, $2, 'pre-processing', $3, $4, $5, 'accepted', 'project', '2027-06-30', '2027-06-30T21:00:00Z', $6, 'owner', gen_random_uuid(), 'd') RETURNING number`;
      const values = [A.org, A.project, i.q, i.id, i.dv, A.user];
      for (const c of [one_, two]) { await c.query('BEGIN'); await c.query(`SELECT set_config('app.current_org_id', $1, true)`, [A.org]); }
      const first = await one_.query(sql, values);
      const second = two.query(sql, values);
      await new Promise((r) => { setTimeout(r, 200); });
      await one_.query('COMMIT');
      expect([first.rows[0].number, (await second).rows[0].number]).toEqual([1, 2]);
      await two.query('COMMIT');
    } finally { await Promise.all([one_.end(), two.end()]); }
  });

  it('FR-FND-07: is about one item, one earlier finding or one question', async () => {
    const i = await item(A, 'concern');
    const old = await finding(A, null, { source: 'team', riskArea: null, title: 't' });
    const on = { questionId: null, itemId: null, answerVersionId: null, findingId: old };
    const first = await decide(A, i, 'accepted', { bearer: 'project', ...END, ...on });
    await insert('finding_events', A.org, { findingId: old, kind: 'reopened', byId: A.user, ...request() });
    const third = await decide(A, i, 'accepted', { bearer: 'project', ...END, ...on });
    const seq = async (id: string) => (await one(`SELECT "findingSeq" AS s FROM item_decisions WHERE id = $1`, [id])).s;
    expect([await seq(first), await seq(third)]).toEqual([1, 3]);
    await expect(decide(A, i, 'accepted', { bearer: 'project', ...END, findingId: old })).rejects.toThrow(/target_check/);
    await expect(decide(A, i, 'accepted', { bearer: 'project', ...END, ...on, findingId: i.f })).rejects.toThrow(/decided by its items/);
    const q = { itemId: null, answerVersionId: null };
    const ce = await decide(A, i, 'cannot_establish', { ...q, lookAgainOn: '2027-01-01', goOn: 'gap_stated' });
    await decide(A, i, 'ended', { ...q, code: 'by_hand', endsDecisionId: ce });
    await expect(decide(A, i, 'accepted', { ...q, bearer: 'project', ...END })).rejects.toThrow(/target_check/);
  });

  it('NFR-SEC-09: another organisation’s item, answer or project is not found, and rows are never changed', async () => {
    const [mine, theirs] = [await item(A, 'concern'), await item(B, 'concern')];
    const more = { bearer: 'project', ...END };
    await expect(decide(A, theirs, 'accepted', more)).rejects.toThrow(/not found/);
    await expect(decide(A, { ...mine, dv: theirs.dv }, 'accepted', more)).rejects.toThrow(/not found/);
    await expect(decide(A, mine, 'accepted', { ...more, projectId: A.project2 })).rejects.toThrow(/not an item of this project/);
    await expect(asApp(A.org, `INSERT INTO item_decisions (id, "orgId", "projectId", stage, "questionId", "itemId", "answerVersionId", kind, "enteredById", "enteredByRole", "requestId", "requestDigest")
      VALUES ('x', $1, $2, 'pre-processing', $3, $4, $5, 'not_examining', $6, 'owner', gen_random_uuid(), 'd')`, [B.org, B.project, theirs.q, theirs.id, theirs.dv, B.user])).rejects.toThrow(/row-level security/);
    const d = await decide(A, mine, 'accepted', more);
    expect(await asApp(B.org, `SELECT id FROM item_decisions WHERE id = $1`, [d])).toEqual([]);
    await expect(asApp(A.org, `UPDATE item_decisions SET bearer = 'project' WHERE id = $1`, [d])).rejects.toThrow(/permission denied/);
    await expect(owner.query(`UPDATE item_decisions SET bearer = 'other_people' WHERE id = $1`, [d])).rejects.toThrow(/append-only|refused/);
    await expect(owner.query(`DELETE FROM item_decisions WHERE id = $1`, [d])).rejects.toThrow(/append-only|refused/);
  });
});

describe('a second look at an action, and the notice before a last day', () => {
  const action = (findingId: string, more: Row) => insert('mitigation_versions', A.org, { findingId, mitigationId: randomUUID(), versionNumber: 1, what: 'w', ownerUserId: A.user, dueDate: '2027-01-01',
    status: 'done', kind: 'action', enteredById: A.user, enteredByRole: 'owner', ...request(), ...more });
  const confirm = (versionId: string, by: string) => insert('action_confirmations', A.org, { versionId, confirmedById: by, confirmedByRole: 'admin', ...request() });

  it('FR-FND-03: is by somebody who neither owned the action nor marked it done, of a version that is done, once', async () => {
    const f = await finding(A, 'unknown');
    const done = await action(f, { heldBy: 'The ethics committee', askedOn: '2026-12-01' });
    await expect(confirm(done, A.user)).rejects.toThrow(/owned the action or marked it done/);
    await confirm(done, A.other);
    await expect(confirm(done, A.other)).rejects.toThrow(/duplicate key/);
    await expect(confirm(await action(f, { status: 'planned' }), A.other)).rejects.toThrow(/is not done/);
    await expect(confirm(await action(f, { ownerUserId: A.other }), A.other)).rejects.toThrow(/owned the action/);
    await expect(confirm(await action(f, { enteredById: A.other }), A.other)).rejects.toThrow(/marked it done/);
  });

  it('FR-NOT-01: one notice for a person and a day counts as sent, and two runs cannot claim one attempt', async () => {
    const log = (attempt: number, outcome: string) => insert('end_notice_log', A.org, { projectId: A.project, lastDay: '2027-06-30', userId: A.user, attempt, outcome });
    await log(1, 'claimed'); await log(1, 'sent');
    await expect(log(1, 'claimed')).rejects.toThrow(/duplicate key/);
    await expect(log(2, 'sent')).rejects.toThrow(/one_sent_key/);
  });
});

describe('erasing', () => {
  it('FR-REV-08: clears the texts of a decision, of a report from outside and of the party that holds an action, and what could guess them', async () => {
    const i = await item(A, 'concern');
    const d = await decide(A, i, 'accepted', { bearer: 'project', texts: '{"why":"ZZMARK"}', ...END });
    const f = await finding(A, null, { source: 'team', riskArea: null, title: 't', reportedBy: 'ZZMARK', reportedHow: 'ZZMARK' });
    const m = await insert('mitigation_versions', A.org, { findingId: f, mitigationId: randomUUID(), versionNumber: 1, what: 'w', ownerUserId: A.user, dueDate: '2027-01-01', status: 'planned', kind: 'action',
      enteredById: A.user, enteredByRole: 'owner', heldBy: 'ZZMARK', ...request() });
    for (const [table, id, field] of [['item_decisions', d, 'texts'], ['findings', f, 'reportedBy'], ['findings', f, 'reportedHow'], ['mitigation_versions', m, 'heldBy']] as const) {
      await owner.query(ERASE, [A.org, table, id, field]);
      const row = await one(`SELECT "${field}" AS v, "${field}Salt" AS s, "requestDigest" AS d FROM ${table} WHERE id = $1`, [id]);
      expect([row.v, row.s], `${table}.${field}`).toEqual([null, null]);
      expect(row.d, table).not.toMatch(/^[0-9a-f]{64}$/);
    }
  });
});
const ERASE = `SELECT erase_text_field($1, $2, $3, $4, 'ER-1', 'INSTR-1')`;
