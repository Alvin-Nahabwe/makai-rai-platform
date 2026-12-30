import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { OrgRole } from '@prisma/client';
import { EndedSentence } from '@/components/findings/DecisionPanel';
import { decode } from '../helpers/markup';
import type { Identity } from '@/lib/auth/identity';
import { runningContent } from '@/lib/content/loader';
import { MOMENT } from '@/lib/findings/items/copy';
import { EFFECTS_COPY as E } from '@/lib/question/effects/copy';
import { standsUnder } from '@/lib/data/answerEffects';
import { exceptionsOfVersions } from '@/lib/data/itemDecisions';
import { withOrg } from '@/lib/data/tenant';
import { loadQuestionPanel } from '@/lib/question/panel';
import { EFFECTS_COPY } from '@/lib/question/effects/copy';
import { resetDb, testDb } from '../helpers/db';
import { useFixtureContent as publishFixtureContent } from '../helpers/content';
import { answer, BOXES, decide, end, gate, stageIs } from '../helpers/itemSave';
import { addAcceptedRisk, addProject, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh() {} }), usePathname: () => '/x', useParams: () => ({ slug: 'acme' }), notFound: () => { throw new Error('not found'); } }));
const { loadHistoryPage } = await import('@/app/(authenticated)/orgs/[slug]/projects/[id]/stages/[stage]/questions/[questionId]/history/page');

/**
 * What the question page gets about its question's findings (FR-DEC-01, FR-FND-05): what each answer would do, the decision that the form has to
 * ask about, who may say that the question does not apply, and what stands beside the answer.
 */
let fx: OrgFixture;
let p: string;
const [CONCERN, DUTY, RULE, SAFEGUARD, IN_USE, RECORD, GATE] = ['Q-PP-04', 'Q-PP-13', 'Q-PP-21', 'Q-IP-21', 'Q-PO-03', 'Q-PP-02', 'Q-PP-GATE-SENSITIVE'];
beforeEach(async () => { await resetDb(); await publishFixtureContent('0.0.8-fixture'); fx = await buildOrg(); p = (await addProject(fx)).id; });

const identity = (role: OrgRole): Identity => ({ userId: fx.members[role].userId, email: fx.members[role].email, name: fx.members[role].name, platformRole: 'assessor', mustChangePassword: false });
const panel = (questionId: string, role: OrgRole = 'owner') =>
  loadQuestionPanel(ctxFor(fx, role), identity(role), { projectId: p, stage: runningContent().questions.get(questionId)!.stage, questionId });

describe('what each answer would do', () => {
  it('in the words of the list the question goes on, stays on or leaves', async () => {
    expect((await panel(CONCERN)).items!.says).toMatchObject({
      '': E.notChosen, not_yet: E.raised('Not examined, or no clear result'), 'done:concern': E.raisedConcern, 'done:none': E.none, done: E.chooseResult, not_applicable: E.none,
    });
    await answer(fx, p, CONCERN, { status: 'done', result: 'concern' });
    expect((await panel(CONCERN)).items!.says).toMatchObject({ not_yet: E.staysConcern, 'done:concern': E.staysConcern, 'done:none': E.settled, not_applicable: E.settled, done: E.staysConcern });
  });

  it('names the moment of a question that is not due yet', async () => {
    await stageIs(fx, p, 'concept');
    expect((await panel(IN_USE)).items!.says.not_yet).toBe(E.raisedLater('the system is in use'));
    await answer(fx, p, IN_USE, { status: 'not_yet' });
    expect((await panel(IN_USE)).items!.says.partly).toBe(E.staysLater('the system is in use'));
  });

  it('says which decision it ends, and which it leaves', async () => {
    await answer(fx, p, SAFEGUARD, { status: 'partly' });
    await decide(fx, p, SAFEGUARD, 'accepted');
    expect((await panel(SAFEGUARD)).items!.says).toMatchObject({ partly: E.keeps.accepted('30 Jun 2099'), not_yet: `${E.ends.accepted} ${E.openAgain}`, done: E.settled });
  });

  it('an older acceptance that still counts, and an older finding that an answer does not close', async () => {
    await publishFixtureContent('0.0.3-fixture');
    await answer(fx, p, SAFEGUARD, { status: 'partly' });
    await publishFixtureContent('0.0.8-fixture');
    expect((await panel(SAFEGUARD)).items!.says.done).toBe(`${E.none} ${E.olderStays}`);
    await addAcceptedRisk(fx, (await testDb.finding.findFirstOrThrow({ where: { projectId: p } })).id, {});
    expect((await panel(SAFEGUARD)).items!.says).toMatchObject({ partly: E.stands(null), done: E.none });
  });

  it('says the same under "Not yet" and "Does not apply" with the result of a check still chosen, which goes with them', async () => {
    await answer(fx, p, CONCERN, { status: 'done', result: 'concern' });
    const { says } = (await panel(CONCERN)).items!;
    for (const status of ['not_yet', 'not_applicable']) for (const r of ['none', 'concern', 'too_little']) expect(says[`${status}:${r}`], `${status}:${r}`).toBe(says[status]);
  });

  it('a question that raises nothing says so before an answer is chosen too', async () => {
    expect((await panel(RECORD)).items!.says['']).toBe(E.neverListed);
    expect((await panel(SAFEGUARD)).items!.says['']).toBe(E.notChosen);
  });

  it('tells the boxes of an exception that the moment of the question has not come', async () => {
    expect((await panel(RULE)).items!.notDue).toBeUndefined();
    await stageIs(fx, p, 'concept');
    expect((await panel(RULE)).items!.notDue).toBe(true);
    expect((await panel(SAFEGUARD)).items!.notDue).toBeUndefined();
  });

  it('a question that raises nothing says so, and the personal data question has no such line', async () => {
    expect((await panel(RECORD)).items!.says).toMatchObject({ not_yet: E.none, partly: E.none });
    expect((await panel(GATE)).items).toBeUndefined();
  });

  it('content whose findings have no types keeps the page as it was', async () => {
    await publishFixtureContent('0.0.3-fixture');
    const d = await panel(CONCERN);
    expect('items' in d).toBe(false);
    expect({ standing: d.standing, limit: d.limit }).toEqual({ standing: null, limit: null });
  });

  it('a person who may not answer gets none of it', async () => { expect((await panel(CONCERN, 'viewer')).items).toBeUndefined(); });
});

