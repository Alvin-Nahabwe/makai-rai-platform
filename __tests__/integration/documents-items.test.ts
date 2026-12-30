import { createHash, randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { runningContent } from '@/lib/content/loader';
import { loadFieldMap } from '@/lib/documents/fieldMaps';
import { resolveFields } from '@/lib/documents/resolve';
import { buildWorkingReportSummary } from '@/lib/documents/workingReport';
import { documentStatuses } from '@/lib/data/documentStatus';
import { draftSnapshot, issueDocument, listDocuments, readDocumentSnapshot, readDraftRecord } from '@/lib/data/documents';
import { requestDigest } from '@/lib/data/idempotency';
import { sealPreview } from '@/lib/data/reviews';
import { sealStageReview } from '@/lib/data/seals';
import { withOrg } from '@/lib/data/tenant';
import type { DocumentType, Stage } from '@/types/record';
import type { SealManifestV3 } from '@/types/seal';
import { useFixtureContent as publishFixtureContent } from '../helpers/content';
import { resetDb, testDb } from '../helpers/db';
import { answer, gate, onList, stageIs } from '../helpers/itemSave';
import { addProject, addStageReview, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

/** What a document prints of a record whose findings have types: read from a draft, and from a seal taken at the same moment. */
let fx: OrgFixture;
let p: string;
const viewer = () => ({ userId: fx.members.owner.userId, role: 'owner' as const });
const formSays = (processesPersonalData: boolean) => testDb.projectMetadata.upsert({
  where: { orgId_projectId: { orgId: fx.org.id, projectId: p } }, create: { orgId: fx.org.id, projectId: p, processesPersonalData }, update: { processesPersonalData },
});
const sealOf = async (stage: Stage) => {
  const { id: reviewId } = await addStageReview(fx, p, { stage });
  const out = await sealStageReview(ctxFor(fx, 'owner'), viewer(), { requestId: randomUUID(), projectId: p, reviewId }, createHash('sha256').update(randomUUID()).digest('hex'));
  const row = await testDb.seal.findUniqueOrThrow({ where: { id: out.value.id } });
  return { reviewId, sealId: row.id, manifest: JSON.parse(Buffer.from(row.manifest).toString('utf8')) as SealManifestV3 };
};
const textsOf = (r: ReturnType<typeof resolveFields>) => Object.fromEntries(r.fields.map((f) => [f.fieldId, f.text]));
const draftOf = async (type: DocumentType, stage: Stage) => {
  const r = await withOrg(ctxFor(fx, 'owner'), (tx) => readDraftRecord(tx, p, viewer()), { isolationLevel: 'RepeatableRead' });
  return textsOf(resolveFields(loadFieldMap(type), draftSnapshot(r, type, stage), {}));
};
const sealedOf = async (type: DocumentType, stage: Stage) => {
  const { reviewId, sealId } = await sealOf(stage);
  const snap = await withOrg(ctxFor(fx, 'owner'), (tx) => readDocumentSnapshot(tx, { projectId: p, reviewId, sealId, documentType: type }), { isolationLevel: 'RepeatableRead' });
  return textsOf(resolveFields(loadFieldMap(type), snap, {}));
};

beforeEach(async () => { await resetDb(); await publishFixtureContent('0.0.8-fixture'); fx = await buildOrg(); p = (await addProject(fx)).id; await gate(fx, p, 'yes'); });

describe('an answer that a body waived the consent', () => {
  it('prints in its own words, in a draft and in a sealed document', async () => {
    await answer(fx, p, 'Q-PP-13', { status: 'not_yet', waived: true });
    for (const t of [await draftOf('data_card', 'pre-processing'), await sealedOf('data_card', 'pre-processing')]) {
      expect(t['DC-16']).toContain('Status: No, a body waived it');
    }
  });
});

describe('a "No" to personal data that the project form contradicts', () => {
  beforeEach(async () => { await answer(fx, p, 'Q-PP-14', { status: 'not_yet' }); await gate(fx, p, 'no'); });

  it('switches no question off in the seal, in a draft and in what the page says before a seal', async () => {
    await formSays(true);
    expect((await onList(fx, p)).required).toBe('open');
    const { reviewId, manifest } = await sealOf('pre-processing');
    const entry = (q: string) => manifest.decisions.find((d) => d.question === q);
    expect(entry('Q-PP-14')).toMatchObject({ status: 'not_yet' });
    expect(entry('Q-PP-13')).toMatchObject({ none: true });
    const [plan, card] = [await draftOf('mitigation_plan', 'pre-processing'), await draftOf('data_card', 'pre-processing')];
    expect(plan['MP-08'] ?? '').not.toContain('Q-PP-14');
    expect(plan['MP-07']).toContain('Q-PP-13');
    expect(card['DC-35']).toContain('Status: Not yet');
    const { noDecision, byStatus } = await sealPreview(ctxFor(fx, 'owner'), viewer(), reviewId);
    expect([noDecision.includes('Q-PP-13'), byStatus.not_yet]).toEqual([true, 1]);
  });

  it('leaves them to be answered in the working report, which says of each question where it stands', async () => {
    await stageIs(fx, p, 'testing');
    const reportSays = async () => {
      const r = await withOrg(ctxFor(fx, 'owner'), (tx) => readDraftRecord(tx, p, viewer()), { isolationLevel: 'RepeatableRead' });
      const one = buildWorkingReportSummary(r, runningContent());
      return [one.mustHaves.flatMap((s) => [...s.questions, ...(s.others ?? [])]).some((q) => q.questionId === 'Q-PP-13'), one.doesNotApply.some((q) => q.questionId === 'Q-PP-13')];
    };
    await formSays(true);
    expect(await reportSays()).toEqual([true, false]);
    await formSays(false);
    expect(await reportSays()).toEqual([false, true]);
  });

  it('is read by the seal and by the page before it in the same way where the questions have boxes and no types, or the stage holds open items', async () => {
    await formSays(true);
    for (const semver of ['0.0.7-fixture', '0.0.3-fixture'] as const) {
      await publishFixtureContent(semver);
      const { reviewId, manifest } = await sealOf('pre-processing');
      const none = manifest.decisions.some((d) => d.question === 'Q-PP-13' && 'none' in d);
      expect([semver, none, (await sealPreview(ctxFor(fx, 'owner'), viewer(), reviewId)).noDecision.includes('Q-PP-13')]).toEqual([semver, true, true]);
    }
  });

  it('switches them off when the form agrees or says nothing', async () => {
    for (const said of [null, false]) {
      if (said !== null) await formSays(said);
      const { manifest } = await sealOf('pre-processing');
      expect(manifest.decisions.filter((d) => 'derived' in d).map((d) => d.question).sort()).toEqual(['Q-PP-13', 'Q-PP-14']);
    }
  });

  it('leaves a seal under questions without types as it always was', async () => {
    await publishFixtureContent('0.0.3-fixture');
    p = (await addProject(fx)).id;
    await gate(fx, p, 'no');
    await formSays(true);
    const { manifest } = await sealOf('pre-processing');
    expect(manifest.format).toBe('makrai.seal/2');
    expect(manifest.decisions.filter((d) => 'derived' in d).map((d) => d.question).sort()).toEqual(['Q-PP-13', 'Q-PP-14']);
  });

  it('is no change to a document made while the two contradicted each other, until the form is corrected', async () => {
    await formSays(true);
    const { reviewId, sealId } = await sealOf('pre-processing');
    const a = { projectId: p, reviewId, sealId, documentType: 'data_card' as const, typedFields: {}, requestId: randomUUID() };
    await issueDocument(ctxFor(fx, 'owner'), viewer(), a, requestDigest({ path: { id: p, reviewId }, body: { ...a } }));
    const changed = async () => [...(await documentStatuses(ctxFor(fx, 'owner'), p, await listDocuments(ctxFor(fx, 'owner'), { projectId: p }))).values()].map((x) => x.answersChanged);
    expect(await changed()).toEqual([false]);
    await formSays(false);
    expect(await changed()).toEqual([true]);
  });
});
