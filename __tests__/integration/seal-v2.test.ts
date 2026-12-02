import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import type { OrgRole } from '@prisma/client';
import type { SaveDecisionRequest } from '@/types/api';
import type { SealManifest, SealManifestV2 } from '@/types/seal';
import { requestDigest } from '@/lib/data/idempotency';
import { saveDecision, withdrawDecision } from '@/lib/data/decisions';
import { checkSeal } from '@/lib/data/seals';
import { manifestIds } from '@/lib/seal/ids';
import { withOrg } from '@/lib/data/tenant';
import { readDraftRecord } from '@/lib/data/documents';
import { resetDb, testDb } from '../helpers/db';
import { useFixtureContent } from '../helpers/content';
import { addDecision, addProject, addStageReview, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';
import { sealFixture } from '../helpers/sealFixture';

/**
 * Seal `/2` end to end (findings release design §6.8, AC 7, ruling PR-3): the builder writes `makrai.seal/2` with the stage's
 * lines and their raising versions, and the check keeps reading it as valid while the area goes on changing. 0.0.3-fixture uses
 * area findings: Q-PP-04, Q-PP-05 and Q-PP-06 have primary area PP-03.
 */

const stage = 'pre-processing' as const;
let fx: OrgFixture;
let cv: string;

beforeEach(async () => {
  await resetDb();
  cv = (await useFixtureContent('0.0.3-fixture')).contentVersionId;
  fx = await buildOrg();
});

const actor = (role: OrgRole) => ({ userId: fx.members[role].userId, role });
async function decide(projectId: string, questionId: string, status: 'partly' | 'not_yet' | 'done') {
  const base = await testDb.decisionVersion.count({ where: { projectId, questionId } });
  const b: SaveDecisionRequest = {
    requestId: randomUUID(), stage, questionId, baseVersionNumber: base === 0 ? null : base, status, scopeAnswer: null, optionsInPlace: [],
    reasonCode: status === 'not_yet' ? 'ny_planned_later' : null, reason: `Reason ${randomUUID().slice(0, 8)}`,
    decidedBy: { kind: 'member', userId: fx.members.assessor.userId }, declaredDate: '2026-11-20', evidenceIds: [],
  };
  return (await saveDecision(ctxFor(fx, 'assessor'), actor('assessor'), { ...b, projectId }, requestDigest({ path: { id: projectId }, body: b }))).value;
}
const manifestOf = async (sealId: string): Promise<SealManifest> =>
  JSON.parse(Buffer.from((await testDb.seal.findUniqueOrThrow({ where: { id: sealId } })).manifest).toString('utf8')) as SealManifest;
const asV2 = (m: SealManifest): SealManifestV2 => {
  if (m.format !== 'makrai.seal/2') throw new Error(`expected a /2 manifest, got ${m.format}`);
  return m;
};
const valid = { kind: 'valid', erasedFields: 0, erasedFiles: 0, erasedOn: null, clockWarnings: [] };

describe('makrai.seal/2 (design §6.8)', () => {
  it('AC 7: a /2 seal of a stage with area findings verifies, and still verifies after later saves in that area', async () => {
    const p = (await addProject(fx)).id;
    const raised04 = await decide(p, 'Q-PP-04', 'partly');
    const raised05 = await decide(p, 'Q-PP-05', 'not_yet');
    const done04 = await decide(p, 'Q-PP-04', 'done');
    const review = (await addStageReview(fx, p, { stage })).id;
    const seal = await sealFixture(fx, review, { projectId: p });
    const m = asV2(await manifestOf(seal.id));
    const area = await testDb.finding.findFirstOrThrow({ where: { projectId: p, source: 'area' }, include: { lines: true } });
    expect((await testDb.seal.findUniqueOrThrow({ where: { id: seal.id } })).format).toBe('makrai.seal/2');
    expect(m.lines.map(({ questionId, decisionVersionId, areaFindingId }) => ({ questionId, decisionVersionId, areaFindingId }))).toEqual([
      { questionId: 'Q-PP-04', decisionVersionId: raised04.id, areaFindingId: area.id },
      { questionId: 'Q-PP-05', decisionVersionId: raised05.id, areaFindingId: area.id },
    ].sort((x, y) => (area.lines.find((l) => l.questionId === x.questionId)!.id < area.lines.find((l) => l.questionId === y.questionId)!.id ? -1 : 1)));
    expect(m.decisions.find((d) => d.question === 'Q-PP-04')).toMatchObject({ id: done04.id });
    // PR-3: the raising version of Q-PP-04 is named although its current version is v2.
    expect(manifestIds(m).decisionVersions).toEqual(expect.arrayContaining([raised04.id, done04.id, raised05.id]));
    expect(m.findings.find((f) => f.id === area.id)).toMatchObject({ source: 'area', riskArea: 'PP-03', question: null, title: null, state: 'open' });
    expect(await checkSeal(ctxFor(fx, 'admin'), seal.id)).toEqual(valid);

    await decide(p, 'Q-PP-06', 'partly');
    await decide(p, 'Q-PP-05', 'done');
    expect(await testDb.findingLine.count({ where: { areaFindingId: area.id } })).toBe(3);
    expect(await checkSeal(ctxFor(fx, 'admin'), seal.id)).toEqual(valid);

    const again = await sealFixture(fx, review, { projectId: p });
    expect(asV2(await manifestOf(again.id)).lines).toHaveLength(3);
    expect(await checkSeal(ctxFor(fx, 'admin'), again.id)).toEqual(valid);
    expect(await checkSeal(ctxFor(fx, 'admin'), seal.id)).toEqual(valid);
  });

  it('PR-3: a withdrawn line\'s raising version and its withdrawal are both named, and the seal verifies', async () => {
    const p = (await addProject(fx)).id;
    const raised = await decide(p, 'Q-PP-05', 'not_yet');
    const w = await withdrawDecision(ctxFor(fx, 'owner'), actor('owner'), {
      requestId: randomUUID(), stage, baseVersionNumber: 1, withdrawalCode: 'entered_in_error', reason: 'Entered in error', projectId: p, questionId: 'Q-PP-05',
    }, 'd'.repeat(64));
    const review = (await addStageReview(fx, p, { stage })).id;
    const seal = await sealFixture(fx, review, { projectId: p });
    const m = asV2(await manifestOf(seal.id));
    expect(m.decisions.find((d) => d.question === 'Q-PP-05')).toEqual({ question: 'Q-PP-05', none: true, withdrawal: w.value.id });
    expect(m.lines).toEqual([expect.objectContaining({ questionId: 'Q-PP-05', decisionVersionId: raised.id })]);
    expect(manifestIds(m).decisionVersions).toEqual(expect.arrayContaining([raised.id, w.value.id]));
    expect(await checkSeal(ctxFor(fx, 'admin'), seal.id)).toEqual(valid);
  });

  it('a stage with no area finding seals as /2 with no lines', async () => {
    const p = (await addProject(fx)).id;
    await decide(p, 'Q-PP-04', 'done');
    const review = (await addStageReview(fx, p, { stage })).id;
    const seal = await sealFixture(fx, review, { projectId: p });
    expect(asV2(await manifestOf(seal.id)).lines).toEqual([]);
    expect(await checkSeal(ctxFor(fx, 'admin'), seal.id)).toEqual(valid);
  });

  it('the draft record leaves out the line of a question the running content no longer holds, with its answers (conflict 23)', async () => {
    const p = (await addProject(fx)).id;
    await decide(p, 'Q-PP-04', 'partly');
    const area = await testDb.finding.findFirstOrThrow({ where: { projectId: p, source: 'area' } });
    // A question no content version holds, on a line of that area finding (as a release that removed it would leave it).
    const orphan = await addDecision(fx, p, { stage, questionId: 'Q-ZZ-99', contentVersionId: cv, status: 'partly' });
    await testDb.findingLine.create({ data: {
      id: randomUUID(), orgId: fx.org.id, projectId: p, stage, areaFindingId: area.id, questionId: 'Q-ZZ-99', decisionVersionId: orphan.id,
    } });
    const record = await withOrg(ctxFor(fx, 'admin'), (tx) => readDraftRecord(tx, p, actor('admin')), { isolationLevel: 'RepeatableRead' });
    expect(asV2(record.stages[stage].manifest).lines.map((l) => l.questionId)).toEqual(['Q-PP-04']);
    expect(record.omittedAnswers).toBe(1);
  });
});
