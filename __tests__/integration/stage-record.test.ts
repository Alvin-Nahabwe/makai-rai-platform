import { createHash, randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { documentStatuses } from '@/lib/data/documentStatus';
import { documentSummaries, draftSnapshot, issueDocument, listDocuments, previewDocument, readDocumentSnapshot, readDraftRecord } from '@/lib/data/documents';
import { requestDigest } from '@/lib/data/idempotency';
import { sealStageReview } from '@/lib/data/seals';
import { withOrg } from '@/lib/data/tenant';
import { eatDate } from '@/lib/followup/overdue';
import { erasureDates } from '@/lib/data/views';
import { loadFieldMapOf } from '@/lib/documents/fieldMaps';
import { runningContent } from '@/lib/content/loader';
import { layoutStage, typedBoxes, type DocumentSnapshot, type SealedSnapshot, type SnapshotStage } from '@/lib/documents/resolve';
import type { DocumentType, Stage } from '@/types/record';
import { useFixtureContent as publishFixtureContent } from '../helpers/content';
import { resetDb, testDb } from '../helpers/db';
import { answer, BOXES, decide, stageIs } from '../helpers/itemSave';
import { withTriggersDisabled } from '../helpers/triggers';
import { addEvidence, addProject, addStageReview, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

/**
 * What a document reads of a stage beside its answers and findings (FR-DOC-01, FR-DOC-05): the decisions, the answers that a state rests on
 * and what the project's form said, each as the manifest names it, from a seal and from a draft alike. And which layout it takes.
 */
const [PRE, IN, POST] = ['pre-processing', 'in-processing', 'post-processing'] as const;
let fx: OrgFixture;
let p: string;
const owner = () => ({ userId: fx.members.owner.userId, role: 'owner' as const });
const seal = async (stage: Stage) => {
  const { id: reviewId } = await addStageReview(fx, p, { stage });
  const { value } = await sealStageReview(ctxFor(fx, 'owner'), owner(), { requestId: randomUUID(), projectId: p, reviewId }, createHash('sha256').update(randomUUID()).digest('hex'));
  return { reviewId, sealId: value.id };
};
const sealed = (s: { reviewId: string; sealId: string }, documentType: DocumentType = 'mitigation_plan'): Promise<SealedSnapshot> =>
  withOrg(ctxFor(fx, 'owner'), (tx) => readDocumentSnapshot(tx, { projectId: p, ...s, documentType }), { isolationLevel: 'RepeatableRead' });
const draft = async (stage: Stage): Promise<DocumentSnapshot> =>
  draftSnapshot(await withOrg(ctxFor(fx, 'owner'), (tx) => readDraftRecord(tx, p, owner()), { isolationLevel: 'RepeatableRead' }), 'mitigation_plan', stage);
const printsOf = (questionId: string): boolean => loadFieldMapOf('model_card', '0.0.8-fixture').fields.some((f) => f.sources.some((s) => 'questionId' in s && s.questionId === questionId));
const recordOf = (s: SnapshotStage | null) => { if (s?.record === undefined) throw new Error('the stage has no record'); return s.record; };

beforeEach(async () => { await resetDb(); await publishFixtureContent('0.0.8-fixture'); fx = await buildOrg(); p = (await addProject(fx)).id; });

describe('what a stage holds of its open questions', () => {
  it('has each decision as the pages show it, with its texts, its people and its record, from a seal and from a draft', async () => {
    await stageIs(fx, p, 'testing');
    const letter = (await addEvidence(fx, p, { kind: 'file', fileName: 'letter.pdf' })).id;
    await answer(fx, p, 'Q-PP-05', { status: 'done', result: 'concern' });
    await decide(fx, p, 'Q-PP-05', 'accepted');
    await answer(fx, p, 'Q-PP-13', { status: 'not_yet', waived: true }, { extra: { exception: { ...BOXES, evidenceId: letter }, evidenceIds: [letter] } });
    const s = await sealed(await seal(PRE));
    for (const stage of [s.chosen, (await draft(PRE)).chosen]) {
      const own = [...recordOf(stage).decisions.values()];
      expect(own.map((d) => [d.kind, d.questionId, d.enteredBy.userId]).sort()).toEqual([['accepted', 'Q-PP-05', owner().userId], ['exception', 'Q-PP-13', owner().userId]]);
      const waiver = own.find((d) => d.kind === 'exception')!;
      expect(waiver).toMatchObject({ waiver: true, evidence: { id: letter, fileName: 'letter.pdf' }, textsErased: null });
      expect(Object.keys(waiver.texts!).length).toBeGreaterThan(0);
      expect(own.map((d) => d.id).sort()).toEqual((stage.manifest as unknown as { itemDecisions: { id: string }[] }).itemDecisions.map((d) => d.id).sort());
    }
  });

  it('has the answers that a state rests on, with their parts and the words of their own version', async () => {
    await answer(fx, p, 'Q-PP-05', { status: 'done', result: 'concern' });
    await publishFixtureContent('0.0.9-fixture');
    await answer(fx, p, 'Q-PP-05', { status: 'done', result: 'too_little' });
    const s = await sealed(await seal(PRE));
    for (const stage of [s.chosen, (await draft(PRE)).chosen]) {
      const answers = [...recordOf(stage).answers.values()].sort((a, b) => a.row.versionNumber - b.row.versionNumber);
      expect(answers.map((a) => [a.row.versionNumber, a.row.partCodes?.result, a.content.semver])).toEqual([[1, 'concern', '0.0.8-fixture'], [2, 'too_little', '0.0.9-fixture']]);
      expect(recordOf(stage).own.semver).toBe('0.0.9-fixture');
    }
    expect([...s.contents.values()].map((c) => c.semver).sort()).toEqual(['0.0.8-fixture', '0.0.9-fixture']);
  });

  it('has what the form said, with who said it', async () => {
    await stageIs(fx, p, 'development'); await stageIs(fx, p, 'testing');
    // The helper writes the form without a session, so no person is stored; the page's write names one.
    await withTriggersDisabled('project_facts', async () => { await testDb.$executeRaw`UPDATE project_facts SET "byId" = ${owner().userId} WHERE "projectId" = ${p} AND number = 2`; });
    const s = await sealed(await seal(PRE));
    for (const stage of [s.chosen, (await draft(PRE)).chosen]) {
      const stored = await testDb.projectFact.findMany({ where: { projectId: p, fact: 'development_stage' }, orderBy: { number: 'asc' } });
      expect(recordOf(stage).facts.filter((f) => f.fact === 'development_stage').map((f) => [f.number, f.value, f.by?.userId ?? null, f.at]))
        .toEqual(stored.map((f) => [f.number, f.value, f.byId, f.at.toISOString()]));
      expect(stored.map((f) => f.value)).toEqual(['development', 'testing']);
    }
  });

  it('knows what the operator erased of them', async () => {
    await stageIs(fx, p, 'testing');
    const letter = (await addEvidence(fx, p, { kind: 'file', fileName: 'letter.pdf' })).id;
    await answer(fx, p, 'Q-PP-13', { status: 'not_yet', waived: true }, { extra: { exception: { ...BOXES, evidenceId: letter }, evidenceIds: [letter] } });
    const { id } = await testDb.itemDecision.findFirstOrThrow({ where: { projectId: p } });
    const made = await seal(PRE);
    await testDb.$executeRawUnsafe(`SELECT erase_text_field($1, 'item_decisions', $2, 'texts', 'ER-1', 'INSTR-1')`, fx.org.id, id);
    await testDb.$executeRawUnsafe(`SELECT erase_text_field($1, 'evidence', $2, 'fileName', 'ER-1', 'INSTR-1')`, fx.org.id, letter);
    const s = await sealed(made);
    expect(recordOf(s.chosen).decisions.get(id)).toMatchObject({ texts: null, textsErased: { erasedOn: eatDate(new Date()) } });
    expect(s.erasures.evidence.get(letter)?.has('fileName')).toBe(true);
  });

  it('is absent under questions without types', async () => {
    await publishFixtureContent('0.0.3-fixture');
    await answer(fx, p, 'Q-PP-05', { status: 'partly' });
    expect((await sealed(await seal(PRE))).chosen.record).toBeUndefined();
    expect((await draft(PRE)).chosen.record).toBeUndefined();
  });
});

describe('what changed after the seal', () => {
  it('is the stage that the form gives now, the first use, and a newer seal of the stage', async () => {
    await stageIs(fx, p, 'testing');
    const first = await seal(PRE);
    expect((await sealed(first)).sinceSeal).toEqual({ stage: null, inUseSince: null, newerSeal: null });
    await stageIs(fx, p, 'deployed'); await stageIs(fx, p, 'retired');
    const second = await seal(PRE);
    const s = (await sealed(first)).sinceSeal!;
    expect(s.stage).toMatchObject({ value: 'retired' });
    const used = await testDb.projectFact.findFirstOrThrow({ where: { projectId: p, value: 'deployed' } });
    const row = await testDb.seal.findUniqueOrThrow({ where: { id: second.sealId } });
    expect([s.inUseSince, s.newerSeal]).toEqual([used.at.toISOString(), row.sealedAt.toISOString()]);
    expect((await sealed(second)).sinceSeal).toEqual({ stage: null, inUseSince: null, newerSeal: null });
  });

  it('says nothing where the form came back to the sealed stage, but keeps the first use', async () => {
    await stageIs(fx, p, 'testing');
    const s = await seal(PRE);
    await stageIs(fx, p, 'deployed'); await stageIs(fx, p, 'testing');
    expect((await sealed(s)).sinceSeal).toMatchObject({ stage: null, inUseSince: expect.any(String) });
  });
});

describe('the layout of a card', () => {
  const NEW = 'Name of the training dataset';
  const textOf = async (s: { reviewId: string; sealId: string }, documentType: DocumentType) =>
    (await previewDocument(ctxFor(fx, 'owner'), owner(), { projectId: p, ...s, documentType, typedFields: {} })).text;

  it('is that of its own stage\'s seal, also where it is made from an older seal of another stage', async () => {
    await publishFixtureContent('0.0.3-fixture');
    const older = await seal(POST);
    expect(await textOf(older, 'model_card')).not.toContain(NEW);
    await publishFixtureContent('0.0.8-fixture');
    await seal(IN);
    expect(await textOf(older, 'model_card')).toContain(NEW);
  });

  it('is no matter between two versions that share the frozen one: the seal it is made from gives the words, as before', async () => {
    await publishFixtureContent('0.0.2-fixture');
    await seal(IN);
    await publishFixtureContent('0.0.3-fixture');
    const s = await sealed(await seal(POST), 'model_card');
    expect(layoutStage(s).stage).toBe(POST);
  });

  it('is what the form\'s boxes, its figures and the list of issued documents go by too', async () => {
    await publishFixtureContent('0.0.3-fixture');
    const older = await seal(POST);
    await publishFixtureContent('0.0.8-fixture');
    await answer(fx, p, 'Q-IP-04', { status: 'done', result: 'none' });
    await seal(IN);
    const figures = (await documentSummaries(ctxFor(fx, 'owner'), { projectId: p, ...older }, { data_card: {}, model_card: {}, mitigation_plan: {} })).model_card!;
    expect(figures.typedFields).toEqual(typedBoxes(loadFieldMapOf('model_card', '0.0.8-fixture'), runningContent()));
    expect(figures.fields).toBe(loadFieldMapOf('model_card', '0.0.8-fixture').fields.length);
    const a = { projectId: p, ...older, documentType: 'model_card' as const, typedFields: {}, requestId: randomUUID() };
    await issueDocument(ctxFor(fx, 'owner'), owner(), a, requestDigest({ path: { id: p, reviewId: older.reviewId }, body: { ...a } }));
    const changed = async () => [...(await documentStatuses(ctxFor(fx, 'owner'), p, await listDocuments(ctxFor(fx, 'owner'), { projectId: p }))).values()].map((x) => x.answersChanged);
    expect(await changed()).toEqual([false]);
    await answer(fx, p, 'Q-IP-25', { status: 'done' });
    expect(await changed()).toEqual([printsOf('Q-IP-25')]);
    await answer(fx, p, 'Q-IP-04', { status: 'partly' });
    expect(await changed()).toEqual([true]);
  });

  it('stays the older one of its own stage where the seal it is made from is newer', async () => {
    await publishFixtureContent('0.0.3-fixture');
    await answer(fx, p, 'Q-IP-04', { status: 'done' });
    await seal(IN);
    await publishFixtureContent('0.0.8-fixture');
    const newer = await seal(POST);
    expect(await textOf(newer, 'model_card')).not.toContain(NEW);
  });
});

it('a row that a seal names and that is gone stops the document, and is not left out of it', async () => {
  await stageIs(fx, p, 'testing');
  await answer(fx, p, 'Q-PP-04', { status: 'done', result: 'concern' });
  const { value: [d] } = await decide(fx, p, 'Q-PP-04', 'accepted');
  const s = await seal(PRE);
  await sealed(s);
  await withTriggersDisabled('item_decisions', async () => { await testDb.itemDecision.deleteMany({ where: { id: d.id } }); });
  await expect(sealed(s)).rejects.toThrow('that have no row');
});

it('the day of an erasure is counted like the days beside it: the platform\'s for texts of this record\'s own kind, UTC for those that issued documents print', async () => {
  await stageIs(fx, p, 'testing');
  await answer(fx, p, 'Q-PP-04', { status: 'done', result: 'concern' });
  const { value: [d] } = await decide(fx, p, 'Q-PP-04', 'accepted');
  const version = await testDb.decisionVersion.findFirstOrThrow({ where: { projectId: p, questionId: 'Q-PP-04' } });
  await testDb.$transaction(async (tx) => {
    for (const [table, id, field] of [['item_decisions', d.id, 'texts'], ['decision_versions', version.id, 'reason']]) await tx.$queryRaw`SELECT erase_text_field(${fx.org.id}, ${table}, ${id}, ${field}, 'ER-1', 'INSTR-1')::text`;
  });
  // Half past midnight in Kampala, the evening before in UTC.
  await withTriggersDisabled('tombstones', async () => { await testDb.$executeRaw`UPDATE tombstones SET "at" = '2026-12-30T21:30:00Z' WHERE "orgId" = ${fx.org.id}`; });
  const days = await withOrg(ctxFor(fx, 'owner'), async (tx) => [await erasureDates(tx, 'item_decisions', [d.id]), await erasureDates(tx, 'decision_versions', [version.id])]);
  expect([days[0].get(d.id)?.get('texts'), days[1].get(version.id)?.get('reason')]).toEqual(['2026-12-31', '2026-12-30']);
});
