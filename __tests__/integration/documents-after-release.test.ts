import { randomUUID } from 'node:crypto';
import { expect, it } from 'vitest';
import { documentStatuses } from '@/lib/data/documentStatus';
import { issueDocument, listDocuments } from '@/lib/data/documents';
import { requestDigest } from '@/lib/data/idempotency';
import { sealStageReview } from '@/lib/data/seals';
import { resetDb, testDb } from '../helpers/db';
import { useFixtureContent as publishFixtureContent } from '../helpers/content';
import { answer, gate, stageIs } from '../helpers/itemSave';
import { addProject, addStageReview, buildOrg, ctxFor } from '../helpers/recordFixture';

/**
 * FR-CNT-04, FR-DOC-04: documents issued under questions without types print that consent does not apply, by a "No" that the project's form
 * contradicts. The typed questions ask consent all the same. The change of rule marks nothing; an answer to such a question does.
 */
it.each([['0.0.2-fixture'], ['0.0.3-fixture']] as const)('a document of %s is out of date once the team answers a question that it calls not applicable', async (before) => {
  await resetDb();
  await publishFixtureContent(before);
  const fx = await buildOrg();
  const p = (await addProject(fx)).id;
  const [ctx, owner] = [ctxFor(fx, 'owner'), { userId: fx.members.owner.userId, role: 'owner' as const }];
  await stageIs(fx, p, 'testing');
  await answer(fx, p, 'Q-PP-13', { status: 'not_yet' });
  await gate(fx, p, 'no');
  await testDb.projectMetadata.updateMany({ where: { projectId: p }, data: { processesPersonalData: true } });
  const { id: reviewId } = await addStageReview(fx, p, { stage: 'pre-processing' });
  const b = { requestId: randomUUID(), reviewId };
  const { value: { id: sealId } } = await sealStageReview(ctx, owner, { ...b, projectId: p }, requestDigest(b));
  const ids: string[] = [];
  const issueBoth = async () => {
    for (const documentType of ['mitigation_plan', 'data_card'] as const) {
      const a = { projectId: p, reviewId, sealId, documentType, typedFields: {}, requestId: randomUUID() };
      ids.push((await issueDocument(ctx, owner, a, requestDigest({ body: a }))).value.id);
    }
  };
  await issueBoth();
  const marks = async () => { const s = await documentStatuses(ctx, p, await listDocuments(ctx, { projectId: p })); return ids.map((id) => s.get(id)?.answersChanged); };
  expect(await marks()).toEqual([false, false]);
  await publishFixtureContent('0.0.8-fixture');
  expect(await marks()).toEqual([false, false]);
  // An answer counts as given since from the next second on: a document's own time is kept to the second.
  await new Promise((done) => { setTimeout(done, 1100); });
  await answer(fx, p, 'Q-PP-13', { status: 'partly' });
  expect(await marks()).toEqual([true, true]);
  // One that is made after the answer from the same seal prints what the seal holds.
  await issueBoth();
  expect(await marks()).toEqual([true, true, true, true]);
});