describe('the decision that the form asks about', () => {
  it('an accepted problem: under every answer that records a problem again', async () => {
    await answer(fx, p, CONCERN, { status: 'done', result: 'concern' });
    const { value: [d] } = await decide(fx, p, CONCERN, 'accepted', { reason: 'Few people are affected.' });
    const { items } = await panel(CONCERN, 'assessor');
    expect(items!.asks).toEqual({ 'done:concern': 'worse', 'partly:concern': 'worse' });
    expect(items!.says).not.toHaveProperty('done:concern');
    expect(items!.standing).toEqual({ id: d.id, kind: 'accepted', lastDay: '2099-06-30', by: fx.members.owner.name, at: d.receivedAt, text: 'Few people are affected.', stays: E.keeps.accepted('30 Jun 2099'), ends: `${E.ends.accepted} ${E.openAgain}` });
  });

  it('an exception: under "Partly" and "Not yet"', async () => {
    await answer(fx, p, RULE, { status: 'not_yet' });
    await decide(fx, p, RULE, 'exception', { coverage: 'The records of 2024' });
    const { items } = await panel(RULE);
    expect(items!.asks).toEqual({ partly: 'covers', not_yet: 'covers' });
    expect(items!.standing).toMatchObject({ kind: 'exception', lastDay: null, text: 'The records of 2024', stays: E.keeps.exception(null), ends: `${E.ends.exception} ${E.openAgain}` });
    // The moment that the rule waits for has not come: without the exception it would wait again.
    await stageIs(fx, p, 'concept');
    expect((await panel(RULE)).items!.standing).toMatchObject({ ends: `${E.ends.exception} ${E.laterAgain(MOMENT.before_data)}` });
  });

  it('none where nothing is asked', async () => {
    await answer(fx, p, SAFEGUARD, { status: 'partly' });
    await decide(fx, p, SAFEGUARD, 'accepted');
    const { items } = await panel(SAFEGUARD);
    expect({ asks: items!.asks, standing: items!.standing }).toEqual({ asks: {}, standing: undefined });
  });
});

