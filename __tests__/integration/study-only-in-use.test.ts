import { randomUUID } from 'node:crypto';
import { beforeEach, expect, it } from 'vitest';
import type { Identity } from '@/lib/auth/identity';
import { runningContent } from '@/lib/content/loader';
import { documentStatuses } from '@/lib/data/documentStatus';
import { draftSnapshot, issueDocument, listDocuments, readDocumentSnapshot, readDraftRecord } from '@/lib/data/documents';
import { requestDigest } from '@/lib/data/idempotency';
import { sealStageReview } from '@/lib/data/seals';
import { withOrg } from '@/lib/data/tenant';
import { SYSTEM_IN_USE } from '@/lib/documents/copy';
import { loadFieldMapOf } from '@/lib/documents/fieldMaps';
import { resolveFields } from '@/lib/documents/resolve';
import { buildWorkingReportSummary } from '@/lib/documents/workingReport';
import { loadQuestionPanel } from '@/lib/question/panel';
import type { DocumentType, ReasonCode, Stage } from '@/types/record';
import { resetDb } from '../helpers/db';
import { useFixtureContent as publishFixtureContent } from '../helpers/content';
import { answer, stageIs } from '../helpers/itemSave';
import { addProject, addStageReview, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

/**
 * FR-CNT-04, FR-DOC-02: an answer that the system will not be used beyond the study, in a project whose form says that it is in use, has
 * that fact beside it on the page and in the documents. Both can be true, so nothing is blocked and nothing is put on a list.
 */
const PRE = 'pre-processing' as const;
const Q = 'Q-PP-09';
const REASON = 'Two clinics use it, for the study only.';
let fx: OrgFixture;
let p: string;
const owner = () => ({ userId: fx.members.owner.userId, role: 'owner' as const });
const says = (reasonCode: ReasonCode) => answer(fx, p, Q, { status: 'not_applicable' }, { reason: REASON, extra: { reasonCode } });
const panel = (questionId = Q) => loadQuestionPanel(ctxFor(fx, 'owner'), { userId: fx.members.owner.userId } as Identity, { projectId: p, stage: PRE, questionId });
const read = () => withOrg(ctxFor(fx, 'owner'), (tx) => readDraftRecord(tx, p, owner()), { isolationLevel: 'RepeatableRead' });
/** The lines that name the answer's reason, of the draft plan, the draft data card and page 1. */
async function lines(): Promise<string[]> {
  const record = await read();
  const of = (type: DocumentType) => {
    const snap = draftSnapshot(record, type, PRE);
    return resolveFields(loadFieldMapOf(type, snap.chosen.manifest.content.semver), snap, {}).fields.flatMap((f) => (f.text ?? '').split('\n')).filter((l) => l.includes(REASON));
  };
  return [...of('mitigation_plan'), ...of('data_card'), ...buildWorkingReportSummary(record, runningContent()).doesNotApply.map((r) => r.why)];
}

beforeEach(async () => { await resetDb(); await publishFixtureContent('0.0.8-fixture'); fx = await buildOrg(); p = (await addProject(fx)).id; });

it.each([['deployed', true], ['retired', false], ['testing', false], [null, false]] as const)('the form says %s: the fact stands beside the answer (%s)', async (stage, stands) => {
  await stageIs(fx, p, stage);
  await says('na_no_deployment');
  expect((await panel()).inUseBeside).toBe(stands);
  const printed = await lines();
  expect(printed).toHaveLength(3);
  for (const l of printed) expect(l.endsWith(stands ? `Reason: '${REASON}' ${SYSTEM_IN_USE}` : `Reason: '${REASON}'`), l).toBe(true);
});

it.each([[['testing', 'deployed'], true], [['deployed', 'testing'], false]] as const)('the form gave %j one after the other: the last one decides (%s)', async (given, stands) => {
  for (const stage of given) await stageIs(fx, p, stage);
  await says('na_no_deployment');
  const printed = await lines();
  expect(printed).toHaveLength(3);
  expect(printed.map((l) => l.includes(SYSTEM_IN_USE))).toEqual([stands, stands, stands]);
});

it('stands beside no other reason, and not after the answer changed or was withdrawn', async () => {
  await stageIs(fx, p, 'deployed');
  await says('na_not_this_kind_of_system');
  expect((await panel()).inUseBeside).toBe(false);
  for (const l of await lines()) expect(l).not.toContain(SYSTEM_IN_USE);
  await answer(fx, p, Q, { status: 'not_yet' });
  expect((await panel()).inUseBeside).toBe(false);
});

it('a sealed document keeps what the form said on the day of the seal', async () => {
  await stageIs(fx, p, 'deployed');
  await says('na_no_deployment');
  const { id: reviewId } = await addStageReview(fx, p, { stage: PRE });
  const b = { requestId: randomUUID(), reviewId };
  const { value } = await sealStageReview(ctxFor(fx, 'owner'), owner(), { ...b, projectId: p }, requestDigest(b));
  await stageIs(fx, p, 'testing');
  const snap = await withOrg(ctxFor(fx, 'owner'), (tx) => readDocumentSnapshot(tx, { projectId: p, reviewId, sealId: value.id, documentType: 'data_card' }), { isolationLevel: 'RepeatableRead' });
  expect(resolveFields(loadFieldMapOf('data_card', '0.0.8-fixture' as never), snap, {}).fields.map((f) => f.text).join('\n')).toContain(`Reason: '${REASON}' ${SYSTEM_IN_USE}`);
  expect((await panel()).inUseBeside).toBe(false);
});

it.each([['na_no_deployment', true], ['na_not_this_kind_of_system', false]] as const)('a model card that printed the answer from an earlier seal is out of date once the form says that the system is in use (%s: %s)', async (reasonCode, marked) => {
  await stageIs(fx, p, 'testing');
  await says(reasonCode);
  const seal = async (stage: Stage) => {
    const { id: reviewId } = await addStageReview(fx, p, { stage });
    const b = { requestId: randomUUID(), reviewId };
    return { reviewId, sealId: (await sealStageReview(ctxFor(fx, 'owner'), owner(), { ...b, projectId: p }, requestDigest(b))).value.id };
  };
  await seal(PRE);
  await stageIs(fx, p, 'deployed');
  const a = { projectId: p, ...(await seal('in-processing')), documentType: 'model_card' as const, typedFields: {}, requestId: randomUUID() };
  const { value: { id } } = await issueDocument(ctxFor(fx, 'owner'), owner(), a, requestDigest({ path: { id: p, reviewId: a.reviewId }, body: { ...a } }));
  expect((await documentStatuses(ctxFor(fx, 'owner'), p, await listDocuments(ctxFor(fx, 'owner'), { projectId: p }))).get(id)?.statesChanged).toBe(marked);
});

it('content without typed findings prints and shows nothing of it', async () => {
  await resetDb();
  await publishFixtureContent('0.0.3-fixture');
  fx = await buildOrg();
  p = (await addProject(fx)).id;
  await stageIs(fx, p, 'deployed');
  await says('na_no_deployment');
  expect((await panel()).inUseBeside).toBe(false);
  for (const l of await lines()) expect(l).not.toContain(SYSTEM_IN_USE);
});
