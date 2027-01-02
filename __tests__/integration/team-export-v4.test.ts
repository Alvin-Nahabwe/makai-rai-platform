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
import { answer, gate } from '../helpers/itemSave';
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
  it('FR-EXP-01: the open items come with everything that their states follow from', async () => {
    await decide({}, { codes: { result: 'concern' }, texts: {} });
    const [v] = await testDb.decisionVersion.findMany({ where: { projectId } });
    const owner = { userId: fx.members.owner.userId, role: 'owner' as const };
    const request = () => ({ requestId: randomUUID(), requestDigest: 'd' });
    const at = { orgId: fx.org.id, projectId, stage: 'in-processing', questionId: 'Q-IP-04' };
    await testDb.projectMetadata.create({ data: { orgId: fx.org.id, projectId, developmentStage: 'testing', dataCollectionStarted: true } });
    const f = await testDb.finding.create({ data: { ...at, source: 'item', type: 'concern', riskArea: 'IP-02', raisedById: owner.userId, ...request() } });
    const item = await testDb.findingLine.create({ data: { ...at, areaFindingId: f.id, decisionVersionId: v!.id, type: 'concern', kind: 'examination', number: 1 } });
    const day = (d: string) => new Date(`${d}T00:00:00Z`);
    const accepted = await testDb.itemDecision.create({ data: {
      ...at, itemId: item.id, answerVersionId: v!.id, number: 1, kind: 'accepted', bearer: 'other_people', decidedOn: day('2026-12-01'), decidedByRole: 'supervisor', lastDay: day('2027-06-30'),
      endsAt: new Date('2027-06-30T21:00:00Z'), texts: '{"reason":"Small."}', enteredById: owner.userId, enteredByRole: owner.role, ...request() } });
    const m = await testDb.mitigationVersion.create({ data: {
      orgId: fx.org.id, findingId: f.id, mitigationId: randomUUID(), versionNumber: 1, what: 'Ask', ownerUserId: owner.userId, dueDate: day('2026-12-20'), status: 'done', kind: 'action', closureNote: 'Asked.',
      heldBy: 'The ethics committee', askedOn: day('2026-12-02'), enteredById: owner.userId, enteredByRole: owner.role, findingSeq: 1, ...request() } });
    await testDb.actionConfirmation.create({ data: { orgId: fx.org.id, versionId: m.id, confirmedById: fx.members.reviewer.userId, confirmedByRole: 'reviewer', ...request() } });
    await testDb.endNoticeLog.create({ data: { orgId: fx.org.id, projectId, lastDay: day('2027-06-30'), userId: owner.userId, attempt: 1, outcome: 'sent' } });
    // Whether a person turned the emails off is theirs: no notice was sent, and the file is for the organisation's administrators.
    await testDb.endNoticeLog.create({ data: { orgId: fx.org.id, projectId, lastDay: day('2027-06-30'), userId: fx.members.admin.userId, attempt: 1, outcome: 'opted_out' } });
    const json = await snapshot();
    const validate = new Ajv({ allErrors: true }).compile(JSON.parse(readFileSync('docs/formats/team-export-4.json', 'utf8')));
    expect(validate(json), JSON.stringify(validate.errors)).toBe(true);
    const p = json.projects[0]!;
    expect(p.findings).toMatchObject([{ source: 'item', type: 'concern', reportedOn: null }]);
    expect(p.findingLines).toMatchObject([{ id: item.id, type: 'concern', kind: 'examination', number: 1, due: null }]);
    expect(p.itemDecisions).toMatchObject([{ id: accepted.id, itemId: item.id, kind: 'accepted', decidedOn: '2026-12-01', lastDay: '2027-06-30', endsAt: '2027-06-30T21:00:00.000Z', texts: '{"reason":"Small."}' }]);
    expect(p.projectFacts.map((x) => [x.fact, x.value])).toEqual([['data_collection_started', 'true'], ['development_stage', 'testing']]);
    expect(p.mitigationVersions).toMatchObject([{ heldBy: 'The ethics committee', askedOn: '2026-12-02' }]);
    expect(p.actionConfirmations).toMatchObject([{ versionId: m.id, confirmedById: fx.members.reviewer.userId }]);
    expect(p.endNotices).toMatchObject([{ lastDay: '2027-06-30', outcome: 'sent' }]);
  });
  it('an answer that a body waived has the words the person chose, not those of "not yet"', async () => {
    await useFixtureContent('0.0.8-fixture');
    await gate(fx, projectId, 'yes');
    await answer(fx, projectId, 'Q-PP-13', { status: 'not_yet', waived: true });
    const v = (await snapshot()).projects[0]!.decisionVersions.find((x) => x.questionId === 'Q-PP-13');
    expect(v).toMatchObject({ status: 'not_yet', answerCode: 'waived', answerLabel: 'No, a body waived it' });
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
