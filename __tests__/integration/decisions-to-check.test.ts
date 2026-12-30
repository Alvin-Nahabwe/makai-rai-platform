import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { checkWindow, decisionsToCheck } from '@/lib/data/decisionsToCheck';
import { reopenFinding } from '@/lib/data/findings';
import { requestDigest } from '@/lib/data/idempotency';
import { eatDate } from '@/lib/followup/overdue';
import { resetDb, testDb } from '../helpers/db';
import { useFixtureContent as publishFixtureContent } from '../helpers/content';
import { answer, decide, decideOnFinding, end, itemsOf, stageIs } from '../helpers/itemSave';
import { addFinding, addProject, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

/** The decisions that end soon or have just ended by themselves (FR-FND-05, FR-FND-06): one list for the findings page and Home. */
let fx: OrgFixture;
beforeEach(async () => { await resetDb(); await publishFixtureContent('0.0.8-fixture'); fx = await buildOrg(); });
afterEach(() => { vi.useRealTimers(); });

const SAFEGUARD = 'Q-PO-03';
const EXAMINATION = 'Q-IP-14';
const RULE = 'Q-PP-21';
const DAY = 86_400_000;
const START = Date.now();
/** The day `n` days from today, as people in East Africa count it. */
const day = (n: number): string => eatDate(new Date(START + n * DAY));
/** Moves the clock to noon of the day `n` days from today. */
const goTo = (n: number) => vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${day(n)}T09:00:00.000Z`) });
const list = async (projectId?: string) => decisionsToCheck(ctxFor(fx, 'owner'), { ...checkWindow(new Date()), ...(projectId !== undefined && { projectId }) });

async function open(questionId: string, stage: 'development' | 'testing' | 'deployed' = 'testing') {
  const p = await addProject(fx);
  await stageIs(fx, p.id, stage);
  await answer(fx, p.id, questionId, { status: 'not_yet' });
  return p;
}

describe('decisions on open questions', () => {
  it('lists an acceptance 30 days before its last day, and not 31 days before', async () => {
    const p = await open(SAFEGUARD);
    await decide(fx, p.id, SAFEGUARD, 'accepted', { lastDay: day(31) });
    expect(await list(p.id)).toEqual([]);
    goTo(1);
    const [item] = await itemsOf(fx, p.id);
    expect(await list(p.id)).toEqual([{
      findingId: item.findingId, projectId: p.id, stage: 'post-processing', itemId: item.id, kind: 'accepted', words: expect.stringMatching(/\S/), finding: expect.stringMatching(/: not in place$/), until: day(31), ended: null,
    }]);
  });

  it('says that it ended after its last day, for 30 days', async () => {
    const p = await open(SAFEGUARD);
    await decide(fx, p.id, SAFEGUARD, 'accepted', { lastDay: day(2) });
    goTo(3);
    expect(await list(p.id)).toMatchObject([{ kind: 'accepted', until: null, ended: { how: 'last_day', day: day(2) } }]);
    goTo(32);
    expect(await list(p.id)).toHaveLength(1);
    goTo(34);
    expect(await list(p.id)).toEqual([]);
  });

  it('drops one whose question was answered or decided again since', async () => {
    const [settled, renewed] = [await open(SAFEGUARD), await open(SAFEGUARD)];
    for (const p of [settled, renewed]) await decide(fx, p.id, SAFEGUARD, 'accepted', { lastDay: day(2) });
    goTo(3);
    await answer(fx, settled.id, SAFEGUARD, { status: 'done' });
    await decide(fx, renewed.id, SAFEGUARD, 'accepted', { lastDay: day(200) });
    expect(await list()).toEqual([]);
  });

  it('leaves out a decision that a person ended', async () => {
    const p = await open(SAFEGUARD);
    await decide(fx, p.id, SAFEGUARD, 'accepted', { lastDay: day(10) });
    expect(await list(p.id)).toHaveLength(1);
    await end(fx, p.id, (await testDb.itemDecision.findFirstOrThrow({ where: { projectId: p.id, kind: 'accepted' } })).id);
    expect(await list(p.id)).toEqual([]);
  });

  it('says that people started to use the system, for a risk of our own project and a check left out', async () => {
    const p = await open(SAFEGUARD, 'testing');
    await answer(fx, p.id, EXAMINATION, { status: 'not_yet' });
    await decide(fx, p.id, SAFEGUARD, 'accepted', { bearer: 'project', inCharge: null, onBehalfOf: null, decidedOn: null });
    await decide(fx, p.id, EXAMINATION, 'not_examining');
    expect(await list(p.id)).toEqual([]);
    await stageIs(fx, p.id, 'deployed');
    const both = await list(p.id);
    expect(both.map((d) => [d.kind, d.ended?.how, d.ended?.day]).sort()).toEqual([['accepted', 'first_use', day(0)], ['not_examining', 'first_use', day(0)]]);
    goTo(31);
    expect(await list(p.id)).toEqual([]);
  });

  it('lists an exception, one that covers only a part included', async () => {
    const [whole, part] = [await open(RULE), await open(RULE)];
    await decide(fx, whole.id, RULE, 'exception', { lastDay: day(5), noLastDay: false });
    await decide(fx, part.id, RULE, 'exception', { covers: 'part', lastDay: day(6), noLastDay: false });
    expect((await list()).map((d) => [d.projectId, d.kind, d.until])).toEqual([[whole.id, 'exception', day(5)], [part.id, 'exception', day(6)]]);
    goTo(7);
    expect((await list()).map((d) => [d.projectId, d.ended?.day])).toEqual([[part.id, day(6)], [whole.id, day(5)]]);
  });

  it('puts what has ended first, the latest first, and then what ends soon, the nearest first', async () => {
    const p = await open(SAFEGUARD);
    const ids = ['Q-PO-05', 'Q-PO-08', 'Q-PO-09'];
    for (const q of ids) await answer(fx, p.id, q, { status: 'not_yet' });
    await decide(fx, p.id, SAFEGUARD, 'accepted', { lastDay: day(1) });
    await decide(fx, p.id, ids[0], 'accepted', { lastDay: day(3) });
    await decide(fx, p.id, ids[1], 'accepted', { lastDay: day(20) });
    await decide(fx, p.id, ids[2], 'accepted', { lastDay: day(9) });
    goTo(4);
    expect((await list(p.id)).map((d) => d.ended?.day ?? d.until)).toEqual([day(3), day(1), day(9), day(20)]);
  });
});

describe('decisions on a finding that was raised by hand', () => {
  const raised = async () => {
    const p = await addProject(fx);
    await stageIs(fx, p.id, 'testing');
    return { p, f: await addFinding(fx, p.id, { stage: 'pre-processing', source: 'team', riskArea: 'PP-02' }) };
  };

  it('lists its acceptance before and after the last day', async () => {
    const { p, f } = await raised();
    await decideOnFinding(fx, p.id, f.id, { lastDay: day(4) });
    expect(await list(p.id)).toMatchObject([{ findingId: f.id, itemId: null, kind: 'accepted', until: day(4), ended: null }]);
    goTo(5);
    expect(await list(p.id)).toMatchObject([{ findingId: f.id, itemId: null, until: null, ended: { how: 'last_day', day: day(4) } }]);
  });

  it('says when a risk of our own project ended by use, and nothing while the stage is missing', async () => {
    const { p, f } = await raised();
    await decideOnFinding(fx, p.id, f.id, { bearer: 'project', inCharge: null, onBehalfOf: null, decidedOn: null });
    await stageIs(fx, p.id, null);
    expect(await list(p.id)).toEqual([]);
    await stageIs(fx, p.id, 'deployed');
    expect(await list(p.id)).toMatchObject([{ findingId: f.id, ended: { how: 'first_use', day: day(0) } }]);
  });

  it('leaves out one that somebody opened again before', async () => {
    const { p, f } = await raised();
    await decideOnFinding(fx, p.id, f.id, { lastDay: day(4) });
    const b = { requestId: crypto.randomUUID(), reason: 'We look at it again.', eventCode: null };
    await reopenFinding(ctxFor(fx, 'owner'), { userId: fx.members.owner.userId, role: 'owner' }, { ...b, projectId: p.id, findingId: f.id }, requestDigest(b));
    expect(await list(p.id)).toEqual([]);
    goTo(5);
    expect(await list(p.id)).toEqual([]);
  });
});

describe('whose decisions', () => {
  it('reads every active project of the organisation, none of an archived one and none of another organisation', async () => {
    const [p, archived] = [await open(SAFEGUARD), await open(SAFEGUARD)];
    for (const x of [p, archived]) await decide(fx, x.id, SAFEGUARD, 'accepted', { lastDay: day(3) });
    await testDb.project.update({ where: { id: archived.id }, data: { archivedAt: new Date() } });
    expect((await list()).map((d) => d.projectId)).toEqual([p.id]);
    expect(await list(archived.id)).toEqual([]);
    const other = await buildOrg({ label: 'other' });
    expect(await decisionsToCheck(ctxFor(other, 'owner'), checkWindow(new Date()))).toEqual([]);
    expect(await decisionsToCheck(ctxFor(other, 'owner'), { ...checkWindow(new Date()), projectId: p.id })).toEqual([]);
  });
});
