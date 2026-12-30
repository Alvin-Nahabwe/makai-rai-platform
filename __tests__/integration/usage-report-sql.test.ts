import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client } from 'pg';
import { loadContent, questionsInStage } from '@/lib/content/loader';
import { resetDb, testDb } from '../helpers/db';
import { withTriggersDisabled } from '../helpers/triggers';
import {
  addAcceptedRisk, addDecision, addEvidence, addFinding, addIssuedDocument, addMitigationVersion, addProject, addSealRow, addStageReview,
  buildOrg, buildPlatformAdmin, type FixtureDecision, type OrgFixture,
} from '../helpers/recordFixture';

// The real content, to name real question ids.
vi.unmock('@/lib/content/root');
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

/**
 * ops/host/makrai-usage-report.sql, run on a real Postgres inside BEGIN READ ONLY, with psql's :'name'
 * variables replaced by the quoted literals psql makes of them (as auditlog-rows-query.test.ts does).
 *
 * Dates are relative to today (Kampala), because rows the fixtures stamp "now" (findings, reviews, documents)
 * must fall inside the window whenever this runs.
 */

const SQL_FILE = 'ops/host/makrai-usage-report.sql';
const kampalaToday = new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Kampala' });
/** The Kampala calendar date n days before today. */
const day = (n: number) => new Date(Date.parse(`${kampalaToday}T12:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
/** hh:mm UTC on that day; before 21:00 UTC it is the same Kampala day. */
const at = (n: number, hhmm: string) => `${day(n)}T${hhmm}:00Z`;

const content = loadContent('5.3.0');
const GATE = 'Q-PP-GATE-SENSITIVE';
const GATED = ['Q-PP-13', 'Q-PP-14'];
const pre = questionsInStage(content, 'pre-processing').map((q) => q.id);
const others = pre.filter((id) => id !== GATE && !GATED.includes(id));
const inQ = questionsInStage(content, 'in-processing').map((q) => q.id);
const SALT = 'a'.repeat(32);

type Vars = Record<string, string>;
let client: Client;
let contentVersionId: string;
let vars: Vars;
let a: OrgFixture;
let b: OrgFixture;
let c: OrgFixture;
const names: string[] = [];
const ids: Record<string, string> = {};
const stamps: [string, string][] = [];

function sqlWith(v: Vars): string {
  let sql = readFileSync(SQL_FILE, 'utf8');
  for (const [k, val] of Object.entries(v)) {
    expect(val).not.toContain("'");
    sql = sql.replaceAll(`:'${k}'`, `'${val}'`);
  }
  expect(sql, 'every psql variable is given').not.toContain(":'");
  return sql;
}

/** Runs the report as the script would, in a read-only transaction that is always rolled back. */
async function runReport(over: Vars = {}, then?: string) {
  await client.query('BEGIN READ ONLY');
  try {
    const res = await client.query(sqlWith({ ...vars, ...over }));
    const results = Array.isArray(res) ? res : [res];
    const rows = results[results.length - 1].rows;
    expect(rows, 'exactly one line of output').toHaveLength(1);
    const data = Object.values(rows[0])[0] as Report;
    if (then !== undefined) await client.query(then);
    return { data, text: JSON.stringify(data) };
  } finally {
    await client.query('ROLLBACK');
  }
}

interface StageRow { applies: boolean; answered: number; recordable: number; complete: boolean; first_save: string | null; last_save: string | null; active_minutes: number; minutes_per_answered: number | null }
interface Row {
  project: string; org: string; archived: boolean; created_on: string; development_stage: string | null; members: number; savers: number; saves: number;
  withdrawals: number; saves_per_answered: number | null; status_mix: Record<string, number>; stages: Record<'pre' | 'in' | 'post', StageRow>;
  save_days: number; save_days_outside_facilitated: number; findings: number; open_mitigations: number; accepted_risks: number; evidence: number;
  reviews: number; seals: number; documents: number; days_since_last_save: number; stalled: boolean;
}
interface Report {
  window: { since: string; until: string; timezone: string; facilitated: string[] };
  funnel: { created: number; answered_any: number; stage_started: Record<string, number>; stage_complete: Record<string, number>; review_started: number; sealed: number; document_issued: number };
  projects: Row[];
}

const hashOf = (id: string, salt = SALT) => createHash('sha256').update(salt + id).digest('hex').slice(0, 12);
const rowOf = (data: Report, id: string) => data.projects.find((r) => r.project === hashOf(id));

async function newProject(fx: OrgFixture, createdAt: string, opts: { stage?: 'concept' | 'testing'; archived?: boolean; by?: 'owner' | 'viewer' } = {}) {
  const p = await addProject(fx, { archived: opts.archived, by: opts.by });
  const row = await testDb.project.findUniqueOrThrow({ where: { id: p.id }, select: { name: true } });
  names.push(row.name);
  await withTriggersDisabled('projects', () => testDb.project.update({ where: { id: p.id }, data: { createdAt: new Date(createdAt) } }));
  if (opts.stage) await testDb.projectMetadata.create({ data: { orgId: fx.org.id, projectId: p.id, developmentStage: opts.stage } });
  return p.id;
}

async function save(fx: OrgFixture, projectId: string, d: Omit<FixtureDecision, 'contentVersionId'>, when: string) {
  const r = await addDecision(fx, projectId, { ...d, contentVersionId });
  stamps.push([r.id, when]);
  return r;
}

async function flush() {
  await withTriggersDisabled('decision_versions', async () => {
    for (const [id, when] of stamps) await testDb.decisionVersion.update({ where: { id }, data: { receivedAt: new Date(when) } });
  });
  stamps.length = 0;
}

const minute = (n: number, base = '09:00') => {
  const [h, m] = base.split(':').map(Number);
  const t = h * 60 + m + n;
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
};

beforeAll(async () => {
  await resetDb();
  client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  contentVersionId = (await testDb.frameworkVersion.findUniqueOrThrow({ where: { semver: '5.3.0' } })).id;

  a = await buildOrg({ label: 'a' });
  b = await buildOrg({ label: 'b' });
  c = await buildOrg({ label: 'c' });
  const synth = await buildOrg({ label: 'syn' });
  const deleted = await buildOrg({ label: 'del' });
  names.push(a.org.name, b.org.name, c.org.name, synth.org.name, deleted.org.name);
  await testDb.organization.update({ where: { id: deleted.org.id }, data: { deletedAt: new Date() } });
  await testDb.membership.update({ where: { orgId_userId: { orgId: b.org.id, userId: b.members.viewer.userId } }, data: { status: 'suspended' } });
  const syntheticEmail = 'synthetic-monitor@fixture.test';
  await testDb.user.update({ where: { id: a.members.viewer.userId }, data: { email: syntheticEmail } });
  const admin = await buildPlatformAdmin();

  // P1: concept project (only pre applies), gate "no": 20 recordable, all answered. Saved 21 times 5 minutes apart
  // (Q-PP-13 first, answered before the gate went "no", so it counts nowhere), then once at 22:30 UTC = the next Kampala day.
  ids.p1 = await newProject(a, at(2, '08:00'), { stage: 'concept' });
  let i = 0;
  await save(a, ids.p1, { stage: 'pre-processing', questionId: 'Q-PP-13', status: 'done' }, at(2, minute(5 * i++)));
  await save(a, ids.p1, { stage: 'pre-processing', questionId: GATE, scopeAnswer: 'no' }, at(2, minute(5 * i++)));
  for (const q of others) await save(a, ids.p1, { stage: 'pre-processing', questionId: q, status: 'done' }, at(2, minute(5 * i++)));
  await save(a, ids.p1, { stage: 'pre-processing', questionId: others[0], status: 'done' }, at(2, '22:30'));
  await addEvidence(a, ids.p1, { kind: 'link', url: 'https://example.test/e' });
  const f1 = await addFinding(a, ids.p1, { stage: 'pre-processing', source: 'team' });
  await addMitigationVersion(a, f1.id, { status: 'planned', owner: 'owner', dueDate: day(-30) });
  const m2 = await addMitigationVersion(a, f1.id, { status: 'in_progress', owner: 'owner', dueDate: day(-30) });
  await addMitigationVersion(a, f1.id, { mitigationId: m2.mitigationId, status: 'done', owner: 'owner', dueDate: day(-30) });
  await addAcceptedRisk(a, f1.id, {});
  // The same finding accepted again as risks are accepted now, and that acceptance ended by hand; the end is no acceptance.
  const decision = { orgId: a.org.id, projectId: ids.p1, stage: 'pre-processing', findingId: f1.id, enteredById: a.members.owner.userId, enteredByRole: 'owner' as const, requestDigest: 'x' };
  const accepted = await testDb.itemDecision.create({ data: {
    ...decision, number: 1, kind: 'accepted', bearer: 'other_people', decidedOn: new Date(day(1)), decidedByRole: 'supervisor', lastDay: new Date(day(-30)), endsAt: new Date(at(-30, '21:00')), texts: '{"reason":"fixture"}', requestId: randomUUID(),
  } });
  await testDb.itemDecision.create({ data: { ...decision, number: 2, kind: 'ended', code: 'by_hand', endsDecisionId: accepted.id, texts: '{"reason":"fixture"}', requestId: randomUUID() } });
  const rev = await addStageReview(a, ids.p1, { stage: 'pre-processing' });
  const seal = await addSealRow(a, rev.id, { contentVersionId });
  // One document withdrawn now, one withdrawn two days from now: a report that ends today does not see the second withdrawal.
  const withdrawnNow = await addIssuedDocument(a, rev.id, { documentType: 'data_card', sealIds: [seal.id] });
  const withdrawnLater = await addIssuedDocument(a, rev.id, { documentType: 'data_card', sealIds: [seal.id] });
  for (const doc of [withdrawnNow, withdrawnLater]) {
    await testDb.documentEvent.create({ data: {
      orgId: a.org.id, documentId: doc.id, kind: 'withdrawn', reason: 'fixture', byId: a.members.owner.userId, requestId: randomUUID(), requestDigest: 'x',
    } });
  }
  // The database stamps the event time; move the second one two days on.
  await withTriggersDisabled('document_events', () => testDb.documentEvent.updateMany({
    where: { documentId: withdrawnLater.id }, data: { at: new Date(Date.now() + 2 * 86_400_000) },
  }));

  // P2: testing project, gate "not sure": 22 recordable, 5 answered in pre.
  ids.p2 = await newProject(b, at(3, '08:00'), { stage: 'testing' });
  i = 0;
  const t2 = () => at(3, minute(i++ * 2));
  await save(b, ids.p2, { stage: 'pre-processing', questionId: GATE, scopeAnswer: 'not_sure' }, t2());
  await save(b, ids.p2, { stage: 'pre-processing', questionId: 'Q-PP-13', status: 'done' }, t2());
  await save(b, ids.p2, { stage: 'pre-processing', questionId: others[0], status: 'done', by: 'admin' }, t2());
  await save(b, ids.p2, { stage: 'pre-processing', questionId: others[1], status: 'partly' }, t2());
  await save(b, ids.p2, { stage: 'pre-processing', questionId: others[2], status: 'not_yet' }, t2());
  // answered, then withdrawn: unanswered
  await save(b, ids.p2, { stage: 'pre-processing', questionId: others[3], status: 'done' }, t2());
  await save(b, ids.p2, { stage: 'pre-processing', questionId: others[3], status: 'withdrawn', withdrawalCode: 'entered_in_error' }, t2());
  // a test_entry withdrawal: not a counted withdrawal
  await save(b, ids.p2, { stage: 'pre-processing', questionId: others[4], status: 'withdrawn', withdrawalCode: 'test_entry' }, t2());
  // answered in in-processing, then re-answered under post-processing: counted once, in post
  await save(b, ids.p2, { stage: 'in-processing', questionId: inQ[0], status: 'done' }, t2());
  await save(b, ids.p2, { stage: 'post-processing', questionId: inQ[0], status: 'done' }, t2());

  // P3: no saves at all, archived.
  ids.p3 = await newProject(a, at(1, '08:00'), { archived: true });

  // P4: created before the window, one counted save inside it.
  ids.p4 = await newProject(b, at(20, '08:00'));
  await save(b, ids.p4, { stage: 'pre-processing', questionId: others[0], status: 'done' }, at(2, '10:00'));

  // P8: created before the window, its only save in the window is the synthetic user's: absent.
  ids.p8 = await newProject(a, at(20, '08:00'));
  await save(a, ids.p8, { stage: 'pre-processing', questionId: others[0], status: 'done', by: 'viewer' }, at(2, '10:00'));
  await save(a, ids.p8, { stage: 'pre-processing', questionId: others[1], status: 'done', by: 'viewer' }, at(2, '10:05'));
  await save(a, ids.p8, { stage: 'pre-processing', questionId: others[2], status: 'done', by: 'viewer' }, at(2, '10:06'));

  // P9: a real user's project created at 22:30 UTC (the next Kampala day); its only saves are the synthetic user's.
  ids.p9 = await newProject(a, at(2, '22:30'));
  await save(a, ids.p9, { stage: 'pre-processing', questionId: others[0], status: 'done', by: 'viewer' }, at(2, '23:00'));
  // P10: created at 01:00 UTC (04:00 Kampala, same day). A counted answer is superseded by the synthetic user's later
  // version: that question reads unanswered. A second question stays answered.
  ids.p10 = await newProject(a, at(2, '01:00'));
  await save(a, ids.p10, { stage: 'pre-processing', questionId: others[0], status: 'done' }, at(2, '09:00'));
  await save(a, ids.p10, { stage: 'pre-processing', questionId: others[1], status: 'done' }, at(2, '09:05'));
  await save(a, ids.p10, { stage: 'pre-processing', questionId: others[0], status: 'done', by: 'viewer' }, at(2, '10:00'));

  // P11 (org b, created before the window): test entries, as the app writes them (an answer, then a withdrawal of it).
  // others[0]: saved, withdrawn as test_entry, saved again: only the third version counts.
  // others[1]: saved, withdrawn in error, saved, withdrawn as test_entry: the first version counts, the third does not.
  // others[2]: saved and withdrawn as test_entry on day(1): that day has no counted save.
  ids.p11 = await newProject(b, at(20, '08:00'));
  await save(b, ids.p11, { stage: 'pre-processing', questionId: others[0], status: 'done' }, at(2, '10:00'));
  await save(b, ids.p11, { stage: 'pre-processing', questionId: others[0], status: 'withdrawn', withdrawalCode: 'test_entry' }, at(2, '10:10'));
  await save(b, ids.p11, { stage: 'pre-processing', questionId: others[0], status: 'done' }, at(2, '10:20'));
  await save(b, ids.p11, { stage: 'pre-processing', questionId: others[1], status: 'done' }, at(2, '10:30'));
  await save(b, ids.p11, { stage: 'pre-processing', questionId: others[1], status: 'withdrawn', withdrawalCode: 'entered_in_error' }, at(2, '10:35'));
  await save(b, ids.p11, { stage: 'pre-processing', questionId: others[1], status: 'done' }, at(2, '10:40'));
  await save(b, ids.p11, { stage: 'pre-processing', questionId: others[1], status: 'withdrawn', withdrawalCode: 'test_entry' }, at(2, '10:45'));
  await save(b, ids.p11, { stage: 'pre-processing', questionId: others[2], status: 'done' }, at(1, '11:00'));
  await save(b, ids.p11, { stage: 'pre-processing', questionId: others[2], status: 'withdrawn', withdrawalCode: 'test_entry' }, at(1, '11:05'));
  // P12 (org b, created before the window): its only activity in the window is a test entry and its withdrawal: absent.
  ids.p12 = await newProject(b, at(20, '08:00'));
  await save(b, ids.p12, { stage: 'pre-processing', questionId: others[0], status: 'done' }, at(2, '12:00'));
  await save(b, ids.p12, { stage: 'pre-processing', questionId: others[0], status: 'withdrawn', withdrawalCode: 'test_entry' }, at(2, '12:05'));

  // The synthetic user's own project, the platform administrator's project, the synthetic project id, the excluded org's project.
  ids.synthUser = await newProject(a, at(1, '08:00'), { by: 'viewer' });
  await save(a, ids.synthUser, { stage: 'pre-processing', questionId: others[0], status: 'done', by: 'viewer' }, at(1, '09:00'));
  ids.adminProject = (await testDb.project.create({ data: { orgId: a.org.id, name: 'Admin project', createdById: admin.userId } })).id;
  names.push('Admin project');
  await testDb.decisionVersion.create({ data: {
    orgId: a.org.id, projectId: ids.adminProject, stage: 'pre-processing', questionId: others[0], contentVersionId, versionNumber: 1, status: 'done',
    optionsInPlace: [], enteredById: admin.userId, enteredByRole: 'owner', requestId: randomUUID(), requestDigest: 'x',
  } });
  ids.synthProject = await newProject(a, at(1, '08:00'));
  await save(a, ids.synthProject, { stage: 'pre-processing', questionId: others[0], status: 'done' }, at(1, '09:00'));
  ids.synthOrg = await newProject(synth, at(1, '08:00'));
  await save(synth, ids.synthOrg, { stage: 'pre-processing', questionId: others[0], status: 'done' }, at(1, '09:00'));
  ids.deletedOrg = await newProject(deleted, at(1, '08:00'));
  ids.excluded = await newProject(c, at(1, '08:00'));
  await save(c, ids.excluded, { stage: 'pre-processing', questionId: others[0], status: 'done' }, at(1, '09:00'));
  await flush();

  vars = {
    since: day(3), until: day(0), facilitated: day(2), stalled_days: '2', salt: SALT,
    synthetic_project_id: ids.synthProject, synthetic_org_slug: synth.org.slug, synthetic_email: syntheticEmail,
    exclude_orgs: `${c.org.slug},no-such-org`,
  };
});

afterAll(async () => {
  await client?.end();
});

describe('usage report SQL', () => {
  it('echoes the window and prints one JSON line', async () => {
    const { data } = await runReport();
    expect(data.window).toEqual({ since: day(3), until: day(0), timezone: 'Africa/Kampala', facilitated: [day(2)] });
  });

  it('counts the funnel over the five projects created in the window', async () => {
    const { data } = await runReport();
    expect(data.funnel).toEqual({
      created: 5, answered_any: 3,
      stage_started: { pre: 3, in: 0, post: 1 },
      stage_complete: { pre: 1, in: 0, post: 0 },
      review_started: 1, sealed: 1, document_issued: 1,
    });
  });

  it('lists exactly the real projects: admin, synthetic, deleted and excluded ones are absent', async () => {
    const { data } = await runReport();
    expect(data.projects.map((r) => r.project).sort()).toEqual([ids.p1, ids.p2, ids.p3, ids.p4, ids.p9, ids.p10, ids.p11].map((id) => hashOf(id)).sort());
  });

  it('pre-processing: gate no leaves 20 recordable and the project complete; its gated answer counts nowhere', async () => {
    const r = rowOf((await runReport()).data, ids.p1)!;
    expect(r.stages.pre).toMatchObject({ applies: true, answered: 20, recordable: 20, complete: true });
    expect(r.stages.in.applies).toBe(false);
    expect(r.stages.post.applies).toBe(false);
    expect(r.development_stage).toBe('concept');
    expect(r.org).toBe(hashOf(a.org.id));
  });

  it('a "no" that the project form contradicts leaves 22, once findings by type are published', async () => {
    const typed = 'fv_ur_typed';
    const form = (processesPersonalData: boolean | null) => testDb.projectMetadata.updateMany({ where: { projectId: ids.p1 }, data: { processesPersonalData } });
    const before = await testDb.frameworkVersion.findMany({ where: { status: 'published' }, select: { id: true } });
    const stage = async () => { const { answered, recordable } = rowOf((await runReport()).data, ids.p1)!.stages.pre; return [answered, recordable]; };
    try {
      await form(true);
      expect(await stage(), 'published: 5.3.0').toEqual([20, 20]);
      await testDb.frameworkVersion.updateMany({ where: { status: 'published' }, data: { status: 'deprecated' } });
      await testDb.frameworkVersion.create({ data: { id: typed, semver: '5.4.0', contentHash: 'typed', publishedAt: new Date(), status: 'published' } });
      expect(await stage(), 'the answer to Q-PP-13 counts again').toEqual([21, 22]);
      for (const says of [false, null]) { await form(says); expect(await stage(), `the form says ${says}`).toEqual([20, 20]); }
    } finally {
      await form(null);
      await testDb.frameworkVersion.deleteMany({ where: { id: typed } });
      await testDb.frameworkVersion.updateMany({ where: { id: { in: before.map((v) => v.id) } }, data: { status: 'published' } });
    }
  });

  it('gate not sure leaves 22 recordable; a re-answer under another stage counts once; a withdrawn current version is unanswered', async () => {
    const r = rowOf((await runReport()).data, ids.p2)!;
    expect(r.stages.pre).toMatchObject({ applies: true, answered: 5, recordable: 22, complete: false });
    expect(r.stages.in).toMatchObject({ answered: 0, recordable: 22 });
    expect(r.stages.post).toMatchObject({ answered: 1, recordable: 23 });
    expect(r.status_mix).toEqual({ done: 3, partly: 1, not_yet: 1, not_applicable: 0, gate: 1 });
  });

  it('counts withdrawals except test_entry, saves, savers and members', async () => {
    const r = rowOf((await runReport()).data, ids.p2)!;
    expect(r.withdrawals).toBe(1);
    expect(r.saves).toBe(8);
    expect(r.savers).toBe(2);
    expect(r.saves_per_answered).toBeCloseTo(8 / 6, 2);
    expect(r.members).toBe(4); // one of five is suspended
  });

  it('a test_entry withdrawal voids the versions it withdrew, back to the previous withdrawal, and nothing saved after it', async () => {
    const r = rowOf((await runReport()).data, ids.p11)!;
    expect(r.saves).toBe(2); // others[0] third version, others[1] first version
    expect(r.savers).toBe(1);
    expect(r.withdrawals).toBe(1); // the entered_in_error one only
    expect(r.save_days).toBe(1); // day(1) held only a test entry
    expect(r.save_days_outside_facilitated).toBe(0); // day(2) is facilitated
    expect(r.days_since_last_save).toBe(2); // the last counted save is on day(2), not day(1)
    expect(r.stages.pre).toMatchObject({ answered: 1, first_save: day(2), last_save: day(2) });
    expect(r.stages.pre.active_minutes).toBeCloseTo(10, 1); // 10:20 to 10:30
    expect(r.saves_per_answered).toBeCloseTo(2, 2);
    expect(r.status_mix.done).toBe(1);
    const notFacilitated = rowOf((await runReport({ facilitated: '' })).data, ids.p11)!;
    expect(notFacilitated.save_days_outside_facilitated).toBe(1);
  });

  it('a project whose only activity in the window is a test entry and its withdrawal stays out of the rows', async () => {
    expect(rowOf((await runReport()).data, ids.p12)).toBeUndefined();
  });

  it('a withdrawal of a document after the "until" day changes neither documents nor the funnel', async () => {
    const early = await runReport({ until: day(-3) }); // the second withdrawal is on day(-2)
    expect(rowOf(early.data, ids.p1)!.documents).toBe(0);
    expect(early.data.funnel.document_issued).toBe(0);
    const today = await runReport();
    expect(rowOf(today.data, ids.p1)!.documents).toBe(1);
    expect(today.data.funnel.document_issued).toBe(1);
  });

  it('members leaves out the platform administrator and the synthetic user', async () => {
    // Organisation a has five active members; its viewer is the synthetic user.
    expect(rowOf((await runReport()).data, ids.p1)!.members).toBe(4);
    expect(rowOf((await runReport({ synthetic_email: '' })).data, ids.p1)!.members).toBe(5);
  });

  it('a counted save in the window pulls in a project created before it; one with only the synthetic user\'s saves stays out', async () => {
    const { data } = await runReport();
    const r = rowOf(data, ids.p4)!;
    expect(r).toMatchObject({ created_on: day(20), saves: 1, savers: 1 });
    expect(rowOf(data, ids.p8)).toBeUndefined();
  });

  it('days are Kampala days, and days outside the facilitated dates are counted separately', async () => {
    const r = rowOf((await runReport()).data, ids.p1)!;
    // 21 saves on day(2); the 22:30 UTC save is day(1) in Kampala.
    expect(r.save_days).toBe(2);
    expect(r.save_days_outside_facilitated).toBe(1);
    expect(r.stages.pre).toMatchObject({ first_save: day(2), last_save: day(1) });
    expect(r.days_since_last_save).toBe(1);
    const two = rowOf((await runReport({ facilitated: `${day(2)},${day(1)}` })).data, ids.p1)!;
    expect(two.save_days_outside_facilitated).toBe(0);
    const none = rowOf((await runReport({ facilitated: '' })).data, ids.p1)!;
    expect(none.save_days_outside_facilitated).toBe(2);
  });

  it('adds only gaps of 30 minutes or less into active minutes', async () => {
    const r = rowOf((await runReport()).data, ids.p1)!;
    // 20 five-minute gaps; the gap to the 22:30 save is hours long.
    expect(r.stages.pre.active_minutes).toBeCloseTo(100, 1);
    expect(r.stages.pre.minutes_per_answered).toBeCloseTo(5, 1);
    const empty = rowOf((await runReport()).data, ids.p3)!;
    expect(empty.stages.pre.minutes_per_answered).toBeNull();
    expect(empty.saves_per_answered).toBeNull();
  });

  it('flags stalled both ways, counting a project without saves from its creation day', async () => {
    const stalledAt = async (days: string) => (await runReport({ stalled_days: days })).data;
    let d = await stalledAt('2');
    expect(rowOf(d, ids.p2)).toMatchObject({ days_since_last_save: 3, stalled: true });
    expect(rowOf(d, ids.p3)).toMatchObject({ days_since_last_save: 1, stalled: false });
    expect(rowOf(d, ids.p1)!.stalled).toBe(false); // every applicable stage is complete
    d = await stalledAt('3');
    expect(rowOf(d, ids.p2)!.stalled).toBe(false);
    d = await stalledAt('0');
    expect(rowOf(d, ids.p3)!.stalled).toBe(true);
    expect(rowOf(d, ids.p1)!.stalled).toBe(false);
  });

  it('reads created_on as the Kampala day, also for a project created between 00:00 and 06:00 there', async () => {
    const { data } = await runReport();
    expect(rowOf(data, ids.p9)!.created_on).toBe(day(1)); // 22:30 UTC is 01:30 the next day
    expect(rowOf(data, ids.p10)!.created_on).toBe(day(2)); // 01:00 UTC is 04:00 the same day
  });

  it('keeps a project whose only saves are by excluded users in the funnel and rows, with nothing answered, started or complete', async () => {
    const r = rowOf((await runReport()).data, ids.p9)!;
    expect(r).toMatchObject({ saves: 0, savers: 0, saves_per_answered: null, stalled: false });
    expect(r.status_mix).toEqual({ done: 0, partly: 0, not_yet: 0, not_applicable: 0, gate: 0 });
    for (const k of ['pre', 'in', 'post'] as const) expect(r.stages[k]).toMatchObject({ answered: 0, complete: false });
  });

  it('reads a question unanswered when an excluded user\'s later version supersedes a counted answer', async () => {
    const r = rowOf((await runReport()).data, ids.p10)!;
    expect(r.stages.pre.answered).toBe(1);
    expect(r.status_mix.done).toBe(1);
    expect(r.saves).toBe(2);
    expect(r.saves_per_answered).toBeCloseTo(2, 2);
  });

  it('flags an archived project and keeps it in the rows', async () => {
    const { data } = await runReport();
    expect(rowOf(data, ids.p3)).toMatchObject({ archived: true, saves: 0, created_on: day(1) });
    expect(rowOf(data, ids.p1)!.archived).toBe(false);
  });

  it('counts findings, open mitigations, accepted risks, evidence, reviews, seals and documents not withdrawn', async () => {
    const r = rowOf((await runReport()).data, ids.p1)!;
    expect(r).toMatchObject({ findings: 1, open_mitigations: 1, accepted_risks: 2, evidence: 1, reviews: 1, seals: 1, documents: 1 });
  });

  it('leaves out an organisation named in exclude_orgs; a slug that matches nothing changes nothing', async () => {
    const withC = (await runReport({ exclude_orgs: '' })).data;
    expect(rowOf(withC, ids.excluded)).toBeDefined();
    expect((await runReport({ exclude_orgs: 'no-such-org' })).data).toEqual(withC);
    const without = (await runReport()).data;
    expect(rowOf(without, ids.excluded)).toBeUndefined();
    expect(without.projects).toHaveLength(withC.projects.length - 1);
  });

  it('prints zeros and empty lists for a window with no projects', async () => {
    const { data } = await runReport({ since: '2001-01-01', until: '2001-01-31', facilitated: '' });
    expect(data.projects).toEqual([]);
    expect(data.window.facilitated).toEqual([]);
    expect(data.funnel).toEqual({
      created: 0, answered_any: 0, stage_started: { pre: 0, in: 0, post: 0 }, stage_complete: { pre: 0, in: 0, post: 0 },
      review_started: 0, sealed: 0, document_issued: 0,
    });
  });

  it('prints no raw id, no address and no seeded name', async () => {
    const { text } = await runReport({ exclude_orgs: '' });
    expect(text).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/i);
    expect(text).not.toContain('@');
    for (const n of names) expect(text).not.toContain(n);
    for (const k of Object.keys(ids)) expect(text).not.toContain(ids[k]);
  });

  it('hashes an id the same on every run and differently under another salt', async () => {
    const one = rowOf((await runReport()).data, ids.p1)!;
    const two = rowOf((await runReport()).data, ids.p1)!;
    expect(one.project).toBe(two.project);
    expect(one.project).toMatch(/^[0-9a-f]{12}$/);
    const other = (await runReport({ salt: 'b'.repeat(32) })).data;
    expect(other.projects.some((r) => r.project === one.project)).toBe(false);
    expect(rowOf(other, ids.p1) ?? null).toBeNull();
    expect(other.projects.some((r) => r.project === hashOf(ids.p1, 'b'.repeat(32)))).toBe(true);
  });

  it('refuses a decision from a content version missing from the count table', async () => {
    await testDb.frameworkVersion.create({ data: { id: 'fv_ur_unknown', semver: '9.9.9', contentHash: 'x', publishedAt: new Date(), status: 'published' } });
    const pid = await newProject(a, at(1, '08:00'));
    const row = await addDecision(a, pid, { stage: 'pre-processing', questionId: others[0], status: 'done', contentVersionId: 'fv_ur_unknown' });
    try {
      await expect(runReport()).rejects.toThrow('usage report: content version 9.9.9 is not in the count table');
    } finally {
      await withTriggersDisabled('decision_versions', () => testDb.decisionVersion.delete({ where: { id: row.id } }));
      await testDb.project.delete({ where: { id: pid } });
      await testDb.frameworkVersion.delete({ where: { id: 'fv_ur_unknown' } });
    }
  });

  it('cannot write: an INSERT after the report in the same transaction is refused', async () => {
    await expect(runReport({}, `INSERT INTO platform_events ("actorId", action, "targetUserId") VALUES ('x', 'x', 'x')`))
      .rejects.toThrow('cannot execute INSERT in a read-only transaction');
  });
});