describe('who may say what', () => {
  it('"does not apply" to a question with a rule behind it, or to a problem, is for an owner or admin', async () => {
    expect((await panel(RULE, 'assessor')).items!.notForYou).toBe(true);
    expect((await panel(RULE, 'admin')).items!.notForYou).toBeUndefined();
    expect((await panel(CONCERN, 'assessor')).items!.notForYou).toBeUndefined();
    await answer(fx, p, CONCERN, { status: 'done', result: 'concern' });
    expect((await panel(CONCERN, 'assessor')).items!.notForYou).toBe(true);
  });

  it('that a question cannot be found out: for an owner or admin, with whether people rely on the system', async () => {
    expect((await panel(RECORD, 'assessor')).items!.limit).toBeUndefined();
    expect((await panel(RECORD)).items!.limit).toEqual({ inUse: false });
    await stageIs(fx, p, 'testing');
    expect((await panel(RECORD)).items!.limit).toEqual({ inUse: false });
    await stageIs(fx, p, 'deployed');
    expect((await panel(RECORD)).items!.limit).toEqual({ inUse: true });
  });
});

describe('a waiver', () => {
  beforeEach(() => gate(fx, p, 'yes'));

  it('opens with the boxes that were filled in', async () => {
    await answer(fx, p, DUTY, { status: 'not_yet', waived: true }, { extra: { exception: { ...BOXES, lastDay: '2099-03-02', noLastDay: false } } });
    expect((await panel(DUTY)).items!.exception).toEqual({
      body: 'Research ethics committee', coverage: 'The clinic records of 2024', covers: 'all', reference: 'REC-114', decidedOn: { day: '1', month: '12', year: '2026' },
      lastDay: { day: '2', month: '3', year: '2099' }, noLastDay: false, evidenceId: null,
    });
    // Another answer stands now: its boxes open empty.
    await answer(fx, p, DUTY, { status: 'partly' });
    expect((await panel(DUTY)).items!.exception).toBeUndefined();
  });

  it('that somebody ended opens empty, so that saving another change does not record it again; one whose last day passed opens as it was', async () => {
    await answer(fx, p, DUTY, { status: 'not_yet', waived: true }, { extra: { exception: { ...BOXES, lastDay: '2099-03-02', noLastDay: false } } });
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2099-03-05T09:00:00.000Z') });
    try { expect((await panel(DUTY)).items!.exception).toMatchObject({ reference: 'REC-114', lastDay: { day: '2', month: '3', year: '2099' } }); } finally { vi.useRealTimers(); }
    await end(fx, p, (await testDb.itemDecision.findFirstOrThrow({ where: { projectId: p } })).id);
    expect((await panel(DUTY)).items!.exception).toBeUndefined();
  });

  it('that somebody ended is said to have ended, to a reader too', async () => {
    await answer(fx, p, DUTY, { status: 'not_yet', waived: true });
    expect((await panel(DUTY, 'viewer')).standing).toMatchObject({ state: 'exception', decision: { kind: 'exception' }, ended: null });
    const d = await testDb.itemDecision.findFirstOrThrow({ where: { projectId: p } });
    await end(fx, p, d.id);
    expect((await panel(DUTY, 'viewer')).standing).toMatchObject({ state: 'open', decision: null, ended: { how: 'ended', decision: { id: d.id, waiver: true } } });
    expect(decode(renderToStaticMarkup(createElement(EndedSentence, { e: (await panel(DUTY, 'viewer')).standing!.ended! })))).toContain('A waiver was recorded on');
  });
});

describe('what the reply to a save names', () => {
  it('the decision that still stands under the latest answer, and nothing for an older one', async () => {
    await answer(fx, p, CONCERN, { status: 'done', result: 'concern' });
    await decide(fx, p, CONCERN, 'accepted');
    await answer(fx, p, CONCERN, { status: 'partly' });
    const [v1, v2] = await testDb.decisionVersion.findMany({ where: { projectId: p, questionId: CONCERN }, orderBy: { versionNumber: 'asc' } });
    const of = (v: typeof v1) => withOrg(ctxFor(fx, 'owner'), (tx) => standsUnder(tx, v as Parameters<typeof standsUnder>[1], new Date()));
    expect(await of(v2)).toMatchObject({ kind: 'accepted', lastDay: '2099-06-30' });
    expect(await of(v1)).toBeUndefined();
  });
});

describe('a page that is read while somebody decides', () => {
  it('shows one moment, and never fails', async () => {
    await answer(fx, p, RULE, { status: 'partly' });
    let writing = true;
    const readers = Array.from({ length: 4 }, async () => { let n = 0; while (writing) { await panel(RULE); n += 1; } return n; });
    try {
      for (let i = 0; i < 20; i += 1) {
        const { value: [d] } = await decide(fx, p, RULE, 'exception');
        await end(fx, p, d.id);
      }
    } finally { writing = false; }
    expect(Math.min(...await Promise.all(readers))).toBeGreaterThan(0);
  }, 60_000);
});

