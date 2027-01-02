import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { OrgRole } from '@prisma/client';
import type { Identity } from '@/lib/auth/identity';
import type { SaveDecisionRequest } from '@/types/api';
import { requestDigest } from '@/lib/data/idempotency';
import { saveDecision } from '@/lib/data/decisions';
import { issueDocument } from '@/lib/data/documents';
import { checkSeal } from '@/lib/data/seals';
import { loadContent, runningContent } from '@/lib/content/loader';
import { loadQuestionPanel } from '@/lib/question/panel';
import { answerLabel } from '@/lib/question/answerWords';
import { askedOtherwise } from '@/lib/question/changedSince';
import { isReworded } from '@/lib/question/reworded';
import { loadHistoryPage } from '@/app/(authenticated)/orgs/[slug]/projects/[id]/stages/[stage]/questions/[questionId]/history/page';
import { DOCUMENT_TYPES, type Stage } from '@/types/record';
import { resetDb, testDb } from '../helpers/db';
import { addDecision, addProject, addStageReview, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';
import { sealFixture } from '../helpers/sealFixture';

/**
 * Once content 5.4.0 runs (`fv_5_4_0`, the registry row its migration inserts), an answer saved under 5.3.0 in production keeps its
 * words in its history and is marked only where 5.4.0 asks for another practice or asks something else; and an answer that leaves
 * something open is stored as an open item with its type, on a finding of its own, where 5.3.0 opened an area finding. A stage answered
 * under it is sealed in the third format, and every document is issued from that seal. It reads the
 * real content bundle and the real `running`, because that switch is what it tests.
 */
vi.unmock('@/lib/content/root');

const V = 'fv_5_4_0';
let fx: OrgFixture;
let project: { id: string };
beforeEach(async () => {
  await resetDb();
  fx = await buildOrg();
  project = await addProject(fx);
});
const identity = (role: OrgRole): Identity => ({
  userId: fx.members[role].userId, email: fx.members[role].email, name: fx.members[role].name, platformRole: 'assessor', mustChangePassword: false,
});
const panel = (stage: Stage, questionId: string) => loadQuestionPanel(ctxFor(fx, 'assessor'), identity('assessor'), { projectId: project.id, stage, questionId });
const partly = async (stage: Stage, questionId: string): Promise<void> => {
  const b: SaveDecisionRequest = {
    requestId: randomUUID(), stage, questionId, baseVersionNumber: null, status: 'partly', scopeAnswer: null, optionsInPlace: [],
    reasonCode: null, reason: 'Switch test reason', decidedBy: { kind: 'member', userId: fx.members.assessor.userId }, declaredDate: '2027-01-01', evidenceIds: [],
  };
  await saveDecision(ctxFor(fx, 'assessor'), { userId: fx.members.assessor.userId, role: 'assessor' }, { ...b, projectId: project.id },
    requestDigest({ path: { id: project.id }, body: b }));
};

describe('content 5.4.0 running', () => {
  it('is the version that runs and the only one published', async () => {
    expect(runningContent().semver).toBe('5.4.0');
    const released = await testDb.frameworkVersion.findMany({ where: { status: 'published', NOT: { semver: { endsWith: '-fixture' } } }, select: { id: true } });
    expect(released.map((v) => v.id)).toEqual([V]);
  });

  it.each([
    // The practice and the question are those of 5.3.0.
    { stage: 'post-processing', questionId: 'Q-PO-01', practice: false, asked: false },
    // 5.4.0 asks something else under the same practice.
    { stage: 'pre-processing', questionId: 'Q-PP-03', practice: false, asked: true },
    // 5.4.0 has another good practice.
    { stage: 'in-processing', questionId: 'Q-IP-06', practice: true, asked: false },
  ] as const)('$questionId, answered under 5.3.0: its words stay in the history, and the page says what changed', async ({ stage, questionId, practice, asked }) => {
    const before = loadContent('5.3.0').questions.get(questionId)!;
    await addDecision(fx, project.id, { stage, questionId, contentVersionId: 'fv_5_3_0', status: 'done' });
    const page = await panel(stage, questionId);

    expect(page.contentSemver).toBe('5.4.0');
    expect(page.current?.content.semver).toBe('5.3.0');
    expect(answerLabel(page.question, 'done')).toBe(before.answerLabels!.done);
    expect(isReworded(page.question, '5.3.0', page.runningQuestion)).toBe(practice);
    expect(askedOtherwise(page.runningQuestion, '5.3.0', 'done').length > 0).toBe(asked);

    const history = await loadHistoryPage(ctxFor(fx, 'assessor'), fx.members.assessor.userId, { projectId: project.id, stage, questionId });
    expect(history?.entries[0].wording).toMatchObject({ text: before.text, expectedPractice: before.expectedPractice, answerLabels: before.answerLabels });
  });

  it('a Partly save on a safeguard is stored under fv_5_4_0 and opens one item with its type, and no area finding', async () => {
    const questionId = 'Q-PO-11';
    await partly('post-processing', questionId);

    expect((await testDb.decisionVersion.findFirstOrThrow({ where: { projectId: project.id, questionId } })).contentVersionId).toBe(V);
    const findings = await testDb.finding.findMany({ where: { projectId: project.id }, include: { lines: true } });
    expect(findings.map((f) => [f.source, f.type, f.riskArea, f.lines.map((l) => [l.questionId, l.type])]))
      .toEqual([['item', 'not_in_place', loadContent('5.4.0').questions.get(questionId)!.primaryArea, [[questionId, 'not_in_place']]]]);
  });

  it.each(DOCUMENT_TYPES)('a stage answered under it is sealed in the third format, and its %s is issued with the answer in it', async (documentType) => {
    const stage: Stage = { data_card: 'pre-processing', model_card: 'in-processing', mitigation_plan: 'in-processing' }[documentType] as Stage;
    // One that opens an item at "Partly" and asks for no boxes, so that the answer above is a whole one.
    const question = [...loadContent('5.4.0').questions.values()].find((q) => q.stage === stage && (q.kind === 'safeguard' || q.kind === 'examination') && !q.answerParts?.length)!;
    await partly(stage, question.id);
    const review = await addStageReview(fx, project.id, { stage });
    const { id: sealId } = await sealFixture(fx, review.id, { projectId: project.id });
    expect((await testDb.seal.findUniqueOrThrow({ where: { id: sealId } })).format).toBe('makrai.seal/3');
    expect(await checkSeal(ctxFor(fx, 'viewer'), sealId)).toMatchObject({ kind: 'valid' });

    const body = { requestId: randomUUID(), documentType, sealId, typedFields: {} };
    const { value } = await issueDocument(ctxFor(fx, 'admin'), { userId: fx.members.admin.userId, role: 'admin' }, { ...body, projectId: project.id, reviewId: review.id },
      requestDigest({ path: { id: project.id, reviewId: review.id }, body }));
    const issued = await testDb.issuedDocument.findUniqueOrThrow({ where: { id: value.id } });
    expect(issued.plainText).toContain(`${Object.values(question.findingSentences!)[0].replace(/\.$/, '')} (${question.id})`);
  });
});
