import { beforeEach, describe, expect, it } from 'vitest';
import { itemsOnPage } from '@/lib/data/itemPage';
import { dueSince, type ItemOnPage } from '@/lib/findings/itemPage';
import { withOrg } from '@/lib/data/tenant';
import { resetDb, testDb } from '../helpers/db';
import { useFixtureContent as publishFixtureContent } from '../helpers/content';
import { answer, BOXES, decide, end, gate, stageIs } from '../helpers/itemSave';
import { addProject, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

/**
 * What the page of a finding says about each of its open questions (FR-FND-01, FR-FND-05): how things stand, since when and why, which
 * decision holds, and why an earlier one does not count any more.
 */
let fx: OrgFixture;
let p: string;
const [CONCERN, DUTY, RULE, SAFEGUARD, IN_USE] = ['Q-PP-04', 'Q-PP-13', 'Q-PP-21', 'Q-IP-21', 'Q-PO-03'];
beforeEach(async () => { await resetDb(); await publishFixtureContent('0.0.8-fixture'); fx = await buildOrg(); p = (await addProject(fx)).id; });

/** The question's items as the page of their finding has them. */
async function onPage(questionId: string, type?: string): Promise<ItemOnPage> {
  const line = await testDb.findingLine.findFirstOrThrow({ where: { projectId: p, questionId, type: type ?? { not: null } }, orderBy: { number: 'desc' } });
  const all = await withOrg(ctxFor(fx, 'viewer'), (tx) => itemsOnPage(tx, p, line.areaFindingId));
  return all.find((i) => i.questionId === questionId)!;
}
const versionAt = async (questionId: string, versionNumber: number) => (await testDb.decisionVersion.findFirstOrThrow({ where: { projectId: p, questionId, versionNumber } })).receivedAt.toISOString();
const stageAt = async (number: number) => (await testDb.projectFact.findFirstOrThrow({ where: { projectId: p, fact: 'development_stage', number } })).at.toISOString();

describe('an open question', () => {
  it('names the answer that raised it, in the question\'s own word, and the number that a decision has to name', async () => {
    await answer(fx, p, RULE, { status: 'partly' });
    const i = await onPage(RULE);
    expect(i).toMatchObject({ state: 'open', raised: { number: 1, at: await versionAt(RULE, 1) }, answerNumber: 1, decision: null, beside: null, ended: null, earlier: [], scope: false, ruleBehind: 'exception' });
    expect(i.raised.word).toMatch(/\S/);
    expect(i.latest).toEqual(i.raised);
  });

  it('a problem: when it was found, when it was found again, and that the check is not finished', async () => {
    await answer(fx, p, CONCERN, { status: 'done', result: 'concern' });
    expect(await onPage(CONCERN, 'concern')).toMatchObject({ found: { first: await versionAt(CONCERN, 1), last: await versionAt(CONCERN, 1) }, unfinished: false });
    await answer(fx, p, CONCERN, { status: 'partly', result: 'concern' });
    await answer(fx, p, CONCERN, { status: 'done' });
    expect(await onPage(CONCERN, 'concern')).toMatchObject({ found: { first: await versionAt(CONCERN, 1), last: await versionAt(CONCERN, 2) }, unfinished: false, answerNumber: 3 });
    await answer(fx, p, CONCERN, { status: 'partly', result: 'concern' });
    expect(await onPage(CONCERN, 'concern')).toMatchObject({ unfinished: true });
    await answer(fx, p, CONCERN, { status: 'partly', result: 'none' });
    expect(await testDb.findingLine.count({ where: { projectId: p, questionId: CONCERN, type: 'concern' } })).toBe(1);
    expect(await onPage(CONCERN, 'concern'), 'the last check found nothing').toMatchObject({ unfinished: false });
  });

  it('counts as open from the day that its moment came', async () => {
    await stageIs(fx, p, 'concept');
    await answer(fx, p, IN_USE, { status: 'not_yet' });
    expect(await onPage(IN_USE)).toMatchObject({ state: 'later', due: 'in_use', dueSince: null });
    expect(await onPage(IN_USE)).toMatchObject({ notDue: true });
    await stageIs(fx, p, 'deployed');
    expect(await onPage(IN_USE)).toMatchObject({ state: 'open', due: 'in_use', notDue: false, dueSince: { at: await stageAt(2), because: 'stage', stage: 'deployed' } });
  });
  it('names no day of the project\'s form where the answer that raised it came later', async () => {
    await stageIs(fx, p, 'deployed');
    await answer(fx, p, IN_USE, { status: 'not_yet' });
    expect(await onPage(IN_USE)).toMatchObject({ state: 'open', due: 'in_use', dueSince: null });
  });
  it('a problem says whether "Not examined" follows when it no longer applies, as the save does', async () => {
    const returns = async () => (await onPage(CONCERN, 'concern')).comesBack;
    await answer(fx, p, CONCERN, { status: 'done', result: 'concern' });
    expect(await returns()).toBe(false);
    for (const last of [{ status: 'not_yet' }, { status: 'partly' }, { status: 'done', result: 'too_little' }, { status: 'partly', result: 'concern' }] as const) {
      await answer(fx, p, CONCERN, last);
      expect([last, await returns()]).toEqual([last, true]);
    }
    await answer(fx, p, 'Q-PP-09', { status: 'partly' });
    expect((await onPage('Q-PP-09')).comesBack).toBe(false);
  });
});

describe('a decision', () => {
  it('that holds comes with its texts', async () => {
    await answer(fx, p, SAFEGUARD, { status: 'partly' });
    await decide(fx, p, SAFEGUARD, 'accepted', { reason: 'Checked by hand.' });
    expect(await onPage(SAFEGUARD)).toMatchObject({ state: 'accepted', decision: { kind: 'accepted', lastDay: '2099-06-30', bearer: 'other_people', texts: { reason: 'Checked by hand.', inCharge: 'Head of the clinic' } }, ended: null, earlier: [] });
  });

  it('that covers a part stands beside the open question', async () => {
    await answer(fx, p, RULE, { status: 'partly' });
    await decide(fx, p, RULE, 'exception', { covers: 'part' });
    expect(await onPage(RULE)).toMatchObject({ state: 'open', decision: null, beside: { kind: 'exception', covers: 'part' } });
  });

  it('that a later answer ended names that answer', async () => {
    await answer(fx, p, SAFEGUARD, { status: 'partly' });
    await decide(fx, p, SAFEGUARD, 'accepted');
    await answer(fx, p, SAFEGUARD, { status: 'not_yet' });
    const i = await onPage(SAFEGUARD);
    expect(i).toMatchObject({ state: 'open', ended: { how: 'answer', on: await versionAt(SAFEGUARD, 2), decision: { kind: 'accepted' } } });
    expect(i.ended!.word).toBe(i.latest!.word);
  });

  it('that somebody ended says who and why; and the one before it is listed as an earlier one', async () => {
    await answer(fx, p, SAFEGUARD, { status: 'partly' });
    await decide(fx, p, SAFEGUARD, 'accepted', { reason: 'First.' });
    const { value: [second] } = await decide(fx, p, SAFEGUARD, 'accepted', { reason: 'Second.' });
    await end(fx, p, second.id);
    expect(await onPage(SAFEGUARD)).toMatchObject({
      state: 'open', earlier: [{ texts: { reason: 'First.' } }],
      ended: { how: 'ended', decision: { texts: { reason: 'Second.' } }, row: { kind: 'ended', texts: { reason: 'It ends.' }, enteredBy: { userId: fx.members.owner.userId } } },
    });
  });

  it('of the project alone ends when the system comes into use, and waits while no stage is given', async () => {
    await stageIs(fx, p, 'development');
    await answer(fx, p, SAFEGUARD, { status: 'partly' });
    await decide(fx, p, SAFEGUARD, 'accepted', { bearer: 'project', inCharge: null, onBehalfOf: null, decidedOn: null });
    await stageIs(fx, p, null);
    expect(await onPage(SAFEGUARD)).toMatchObject({ state: 'open', ended: { how: 'no_stage', on: await stageAt(2) } });
    await stageIs(fx, p, 'deployed');
    expect(await onPage(SAFEGUARD)).toMatchObject({ state: 'open', ended: { how: 'first_use', on: await stageAt(3) } });
  });

  it('whose last day has passed names that day', async () => {
    await answer(fx, p, SAFEGUARD, { status: 'partly' });
    const { value: [d] } = await decide(fx, p, SAFEGUARD, 'accepted');
    const later = new Date('2099-07-02T09:00:00Z');
    const line = await testDb.findingLine.findUniqueOrThrow({ where: { id: d.itemId! } });
    const [i] = await withOrg(ctxFor(fx, 'viewer'), (tx) => itemsOnPage(tx, p, line.areaFindingId, later));
    expect(i).toMatchObject({ state: 'open', ended: { how: 'last_day', on: '2099-06-30' } });
  });
});

describe('a question that is settled', () => {
  it('names the answer that settled it', async () => {
    await answer(fx, p, SAFEGUARD, { status: 'not_yet' });
    await answer(fx, p, SAFEGUARD, { status: 'done' });
    expect(await onPage(SAFEGUARD)).toMatchObject({ state: 'settled', settledBy: { number: 2, at: await versionAt(SAFEGUARD, 2) }, scope: false });
  });
  it('by the personal data answer says so', async () => {
    await gate(fx, p, 'yes');
    await answer(fx, p, DUTY, { status: 'not_yet', waived: true });
    expect(await onPage(DUTY)).toMatchObject({ state: 'exception', decision: { kind: 'exception', texts: { body: BOXES.body } } });
    await gate(fx, p, 'no');
    expect(await onPage(DUTY)).toMatchObject({ state: 'settled', settledBy: null, scope: true });
  });
  it('withdrawn names the withdrawal, and one that no longer applies its decision', async () => {
    await answer(fx, p, SAFEGUARD, { status: 'not_yet' });
    await answer(fx, p, SAFEGUARD, { status: 'withdrawn' });
    expect(await onPage(SAFEGUARD)).toMatchObject({ state: 'withdrawn', settledBy: { number: 2 } });
    await answer(fx, p, CONCERN, { status: 'done', result: 'concern' });
    await decide(fx, p, CONCERN, 'no_longer_applies');
    expect(await onPage(CONCERN, 'concern')).toMatchObject({ state: 'ended', decision: { kind: 'no_longer_applies', code: 'not_done_any_more' } });
  });
});

describe('since when a question is due', () => {
  const stage = (value: string | null, at: string) => ({ fact: 'development_stage' as const, value, at });
  const data = (value: string | null, at: string) => ({ fact: 'data_collection_started' as const, value, at });
  it.each<[string, Parameters<typeof dueSince>, ReturnType<typeof dueSince>]>([
    ['nothing was ever stated', ['before_use', []], null],
    ['the stage has always been late enough', ['before_use', [stage('testing', '1')]], { at: '1', because: 'stage', stage: 'testing' }],
    ['the first late stage after an early one', ['before_use', [stage('concept', '1'), stage('testing', '2'), stage('deployed', '3')]], { at: '2', because: 'stage', stage: 'testing' }],
    ['the latest time, when it was set back between', ['before_use', [stage('testing', '1'), stage('concept', '2'), stage('deployed', '3')]], { at: '3', because: 'stage', stage: 'deployed' }],
    ['the stage was emptied', ['before_use', [stage('concept', '1'), stage(null, '2')]], { at: '2', because: 'no_stage', stage: null }],
    ['a stage that is late enough was given again after it was emptied', ['before_use', [stage('concept', '1'), stage(null, '2'), stage('deployed', '3')]], { at: '3', because: 'stage', stage: 'deployed' }],
    ['collection began', ['before_data', [stage('concept', '1'), data('true', '2')]], { at: '2', because: 'data', stage: 'concept' }],
    ['the day collection began, where an early stage came after it in place of none', ['before_data', [stage('concept', '1'), stage(null, '2'), data('true', '3'), stage('concept', '4')]], { at: '3', because: 'data', stage: 'concept' }],
    ['the stage, where "No" to data collection was saved with it', ['before_data', [data('false', '1'), stage('testing', '1')]], { at: '1', because: 'stage', stage: 'testing' }],
    ['collection, where an early stage was saved with it', ['before_data', [data('true', '1'), stage('concept', '1')]], { at: '1', because: 'data', stage: 'concept' }],
    ['the stage, where both were saved and it is enough alone', ['before_data', [data('true', '1'), stage('testing', '1')]], { at: '1', because: 'stage', stage: 'testing' }],
    ['no stage, where only "No" to data collection was stated', ['before_data', [data('false', '1')]], { at: '1', because: 'no_stage', stage: null }],
    ['the stage was set back, and it is not due any more', ['before_use', [stage('testing', '1'), stage('concept', '2')]], null],
    ['it is not due now', ['before_data', [stage('concept', '1'), data('false', '2')]], null],
  ])('%s', (_name, args, want) => { expect(dueSince(...args)).toEqual(want); });
});
