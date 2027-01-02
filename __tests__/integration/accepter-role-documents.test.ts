import { randomUUID } from 'node:crypto';
import { expect, it, vi } from 'vitest';
import { issueDocument, readDocumentPdf } from '@/lib/data/documents';
import { requestDigest } from '@/lib/data/idempotency';
import { resetDb, testDb } from '../helpers/db';
// Aliased: the name starts with "use", and react-hooks/rules-of-hooks reads any such call as a React hook.
import { useFixtureContent as publishFixtureContent } from '../helpers/content';
import { addAcceptedRisk, addDecision, addFinding, addProject, addStageReview, buildOrg, ctxFor } from '../helpers/recordFixture';
import { sealFixture } from '../helpers/sealFixture';
import { pdfTextRuns } from '../helpers/pdfText';

// Issuing renders a PDF with an embedded font (about a second on a loaded host).
vi.setConfig({ testTimeout: 60_000 });

it('R4: a sealed document names the accepter with the accepter\'s stored role, when another member with another role recorded it', async () => {
  await resetDb();
  const { contentVersionId } = await publishFixtureContent('0.0.1-fixture');
  const fx = await buildOrg();
  const accepter = fx.members.assessor;
  const recorder = fx.members.owner;
  const projectId = (await addProject(fx)).id;
  await addDecision(fx, projectId, {
    stage: 'pre-processing', questionId: 'Q-PP-12', contentVersionId, status: 'done', decidedBy: { kind: 'member', userId: recorder.userId }, declaredDate: '2026-10-30',
  });
  const reviewId = (await addStageReview(fx, projectId, { stage: 'pre-processing', preparedFor: 'ethics submission' })).id;
  const finding = await addFinding(fx, projectId, { stage: 'pre-processing', source: 'team', riskArea: 'PP-03' });
  const risk = await addAcceptedRisk(fx, finding.id, { acceptedBy: { kind: 'member', userId: accepter.userId }, by: 'owner' });
  // The row itself holds two people and two roles; without this the assertions below could not tell them apart.
  expect(await testDb.acceptedRisk.findUniqueOrThrow({ where: { id: risk.id }, select: { acceptedByUserId: true, accepterRole: true, enteredById: true, enteredByRole: true } }))
    .toEqual({ acceptedByUserId: accepter.userId, accepterRole: 'assessor', enteredById: recorder.userId, enteredByRole: 'owner' });

  const sealId = (await sealFixture(fx, reviewId, { projectId })).id;
  const typedFields = { 'MP-09': 'Reviewed with the PI.' };
  const requestId = randomUUID();
  const digest = requestDigest({ path: { id: projectId, reviewId }, body: { requestId, documentType: 'mitigation_plan', sealId, typedFields } });
  const issued = await issueDocument(ctxFor(fx, 'admin'), { userId: fx.members.admin.userId, role: 'admin' },
    { projectId, reviewId, sealId, documentType: 'mitigation_plan', typedFields, requestId }, digest);

  const text = pdfTextRuns((await readDocumentPdf(ctxFor(fx, 'admin'), issued.value.id)).bytes).join(' ').replace(/\s+/g, ' ');
  expect(text).toContain(`Accepted by: ${accepter.name}, Assessor in the organisation at the time`);
  expect(text).not.toContain('Owner in the organisation at the time');
});
