import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { effectsOf, type AnswerEffect } from '@/lib/data/answerEffects';
import { decisionHistory } from '@/lib/data/decisions';
import { runningContent } from '@/lib/content/loader';
import { ValidationFailed } from '@/lib/http/errors';
import { isOver } from '@/lib/findings/itemState';
import { withOrg } from '@/lib/data/tenant';
import { resetDb, testDb } from '../helpers/db';
import { useFixtureContent as publishFixtureContent } from '../helpers/content';
import { callRoute, sessionAs } from '../helpers/routeDriver';
import { answer, decide, decideOnFinding, end, gate, itemsOf, stageIs, type Answer } from '../helpers/itemSave';
import { addAcceptedRisk, addProject, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

/**
 * What the question page says that an answer will do, before it is saved (FR-DEC-01, FR-FND-01). It must be what the save then does, so each
 * test compares the two: the same history is built once for each answer, the page's word is read, and the answer is saved.
 */
let fx: OrgFixture;
const [CONCERN, DUTY, RULE, SAFEGUARD, IN_USE, GENERAL, RECORD] = ['Q-PP-04', 'Q-PP-13', 'Q-PP-21', 'Q-IP-21', 'Q-PO-03', 'Q-PP-15', 'Q-PP-02'];
beforeEach(async () => { await resetDb(); await publishFixtureContent('0.0.8-fixture'); fx = await buildOrg(); });

const effects = (p: string, questionId: string) => withOrg(ctxFor(fx, 'viewer'), (tx) => effectsOf(tx, p, runningContent().questions.get(questionId)!, new Date()));
const keyOf = (a: Answer): string => (a.waived === true ? 'waived' : a.result == null ? String(a.status) : `${a.status}:${a.result}`);
/** The question's items on the list, by type. */
const listed = async (p: string, questionId: string) => (await itemsOf(fx, p)).filter((i) => i.questionId === questionId && !isOver(i.state.state));

/** Saves the answer; where the server asks about a decision that stands, says what it asked, and saves again with the reply that leaves the decision standing. */
async function save(p: string, questionId: string, a: Answer, says: AnswerEffect): Promise<'worse' | 'covers' | undefined> {
  try { await answer(fx, p, questionId, a); return undefined; } catch (e) {
    if (!(e instanceof ValidationFailed)) throw e;
    const [f] = e.extra?.fields as Array<{ field: string; message: string }>;
    expect(f.field).toBe('standing');
    const asked = f.message.includes('worse') ? 'worse' : 'covers';
    const standing = says.standing;
    if (standing === undefined) throw new Error('the page did not say which decision it asks about');
    await answer(fx, p, questionId, a, { extra: { standing: { decisionId: standing, reply: asked === 'worse' ? 'no' : 'yes' } } });
    return asked;
  }
}

const EXAMINATION: Answer[] = [
  { status: 'done' }, { status: 'done', result: 'none' }, { status: 'done', result: 'concern' }, { status: 'done', result: 'too_little' },
  { status: 'partly' }, { status: 'partly', result: 'none' }, { status: 'partly', result: 'concern' }, { status: 'not_yet' }, { status: 'not_applicable' },
];
const PLAIN: Answer[] = [{ status: 'done' }, { status: 'partly' }, { status: 'not_yet' }, { status: 'not_applicable' }];
const WAIVABLE: Answer[] = [...PLAIN, { status: 'not_yet', waived: true }];

type History = [string, string, readonly Answer[], (p: string) => Promise<unknown>];
const nothing = async () => undefined;
const HISTORIES: History[] = [
  ['no answer yet', CONCERN, EXAMINATION, nothing],
  ['a check not made', CONCERN, EXAMINATION, (p) => answer(fx, p, CONCERN, { status: 'not_yet' })],
  ['a problem found', CONCERN, EXAMINATION, (p) => answer(fx, p, CONCERN, { status: 'done', result: 'concern' })],
  ['an accepted problem', CONCERN, EXAMINATION, async (p) => { await answer(fx, p, CONCERN, { status: 'done', result: 'concern' }); await decide(fx, p, CONCERN, 'accepted'); }],
  ['an accepted problem whose acceptance was ended', CONCERN, EXAMINATION, async (p) => {
    await answer(fx, p, CONCERN, { status: 'done', result: 'concern' });
    const { value: [d] } = await decide(fx, p, CONCERN, 'accepted');
    await end(fx, p, d.id);
  }],
  ['a problem that no longer applies', CONCERN, EXAMINATION, async (p) => { await answer(fx, p, CONCERN, { status: 'partly', result: 'concern' }); await decide(fx, p, CONCERN, 'no_longer_applies'); }],
  ['decided not to examine', CONCERN, EXAMINATION, async (p) => { await stageIs(fx, p, 'development'); await answer(fx, p, CONCERN, { status: 'not_yet' }); await decide(fx, p, CONCERN, 'not_examining'); }],
  ['a settled question', CONCERN, EXAMINATION, async (p) => { await answer(fx, p, CONCERN, { status: 'not_yet' }); await answer(fx, p, CONCERN, { status: 'done', result: 'none' }); }],
  ['a question settled twice', CONCERN, EXAMINATION, async (p) => { for (const a of ['not_yet', 'done', 'not_yet', 'done'] as const) await answer(fx, p, CONCERN, { status: a, result: a === 'done' ? 'none' : null }); }],
  ['a problem that no longer applied and was settled since', CONCERN, EXAMINATION, async (p) => {
    await answer(fx, p, CONCERN, { status: 'done', result: 'concern' });
    await decide(fx, p, CONCERN, 'no_longer_applies');
    await answer(fx, p, CONCERN, { status: 'done', result: 'none' });
  }],
  ['a check decided not to be made, then made', CONCERN, EXAMINATION, async (p) => {
    await stageIs(fx, p, 'development');
    await answer(fx, p, CONCERN, { status: 'not_yet' });
    await decide(fx, p, CONCERN, 'not_examining');
    await answer(fx, p, CONCERN, { status: 'done', result: 'none' });
  }],
  ['an accepted safeguard put in place since', SAFEGUARD, PLAIN, async (p) => { await answer(fx, p, SAFEGUARD, { status: 'not_yet' }); await decide(fx, p, SAFEGUARD, 'accepted'); await answer(fx, p, SAFEGUARD, { status: 'done' }); }],
  ['a rule, no answer yet', RULE, PLAIN, nothing],
  ['a rule before its moment', RULE, PLAIN, (p) => stageIs(fx, p, 'concept')],
  ['a rule under an exception', RULE, PLAIN, async (p) => { await answer(fx, p, RULE, { status: 'partly' }); await decide(fx, p, RULE, 'exception'); }],
  ['a rule under an exception recorded with "Not yet"', RULE, PLAIN, async (p) => { await answer(fx, p, RULE, { status: 'not_yet' }); await decide(fx, p, RULE, 'exception'); }],
  ['a rule with an exception for a part', RULE, PLAIN, async (p) => { await answer(fx, p, RULE, { status: 'partly' }); await decide(fx, p, RULE, 'exception', { covers: 'part' }); }],
  ['a waiver, no answer yet', DUTY, WAIVABLE, (p) => gate(fx, p, 'yes')],
  ['a waiver that holds', DUTY, WAIVABLE, async (p) => { await gate(fx, p, 'yes'); await answer(fx, p, DUTY, { status: 'not_yet', waived: true }); }],
  ['a safeguard accepted under "Partly"', SAFEGUARD, PLAIN, async (p) => { await answer(fx, p, SAFEGUARD, { status: 'partly' }); await decide(fx, p, SAFEGUARD, 'accepted'); }],
  ['a safeguard not due yet', IN_USE, PLAIN, async (p) => { await stageIs(fx, p, 'concept'); await answer(fx, p, IN_USE, { status: 'not_yet' }); }],
  ['a question about several things', GENERAL, PLAIN, nothing],
  ['a record', RECORD, PLAIN, nothing],
];

describe('what an answer will do is what its save does', () => {
  it.each(HISTORIES)('%s', async (_name, questionId, answers, before) => {
    for (const a of answers) {
      const p = (await addProject(fx)).id;
      await before(p);
      const was = await listed(p, questionId);
      const says = (await effects(p, questionId))[keyOf(a)];
      expect(says, keyOf(a)).toBeDefined();
      const asked = await save(p, questionId, a, says);
      const now = await listed(p, questionId);
      expect({ key: keyOf(a), asks: says.asks }).toEqual({ key: keyOf(a), asks: asked });
      // One question of a history is on the list in one type at a time, except where a problem and the unfinished check both are: then the problem speaks.
      const shown = now.find((i) => i.type === 'concern') ?? now[0];
      // Whether a waiver takes the question off the list depends on what is typed about it, which only the form knows.
      const state = a.waived === true ? says.state : shown?.state.state ?? null;
      expect({ key: keyOf(a), type: says.type, state: says.state }).toEqual({ key: keyOf(a), type: shown?.type ?? (was.length > 0 ? was[0].type : null), state });
      expect({ key: keyOf(a), raised: says.how === 'raised' }).toEqual({ key: keyOf(a), raised: now.some((i) => !was.some((w) => w.id === i.id)) });
      expect({ key: keyOf(a), settled: says.how === 'settled' }).toEqual({ key: keyOf(a), settled: was.length > 0 && now.length === 0 });
    }
  }, 60_000);

  it('knows every answer that the question offers', async () => {
    const p = (await addProject(fx)).id;
    expect(Object.keys(await effects(p, RULE)).sort()).toEqual(['done', 'not_applicable', 'not_yet', 'partly']);
    expect(Object.keys(await effects(p, DUTY)).sort()).toEqual(['done', 'not_applicable', 'not_yet', 'partly', 'waived']);
    expect(Object.keys(await effects(p, CONCERN))).toEqual(expect.arrayContaining(['done', 'done:none', 'done:concern', 'done:too_little', 'partly', 'partly:concern', 'not_yet', 'not_applicable']));
  });
});

describe('a finding from before findings had types', () => {
  beforeEach(async () => { await resetDb(); await publishFixtureContent('0.0.3-fixture'); fx = await buildOrg(); });
  it('an accepted risk stands under an answer that is no worse, and the page says so', async () => {
    const p = (await addProject(fx)).id;
    await answer(fx, p, SAFEGUARD, { status: 'partly' });
    await addAcceptedRisk(fx, (await testDb.finding.findFirstOrThrow({ where: { projectId: p } })).id, {});
    await publishFixtureContent('0.0.8-fixture');
    const says = await effects(p, SAFEGUARD);
    expect(says.partly).toMatchObject({ how: 'stands', type: null, state: null });
    expect(says.not_yet).toMatchObject({ how: 'raised', type: 'not_in_place' });
    expect((await answer(fx, p, SAFEGUARD, { status: 'partly' })).value.stands).toEqual({ kind: 'accepted', lastDay: null });
    expect(await listed(p, SAFEGUARD)).toEqual([]);
    await answer(fx, p, SAFEGUARD, { status: 'not_yet' });
    expect(await listed(p, SAFEGUARD)).toHaveLength(1);
  });
});

describe('a question that became one of another kind', () => {
  const Q = 'Q-IP-14';
  it('keeps the accepted problem, and says that it goes on the list again as an ordinary question', async () => {
    const p = (await addProject(fx)).id;
    await answer(fx, p, Q, { status: 'partly', result: 'concern' });
    await decide(fx, p, Q, 'accepted');
    await publishFixtureContent('0.0.9-fixture');
    const says = await effects(p, Q);
    expect(says.not_yet).toMatchObject({ how: 'stays', state: 'accepted', type: 'concern', also: { type: 'general', state: { state: 'open' } } });
    const { value } = await answer(fx, p, Q, { status: 'not_yet' });
    expect((await listed(p, Q)).map((i) => [i.type, i.state.state]).sort()).toEqual([['concern', 'accepted'], ['general', 'open']]);
    // The reply names no decision then: "that still stands" would hide the question that opened beside it.
    expect(value.stands).toBeUndefined();
  });
});

describe('what the reply to a save says', () => {
  const SAVE = 'app/api/v1/orgs/[slug]/projects/[id]/decisions/route.ts';
  let p: string;
  beforeEach(async () => { p = (await addProject(fx)).id; });

  it('a decision that still stands under the answer, when the save did not ask about it', async () => {
    await answer(fx, p, SAFEGUARD, { status: 'partly' });
    await decide(fx, p, SAFEGUARD, 'accepted');
    expect((await answer(fx, p, SAFEGUARD, { status: 'partly' })).value.stands).toEqual({ kind: 'accepted', lastDay: '2099-06-30' });
    expect((await answer(fx, p, SAFEGUARD, { status: 'not_yet' })).value.stands).toBeUndefined();
  });

  it('the last day of a risk that was accepted on a finding from before findings had types', async () => {
    await publishFixtureContent('0.0.3-fixture');
    await answer(fx, p, SAFEGUARD, { status: 'partly' });
    await publishFixtureContent('0.0.8-fixture');
    await decideOnFinding(fx, p, (await testDb.finding.findFirstOrThrow({ where: { projectId: p } })).id);
    expect((await effects(p, SAFEGUARD)).partly).toMatchObject({ how: 'stands', until: '2099-06-30' });
    expect((await answer(fx, p, SAFEGUARD, { status: 'partly' })).value.stands).toEqual({ kind: 'accepted', lastDay: '2099-06-30' });
  });

  it('that nothing changed, where the same answer comes with a reply that nobody asked for', async () => {
    const reply = { standing: { decisionId: randomUUID(), reply: 'no' as const } };
    for (const semver of ['0.0.8-fixture', '0.0.3-fixture'] as const) {
      await publishFixtureContent(semver);
      const q = (await addProject(fx)).id;
      await answer(fx, q, SAFEGUARD, { status: 'not_yet' }, { reason: 'The same.' });
      await expect(answer(fx, q, SAFEGUARD, { status: 'not_yet' }, { reason: 'The same.', extra: reply }), semver).rejects.toBeInstanceOf(ValidationFailed);
      expect(await testDb.decisionVersion.count({ where: { projectId: q } })).toBe(1);
    }
  });

  it('nothing after the person has replied about it, nor for an exception that came with the answer', async () => {
    await answer(fx, p, CONCERN, { status: 'done', result: 'concern' });
    const { value: [d] } = await decide(fx, p, CONCERN, 'accepted');
    expect((await answer(fx, p, CONCERN, { status: 'done', result: 'concern' }, { extra: { standing: { decisionId: d.id, reply: 'no' } } })).value).not.toHaveProperty('stands');
    await gate(fx, p, 'yes');
    expect((await answer(fx, p, DUTY, { status: 'not_yet', waived: true })).value).not.toHaveProperty('stands');
  });

  it('the same for a repeat of the request, and the view of the version elsewhere has no such field', async () => {
    await stageIs(fx, p, 'development');
    await answer(fx, p, CONCERN, { status: 'not_yet' });
    await decide(fx, p, CONCERN, 'not_examining');
    sessionAs(fx.members.owner.userId);
    const q = runningContent().questions.get(CONCERN)!;
    const body = {
      requestId: randomUUID(), stage: q.stage, questionId: CONCERN, baseVersionNumber: 1, status: 'not_yet', scopeAnswer: null, optionsInPlace: [], reasonCode: 'ny_planned_later', reason: 'Again.',
      decidedBy: { kind: 'member', userId: fx.members.owner.userId }, declaredDate: '2026-12-20', evidenceIds: [], contentSemver: runningContent().semver,
    };
    for (const status of [201, 200]) {
      const r = await callRoute(SAVE, 'POST', { slug: fx.org.slug, params: { id: p }, body });
      expect(r.status).toBe(status);
      expect(await r.json()).toMatchObject({ versionNumber: 2, stands: { kind: 'not_examining', lastDay: null } });
    }
    expect((await decisionHistory(ctxFor(fx, 'viewer'), p, CONCERN))[0]).not.toHaveProperty('stands');
  });
});
