import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { draftSnapshot, issueDocument, readDocumentSnapshot, readDraftRecord } from '@/lib/data/documents';
import { requestDigest } from '@/lib/data/idempotency';
import { sealStageReview } from '@/lib/data/seals';
import { withOrg } from '@/lib/data/tenant';
import { NOT_RECORDED_AT_ISSUE } from '@/lib/documents/copy';
import { runningContent } from '@/lib/content/loader';
import { loadFieldMapOf } from '@/lib/documents/fieldMaps';
import { resolveFields } from '@/lib/documents/resolve';
import { stageView, type OpenQuestion } from '@/lib/documents/stageView';
import { formatDay } from '@/lib/format/dates';
import { PLATFORM_ZONE } from '@/lib/format/zone';
import type { DocumentType, Stage } from '@/types/record';
import { useFixtureContent as publishFixtureContent } from '../helpers/content';
import { resetDb, testDb } from '../helpers/db';
import { answer, decide, gate, stageIs } from '../helpers/itemSave';
import { historiesOf, Q, type PaperHistory } from '../helpers/paperHistories';
import { addEvidence, addFinding, addMitigationVersion, addProject, addStageReview, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

/** The data card and the model card of stages whose questions stand on the list one by one (FR-DOC-01, FR-DOC-02): no open problem is on neither. */
const words = (id: string): string => runningContent().questions.get(id)!.text;
let fx: OrgFixture;
let p: string;
const owner = () => ({ userId: fx.members.owner.userId, role: 'owner' as const });
const today = () => formatDay(new Date(), PLATFORM_ZONE);
type Card = Record<string, string>;
type CardType = Exclude<DocumentType, 'mitigation_plan'>;
const OWN = { data_card: 'pre-processing', model_card: 'in-processing' } as const;
const WHOLE = { data_card: 'DC-36', model_card: 'MC-34' } as const;
const RISKS = { data_card: 'DC-37', model_card: 'MC-25' } as const;
const textOf = (r: ReturnType<typeof resolveFields>): Card => Object.fromEntries(r.fields.map((f) => [f.fieldId, f.text ?? '']));
async function draft(type: CardType) {
  const record = await withOrg(ctxFor(fx, 'owner'), (tx) => readDraftRecord(tx, p, owner()), { isolationLevel: 'RepeatableRead' });
  const snap = draftSnapshot(record, type, OWN[type]);
  const resolved = resolveFields(loadFieldMapOf(type, snap.chosen.manifest.content.semver), snap, {});
  return { snap, view: stageView(snap.chosen)!, resolved, card: textOf(resolved) };
}
async function seal(stage: Stage) {
  const { id: reviewId } = await addStageReview(fx, p, { stage });
  const b = { requestId: randomUUID(), reviewId };
  const { value } = await sealStageReview(ctxFor(fx, 'owner'), owner(), { ...b, projectId: p }, requestDigest(b));
  return { reviewId, sealId: value.id };
}
async function sealed(type: CardType, s: { reviewId: string; sealId: string }, layout = '0.0.8-fixture') {
  const snap = await withOrg(ctxFor(fx, 'owner'), (tx) => readDocumentSnapshot(tx, { projectId: p, ...s, documentType: type }), { isolationLevel: 'RepeatableRead' });
  const resolved = resolveFields(loadFieldMapOf(type, layout as never), snap, {});
  return { card: textOf(resolved), sealIds: resolved.sealIds, notRecorded: resolved.notRecordedFields };
}
/** The same snapshot with a stage object of its own, so that nothing read of it before is kept. */
const draftOf = <T extends { chosen: object; stages: object; reviewStage: Stage }>(s: T): T => { const chosen = { ...s.chosen }; return { ...s, chosen, stages: { ...s.stages, [s.reviewStage]: chosen } }; };
const printer = (type: CardType, questionId: string) => loadFieldMapOf(type, '0.0.8-fixture').fields.find((f) => f.sources.some((s) => (s.kind === 'record' || s.kind === 'record_option') && s.questionId === questionId))?.fieldId ?? null;
const headOf = (q: Pick<OpenQuestion, 'sentence' | 'questionId'>) => `${q.sentence.replace(/\.$/, '')} (${q.questionId}).`;
const run = (name: string, asked: Parameters<typeof historiesOf>[0] = {}) => {
  const h = historiesOf(asked).find((x) => x.name === name);
  if (h === undefined) throw new Error(name);
  return h.run(fx, p);
};
/** Printed on the data card, and on the model card too. */
const PRINTED = { check: 'Q-PP-09', check2: 'Q-PP-22' } as const;

beforeEach(async () => { await resetDb(); await publishFixtureContent('0.0.8-fixture'); fx = await buildOrg(); p = (await addProject(fx)).id; });

async function walk(h: PaperHistory): Promise<void> {
  await h.run(fx, p);
  const type: CardType = h.stage === 'pre-processing' ? 'data_card' : 'model_card';
  const { card, view, snap } = await draft(type);
  if (h.stage === OWN[type]) {
    const whole = card[WHOLE[type]];
    for (const q of view.questions) {
      const at = printer(type, q.questionId);
      const stands = q.over === null && q.state !== 'later';
      expect([q.questionId, q.type, q.state, whole.includes(headOf(q))]).toEqual([q.questionId, q.type, q.state, stands]);
      if (stands && q.state === 'accepted') { expect(whole).toContain(`See ${RISKS[type]}.`); expect(card[RISKS[type]]).toContain(headOf(q)); }
      // The field with the answer says nothing of a question whose answer was withdrawn, but for a problem or a decision.
      else if (stands && at !== null && (q.found !== null || q.decision !== null || !q.latest.withdrawn)) expect(whole.split('\n').some((l) => l.endsWith(`See ${at}.`))).toBe(true);
      else if (stands) expect(whole.split('\n').some((l) => l.endsWith(`See ${String(at)}.`))).toBe(false);
      // Beside the answer that the card prints, whatever was answered after it.
      if (at !== null && q.over === null && q.found !== null) expect(card[at]).toContain(`The team reported a problem on ${today()}.${q.state === 'open' ? ' It is still open.' : ''}`);
      if (at !== null && q.waiver !== null) expect(card[at]).toMatch(/A waiver was recorded on .* It ended /);
      if (at !== null && q.over === null && q.decision !== null) expect(card[at]).toMatch(/Accepted as a risk until|Under an exception|Under a waiver|decided not to examine this/);
    }
    for (const [id] of view.limits) { const at = printer(type, id); expect(whole).toContain(`${id}: `); if (at !== null) expect(card[at]).toContain('cannot be found out any more'); }
    expect(whole).toContain(`${view.unanswered.now.length} question${view.unanswered.now.length === 1 ? '' : 's'} that should be answered by now ha`);
    for (const f of view.findings.filter((x) => x.source !== 'item' && x.state === 'open')) expect([f.id, /Older open findings|Raised by the team/.test(whole)]).toEqual([f.id, true]);
    for (const f of view.findings.filter((x) => x.source === 'team')) {
      const title = f.sealed.finding.title as string;
      expect([f.state, whole.includes(title)]).toEqual([f.state, f.state === 'open' || f.state === 'accepted' || f.state === 'closed_accepted_risk']);
      expect([f.state, card[RISKS[type]].includes(title)]).toEqual([f.state, f.state === 'accepted' || f.state === 'closed_accepted_risk']);
    }
    // Its own stage's problems stand above, not among those of the other stages.
    expect(whole).not.toContain(`recorded for the ${h.stage} stage`);
  }
  expect(Object.values(card).join('\n')).not.toMatch(/undefined|null|\[object|NaN/);
  // Of every stage: the model card leaves out no open problem of any.
  const model = type === 'model_card' ? card : (await draft('model_card')).card;
  const problems = stageView(snap.stages[h.stage]!)!.questions.filter((q) => q.type === 'concern' && q.state === 'open').length;
  if (h.stage !== 'in-processing') expect([problems, new RegExp(`${problems} open problems? (is|are) recorded for the ${h.stage} stage`).test(model['MC-34'])]).toEqual([problems, problems > 0]);
}
describe('every history, on a question that no card prints', () => { it.each(historiesOf().map((h) => [h.name, h] as const))('%s', (_n, h) => walk(h)); });
describe('every history, on a question that the card prints', () => {
  it.each(historiesOf(PRINTED).filter((h) => h.stage === 'pre-processing').map((h) => [h.name, h] as const))('%s', (_n, h) => walk(h));
});

describe('beside an answer', () => {
  it('a problem that a later answer says nothing of prints whole, once', async () => {
    await run('a problem, then "Not yet"', PRINTED);
    const { card, resolved } = await draft('data_card');
    expect(card['DC-23']).toContain(`The team reported a problem on ${today()}. It is still open. Not checked again since.\nWhat the comparison showed: The team saw a difference that concerns it.`);
    expect(card['DC-23'].split('The team reported a problem on').length).toBe(2);
    expect(card['DC-36']).toContain('The check of Q-PP-09 found a problem (Q-PP-09). Must-have.\nStill open. See DC-23.');
    expect(resolved.notRecordedFields).not.toContain('DC-36');
  });
  it('a problem stands where the answer was withdrawn, and the field still counts as one with a gap', async () => {
    await run('a problem, then the answer withdrawn', { check: 'Q-PP-18' });
    const { card, resolved } = await draft('data_card');
    expect(card['DC-07'].split('\n').slice(0, 2)).toEqual(['No decision is recorded for question Q-PP-18.', `The team reported a problem on ${today()}. It is still open. Not checked again since.`]);
    expect(resolved.notRecordedFields).toContain('DC-07');
  });
  it('a decision prints whole, and can be erased from the card', async () => {
    await run('an exception with a last day');
    const { card, resolved } = await draft('data_card');
    expect(card['DC-26']).toContain('Under an exception until 30 Jun 2099.\nGranted by: Research ethics committee, on 1 Dec 2026');
    expect(resolved.sources).toContainEqual(expect.objectContaining({ sourceTable: 'item_decisions', field: 'texts' }));
    expect(card['DC-36']).toContain('Under an exception until 30 Jun 2099. See DC-26.');
  });
  it('a waiver that ended is told beside the answer that still says a body waived it', async () => {
    await run('a waiver ended by hand');
    const { card } = await draft('data_card');
    expect(card['DC-16']).toMatch(/Status: No, a body waived it[\s\S]*A waiver was recorded on .* It ended on .* This question is not settled\./);
  });
  it('a "Yes" behind a rule says that no record is linked, in place of the line on evidence', async () => {
    await run('a rule, "Yes" with nothing linked');
    const text = (await draft('data_card')).card['DC-26'];
    expect(text).toContain('The team reports this; no record is linked.');
    expect(text).not.toContain('Evidence: none attached');
  });
  it('a question that is asked although the team answered "No" to personal data says why, answered or not', async () => {
    await run('consent asked although the answer is "No"');
    const { card } = await draft('data_card');
    const why = 'The team answered No to the personal data question, and the project form says that personal data is used. The two do not agree, so this question is still asked.';
    expect(card['DC-16']).toContain(`No decision is recorded for question Q-PP-13.\n${why}`);
    expect(card['DC-35']).toContain(why);
    expect(card['DC-26']).not.toContain(why);
    await testDb.projectMetadata.updateMany({ where: { projectId: p }, data: { processesPersonalData: false } });
    expect(Object.values((await draft('data_card')).card).join('\n')).not.toContain('so this question is still asked');
  });
});

describe('what is open in the whole stage', () => {
  it('begins with the facts, goes on in the order of the plan, and ends with what has no answer', async () => {
    await stageIs(fx, p, 'testing');
    await answer(fx, p, 'Q-IP-21', { status: 'not_yet' });
    await answer(fx, p, 'Q-IP-07', { status: 'done', result: 'concern' });
    await answer(fx, p, 'Q-IP-04', { status: 'done', result: 'concern' });
    await answer(fx, p, 'Q-IP-11', { status: 'not_yet' });
    await decide(fx, p, 'Q-IP-11', 'not_examining');
    await answer(fx, p, 'Q-PP-04', { status: 'done', result: 'concern' });
    await addFinding(fx, p, { stage: 'in-processing', source: 'team', riskArea: 'IP-01' });
    const lines = (await draft('model_card')).card['MC-34'].split('\n');
    expect(lines.slice(0, 3)).toEqual(['Development status: Testing, from the project form. The platform did not keep since when.', 'Data collected or received: not stated.', '']);
    const at = (l: string | RegExp) => { const i = lines.findIndex((x) => (typeof l === 'string' ? x === l : l.test(x))); if (i < 0) throw new Error(`no line ${String(l)} in\n${lines.join('\n')}`); return i; };
    const order = [at('Problems found'), at('Not in place'), at('Raised by the team'), at('Decided not to examine'), at(/questions? that should be answered by now ha/), at(/not due yet\.$/), at('1 open problem is recorded for the pre-processing stage. See the mitigation plan of that stage, if one was made.')];
    expect(order).toEqual([...order].sort((a, b) => a - b));
    // Printed on this card: where the rest stands. Printed nowhere on it: the whole of it.
    expect(lines[at(/^\d\. The check of Q-IP-04 found a problem/) + 1]).toBe('Still open. See MC-19.');
    expect(lines[at(/^\d\. The check of Q-IP-07 found a problem/) + 1]).toBe(`The team reported this problem on ${today()}.`);
  });
  it('names the must-have questions that should be answered by now, and accounts for every question without an answer', async () => {
    await stageIs(fx, p, 'testing');
    await answer(fx, p, 'Q-IP-21', { status: 'not_yet' });
    const { card, view } = await draft('model_card');
    const { now, later, noMoment } = view.unanswered;
    const must = now.filter((q) => q.tier === 'must-have');
    expect([now.length > must.length, must.length > 0, noMoment.length > 0]).toEqual([true, true, true]);
    const lines = card['MC-34'].split('\n');
    const at = lines.indexOf('Must-have:');
    expect(lines[at - 1]).toBe(`${now.length} questions that should be answered by now have no answer.`);
    expect(lines.slice(at + 1, at + 1 + must.length)).toEqual(must.map((q) => `${q.id}: ${q.text}`));
    expect(lines[at + 1 + must.length]).toBe(`${noMoment.length} other questions have no answer. The platform sets no time for them.`);
    expect(lines[at + 2 + must.length]).toBe(`${later.length} questions are not due yet.`);
  });
  it('leaves a question whose moment has not come out of the open ones, also where its finding is open', async () => {
    await stageIs(fx, p, 'testing');
    for (const q of ['Q-IP-07', 'Q-IP-11', 'Q-IP-16', 'Q-IP-17', 'Q-IP-18']) await answer(fx, p, q, { status: 'not_yet' });
    const { snap } = await draft('model_card');
    const { items } = snap.chosen.manifest as unknown as { items: Array<{ finding: string; question: string; state: { state: string } }> };
    const pair = items.map((i) => items.filter((x) => x.finding === i.finding)).find((x) => x.length > 1);
    if (pair === undefined) throw new Error('no finding holds two of these questions');
    pair[0].state.state = 'later';
    const whole = resolveFields(loadFieldMapOf('model_card', '0.0.8-fixture'), draftOf(snap), {}).fields.find((f) => f.fieldId === 'MC-34')?.text ?? '';
    expect(whole).toContain(`(${pair[1].question}).`);
    expect(whole).not.toContain(`(${pair[0].question}).`);
  });
  it('names no stage that it prints nothing from', async () => {
    await stageIs(fx, p, 'deployed');
    await answer(fx, p, 'Q-PO-12', { status: 'done', result: 'concern' });
    expect((await draft('data_card')).card['DC-36']).not.toContain('post-processing');
    expect((await draft('model_card')).card['MC-34']).toContain('1 open problem is recorded for the post-processing stage.');
  });
  it('says so where nothing is open and nothing was decided', async () => {
    const { card } = await draft('data_card');
    expect(card['DC-36']).toContain('No open finding is recorded.');
    expect(card['DC-37']).toBe('None');
  });
  it('names the open problems of the other stages where the own one was never sealed', async () => {
    await stageIs(fx, p, 'testing');
    await answer(fx, p, Q.check, { status: 'done', result: 'concern' });
    const { card, sealIds, notRecorded } = await sealed('model_card', await seal('pre-processing'));
    expect(card['MC-34']).toBe(`${NOT_RECORDED_AT_ISSUE}\n1 open problem is recorded for the pre-processing stage. See the mitigation plan of that stage, if one was made.`);
    expect(notRecorded).toContain('MC-34');
    expect(sealIds).toHaveLength(1);
  });
  it('tells what changed after the seal of its own stage, not after the one that was chosen', async () => {
    await stageIs(fx, p, 'testing');
    await answer(fx, p, 'Q-IP-04', { status: 'not_yet' });
    await seal('in-processing');
    await stageIs(fx, p, 'deployed');
    const { card } = await sealed('model_card', await seal('post-processing'));
    expect(card['MC-34']).toContain(`On ${today()}, after the seal, the project form said that the system is in use.`);
  });
});

describe('a card made of an old seal and a new one', () => {
  const oldSealThen = async (old: Stage, next: Stage) => {
    await publishFixtureContent('0.0.3-fixture');
    await stageIs(fx, p, 'testing');
    await answer(fx, p, 'Q-IP-02', { status: 'not_yet' });
    const first = await seal(old);
    await publishFixtureContent('0.0.8-fixture');
    await answer(fx, p, 'Q-IP-04', { status: 'done', result: 'concern' });
    return { first, second: await seal(next) };
  };
  it('has the open problem of its own stage, whichever seal was chosen', async () => {
    const { first } = await oldSealThen('post-processing', 'in-processing');
    const { card } = await sealed('model_card', first);
    expect(card['MC-34']).toContain('The check of Q-IP-04 found a problem (Q-IP-04).');
    expect(card['MC-34']).toContain('This document cannot say whether a check found a problem in the post-processing stage. That stage was last sealed when the platform did not yet list problems separately.');
  });
  it('keeps its list of findings where its own stage has only the old seal', async () => {
    const { second } = await oldSealThen('in-processing', 'post-processing');
    const { card } = await sealed('model_card', second, '0.0.3-fixture');
    expect(card).not.toHaveProperty('MC-34');
    expect(card['MC-23']).toContain('This record shows whether the team reported doing fairness evaluations.');
    expect(card['MC-23']).toMatch(/Q-IP-02/);
  });
});

describe('the results of the fairness evaluations', () => {
  it('gives each named question its answer, its result and the field with the rest, whatever the answer is', async () => {
    await stageIs(fx, p, 'testing');
    await answer(fx, p, 'Q-IP-04', { status: 'done', result: 'concern' });
    await answer(fx, p, 'Q-IP-04', { status: 'not_yet' });
    await answer(fx, p, 'Q-IP-06', { status: 'done', result: 'none' });
    const { card, resolved } = await draft('model_card');
    const blocks = card['MC-23'].split('\n\n');
    expect(blocks[0]).toBe('What the team reported from its fairness evaluations, one question at a time.');
    expect(blocks[1]).toMatch(new RegExp(`^Q-IP-04: .*\\?\\nAnswer: "Not yet", on ${today()}\\. The team reported a problem on ${today()}\\. It is still open\\. Not checked again since\\. See MC-19\\.$`));
    expect(blocks[2]).toMatch(/^Q-IP-06: .*\nAnswer: "Done", on .*\. What the comparison showed: The team saw no difference that concerns it\. See MC-20\.$/);
    expect(blocks[3]).toMatch(/^Q-IP-15: .*\nNo decision is recorded for question Q-IP-15\.$/);
    expect(resolved.notRecordedFields).toContain('MC-23');
    await answer(fx, p, 'Q-IP-15', { status: 'done' });
    const last = await draft('model_card');
    expect(last.card['MC-23']).toMatch(/What the comparison showed: Not recorded\. See MC-19\.$/);
    // A check with no result is a gap, although every question has an answer.
    expect(last.resolved.notRecordedFields).toContain('MC-23');
  });
  it('is one gap where nothing of the stage is recorded', async () => { expect((await draft('model_card')).card['MC-23']).toBe('Not recorded yet'); });
});

describe('the work that is done on the findings of the stage', () => {
  it('says who confirmed it and where each question stands since', async () => {
    await stageIs(fx, p, 'testing');
    await answer(fx, p, 'Q-IP-04', { status: 'done', result: 'concern' });
    const { areaFindingId } = await testDb.findingLine.findFirstOrThrow({ where: { projectId: p, questionId: 'Q-IP-04' } });
    const done = async () => ({ status: 'done' as const, owner: 'assessor' as const, dueDate: '2026-12-20', evidenceIds: [(await addEvidence(fx, p, { kind: 'file' })).id] });
    await addMitigationVersion(fx, areaFindingId, { ...await done(), heldBy: 'The hospital' });
    const byHand = await addFinding(fx, p, { stage: 'in-processing', source: 'team', riskArea: 'IP-01' });
    await addMitigationVersion(fx, byHand.id, await done());
    const text = (await draft('model_card')).card['MC-24'];
    expect(text).toContain(`Depends on: The hospital\nNot confirmed by a second person.\nQ-IP-04, "${words('Q-IP-04')}": no new check since, so the problem is still open.`);
    expect(text).toMatch(/Not confirmed by a second person\.\nThe finding it was for: [A-Z][^.\n]+\.$/);
  });
});

it('both cards can be issued and stored', async () => {
  await stageIs(fx, p, 'testing');
  await gate(fx, p, 'yes');
  await run('an accepted problem', PRINTED);
  await answer(fx, p, 'Q-IP-04', { status: 'done', result: 'concern' });
  const [pre, inn] = [await seal('pre-processing'), await seal('in-processing')];
  for (const [documentType, s] of [['data_card', pre], ['model_card', inn]] as const) {
    const b = { requestId: randomUUID(), sealId: s.sealId, documentType, typedFields: {} };
    const { value } = await issueDocument(ctxFor(fx, 'owner'), owner(), { ...b, projectId: p, reviewId: s.reviewId }, requestDigest({ path: { id: p, reviewId: s.reviewId }, body: b }));
    const text = (await testDb.issuedDocument.findUniqueOrThrow({ where: { id: value.id } })).plainText!;
    expect(text).toContain(documentType === 'data_card' ? 'Accepted as a risk until 30 Jun 2099.' : 'The check of Q-IP-04 found a problem (Q-IP-04).');
  }
});
