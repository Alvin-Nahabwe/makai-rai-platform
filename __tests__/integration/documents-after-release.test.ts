import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { documentStatuses } from '@/lib/data/documentStatus';
import { issueDocument, listDocuments } from '@/lib/data/documents';
import { requestDigest } from '@/lib/data/idempotency';
import { sealStageReview } from '@/lib/data/seals';
import { DOCUMENTS_COPY } from '@/lib/documents/copy';
import type { DocumentType } from '@/types/record';
import { resetDb, testDb } from '../helpers/db';
import { useFixtureContent as publishFixtureContent } from '../helpers/content';
import { answer, gate, stageIs } from '../helpers/itemSave';
import { addProject, addStageReview, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

let fx: OrgFixture;
let p: string;
let ids: string[];
let seal: { reviewId: string; sealId: string };
const as = () => [ctxFor(fx, 'owner'), { userId: fx.members.owner.userId, role: 'owner' as const }] as const;
const usesPersonalData = () => testDb.projectMetadata.updateMany({ where: { projectId: p }, data: { processesPersonalData: true } });
async function begin(version: Parameters<typeof publishFixtureContent>[0]) {
  await resetDb();
  await publishFixtureContent(version);
  fx = await buildOrg();
  p = (await addProject(fx)).id;
  await stageIs(fx, p, 'testing');
}
async function sealed() {
  const { id: reviewId } = await addStageReview(fx, p, { stage: 'pre-processing' });
  const b = { requestId: randomUUID(), reviewId };
  seal = { reviewId, sealId: (await sealStageReview(...as(), { ...b, projectId: p }, requestDigest(b))).value.id };
}
async function issue(documentType: DocumentType, typedFields: Record<string, string> = {}) {
  const a = { projectId: p, ...seal, documentType, typedFields, requestId: randomUUID() };
  ids.push((await issueDocument(...as(), a, requestDigest({ body: a }))).value.id);
}
const issueBoth = async () => { await issue('mitigation_plan'); await issue('data_card'); };
const marks = async () => { const s = await documentStatuses(as()[0], p, await listDocuments(as()[0], { projectId: p })); return ids.map((id) => s.get(id)?.answersChanged); };
/** An answer counts as given since from the next second on: a document's own time is kept to the second. */
const nextSecond = () => new Promise((done) => { setTimeout(done, 1100); });

beforeEach(() => { ids = []; });

/**
 * FR-CNT-04, FR-DOC-04: documents issued under questions without types print that consent does not apply, by a "No" that the project's form
 * contradicts. The typed questions ask consent all the same. The change of rule marks nothing; an answer that it bears on does.
 */
describe.each([['0.0.2-fixture'], ['0.0.3-fixture']] as const)('a document of %s, once the typed questions run', (before) => {
  it('is out of date when the team answers a question that it calls not applicable', async () => {
    await begin(before);
    await answer(fx, p, 'Q-PP-13', { status: 'not_yet' });
    await gate(fx, p, 'no');
    await usesPersonalData();
    await sealed();
    await issueBoth();
    expect(await marks()).toEqual([false, false]);
    await publishFixtureContent('0.0.8-fixture');
    expect(await marks()).toEqual([false, false]);
    await nextSecond();
    await answer(fx, p, 'Q-PP-13', { status: 'partly' });
    expect(await marks()).toEqual([true, true]);
    // One that is made after the answer from the same seal prints what the seal holds.
    await issueBoth();
    expect(await marks()).toEqual([true, true, true, true]);
  });
  it('is not out of date for a plan when a later "No" to personal data switches nothing off', async () => {
    await begin(before);
    await gate(fx, p, 'yes');
    await answer(fx, p, 'Q-PP-13', { status: 'partly' });
    await usesPersonalData();
    await sealed();
    await issueBoth();
    await publishFixtureContent('0.0.8-fixture');
    await nextSecond();
    await gate(fx, p, 'no');
    // The card prints the answer on personal data itself, which is another one now.
    expect(await marks()).toEqual([false, true]);
  });
});

describe('the date of an ethics approval', () => {
  const approved = (date: string) => ({ 'DC-15:state': 'approved', 'DC-15:committee': 'REC', 'DC-15:reference': 'R1', 'DC-15:date': date });
  beforeEach(async () => { await begin('0.0.3-fixture'); await sealed(); });
  it.each([['2026-02-31'], ['2026-13-01'], [' 2026-02-31 '], ['31/02/2027'], ['31.2.2027'], ['32-01-2027'], ['31/02/27'], ['2027/02/31'], ['2027-2-31'], ['31 / 02 / 2027'], ['31. 2. 2027.'], ['31 02 2027'], ['2027.13.01']])('is refused at its box when it is no day of the calendar (%s)', async (date) => {
    await expect(issue('data_card', approved(date))).rejects.toMatchObject({ status: 422, extra: { fields: [{ field: 'typedFields.DC-15:date', message: DOCUMENTS_COPY.fieldMessages.noSuchDay }] } });
  });
  it.each([['2026-02-28'], ['in March 2026'], ['03/04/2026'], ['28/02/2027'], ['REC/31/2027'], ['28/02/27'], ['12/31/2026'], ['2027/2/28'], ['12 2026'], ['31 March 2026']])('is taken when it is one, or in words (%s)', async (date) => { await issue('data_card', approved(date)); expect(ids).toHaveLength(1); });
});
