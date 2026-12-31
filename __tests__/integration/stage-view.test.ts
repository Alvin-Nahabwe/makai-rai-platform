import { createHash, randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { wordsOf } from '@/lib/documents/open/block';
import { draftSnapshot, readDocumentSnapshot, readDraftRecord } from '@/lib/data/documents';
import { listFindings } from '@/lib/data/findings';
import { itemsAndLog } from '@/lib/data/itemPage';
import { sealStageReview } from '@/lib/data/seals';
import { withOrg } from '@/lib/data/tenant';
import { stageView, type OpenQuestion, type StageView } from '@/lib/documents/stageView';
import { loadStagePage } from '@/lib/question/stagePage';
import type { Stage } from '@/types/record';
import { useFixtureContent as publishFixtureContent } from '../helpers/content';
import { resetDb, testDb } from '../helpers/db';
import { answer, decide, gate, stageIs } from '../helpers/itemSave';
import { HISTORIES, Q } from '../helpers/paperHistories';
import { addFindingEvent, addProject, addStageReview, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

/**
 * What every document reads of a stage's open questions and decisions (FR-DOC-01, FR-DOC-05). It must be what the pages show of the same rows, so
 * each history is read three ways: from a draft, from a seal taken at the same moment, and through the pages' own loaders.
 */
let fx: OrgFixture;
let p: string;
const owner = () => ({ userId: fx.members.owner.userId, role: 'owner' as const });
const has = (v: StageView | null): StageView => { if (v === null) throw new Error('the stage has no open items'); return v; };
const fromDraft = async (stage: Stage) => has(stageView(draftSnapshot(await withOrg(ctxFor(fx, 'owner'), (tx) => readDraftRecord(tx, p, owner()), { isolationLevel: 'RepeatableRead' }), 'mitigation_plan', stage).chosen));
const fromSeal = async (stage: Stage) => {
  const { id: reviewId } = await addStageReview(fx, p, { stage });
  const { value } = await sealStageReview(ctxFor(fx, 'owner'), owner(), { requestId: randomUUID(), projectId: p, reviewId }, createHash('sha256').update(randomUUID()).digest('hex'));
  return has(stageView((await withOrg(ctxFor(fx, 'owner'), (tx) => readDocumentSnapshot(tx, { projectId: p, reviewId, sealId: value.id, documentType: 'mitigation_plan' }), { isolationLevel: 'RepeatableRead' })).chosen));
};
const run = async (name: string) => { const h = HISTORIES.find((x) => x.name === name); if (h === undefined) throw new Error(`no history "${name}"`); await h.run(fx, p); return fromDraft(h.stage); };
const one = (v: StageView, questionId: string, type?: string): OpenQuestion => {
  const found = v.questions.filter((q) => q.questionId === questionId && (type === undefined || q.type === type));
  if (found.length !== 1) throw new Error(`${found.length} open questions of ${questionId}`);
  return found[0];
};

beforeEach(async () => { await resetDb(); await publishFixtureContent('0.0.8-fixture'); fx = await buildOrg(); p = (await addProject(fx)).id; });

describe('every history reads the same from a draft, from a seal and on the pages', () => {
  it.each(HISTORIES.map((h) => [h.name, h] as const))('%s', async (_name, h) => {
    await h.run(fx, p);
    const view = await fromDraft(h.stage);
    const archived = (await testDb.project.findUniqueOrThrow({ where: { id: p } })).archivedAt !== null;
    if (!archived) expect({ ...await fromSeal(h.stage), at: view.at, daysAsOf: view.daysAsOf }).toEqual(view);

    const findings = (await listFindings(ctxFor(fx, 'viewer'), p)).filter((f) => f.stage === h.stage);
    expect(view.findings.map((f) => [f.id, f.state]).sort()).toEqual(findings.map((f) => [f.id, f.state]).sort());
    const pages = await withOrg(ctxFor(fx, 'viewer'), async (tx) => {
      const out = [];
      for (const f of findings) if (f.source === 'item') out.push(...(await itemsAndLog(tx, p, f.id)).items.map((i) => ({ ...i, sentence: f.items!.list.find((x) => x.id === i.id)!.sentence })));
      return out;
    });
    expect(view.questions.map((q) => q.id).sort()).toEqual(pages.map((i) => i.id).sort());
    for (const i of pages) {
      const q = view.questions.find((x) => x.id === i.id)!;
      expect(q).toMatchObject({ questionId: i.questionId, state: i.state, ruleBehind: i.ruleBehind, due: i.due });
      // The page calls a question that is over by its own words, and a found problem always by its sentence, as the documents do.
      expect(i.sentence).toBe(q.over !== null && q.type !== 'concern' ? wordsOf(q) : q.sentence);
      expect(q.raised).toMatchObject({ number: i.raised.number, at: i.raised.at, word: i.raised.word });
      expect(q.latest.withdrawn ? null : { number: q.latest.number, at: q.latest.at, word: q.latest.word }).toEqual(i.latest === null ? null : { number: i.latest.number, at: i.latest.at, word: i.latest.word });
      expect(q.found === null ? null : { first: q.found.first.at, last: q.found.last.at }).toEqual(i.found);
      expect([q.unfinished, q.since]).toEqual([i.unfinished, i.state === 'settled' || i.state === 'ended' || i.state === 'withdrawn' ? q.since : i.dueSince]);
      expect([q.decision, q.part]).toEqual([i.state === 'ended' ? null : i.decision, i.beside]);
      expect(q.ended === null ? null : [q.ended.decision.id, q.ended.on]).toEqual(i.ended === null ? null : [i.ended.decision.id, i.ended.how === 'last_day' ? q.ended?.on : i.ended.on]);
    }
    for (const f of findings) {
      const whole = view.findings.find((x) => x.id === f.id)!.acceptance;
      if (f.acceptance?.until != null) expect(whole).toMatchObject({ kind: 'decision', end: null, decision: { lastDay: f.acceptance.until } });
      if (f.acceptance?.endedAlone != null) expect(whole).toMatchObject({ kind: 'decision', end: { how: f.acceptance.endedAlone.how, at: f.acceptance.endedAlone.at } });
    }

    const page = (await loadStagePage(ctxFor(fx, 'viewer'), fx.members.viewer.userId, p, h.stage))!;
    const onList = new Set(view.questions.filter((q) => q.over === null).map((q) => q.questionId));
    // The pages still follow the "No" to the personal data question where the form contradicts it.
    if (h.name !== 'consent asked although the answer is "No"') {
      expect(view.unanswered.now.map((q) => q.id).sort()).toEqual([...page.mustHaves, ...page.alsoDue!].map((q) => q.questionId).filter((q) => !onList.has(q)).sort());
      expect(view.toConfirm.map((c) => [c.questionId, c.why])).toEqual(page.toConfirm!.map((c) => [c.questionId, c.why]));
    }
    const all = [...view.unanswered.now, ...view.unanswered.later, ...view.unanswered.noMoment].map((q) => q.id);
    expect(new Set(all).size).toBe(all.length);
    expect(all.filter((q) => onList.has(q))).toEqual([]);
  });
});

describe('why a question is closed', () => {
  it.each<[string, string, string | undefined, string]>([
    ['a problem, then a clean check', Q.check, 'concern', 'settled'], ['a rule, "Yes" with nothing linked', Q.rule, undefined, 'settled'],
    ['a general question, not finished and then "Yes"', Q.general, undefined, 'settled'], ['"Not yet", then a problem', Q.check, 'unknown', 'found'],
    ['a problem that is said not to apply', Q.check, 'concern', 'not_applicable'], ['consent not asked any more', Q.gated, undefined, 'personal_data'],
    ['answered in another form', Q.inUse, undefined, 'other_form'], ['"Not yet", withdrawn', Q.check, undefined, 'withdrawn'],
    ['something not done any more', Q.check, undefined, 'no_longer'], ['something listed by mistake', Q.general, undefined, 'by_mistake'],
  ])('%s', async (name, questionId, type, why) => {
    const q = one(await run(name), questionId, type);
    expect(q.over?.why).toBe(why);
  });
  it('is never "settled" where nobody cleared it, and a withdrawn answer names what was said since', async () => {
    const v = await run('"Not yet", withdrawn, then a problem');
    const gone = one(v, Q.check, 'unknown').over!;
    expect(gone).toMatchObject({ why: 'withdrawn', since: { number: 3, result: 'concern' } });
    expect(one(v, Q.check, 'concern')).toMatchObject({ state: 'open', over: null });
  });
});

describe('a problem that stands', () => {
  it.each<[string, { unchecked: boolean; unfinished: boolean; noResult: boolean; last: number }]>([
    ['a problem found', { unchecked: false, unfinished: false, noResult: false, last: 1 }],
    ['a problem, then "Not yet"', { unchecked: true, unfinished: false, noResult: false, last: 1 }],
    ['a problem, then "Yes" with no result', { unchecked: true, unfinished: false, noResult: true, last: 1 }],
    ['a problem, then too little information', { unchecked: false, unfinished: false, noResult: false, last: 1 }],
    ['a problem, too little information, then "Not yet"', { unchecked: false, unfinished: false, noResult: false, last: 1 }],
    ['a problem, found again in a check that is not finished', { unchecked: false, unfinished: true, noResult: false, last: 2 }],
    ['a problem, then "Partly" with no result', { unchecked: true, unfinished: false, noResult: false, last: 1 }],
    ['a problem, then the answer withdrawn', { unchecked: true, unfinished: false, noResult: false, last: 1 }],
  ])('%s: what was said after it', async (name, { last, ...is }) => {
    const q = one(await run(name), Q.check, 'concern');
    expect(q).toMatchObject({ state: 'open', ...is });
    expect([q.found!.first.number, q.found!.last.number]).toEqual([1, last]);
  });
});

it('says nothing of a later check under a problem that a clean check closed', async () => {
  const q = one(await run('a problem, a clean check, then "Not yet"'), Q.check, 'concern');
  expect(q).toMatchObject({ state: 'settled', unchecked: false, latest: { number: 3 } });
});

describe('a decision that does not count any more', () => {
  it.each<[string, string, string]>([
    ['an accepted problem past its last day', Q.check, 'last_day'], ['an accepted problem that became worse', Q.check, 'worse'], ['an accepted problem, ended by hand', Q.check, 'person'],
    ['the project\'s own risk, and then in use', Q.check, 'first_use'], ['not to be examined, and the stage was emptied', Q.check, 'no_stage'],
    ['an exception that does not cover everything', Q.rule, 'not_all'], ['a waiver ended by hand', Q.duty, 'person'], ['a waiver, then "Not yet"', Q.duty, 'answer'],
  ])('%s', async (name, questionId, how) => { expect(one(await run(name), questionId).ended?.how).toBe(how); });
  it('a waiver that ended is named in every state of the question, and only such a one', async () => {
    const names = ['a waiver ended by hand', 'a waiver past its last day', 'a waiver, then "Not yet"', 'a waiver, then "Yes"', 'a waiver with a letter', 'an exception that does not cover everything'];
    const seen: Record<string, string | null> = {};
    for (const name of names) { p = (await addProject(fx)).id; const v = await run(name); seen[name] = v.questions[0].waiver === null ? null : v.questions[0].state; }
    expect(seen).toEqual({ [names[0]]: 'open', [names[1]]: 'open', [names[2]]: 'open', [names[3]]: 'settled', [names[4]]: null, [names[5]]: null });
  });
});

describe('what cannot be found out', () => {
  it('stands beside an open question, and for a question that is never on the list, until a full answer', async () => {
    const v = await run('something that cannot be found out');
    expect(one(v, Q.check).limit?.kind).toBe('cannot_establish');
    expect([...v.limits.keys()]).toEqual([Q.check]);
    p = (await addProject(fx)).id;
    expect([...(await run('the same about a record')).limits.keys()]).toEqual([Q.record]);
    p = (await addProject(fx)).id;
    expect((await run('the same, and then a full answer')).limits.size).toBe(0);
  });
  it('a record that something cannot be found out counts for nothing while its question does not apply, and stands again after', async () => {
    await gate(fx, p, 'yes');
    await decide(fx, p, 'Q-PP-13', 'cannot_establish');
    const views = async () => [await fromDraft('pre-processing'), await fromSeal('pre-processing')].map((v) => [...v.limits.keys()]);
    expect(await views()).toEqual([['Q-PP-13'], ['Q-PP-13']]);
    await gate(fx, p, 'no');
    expect(await views()).toEqual([[], []]);
    await gate(fx, p, 'yes');
    expect(await views()).toEqual([['Q-PP-13'], ['Q-PP-13']]);
  });
});

describe('a whole finding', () => {
  const of = async (name: string, source: string) => (await run(name)).findings.find((f) => f.source === source)!;
  it('raised by hand: accepted, past its last day, and not counting while the form gives no stage', async () => {
    expect(await of('raised by the team, accepted', 'team')).toMatchObject({ state: 'accepted', acceptance: { kind: 'decision', end: null } });
    p = (await addProject(fx)).id;
    expect(await of('raised by the team, accepted past its last day', 'team')).toMatchObject({ state: 'open', acceptance: { end: { how: 'last_day' } } });
    p = (await addProject(fx)).id;
    expect(await of('raised by the team, accepted for the project itself, and the stage was emptied', 'team')).toMatchObject({ state: 'open', acceptance: { end: { how: 'no_stage' } } });
  });
  it('from before the release: its acceptance stands, was undone by opening it again, or gave way to a newer one', async () => {
    expect(await of('older, accepted with no day', 'area')).toMatchObject({ state: 'closed_accepted_risk', acceptance: { kind: 'older', end: null }, moved: [], short: [Q.check, Q.check2] });
    p = (await addProject(fx)).id;
    expect(await of('older, accepted and opened again', 'area')).toMatchObject({ state: 'open', acceptance: { kind: 'older', end: { how: 'reopened' } } });
    p = (await addProject(fx)).id;
    expect(await of('older, accepted and accepted again', 'area')).toMatchObject({ state: 'accepted', acceptance: { kind: 'decision', end: null } });
  });
  it('names the first of two causes that undid an acceptance', async () => {
    await run('raised by the team, accepted past its last day');
    const f = await testDb.finding.findFirstOrThrow({ where: { projectId: p } });
    await addFindingEvent(fx, f.id, { kind: 'withdrawn' });
    expect((await fromDraft('pre-processing')).findings[0]).toMatchObject({ state: 'withdrawn', acceptance: { end: { how: 'last_day' } } });
  });
  it('names the questions that stand on newer findings, and those that are still short on it', async () => {
    const f = await of('older, accepted, one question on a newer finding', 'area');
    expect(f.moved.map((m) => m.question)).toEqual([Q.check]);
    expect(f.short).toEqual([Q.check2]);
  });
});

describe('what the project\'s form said', () => {
  it('names the stage, who said it, and that it was set back', async () => {
    await stageIs(fx, p, 'testing'); await stageIs(fx, p, 'development');
    const { project } = await fromDraft('pre-processing');
    expect(project).toMatchObject({ stage: { value: 'development' }, setBackFrom: 'testing', dataCollectionStarted: null, archivedAt: null });
    await stageIs(fx, p, 'testing');
    expect((await fromDraft('pre-processing')).project.setBackFrom).toBeNull();
  });
  it('leaves out the day a question became due where the record holds only the latest word on data collection', async () => {
    await stageIs(fx, p, 'concept');
    await answer(fx, p, Q.rule, { status: 'not_yet' });
    const started = (dataCollectionStarted: boolean) => testDb.projectMetadata.updateMany({ where: { projectId: p }, data: { dataCollectionStarted } });
    await started(true);
    expect(one(await fromDraft('pre-processing'), Q.rule).since).toMatchObject({ because: 'data' });
    await started(false); await started(true);
    expect(one(await fromDraft('pre-processing'), Q.rule)).toMatchObject({ state: 'open', since: null });
  });
  it('gives no such day while a question is not due, also where it was due before', async () => {
    await stageIs(fx, p, 'concept');
    await answer(fx, p, Q.beforeUse, { status: 'not_yet' });
    await stageIs(fx, p, null); await stageIs(fx, p, 'testing');
    expect(one(await fromDraft('in-processing'), Q.beforeUse).since).not.toBeNull();
    await stageIs(fx, p, 'concept');
    expect(one(await fromDraft('in-processing'), Q.beforeUse)).toMatchObject({ state: 'later', since: null });
  });
  it('says that the form and the answer about personal data disagree, and only then', async () => {
    expect((await run('consent asked although the answer is "No"')).project.disputedNo).toBe(true);
    p = (await addProject(fx)).id;
    expect((await run('consent not asked any more')).project.disputedNo).toBe(false);
  });
});

describe('a stage of the first two formats', () => {
  it('has no such view', async () => {
    await publishFixtureContent('0.0.3-fixture');
    await answer(fx, p, Q.check, { status: 'not_yet' });
    const record = await withOrg(ctxFor(fx, 'owner'), (tx) => readDraftRecord(tx, p, owner()), { isolationLevel: 'RepeatableRead' });
    expect(stageView(draftSnapshot(record, 'mitigation_plan', 'pre-processing').chosen)).toBeNull();
  });
});

it('sorts the questions with no answer by whether their moment has come, and names those with no set moment apart', async () => {
  await stageIs(fx, p, 'development');
  const dues = (qs: StageView['unanswered']['now']) => [...new Set(qs.map((q) => q.due ?? 'none'))].sort();
  const at = async (stage: Stage) => { const u = (await fromDraft(stage)).unanswered; return [dues(u.now), dues(u.later), dues(u.noMoment)]; };
  // A must-have with no set moment is asked for from the start of its stage.
  expect(await at('pre-processing')).toEqual([['before_data', 'none'], [], ['none']]);
  expect((await fromDraft('pre-processing')).unanswered.now.filter((q) => q.due === undefined).map((q) => q.tier)).not.toContain('good-practice');
  expect((await at('in-processing')).slice(1)).toEqual([['before_use'], ['none']]);
  expect((await at('post-processing')).slice(1)).toEqual([['in_use'], ['none']]);
});

it('orders the open questions by what is the matter, then must-haves first', async () => {
  await stageIs(fx, p, 'testing');
  await answer(fx, p, Q.check, { status: 'done', result: 'concern' });
  await answer(fx, p, Q.general, { status: 'partly' });
  await answer(fx, p, Q.check2, { status: 'done', result: 'concern' });
  await decide(fx, p, Q.check, 'accepted');
  const v = await fromDraft('pre-processing');
  expect(v.questions.map((q) => q.questionId)).toEqual([Q.check2, Q.check, Q.general]);
});
