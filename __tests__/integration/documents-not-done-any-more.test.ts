import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Identity } from '@/lib/auth/identity';
import { runningContent } from '@/lib/content/loader';
import { documentStatuses } from '@/lib/data/documentStatus';
import { draftSnapshot, issueDocument, listDocuments, readDraftRecord } from '@/lib/data/documents';
import { requestDigest } from '@/lib/data/idempotency';
import { sealStageReview } from '@/lib/data/seals';
import { withOrg } from '@/lib/data/tenant';
import { erasureDates } from '@/lib/data/views';
import { loadFieldMapOf } from '@/lib/documents/fieldMaps';
import { summaryPage } from '@/lib/documents/render/summaryPage';
import { resolveFields } from '@/lib/documents/resolve';
import { buildWorkingReportSummary } from '@/lib/documents/workingReport';
import { answerLabel } from '@/lib/question/answerWords';
import { loadQuestionPanel } from '@/lib/question/panel';
import type { DocumentType, Stage } from '@/types/record';
import { resetDb, testDb } from '../helpers/db';
import { useFixtureContent as publishFixtureContent } from '../helpers/content';
import { answer, decide, stageIs } from '../helpers/itemSave';
import { addProject, addStageReview, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';
import { withTriggersDisabled } from '../helpers/triggers';

/**
 * FR-DOC-01, FR-DOC-09, FR-FND-05: the team said that a question no longer applies, or that it was listed by mistake. Wherever its answer is
 * printed or shown, that stands beside it, until the team answers the question again.
 */
const PRE = 'pre-processing' as const;
/** The data card prints it in DC-23, and the model card in MC-15. */
const Q = 'Q-PP-09';
const STOPPED = 'The team says that the project stopped doing what this question is about.';
const MISTAKE = 'Listed by mistake, recorded on ';
let fx: OrgFixture;
let p: string;
const owner = () => ({ userId: fx.members.owner.userId, role: 'owner' as const });
const leave = (code: 'not_done_any_more' | 'recorded_by_mistake', questionId = Q) => decide(fx, p, questionId, 'no_longer_applies', { code });
async function printed() {
  const record = await withOrg(ctxFor(fx, 'owner'), (tx) => readDraftRecord(tx, p, owner()), { isolationLevel: 'RepeatableRead' });
  const of = (type: DocumentType) => {
    const snap = draftSnapshot(record, type, PRE);
    const r = resolveFields(loadFieldMapOf(type, snap.chosen.manifest.content.semver), snap, {});
    return { fields: Object.fromEntries(r.fields.map((f) => [f.fieldId, f.text ?? ''])) as Record<string, string>, sources: r.sources.map((s) => `${s.sourceTable} ${s.field}`) };
  };
  return { plan: of('mitigation_plan').fields, data: of('data_card'), model: of('model_card').fields, page: buildWorkingReportSummary(record, runningContent()) };
}
const standing = async (by: 'owner' | 'viewer' = 'viewer') => (await loadQuestionPanel(ctxFor(fx, by), { userId: fx.members[by].userId } as Identity, { projectId: p, stage: PRE, questionId: Q })).standing;

beforeEach(async () => { await resetDb(); await publishFixtureContent('0.0.8-fixture'); fx = await buildOrg(); p = (await addProject(fx)).id; await stageIs(fx, p, 'testing'); });

describe('an answer that a card prints', () => {
  it.each([['not_done_any_more', STOPPED], ['recorded_by_mistake', MISTAKE]] as const)('has the decision beside it (%s), with a text that can be erased', async (code, words) => {
    await answer(fx, p, Q, { status: 'done', result: 'concern' });
    await leave(code);
    const { data, model } = await printed();
    for (const text of [data.fields['DC-23'], model['MC-15']]) expect(text).toContain(words);
    expect(data.sources).toContain('item_decisions texts');
  });
  it('has it no more once the team answers again', async () => {
    await answer(fx, p, Q, { status: 'done', result: 'concern' });
    await leave('not_done_any_more');
    await answer(fx, p, Q, { status: 'not_yet' });
    expect((await printed()).data.fields['DC-23']).not.toContain(STOPPED);
  });
});

describe('a question that no longer applied and was answered again', () => {
  it.each([[{ status: 'not_yet' }], [{ status: 'partly' }], [{ status: 'done', result: 'none' }]] as const)('is among those that do not apply on neither the plan nor page 1 (%j)', async (again) => {
    await answer(fx, p, Q, { status: 'done', result: 'concern' });
    await leave('not_done_any_more');
    const before = await printed();
    expect([before.plan['MP-08'].includes(Q), before.page.doesNotApply.map((r) => r.questionId)]).toEqual([true, [Q]]);
    await answer(fx, p, Q, again);
    const { plan, page } = await printed();
    expect([(plan['MP-08'] ?? '').includes(Q), page.doesNotApply]).toEqual([false, []]);
    // The problem was reported once, and the plan keeps what became of it with the closed findings.
    expect(plan['MP-05']).toContain(`${Q}: `);
    expect(plan['MP-05']).toContain('result' in again ? 'had reported a problem on ' : STOPPED);
  });
});

it('page 1 says beside the answer that its question was listed by mistake', async () => {
  await answer(fx, p, Q, { status: 'done', result: 'concern' });
  expect((await printed()).page.inPlace.find((r) => r.questionId === Q)?.notes).toBeUndefined();
  await leave('recorded_by_mistake');
  const row = (await printed()).page.inPlace.find((r) => r.questionId === Q);
  expect(row?.notes?.[0]).toContain(MISTAKE);
  // The screen and the PDF print one list of blocks: the paper says it too.
  expect(summaryPage((await printed()).page, { organisationName: 'O', projectName: 'P' }).plainText).toContain(row!.notes!.join('\n'));
  await answer(fx, p, Q, { status: 'done', result: 'none' });
  expect((await printed()).page.inPlace.find((r) => r.questionId === Q)?.notes).toBeUndefined();
});

it.each([['not_done_any_more'], ['recorded_by_mistake']] as const)('the closed question of the plan names the answer given since (%s)', async (code) => {
  await answer(fx, p, Q, { status: 'done', result: 'concern' });
  await leave(code);
  const since = `The team answered "${answerLabel(runningContent().questions.get(Q)!, 'not_yet')}" on `;
  const closed = async () => (await printed()).plan['MP-05'].split('\n');
  expect((await closed()).some((l) => l.startsWith(since))).toBe(false);
  await answer(fx, p, Q, { status: 'not_yet' });
  expect((await closed()).some((l) => l.startsWith(since) && l.endsWith(', so the earlier decision does not count any more.'))).toBe(true);
});

it.each([['not_done_any_more', false], ['not_done_any_more', true], ['recorded_by_mistake', false], ['recorded_by_mistake', true]] as const)('the closed question of the plan names a withdrawal of the answer since (%s, answered in between: %s)', async (code, between) => {
  await answer(fx, p, Q, { status: 'done', result: 'concern' });
  await leave(code);
  if (between) await answer(fx, p, Q, { status: 'not_yet' });
  await answer(fx, p, Q, { status: 'withdrawn' });
  const { plan, data, model } = await printed();
  expect(plan['MP-05']).toContain('The answer was withdrawn on ');
  expect([data.fields['DC-23'], model['MC-15']].filter((t) => t === undefined)).toEqual([]);
});

it('an answer with too little information, on a question that is not due, is not work recorded as done', async () => {
  await stageIs(fx, p, 'concept');
  await answer(fx, p, 'Q-IP-04', { status: 'done', result: 'too_little' });
  const { page } = await printed();
  expect(page.notDue).toBeGreaterThan(0);
  expect(page.inPlace.map((r) => r.questionId)).not.toContain('Q-IP-04');
});

describe('the page of the question', () => {
  it.each([['not_done_any_more'], ['recorded_by_mistake']] as const)('says for every reader what was decided (%s), until it is answered again', async (code) => {
    await answer(fx, p, Q, { status: 'done', result: 'concern' });
    await leave(code);
    for (const by of ['viewer', 'owner'] as const) expect(await standing(by)).toMatchObject({ state: 'ended', decision: { kind: 'no_longer_applies', code }, beside: null, ended: null });
    await answer(fx, p, Q, { status: 'done', result: 'none' });
    expect(await standing()).toBeNull();
  });
  it('says nothing of it once the answer is withdrawn', async () => {
    await answer(fx, p, Q, { status: 'done', result: 'concern' });
    await leave('not_done_any_more');
    await answer(fx, p, Q, { status: 'withdrawn' });
    expect(await standing()).toBeNull();
  });
  it('says the last of two such decisions, with an answer between them', async () => {
    await answer(fx, p, Q, { status: 'done', result: 'concern' });
    await leave('not_done_any_more');
    await answer(fx, p, Q, { status: 'not_yet' });
    await leave('recorded_by_mistake');
    expect(await standing()).toMatchObject({ state: 'ended', decision: { code: 'recorded_by_mistake' } });
  });
});

it('a text of an answer\'s boxes that was erased just after midnight here has that day, and an older kind of text the UTC day that documents printed', async () => {
  const at = '2026-12-30T22:30:00.000Z';
  // The database gives each row its own time.
  await withTriggersDisabled('tombstones', () => testDb.tombstone.createMany({ data: ['partTexts', 'reason'].map((field) => ({ orgId: fx.org.id, targetTable: 'decision_versions', targetId: 'an-answer', field, at, erasureCode: 'user_request', instructionReference: 'R-1' })) }));
  const dates = await withOrg(ctxFor(fx, 'owner'), (tx) => erasureDates(tx, 'decision_versions', ['an-answer']));
  expect(Object.fromEntries(dates.get('an-answer') ?? [])).toEqual({ partTexts: '2026-12-31', reason: '2026-12-30' });
});

it.each([[Q], ['Q-IP-04']])('an issued card of two sealed stages is out of date once a question of either no longer applies (%s)', async (questionId) => {
  for (const id of [Q, 'Q-IP-04']) await answer(fx, p, id, { status: 'done', result: 'concern' });
  const seal = async (stage: Stage) => {
    const { id: reviewId } = await addStageReview(fx, p, { stage });
    const b = { requestId: randomUUID(), reviewId };
    return { reviewId, sealId: (await sealStageReview(ctxFor(fx, 'owner'), owner(), { ...b, projectId: p }, requestDigest(b))).value.id };
  };
  await seal(PRE);
  const a = { projectId: p, ...(await seal('in-processing')), documentType: 'model_card' as const, typedFields: {}, requestId: randomUUID() };
  const { value: { id } } = await issueDocument(ctxFor(fx, 'owner'), owner(), a, requestDigest({ path: { id: p, reviewId: a.reviewId }, body: { ...a } }));
  const marked = async () => (await documentStatuses(ctxFor(fx, 'owner'), p, await listDocuments(ctxFor(fx, 'owner'), { projectId: p }))).get(id)?.statesChanged;
  expect(await marked()).toBe(false);
  await leave('not_done_any_more', questionId);
  expect(await marked()).toBe(true);
});
