import { createHash, randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { runningContent } from '@/lib/content/loader';
import { addMitigation, findingDetail, listFindings, updateMitigation } from '@/lib/data/findings';
import { requestDigest } from '@/lib/data/idempotency';
import { raiseAfterForm } from '@/lib/data/itemWrites';
import { changedSinceSeal } from '@/lib/data/reviews';
import { sealStageReview } from '@/lib/data/seals';
import { lockArea } from '@/lib/data/areaFindings';
import { withOrg } from '@/lib/data/tenant';
import { resetDb, testDb } from '../helpers/db';
import { useFixtureContent as publish } from '../helpers/content';
import { answer, decideOnFinding, gate, itemsOf } from '../helpers/itemSave';
import { addProject, addStageReview, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

/** Open items over several content versions, and what a seal says changed since (FR-FND-01, FR-FND-05, FR-REV-05). */
let fx: OrgFixture;
let p: string;
beforeEach(async () => { await resetDb(); await publish('0.0.3-fixture'); fx = await buildOrg(); p = (await addProject(fx)).id; });

const actor = () => ({ userId: fx.members.owner.userId, role: 'owner' as const });
const plan = (status: 'planned' | 'done') => ({ requestId: randomUUID(), what: 'Fix it.', ownerUserId: fx.members.owner.userId, dueDate: '2099-01-31', status, followsControl: null, closureNote: status === 'done' ? 'Done.' : null, cancelReason: null, evidenceIds: [] });
const act = (findingId: string, status: 'planned' | 'done') => { const b = plan(status); return addMitigation(ctxFor(fx, 'owner'), actor(), { ...b, projectId: p, findingId }, requestDigest(b)); };
const old = (questionId: string) => testDb.finding.findFirstOrThrow({ where: { projectId: p, OR: [{ source: 'shortfall', questionId }, { source: 'area', lines: { some: { questionId } } }] } });
const item = () => testDb.finding.findFirstOrThrow({ where: { projectId: p, source: 'item' } });
const list = () => listFindings(ctxFor(fx, 'viewer'), p);
/** Saves the form's answer to "does the project use personal data?" as the form's own service does. */
async function form(processesPersonalData: boolean): Promise<void> {
  const at = { orgId: fx.org.id, projectId: p };
  const was = (await testDb.projectMetadata.findFirst({ where: { projectId: p } }))?.processesPersonalData ?? null;
  await testDb.projectMetadata.upsert({ where: { orgId_projectId: at }, create: { ...at, processesPersonalData }, update: { processesPersonalData } });
  await withOrg(ctxFor(fx, 'owner'), (tx) => raiseAfterForm(tx, ctxFor(fx, 'owner'), { projectId: p, userId: fx.members.owner.userId }, was, processesPersonalData, { requestId: randomUUID(), digest: createHash('sha256').update(randomUUID()).digest('hex') }));
}
async function seal(): Promise<() => ReturnType<typeof changedSinceSeal>> {
  const { id: reviewId } = await addStageReview(fx, p, { stage: 'pre-processing' });
  await sealStageReview(ctxFor(fx, 'reviewer'), { userId: fx.members.reviewer.userId, role: 'reviewer' }, { requestId: randomUUID(), projectId: p, reviewId }, createHash('sha256').update(randomUUID()).digest('hex'));
  return () => changedSinceSeal(ctxFor(fx, 'viewer'), reviewId);
}

describe('an item whose raising answer is older than findings with types', () => {
  it('keeps its sentence when the next content takes the rule off its question', async () => {
    await gate(fx, p, 'yes');
    await answer(fx, p, 'Q-PP-14', { status: 'not_yet' });
    await publish('0.0.8-fixture');
    await act((await old('Q-PP-14')).id, 'done');
    const sentence = async () => (await list()).find((f) => f.source === 'item')?.items?.list.map((i) => i.sentence);
    const before = await sentence();
    await publish('0.0.9-fixture');
    expect(await sentence()).toEqual(before);
    expect((await findingDetail(ctxFor(fx, 'viewer'), p, (await item()).id)).items?.list).toHaveLength(1);
    await answer(fx, p, 'Q-PP-14', { status: 'done' });
    // Once it is over it is called by its question, in the running words.
    expect(await sentence()).toEqual([runningContent().questions.get('Q-PP-14')!.text]);
  });
  it('stands in the area where the running content has its question', async () => {
    await answer(fx, p, 'Q-PP-20', { status: 'not_yet' });
    const f = await old('Q-PP-20');
    await publish('0.0.9-fixture');
    await act(f.id, 'done');
    expect((await item()).riskArea).toBe('PO-01');
  });
});

describe('a question switched off before findings had types, against the project form', () => {
  const closedWhileOff = async () => {
    await gate(fx, p, 'yes');
    await answer(fx, p, 'Q-PP-13', { status: 'not_yet' });
    await form(true);
    await gate(fx, p, 'no');
    await act((await old('Q-PP-13')).id, 'done');
    await publish('0.0.8-fixture');
  };
  it('is on the list again once somebody corrects the "No"', async () => {
    await closedWhileOff();
    await gate(fx, p, 'yes');
    expect((await itemsOf(fx, p)).map((i) => [i.questionId, i.type, i.state.state])).toEqual([['Q-PP-13', 'required', 'open']]);
  });
  it('is not raised a second time by the same answer given again', async () => {
    await closedWhileOff();
    await gate(fx, p, 'yes');
    await gate(fx, p, 'yes');
    expect(await itemsOf(fx, p)).toHaveLength(1);
  });
  it('one closed while it applied stays closed when the "Yes" is repeated', async () => {
    await gate(fx, p, 'yes');
    await answer(fx, p, 'Q-PP-13', { status: 'not_yet' });
    await act((await old('Q-PP-13')).id, 'done');
    await publish('0.0.8-fixture');
    await gate(fx, p, 'yes');
    expect(await itemsOf(fx, p)).toEqual([]);
  });
});

describe('changed since the seal', () => {
  it('names the finding whose line the project form opens, with no answer saved', async () => {
    await answer(fx, p, 'Q-PP-13', { status: 'partly' });
    await publish('0.0.8-fixture');
    await gate(fx, p, 'no');
    const changed = await seal();
    expect(await changed()).toBeNull();
    await form(true);
    expect(await changed()).toMatchObject({ changedQuestions: [], changedFindings: [(await old('Q-PP-13')).id] });
  });
  it('does not name a finding that reads the same after the same answer again, and names its question', async () => {
    await publish('0.0.8-fixture');
    await answer(fx, p, 'Q-PP-21', { status: 'partly' });
    const changed = await seal();
    await answer(fx, p, 'Q-PP-21', { status: 'partly' });
    expect(await changed()).toMatchObject({ changedQuestions: ['Q-PP-21'], changedFindings: [] });
  });
  it('names the older finding whose question moves to a newer one', async () => {
    await answer(fx, p, 'Q-PP-15', { status: 'partly' });
    await publish('0.0.8-fixture');
    const changed = await seal();
    await answer(fx, p, 'Q-PP-15', { status: 'partly' });
    expect(await changed()).toMatchObject({ changedQuestions: ['Q-PP-15'], changedFindings: [(await old('Q-PP-15')).id, (await item()).id].sort() });
  });
  it('a seal of the second format names the question alone, as before', async () => {
    await answer(fx, p, 'Q-PP-15', { status: 'partly' });
    const changed = await seal();
    await answer(fx, p, 'Q-PP-15', { status: 'partly' });
    expect(await changed()).toMatchObject({ changedQuestions: ['Q-PP-15'], changedFindings: [] });
  });
});

describe('older findings beside newer ones', () => {
  it('a done action waits for whoever holds the area of the question\'s open item', async () => {
    await publish('0.0.2-fixture');
    await answer(fx, p, 'Q-PP-20', { status: 'not_yet' });
    const f = await old('Q-PP-20');
    const { mitigationId } = (await act(f.id, 'planned')).value;
    await publish('0.0.8-fixture');
    await answer(fx, p, 'Q-PP-20', { status: 'not_yet' });
    await publish('0.0.9-fixture');
    const area = (await item()).riskArea as string;
    const order: string[] = [];
    let waiting: Promise<unknown> = Promise.resolve();
    const b = { ...plan('done'), baseVersionNumber: 1, changeNote: null };
    await withOrg(ctxFor(fx, 'owner'), async (tx) => {
      await lockArea(tx, p, 'pre-processing', area);
      waiting = updateMitigation(ctxFor(fx, 'owner'), actor(), { ...b, projectId: p, findingId: f.id, mitigationId }, requestDigest(b)).then(() => order.push('done'));
      await new Promise((r) => { setTimeout(r, 500); });
      order.push('released');
    });
    await waiting;
    expect(order).toEqual(['released', 'done']);
  });
  it('an area finding is not accepted while an earlier finding of the area is open', async () => {
    await publish('0.0.2-fixture');
    await answer(fx, p, 'Q-PP-04', { status: 'not_yet' });
    await publish('0.0.3-fixture');
    await answer(fx, p, 'Q-PP-05', { status: 'not_yet' });
    await publish('0.0.8-fixture');
    const f = await testDb.finding.findFirstOrThrow({ where: { projectId: p, source: 'area' } });
    await expect(decideOnFinding(fx, p, f.id)).rejects.toMatchObject({ status: 409, code: 'earlier_finding_open' });
  });
  it('a refusal names the last person whose answer moved a question', async () => {
    await answer(fx, p, 'Q-PP-04', { status: 'not_yet' });
    await answer(fx, p, 'Q-PP-05', { status: 'not_yet' });
    const f = await old('Q-PP-04');
    await publish('0.0.8-fixture');
    await answer(fx, p, 'Q-PP-04', { status: 'not_yet' }, { by: 'admin' });
    await answer(fx, p, 'Q-PP-05', { status: 'not_yet' }, { by: 'assessor' });
    await expect(act(f.id, 'planned')).rejects.toMatchObject({ extra: { current: { state: 'moved', by: { userId: fx.members.assessor.userId } } } });
  });
});
