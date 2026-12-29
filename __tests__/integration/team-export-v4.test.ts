import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import Ajv from 'ajv';
import type { SaveDecisionRequest, WithdrawDecisionRequest } from '@/types/api';
import type { AnswerParts } from '@/types/record';
import { requestDigest } from '@/lib/data/idempotency';
import { saveDecision, withdrawDecision } from '@/lib/data/decisions';
import { withOrg } from '@/lib/data/tenant';
import { readExportSnapshot } from '@/lib/data/export';
import { resetDb, testDb } from '../helpers/db';
import { useFixtureContent } from '../helpers/content';
import { addProject, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

/** The team export of answers with parts: every version keeps its own, and an empty, a never-asked and an erased part differ. */
let fx: OrgFixture;
let projectId: string;
const actor = () => ({ userId: fx.members.assessor.userId, role: 'assessor' as const });

beforeEach(async () => {
  await resetDb();
  await useFixtureContent('0.0.5-fixture');
  fx = await buildOrg({ label: 'exp4' });
  projectId = (await addProject(fx)).id;
});

async function decide(over: Partial<SaveDecisionRequest>, parts?: AnswerParts) {
  const b: SaveDecisionRequest = {
    requestId: randomUUID(), stage: 'in-processing', questionId: 'Q-IP-04', baseVersionNumber: null, status: 'done', scopeAnswer: null, optionsInPlace: [],
    reasonCode: null, reason: 'Checked.', decidedBy: { kind: 'member', userId: fx.members.assessor.userId }, declaredDate: '2026-11-20', evidenceIds: [], ...(parts && { parts }), ...over,
  };
  await saveDecision(ctxFor(fx, 'assessor'), actor(), { ...b, projectId }, requestDigest({ path: { id: projectId }, body: b }));
}
const snapshot = () => withOrg(ctxFor(fx, 'admin'), (tx) => readExportSnapshot(tx, { projectId: null }), { isolationLevel: 'RepeatableRead' });
const byNumber = (a: Record<string, unknown>, b: Record<string, unknown>) => Number(a.versionNumber) - Number(b.versionNumber);

describe('makrai.team-export/4', () => {
  it('FR-EXP-01: every version carries its own parts, and the file passes the published schema', async () => {
    await decide({}, { codes: { result: 'concern' }, texts: { threshold: '5 points' } });
    await decide({ baseVersionNumber: 1, status: 'partly' }, { codes: { result: 'too_little' }, texts: {} });
    await decide({ baseVersionNumber: 2, status: 'not_yet', reasonCode: 'ny_planned_later' });
    await decide({ stage: 'pre-processing', questionId: 'Q-PP-01' });
    const json = await snapshot();
    const validate = new Ajv({ allErrors: true }).compile(JSON.parse(readFileSync('docs/formats/team-export-4.json', 'utf8')));
    expect(validate(json), JSON.stringify(validate.errors)).toBe(true);
    const versions = json.projects[0]!.decisionVersions;
    const own = versions.filter((v) => v.questionId === 'Q-IP-04').sort(byNumber);
    expect(own.map((v) => v.parts)).toEqual([
      { result: { code: 'concern', label: 'A difference that concerns us' }, threshold: '5 points' },
      { result: { code: 'too_little', label: 'Too little information to say' }, missing: null, threshold: null },
      null,
    ]);
    expect(own[0]).toMatchObject({ partCodes: { result: 'concern' }, partTexts: '{"threshold":"5 points"}', partTextsErasedAt: null });
    expect(own[0]!.partTextsSalt).toMatch(/^[0-9a-f]{32}$/);
    expect(versions.find((v) => v.questionId === 'Q-PP-01')).toMatchObject({ parts: null, partCodes: null, partTexts: null, partTextsErasedAt: null });
  });
  it('erased texts carry the time of their erasure, so they are not taken for texts nobody wrote', async () => {
    await decide({}, { codes: { result: 'concern' }, texts: {} });
    const [v] = await testDb.decisionVersion.findMany({ where: { projectId } });
    // The database sets the time.
    const id = (await testDb.tombstone.create({ data: { orgId: fx.org.id, targetTable: 'decision_versions', targetId: v!.id, field: 'partTexts', digest: 'a'.repeat(64), erasureCode: 'ER-1', instructionReference: 'INSTR-1' } })).id;
    const { at } = await testDb.tombstone.findUniqueOrThrow({ where: { id } });
    const [out] = (await snapshot()).projects[0]!.decisionVersions;
    expect(out).toMatchObject({ partTextsErasedAt: at.toISOString(), parts: { result: { code: 'concern' }, threshold: null } });
  });
  it('a reason that was erased does not mark the texts of the parts', async () => {
    await decide({}, { codes: { result: 'concern' }, texts: { threshold: '5 points' } });
    const [v] = await testDb.decisionVersion.findMany({ where: { projectId } });
    await testDb.tombstone.create({ data: { orgId: fx.org.id, targetTable: 'decision_versions', targetId: v!.id, field: 'reason', digest: 'a'.repeat(64), erasureCode: 'ER-1', instructionReference: 'INSTR-1' } });
    expect((await snapshot()).projects[0]!.decisionVersions[0]).toMatchObject({ partTextsErasedAt: null, parts: { threshold: '5 points' } });
  });
  it('a withdrawal has none, and the version it withdraws keeps its own', async () => {
    await decide({}, { codes: { result: 'none' }, texts: {} });
    const w: WithdrawDecisionRequest = { requestId: randomUUID(), stage: 'in-processing', baseVersionNumber: 1, withdrawalCode: 'entered_in_error', reason: 'Wrong file.' };
    await withdrawDecision(ctxFor(fx, 'owner'), { userId: fx.members.owner.userId, role: 'owner' }, { ...w, projectId, questionId: 'Q-IP-04' }, requestDigest(w));
    const own = (await snapshot()).projects[0]!.decisionVersions.sort(byNumber);
    expect(own.map((v) => v.parts)).toEqual([{ result: { code: 'none', label: 'No difference that concerns us' }, threshold: null }, null]);
  });
});
