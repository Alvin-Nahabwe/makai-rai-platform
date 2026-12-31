import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { OrgRole } from '@prisma/client';
import { requestDigest } from '@/lib/data/idempotency';
import {
  acceptRisk, acceptedRisksToLookAgain, addMitigation, closeByDecision, findingDetail, findingLineStates, listFindings, questionFindingLink, reopenFinding, updateMitigation,
} from '@/lib/data/findings';
import { lockArea } from '@/lib/data/areaFindings';
import { withdrawDecision } from '@/lib/data/decisions';
import { assertProjectWritable } from '@/lib/data/projectGuard';
import { runningContent } from '@/lib/content/loader';
import { openMitigationsByStage } from '@/lib/data/followup';
import { raiseTeamFinding } from '@/lib/data/teamFindings';
import { ForbiddenError, NotFoundError, systemContext, withOrg } from '@/lib/data/tenant';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import { DECISION_FIELDS_COPY as M } from '@/lib/findings/decisionCopy';
import { myMitigations, stageFollowUpCounts } from '@/lib/data/followup';
import { findingStates } from '@/lib/followup/rules';
import { loadFindingPage } from '@/lib/findings/pageData';
import { loadQuestionOpenWork } from '@/lib/question/openWork';
import { loadStagePage } from '@/lib/question/stagePage';
import type { ItemDecisionRequest } from '@/types/api';
import type { Identity } from '@/lib/auth/identity';
import { resetDb, testDb } from '../helpers/db';
import { withTriggersDisabled } from '../helpers/triggers';
import { useFixtureContent as publishFixtureContent } from '../helpers/content';
import { captureLogs } from '../helpers/logCapture';
import { callRoute, sessionAs } from '../helpers/routeDriver';
import { answer, BOXES, decide, decideOnFinding, end, gate, itemsOf, onList, stageIs, type Answer } from '../helpers/itemSave';
import { addProject, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

/**
 * Findings from before findings had types, and those raised by hand, once the running content raises open items (FR-FND-01, 05, 06, 07).
 * What a team already has was answered under content without kinds, parts or results, so every case starts under 0.0.3-fixture (or
 * 0.0.2-fixture, which has no areas) and goes on under 0.0.8-fixture.
 */
let fx: OrgFixture;
beforeEach(async () => { await resetDb(); await publishFixtureContent('0.0.3-fixture'); fx = await buildOrg(); });

const EXAMINATION = 'Q-PP-04';   // PP-03
const EXAMINATION_2 = 'Q-PP-05'; // PP-03
const GENERAL = 'Q-PP-06';       // PP-03
const SAFEGUARD = 'Q-PO-03';     // PO-02
const RECORD = 'Q-PP-02';        // PP-01
const RULE = 'Q-PP-21';          // PP-06, where an exception is possible
const DUTY = 'Q-PP-13';          // PP-06, asked only where personal data is used

const actor = (role: OrgRole) => ({ userId: fx.members[role].userId, role });
const release = () => publishFixtureContent('0.0.8-fixture');
const before = async (projectId: string, answers: Record<string, Answer['status']>) => { for (const [q, status] of Object.entries(answers)) await answer(fx, projectId, q, { status }); };
/** The project's findings from before: an area's or a question's own. */
const old = (projectId: string) => testDb.finding.findFirstOrThrow({ where: { projectId, source: { in: ['area', 'shortfall'] } }, orderBy: [{ raisedAt: 'desc' }, { id: 'desc' }] });
const stateOf = async (projectId: string, findingId: string) => (await listFindings(ctxFor(fx, 'viewer'), projectId)).find((f) => f.id === findingId)!.state;
const linesOf = async (projectId: string, findingId: string) => {
  const f = (await listFindings(ctxFor(fx, 'viewer'), projectId)).filter((x) => x.id === findingId);
  return Object.fromEntries((await findingLineStates(ctxFor(fx, 'viewer'), projectId, f)).get(findingId)!.map((l) => [l.questionId, l.status]));
};
const types = async (projectId: string) => Object.fromEntries((await itemsOf(fx, projectId)).map((i) => [i.questionId, i.type]));
const digested = <T extends object>(b: T) => requestDigest(b);

const work = (status: 'planned' | 'done', more: object = {}) => ({
  requestId: randomUUID(), what: 'Fix it.', ownerUserId: fx.members.owner.userId, dueDate: '2099-01-31', status, followsControl: null,
  closureNote: status === 'done' ? 'It was done.' : null, cancelReason: null, evidenceIds: [], ...more,
});
const act = (projectId: string, findingId: string, status: 'planned' | 'done', by: OrgRole = 'owner') => {
  const b = work(status);
  return addMitigation(ctxFor(fx, by), actor(by), { ...b, projectId, findingId }, digested(b));
};
const finish = (projectId: string, findingId: string, mitigationId: string, more: object = {}) => {
  const b = { ...work('done', more), baseVersionNumber: 1, changeNote: null };
  return updateMitigation(ctxFor(fx, 'owner'), actor('owner'), { ...b, projectId, findingId, mitigationId }, digested(b));
};
/** An acceptance as the version before recorded it: no bearer, and a review date or none. */
const acceptAsBefore = (projectId: string, findingId: string, more: object = {}) => {
  const b = { requestId: randomUUID(), mode: 'accept' as const, acceptedBy: { kind: 'member' as const, userId: fx.members.owner.userId }, reason: 'Small.', lookAgainOn: null, lookAgainNote: null, ...more };
  return acceptRisk(ctxFor(fx, 'owner'), actor('owner'), { ...b, projectId, findingId }, digested(b));
};
const reopen = (projectId: string, findingId: string, by: OrgRole = 'owner') => {
  const b = { requestId: randomUUID(), reason: 'It is back.', eventCode: null };
  return reopenFinding(ctxFor(fx, by), actor(by), { ...b, projectId, findingId }, digested(b));
};
const raiseByHand = async (projectId: string, by: OrgRole = 'owner') => {
  const b = { requestId: randomUUID(), stage: 'pre-processing' as const, title: 'A complaint', description: 'A clinic called.', riskArea: null, questionId: null, decisionVersionId: null };
  return (await raiseTeamFinding(ctxFor(fx, by), actor(by), { ...b, projectId }, digested(b))).value;
};

describe('the personal data answer switches a question on again', () => {
  const closeByLines = async (projectId: string, findingId: string) => {
    const f = (await listFindings(ctxFor(fx, 'viewer'), projectId)).filter((x) => x.id === findingId);
    const states = (await findingLineStates(ctxFor(fx, 'viewer'), projectId, f)).get(findingId)!;
    const b = { requestId: randomUUID(), lines: states.map((l) => ({ questionId: l.questionId, decisionVersionId: l.currentVersionId })) };
    return closeByDecision(ctxFor(fx, 'owner'), actor('owner'), { ...b, projectId, findingId }, digested(b));
  };
  /** What became of the finding while the question was switched off, and whether the question then needs an item of its own. */
  it.each<[string, (projectId: string, findingId: string) => Promise<unknown>, boolean, 'before the release'?]>([
    ['is still open', async () => {}, false],
    ['was accepted until a day: a rule stands behind the question', async (p, f) => decideOnFinding(fx, p, f), true],
    ['was accepted as a risk before findings had types', async (p, f) => acceptAsBefore(p, f), false, 'before the release'],
    ['was closed by a done action before findings had types', async (p, f) => act(p, f, 'done'), true, 'before the release'],
    ['was closed by a done action', async (p, f) => act(p, f, 'done'), true],
    ['was closed because its questions were in place', closeByLines, true],
  ])('and its older finding %s', async (_, meanwhile, needed, early) => {
    const p = await addProject(fx);
    await before(p.id, { [DUTY]: 'partly' });
    const f = await old(p.id);
    if (early) await meanwhile(p.id, f.id);
    await release();
    await gate(fx, p.id, 'no');
    if (!early) await meanwhile(p.id, f.id);
    expect(await itemsOf(fx, p.id)).toEqual([]);
    const { lines } = await captureLogs(() => gate(fx, p.id, 'yes'));
    expect(JSON.stringify(lines).split('FINDING_LINE_ADDED').length - 1).toBe(needed ? 1 : 0);
    expect((await itemsOf(fx, p.id)).map((i) => [i.questionId, i.type, i.kind, i.ruleBehind, i.number, i.state.state])).toEqual(needed ? [[DUTY, 'required', 'rule', 'exception', 1, 'open']] : []);
    if (!needed) return;
    // From then on the item follows the answer by itself.
    await gate(fx, p.id, 'no');
    expect(await onList(fx, p.id)).toEqual({});
    await gate(fx, p.id, 'yes');
    await answer(fx, p.id, DUTY, { status: 'not_yet' });
    expect((await itemsOf(fx, p.id)).map((i) => [i.number, i.state.state])).toEqual([[1, 'open']]);
  });

  it('and so does the project\'s form, when it says that personal data is used', async () => {
    const p = await addProject(fx);
    const says = async (processesPersonalData: boolean) => {
      sessionAs(fx.members.owner.userId);
      const res = await callRoute('app/api/v1/orgs/[slug]/projects/[id]/route.ts', 'PATCH', { slug: fx.org.slug, params: { id: p.id }, body: { requestId: randomUUID(), processesPersonalData } });
      expect(res.status).toBe(200);
    };
    await before(p.id, { [DUTY]: 'partly' });
    const f = await old(p.id);
    await release();
    await gate(fx, p.id, 'no');
    await act(p.id, f.id, 'done');
    await says(false);
    expect([await itemsOf(fx, p.id), await linesOf(p.id, f.id)]).toEqual([[], { [DUTY]: 'in_place' }]);
    const { lines } = await captureLogs(() => says(true));
    expect(JSON.stringify(lines).split('FINDING_LINE_ADDED').length - 1).toBe(1);
    expect([await onList(fx, p.id), await linesOf(p.id, f.id)]).toEqual([{ required: 'open' }, { [DUTY]: 'moved' }]);
    await says(true);
    await gate(fx, p.id, 'yes');
    expect(await itemsOf(fx, p.id)).toHaveLength(1);
  });

  it('a "No" that the form contradicts switches nothing off: no acceptance over a rule, and no closing', async () => {
    const p = await addProject(fx);
    await before(p.id, { [DUTY]: 'partly' });
    const f = await old(p.id);
    await release();
    await testDb.projectMetadata.create({ data: { orgId: fx.org.id, projectId: p.id, processesPersonalData: true } });
    await gate(fx, p.id, 'no');
    expect(await linesOf(p.id, f.id)).toEqual({ [DUTY]: 'short' });
    await expect(decideOnFinding(fx, p.id, f.id)).rejects.toMatchObject({ extra: { fields: [{ field: 'findingId', message: M.ruleBehind }] } });
    await expect(closeByLines(p.id, f.id)).rejects.toMatchObject({ status: 422 });
    await act(p.id, f.id, 'done');
    expect(await onList(fx, p.id)).toEqual({ required: 'open' });
  });

  it('before findings had types the answer alone counted, whatever the form says', async () => {
    const p = await addProject(fx);
    await before(p.id, { [DUTY]: 'partly' });
    const f = await old(p.id);
    await testDb.projectMetadata.create({ data: { orgId: fx.org.id, projectId: p.id, processesPersonalData: true } });
    await gate(fx, p.id, 'no');
    expect(await linesOf(p.id, f.id)).toEqual({ [DUTY]: 'in_place' });
  });

  it('leaves an item alone that somebody ended as no longer applying', async () => {
    const p = await addProject(fx);
    await release();
    await answer(fx, p.id, DUTY, { status: 'not_yet' });
    await decide(fx, p.id, DUTY, 'no_longer_applies');
    await gate(fx, p.id, 'no');
    await gate(fx, p.id, 'yes');
    expect((await itemsOf(fx, p.id)).map((i) => [i.number, i.state.state])).toEqual([[1, 'ended']]);
  });

  it('and waits for a save of another question that is still running', async () => {
    const p = await addProject(fx);
    await release();
    const order: string[] = [];
    let saved: Promise<unknown> = Promise.resolve();
    await withOrg(ctxFor(fx, 'owner'), async (tx) => {
      await assertProjectWritable(tx, p.id);
      saved = gate(fx, p.id, 'no').then(() => order.push('saved'));
      await new Promise((r) => { setTimeout(r, 400); });
      order.push('released');
    });
    await saved;
    expect(order).toEqual(['released', 'saved']);
  });

  it('does the same when the "No" is taken back', async () => {
    const p = await addProject(fx);
    await before(p.id, { [DUTY]: 'not_yet' });
    const f = await old(p.id);
    await release();
    await gate(fx, p.id, 'no');
    await act(p.id, f.id, 'done');
    const b = { requestId: randomUUID(), stage: 'pre-processing' as const, baseVersionNumber: 1, reason: 'By mistake.', withdrawalCode: 'entered_in_error' as const };
    await withdrawDecision(ctxFor(fx, 'owner'), actor('owner'), { ...b, projectId: p.id, questionId: 'Q-PP-GATE-SENSITIVE' }, digested(b));
    expect(await onList(fx, p.id)).toEqual({ required: 'open' });
  });

  it('raises nothing for an answer that is in place or taken back, and nothing where the questions were never switched off', async () => {
    const p = await addProject(fx);
    await before(p.id, { [DUTY]: 'partly', 'Q-PP-14': 'partly' });
    const f = await old(p.id);
    await answer(fx, p.id, DUTY, { status: 'done' });
    await answer(fx, p.id, 'Q-PP-14', { status: 'withdrawn' });
    await closeByLines(p.id, f.id);
    const q = await addProject(fx);
    await before(q.id, { [DUTY]: 'partly' });
    await act(q.id, (await old(q.id)).id, 'done');
    await release();
    await gate(fx, p.id, 'no');
    await gate(fx, p.id, 'yes');
    expect(await itemsOf(fx, p.id)).toEqual([]);
    await gate(fx, q.id, 'yes');
    expect(await itemsOf(fx, q.id)).toEqual([]);
  });
});

describe('an answer to a question that an older finding is about', () => {
  it('raises an item on a finding of its own, and the old finding closes when each of its questions has moved or is in place', async () => {
    const p = await addProject(fx);
    await before(p.id, { [EXAMINATION]: 'not_yet', [EXAMINATION_2]: 'partly', [GENERAL]: 'not_yet' });
    const f = await old(p.id);
    await release();
    expect([await stateOf(p.id, f.id), await onList(fx, p.id)]).toEqual(['open', {}]);

    await answer(fx, p.id, EXAMINATION, { status: 'not_yet' });
    expect(await types(p.id)).toEqual({ [EXAMINATION]: 'unknown' });
    expect(await stateOf(p.id, f.id)).toBe('open');
    expect(await linesOf(p.id, f.id)).toEqual({ [EXAMINATION]: 'moved', [EXAMINATION_2]: 'short', [GENERAL]: 'short' });

    await answer(fx, p.id, EXAMINATION_2, { status: 'done', result: 'none' });
    expect(await stateOf(p.id, f.id)).toBe('open');
    await answer(fx, p.id, GENERAL, { status: 'partly' });
    expect(await linesOf(p.id, f.id)).toEqual({ [EXAMINATION]: 'moved', [EXAMINATION_2]: 'in_place', [GENERAL]: 'moved' });
    expect(await stateOf(p.id, f.id)).toBe('moved');
  });

  it('names an answer that a body waived it in the question\'s own words', async () => {
    const p = await addProject(fx);
    await gate(fx, p.id, 'yes');
    await before(p.id, { [DUTY]: 'not_yet' });
    const f = await old(p.id);
    await release();
    await answer(fx, p.id, DUTY, { status: 'not_yet', waived: true });
    const { lines } = await loadFindingPage(ctxFor(fx, 'viewer'), { userId: fx.members.viewer.userId } as Identity, { projectId: p.id, findingId: f.id });
    expect(lines.map((l) => l.answerWord)).toEqual(['No, a body waived it']);
  });

  it('keeps the planned work of a finding whose questions have all moved in the lists, with the newer finding where there is one', async () => {
    const p = await addProject(fx);
    const mine = () => myMitigations(ctxFor(fx, 'owner'), fx.members.owner.userId, '2026-12-30');
    await before(p.id, { [EXAMINATION]: 'not_yet', [GENERAL]: 'not_yet' });
    const f = await old(p.id);
    const w = work('planned');
    await addMitigation(ctxFor(fx, 'owner'), actor('owner'), { ...w, projectId: p.id, findingId: f.id } as never, digested(w));
    expect((await mine())[0].stands).toBeUndefined();
    await release();
    await answer(fx, p.id, EXAMINATION, { status: 'not_yet' });
    expect((await mine())[0].stands).toBeUndefined();
    await answer(fx, p.id, GENERAL, { status: 'not_yet' });
    // Its questions stand on two findings now, so its own page says where each went.
    expect((await mine())[0]).toMatchObject({ findingId: f.id, stands: 'moved' });
    expect((await mine())[0].movedTo).toBeUndefined();
    const { mitigationId } = (await mine())[0];
    const again = { ...work('planned'), baseVersionNumber: 1, changeNote: null, status: 'in_progress' as const };
    await expect(updateMitigation(ctxFor(fx, 'owner'), actor('owner'), { ...again, projectId: p.id, findingId: f.id, mitigationId } as never, digested(again)))
      .rejects.toMatchObject({ status: 422, extra: { fields: [{ field: 'status', message: FINDINGS_COPY.fields.allMoved }] } });
    const q = await addProject(fx);
    await publishFixtureContent('0.0.3-fixture');
    await before(q.id, { [EXAMINATION]: 'not_yet' });
    const g = await old(q.id);
    const x = work('planned');
    await addMitigation(ctxFor(fx, 'owner'), actor('owner'), { ...x, projectId: q.id, findingId: g.id } as never, digested(x));
    await release();
    await answer(fx, q.id, EXAMINATION, { status: 'not_yet' });
    const to = await testDb.finding.findFirstOrThrow({ where: { projectId: q.id, source: 'item' } });
    expect((await mine()).find((i) => i.projectId === q.id)).toMatchObject({ stands: 'moved', movedTo: to.id });
  });

  it('counts a question once, and not where it has moved to a newer finding and is settled there', async () => {
    const p = await addProject(fx);
    const counts = async () => (await stageFollowUpCounts(ctxFor(fx, 'viewer'), p.id, 'pre-processing', '2026-12-30'));
    await before(p.id, { [EXAMINATION]: 'not_yet', [GENERAL]: 'not_yet' });
    await old(p.id);
    await release();
    expect(await counts()).toMatchObject({ openFindings: 1, openQuestions: 2 });
    await answer(fx, p.id, EXAMINATION, { status: 'not_yet' });
    expect(await counts()).toMatchObject({ openFindings: 2, openQuestions: 2 });
    await answer(fx, p.id, EXAMINATION, { status: 'done', result: 'none' });
    expect(await counts()).toMatchObject({ openFindings: 1, openQuestions: 1 });
  });

  it('names the finding that the question moved to, the latest where it moved on', async () => {
    const p = await addProject(fx);
    await before(p.id, { [EXAMINATION]: 'not_yet' });
    const f = await old(p.id);
    await release();
    const to = async () => (await findingLineStates(ctxFor(fx, 'viewer'), p.id, [f as never])).get(f.id)![0].movedTo;
    expect(await to()).toBeUndefined();
    await answer(fx, p.id, EXAMINATION, { status: 'not_yet' });
    const unknown = await testDb.finding.findFirstOrThrow({ where: { projectId: p.id, type: 'unknown' } });
    expect(await to()).toBe(unknown.id);
    await answer(fx, p.id, EXAMINATION, { status: 'done', result: 'concern' });
    expect(await to()).toBe((await testDb.finding.findFirstOrThrow({ where: { projectId: p.id, type: 'concern' } })).id);
  });

  it('is counted, listed and linked on its new finding alone', async () => {
    const p = await addProject(fx);
    await before(p.id, { [EXAMINATION]: 'not_yet', [EXAMINATION_2]: 'not_yet' });
    const f = await old(p.id);
    await release();
    await answer(fx, p.id, EXAMINATION, { status: 'not_yet' });
    const item = await testDb.finding.findFirstOrThrow({ where: { projectId: p.id, source: 'item' } });
    const ctx = ctxFor(fx, 'viewer');
    const rows = (await loadStagePage(ctx, fx.members.viewer.userId, p.id, 'pre-processing'))!.rows;
    const seen = async (questionId: string) => [
      rows.find((r) => r.questionId === questionId)!.openFindings,
      (await loadQuestionOpenWork(ctx, { projectId: p.id, stage: 'pre-processing', questionId, today: '2026-12-30' })).findings.map((x) => x.findingId),
      (await withOrg(ctx, (tx) => questionFindingLink(tx, p.id, questionId)))?.findingId,
    ];
    expect(await seen(EXAMINATION)).toEqual([1, [item.id], item.id]);
    expect(await seen(EXAMINATION_2)).toEqual([1, [f.id], f.id]);
    // Nothing is linked once the item is over.
    await answer(fx, p.id, EXAMINATION, { status: 'done', result: 'none' });
    expect(await withOrg(ctx, (tx) => questionFindingLink(tx, p.id, EXAMINATION))).toBeNull();
  });

  it('does the same for a question that has a finding to itself', async () => {
    await publishFixtureContent('0.0.2-fixture');
    const p = await addProject(fx);
    await before(p.id, { [SAFEGUARD]: 'partly' });
    const f = await old(p.id);
    expect(f.source).toBe('shortfall');
    await release();
    await answer(fx, p.id, SAFEGUARD, { status: 'partly' });
    expect([await stateOf(p.id, f.id), await types(p.id), await linesOf(p.id, f.id)]).toEqual(['moved', { [SAFEGUARD]: 'not_in_place' }, { [SAFEGUARD]: 'moved' }]);
  });

  it('leaves the line where the answer raises nothing: a record, and an answer that puts it in place', async () => {
    const p = await addProject(fx);
    await before(p.id, { [RECORD]: 'not_yet' });
    const f = await old(p.id);
    await release();
    await answer(fx, p.id, RECORD, { status: 'partly' });
    expect([await stateOf(p.id, f.id), await linesOf(p.id, f.id), await types(p.id)]).toEqual(['open', { [RECORD]: 'short' }, {}]);
    await answer(fx, p.id, RECORD, { status: 'done' });
    // Nothing moved: a person closes it, as before.
    expect([await stateOf(p.id, f.id), await linesOf(p.id, f.id)]).toEqual(['open', { [RECORD]: 'in_place' }]);
  });

  it.each(['open', 'accepted', 'closed'] as const)('records a problem that was found whatever the old finding is: %s', async (state) => {
    const p = await addProject(fx);
    await before(p.id, { [EXAMINATION]: 'not_yet' });
    const f = await old(p.id);
    if (state === 'accepted') await acceptAsBefore(p.id, f.id);
    if (state === 'closed') await act(p.id, f.id, 'done');
    await release();
    await answer(fx, p.id, EXAMINATION, { status: 'partly', result: 'concern' });
    expect(await onList(fx, p.id)).toEqual({ concern: 'open' });
    expect(await stateOf(p.id, f.id)).toBe({ open: 'moved', accepted: 'closed_accepted_risk', closed: 'closed_mitigation' }[state]);
  });

  /** After an acceptance under the old rule: the answers it follows, the ones after the release, and what is on the list then. */
  const AFTER: [string, Answer[], Answer[], Record<string, string>][] = [
    ['the same answer again', [{ status: 'not_yet' }], [{ status: 'not_yet' }], {}],
    ['a better one', [{ status: 'not_yet' }], [{ status: 'partly' }], {}],
    ['a worse one', [{ status: 'partly' }], [{ status: 'not_yet' }], { unknown: 'open' }],
    ['"Yes" and then not', [{ status: 'not_yet' }], [{ status: 'done', result: 'none' }, { status: 'not_yet' }], { unknown: 'open' }],
    ['"Yes" before the release, and then not', [{ status: 'not_yet' }, { status: 'done' }], [{ status: 'partly' }], { unknown: 'open' }],
    ['"Yes" with too little to say', [{ status: 'not_yet' }], [{ status: 'done', result: 'too_little' }], { unknown: 'open' }],
    ['a worse one, and the same again', [{ status: 'partly' }], [{ status: 'not_yet' }, { status: 'not_yet' }], { unknown: 'open' }],
  ];
  it.each(AFTER)('after an accepted risk: %s', async (_name, first, then, list) => {
    const p = await addProject(fx);
    await answer(fx, p.id, EXAMINATION, first[0]);
    const f = await old(p.id);
    await acceptAsBefore(p.id, f.id);
    for (const a of first.slice(1)) await answer(fx, p.id, EXAMINATION, a);
    await release();
    for (const a of then) await answer(fx, p.id, EXAMINATION, a);
    expect(await onList(fx, p.id)).toEqual(list);
    expect(await stateOf(p.id, f.id)).toBe('closed_accepted_risk');
  });

  it.each<[string, string, Answer]>([['a waiver', DUTY, { status: 'not_yet', waived: true }], ['an exception', RULE, { status: 'partly' }], ['an exception', RULE, { status: 'not_yet' }]])(
    '%s on %s is recorded on an item of its own, although the question was accepted as a risk before', async (_, question, a) => {
      const p = await addProject(fx);
      await before(p.id, { [question]: 'not_yet' });
      const f = await old(p.id);
      await acceptAsBefore(p.id, f.id);
      await release();
      await answer(fx, p.id, question, a, { extra: { exception: BOXES } });
      expect((await itemsOf(fx, p.id)).map((i) => [i.questionId, i.type, i.state.state])).toEqual([[question, 'required', 'exception']]);
    });

  it('raises an item after a finding that an action closed', async () => {
    const p = await addProject(fx);
    await before(p.id, { [SAFEGUARD]: 'not_yet' });
    const f = await old(p.id);
    await act(p.id, f.id, 'done');
    await release();
    await answer(fx, p.id, SAFEGUARD, { status: 'not_yet' });
    expect([await types(p.id), await stateOf(p.id, f.id)]).toEqual([{ [SAFEGUARD]: 'not_in_place' }, 'closed_mitigation']);
  });

  it('touches its own line alone in a project full of old findings, and is told once', async () => {
    const p = await addProject(fx);
    const all = [EXAMINATION, EXAMINATION_2, GENERAL, RECORD, 'Q-PP-15', 'Q-IP-14', 'Q-IP-02', SAFEGUARD, 'Q-PO-01', 'Q-PO-22'];
    await before(p.id, Object.fromEntries(all.map((q) => [q, 'not_yet'])));
    await release();
    const { lines } = await captureLogs(() => answer(fx, p.id, 'Q-IP-14', { status: 'not_yet' }));
    expect(await types(p.id)).toEqual({ 'Q-IP-14': 'unknown' });
    const states = (await listFindings(ctxFor(fx, 'viewer'), p.id)).filter((x) => x.source === 'area').map((x) => [x.riskArea, x.state]);
    expect(states.filter(([, s]) => s !== 'open')).toEqual([['IP-02', 'moved']]);
    expect(JSON.stringify(lines).split('FINDING_RAISED').length - 1).toBe(1);
  });
});

describe('an old finding that a done action closes', () => {
  it('puts on the list what its answers still say is short, typed as the questions are now, in the name of who closed it', async () => {
    const p = await addProject(fx);
    await before(p.id, { [EXAMINATION]: 'not_yet', [EXAMINATION_2]: 'not_yet', [GENERAL]: 'partly' });
    await answer(fx, p.id, EXAMINATION_2, { status: 'done' });
    const f = await old(p.id);
    await release();
    const { lines } = await captureLogs(() => act(p.id, f.id, 'done', 'assessor'));
    expect(await types(p.id)).toEqual({ [EXAMINATION]: 'unknown', [GENERAL]: 'general' });
    expect((await itemsOf(fx, p.id)).map((i) => [i.questionId, i.kind, i.due, i.raisedBy, i.state.state])).toEqual([[EXAMINATION, 'examination', 'before_data', 1, 'open'], [GENERAL, 'general', null, 1, 'open']]);
    const raised = await testDb.finding.findMany({ where: { projectId: p.id, source: 'item' } });
    expect(raised.map((x) => x.raisedById)).toEqual([fx.members.assessor.userId, fx.members.assessor.userId]);
    expect([await stateOf(p.id, f.id), await linesOf(p.id, f.id)]).toEqual(['closed_mitigation', { [EXAMINATION]: 'moved', [EXAMINATION_2]: 'in_place', [GENERAL]: 'moved' }]);
    expect(JSON.stringify(lines).split('FINDING_LINE_ADDED').length - 1).toBe(2);
  });

  it('takes the kind, the rule and the due point from the questions as they run', async () => {
    const p = await addProject(fx);
    await before(p.id, { [RULE]: 'not_yet', 'Q-PP-14': 'partly' });
    await gate(fx, p.id, 'yes');
    const f = await old(p.id);
    await release();
    await act(p.id, f.id, 'done');
    expect((await itemsOf(fx, p.id)).map((i) => [i.questionId, i.type, i.kind, i.ruleBehind, i.due])).toEqual([['Q-PP-14', 'required', 'rule', 'exception', 'before_data'], [RULE, 'required', 'rule', 'exception', 'before_data']]);
  });

  it('puts it in the area where the question stands now, and waits for a save there and for one where its item stood', async () => {
    const p = await addProject(fx);
    await before(p.id, { 'Q-PP-20': 'not_yet' });
    const f = await old(p.id);
    await publishFixtureContent('0.0.9-fixture');
    const now = runningContent().questions.get('Q-PP-20')!.primaryArea!;
    expect(f.riskArea).not.toBe(now);
    /** Whether `write` waits while somebody holds the key of `area`. */
    const waits = async (area: string, write: () => Promise<unknown>) => {
      const order: string[] = [];
      let written: Promise<unknown> = Promise.resolve();
      await withOrg(ctxFor(fx, 'owner'), async (tx) => {
        await lockArea(tx, p.id, 'pre-processing', area);
        written = write().then(() => order.push('written'));
        await new Promise((r) => { setTimeout(r, 400); });
        order.push('released');
      });
      await written;
      return order[0] === 'released';
    };
    expect(await waits(now, () => act(p.id, f.id, 'done'))).toBe(true);
    const item = await testDb.finding.findFirstOrThrow({ where: { projectId: p.id, source: 'item' } });
    expect(item.riskArea).toBe(now);
    // Under content that has the question in its first area again, its item still stands in the other one.
    await release();
    await reopen(p.id, f.id).catch(() => null);
    expect(await waits(now, () => act(p.id, f.id, 'planned').catch(() => null))).toBe(true);
  });

  it('does it for a finding of one question, and when the last planned action is cancelled after one was done', async () => {
    await publishFixtureContent('0.0.2-fixture');
    const p = await addProject(fx);
    await before(p.id, { [SAFEGUARD]: 'not_yet' });
    const f = await old(p.id);
    await release();
    const { value: planned } = await act(p.id, f.id, 'planned');
    await act(p.id, f.id, 'done');
    expect(await types(p.id)).toEqual({});
    await finish(p.id, f.id, planned.mitigationId, { status: 'cancelled', closureNote: null, cancelReason: 'Not needed.' });
    expect([await stateOf(p.id, f.id), await types(p.id)]).toEqual(['closed_mitigation', { [SAFEGUARD]: 'not_in_place' }]);
  });

  it('raises nothing for a record, a question switched off, one in place or withdrawn, or one that moved before', async () => {
    const p = await addProject(fx);
    await before(p.id, { [RECORD]: 'not_yet', 'Q-PP-01': 'not_yet', 'Q-PP-07': 'not_yet' });
    await answer(fx, p.id, 'Q-PP-07', { status: 'withdrawn' });
    const f = await old(p.id);
    await release();
    await answer(fx, p.id, 'Q-PP-01', { status: 'not_yet' });
    await act(p.id, f.id, 'done');
    expect((await itemsOf(fx, p.id)).map((i) => i.questionId)).toEqual(['Q-PP-01']);
    const g = await addProject(fx);
    await publishFixtureContent('0.0.3-fixture');
    await gate(fx, g.id, 'yes');
    await before(g.id, { [DUTY]: 'not_yet' });
    await gate(fx, g.id, 'no');
    const h = await old(g.id);
    await release();
    await act(g.id, h.id, 'done');
    expect([await stateOf(g.id, h.id), await types(g.id)]).toEqual(['closed_mitigation', {}]);
  });

  it('raises nothing while the running content has no types, and nothing for a finding raised by hand', async () => {
    const p = await addProject(fx);
    await before(p.id, { [SAFEGUARD]: 'not_yet' });
    await act(p.id, (await old(p.id)).id, 'done');
    await release();
    await act(p.id, (await raiseByHand(p.id)).id, 'done');
    expect(await types(p.id)).toEqual({});
  });

  it('raises one item, and never waits for ever, when somebody answers at the same moment', async () => {
    for (const semver of ['0.0.2-fixture', '0.0.3-fixture'] as const) {
      for (let run = 0; run < 5; run++) {
        await publishFixtureContent(semver);
        const p = await addProject(fx);
        await before(p.id, { [SAFEGUARD]: 'not_yet' });
        const f = await old(p.id);
        await release();
        await Promise.all([act(p.id, f.id, 'done').catch((e) => { if ((e as { code?: string }).code !== 'finding_not_open') throw e; }), answer(fx, p.id, SAFEGUARD, { status: 'not_yet' }, { base: 1, by: 'admin' })]);
        expect((await itemsOf(fx, p.id)).map((i) => i.state.state)).toEqual(['open']);
        expect(['moved', 'closed_mitigation']).toContain(await stateOf(p.id, f.id));
      }
    }
  });
});

describe('opening an old finding again', () => {
  it('is possible while one of its questions has not moved, also after the others have', async () => {
    const p = await addProject(fx);
    await before(p.id, { [EXAMINATION]: 'not_yet', [EXAMINATION_2]: 'not_yet' });
    const f = await old(p.id);
    await release();
    await answer(fx, p.id, EXAMINATION, { status: 'not_yet' });
    await answer(fx, p.id, EXAMINATION_2, { status: 'done', result: 'none' });
    expect(await stateOf(p.id, f.id)).toBe('moved');
    await reopen(p.id, f.id, 'assessor');
    expect(await stateOf(p.id, f.id)).toBe('open');
    // A person closes it by its answers, as before: the question that moved is no longer its business.
    const states = (await findingLineStates(ctxFor(fx, 'viewer'), p.id, [f as never])).get(f.id)!;
    const b = { requestId: randomUUID(), lines: states.map((l) => ({ questionId: l.questionId, decisionVersionId: l.currentVersionId })) };
    await closeByDecision(ctxFor(fx, 'owner'), actor('owner'), { ...b, projectId: p.id, findingId: f.id }, digested(b));
    expect(await stateOf(p.id, f.id)).toBe('closed_mitigation');
  });

  it('closes by itself again when the rest moves too', async () => {
    const p = await addProject(fx);
    await before(p.id, { [EXAMINATION]: 'not_yet', [EXAMINATION_2]: 'not_yet' });
    const f = await old(p.id);
    await release();
    await answer(fx, p.id, EXAMINATION, { status: 'not_yet' });
    await answer(fx, p.id, EXAMINATION_2, { status: 'done', result: 'none' });
    await reopen(p.id, f.id);
    await answer(fx, p.id, EXAMINATION_2, { status: 'not_yet' });
    expect(await stateOf(p.id, f.id)).toBe('moved');
  });

  it.each(['moved', 'closed by an action', 'accepted'] as const)('is refused when every question has moved, and names where they went: %s', async (how) => {
    const p = await addProject(fx);
    await before(p.id, { [SAFEGUARD]: 'partly' });
    const f = await old(p.id);
    if (how === 'accepted') await acceptAsBefore(p.id, f.id);
    await release();
    if (how === 'closed by an action') await act(p.id, f.id, 'done'); else await answer(fx, p.id, SAFEGUARD, { status: 'not_yet' });
    const to = await testDb.finding.findFirstOrThrow({ where: { projectId: p.id, source: 'item' } });
    await expect(reopen(p.id, f.id)).rejects.toMatchObject({ status: 409, code: 'finding_moved', extra: { current: { to: [{ questionId: SAFEGUARD, findingId: to.id }] } } });
    expect(await testDb.findingEvent.count({ where: { findingId: f.id } })).toBe(0);
  });

  it('works as before on one that was accepted and has not moved, and an item elsewhere in the area does not stand in the way', async () => {
    const p = await addProject(fx);
    await before(p.id, { [EXAMINATION]: 'not_yet' });
    const f = await old(p.id);
    await acceptAsBefore(p.id, f.id);
    await release();
    await answer(fx, p.id, EXAMINATION_2, { status: 'not_yet' });
    await reopen(p.id, f.id);
    expect(await stateOf(p.id, f.id)).toBe('open');
  });
});

describe('work on an old finding whose questions have moved', () => {
  it('names the person whose answer moved the last question', async () => {
    const p = await addProject(fx);
    await before(p.id, { [EXAMINATION]: 'not_yet', [EXAMINATION_2]: 'not_yet' });
    const f = await old(p.id);
    await release();
    await answer(fx, p.id, EXAMINATION, { status: 'not_yet' }, { by: 'admin' });
    await answer(fx, p.id, EXAMINATION_2, { status: 'not_yet' }, { by: 'assessor' });
    await expect(act(p.id, f.id, 'planned')).rejects.toMatchObject({ status: 409, code: 'finding_not_open', extra: { current: { state: 'moved', by: { userId: fx.members.assessor.userId } } } });
  });

  it('takes no new action, lets a planned one end, and stays in the follow-up lists until then', async () => {
    const p = await addProject(fx);
    await before(p.id, { [SAFEGUARD]: 'not_yet' });
    const f = await old(p.id);
    const { value: m } = await act(p.id, f.id, 'planned');
    await release();
    await answer(fx, p.id, SAFEGUARD, { status: 'not_yet' }, { by: 'admin' });
    expect(await stateOf(p.id, f.id)).toBe('moved');
    await expect(act(p.id, f.id, 'planned')).rejects.toMatchObject({ status: 409, code: 'finding_not_open', extra: { current: { state: 'moved', by: { userId: fx.members.admin.userId } } } });
    await expect(finish(p.id, f.id, m.mitigationId, { status: 'in_progress', closureNote: null })).rejects.toMatchObject({ status: 422 });
    const followed = async () => Object.values(await openMitigationsByStage(ctxFor(fx, 'owner'), p.id, '2026-12-30')).flat().map((x) => x.mitigationId);
    expect(await followed()).toEqual([m.mitigationId]);
    await finish(p.id, f.id, m.mitigationId);
    expect([await followed(), await types(p.id)]).toEqual([[], { [SAFEGUARD]: 'not_in_place' }]);
  });
});

describe('accepting an old finding or one raised by hand', () => {
  /** An old finding with one planned action, after the release. */
  async function opened(q = GENERAL) {
    const p = await addProject(fx);
    await before(p.id, { [q]: 'not_yet' });
    const f = await old(p.id);
    const { value: m } = await act(p.id, f.id, 'planned');
    await release();
    return { p, f, m };
  }

  it('records who bears the consequence and a last day among its events, leaves its actions, and writes no row of the old kind', async () => {
    const { p, f, m } = await opened();
    const { value: [d] } = await decideOnFinding(fx, p.id, f.id, { lastDay: '2099-06-30' });
    expect(d).toMatchObject({ kind: 'accepted', findingId: f.id, itemId: null, questionId: null, bearer: 'other_people', lastDay: '2099-06-30', number: 1 });
    const row = await testDb.itemDecision.findUniqueOrThrow({ where: { id: d.id } });
    expect([row.findingSeq, row.endsAt?.toISOString(), await testDb.acceptedRisk.count()]).toEqual([2, '2099-06-30T21:00:00.000Z', 0]);
    expect(await stateOf(p.id, f.id)).toBe('accepted');
    const detail = await findingDetail(ctxFor(fx, 'viewer'), p.id, f.id);
    expect(detail.mitigations.map((x) => [x.mitigationId, x.current.status])).toEqual([[m.mitigationId, 'planned']]);
    expect(detail.decisions?.map((x) => x.id)).toEqual([d.id]);
  });

  it('does it for a finding raised by hand, and only for an owner or admin', async () => {
    await release();
    const p = await addProject(fx);
    const f = await raiseByHand(p.id, 'reviewer');
    for (const by of ['assessor', 'reviewer', 'viewer'] as const) await expect(decideOnFinding(fx, p.id, f.id, { by })).rejects.toBeInstanceOf(ForbiddenError);
    await decideOnFinding(fx, p.id, f.id, { by: 'admin' });
    expect(await stateOf(p.id, f.id)).toBe('accepted');
  });

  it('goes on being worked on while accepted, and a done action does not close it', async () => {
    const { p, f, m } = await opened();
    const { value: [d] } = await decideOnFinding(fx, p.id, f.id);
    await act(p.id, f.id, 'planned');
    await finish(p.id, f.id, m.mitigationId);
    expect(await stateOf(p.id, f.id)).toBe('accepted');
    await end(fx, p.id, d.id);
    const [other] = Object.values(await openMitigationsByStage(ctxFor(fx, 'owner'), p.id, '2026-12-30')).flat();
    await finish(p.id, f.id, other.mitigationId);
    // The second action was done after the acceptance had ended.
    expect(await stateOf(p.id, f.id)).toBe('closed_mitigation');
    expect(await types(p.id)).toEqual({ [GENERAL]: 'general' });
  });

  it('does not count what was done before the acceptance ended', async () => {
    const { p, f, m } = await opened();
    const { value: [d] } = await decideOnFinding(fx, p.id, f.id);
    await finish(p.id, f.id, m.mitigationId);
    await end(fx, p.id, d.id);
    expect(await stateOf(p.id, f.id)).toBe('open');
    await expect(end(fx, p.id, d.id)).rejects.toMatchObject({ status: 409, code: 'decision_not_standing' });
  });

  it('ends after its last day', async () => {
    const { p, f, m } = await opened();
    const { value: [d] } = await decideOnFinding(fx, p.id, f.id);
    await finish(p.id, f.id, m.mitigationId);
    const endsAt = (at: number) => withTriggersDisabled('item_decisions', () => testDb.itemDecision.update({ where: { id: d.id }, data: { endsAt: new Date(at) } }));
    await endsAt(Date.now() + 3_600_000);
    expect(await stateOf(p.id, f.id)).toBe('accepted');
    await endsAt(Date.now() - 1);
    expect(await stateOf(p.id, f.id)).toBe('open');
    await act(p.id, f.id, 'done');
    expect(await stateOf(p.id, f.id)).toBe('closed_mitigation');
  });

  it('ends for good at first use where the project bears the consequence, and does not count while no stage is given', async () => {
    const { p, f } = await opened();
    await expect(decideOnFinding(fx, p.id, f.id, { bearer: 'project' })).rejects.toMatchObject({ extra: { fields: [{ field: 'bearer', message: M.bearerNoStage }] } });
    await stageIs(fx, p.id, 'testing');
    await decideOnFinding(fx, p.id, f.id, { bearer: 'project', inCharge: null, onBehalfOf: null, decidedOn: null });
    const now = () => stateOf(p.id, f.id);
    expect(await now()).toBe('accepted');
    await stageIs(fx, p.id, null);
    expect(await now()).toBe('open');
    await stageIs(fx, p.id, 'testing');
    expect(await now()).toBe('accepted');
    await stageIs(fx, p.id, 'deployed');
    await stageIs(fx, p.id, 'testing');
    expect(await now()).toBe('open');
  });

  it('can be ended by hand while no stage is given, and then does not come back with one', async () => {
    const { p, f } = await opened();
    await stageIs(fx, p.id, 'testing');
    const { value: [d] } = await decideOnFinding(fx, p.id, f.id, { bearer: 'project', inCharge: null, onBehalfOf: null, decidedOn: null });
    await stageIs(fx, p.id, null);
    await end(fx, p.id, d.id);
    await expect(end(fx, p.id, d.id)).rejects.toMatchObject({ status: 409, code: 'decision_not_standing' });
    await stageIs(fx, p.id, 'testing');
    expect(await stateOf(p.id, f.id)).toBe('open');
  });

  it('cannot be ended by hand while no stage is given once another one, a reopening or first use has taken its place', async () => {
    const { p, f } = await opened();
    const mine = { bearer: 'project', inCharge: null, onBehalfOf: null, decidedOn: null } as const;
    const refused = async (id: string) => expect(end(fx, p.id, id)).rejects.toMatchObject({ status: 409, code: 'decision_not_standing' });
    await stageIs(fx, p.id, 'testing');
    const { value: [a] } = await decideOnFinding(fx, p.id, f.id, mine);
    const { value: [b] } = await decideOnFinding(fx, p.id, f.id, mine);
    await stageIs(fx, p.id, null);
    await refused(a.id);
    await stageIs(fx, p.id, 'testing');
    await reopen(p.id, f.id);
    await stageIs(fx, p.id, null);
    await refused(b.id);
    await stageIs(fx, p.id, 'testing');
    const { value: [c] } = await decideOnFinding(fx, p.id, f.id, mine);
    await stageIs(fx, p.id, 'deployed');
    await stageIs(fx, p.id, null);
    await refused(c.id);
  });

  it('stands still in an archived project', async () => {
    const { p, f } = await opened();
    const { value: [d] } = await decideOnFinding(fx, p.id, f.id);
    await testDb.project.update({ where: { id: p.id }, data: { archivedAt: new Date(Date.now() - 60_000) } });
    await withTriggersDisabled('item_decisions', () => testDb.itemDecision.update({ where: { id: d.id }, data: { endsAt: new Date(Date.now() - 1000) } }));
    expect(await stateOf(p.id, f.id)).toBe('accepted');
  });

  it('is replaced by a new one, and a reopening ends it', async () => {
    const { p, f } = await opened();
    const { value: [a] } = await decideOnFinding(fx, p.id, f.id);
    const { value: [b] } = await decideOnFinding(fx, p.id, f.id, { lastDay: '2099-12-31' });
    expect(b.number).toBe(2);
    await expect(end(fx, p.id, a.id)).rejects.toMatchObject({ code: 'decision_not_standing' });
    await reopen(p.id, f.id, 'assessor');
    expect(await stateOf(p.id, f.id)).toBe('open');
    await expect(end(fx, p.id, b.id)).rejects.toMatchObject({ code: 'decision_not_standing' });
  });

  it('renews an acceptance of the old kind, whose end then opens the finding', async () => {
    const p = await addProject(fx);
    await before(p.id, { [GENERAL]: 'not_yet' });
    const f = await old(p.id);
    await acceptAsBefore(p.id, f.id);
    await release();
    const { value: [d] } = await decideOnFinding(fx, p.id, f.id);
    expect(await stateOf(p.id, f.id)).toBe('accepted');
    await end(fx, p.id, d.id);
    expect(await stateOf(p.id, f.id)).toBe('open');
  });

  it('stands against the same answer given again, as an old one does, and not against a worse one', async () => {
    for (const [first, then, list] of [['not_yet', 'partly', {}], ['partly', 'not_yet', { general: 'open' }]] as const) {
      await publishFixtureContent('0.0.3-fixture');
      const p = await addProject(fx);
      await before(p.id, { [GENERAL]: first });
      const f = await old(p.id);
      await release();
      await decideOnFinding(fx, p.id, f.id);
      await answer(fx, p.id, GENERAL, { status: then });
      expect([await onList(fx, p.id), await stateOf(p.id, f.id)]).toEqual([list, 'accepted']);
    }
  });

  it('is refused while a question with a rule behind it is not settled, whatever the age of the finding', async () => {
    const p = await addProject(fx);
    await before(p.id, { [RULE]: 'not_yet' });
    const [f, g] = [await old(p.id), await addProject(fx)];
    await before(g.id, { [RULE]: 'not_yet' });
    const accepted = await old(g.id);
    await acceptAsBefore(g.id, accepted.id);
    await release();
    const no = { status: 422, extra: { fields: [{ field: 'findingId', message: M.ruleBehind }] } };
    await expect(decideOnFinding(fx, p.id, f.id)).rejects.toMatchObject(no);
    await expect(decideOnFinding(fx, g.id, accepted.id)).rejects.toMatchObject(no);
    expect(await testDb.itemDecision.count()).toBe(0);
    await answer(fx, p.id, RULE, { status: 'done' });
    await decideOnFinding(fx, p.id, f.id);
    expect(await stateOf(p.id, f.id)).toBe('accepted');
  });

  it('is refused while an earlier finding of its area is open', async () => {
    const p = await addProject(fx);
    await publishFixtureContent('0.0.2-fixture');
    await before(p.id, { [EXAMINATION]: 'not_yet' });
    await publishFixtureContent('0.0.3-fixture');
    await before(p.id, { [EXAMINATION_2]: 'not_yet' });
    const area = await testDb.finding.findFirstOrThrow({ where: { projectId: p.id, source: 'area' } });
    await release();
    await expect(decideOnFinding(fx, p.id, area.id)).rejects.toMatchObject({ status: 409, code: 'earlier_finding_open' });
  });

  it('names the exception as a way out only where the rule has one', async () => {
    const p = await addProject(fx);
    await before(p.id, { 'Q-PO-22': 'not_yet' });
    const f = await old(p.id);
    await release();
    await expect(decideOnFinding(fx, p.id, f.id)).rejects.toMatchObject({ status: 422, extra: { fields: [{ field: 'findingId', message: M.ruleWithoutException }] } });
  });

  it('is refused on a finding that is closed, moved, or follows its items, and on another project’s', async () => {
    const { p, f } = await opened(SAFEGUARD);
    await answer(fx, p.id, SAFEGUARD, { status: 'not_yet' });
    await expect(decideOnFinding(fx, p.id, f.id)).rejects.toMatchObject({ status: 409, code: 'finding_moved' });
    const item = await testDb.finding.findFirstOrThrow({ where: { projectId: p.id, source: 'item' } });
    await expect(decideOnFinding(fx, p.id, item.id)).rejects.toMatchObject({ status: 409, code: 'finding_follows_items' });
    const closed = await raiseByHand(p.id);
    await act(p.id, closed.id, 'done');
    await expect(decideOnFinding(fx, p.id, closed.id)).rejects.toMatchObject({ status: 409, code: 'finding_not_open' });
    await expect(decideOnFinding(fx, (await addProject(fx)).id, closed.id)).rejects.toBeInstanceOf(NotFoundError);
    const elsewhere = await buildOrg();
    await expect(decideOnFinding(elsewhere, p.id, closed.id)).rejects.toBeInstanceOf(NotFoundError);
    expect(await testDb.itemDecision.count()).toBe(0);
  });

  it('names a finding or items, never both or neither', async () => {
    const { p, f } = await opened();
    for (const more of [{ items: [{ itemId: 'x', answerNumber: 1 }] }, { findingId: undefined }] as Partial<ItemDecisionRequest>[]) {
      await expect(decideOnFinding(fx, p.id, f.id, more)).rejects.toMatchObject({ status: 422, extra: { fields: [{ field: 'items', message: M.items }] } });
    }
  });

  it('answers a repeat with the same decision', async () => {
    const { p, f } = await opened();
    const requestId = randomUUID();
    const [a, b] = [await decideOnFinding(fx, p.id, f.id, { requestId }), await decideOnFinding(fx, p.id, f.id, { requestId })];
    expect([b.replayed, b.value.map((d) => d.id)]).toEqual([true, a.value.map((d) => d.id)]);
    expect(await testDb.itemDecision.count()).toBe(1);
  });

  it('takes no acceptance of the old kind any more, and says what to do', async () => {
    const { p, f } = await opened();
    await expect(acceptAsBefore(p.id, f.id)).rejects.toMatchObject({ status: 409, code: 'accept_form_changed' });
    expect(await testDb.acceptedRisk.count()).toBe(0);
  });
});

describe('the readers of an old finding’s state', () => {
  it('agree: the lists, the page, the follow-up lists and the reminder job', async () => {
    const p = await addProject(fx);
    await before(p.id, { [EXAMINATION]: 'not_yet', [SAFEGUARD]: 'not_yet', 'Q-IP-14': 'not_yet', 'Q-PP-15': 'not_yet' });
    const made = new Map((await testDb.finding.findMany({ where: { projectId: p.id } })).map((f) => [f.riskArea!, f.id]));
    await release();
    await answer(fx, p.id, EXAMINATION, { status: 'not_yet' });
    await decideOnFinding(fx, p.id, made.get('PO-02')!);
    const { value: [d] } = await decideOnFinding(fx, p.id, made.get('IP-02')!);
    await end(fx, p.id, d.id);
    const hand = await raiseByHand(p.id);
    await decideOnFinding(fx, p.id, hand.id);
    const want = new Map([[made.get('PP-03')!, 'moved'], [made.get('PO-02')!, 'accepted'], [made.get('IP-02')!, 'open'], [made.get('PP-02')!, 'open'], [hand.id, 'accepted']]);
    const job = findingStates(await systemContext(fx.org.id, 'reminders', (lane) => lane.followUpRows()));
    for (const [id, state] of want) {
      expect([await stateOf(p.id, id), (await findingDetail(ctxFor(fx, 'viewer'), p.id, id)).state, job.get(id)]).toEqual([state, state, state]);
    }
  });

  it('need no more statements for many projects with a partly moved finding than for one', async () => {
    const partlyMoved = async () => { const p = await addProject(fx); await publishFixtureContent('0.0.3-fixture'); await before(p.id, { [EXAMINATION]: 'not_yet', [EXAMINATION_2]: 'not_yet' }); await release(); await answer(fx, p.id, EXAMINATION, { status: 'not_yet' }); return old(p.id); };
    const statements = async () => {
      const spy = vi.spyOn(Client.prototype, 'query');
      try { return [findingStates(await systemContext(fx.org.id, 'reminders', (lane) => lane.followUpRows())), spy.mock.calls.length] as const; } finally { spy.mockRestore(); }
    };
    const one = await partlyMoved();
    const [, first] = await statements();
    const [two, three] = [await partlyMoved(), await partlyMoved()];
    const [states, now] = await statements();
    expect(first).toBeGreaterThan(5);
    expect(now).toBe(first);
    expect([one, two, three].map((f) => states.get(f.id))).toEqual(['open', 'open', 'open']);
  });

  it('answers a repeated raise by hand with the finding as it stands', async () => {
    await release();
    const p = await addProject(fx);
    const b = { requestId: randomUUID(), stage: 'pre-processing' as const, title: 'A complaint', description: 'A clinic called.', riskArea: null, questionId: null, decisionVersionId: null };
    const raise = () => raiseTeamFinding(ctxFor(fx, 'owner'), actor('owner'), { ...b, projectId: p.id }, digested(b));
    const { value } = await raise();
    await decideOnFinding(fx, p.id, value.id);
    expect((await raise()).value.state).toBe('accepted');
  });
});

describe('old acceptances to look at again', () => {
  it('are those whose review date has passed or that have none, until renewed, opened again or moved; an archived project has none', async () => {
    const p = await addProject(fx);
    await before(p.id, { [GENERAL]: 'not_yet', [SAFEGUARD]: 'not_yet', 'Q-IP-14': 'not_yet', 'Q-PP-15': 'not_yet', 'Q-PP-12': 'not_yet' });
    const made = new Map((await testDb.finding.findMany({ where: { projectId: p.id } })).map((f) => [f.riskArea!, f.id]));
    const DATES: Record<string, string | null> = { 'PP-03': null, 'PO-02': '2026-01-01', 'IP-02': null, 'PP-02': null, 'PP-07': '2099-01-01' };
    for (const [area, lookAgainOn] of Object.entries(DATES)) await acceptAsBefore(p.id, made.get(area)!, { lookAgainOn });
    const due = async () => (await acceptedRisksToLookAgain(ctxFor(fx, 'viewer'), p.id, '2026-12-30')).map((f) => f.riskArea).sort();
    // The rule before: a passed date only.
    expect(await due()).toEqual(['PO-02']);
    await release();
    expect(await due()).toEqual(['IP-02', 'PO-02', 'PP-02', 'PP-03']);
    await decideOnFinding(fx, p.id, made.get('PP-03')!);
    await reopen(p.id, made.get('PP-02')!);
    await answer(fx, p.id, 'Q-IP-14', { status: 'done', result: 'concern' });
    expect(await due()).toEqual(['PO-02']);
    await testDb.project.update({ where: { id: p.id }, data: { archivedAt: new Date() } });
    expect(await due()).toEqual([]);
  });
});
