import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import cases from '@/__tests__/fixtures/findings/item-rule-cases.json';
import { DECISION_FIELDS_COPY as M, DECISION_REFUSALS } from '@/lib/findings/decisionCopy';
import { recordException, recordItemDecision } from '@/lib/data/itemDecisions';
import { lockArea } from '@/lib/data/areaFindings';
import { requestDigest } from '@/lib/data/idempotency';
import { runningContent } from '@/lib/content/loader';
import { withOrg } from '@/lib/data/tenant';
import { ValidationFailed } from '@/lib/http/errors';
import type { ItemDecisionRequest } from '@/types/api';
import type { DevelopmentStage } from '@prisma/client';
import { resetDb, testDb } from '../helpers/db';
import { useFixtureContent as publishFixtureContent, type FixtureSemver } from '../helpers/content';
import { withTriggersDisabled } from '../helpers/triggers';
import { captureLogs } from '../helpers/logCapture';
import { answer, BOXES, decide, end, gate, itemsOf, onList, stageIs, type Answer } from '../helpers/itemSave';
import { ALL_ORG_ROLES } from '@/lib/authz/roles';
import { QUESTION_DOES_NOT_APPLY } from '@/lib/decision/copy';
import { addEvidence, addProject, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

/** Decisions on open items (FR-FND-05, FR-FND-06), through the services that the pages call. */
let fx: OrgFixture;
beforeEach(async () => { await resetDb(); await publishFixtureContent('0.0.8-fixture'); fx = await buildOrg(); });

const SAFEGUARD = 'Q-PO-03';
const EXAMINATION = 'Q-IP-14';
const RULE = 'Q-PP-21';
const stateOf = async (projectId: string, type?: string) => (await itemsOf(fx, projectId)).filter((i) => type === undefined || i.type === type).at(-1)!.state;
const rows = (projectId: string) => testDb.itemDecision.findMany({ where: { projectId }, orderBy: [{ receivedAt: 'asc' }, { number: 'asc' }] });
const refused = (field: string, message: string) => ({ status: 422, code: 'validation', extra: { fields: [{ field, message }] } });
/** A project with a stage, and one short answer. */
async function open(questionId: string, a: Answer = { status: 'not_yet' }, stage: DevelopmentStage | null = 'development') {
  const p = await addProject(fx);
  if (stage !== null) await stageIs(fx, p.id, stage);
  if (questionId === 'Q-PP-13' || questionId === 'Q-PP-14') await gate(fx, p.id, 'yes');
  await answer(fx, p.id, questionId, a);
  return p;
}

type Step = { answer?: Answer; kind?: string; decide?: 'accepted' | 'exception' | 'not_examining' | 'no_longer_applies' };
type Case = { history: string; steps: Step[]; counts: Record<string, string> };
const isPlain = (c: Case) => c.steps.every((s) => s.answer !== undefined && s.answer.waived !== true);
const kinds = (c: Case) => new Set(c.steps.flatMap((s) => (s.kind === undefined ? [] : [s.kind])));
const decided = (cases as Case[]).filter((c) => !isPlain(c) && kinds(c).size === 1);
const changing = (cases as Case[]).filter((c) => kinds(c).size > 1);
const QUESTION: Record<string, string> = { examination: EXAMINATION, safeguard: SAFEGUARD, general: 'Q-PP-15' };

describe('the list after a history of answers and decisions', () => {
  it('has 38 histories with a decision or a waiver, and 7 where the question changes its kind', () => { expect([decided.length, changing.length]).toEqual([38, 7]); });

  it.each(decided.map((c) => [c.history, c] as const))('%s', async (_h, c) => {
    const p = await addProject(fx);
    const kind = c.steps.find((s) => s.kind !== undefined)!.kind!;
    // Every due point has passed, as in the stored histories: the safeguard's comes with use, before which one may leave an examination out.
    await stageIs(fx, p.id, kind === 'safeguard' ? 'deployed' : 'testing');
    // Only one of the questions with a rule has the answer for a waiver.
    const q = kind !== 'rule' ? QUESTION[kind] : c.steps.some((s) => s.answer?.waived) ? 'Q-PP-13' : RULE;
    if (q === 'Q-PP-13') await gate(fx, p.id, 'yes');
    for (const s of c.steps) {
      if (s.decide !== undefined) { await decide(fx, p.id, q, s.decide); continue; }
      // The answer that the histories give under a standing decision says no worse and no more than before.
      const standing = (await itemsOf(fx, p.id)).find((i) => (i.type === 'concern' && i.state.state === 'accepted') || i.state.state === 'exception')?.state;
      const reply = standing?.by?.decision === undefined || s.answer!.waived ? {} : { standing: { decisionId: standing.by.decision, reply: standing.state === 'accepted' ? 'no' as const : 'yes' as const } };
      await answer(fx, p.id, q, s.answer!, { extra: s.answer!.status === 'withdrawn' ? {} : reply });
    }
    expect(await onList(fx, p.id)).toEqual(c.counts);
  });

  /** For a change from one kind to another: the question, and the version that asks it as each kind. */
  const CHANGES: Record<string, { q: string; versions: Record<string, FixtureSemver> }> = {
    'safeguard rule': { q: 'Q-PP-14', versions: { safeguard: '0.0.9-fixture', rule: '0.0.8-fixture' } },
    'rule safeguard': { q: 'Q-PP-14', versions: { safeguard: '0.0.9-fixture', rule: '0.0.8-fixture' } },
    'general rule': { q: 'Q-PO-22', versions: { general: '0.0.9-fixture', rule: '0.0.8-fixture' } },
    'safeguard general': { q: 'Q-PO-17', versions: { safeguard: '0.0.8-fixture', general: '0.0.9-fixture' } },
    'examination general': { q: EXAMINATION, versions: { examination: '0.0.8-fixture', general: '0.0.9-fixture' } },
  };
  it.each(changing.map((c) => [c.history, c] as const))('%s', async (_h, c) => {
    const { q, versions } = CHANGES[[...kinds(c)].join(' ')];
    const p = await addProject(fx);
    await stageIs(fx, p.id, 'deployed');
    await publishFixtureContent(versions[c.steps[0].kind!]);
    if (q === 'Q-PP-14') await gate(fx, p.id, 'yes');
    for (const s of c.steps) {
      await publishFixtureContent(versions[s.kind!]);
      await answer(fx, p.id, q, s.answer!);
    }
    expect(await onList(fx, p.id)).toEqual(c.counts);
  });
});

describe('who may decide', () => {
  const KINDS = [['accepted', SAFEGUARD], ['not_examining', EXAMINATION], ['no_longer_applies', SAFEGUARD], ['cannot_establish', EXAMINATION], ['exception', RULE]] as const;
  it.each(KINDS)('%s: an owner or admin, and for an exception whoever may answer', async (kind, q) => {
    const may = kind === 'exception' ? ['owner', 'admin', 'assessor'] : ['owner', 'admin'];
    for (const by of ALL_ORG_ROLES) {
      const p = await open(q);
      const r = await decide(fx, p.id, q, kind, { by }).then(() => 'recorded', (e) => (e as { constructor: { name: string } }).constructor.name);
      expect([by, r, (await rows(p.id)).length]).toEqual(may.includes(by) ? [by, 'recorded', 1] : [by, 'ForbiddenError', 0]);
    }
  });

  it('ends a decision by hand: an owner or admin, never the assessor who recorded the exception', async () => {
    for (const by of ALL_ORG_ROLES) {
      const p = await open(RULE);
      const { value: [d] } = await decide(fx, p.id, RULE, 'exception', { by: 'assessor' });
      const r = await end(fx, p.id, d.id, by).then(() => 'ended', (e) => (e as { constructor: { name: string } }).constructor.name);
      expect([by, r, (await stateOf(p.id)).state]).toEqual(['owner', 'admin'].includes(by) ? [by, 'ended', 'open'] : [by, 'ForbiddenError', 'exception']);
    }
  });
});

describe('what each kind is for', () => {
  it('refuses a kind that the type of item does not have, and stores nothing', async () => {
    const types: [string, Answer, Record<string, boolean>][] = [
      [SAFEGUARD, { status: 'not_yet' }, { accepted: true, exception: false, not_examining: false, no_longer_applies: true }],
      ['Q-PP-15', { status: 'not_yet' }, { accepted: true, exception: false, not_examining: false, no_longer_applies: true }],
      [EXAMINATION, { status: 'not_yet' }, { accepted: false, exception: false, not_examining: true, no_longer_applies: true }],
      [EXAMINATION, { status: 'done', result: 'concern' }, { accepted: true, exception: false, not_examining: false, no_longer_applies: true }],
      [RULE, { status: 'not_yet' }, { accepted: false, exception: true, not_examining: false, no_longer_applies: true }],
      // Nobody grants an exception from finding out which rules apply.
      ['Q-PO-22', { status: 'not_yet' }, { accepted: false, exception: false, not_examining: false, no_longer_applies: true }],
    ];
    for (const [q, a, may] of types) for (const [kind, yes] of Object.entries(may)) {
      const p = await open(q, a);
      const r = decide(fx, p.id, q, kind as 'accepted');
      if (yes) await r; else await expect(r, `${kind} on ${q}`).rejects.toMatchObject(refused('kind', DECISION_REFUSALS.kindNotForItem));
      expect((await rows(p.id)).length).toBe(yes ? 1 : 0);
    }
  });

  it('accepts for the project itself, and goes on without an examination, only while nobody relies on the system', async () => {
    const own = { bearer: 'project', decidedOn: null, inCharge: null, onBehalfOf: null };
    for (const [stage, accept, leave] of [['deployed', M.bearerInUse, M.notExaminingInUse], [null, M.bearerNoStage, M.notExaminingNoStage]] as const) {
      const a = await open(SAFEGUARD, { status: 'not_yet' }, stage);
      await expect(decide(fx, a.id, SAFEGUARD, 'accepted', own)).rejects.toMatchObject(refused('bearer', accept));
      await decide(fx, a.id, SAFEGUARD, 'accepted');
      const b = await open(EXAMINATION, { status: 'not_yet' }, stage);
      await expect(decide(fx, b.id, EXAMINATION, 'not_examining')).rejects.toMatchObject(refused('kind', leave));
    }
    for (const stage of ['concept', 'development', 'testing', 'retired'] as const) {
      const a = await open(SAFEGUARD, { status: 'not_yet' }, stage);
      await decide(fx, a.id, SAFEGUARD, 'accepted', own);
      const b = await open(EXAMINATION, { status: 'not_yet' }, stage);
      await decide(fx, b.id, EXAMINATION, 'not_examining');
      expect([(await stateOf(a.id)).state, (await stateOf(b.id)).state]).toEqual(['accepted', 'not_examining']);
      // The first use ends both, for good.
      for (const p of [a, b]) for (const to of ['deployed', 'development'] as const) await stageIs(fx, p.id, to);
      expect([(await stateOf(a.id)).after?.how, (await stateOf(b.id)).after?.how]).toEqual(['first_use', 'first_use']);
    }
  });

  it('asks what happens to a system in use when something about it cannot be established', async () => {
    const p = await open(EXAMINATION, { status: 'not_yet' }, 'deployed');
    await expect(decide(fx, p.id, EXAMINATION, 'cannot_establish')).rejects.toMatchObject(refused('goOn', M.goOn));
    await decide(fx, p.id, EXAMINATION, 'cannot_establish', { goOn: 'gap_stated' });
    // It is a limit that is printed; it takes nothing off the list.
    expect(await onList(fx, p.id)).toEqual({ unknown: 'open' });
    const [d] = await rows(p.id);
    expect([d.kind, d.goOn, d.itemId, d.findingId, d.questionId]).toEqual(['cannot_establish', 'gap_stated', null, null, EXAMINATION]);
  });

  it('records what cannot be established about any question, a record or an unanswered one too, and never about the personal data question', async () => {
    const p = await addProject(fx);
    await decide(fx, p.id, 'Q-PP-02', 'cannot_establish');
    await answer(fx, p.id, SAFEGUARD, { status: 'done' });
    await decide(fx, p.id, SAFEGUARD, 'cannot_establish');
    expect((await rows(p.id)).map((d) => [d.questionId, d.answerVersionId === null])).toEqual([['Q-PP-02', true], [SAFEGUARD, false]]);
    await expect(decide(fx, p.id, 'Q-PP-GATE-SENSITIVE', 'cannot_establish')).rejects.toMatchObject(refused('questionId', M.notAsked));
    await gate(fx, p.id, 'no');
    await expect(decide(fx, p.id, 'Q-PP-13', 'cannot_establish')).rejects.toMatchObject(refused('questionId', QUESTION_DOES_NOT_APPLY));
  });

  it('refuses an exception with an answer, in words, where the open item was raised under a rule that allows none', async () => {
    const p = await addProject(fx);
    await answer(fx, p.id, RULE, { status: 'partly' });
    await withTriggersDisabled('finding_lines', () => testDb.findingLine.updateMany({ where: { projectId: p.id, questionId: RULE }, data: { ruleBehind: 'no_exception' } }));
    await expect(answer(fx, p.id, RULE, { status: 'not_yet' }, { extra: { exception: BOXES } })).rejects.toMatchObject({ status: 422, extra: { fields: [{ field: 'exception', message: DECISION_REFUSALS.kindNotForItem }] } });
    expect(await testDb.decisionVersion.count({ where: { projectId: p.id, questionId: RULE } })).toBe(1);
  });

  it('takes the letter of an exception only from the records of the answer it comes with', async () => {
    const p = await addProject(fx);
    const { id } = await addEvidence(fx, p.id, { kind: 'file' });
    const x = { exception: { ...BOXES, evidenceId: id } };
    await expect(answer(fx, p.id, RULE, { status: 'partly' }, { extra: x })).rejects.toMatchObject(refused('exception.evidenceId', M.letterNotLinked));
    expect(await rows(p.id)).toEqual([]);
    await answer(fx, p.id, RULE, { status: 'partly' }, { extra: { ...x, evidenceIds: [id] } });
    expect((await rows(p.id)).map((d) => d.evidenceId)).toEqual([id]);
  });

  it('replaces the record that the person saw, and no other', async () => {
    const p = await addProject(fx);
    const { value: [first] } = await decide(fx, p.id, 'Q-PP-02', 'cannot_establish');
    const late = { status: 409, code: 'decision_not_standing' };
    // Somebody else recorded one while this form was open on a question without one.
    await expect(decide(fx, p.id, 'Q-PP-02', 'cannot_establish')).rejects.toMatchObject(late);
    const { value: [second] } = await decide(fx, p.id, 'Q-PP-02', 'cannot_establish', { replaces: first.id });
    await expect(decide(fx, p.id, 'Q-PP-02', 'cannot_establish', { replaces: first.id })).rejects.toMatchObject(late);
    await end(fx, p.id, second.id);
    await expect(decide(fx, p.id, 'Q-PP-02', 'cannot_establish', { replaces: second.id })).rejects.toMatchObject(late);
    await decide(fx, p.id, 'Q-PP-02', 'cannot_establish');
    expect((await rows(p.id)).filter((d) => d.kind === 'cannot_establish')).toHaveLength(3);
  });

  it('is over once an answer says what could not be found out: nothing is left to end or to replace', async () => {
    const p = await addProject(fx);
    await answer(fx, p.id, 'Q-PP-02', { status: 'not_yet' });
    const { value: [d] } = await decide(fx, p.id, 'Q-PP-02', 'cannot_establish');
    await answer(fx, p.id, 'Q-PP-02', { status: 'done' });
    const late = { status: 409, code: 'decision_not_standing' };
    await expect(end(fx, p.id, d.id)).rejects.toMatchObject(late);
    await expect(decide(fx, p.id, 'Q-PP-02', 'cannot_establish', { replaces: d.id })).rejects.toMatchObject(late);
    await decide(fx, p.id, 'Q-PP-02', 'cannot_establish');
  });

  it('ends what cannot be established once, by hand', async () => {
    const p = await addProject(fx);
    const { value: [d] } = await decide(fx, p.id, 'Q-PP-02', 'cannot_establish');
    const both = await Promise.allSettled([end(fx, p.id, d.id), end(fx, p.id, d.id, 'admin')]);
    expect(both.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect((both.find((r) => r.status === 'rejected') as PromiseRejectedResult).reason).toMatchObject({ status: 409, code: 'decision_not_standing' });
  });
});

describe('what a decision records', () => {
  it('stores who decided, for whom, the days and the texts, and gives them back', async () => {
    const p = await open(SAFEGUARD);
    const file = await addEvidence(fx, p.id, { kind: 'file' });
    const { value: [v], replayed } = await decide(fx, p.id, SAFEGUARD, 'accepted', { by: 'admin', reason: '  We watch it weekly.  ', reference: 'Minute 4', evidenceId: file.id, decidedBy: { kind: 'outside_role', role: 'supervisor' } });
    const [row] = await rows(p.id);
    const item = (await itemsOf(fx, p.id))[0];
    const texts = { reason: 'We watch it weekly.', inCharge: 'Head of the clinic', onBehalfOf: 'The patients of the clinic', reference: 'Minute 4' };
    expect(replayed).toBe(false);
    expect(v).toMatchObject({
      id: row.id, projectId: p.id, stage: 'post-processing', questionId: SAFEGUARD, itemId: item.id, findingId: null, number: 1, kind: 'accepted', bearer: 'other_people',
      decidedBy: { kind: 'outside_role', role: 'supervisor' }, deciderRole: null, decidedOn: '2026-12-01', lastDay: '2099-06-30', lookAgainOn: null, texts, textsErased: null,
      enteredBy: { userId: fx.members.admin.userId }, enteredByRole: 'admin',
    });
    expect(v.evidence?.id).toBe(file.id);
    // The moment after the last day, in East Africa Time.
    expect(row.endsAt?.toISOString()).toBe('2099-06-30T21:00:00.000Z');
    expect(JSON.parse(row.texts!)).toEqual(texts);
    expect(row.stageFact).toBe(1);
    expect((await testDb.decisionVersion.findUniqueOrThrow({ where: { id: row.answerVersionId! } })).versionNumber).toBe(1);
  });

  it('names a member who decided with the role they had, and refuses a person who is no member', async () => {
    const p = await open(SAFEGUARD);
    const { value: [v] } = await decide(fx, p.id, SAFEGUARD, 'accepted', { decidedBy: { kind: 'member', userId: fx.members.reviewer.userId } });
    expect([v.decidedBy, v.deciderRole]).toMatchObject([{ kind: 'member', user: { userId: fx.members.reviewer.userId } }, 'reviewer']);
    const other = await buildOrg({ label: 'other' });
    await expect(decide(fx, p.id, SAFEGUARD, 'accepted', { decidedBy: { kind: 'member', userId: other.members.owner.userId } })).rejects.toMatchObject(refused('decidedBy', M.decidedBy));
  });

  it('lists the ids and the kind in the log, and no typed text', async () => {
    const p = await open(SAFEGUARD);
    const { lines } = await captureLogs(() => decide(fx, p.id, SAFEGUARD, 'accepted', { reason: 'Secret words' }));
    const text = JSON.stringify(lines);
    expect(text).toContain('ITEM_DECIDED');
    expect(text).not.toContain('Secret words');
    expect(text).not.toContain('Head of the clinic');
  });

  it('refuses a last day that has passed and a day of decision that has not come, and holds through its last day', async () => {
    const p = await open(SAFEGUARD, { status: 'not_yet' }, 'deployed');
    const today = new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);
    const day = (n: number) => new Date(Date.parse(`${today}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
    await expect(decide(fx, p.id, SAFEGUARD, 'accepted', { lastDay: day(-1) })).rejects.toMatchObject(refused('lastDay', M.lastDayPast));
    await expect(decide(fx, p.id, SAFEGUARD, 'accepted', { decidedOn: day(1) })).rejects.toMatchObject(refused('decidedOn', M.decidedOnLater));
    await decide(fx, p.id, SAFEGUARD, 'accepted', { lastDay: today, decidedOn: today });
    const at = async (iso: string) => (await itemsOf(fx, p.id, new Date(iso)))[0].state.state;
    expect([await at(`${today}T20:59:59.999Z`), await at(`${today}T21:00:00.000Z`)]).toEqual(['accepted', 'open']);
    const e = await open(RULE);
    await expect(decide(fx, e.id, RULE, 'exception', { lastDay: day(-1), noLastDay: false })).rejects.toMatchObject(refused('lastDay', M.lastDayPast));
    const c = await addProject(fx);
    await expect(decide(fx, c.id, SAFEGUARD, 'cannot_establish', { lookAgainOn: day(-1) })).rejects.toMatchObject(refused('lookAgainOn', M.lookAgainPast));
  });

  it('refuses a linked record of another project', async () => {
    const [p, other] = [await open(SAFEGUARD), await addProject(fx)];
    const file = await addEvidence(fx, other.id, { kind: 'file' });
    await expect(decide(fx, p.id, SAFEGUARD, 'accepted', { evidenceId: file.id })).rejects.toMatchObject(refused('evidenceId', M.evidenceId));
    const r = await open(RULE);
    await expect(decide(fx, r.id, RULE, 'exception', { evidenceId: file.id })).rejects.toMatchObject(refused('evidenceId', M.evidenceId));
  });
});

describe('the item that a decision is about', () => {
  it('writes a row for each item that is named, all or none, and finds them again for a repeat', async () => {
    const p = await addProject(fx);
    await stageIs(fx, p.id, 'deployed');
    // Four safeguards of one area, so of one finding.
    const [first, second, third] = ['Q-PO-01', 'Q-PO-02', 'Q-PO-16'];
    for (const q of [first, second, third]) await answer(fx, p.id, q, { status: 'not_yet' });
    const items = (await itemsOf(fx, p.id)).filter((i) => i.questionId !== third).map((i) => ({ itemId: i.id, answerNumber: 1 }));
    const b: ItemDecisionRequest = {
      requestId: randomUUID(), kind: 'accepted', items, reason: 'Both.', decidedBy: { kind: 'member', userId: fx.members.owner.userId }, bearer: 'other_people', lastDay: '2099-06-30', inCharge: 'Head of the clinic',
      onBehalfOf: 'The patients', decidedOn: '2026-12-01', reference: 'Minute 7', evidenceId: null,
    };
    const send = (body: ItemDecisionRequest) => recordItemDecision(ctxFor(fx, 'owner'), { userId: fx.members.owner.userId, role: 'owner' }, { ...body, projectId: p.id }, requestDigest(body));
    const [one, two] = [await send(b), await send(b)];
    expect([one.replayed, two.replayed]).toEqual([false, true]);
    expect(two.value).toEqual(one.value);
    expect(one.value.map((d) => d.itemId)).toEqual(items.map((i) => i.itemId));
    expect(Object.fromEntries((await itemsOf(fx, p.id)).map((i) => [i.questionId, i.state.state]))).toEqual({ [first]: 'accepted', [second]: 'accepted', [third]: 'open' });
    // One that is over refuses all.
    await answer(fx, p.id, second, { status: 'done' });
    const now = (await itemsOf(fx, p.id)).filter((i) => i.questionId !== first).map((i) => ({ itemId: i.id, answerNumber: i.questionId === second ? 2 : 1 }));
    await expect(send({ ...b, requestId: randomUUID(), items: now })).rejects.toMatchObject({ status: 409, code: 'item_over', extra: { current: { state: 'settled' } } });
    expect((await rows(p.id)).length).toBe(2);
  });

  it('refuses items of two findings in one request', async () => {
    const p = await open(SAFEGUARD, { status: 'not_yet' }, 'deployed');
    await answer(fx, p.id, 'Q-PO-01', { status: 'not_yet' });
    await expect(decide(fx, p.id, SAFEGUARD, 'accepted', { items: (await itemsOf(fx, p.id)).map((i) => i.id) })).rejects.toMatchObject(refused('items', M.items));
  });

  it('refuses a decision on an answer that is no longer the latest, and says which is', async () => {
    const p = await open(SAFEGUARD);
    await answer(fx, p.id, SAFEGUARD, { status: 'partly' }, { by: 'assessor' });
    const late = { status: 409, code: 'answer_moved', extra: { current: { questionId: SAFEGUARD, answerNumber: 2 } } };
    await expect(decide(fx, p.id, SAFEGUARD, 'accepted', { answerNumber: 1 })).rejects.toMatchObject(late);
    await expect(decide(fx, p.id, SAFEGUARD, 'cannot_establish', { answerNumber: 1 })).rejects.toMatchObject(late);
    expect(await rows(p.id)).toEqual([]);
  });

  it('does not find the items and decisions of another project or organisation', async () => {
    const [p, q] = [await open(SAFEGUARD), await open(SAFEGUARD)];
    const foreign = (await itemsOf(fx, q.id))[0].id;
    await expect(decide(fx, p.id, SAFEGUARD, 'accepted', { items: [foreign] })).rejects.toMatchObject({ name: 'NotFoundError' });
    const { value: [d] } = await decide(fx, q.id, SAFEGUARD, 'accepted');
    await expect(end(fx, p.id, d.id)).rejects.toMatchObject({ name: 'NotFoundError' });
    const other = await buildOrg({ label: 'other' });
    await expect(decide(other, q.id, SAFEGUARD, 'accepted', { items: [foreign], answerNumber: 1 })).rejects.toMatchObject({ name: 'NotFoundError' });
  });

  it('refuses an archived project', async () => {
    const p = await open(SAFEGUARD);
    const { value: [d] } = await decide(fx, p.id, SAFEGUARD, 'accepted');
    await testDb.project.update({ where: { id: p.id }, data: { archivedAt: new Date() } });
    for (const write of [() => decide(fx, p.id, SAFEGUARD, 'accepted'), () => end(fx, p.id, d.id)]) await expect(write()).rejects.toMatchObject({ status: 409, code: 'project_archived' });
  });

  it.each(['accepted', 'not_examining'] as const)('ends by hand while no stage is given, and then does not come back with one: %s', async (kind) => {
    const q = kind === 'accepted' ? SAFEGUARD : EXAMINATION;
    const p = await open(q);
    await stageIs(fx, p.id, 'testing');
    const { value: [d] } = await decide(fx, p.id, q, kind, { ...(kind === 'accepted' && { bearer: 'project', inCharge: null, onBehalfOf: null, decidedOn: null }) });
    await stageIs(fx, p.id, null);
    expect((await stateOf(p.id)).after).toEqual({ decision: d.id, how: 'no_stage' });
    await end(fx, p.id, d.id);
    await expect(end(fx, p.id, d.id)).rejects.toMatchObject({ status: 409, code: 'decision_not_standing' });
    await stageIs(fx, p.id, 'testing');
    expect((await stateOf(p.id)).after).toMatchObject({ decision: d.id, how: 'ended' });
  });

  it('puts a new decision in the place of the one before, which cannot be ended any more', async () => {
    const p = await open(SAFEGUARD);
    const { value: [a] } = await decide(fx, p.id, SAFEGUARD, 'accepted');
    const { value: [b] } = await decide(fx, p.id, SAFEGUARD, 'accepted', { lastDay: '2099-12-31' });
    expect([b.number, (await stateOf(p.id)).by]).toEqual([2, { decision: b.id }]);
    await expect(end(fx, p.id, a.id)).rejects.toMatchObject({ status: 409, code: 'decision_not_standing' });
    await end(fx, p.id, b.id);
    expect((await stateOf(p.id)).after).toMatchObject({ decision: b.id, how: 'ended' });
    await expect(end(fx, p.id, b.id)).rejects.toMatchObject({ status: 409, code: 'decision_not_standing' });
  });
});

describe('a problem that no longer applies', () => {
  it('puts the unfinished examination back on the list, once, on its own finding, from the last answer', async () => {
    const p = await open(EXAMINATION, { status: 'partly', result: 'concern' });
    await answer(fx, p.id, EXAMINATION, { status: 'not_yet' });
    const { lines } = await captureLogs(() => decide(fx, p.id, EXAMINATION, 'no_longer_applies', { code: 'recorded_by_mistake' }));
    const unknown = (await itemsOf(fx, p.id)).find((i) => i.type === 'unknown')!;
    expect([unknown.raisedBy, unknown.kind, unknown.due, unknown.number]).toEqual([2, 'examination', 'before_use', 1]);
    expect(JSON.stringify(lines)).toContain('FINDING_RAISED');
    await answer(fx, p.id, EXAMINATION, { status: 'not_yet' });
    expect((await itemsOf(fx, p.id)).filter((i) => i.type === 'unknown')).toHaveLength(1);
  });

  it('puts it where the question stands now, when a later version has moved it', async () => {
    const q = 'Q-PP-20';
    const p = await open(q, { status: 'partly', result: 'concern' });
    await publishFixtureContent('0.0.9-fixture');
    await decide(fx, p.id, q, 'no_longer_applies');
    const fs = await testDb.finding.findMany({ where: { projectId: p.id }, select: { type: true, riskArea: true } });
    const areas = Object.fromEntries(fs.map((f) => [f.type, f.riskArea]));
    expect(areas.unknown).not.toBe(areas.concern);
    // A new answer finds the item there and raises no second one.
    await answer(fx, p.id, q, { status: 'not_yet' });
    expect((await itemsOf(fx, p.id)).filter((i) => i.type === 'unknown')).toHaveLength(1);
  });
});

describe('a decision about a question that a later version has moved', () => {
  it('waits for a save in the area where the question stands now, because it may raise an item there', async () => {
    const q = 'Q-PP-20';
    const p = await open(q, { status: 'partly', result: 'concern' });
    await publishFixtureContent('0.0.9-fixture');
    const area = runningContent().questions.get(q)!.primaryArea!;
    expect(area).not.toBe((await testDb.finding.findFirstOrThrow({ where: { projectId: p.id } })).riskArea);
    const order: string[] = [];
    let decided: Promise<unknown> = Promise.resolve();
    await withOrg(ctxFor(fx, 'owner'), async (tx) => {
      await lockArea(tx, p.id, 'pre-processing', area);
      decided = decide(fx, p.id, q, 'no_longer_applies').then(() => order.push('decided'));
      await new Promise((r) => { setTimeout(r, 400); });
      order.push('released');
    });
    await decided;
    expect(order).toEqual(['released', 'decided']);
  });
});

describe('an answer that a body waived what the question asks', () => {
  it('is "Not yet" with a code and no reason code, and comes with its exception, in this order', async () => {
    const p = await open('Q-PP-13', { status: 'partly' });
    const { value } = await answer(fx, p.id, 'Q-PP-13', { status: 'not_yet', waived: true }, { by: 'assessor' });
    expect([value.status, value.waived, value.reasonCode]).toEqual(['not_yet', true, null]);
    const [d] = await rows(p.id);
    expect([d.kind, d.covers, d.answerVersionId, d.enteredById]).toEqual(['exception', 'all', value.id, fx.members.assessor.userId]);
    expect((await stateOf(p.id)).state).toBe('exception');
    expect((await answer(fx, p.id, 'Q-PP-13', { status: 'done' })).value.waived).toBeUndefined();
  });

  it('ends when the question is answered again with an ordinary "Not yet"', async () => {
    const p = await open('Q-PP-13', { status: 'not_yet', waived: true });
    await answer(fx, p.id, 'Q-PP-13', { status: 'not_yet' });
    expect(await stateOf(p.id)).toMatchObject({ state: 'open', after: { how: 'answer', number: 2 } });
  });

  it('is refused without its boxes, on another question, with another status, and with a reason code', async () => {
    const p = await addProject(fx);
    await gate(fx, p.id, 'yes');
    const fields = async (q: string, a: Answer, extra: object) => answer(fx, p.id, q, a, { extra }).then(() => [], (e) => { if (!(e instanceof ValidationFailed)) throw e; return e.extra!.fields!.map((f) => f.field); });
    expect(await fields('Q-PP-13', { status: 'not_yet', waived: true }, { exception: undefined })).toEqual(['exception']);
    expect(await fields('Q-PP-13', { status: 'not_yet', waived: true }, { reasonCode: 'ny_planned_later' })).toEqual(['reasonCode']);
    expect(await fields(RULE, { status: 'not_yet', waived: true }, {})).toEqual(['status']);
    expect(await fields('Q-PP-13', { status: 'partly' }, { waived: true, exception: BOXES })).toEqual(['status']);
    expect(await rows(p.id)).toEqual([]);
    expect(await testDb.decisionVersion.count({ where: { projectId: p.id, questionId: { not: 'Q-PP-GATE-SENSITIVE' } } })).toBe(0);
  });

  it('leaves the question open where it covers a part only', async () => {
    const p = await addProject(fx);
    await gate(fx, p.id, 'yes');
    await answer(fx, p.id, 'Q-PP-13', { status: 'not_yet', waived: true }, { extra: { exception: { ...BOXES, covers: 'not_sure' } } });
    expect(await stateOf(p.id)).toMatchObject({ state: 'open', beside: {} });
  });

  it('can be ended by hand while it covers a part only', async () => {
    const p = await addProject(fx);
    await gate(fx, p.id, 'yes');
    await answer(fx, p.id, 'Q-PP-13', { status: 'not_yet', waived: true }, { extra: { exception: { ...BOXES, covers: 'part' } } });
    const { id } = await testDb.itemDecision.findFirstOrThrow({ where: { projectId: p.id, kind: 'exception' } });
    await end(fx, p.id, id);
    expect(await stateOf(p.id)).toMatchObject({ state: 'open', after: { decision: id, how: 'ended' } });
    expect(await stateOf(p.id)).not.toHaveProperty('beside');
  });

  it('is no repeat of the same answer without the waiver, and the same answer again is one only without boxes', async () => {
    const p = await addProject(fx);
    await gate(fx, p.id, 'yes');
    for (let i = 0; i < 2; i++) await answer(fx, p.id, 'Q-PP-13', { status: 'not_yet', waived: true }, { reason: 'The same.' });
    expect((await rows(p.id)).length).toBe(2);
  });
});

describe('an exception given with an answer', () => {
  it('is recorded under "Partly" and "Not yet" of a question whose rule can be waived, and nowhere else', async () => {
    for (const [q, status, ok] of [[RULE, 'partly', true], [RULE, 'not_yet', true], [RULE, 'done', false], [RULE, 'not_applicable', false], ['Q-PO-22', 'partly', false], [SAFEGUARD, 'partly', false]] as const) {
      const p = await addProject(fx);
      const r = answer(fx, p.id, q, { status }, { extra: { exception: BOXES } });
      if (ok) await r; else await expect(r, `${q} ${status}`).rejects.toMatchObject({ extra: { fields: [{ field: 'exception', message: q === RULE ? M.exception : M.noException }] } });
      expect((await rows(p.id)).map((d) => d.kind)).toEqual(ok ? ['exception'] : []);
    }
  });

  it('names the box of a wrong day or record', async () => {
    const [p, other] = [await addProject(fx), await addProject(fx)];
    const file = await addEvidence(fx, other.id, { kind: 'file' });
    const send = (x: object) => answer(fx, p.id, RULE, { status: 'partly' }, { extra: { exception: { ...BOXES, ...x } } });
    await expect(send({ lastDay: '2020-01-01', noLastDay: false })).rejects.toMatchObject(refused('exception.lastDay', M.lastDayPast));
    await expect(send({ evidenceId: file.id })).rejects.toMatchObject(refused('exception.evidenceId', M.letterNotLinked));
  });
});

describe('an answer under a decision that stands', () => {
  const problem: Answer = { status: 'partly', result: 'concern' };
  it('asks whether an accepted problem is worse, and takes "yes" and "not sure" as an end', async () => {
    for (const [reply, state] of [['yes', 'open'], ['not_sure', 'open'], ['no', 'accepted']] as const) {
      const p = await open(EXAMINATION, problem);
      const { value: [d] } = await decide(fx, p.id, EXAMINATION, 'accepted');
      await expect(answer(fx, p.id, EXAMINATION, problem)).rejects.toMatchObject(refused('standing', M.standingWorse));
      expect(await testDb.decisionVersion.count({ where: { projectId: p.id } })).toBe(1);
      await answer(fx, p.id, EXAMINATION, problem, { by: 'assessor', extra: { standing: { decisionId: d.id, reply } } });
      expect((await stateOf(p.id)).state).toBe(state);
      expect((await rows(p.id)).slice(1).map((r) => [r.kind, r.code, r.endsDecisionId, r.enteredByRole])).toEqual(state === 'open' ? [['ended', 'worse', d.id, 'assessor']] : []);
    }
  });

  it('asks whether an exception still covers everything, and takes "no" and "not sure" as an end', async () => {
    for (const [reply, state] of [['no', 'open'], ['not_sure', 'open'], ['yes', 'exception']] as const) {
      const p = await open(RULE, { status: 'partly' });
      const { value: [d] } = await decide(fx, p.id, RULE, 'exception');
      await expect(answer(fx, p.id, RULE, { status: 'partly' })).rejects.toMatchObject(refused('standing', M.standingCovers));
      await answer(fx, p.id, RULE, { status: 'partly' }, { by: 'assessor', extra: { standing: { decisionId: d.id, reply } } });
      expect((await stateOf(p.id)).state).toBe(state);
      expect((await rows(p.id)).slice(1).map((r) => [r.kind, r.code])).toEqual(state === 'open' ? [['ended', 'not_all']] : []);
    }
  });

  it('refuses a reply about a decision that was replaced since', async () => {
    const p = await open(EXAMINATION, problem);
    const { value: [d] } = await decide(fx, p.id, EXAMINATION, 'accepted');
    await decide(fx, p.id, EXAMINATION, 'accepted', { lastDay: '2099-12-31' });
    await expect(answer(fx, p.id, EXAMINATION, problem, { extra: { standing: { decisionId: d.id, reply: 'no' } } })).rejects.toMatchObject(refused('standing', M.standingMoved));
  });

  it('asks nothing where the answer ends the decision by itself, says nothing of a problem, or the exception covered a part only', async () => {
    const a = await open(EXAMINATION, problem);
    await decide(fx, a.id, EXAMINATION, 'accepted');
    await answer(fx, a.id, EXAMINATION, { status: 'not_yet' });
    await answer(fx, a.id, EXAMINATION, { status: 'done', result: 'none' });
    const b = await open(RULE, { status: 'partly' });
    await decide(fx, b.id, RULE, 'exception');
    await answer(fx, b.id, RULE, { status: 'not_yet' });
    const c = await open(RULE, { status: 'partly' });
    await decide(fx, c.id, RULE, 'exception', { covers: 'part' });
    await answer(fx, c.id, RULE, { status: 'partly' });
    const s = await open(SAFEGUARD);
    await decide(fx, s.id, SAFEGUARD, 'accepted');
    await answer(fx, s.id, SAFEGUARD, { status: 'partly' });
    expect((await rows(a.id)).length + (await rows(b.id)).length + (await rows(c.id)).length + (await rows(s.id)).length).toBe(4);
  });
});

describe('two people at once', () => {
  it('lets a decision and an answer on the same question wait for each other', async () => {
    for (let run = 0; run < 6; run++) {
      const p = await open(SAFEGUARD);
      const [d, a] = await Promise.allSettled([decide(fx, p.id, SAFEGUARD, 'accepted', { answerNumber: 1 }), answer(fx, p.id, SAFEGUARD, { status: 'done' }, { base: 1, by: 'admin' })]);
      expect(a.status).toBe('fulfilled');
      // Either the decision was first, and the answer settled the item after it; or it was refused for the later answer.
      if (d.status === 'rejected') expect(d.reason).toMatchObject({ status: 409, code: 'answer_moved' });
      expect(await onList(fx, p.id)).toEqual({});
    }
  });

  it('numbers two decisions on one item, and lets the later one stand', async () => {
    const p = await open(SAFEGUARD);
    await Promise.all([decide(fx, p.id, SAFEGUARD, 'accepted'), decide(fx, p.id, SAFEGUARD, 'accepted', { by: 'admin' })]);
    const rs = await rows(p.id);
    expect(rs.map((r) => r.number).sort()).toEqual([1, 2]);
    expect((await stateOf(p.id)).by).toEqual({ decision: rs.find((r) => r.number === 2)!.id });
  });

  it('waits for whoever holds the key of the area', async () => {
    const p = await open(SAFEGUARD);
    const area = (await testDb.finding.findFirstOrThrow({ where: { projectId: p.id } })).riskArea!;
    const id = (await itemsOf(fx, p.id))[0].id;
    let done = false;
    let deciding: Promise<void> = Promise.resolve();
    await withOrg(ctxFor(fx, 'owner'), async (tx) => {
      const { lockArea } = await import('@/lib/data/areaFindings');
      await lockArea(tx, p.id, 'post-processing', area);
      deciding = decide(fx, p.id, SAFEGUARD, 'accepted', { items: [id], answerNumber: 1 }).then(() => { done = true; });
      await new Promise((r) => { setTimeout(r, 400); });
      expect(done).toBe(false);
    });
    await deciding;
    expect(done).toBe(true);
  });
});

it('neither a decision nor an exception is recorded while the questions in use have no types, on a question listed before', async () => {
  const p = await open(RULE, { status: 'not_yet' }, 'testing');
  const [item] = await itemsOf(fx, p.id);
  await publishFixtureContent('0.0.3-fixture');
  const items = [{ itemId: item.id, answerNumber: 1 }];
  const actor = { userId: fx.members.owner.userId, role: 'owner' as const };
  const x = { requestId: randomUUID(), items, body: BOXES.body, coverage: BOXES.coverage, covers: BOXES.covers, reference: BOXES.reference, decidedOn: BOXES.decidedOn, lastDay: null, noLastDay: true, evidenceId: null };
  await expect(recordException(ctxFor(fx, 'owner'), actor, { ...x, projectId: p.id } as never, requestDigest(x))).rejects.toMatchObject({ status: 409, code: 'not_offered' });
  await expect(decide(fx, p.id, RULE, 'no_longer_applies')).rejects.toMatchObject({ status: 409, code: 'not_offered' });
  expect(await rows(p.id)).toEqual([]);
});