describe('what stands beside the answer', () => {
  it('the decision that holds, for every role; nothing while the question is just open', async () => {
    await answer(fx, p, SAFEGUARD, { status: 'partly' });
    expect((await panel(SAFEGUARD, 'viewer')).standing).toBeNull();
    await decide(fx, p, SAFEGUARD, 'accepted');
    const { standing } = await panel(SAFEGUARD, 'viewer');
    expect(standing).toMatchObject({ state: 'accepted', decision: { kind: 'accepted' }, findingId: (await testDb.finding.findFirstOrThrow({ where: { projectId: p } })).id });
  });

  it('the latest record that it cannot be found out, until somebody ends it', async () => {
    await decide(fx, p, RECORD, 'cannot_establish');
    const first = (await panel(RECORD)).limit!.id;
    const { value: [d] } = await decide(fx, p, RECORD, 'cannot_establish', { leavesOpen: 'Who labelled it', replaces: first });
    expect((await panel(RECORD, 'viewer')).limit).toMatchObject({ id: d.id, kind: 'cannot_establish', texts: { leavesOpen: 'Who labelled it' } });
    await end(fx, p, d.id);
    expect((await panel(RECORD, 'viewer')).limit).toBeNull();
  });
  it('and until an answer says what could not be found out, which the form says before the save', async () => {
    await answer(fx, p, RECORD, { status: 'not_yet' });
    expect((await panel(RECORD)).items!.says.done).not.toContain(EFFECTS_COPY.endsLimit);
    await decide(fx, p, RECORD, 'cannot_establish');
    const { says } = (await panel(RECORD)).items!;
    expect([says.done, says.not_applicable].map((s) => s.endsWith(EFFECTS_COPY.endsLimit))).toEqual([true, true]);
    expect([says.partly, says.not_yet].some((s) => s.includes(EFFECTS_COPY.endsLimit))).toBe(false);
    await answer(fx, p, RECORD, { status: 'done' });
    expect((await panel(RECORD, 'viewer')).limit).toBeNull();
  });

  it('each exception under the version of the answer that it was recorded with or for, and none under the others', async () => {
    await answer(fx, p, DUTY, { status: 'not_yet', waived: true });
    await answer(fx, p, DUTY, { status: 'partly' }, { base: 1 });
    await decide(fx, p, DUTY, 'exception', { coverage: 'The records of 2024' });
    await answer(fx, p, DUTY, { status: 'done' }, { base: 2 });
    const { value: other } = await answer(fx, p, RULE, { status: 'not_yet' });
    const page = (await loadHistoryPage(ctxFor(fx, 'viewer'), fx.members.viewer.userId, { projectId: p, stage: 'pre-processing', questionId: DUTY }))!;
    expect(page.entries.map((e) => [e.version.versionNumber, e.exceptions?.map((x) => x.texts?.coverage)])).toEqual([[3, undefined], [2, ['The records of 2024']], [1, [BOXES.coverage]]]);
    expect((await exceptionsOfVersions(ctxFor(fx, 'viewer'), [other.id])).size).toBe(0);
    // Another organisation reads none of them.
    const elsewhere = await buildOrg();
    expect((await exceptionsOfVersions(ctxFor(elsewhere, 'owner'), page.versions.map((v) => v.id))).size).toBe(0);
  });
});

describe('a question that a later version made into a rule', () => {
  it('opens with a problem still open beside an exception, and asks about the exception', async () => {
    await answer(fx, p, RULE, { status: 'partly' });
    await decide(fx, p, RULE, 'exception');
    const line = await testDb.findingLine.findFirstOrThrow({ where: { projectId: p } });
    const f = await testDb.finding.findUniqueOrThrow({ where: { id: line.areaFindingId } });
    const problem = await testDb.finding.create({ data: {
      orgId: f.orgId, projectId: p, stage: f.stage, source: 'item', riskArea: f.riskArea, type: 'concern', questionId: RULE, raisedById: f.raisedById, requestId: randomUUID(), requestDigest: f.requestDigest,
    } });
    await testDb.findingLine.create({ data: {
      orgId: line.orgId, projectId: p, stage: line.stage, areaFindingId: problem.id, questionId: RULE, decisionVersionId: line.decisionVersionId, type: 'concern', kind: 'examination', number: 1,
    } });
    const form = (await panel(RULE)).items!;
    expect(form.standing).toMatchObject({ kind: 'exception' });
    expect(form.asks).toMatchObject({ partly: 'covers' });
  });
});
