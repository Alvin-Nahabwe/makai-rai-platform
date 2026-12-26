import { beforeEach, describe, expect, it } from 'vitest';
import type { OrgRole } from '@prisma/client';
import type { ContentRef } from '@/types/api';
import type { Identity } from '@/lib/auth/identity';
import { NotFoundError } from '@/lib/data/tenant';
import { loadQuestionPanel } from '@/lib/question/panel';
import { loadFieldMap } from '@/lib/documents/fieldMaps';
import { notApplicablePrints } from '@/lib/documents/notApplicablePrints';
import { isReworded } from '@/lib/question/reworded';
import { resetDb } from '../helpers/db';
import { useFixtureContent } from '../helpers/content';
import { addDecision, addProject, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

/**
 * S-12's panel data (FR-DEC-01, FR-CNT-07, FR-CNT-08, FR-DEC-10, UX-10, UX-11, UX-26), read through the tenant lane
 * on the fixture content bundle (contract "Content bundle"): the question ids are fixture ids.
 */
let c1: ContentRef;
let fx: OrgFixture;
let project: { id: string };

beforeEach(async () => {
  await resetDb();
  c1 = await useFixtureContent('0.0.1-fixture');
  fx = await buildOrg();
  project = await addProject(fx);
});

const identity = (role: OrgRole): Identity => ({
  userId: fx.members[role].userId, email: fx.members[role].email, name: fx.members[role].name, platformRole: 'assessor', mustChangePassword: false,
});
const panel = (role: OrgRole, questionId: string) =>
  loadQuestionPanel(ctxFor(fx, role), identity(role), { projectId: project.id, stage: 'pre-processing', questionId });

describe('loadQuestionPanel', () => {
  it('FR-CNT-08 FR-CNT-07: after the running content rewords the practice, the panel holds both wordings', async () => {
    await addDecision(fx, project.id, { stage: 'pre-processing', questionId: 'Q-PP-01', contentVersionId: c1.contentVersionId, status: 'done' });
    await useFixtureContent('0.0.2-fixture');
    const d = await panel('assessor', 'Q-PP-01');
    expect(d.question.expectedPractice).not.toBe(d.runningQuestion.expectedPractice);
    expect(isReworded(d.question, d.current!.content.semver, d.runningQuestion)).toBe(true);
    expect(d.contentSemver).toBe('0.0.2-fixture');
    expect(d.current?.versionNumber).toBe(1);
    expect(d.historyCount).toBe(1);
  });

  it('Step A wiring: the panel carries where a Not applicable reason prints, from the field maps for this question', async () => {
    const d = await panel('assessor', 'Q-PP-01');
    expect(d.notApplicablePrints).toBe(notApplicablePrints(loadFieldMap('data_card'), loadFieldMap('model_card'), 'Q-PP-01'));
    // Another question of another group gives its own group (the panel does not fix one answer).
    const groups = new Set(['Q-PP-01', 'Q-PP-02', 'Q-PP-08', 'Q-PP-18'].map((q) => notApplicablePrints(loadFieldMap('data_card'), loadFieldMap('model_card'), q)));
    expect(groups.size).toBeGreaterThan(1);
    const other = await panel('assessor', 'Q-PP-18');
    expect(other.notApplicablePrints).toBe(notApplicablePrints(loadFieldMap('data_card'), loadFieldMap('model_card'), 'Q-PP-18'));
  });

  it('FR-CNT-07: with no decision, or a withdrawal as the current version, the question is the running wording', async () => {
    await useFixtureContent('0.0.2-fixture');
    const none = await panel('assessor', 'Q-PP-01');
    expect(none.question.expectedPractice).toBe(none.runningQuestion.expectedPractice);
    await addDecision(fx, project.id, { stage: 'pre-processing', questionId: 'Q-PP-01', contentVersionId: c1.contentVersionId, status: 'done' });
    await addDecision(fx, project.id, { stage: 'pre-processing', questionId: 'Q-PP-01', contentVersionId: c1.contentVersionId, status: 'withdrawn', withdrawalCode: 'duplicate' });
    const w = await panel('assessor', 'Q-PP-01');
    expect(w.current?.status).toBe('withdrawn');
    expect(w.question.expectedPractice).toBe(w.runningQuestion.expectedPractice);
  });

  // React writes an object it has already written as a reference, and two equal objects twice.
  it('NFR-PERF-02: sends one question object when the answer was given under the running version', async () => {
    const none = await panel('assessor', 'Q-PP-01');
    expect(none.question).toBe(none.runningQuestion);
    await addDecision(fx, project.id, { stage: 'pre-processing', questionId: 'Q-PP-01', contentVersionId: c1.contentVersionId, status: 'done' });
    const same = await panel('assessor', 'Q-PP-01');
    expect(same.current?.versionNumber).toBe(1);
    expect(same.question).toBe(same.runningQuestion);
  });

  it('FR-CNT-07 NFR-PERF-02: keeps the answered wording, as an object of its own, when the answer is older', async () => {
    const before = await panel('assessor', 'Q-PP-01');
    await addDecision(fx, project.id, { stage: 'pre-processing', questionId: 'Q-PP-01', contentVersionId: c1.contentVersionId, status: 'done' });
    await useFixtureContent('0.0.2-fixture');
    const d = await panel('assessor', 'Q-PP-01');
    expect(d.question).not.toBe(d.runningQuestion);
    expect(d.question).toEqual(before.runningQuestion);
    expect(d.runningQuestion).not.toEqual(before.runningQuestion);
  });

  it('FR-DEC-10 UX-10: Same as my last save comes from the viewer\'s newest save in this project only', async () => {
    const empty = await panel('assessor', 'Q-PP-02');
    expect(empty.lastOwnSaveDate).toBeNull();
    await addDecision(fx, project.id, { stage: 'pre-processing', questionId: 'Q-PP-01', contentVersionId: c1.contentVersionId, status: 'done', declaredDate: '2026-10', by: 'assessor' });
    await addDecision(fx, project.id, { stage: 'pre-processing', questionId: 'Q-PP-03', contentVersionId: c1.contentVersionId, status: 'done', declaredDate: '2026-09-01', by: 'owner' });
    const other = await addProject(fx);
    await addDecision(fx, other.id, { stage: 'pre-processing', questionId: 'Q-PP-04', contentVersionId: c1.contentVersionId, status: 'done', declaredDate: '2025', by: 'assessor' });
    expect((await panel('assessor', 'Q-PP-02')).lastOwnSaveDate).toBe('2026-10');
  });

  it('FR-DEC-01 UX-31: the form is writable for owner, admin and assessor, and for nobody in an archived project', async () => {
    for (const r of ['owner', 'admin', 'assessor'] as const) expect((await panel(r, 'Q-PP-01')).canWrite).toBe(true);
    for (const r of ['reviewer', 'viewer'] as const) expect((await panel(r, 'Q-PP-01')).canWrite).toBe(false);
    expect((await panel('reviewer', 'Q-PP-01')).canRaiseFinding).toBe(true);
    expect((await panel('viewer', 'Q-PP-01')).canRaiseFinding).toBe(false);
    project = await addProject(fx, { archived: true });
    expect(await panel('owner', 'Q-PP-01')).toMatchObject({ canWrite: false, canRaiseFinding: false, projectArchived: true });
  });

  it('NFR-SEC-02: the question panel of organisation B\'s project is not found for organisation A', async () => {
    const pB = await addProject(await buildOrg({ label: 'b' }));
    await expect(loadQuestionPanel(ctxFor(fx, 'owner'), identity('owner'), { projectId: pB.id, stage: 'pre-processing', questionId: 'Q-PP-01' }))
      .rejects.toBeInstanceOf(NotFoundError);
  });

  it('NFR-SEC-02 FR-DEC-01: a question id the running content lacks, or one of another stage, is not found', async () => {
    await expect(panel('owner', 'Q-PP-999')).rejects.toBeInstanceOf(NotFoundError);
    await expect(panel('owner', 'Q-IP-01')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('UX-11 UX-42 UX-26 NFR-SEC-02: members are of this organisation only, without the viewer; position follows the stage order; orgId is the context organisation', async () => {
    await buildOrg({ label: 'other' });   // its five members must not be listed
    const d = await panel('assessor', 'Q-PP-01');
    expect(d.orgId).toBe(fx.org.id);
    expect(d.orgSlug).toBe(fx.org.slug);
    expect(d.viewer).toEqual({ userId: fx.members.assessor.userId, name: fx.members.assessor.name, role: 'assessor' });
    expect(d.members.map((m) => m.userId)).not.toContain(fx.members.assessor.userId);
    expect(d.members.map((m) => m.userId).sort()).toEqual(['owner', 'admin', 'reviewer', 'viewer'].map((r) => fx.members[r as OrgRole].userId).sort());
    expect(d.position).toMatchObject({ index: 0, total: 24, previousId: null, nextId: 'Q-PP-02' });
  });

  it('FR-CNT-04 (screen) workshop walk S3: with the gate at no, the position still counts all 24 questions of the stage while Next skips Q-PP-13 and Q-PP-14; unanswered, they are next', async () => {
    expect((await panel('assessor', 'Q-PP-GATE-SENSITIVE')).position.nextId).toBe('Q-PP-13');
    await addDecision(fx, project.id, { stage: 'pre-processing', questionId: 'Q-PP-GATE-SENSITIVE', contentVersionId: c1.contentVersionId, scopeAnswer: 'no' });
    const d = await panel('assessor', 'Q-PP-GATE-SENSITIVE');
    expect(d.gateAnswer).toBe('no');
    expect(d.position.total).toBe(24);
    expect(d.position.nextId).toBe('Q-PP-15');
  });

  it('workshop walk S3: with the gate at no, Q-PP-13 and Q-PP-14 hold their own places of 24, and Q-PP-13 leads to its nearest applying neighbours', async () => {
    await addDecision(fx, project.id, { stage: 'pre-processing', questionId: 'Q-PP-GATE-SENSITIVE', contentVersionId: c1.contentVersionId, scopeAnswer: 'no' });
    const { questionsInStage, runningContent } = await import('@/lib/content/loader');
    const order = questionsInStage(runningContent(), 'pre-processing').map((q) => q.id);
    const q13 = await panel('assessor', 'Q-PP-13');
    const q14 = await panel('assessor', 'Q-PP-14');
    expect(q13.gateAnswer).toBe('no');
    expect(q13.position).toEqual({ index: order.indexOf('Q-PP-13'), total: 24, previousId: 'Q-PP-GATE-SENSITIVE', nextId: 'Q-PP-15' });
    expect(q14.position).toEqual({ index: order.indexOf('Q-PP-14'), total: 24, previousId: 'Q-PP-GATE-SENSITIVE', nextId: 'Q-PP-15' });
    expect(q13.position.index).not.toBe(q14.position.index);
    // The applying neighbours skip the switched-off pair from either side.
    expect((await panel('assessor', 'Q-PP-15')).position.previousId).toBe('Q-PP-GATE-SENSITIVE');
  });

  it('workshop walk S3: with the gate at no, the 24 questions of the stage take the places 0 to 23, none repeated, in the stage\'s order', async () => {
    await addDecision(fx, project.id, { stage: 'pre-processing', questionId: 'Q-PP-GATE-SENSITIVE', contentVersionId: c1.contentVersionId, scopeAnswer: 'no' });
    const { questionsInStage, runningContent } = await import('@/lib/content/loader');
    const order = questionsInStage(runningContent(), 'pre-processing').map((q) => q.id);
    expect(order).toHaveLength(24);
    const positions = await Promise.all(order.map((id) => panel('assessor', id).then((d) => d.position)));
    expect(positions.map((p) => p.index)).toEqual(order.map((_, i) => i));
    expect(new Set(positions.map((p) => p.total))).toEqual(new Set([24]));
  });

  it('workshop walk S3: the position total is the number of rows All questions lists for the stage, gate at no or not', async () => {
    const { loadStagePage } = await import('@/app/(authenticated)/orgs/[slug]/projects/[id]/stages/[stage]/page');
    const rows = async () => (await loadStagePage(ctxFor(fx, 'assessor'), fx.members.assessor.userId, project.id, 'pre-processing'))!.rows.length;
    expect((await panel('assessor', 'Q-PP-13')).position.total).toBe(await rows());
    await addDecision(fx, project.id, { stage: 'pre-processing', questionId: 'Q-PP-GATE-SENSITIVE', contentVersionId: c1.contentVersionId, scopeAnswer: 'no' });
    expect((await panel('assessor', 'Q-PP-13')).position.total).toBe(await rows());
    expect(await rows()).toBe(24);
  });
});
