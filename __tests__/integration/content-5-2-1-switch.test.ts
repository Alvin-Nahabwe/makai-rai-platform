import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { OrgRole } from '@prisma/client';
import type { Identity } from '@/lib/auth/identity';
import { loadContent } from '@/lib/content/loader';
import { loadQuestionPanel } from '@/lib/question/panel';
import { answerLabel } from '@/lib/question/answerWords';
import { isReworded } from '@/lib/question/reworded';
import { loadHistoryPage } from '@/app/(authenticated)/orgs/[slug]/projects/[id]/stages/[stage]/questions/[questionId]/history/page';
import type { Stage } from '@/types/record';
import { resetDb } from '../helpers/db';
import { publishOnly } from '../helpers/publishedContent';
import { addDecision, addProject, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

/**
 * Once content 5.2.1 runs, an answer saved under 5.2.0 in production
 * (`fv_5_2_0`, the registry row its migration inserted) shows the 5.2.1 label on the question page, raises no "good
 * practice changed" marker where the 5.2.1 question lists 5.2.0 in `practiceSameAs`, and keeps 5.2.0's words in its
 * history. It reads the real content bundle (data/content), not the fixture one. 5.3.0 stands in for the running version; it keeps 5.2.1's words and lists 5.2.0 in
 * `practiceSameAs`, so the same answer still shows the 5.2.1 label and no marker (the page's running version is 5.3.0).
 */
vi.unmock('@/lib/content/root');
// 5.3.0 runs here whatever the repository runs: the words of 5.2.1 live on in 5.3.0 and not after it.
vi.mock('@/lib/content/loader', async (original) => {
  const real = await original<typeof import('@/lib/content/loader')>();
  return { ...real, runningContent: () => real.loadContent('5.3.0') };
});

// One question per stage whose 5.2.1 Done label, text and expected practice all differ from 5.2.0's, and whose
// practiceSameAs lists 5.2.0, so each assertion below can fail. The labels are the signed 5.2.1 words.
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

describe('content 5.2.1 words running (5.3.0 keeps them), an answer saved under 5.2.0', () => {
  it.each(CASES)('$questionId: shows the 5.2.1 label, no "good practice changed" marker, and 5.2.0\'s words in its history', async ({ stage, questionId, label }) => {
    const before = loadContent('5.2.0').questions.get(questionId)!;
    const after = loadContent('5.2.1').questions.get(questionId)!;
    // The case can fail: the words differ, and 5.2.1 says the practice is the same as 5.2.0's.
    expect(after.text).not.toBe(before.text);
    expect(after.expectedPractice).not.toBe(before.expectedPractice);
    expect(after.practiceSameAs).toContain('5.2.0');

    await addDecision(fx, project.id, { stage, questionId, contentVersionId: 'fv_5_2_0', status: 'done' });
    const page = await loadQuestionPanel(ctxFor(fx, 'assessor'), identity('assessor'), { projectId: project.id, stage, questionId });

    expect(page.contentSemver).toBe('5.3.0');
    expect(page.current?.content.semver).toBe('5.2.0');
    // The decision card offers the answers with the running question's labels; what is only read keeps the answered version's.
    expect(page.current?.status).toBe('done');
    expect(answerLabel(page.runningQuestion, 'done')).toBe(label);
    // No marker, as the page decides it. The page's question must be the answered (5.2.0) version, or the
    // check below compares 5.2.1 with itself (the panel falls back to the running question when the lookup misses).
    expect(page.question.expectedPractice).toBe(before.expectedPractice);
    expect(isReworded(page.question, page.current!.content.semver, page.runningQuestion)).toBe(false);

    // The history entry carries 5.2.0's own words.
    const history = await loadHistoryPage(ctxFor(fx, 'assessor'), fx.members.assessor.userId, { projectId: project.id, stage, questionId });
    expect(history?.entries[0].wording).toEqual({ text: before.text, expectedPractice: before.expectedPractice, answerLabels: before.answerLabels });
    expect(history?.entries[0].wording?.answerLabels?.done).not.toBe(label);
  });
});
