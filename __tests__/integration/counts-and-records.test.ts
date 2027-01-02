import { randomUUID } from 'node:crypto';
import type { OrgRole } from '@prisma/client';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Identity } from '@/lib/auth/identity';
import { runningContent } from '@/lib/content/loader';
import { confirmAction } from '@/lib/data/actionConfirmations';
import { checkWindow, decisionsToCheck } from '@/lib/data/decisionsToCheck';
import { readDocumentSnapshot } from '@/lib/data/documents';
import { addMitigation, updateMitigation } from '@/lib/data/findings';
import { stageFollowUpCounts } from '@/lib/data/followup';
import { requestDigest } from '@/lib/data/idempotency';
import { sealStageReview } from '@/lib/data/seals';
import { withOrg } from '@/lib/data/tenant';
import { eatDate } from '@/lib/followup/overdue';
import { loadFindingsPage } from '@/lib/findings/pageData';
import { loadQuestionPanel } from '@/lib/question/panel';
import { resetDb, testDb } from '../helpers/db';
import { useFixtureContent as publishFixtureContent } from '../helpers/content';
import { answer, BOXES, decide, decideOnFinding, end, gate, itemsOf, stageIs } from '../helpers/itemSave';
import { addFinding, addProject, addStageReview, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

/** Rules that a mistake could break with every other test passing: what is counted once, what ended by whom, and what an older record still says. */
let fx: OrgFixture;
let p: string;
const as = (role: OrgRole) => [ctxFor(fx, role), { userId: fx.members[role].userId, role }] as const;
const identity = (): Identity => ({ userId: fx.members.owner.userId }) as Identity;
beforeEach(async () => { await resetDb(); await publishFixtureContent('0.0.8-fixture'); fx = await buildOrg(); p = (await addProject(fx)).id; await stageIs(fx, p, 'testing'); });

it('FR-FUP-01: a question that stands on two findings is one open question', async () => {
  // An accepted problem; an answer under a version that asks the same question as another kind of question; the acceptance ends.
  await answer(fx, p, 'Q-IP-14', { status: 'done', result: 'concern' });
  const { value: [d] } = await decide(fx, p, 'Q-IP-14', 'accepted', { lastDay: '2099-01-31' });
  await publishFixtureContent('0.0.9-fixture');
  await answer(fx, p, 'Q-IP-14', { status: 'not_yet' });
  await end(fx, p, d.id);
  const open = (await itemsOf(fx, p)).filter((i) => i.state.state === 'open');
  expect([open.length, new Set(open.map((i) => i.findingId)).size]).toEqual([2, 2]);
  expect(await stageFollowUpCounts(ctxFor(fx, 'owner'), p, 'in-processing', eatDate(new Date()))).toMatchObject({ openFindings: 2, openQuestions: 1 });
  expect((await loadFindingsPage(ctxFor(fx, 'owner'), identity(), { projectId: p, stage: null, raise: null } as never)).openCount).toEqual({ findings: 2, questions: 1 });
});

describe('FR-FND-05: decisions to check again', () => {
  it('count the 30 days ahead by the day in East Africa', () => {
    expect(checkWindow(new Date('2026-12-31T22:30:00.000Z')).lastDay).toBe('2027-01-31');
    expect(checkWindow(new Date('2026-12-31T20:30:00.000Z')).lastDay).toBe('2027-01-30');
  });
  it('leave out the acceptance of a whole finding that a person ended', async () => {
    const f = await addFinding(fx, p, { source: 'team', riskArea: 'PP-02', stage: 'pre-processing' });
    const { value: [d] } = await decideOnFinding(fx, p, f.id, { lastDay: eatDate(new Date(Date.now() + 86_400_000)) });
    const list = () => decisionsToCheck(ctxFor(fx, 'owner'), { ...checkWindow(new Date()), projectId: p });
    expect(await list()).toHaveLength(1);
    await end(fx, p, d.id);
    expect(await list()).toEqual([]);
  });
});

it('FR-FND-04: a confirmation waits for a writer who holds the finding', async () => {
  await answer(fx, p, 'Q-IP-21', { status: 'not_yet' });
  const { findingId } = (await itemsOf(fx, p))[0];
  const b = { requestId: randomUUID(), what: 'Write the rule.', ownerUserId: fx.members.assessor.userId, dueDate: '2027-03-01', status: 'done' as const, followsControl: null, closureNote: 'Agreed.', cancelReason: null, evidenceIds: [] };
  const v = (await addMitigation(...as('assessor'), { ...b, projectId: p, findingId }, requestDigest(b))).value;
  let confirmed = false;
  let sent: Promise<unknown> = Promise.resolve();
  await testDb.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('finding:' || ${findingId}, 0))`;
    const c = { requestId: randomUUID(), versionNumber: v.versionNumber, evidenceId: null };
    sent = confirmAction(...as('reviewer'), { ...c, projectId: p, findingId, mitigationId: v.mitigationId }, requestDigest(c)).then(() => { confirmed = true; });
    // Until somebody waits for the lock, and not for a length of time: on a slow machine a confirmation that waits for nobody would pass as one that does.
    const waiting = () => testDb.$queryRaw<Array<{ n: number }>>`SELECT count(*)::int AS n FROM pg_locks WHERE locktype = 'advisory' AND NOT granted AND database = (SELECT oid FROM pg_database WHERE datname = current_database())`;
    while ((await waiting())[0].n === 0 && !confirmed) await new Promise((next) => { setTimeout(next, 20); });
    expect(confirmed).toBe(false);
  });
  await sent;
  expect(confirmed).toBe(true);
});

it('FR-FND-05: a record that something cannot be found out, made before any answer, ends with an answer that says all', async () => {
  const limit = async () => (await loadQuestionPanel(ctxFor(fx, 'viewer'), { userId: fx.members.viewer.userId } as Identity, { projectId: p, stage: 'pre-processing', questionId: 'Q-PP-11' })).limit;
  await decide(fx, p, 'Q-PP-11', 'cannot_establish');
  expect(await limit()).not.toBeNull();
  await answer(fx, p, 'Q-PP-11', { status: 'partly' });
  expect(await limit()).not.toBeNull();
  await answer(fx, p, 'Q-PP-11', { status: 'done', result: 'none' });
  expect(await limit()).toBeNull();
});

it('FR-FND-03: under questions without types, taking off who has to act is accepted, as there is nobody to take off', async () => {
  await publishFixtureContent('0.0.3-fixture');
  const f = await addFinding(fx, p, { source: 'team', riskArea: 'PP-02', stage: 'pre-processing' });
  const b = { requestId: randomUUID(), what: 'Write the rule.', ownerUserId: fx.members.assessor.userId, dueDate: '2027-03-01', status: 'planned' as const, followsControl: null, closureNote: null, cancelReason: null, evidenceIds: [] };
  const v = (await addMitigation(...as('assessor'), { ...b, projectId: p, findingId: f.id }, requestDigest(b))).value;
  const u = { ...b, requestId: randomUUID(), baseVersionNumber: v.versionNumber, changeNote: null, held: null };
  expect((await updateMitigation(...as('assessor'), { ...u, projectId: p, findingId: f.id, mitigationId: v.mitigationId }, requestDigest(u))).value).toMatchObject({ versionNumber: 2, heldBy: null });
});

it('FR-DOC-01: the plan of a finding from before findings had types names a waived answer in its own words', async () => {
  await publishFixtureContent('0.0.3-fixture');
  await gate(fx, p, 'yes');
  await answer(fx, p, 'Q-PP-13', { status: 'not_yet' });
  await publishFixtureContent('0.0.8-fixture');
  await answer(fx, p, 'Q-PP-13', { status: 'not_yet', waived: true }, { extra: { exception: BOXES } as never });
  const { id: reviewId } = await addStageReview(fx, p, { stage: 'pre-processing' });
  const b = { requestId: randomUUID(), reviewId };
  const { value } = await sealStageReview(...as('owner'), { ...b, projectId: p }, requestDigest(b));
  const snap = await withOrg(ctxFor(fx, 'owner'), (tx) => readDocumentSnapshot(tx, { projectId: p, reviewId, sealId: value.id, documentType: 'mitigation_plan' }), { isolationLevel: 'RepeatableRead' });
  const lines = snap.stages['pre-processing']!.lines.filter((l) => l.questionId === 'Q-PP-13');
  expect(lines.map((l) => l.answer)).toEqual([runningContent().questions.get('Q-PP-13')!.waived!.label]);
});
