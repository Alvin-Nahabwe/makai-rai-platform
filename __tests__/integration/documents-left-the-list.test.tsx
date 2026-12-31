import { randomUUID } from 'node:crypto';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, expect, it, vi } from 'vitest';
import { runningContent } from '@/lib/content/loader';
import { documentStatuses } from '@/lib/data/documentStatus';
import { draftSnapshot, issueDocument, listDocuments, readDraftRecord } from '@/lib/data/documents';
import { requestDigest } from '@/lib/data/idempotency';
import { sealStageReview } from '@/lib/data/seals';
import { withOrg } from '@/lib/data/tenant';
import { loadFieldMapOf, parseFieldMap } from '@/lib/documents/fieldMaps';
import { resolveFields } from '@/lib/documents/resolve';
import { buildWorkingReportSummary } from '@/lib/documents/workingReport';
import { Summary } from '@/components/report/WorkingReportView';
import type { DocumentType, Stage } from '@/types/record';
import { resetDb, testDb } from '../helpers/db';
import { useFixtureContent as publish } from '../helpers/content';
import { answer, BOXES, decide, gate, stageIs } from '../helpers/itemSave';
import { addProject, addStageReview, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

vi.mock('next/navigation', async (o) => ({ ...(await o<object>()), useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => '/x' }));

/** FR-DOC-02, FR-DOC-04, FR-DOC-09: what documents and page 1 say of a question that left the list, and when a document is marked, where a mistake would show in no other test. */
let fx: OrgFixture;
let p: string;
const PRE = 'pre-processing' as const;
const owner = () => ({ userId: fx.members.owner.userId, role: 'owner' as const });
const begin = async (v: Parameters<typeof publish>[0]) => { await resetDb(); await publish(v); fx = await buildOrg(); p = (await addProject(fx)).id; await stageIs(fx, p, 'testing'); };
const rec = () => withOrg(ctxFor(fx, 'owner'), (tx) => readDraftRecord(tx, p, owner()), { isolationLevel: 'RepeatableRead' });
const page = async () => buildWorkingReportSummary(await rec(), runningContent());
const draft = async (t: DocumentType) => { const s = draftSnapshot(await rec(), t, PRE); return Object.fromEntries(resolveFields(loadFieldMapOf(t, s.chosen.manifest.content.semver), s, {}).fields.map((f) => [f.fieldId, f.text ?? ''])); };
const seal = async (stage: Stage) => { const { id: reviewId } = await addStageReview(fx, p, { stage }); const b = { requestId: randomUUID(), reviewId }; return { reviewId, sealId: (await sealStageReview(ctxFor(fx, 'owner'), owner(), { ...b, projectId: p }, requestDigest(b))).value.id }; };
const issue = async (s: { reviewId: string; sealId: string }, documentType: DocumentType) => { const a = { projectId: p, ...s, documentType, typedFields: {}, requestId: randomUUID() }; return (await issueDocument(ctxFor(fx, 'owner'), owner(), a, requestDigest({ body: a }))).value.id; };
const status = async (id: string) => (await documentStatuses(ctxFor(fx, 'owner'), p, await listDocuments(ctxFor(fx, 'owner'), { projectId: p }))).get(id);
beforeEach(() => begin('0.0.8-fixture'));

it('before the release, a "No" given last switches the question off, and the plan is marked', async () => {
  await begin('0.0.3-fixture');
  await testDb.projectMetadata.updateMany({ where: { projectId: p }, data: { processesPersonalData: true } });
  await gate(fx, p, 'yes');
  // Every question of the stage that the "No" switches off: one with no answer would mark the plan by itself.
  const off = [...runningContent().questions.values()].filter((q) => q.stage === PRE && q.condition !== undefined && q.condition !== null).map((q) => q.id);
  expect(off).toContain('Q-PP-13');
  for (const q of off) await answer(fx, p, q, { status: 'done' });
  const id = await issue(await seal(PRE), 'mitigation_plan');
  await new Promise((r) => { setTimeout(r, 1100); });
  for (const q of off) await answer(fx, p, q, { status: 'done' });
  expect((await status(id))?.answersChanged).toBe(false);
  await gate(fx, p, 'no');
  expect((await draft('mitigation_plan'))['MP-08']).toContain('Q-PP-13: Does not apply');
  expect((await status(id))?.answersChanged).toBe(true);
}, 20000);
it('page 1 says "listed by mistake" on screen, under its own question only', async () => {
  await answer(fx, p, 'Q-PP-09', { status: 'done', result: 'concern' });
  await decide(fx, p, 'Q-PP-09', 'no_longer_applies', { code: 'recorded_by_mistake' });
  await answer(fx, p, 'Q-PP-11', { status: 'done', result: 'none' });
  const s = await page();
  expect(s.inPlace.map((r) => [r.questionId, r.notes !== undefined]).sort()).toEqual([['Q-PP-09', true], ['Q-PP-11', false]]);
  expect(renderToStaticMarkup(<Summary summary={s} base="/b" headingId="h" />).split('Listed by mistake, recorded on ')).toHaveLength(2);
});
it('a closed question names no answer from before its decision', async () => {
  await answer(fx, p, 'Q-PP-09', { status: 'done', result: 'concern' });
  await decide(fx, p, 'Q-PP-09', 'no_longer_applies', { code: 'not_done_any_more' });
  // Still on the plan, with those that do not apply.
  expect((await draft('mitigation_plan'))['MP-08']).not.toContain('The team answered "');
  await begin('0.0.8-fixture');
  await answer(fx, p, 'Q-PP-09', { status: 'done', result: 'concern' });
  await decide(fx, p, 'Q-PP-09', 'no_longer_applies', { code: 'recorded_by_mistake' });
  expect((await draft('mitigation_plan'))['MP-05']).toContain('Listed by mistake');
  expect((await draft('mitigation_plan'))['MP-05']).not.toContain('The team answered "');
});
it.each([['Q-PP-09', true], ['Q-PP-19', false]] as const)('a model card is marked for "in use" only beside an answer it prints (%s: %s)', async (q, marked) => {
  await answer(fx, p, q, { status: 'not_applicable' }, { extra: { reasonCode: 'na_no_deployment' } });
  await seal(PRE);
  await stageIs(fx, p, 'deployed');
  expect((await status(await issue(await seal('in-processing'), 'model_card')))?.statesChanged).toBe(marked);
});
it('a card names exceptions and waivers under one heading', async () => {
  await gate(fx, p, 'yes');
  await answer(fx, p, 'Q-PP-13', { status: 'not_yet', waived: true }, { extra: { exception: BOXES } as never });
  expect((await draft('data_card'))['DC-36']).toContain('Under an exception or a waiver');
});
it('a layout with an empty label is refused', () => {
  const map = (label: string): unknown => ({ documentType: 'data_card', homeStage: PRE, templateVersion: '5.0.0', fields: [{ fieldId: 'DC-99', label: 'A field', section: 'Section', sources: [{ kind: 'project', field: 'deploymentSector', label }], typedAddition: false }] });
  expect(() => parseFieldMap(map('Sector'), runningContent())).not.toThrow();
  expect(() => parseFieldMap(map(' '), runningContent())).toThrow('label must be a non-empty string');
});
