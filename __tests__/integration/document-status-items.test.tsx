import { createHash, randomUUID } from 'node:crypto';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { IssuedDocumentsList } from '@/components/documents/IssuedDocumentsList';
import { documentStatuses } from '@/lib/data/documentStatus';
import * as documents from '@/lib/data/documents';
import { issueDocument, listDocuments } from '@/lib/data/documents';
import { requestDigest } from '@/lib/data/idempotency';
import { sealStageReview } from '@/lib/data/seals';
import { DOCUMENTS_COPY } from '@/lib/documents/copy';
import type { DocumentType, Stage } from '@/types/record';
import { useFixtureContent as publishFixtureContent } from '../helpers/content';
import { resetDb, testDb } from '../helpers/db';
import { answer, decide, decideOnFinding, end, gate, stageIs } from '../helpers/itemSave';
import { expired } from '../helpers/paperHistories';
import { addFinding, addMitigationVersion, addProject, addStageReview, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';
import { withTriggersDisabled } from '../helpers/triggers';

vi.mock('next/navigation', async (orig) => ({ ...(await orig<typeof import('next/navigation')>()), useRouter: () => ({ refresh() {} }) }));

/** Whether what an issued document says about open questions and decisions has changed since (FR-DOC-04): from its own seals, stored nowhere. */
const [PRE, IN, POST] = ['pre-processing', 'in-processing', 'post-processing'] as const;
const L = DOCUMENTS_COPY.list;
let fx: OrgFixture;
let p: string;
const owner = () => ({ userId: fx.members.owner.userId, role: 'owner' as const });
async function seal(stage: Stage) {
  const { id: reviewId } = await addStageReview(fx, p, { stage });
  const { value } = await sealStageReview(ctxFor(fx, 'owner'), owner(), { requestId: randomUUID(), projectId: p, reviewId }, createHash('sha256').update(randomUUID()).digest('hex'));
  return { reviewId, sealId: value.id };
}
async function issue(s: { reviewId: string; sealId: string }, documentType: DocumentType): Promise<string> {
  const a = { projectId: p, ...s, documentType, typedFields: {}, requestId: randomUUID() };
  return (await issueDocument(ctxFor(fx, 'owner'), owner(), a, requestDigest({ path: { id: p, reviewId: s.reviewId }, body: { ...a } }))).value.id;
}
const plan = async (stage: Stage = PRE) => issue(await seal(stage), 'mitigation_plan');
const read = async () => { const documents = await listDocuments(ctxFor(fx, 'owner'), { projectId: p }); return { documents, statuses: await documentStatuses(ctxFor(fx, 'owner'), p, documents) }; };
const states = async (...ids: string[]) => { const { statuses } = await read(); return ids.map((id) => statuses.get(id)?.statesChanged); };
const answers = async (id: string) => (await read()).statuses.get(id)?.answersChanged;
const PROBLEM = { status: 'done', result: 'concern' } as const;

beforeEach(async () => { await resetDb(); await publishFixtureContent('0.0.8-fixture'); fx = await buildOrg(); p = (await addProject(fx)).id; await stageIs(fx, p, 'testing'); });

describe('a decision taken since', () => {
  it('marks the plan although no answer is another one', async () => {
    await answer(fx, p, 'Q-PP-04', PROBLEM);
    const id = await plan();
    expect(await states(id)).toEqual([false]);
    await decide(fx, p, 'Q-PP-04', 'accepted');
    expect([await states(id), await answers(id)]).toEqual([[true], false]);
  });

  it('marks it when it is ended, when another takes its place, and when its last day passed', async () => {
    const ways: Array<[string, (decision: string) => Promise<unknown>]> = [
      ['ended', (d) => end(fx, p, d)],
      ['replaced', () => decide(fx, p, 'Q-PP-04', 'accepted', { reason: 'Another reason.' })],
      ['its last day', expired],
    ];
    for (const [way, change] of ways) {
      p = (await addProject(fx)).id;
      await stageIs(fx, p, 'testing');
      await answer(fx, p, 'Q-PP-04', PROBLEM);
      const { value: [d] } = await decide(fx, p, 'Q-PP-04', 'accepted');
      const id = await plan();
      expect([way, await states(id)]).toEqual([way, [false]]);
      await change(d.id);
      expect([way, await states(id), await answers(id)]).toEqual([way, [true], false]);
    }
  });

  it('marks it for a question that could not be found out, which a full answer ends', async () => {
    await answer(fx, p, 'Q-PP-11', { status: 'done' });
    await decide(fx, p, 'Q-PP-11', 'cannot_establish');
    const id = await plan();
    expect(await states(id)).toEqual([false]);
    await answer(fx, p, 'Q-PP-11', { status: 'done', result: 'none' });
    expect(await states(id)).toEqual([true]);
  });

  it('says nothing of such a record that ends while its question does not apply, because the document prints none', async () => {
    await gate(fx, p, 'yes');
    await decide(fx, p, 'Q-PP-13', 'cannot_establish');
    await gate(fx, p, 'no');
    const id = await plan();
    await end(fx, p, (await testDb.itemDecision.findFirstOrThrow({ where: { projectId: p, kind: 'cannot_establish' } })).id);
    expect(await states(id)).toEqual([false]);
  });

  it('still marks it for such a record about a question that applies, while another question does not', async () => {
    await gate(fx, p, 'no');
    await answer(fx, p, 'Q-PP-11', { status: 'done' });
    await decide(fx, p, 'Q-PP-11', 'cannot_establish');
    const id = await plan();
    await end(fx, p, (await testDb.itemDecision.findFirstOrThrow({ where: { projectId: p, kind: 'cannot_establish' } })).id);
    expect(await states(id)).toEqual([true]);
  });

  it('marks it for a whole finding raised by hand, and for one raised since', async () => {
    const f = await addFinding(fx, p, { stage: PRE, source: 'team', riskArea: 'PP-01' });
    const id = await plan();
    expect(await states(id)).toEqual([false]);
    await decideOnFinding(fx, p, f.id);
    expect(await states(id)).toEqual([true]);
    const second = await plan();
    expect(await states(second)).toEqual([false]);
    await addFinding(fx, p, { stage: PRE, source: 'team', riskArea: 'PP-01' });
    expect(await states(second)).toEqual([true]);
  });
});

it('a question that became due marks the document, and so does one that came on the list', async () => {
  await stageIs(fx, p, 'concept');
  await answer(fx, p, 'Q-PP-21', { status: 'not_yet' });
  const id = await plan();
  expect(await states(id)).toEqual([false]);
  await stageIs(fx, p, 'testing');
  expect([await states(id), await answers(id)]).toEqual([[true], false]);
  const second = await plan();
  await answer(fx, p, 'Q-PP-15', { status: 'partly' });
  expect(await states(second)).toEqual([true]);
});

it('what changes in one stage marks the documents made from a seal of that stage, and no other', async () => {
  await answer(fx, p, 'Q-PP-04', PROBLEM);
  await answer(fx, p, 'Q-IP-14', PROBLEM);
  const [pre, inn] = [await seal(PRE), await seal(IN)];
  const [planPre, planIn, modelCard, dataCard] = [await issue(pre, 'mitigation_plan'), await issue(inn, 'mitigation_plan'), await issue(inn, 'model_card'), await issue(pre, 'data_card')];
  expect(await states(planPre, planIn, modelCard, dataCard)).toEqual([false, false, false, false]);
  await decide(fx, p, 'Q-IP-14', 'accepted');
  expect(await states(planPre, planIn, modelCard, dataCard)).toEqual([false, true, true, false]);
  // The model card printed that nothing was sealed there: for that stage only a new answer is compared.
  await addFinding(fx, p, { stage: POST, source: 'team', riskArea: 'PO-01' });
  expect(await states(planPre, dataCard)).toEqual([false, false]);
});

describe('a document that prints all that is open in a stage', () => {
  /** A question of the first stage that no field of the data card prints by itself. */
  const Q = 'Q-PP-04';
  const both = async () => { const s = await seal(PRE); return [await issue(s, 'mitigation_plan'), await issue(s, 'data_card')]; };
  const marked = async (ids: string[]) => { const { statuses } = await read(); return ids.map((id) => { const x = statuses.get(id); return x?.answersChanged === true || x?.statesChanged === true; }); };

  it('is marked when an open question has another answer, although it is open as before', async () => {
    await answer(fx, p, Q, { status: 'not_yet' });
    const ids = await both();
    expect(await marked(ids)).toEqual([false, false]);
    await answer(fx, p, Q, { status: 'partly' });
    expect(await marked(ids)).toEqual([true, true]);
  });
  it('is marked when a problem is checked again and stays one', async () => {
    await answer(fx, p, Q, PROBLEM);
    const ids = await both();
    await answer(fx, p, Q, PROBLEM);
    expect(await marked(ids)).toEqual([true, true]);
  });
  it('is marked when a question that nobody had answered has an answer: it says how many there are', async () => {
    const ids = await both();
    await answer(fx, p, 'Q-PP-15', { status: 'done' });
    expect(await marked(ids)).toEqual([true, true]);
  });
  it('is marked when the project moves on: it says where the project stands and what should be answered by now', async () => {
    const ids = await both();
    await stageIs(fx, p, 'deployed');
    expect(await marked(ids)).toEqual([true, true]);
  });
  it('is marked, if it is a plan, when a "Yes" gives the result it lacked: it counts those', async () => {
    await answer(fx, p, Q, { status: 'done' });
    const ids = await both();
    await answer(fx, p, Q, { status: 'done', result: 'none' });
    expect(await marked(ids)).toEqual([true, false]);
  });
});

it('a card is not marked for what changed in another stage and it does not print', async () => {
  // Of the first stage the model card prints some answers and the number of open problems.
  await answer(fx, p, 'Q-PP-04', { status: 'not_yet' });
  await seal(PRE);
  const id = await issue(await seal(IN), 'model_card');
  await decide(fx, p, 'Q-PP-04', 'not_examining');
  expect([await states(id), await answers(id)]).toEqual([[false], false]);
  await answer(fx, p, 'Q-PP-04', PROBLEM);
  expect(await states(id)).toEqual([true]);
});

describe('what is no change', () => {
  it('a save of the project form that changes another field: the form sends every field each time', async () => {
    await testDb.projectMetadata.updateMany({ where: { projectId: p }, data: { dataCollectionStarted: true, processesPersonalData: true } });
    await answer(fx, p, 'Q-PP-04', { status: 'not_yet' });
    const s = await seal(PRE);
    const ids = [await issue(s, 'mitigation_plan'), await issue(s, 'data_card')];
    const { developmentStage, dataCollectionStarted, processesPersonalData } = await testDb.projectMetadata.findFirstOrThrow({ where: { projectId: p } });
    await testDb.projectMetadata.updateMany({ where: { projectId: p }, data: { developmentStage, dataCollectionStarted, processesPersonalData, teamSize: 7 } });
    expect([await states(...ids), await answers(ids[0]), await answers(ids[1])]).toEqual([[false, false], false, false]);
  });
  it('the same answer given again, work on a finding, and an erasure', async () => {
    await answer(fx, p, 'Q-PP-15', { status: 'done' });
    await answer(fx, p, 'Q-PP-04', PROBLEM);
    const { value: [d] } = await decide(fx, p, 'Q-PP-04', 'accepted');
    const { findingId } = await testDb.itemDecision.findUniqueOrThrow({ where: { id: d.id }, select: { item: { select: { areaFindingId: true } } } }).then((x) => ({ findingId: x.item!.areaFindingId }));
    const id = await plan();
    await answer(fx, p, 'Q-PP-15', { status: 'done' });
    await addMitigationVersion(fx, findingId, { status: 'in_progress', owner: 'assessor', dueDate: '2099-01-31' });
    await testDb.$transaction(async (tx) => { await tx.$queryRaw`SELECT erase_text_field(${fx.org.id}, 'item_decisions', ${d.id}, 'texts', 'ER-1', 'INSTR-1')::text`; });
    expect(await states(id)).toEqual([false]);
  });

  it('a day that passed after the project was archived', async () => {
    await answer(fx, p, 'Q-PP-04', PROBLEM);
    const { value: [d] } = await decide(fx, p, 'Q-PP-04', 'accepted', { lastDay: '2099-06-30' });
    const id = await plan();
    // The reading takes its time from the database, so the day is set where the page reads it.
    const read = documents.readManifestNow;
    const later = vi.spyOn(documents, 'readManifestNow').mockImplementation(async (...x) => ({ ...(await read(...x)), at: new Date('2099-08-01T09:00:00.000Z') }));
    try {
      expect(await states(id)).toEqual([true]);
      await testDb.project.update({ where: { id: p }, data: { archivedAt: new Date() } });
      expect(await states(id)).toEqual([false]);
    } finally { later.mockRestore(); }
    expect(d.lastDay).toBe('2099-06-30');
  });

  it('anything about a document whose seal is from before questions stood on a list one by one', async () => {
    await publishFixtureContent('0.0.3-fixture');
    await answer(fx, p, 'Q-PP-04', { status: 'not_yet' });
    const id = await plan();
    await publishFixtureContent('0.0.8-fixture');
    await answer(fx, p, 'Q-PP-04', PROBLEM);
    await decide(fx, p, 'Q-PP-04', 'accepted');
    expect([await states(id), await answers(id)]).toEqual([[false], true]);
  });
});

it('nothing is said of a document whose seal cannot be read', async () => {
  const s = await seal(PRE);
  const id = await issue(s, 'mitigation_plan');
  await withTriggersDisabled('seals', async () => { await testDb.seal.update({ where: { id: s.sealId }, data: { fingerprint: '0'.repeat(64) } }); });
  expect([await states(id), await answers(id)]).toEqual([[null], null]);
});

it('the list says it once beside each document, and not beside one that was withdrawn', async () => {
  await answer(fx, p, 'Q-PP-04', PROBLEM);
  const id = await plan();
  await decide(fx, p, 'Q-PP-04', 'accepted');
  const { documents, statuses } = await read();
  const html = (docs: typeof documents) => renderToStaticMarkup(<IssuedDocumentsList orgSlug={fx.org.slug} documents={docs} statuses={statuses} latestSealNumber={null} canWithdraw={false} />);
  expect(html(documents).split('Open questions or decisions have changed since this document was made.')).toHaveLength(2);
  expect(html(documents)).not.toContain(L.answersChanged);
  expect(html([{ ...documents[0], withdrawn: { on: '2026-12-30', reason: 'Wrong model.' } }])).not.toContain('has changed');
  expect(documents[0].id).toBe(id);
});
