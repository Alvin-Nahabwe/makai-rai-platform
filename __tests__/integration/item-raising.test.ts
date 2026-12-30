import { beforeEach, describe, expect, it } from 'vitest';
import cases from '@/__tests__/fixtures/findings/item-rule-cases.json';
import { withOrg } from '@/lib/data/tenant';
import { DOES_NOT_APPLY_BY_OWNER } from '@/lib/decision/copy';
import { resetDb, testDb } from '../helpers/db';
import { useFixtureContent } from '../helpers/content';
import { captureLogs } from '../helpers/logCapture';
import { answer, gate, itemsOf, onList, type Answer } from '../helpers/itemSave';
import { addProject, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

/** What a saved answer puts on the list of open items, and what takes it off again (FR-FND-01, FR-FND-06), through the service that the page calls. */
let fx: OrgFixture;
beforeEach(async () => { await resetDb(); await useFixtureContent('0.0.8-fixture'); fx = await buildOrg(); });

const findings = (projectId: string) => testDb.finding.findMany({ where: { projectId }, include: { lines: { orderBy: { number: 'asc' } } }, orderBy: [{ raisedAt: 'asc' }, { id: 'asc' }] });

type Step = { answer?: Answer & { waived?: boolean }; kind?: string; decide?: string };
/** The histories that need answers alone: no decision, no waiver, and one kind of question throughout. */
const plain = (cases as { history: string; steps: Step[]; counts: Record<string, string> }[]).filter((c) =>
  c.steps.every((s) => s.answer !== undefined && s.answer.waived !== true) && new Set(c.steps.map((s) => s.kind)).size === 1);
const QUESTION: Record<string, string> = { examination: 'Q-IP-14', safeguard: 'Q-PO-03', rule: 'Q-PP-21', general: 'Q-PP-15' };

describe('the list after a history of answers', () => {
  it('has 57 histories of answers alone', () => { expect(plain).toHaveLength(57); });
  it.each(plain.map((c) => [c.history, c] as const))('%s', async (_h, c) => {
    const p = await addProject(fx);
    for (const s of c.steps) await answer(fx, p.id, QUESTION[s.kind!], s.answer!);
    expect(await onList(fx, p.id)).toEqual(c.counts);
  });
});

describe('where an item stands', () => {
  it('puts questions of one area and type on one finding, and gives each problem a finding of its own', async () => {
    const p = await addProject(fx);
    // Both are of the area IP-01; Q-IP-07 is of IP-03.
    for (const q of ['Q-IP-02', 'Q-IP-19', 'Q-IP-07']) await answer(fx, p.id, q, { status: 'not_yet' }, { by: 'assessor' });
    for (const q of ['Q-IP-13', 'Q-IP-15']) await answer(fx, p.id, q, { status: 'done', result: 'concern' }, { by: 'assessor' });
    expect((await findings(p.id)).map((f) => [f.source, f.type, f.riskArea, f.questionId, f.lines.map((l) => [l.questionId, l.number, l.kind, l.due])])).toEqual([
      ['item', 'unknown', 'IP-01', null, [['Q-IP-02', 1, 'examination', 'before_use'], ['Q-IP-19', 1, 'examination', 'before_use']]],
      ['item', 'unknown', 'IP-03', null, [['Q-IP-07', 1, 'examination', 'before_use']]],
      ['item', 'concern', 'IP-01', 'Q-IP-13', [['Q-IP-13', 1, 'examination', null]]],
      ['item', 'concern', 'IP-01', 'Q-IP-15', [['Q-IP-15', 1, 'examination', null]]],
    ]);
  });

  it('raises the next item on the same finding, and keeps the one before as history', async () => {
    const p = await addProject(fx);
    for (const status of ['not_yet', 'done', 'partly'] as const) await answer(fx, p.id, 'Q-PO-03', { status });
    const [f, ...others] = await findings(p.id);
    expect(others).toEqual([]);
    expect(f.lines.map((l) => l.number)).toEqual([1, 2]);
    expect((await itemsOf(fx, p.id)).map((i) => [i.number, i.state.state])).toEqual([[1, 'earlier'], [2, 'open']]);
  });

  it('stores what the content said when the item was raised', async () => {
    const p = await addProject(fx);
    await gate(fx, p.id, 'yes');
    await answer(fx, p.id, 'Q-PP-13', { status: 'not_yet' });
    await answer(fx, p.id, 'Q-PO-22', { status: 'partly' });
    const rows = await testDb.findingLine.findMany({ where: { projectId: p.id }, orderBy: { questionId: 'asc' } });
    expect(rows.map((l) => [l.questionId, l.kind, l.ruleBehind, l.due])).toEqual([['Q-PO-22', 'rule', 'no_exception', 'before_data'], ['Q-PP-13', 'rule', 'exception', 'before_data']]);
  });

  it('raises nothing from a record, and nothing of the old kinds from any answer', async () => {
    const p = await addProject(fx);
    for (const q of ['Q-PP-02', 'Q-IP-01', 'Q-PO-10']) await answer(fx, p.id, q, { status: 'not_yet' });
    expect(await findings(p.id)).toEqual([]);
    await answer(fx, p.id, 'Q-PO-03', { status: 'partly' });
    expect((await findings(p.id)).map((f) => f.source)).toEqual(['item']);
  });

  it('switches the items of the personal data questions off with "No" and on again with "Yes"', async () => {
    const p = await addProject(fx);
    await gate(fx, p.id, 'yes');
    await answer(fx, p.id, 'Q-PP-14', { status: 'not_yet' });
    expect(await onList(fx, p.id)).toEqual({ required: 'open' });
    await gate(fx, p.id, 'no');
    expect(await onList(fx, p.id)).toEqual({});
    await gate(fx, p.id, 'yes');
    expect(await onList(fx, p.id)).toEqual({ required: 'open' });
    // The form contradicts the "No", so that settles nothing.
    await testDb.projectMetadata.create({ data: { orgId: fx.org.id, projectId: p.id, processesPersonalData: true } });
    await gate(fx, p.id, 'no');
    expect(await onList(fx, p.id)).toEqual({ required: 'open' });
  });
});

it('lets the personal data questions fall away with "No" from whoever may answer, a rule behind them or not', async () => {
  // The one case where a rule-bound question leaves the list without an owner or admin: the project says that it uses no personal data.
  const p = await addProject(fx);
  await gate(fx, p.id, 'yes', 'assessor');
  await answer(fx, p.id, 'Q-PP-13', { status: 'not_yet' }, { by: 'assessor' });
  await gate(fx, p.id, 'no', 'assessor');
  expect(await onList(fx, p.id)).toEqual({});
  await gate(fx, p.id, 'yes', 'assessor');
  expect(await onList(fx, p.id)).toEqual({ required: 'open' });
});

describe('two people at once', () => {
  it('lets one of two saves of a question through, with one item', async () => {
    const p = await addProject(fx);
    const r = await Promise.allSettled([answer(fx, p.id, 'Q-PO-03', { status: 'not_yet' }, { base: null }), answer(fx, p.id, 'Q-PO-03', { status: 'partly' }, { base: null, by: 'admin' })]);
    expect(r.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect((r.find((x) => x.status === 'rejected') as PromiseRejectedResult).reason).toMatchObject({ status: 409, code: 'base_version_moved' });
    expect(await testDb.findingLine.count()).toBe(1);
  });

  it('keeps one finding for an area and type when two of its questions are saved together', async () => {
    for (let run = 0; run < 5; run++) {
      const p = await addProject(fx);
      await Promise.all(['Q-PO-01', 'Q-PO-02', 'Q-PO-16', 'Q-PO-17'].map((q) => answer(fx, p.id, q, { status: 'not_yet' })));
      expect((await findings(p.id)).map((f) => f.lines.length)).toEqual([4]);
    }
  });

  it('makes a "Yes" that finds a problem wait for whoever holds the key of its area', async () => {
    const p = await addProject(fx);
    let free = (): void => {};
    const held = new Promise<void>((r) => { free = r; });
    let took = (): void => {};
    const taken = new Promise<void>((r) => { took = r; });
    const holder = withOrg(ctxFor(fx, 'owner'), async (tx) => {
      const { lockArea } = await import('@/lib/data/areaFindings');
      await lockArea(tx, p.id, 'in-processing', 'IP-02');
      took();
      await held;
    });
    await taken;
    let done = false;
    const save = answer(fx, p.id, 'Q-IP-14', { status: 'done', result: 'concern' }).then(() => { done = true; });
    await new Promise((r) => { setTimeout(r, 300); });
    expect(done).toBe(false);
    free();
    await Promise.all([holder, save]);
    expect(await onList(fx, p.id)).toEqual({ concern: 'open' });
  });
});

describe('who may say that a question does not apply', () => {
  const refusal = { status: 403, code: 'does_not_apply_by_owner', message: DOES_NOT_APPLY_BY_OWNER };
  it('leaves it to an owner or admin on a question with a rule behind it', async () => {
    const p = await addProject(fx);
    await expect(answer(fx, p.id, 'Q-PP-21', { status: 'not_applicable' }, { by: 'assessor' })).rejects.toMatchObject(refusal);
    expect(await testDb.decisionVersion.count()).toBe(0);
    for (const by of ['owner', 'admin'] as const) await answer(fx, (await addProject(fx)).id, 'Q-PP-21', { status: 'not_applicable' }, { by });
  });

  it('leaves it to them while a problem of the question is not settled, and to nobody more after', async () => {
    const p = await addProject(fx);
    await answer(fx, p.id, 'Q-IP-14', { status: 'partly', result: 'concern' }, { by: 'assessor' });
    await expect(answer(fx, p.id, 'Q-IP-14', { status: 'not_applicable' }, { by: 'assessor' })).rejects.toMatchObject(refusal);
    // An answer that settles nothing leaves the problem where it was.
    await answer(fx, p.id, 'Q-IP-14', { status: 'not_yet' }, { by: 'assessor' });
    await expect(answer(fx, p.id, 'Q-IP-14', { status: 'not_applicable' }, { by: 'assessor' })).rejects.toMatchObject(refusal);
    await answer(fx, p.id, 'Q-IP-14', { status: 'done', result: 'none' }, { by: 'assessor' });
    await answer(fx, p.id, 'Q-IP-14', { status: 'not_applicable' }, { by: 'assessor' });
    expect(await onList(fx, p.id)).toEqual({});
  });

  it('leaves every other question to whoever may answer', async () => {
    const p = await addProject(fx);
    for (const q of ['Q-PO-03', 'Q-IP-07', 'Q-PP-15', 'Q-PP-02']) {
      await answer(fx, p.id, q, { status: 'not_yet' }, { by: 'assessor' });
      await answer(fx, p.id, q, { status: 'not_applicable' }, { by: 'assessor' });
    }
    expect(await onList(fx, p.id)).toEqual({});
  });
});

it('logs a finding once and each item that joins one, by ids alone', async () => {
  const p = await addProject(fx);
  const events = (lines: string[]) => lines.map((l) => JSON.parse(l)).filter((l) => /^FINDING_/.test(l.event)).map((l) => [l.event, l.details]);
  const one = events((await captureLogs(() => answer(fx, p.id, 'Q-PO-01', { status: 'not_yet' }))).lines);
  const [f] = await findings(p.id);
  const details = (i: number, lines = f.lines) => ({ orgId: fx.org.id, projectId: p.id, findingId: f.id, lineId: lines[i].id, versionId: lines[i].decisionVersionId });
  expect(one).toEqual([['FINDING_RAISED', { orgId: fx.org.id, projectId: p.id, findingId: f.id, source: 'item' }], ['FINDING_LINE_ADDED', details(0)]]);
  const two = events((await captureLogs(() => answer(fx, p.id, 'Q-PO-02', { status: 'not_yet' }))).lines);
  expect(two).toEqual([['FINDING_LINE_ADDED', details(1, (await findings(p.id))[0].lines)]]);
  expect(events((await captureLogs(() => answer(fx, p.id, 'Q-PO-02', { status: 'partly' }))).lines)).toEqual([]);
});

