import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { OrgRole } from '@prisma/client';
import type { Identity } from '@/lib/auth/identity';
import type { SaveDecisionRequest } from '@/types/api';
import { requestDigest } from '@/lib/data/idempotency';
import { saveDecision } from '@/lib/data/decisions';
import { loadContent } from '@/lib/content/loader';
import { loadQuestionPanel } from '@/lib/question/panel';
import { answerLabel } from '@/lib/question/answerWords';
import { isReworded } from '@/lib/question/reworded';
import { loadHistoryPage } from '@/app/(authenticated)/orgs/[slug]/projects/[id]/stages/[stage]/questions/[questionId]/history/page';
import type { Stage } from '@/types/record';
import { resetDb, testDb } from '../helpers/db';
import { publishOnly } from '../helpers/publishedContent';
import { addDecision, addProject, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

/**
 * Once content 5.3.0 runs (`fv_5_3_0`, the registry row its migration inserts), an answer saved under
 * 5.2.1 in production (`fv_5_2_1`) keeps its 5.2.1 label, raises no "good practice changed" marker (5.3.0 lists 5.2.1 in
 * `practiceSameAs`), keeps 5.2.1's words in its history, and the page names the question's primary area for the consequence
 * sentence; and a Partly save under 5.3.0 opens an area finding on the question's primary area, with no shortfall finding
 * (5.3.0 uses area findings, 5.2.1 does not). It reads the real content bundle (data/content), not the fixture one.
 */
vi.unmock('@/lib/content/root');
// 5.3.0 runs here whatever the repository runs, so what its own release promised stays tested.
vi.mock('@/lib/content/loader', async (original) => {
  const real = await original<typeof import('@/lib/content/loader')>();
  return { ...real, runningContent: () => real.loadContent('5.3.0') };
});

// One question per stage. The labels are the signed 5.2.1 Done words, which 5.3.0 keeps.
const CASES: ReadonlyArray<{ stage: Stage; questionId: string; label: string }> = [
  { stage: 'pre-processing', questionId: 'Q-PP-01', label: 'Yes, we compared the options' },
  { stage: 'in-processing', questionId: 'Q-IP-01', label: 'Yes, we wrote down the choice' },
  { stage: 'post-processing', questionId: 'Q-PO-01', label: 'Yes, we check on a set schedule' },
];

let restore: () => Promise<void>;
beforeAll(async () => { restore = await publishOnly('5.3.0'); });
afterAll(() => restore());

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

describe('content 5.3.0 running', () => {
  it.each(CASES)('$questionId, answered under 5.2.1: the 5.2.1 label, no marker, 5.2.1\'s words in its history, and the primary area named', async ({ stage, questionId, label }) => {
    const before = loadContent('5.2.1').questions.get(questionId)!;
    const after = loadContent('5.3.0');
    const primary = after.questions.get(questionId)!.primaryArea!;
    expect(after.questions.get(questionId)!.practiceSameAs).toContain('5.2.1');

    await addDecision(fx, project.id, { stage, questionId, contentVersionId: 'fv_5_2_1', status: 'done' });
    const page = await loadQuestionPanel(ctxFor(fx, 'assessor'), identity('assessor'), { projectId: project.id, stage, questionId });

    expect(page.contentSemver).toBe('5.3.0');
    expect(page.current?.content.semver).toBe('5.2.1');
    expect(page.current?.status).toBe('done');
    expect(answerLabel(page.runningQuestion, 'done')).toBe(label);
    expect(isReworded(page.question, page.current!.content.semver, page.runningQuestion)).toBe(false);
    // 5.3.0 gives every non-gate question a primary area; the page names it for the consequence sentence (5.2.1 named none).
    expect(page.consequence).toEqual({ kind: 'none', areaName: after.areas.get(primary)!.name });

    const history = await loadHistoryPage(ctxFor(fx, 'assessor'), fx.members.assessor.userId, { projectId: project.id, stage, questionId });
    expect(history?.entries[0].wording).toEqual({ text: before.text, expectedPractice: before.expectedPractice, answerLabels: before.answerLabels });
  });

  it('a Partly save opens an area finding on the question\'s primary area under fv_5_3_0, and no shortfall finding', async () => {
    const questionId = 'Q-PP-01';
    const b: SaveDecisionRequest = {
      requestId: randomUUID(), stage: 'pre-processing', questionId, baseVersionNumber: null, status: 'partly', scopeAnswer: null, optionsInPlace: [],
      reasonCode: null, reason: 'Switch test reason', decidedBy: { kind: 'member', userId: fx.members.assessor.userId }, declaredDate: '2026-12-01', evidenceIds: [],
    };
    await saveDecision(ctxFor(fx, 'assessor'), { userId: fx.members.assessor.userId, role: 'assessor' }, { ...b, projectId: project.id },
      requestDigest({ path: { id: project.id }, body: b }));

    const saved = await testDb.decisionVersion.findFirstOrThrow({ where: { projectId: project.id, questionId } });
    expect(saved.contentVersionId).toBe('fv_5_3_0');
    const areas = await testDb.finding.findMany({ where: { projectId: project.id, source: 'area' }, include: { lines: true } });
    expect(areas.map((f) => [f.riskArea, f.lines.map((l) => l.questionId)])).toEqual([[loadContent('5.3.0').questions.get(questionId)!.primaryArea, [questionId]]]);
    expect(await testDb.finding.count({ where: { projectId: project.id, source: 'shortfall' } })).toBe(0);
  });
});
