import { readStagePlanRows } from '@/lib/seal/reads';
import { createHash, randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import Ajv from 'ajv';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { OrgRole } from '@prisma/client';
import { loadContent } from '@/lib/content/loader';
import { liveDecisionRows, readDocumentSnapshot, readDraftRecord } from '@/lib/data/documents';
import { loadRecords } from '@/lib/data/findingRecords';
import { lineStates } from '@/lib/data/oldFindings';
import { confirmAction } from '@/lib/data/actionConfirmations';
import { acceptRisk, addMitigation, reopenFinding } from '@/lib/data/findings';
import { requestDigest } from '@/lib/data/idempotency';
import { changedSinceSeal } from '@/lib/data/reviews';
import { sealStageReview } from '@/lib/data/seals';
import { raiseTeamFinding } from '@/lib/data/teamFindings';
import { withOrg } from '@/lib/data/tenant';
import { canonicalManifestBytes, fingerprintHex } from '@/lib/integrity/canonical.mjs';
import { SEAL_SOURCE_SQL, checkSealRows, manifestFromRows, type SealSourceRows, type TombstoneRow } from '@/lib/integrity/sealCheck.mjs';
import { readStageRows, stagePlan } from '@/lib/seal/manifest';
import type { SealManifestV3 } from '@/types/seal';
import type { Stage } from '@/types/record';
import type { LoadedContent } from '@/types/content';
import { resetDb, testDb } from '../helpers/db';
import { withTriggersDisabled } from '../helpers/triggers';
import { useFixtureContent as publishFixtureContent } from '../helpers/content';
import { answer, BOXES, decide, decideOnFinding, end, gate, stageIs, type Answer, statesUse } from '../helpers/itemSave';
import { addEvidence, addProject, addStageReview, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

/**
 * Seals of stages with open items (FR-REV-02, 03, 05, 06): what each names and says is what the application says of the same rows at that
 * moment. Every record here is saved through the services that the pages use.
 */
let fx: OrgFixture;
let p: string;
beforeEach(async () => { await resetDb(); await publishFixtureContent('0.0.3-fixture'); fx = await buildOrg(); p = (await addProject(fx)).id; });

const actor = (role: OrgRole) => ({ userId: fx.members[role].userId, role });
const release = () => publishFixtureContent('0.0.8-fixture');
const say = async (answers: Record<string, Answer>) => { for (const [q, a] of Object.entries(answers)) await answer(fx, p, q, a); };
/** The finding from before findings had types that holds the question: its area's, or its own. */
const old = (questionId: string) => testDb.finding.findFirstOrThrow({ where: { projectId: p, OR: [{ source: 'shortfall', questionId }, { source: 'area', lines: { some: { questionId } } }] } });
const act = (findingId: string, status: 'planned' | 'done', more: object = {}) => {
  const b = {
    requestId: randomUUID(), what: 'Fix it.', ownerUserId: fx.members.owner.userId, dueDate: '2099-01-31', status, followsControl: null,
    closureNote: status === 'done' ? 'It was done.' : null, cancelReason: null, evidenceIds: [], ...more,
  };
  return addMitigation(ctxFor(fx, 'owner'), actor('owner'), { ...b, projectId: p, findingId }, requestDigest(b));
};
const confirm = (findingId: string, v: { mitigationId: string; versionNumber: number }, evidenceId: string | null = null) => {
  const b = { requestId: randomUUID(), versionNumber: v.versionNumber, evidenceId };
  return confirmAction(ctxFor(fx, 'admin'), actor('admin'), { ...b, projectId: p, findingId, mitigationId: v.mitigationId }, requestDigest(b));
};
const raiseByHand = async () => {
  const b = { requestId: randomUUID(), stage: 'pre-processing' as const, title: 'A complaint', description: 'A clinic called.', riskArea: null, questionId: null, decisionVersionId: null };
  return (await raiseTeamFinding(ctxFor(fx, 'owner'), actor('owner'), { ...b, projectId: p }, requestDigest(b))).value.id;
};

async function rowsOfOrg() {
  const all = await testDb.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`SET LOCAL TIME ZONE 'UTC'`);
    return Object.fromEntries(await Promise.all(Object.entries(SEAL_SOURCE_SQL).map(async ([t, sql]) => [t, (await tx.$queryRawUnsafe<{ r: unknown }[]>(sql, fx.org.id)).map((x) => x.r)])));
  });
  const { tombstones, ...rows } = all;
  return { rows: rows as unknown as SealSourceRows, tombstones: tombstones as TombstoneRow[] };
}
type Sealed = { reviewId: string; row: { id: string; manifest: Uint8Array; fingerprint: string; format: string }; manifest: SealManifestV3 };
const check = async (s: Sealed) => checkSealRows({ sealId: s.row.id, manifestBytes: s.row.manifest, fingerprint: s.row.fingerprint, ...(await rowsOfOrg()) });
async function sealOnly(stage: Stage = 'pre-processing'): Promise<Sealed> {
  const { id: reviewId } = await addStageReview(fx, p, { stage });
  const out = await sealStageReview(ctxFor(fx, 'reviewer'), actor('reviewer'), { requestId: randomUUID(), projectId: p, reviewId }, createHash('sha256').update(randomUUID()).digest('hex'));
  const row = await testDb.seal.findUniqueOrThrow({ where: { id: out.value.id } });
  return { reviewId, row, manifest: JSON.parse(Buffer.from(row.manifest).toString('utf8')) as SealManifestV3 };
}

const { $schema: _dialect, ...schema } = JSON.parse(readFileSync('docs/formats/seal-3.schema.json', 'utf8')) as Record<string, unknown>;
const validate = new Ajv({ allErrors: true }).compile(schema);
const byId = <T>(entries: ReadonlyArray<readonly [string, T]>) => Object.fromEntries([...entries].sort(([a], [b]) => (a < b ? -1 : 1)));

/** Seals the stage and asserts what holds of every seal: the published shape, the rows check out, nothing changed yet, and it says what the application says. */
async function seal(stage: Stage = 'pre-processing'): Promise<Sealed> {
  const s = await sealOnly(stage);
  expect(s.row.format).toBe('makrai.seal/3');
  expect(validate(s.manifest), JSON.stringify(validate.errors)).toBe(true);
  expect(await check(s)).toEqual({ kind: 'valid', erasedFields: 0, erasedFiles: 0, erasedOn: null, clockWarnings: [] });
  expect(await changedSinceSeal(ctxFor(fx, 'viewer'), s.reviewId)).toBeNull();
  const lines = await withOrg(ctxFor(fx, 'viewer'), async (tx) => lineStates(tx, p, (await loadRecords(tx, { projectId: p, stage, source: 'area' })).map((r) => ({ ...r.finding, source: 'area' as const }))));
  const records = await withOrg(ctxFor(fx, 'viewer'), (tx) => loadRecords(tx, { projectId: p, stage }));
  expect(byId(s.manifest.findings.map((f) => [f.id, f.state]))).toEqual(byId(records.map((r) => [r.finding.id, r.state])));
  const plain = (x: { state: string; by?: unknown; after?: unknown; beside?: unknown }) => ({ state: x.state, by: x.by ?? null, after: x.after ?? null, beside: x.beside ?? null });
  expect(byId(s.manifest.items.map((i) => [i.id, i.state]))).toEqual(byId(records.flatMap((r) => (r.items ?? []).map((i) => [i.id, plain(i.state)] as const))));
  expect(byId(s.manifest.findings.map((f) => [f.id, f.moved.map((m) => m.finding)]))).toEqual(byId(records.map((r) => [r.finding.id, r.old.movedTo.map((m) => m.findingId)])));
  expect(s.manifest.lines.map((l) => `${l.areaFindingId} ${l.questionId} ${l.status}`).sort()).toEqual([...lines].flatMap(([id, ls]) => ls.map((l) => `${id} ${l.questionId} ${l.status}`)).sort());
  return s;
}
const itemStates = (s: Sealed) => s.manifest.items.map((i) => `${i.question} ${i.type} ${i.number}: ${i.state.state}`).sort();
const changedAfter = async (s: Sealed) => {
  const c = await changedSinceSeal(ctxFor(fx, 'viewer'), s.reviewId);
  expect(await check(s)).toMatchObject({ kind: 'valid' });
  return c === null ? null : { questions: c.changedQuestions, findings: c.changedFindings };
};
const findingOf = (s: Sealed, question: string) => s.manifest.items.find((i) => i.question === question)!.finding;

describe('a seal of open items says what the application says', () => {
  it('items of every type, with every kind of decision', async () => {
    await release();
    await stageIs(fx, p, 'development');
    await gate(fx, p, 'yes');
    await say({ 'Q-PP-04': { status: 'not_yet' }, 'Q-PP-05': { status: 'done', result: 'concern' }, 'Q-PP-06': { status: 'partly' }, 'Q-PP-13': { status: 'not_yet', waived: true }, 'Q-PP-14': { status: 'partly' }, 'Q-PP-21': { status: 'not_yet' }, 'Q-PP-02': { status: 'not_yet' } });
    await decide(fx, p, 'Q-PP-04', 'not_examining');
    await decide(fx, p, 'Q-PP-05', 'accepted');
    await decide(fx, p, 'Q-PP-06', 'no_longer_applies');
    await decide(fx, p, 'Q-PP-14', 'exception', { covers: 'part' });
    await decide(fx, p, 'Q-PP-02', 'cannot_establish');
    const s = await seal();
    expect(itemStates(s)).toEqual([
      'Q-PP-04 unknown 1: not_examining', 'Q-PP-05 concern 1: accepted', 'Q-PP-06 general 1: ended', 'Q-PP-13 required 1: exception', 'Q-PP-14 required 1: open', 'Q-PP-21 required 1: open',
    ]);
    expect(s.manifest.itemDecisions.map((d) => d.kind).sort()).toEqual(['accepted', 'cannot_establish', 'exception', 'exception', 'no_longer_applies', 'not_examining']);
    expect(s.manifest.decisions.find((d) => d.question === 'Q-PP-13')).toMatchObject({ code: 'waived' });
    expect(Buffer.from(s.row.manifest).toString('utf8')).not.toMatch(/Research ethics|REC-114|The reason|Head of the clinic|patients/);
  });
  it('a record that only a decision links', async () => {
    await release();
    const file = await addEvidence(fx, p, { kind: 'file' });
    await say({ 'Q-PP-21': { status: 'partly' } });
    await decide(fx, p, 'Q-PP-21', 'exception', { evidenceId: file.id });
    expect((await seal()).manifest.itemDecisions.map((d) => d.evidence.map((e) => e.id))).toEqual([[file.id]]);
  });
  it('an action that waits on somebody, and one that a second person confirmed, with a record that nothing else links', async () => {
    await release();
    await say({ 'Q-PP-05': { status: 'not_yet' } });
    const findingId = (await testDb.finding.findFirstOrThrow({ where: { projectId: p } })).id;
    await act(findingId, 'planned', { held: { by: 'The ministry', askedOn: '2026-12-01' } });
    const done = (await act(findingId, 'done')).value;
    const record = await addEvidence(fx, p, { kind: 'file' });
    const c = (await confirm(findingId, done, record.id)).value.confirmation!;
    const s = await seal();
    const held = s.manifest.findings[0]!.mitigations;
    expect(held.find((m) => m.mitigationId !== done.mitigationId)).toMatchObject({ heldBy: { d: expect.any(String) }, askedOn: '2026-12-01', confirmations: [] });
    expect(held.find((m) => m.mitigationId === done.mitigationId)!.confirmations).toEqual([
      { id: expect.any(String), version: { id: done.id, number: 1 }, by: fx.members.admin.userId, byRole: 'admin', at: c.receivedAt, evidence: [expect.objectContaining({ id: record.id })] }]);
  });
  it('the whole history of an answer: a problem found, looked at again, back, and a decision ended by hand', async () => {
    await release();
    await say({ 'Q-PP-05': { status: 'not_yet' } });
    await say({ 'Q-PP-05': { status: 'done', result: 'concern' } });
    const d = await decide(fx, p, 'Q-PP-05', 'accepted');
    await end(fx, p, d.value[0]!.id);
    await say({ 'Q-PP-05': { status: 'done', result: 'none' } });
    await say({ 'Q-PP-05': { status: 'partly', result: 'concern' } });
    const s = await seal();
    expect(itemStates(s)).toEqual(['Q-PP-05 concern 1: earlier', 'Q-PP-05 concern 2: open', 'Q-PP-05 unknown 1: settled']);
    expect(s.manifest.answers.map((a) => a.number).sort()).toEqual([1, 2, 3, 4]);
  });
  it('decisions that wait while no stage is given, and one of them ended by hand meanwhile', async () => {
    await release();
    await stageIs(fx, p, 'development');
    await say({ 'Q-PP-04': { status: 'not_yet' }, 'Q-PP-05': { status: 'not_yet' } });
    const hand = await raiseByHand();
    await decide(fx, p, 'Q-PP-04', 'not_examining');
    const d = (await decide(fx, p, 'Q-PP-05', 'not_examining')).value[0]!;
    const whole = (await decideOnFinding(fx, p, hand, { bearer: 'project' })).value[0]!;
    await stageIs(fx, p, null);
    const seen = (s: Sealed) => [...itemStates(s), s.manifest.findings.find((f) => f.id === hand)!.state];
    expect(seen(await seal())).toEqual(['Q-PP-04 unknown 1: open', 'Q-PP-05 unknown 1: open', 'open']);
    await end(fx, p, d.id);
    await end(fx, p, whole.id);
    expect(seen(await seal())).toEqual(['Q-PP-04 unknown 1: open', 'Q-PP-05 unknown 1: open', 'open']);
    await stageIs(fx, p, 'development');
    expect(seen(await seal())).toEqual(['Q-PP-04 unknown 1: not_examining', 'Q-PP-05 unknown 1: open', 'open']);
  });
  it('a safeguard that waits for the first use, and one that is due', async () => {
    await release();
    await stageIs(fx, p, 'testing');
    await say({ 'Q-PO-03': { status: 'not_yet' } });
    expect(itemStates(await seal('post-processing'))).toEqual(['Q-PO-03 not_in_place 1: later']);
    await stageIs(fx, p, 'deployed');
    expect(itemStates(await seal('post-processing'))).toEqual(['Q-PO-03 not_in_place 1: open']);
  });
  it('the personal data answer: "No" settles, and the project\'s form has the last word', async () => {
    await release();
    await gate(fx, p, 'yes');
    await say({ 'Q-PP-13': { status: 'not_yet' } });
    await gate(fx, p, 'no');
    expect(itemStates(await seal())).toEqual(['Q-PP-13 required 1: settled']);
    const at = { orgId: fx.org.id, projectId: p };
    await testDb.projectMetadata.upsert({ where: { orgId_projectId: at }, create: { ...at, processesPersonalData: true }, update: { processesPersonalData: true } });
    await seal();
    await testDb.projectMetadata.update({ where: { orgId_projectId: at }, data: { processesPersonalData: false } });
    await seal();
  });
  it('the line of an older finding follows the same rule', async () => {
    await say({ 'Q-PP-13': { status: 'partly' } });
    await release();
    await gate(fx, p, 'no');
    expect((await seal()).manifest.lines.map((l) => l.status)).toEqual(['in_place']);
    await testDb.projectMetadata.create({ data: { orgId: fx.org.id, projectId: p, processesPersonalData: true } });
    expect((await seal()).manifest.lines.map((l) => l.status)).toEqual(['short']);
  });
  it.each(['0.0.3-fixture', '0.0.2-fixture'] as const)('older findings from %s: some questions moved, one accepted until a day, one accepted for good, one closed by an action, one by hand', async (from) => {
    await publishFixtureContent(from);
    await say({ 'Q-PP-04': { status: 'partly' }, 'Q-PP-05': { status: 'not_yet' } });
    const first = await old('Q-PP-04');
    await say({ 'Q-PP-02': { status: 'partly' } });
    const second = await old('Q-PP-02');
    const r = { requestId: randomUUID(), mode: 'accept' as const, acceptedBy: { kind: 'member' as const, userId: fx.members.owner.userId }, reason: 'Small.', lookAgainOn: null, lookAgainNote: null };
    await acceptRisk(ctxFor(fx, 'owner'), actor('owner'), { ...r, projectId: p, findingId: second.id }, requestDigest(r));
    await say({ 'Q-IP-01': { status: 'partly' } });
    await release();
    await seal();
    await say({ 'Q-PP-05': { status: 'partly' } });
    await act(first.id, 'planned');
    const hand = await raiseByHand();
    await stageIs(fx, p, 'development');
    await decideOnFinding(fx, p, hand, { bearer: 'project' });
    const s = await seal();
    expect(s.manifest.findings.find((f) => f.id === hand)!.state).toBe('accepted');
    expect(s.manifest.findings.flatMap((f) => f.moved.map((m) => m.question))).toEqual(['Q-PP-05']);
    await decideOnFinding(fx, p, first.id);
    await seal();
    const b = { requestId: randomUUID(), reason: 'It is back.', eventCode: null };
    await reopenFinding(ctxFor(fx, 'owner'), actor('owner'), { ...b, projectId: p, findingId: first.id }, requestDigest(b));
    await seal();
    await say({ 'Q-PP-04': { status: 'done', result: 'none' }, 'Q-PP-02': { status: 'not_yet' } });
    await seal();
    await seal('in-processing');
  });
  it('an item raised from an answer of an earlier version keeps the kind it was raised with, when a later version changes the question', async () => {
    await publishFixtureContent('0.0.3-fixture');
    await say({ 'Q-PO-03': { status: 'not_yet' } });
    const f = await testDb.finding.findFirstOrThrow({ where: { projectId: p, source: 'area' } });
    await release();
    await act(f.id, 'done');
    await publishFixtureContent('0.0.9-fixture');
    const s = await seal('post-processing');
    expect(itemStates(s)).toEqual(['Q-PO-03 not_in_place 1: open']);
    expect(s.manifest.answers.map((x) => x.kind)).toEqual(['safeguard']);
  });
  it('a stage that holds an item is never sealed in the second format, whatever the running questions are', async () => {
    await release();
    await say({ 'Q-PP-04': { status: 'not_yet' } });
    await publishFixtureContent('0.0.3-fixture');
    expect((await sealOnly()).row.format).toBe('makrai.seal/3');
  });
});

describe('changed since the seal', () => {
  it('by a new item, a decision on an item, on a question or on an older finding', async () => {
    await say({ 'Q-PP-02': { status: 'partly' } });
    const area = (await old('Q-PP-02')).id;
    await release();
    await stageIs(fx, p, 'development');
    await say({ 'Q-PP-04': { status: 'not_yet' } });
    let s = await seal();
    await decide(fx, p, 'Q-PP-04', 'not_examining');
    expect(await changedAfter(s)).toEqual({ questions: [], findings: [findingOf(s, 'Q-PP-04')] });
    s = await seal();
    await decide(fx, p, 'Q-PP-04', 'cannot_establish', { goOn: 'gap_stated' });
    expect(await changedAfter(s)).toEqual({ questions: ['Q-PP-04'], findings: [] });
    s = await seal();
    await decideOnFinding(fx, p, area);
    expect(await changedAfter(s)).toEqual({ questions: [], findings: [area] });
    s = await seal();
    await say({ 'Q-PP-21': { status: 'not_yet' } });
    expect(await changedAfter(s)).toMatchObject({ questions: ['Q-PP-21'], findings: [(await seal()).manifest.items.find((i) => i.question === 'Q-PP-21')!.finding] });
  });
  it('by nobody\'s save in the stage: the system came into use, and what rested on that reads differently', async () => {
    await release();
    await stageIs(fx, p, 'testing');
    await say({ 'Q-PO-03': { status: 'not_yet' }, 'Q-PP-05': { status: 'done', result: 'concern' }, 'Q-PP-04': { status: 'not_yet' } });
    await decide(fx, p, 'Q-PP-05', 'accepted', { bearer: 'project' });
    const [pre, post] = [await seal(), await seal('post-processing')];
    await stageIs(fx, p, 'development');
    // A new fact alone changes nothing that the seal says.
    expect([await changedAfter(pre), await changedAfter(post)]).toEqual([null, null]);
    await stageIs(fx, p, 'deployed');
    expect(await changedAfter(pre)).toEqual({ questions: [], findings: [findingOf(pre, 'Q-PP-05')] });
    expect(await changedAfter(post)).toEqual({ questions: [], findings: [findingOf(post, 'Q-PO-03')] });
  });
  it('by a second person who confirms an action', async () => {
    await release();
    await say({ 'Q-PP-05': { status: 'not_yet' } });
    const findingId = (await testDb.finding.findFirstOrThrow({ where: { projectId: p } })).id;
    const done = (await act(findingId, 'done')).value;
    const s = await seal();
    await confirm(findingId, done);
    expect(await changedAfter(s)).toEqual({ questions: [], findings: [findingId] });
    expect((await check(s)).kind).toBe('valid');
    await seal();
  });
  it('an item that is new to a seal of the second format', async () => {
    await say({ 'Q-PP-04': { status: 'partly' } });
    const s = await sealOnly();
    expect(s.row.format).toBe('makrai.seal/2');
    await release();
    expect(await changedAfter(s)).toBeNull();
    await say({ 'Q-PP-04': { status: 'not_yet' } });
    const [item] = await testDb.findingLine.findMany({ where: { projectId: p, type: { not: null } } });
    expect((await changedAfter(s))!.findings).toContain(item!.areaFindingId);
  });
});

describe('changed since the seal: what one thing alone says', () => {
  /** What the review page says on another day; rows and their times stay as they are. */
  const onDay = async (day: string, s: Sealed) => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${day}T09:00:00Z`) });
    try { return await changedAfter(s); } finally { vi.useRealTimers(); }
  };
  it('one of two items of a finding that stays open: the system came into use', async () => {
    await release();
    await stageIs(fx, p, 'testing');
    await say({ 'Q-PO-01': { status: 'not_yet' }, 'Q-PO-02': { status: 'not_yet' } });
    await stageIs(fx, p, 'deployed');
    await decide(fx, p, 'Q-PO-01', 'accepted');
    const s = await seal('post-processing');
    expect(s.manifest.findings.map((f) => f.state)).toEqual(['open']);
    expect(await onDay('2099-06-30', s)).toBeNull();
    expect(await onDay('2099-07-02', s)).toEqual({ questions: [], findings: [findingOf(s, 'Q-PO-01')] });
  });
  it('an exception for a part reaches its last day beside a question that is open all the while', async () => {
    await release();
    await answer(fx, p, 'Q-PP-21', { status: 'not_yet' }, { extra: { exception: { ...BOXES, covers: 'part', lastDay: '2099-06-30', noLastDay: false } } });
    const s = await seal();
    expect(s.manifest.items[0]!.state).toMatchObject({ state: 'open', beside: expect.anything() });
    expect(await onDay('2099-06-30', s)).toBeNull();
    expect(await onDay('2099-07-02', s)).toEqual({ questions: [], findings: [findingOf(s, 'Q-PP-21')] });
  });
  it('an acceptance of an older finding reaches its last day', async () => {
    await say({ 'Q-PP-15': { status: 'partly' } });
    await release();
    const area = (await old('Q-PP-15')).id;
    await decideOnFinding(fx, p, area);
    const s = await seal();
    expect(await onDay('2099-06-30', s)).toBeNull();
    expect(await onDay('2099-07-02', s)).toEqual({ questions: [], findings: [area] });
  });
  it('the same decision taken again, on an item and on an older finding, reads "accepted" as before and is another decision', async () => {
    await say({ 'Q-PP-15': { status: 'partly' } });
    await release();
    const area = (await old('Q-PP-15')).id;
    await say({ 'Q-PP-05': { status: 'done', result: 'concern' } });
    await decide(fx, p, 'Q-PP-05', 'accepted');
    await decideOnFinding(fx, p, area);
    const s = await seal();
    await decide(fx, p, 'Q-PP-05', 'accepted', { reason: 'Looked at again.' });
    expect(await changedAfter(s)).toEqual({ questions: [], findings: [findingOf(s, 'Q-PP-05')] });
    const t = await seal();
    await decideOnFinding(fx, p, area, { reason: 'Looked at again.' });
    expect(await changedAfter(t)).toEqual({ questions: [], findings: [area] });
  });
  it('a decision on an older finding that a seal of the second format holds', async () => {
    await say({ 'Q-PP-15': { status: 'partly' } });
    const s = await sealOnly();
    expect(s.row.format).toBe('makrai.seal/2');
    await release();
    const area = (await old('Q-PP-15')).id;
    await decideOnFinding(fx, p, area);
    expect(await changedAfter(s)).toEqual({ questions: [], findings: [area] });
  });
  it('a decision in another stage is no matter of this one, and is not in its seal', async () => {
    await release();
    await say({ 'Q-PP-05': { status: 'done', result: 'concern' }, 'Q-IP-21': { status: 'not_yet' } });
    await decide(fx, p, 'Q-PP-05', 'accepted');
    const s = await seal();
    await decide(fx, p, 'Q-IP-21', 'accepted');
    expect(await changedAfter(s)).toBeNull();
    expect((await seal()).manifest.itemDecisions.map((d) => d.question)).toEqual(['Q-PP-05']);
  });
  it('a question that the running content no longer holds takes its finding along', async () => {
    await release();
    await say({ 'Q-IP-25': { status: 'not_yet' } });
    const s = await seal('in-processing');
    await publishFixtureContent('0.0.5-fixture');
    expect(await changedAfter(s)).toEqual({ questions: ['Q-IP-25'], findings: [findingOf(s, 'Q-IP-25')] });
  });
  it('a question that cannot be found out has its answers in the seal from the one that the person saw, also where it raises nothing', async () => {
    await release();
    await say({ 'Q-PP-02': { status: 'not_yet' } });
    await say({ 'Q-PP-02': { status: 'partly' } });
    await decide(fx, p, 'Q-PP-02', 'cannot_establish');
    await say({ 'Q-PP-02': { status: 'done' } });
    await decide(fx, p, 'Q-PP-03', 'cannot_establish');
    await say({ 'Q-PP-03': { status: 'not_yet' } });
    const s = await seal();
    expect(s.manifest.items).toEqual([]);
    expect(s.manifest.answers.map((a) => [a.question, a.number, a.status, a.kind]).sort()).toEqual([['Q-PP-02', 2, 'partly', 'record'], ['Q-PP-02', 3, 'done', 'record'], ['Q-PP-03', 1, 'not_yet', 'record']]);
    expect(await check(s)).toMatchObject({ kind: 'valid' });
  });
  it('an answer missing behind such a record is a gap', async () => {
    await release();
    for (const status of ['not_yet', 'partly', 'done'] as const) { await say({ 'Q-PP-02': { status } }); if (status === 'not_yet') await decide(fx, p, 'Q-PP-02', 'cannot_establish'); }
    const s = await seal();
    const without = canonicalManifestBytes({ ...s.manifest, answers: s.manifest.answers.filter((x) => x.number !== 2) });
    expect(s.manifest.answers.map((x) => x.number).sort()).toEqual([1, 2, 3]);
    const last = s.manifest.answers.find((x) => x.number === 3)!.id;
    expect(checkSealRows({ sealId: s.row.id, manifestBytes: without, fingerprint: fingerprintHex(without), ...(await rowsOfOrg()) })).toMatchObject({ kind: 'mismatch', firstDifference: `answers[${last}].number` });
  });
  it('the last answer missing behind such a record, or all of them, is no valid seal, with an open item and without one', async () => {
    await release();
    for (const [q, answers] of [['Q-PP-02', ['not_yet', 'partly', 'done']], ['Q-PP-21', ['not_yet', 'partly']]] as const) {
      for (const status of answers) { await say({ [q]: { status } }); if (status === 'not_yet') await decide(fx, p, q, 'cannot_establish'); }
    }
    const s = await seal();
    const rows = await rowsOfOrg();
    const kindWithout = (gone: (x: SealManifestV3['answers'][number]) => boolean) => {
      const bytes = canonicalManifestBytes({ ...s.manifest, answers: s.manifest.answers.filter((x) => !gone(x)) });
      return checkSealRows({ sealId: s.row.id, manifestBytes: bytes, fingerprint: fingerprintHex(bytes), ...rows }).kind;
    };
    expect(kindWithout(() => false)).toBe('valid');
    for (const [q, last] of [['Q-PP-02', 3], ['Q-PP-21', 2]] as const) {
      for (const from of [last, last - 1, 1]) expect([q, from, kindWithout((x) => x.question === q && x.number >= from)]).toEqual([q, from, 'mismatch']);
    }
  });
  it('is planned alike from the few columns that the comparison reads, and a read without the kind of a decision is refused', async () => {
    await release();
    for (const status of ['not_yet', 'partly', 'done'] as const) { await say({ 'Q-PP-02': { status } }); if (status === 'partly') await decide(fx, p, 'Q-PP-02', 'cannot_establish'); }
    const at = { stage: 'pre-processing' as const, content: loadContent('0.0.8-fixture') };
    const [full, narrow] = await withOrg(ctxFor(fx, 'viewer'), async (tx) => [await readStageRows(tx, p, at.stage), await readStagePlanRows(tx, p, at.stage)]);
    expect(stagePlan(full, at).answers).toHaveLength(2);
    expect(stagePlan(narrow, at)).toEqual(stagePlan(full, at));
    expect(() => stagePlan({ ...narrow, item_decisions: narrow.item_decisions.map(({ kind: _kind, ...r }) => r) }, at)).toThrow(/without its kind/);
  });
  it('every answer names the version of the questions that it was given under', async () => {
    await say({ 'Q-PP-13': { status: 'partly' } });
    await release();
    await say({ 'Q-PP-13': { status: 'not_yet' }, 'Q-PP-05': { status: 'not_yet' } });
    await say({ 'Q-PP-05': { status: 'done', result: 'concern' } });
    const { manifest } = await seal();
    expect(manifest.answers.length).toBe(3);
    expect(manifest.answers.every((a) => a.content.semver === '0.0.8-fixture' && a.content.contentHash === manifest.content.contentHash)).toBe(true);

    await say({ 'Q-PP-02': { status: 'not_yet' } });
    await decide(fx, p, 'Q-PP-02', 'cannot_establish');
    await publishFixtureContent('0.0.9-fixture');
    await say({ 'Q-PP-02': { status: 'done' } });
    const later = (await seal()).manifest.answers.filter((a) => a.question === 'Q-PP-02').sort((a, b) => a.number - b.number);
    expect(later.map((a) => a.content.semver)).toEqual(['0.0.8-fixture', '0.0.9-fixture']);
  });
  it('what a team goes on without, after it could not establish something, is in the seal', async () => {
    await release();
    await say({ 'Q-PP-04': { status: 'not_yet' } });
    await decide(fx, p, 'Q-PP-04', 'cannot_establish', { goOn: 'gap_stated' });
    expect((await seal()).manifest.itemDecisions.map((d) => d.goOn)).toEqual(['gap_stated']);
  });
});

describe('a question with an item that the running questions no longer hold', () => {
  const without = (c: LoadedContent, id: string): LoadedContent => ({ ...c, questions: new Map([...c.questions].filter(([q]) => q !== id)) });
  it('leaves the draft with everything of its own, and the draft can still be built', async () => {
    await say({ 'Q-PP-05': { status: 'partly' } });
    await release();
    await stageIs(fx, p, 'development');
    await say({ 'Q-PP-04': { status: 'not_yet' }, 'Q-PP-05': { status: 'not_yet' }, 'Q-PP-06': { status: 'partly' } });
    await decide(fx, p, 'Q-PP-04', 'not_examining');
    await decide(fx, p, 'Q-PP-04', 'cannot_establish', { goOn: 'gap_stated' });
    const less = without(loadContent('0.0.8-fixture'), 'Q-PP-04');
    const rows = await withOrg(ctxFor(fx, 'viewer'), (tx) => readStageRows(tx, p, 'pre-processing'));
    expect(() => stagePlan(rows, { stage: 'pre-processing', content: less })).toThrow(/Q-PP-04/);
    const live = liveDecisionRows(rows, less);
    const { rows: all } = await rowsOfOrg();
    const { id: reviewId } = await addStageReview(fx, p, { stage: 'pre-processing' });
    const header = { id: 'draft', orgId: fx.org.id, stageReviewId: reviewId, sealNumber: 1, contentVersionId: (all.framework_versions[0] as { id: string }).id, sealedById: 'u', sealedByRole: 'reviewer', sealedAt: new Date().toISOString() };
    const review = await rowsOfOrg();
    const m = manifestFromRows({ ...live.rows, stage_reviews: review.rows.stage_reviews, seals: [header] }, { sealId: 'draft', ...stagePlan(live.rows, { stage: 'pre-processing', content: less }) }) as SealManifestV3;
    expect(m.items.map((i) => i.question).sort()).toEqual(['Q-PP-05', 'Q-PP-06']);
    expect(m.itemDecisions).toEqual([]);
    expect(m.findings.filter((f) => f.source === 'item').every((f) => m.items.some((i) => i.finding === f.id))).toBe(true);
  });
  it('a finding whose only question is gone leaves with it', async () => {
    await release();
    await say({ 'Q-PP-04': { status: 'not_yet' }, 'Q-PP-06': { status: 'partly' } });
    const gone = await testDb.findingLine.findFirstOrThrow({ where: { projectId: p, questionId: 'Q-PP-04' } });
    await confirm(gone.areaFindingId, (await act(gone.areaFindingId, 'done')).value, (await addEvidence(fx, p, { kind: 'file' })).id);
    const less = without(loadContent('0.0.8-fixture'), 'Q-PP-04');
    const live = liveDecisionRows(await withOrg(ctxFor(fx, 'viewer'), (tx) => readStageRows(tx, p, 'pre-processing')), less);
    const left = await testDb.findingLine.findFirstOrThrow({ where: { projectId: p, questionId: 'Q-PP-06' } });
    expect(stagePlan(live.rows, { stage: 'pre-processing', content: less }).ids).toMatchObject({ findings: [left.areaFindingId], confirmations: [], evidence: [] });
  });
  it('an older finding of one question stays, without the number of the answer that is set aside', async () => {
    await publishFixtureContent('0.0.2-fixture');
    await say({ 'Q-PP-04': { status: 'partly' } });
    await release();
    const less = without(loadContent('0.0.8-fixture'), 'Q-PP-04');
    const live = liveDecisionRows(await withOrg(ctxFor(fx, 'viewer'), (tx) => readStageRows(tx, p, 'pre-processing')), less);
    expect(stagePlan(live.rows, { stage: 'pre-processing', content: less }).ids).toMatchObject({ history: [], findings: [(await old('Q-PP-04')).id] });
  });
  it('the draft record of a stage with items reads the same states as a seal', async () => {
    await release();
    await say({ 'Q-PP-04': { status: 'not_yet' }, 'Q-PP-05': { status: 'done', result: 'concern' } });
    const draft = await withOrg(ctxFor(fx, 'viewer'), (tx) => readDraftRecord(tx, p, actor('viewer')), { isolationLevel: 'RepeatableRead' });
    const s = await seal();
    const m = draft.stages['pre-processing'].manifest as SealManifestV3;
    expect(m.items.map((i) => [i.id, i.state])).toEqual(s.manifest.items.map((i) => [i.id, i.state]));
  });
});

describe('damage and erasure after the seal', () => {
  it('NFR-INT-07: the nightly check reads it from copies of its five files alone, as the host has them', async () => {
    await release();
    await stageIs(fx, p, 'development');
    await say({ 'Q-PP-05': { status: 'done', result: 'concern' }, 'Q-PP-04': { status: 'not_yet' } });
    await decide(fx, p, 'Q-PP-05', 'accepted');
    // Every statement on use is in the seal, not the last one alone.
    await statesUse(fx, p, 'nobody'); await statesUse(fx, p, 'undecided');
    const s = await seal();
    const use = s.manifest.facts.filter((f) => f.fact === 'use_of_system').sort((a, b) => a.number - b.number);
    expect(use.map((f) => [f.number, f.value])).toEqual([[1, 'nobody'], [2, 'undecided']]);
    const dir = mkdtempSync(join(tmpdir(), 'seal-check-'));
    try {
      for (const f of ['ops/host/seal-check.mjs', 'lib/integrity/canonical.mjs', 'lib/integrity/sealCheck.mjs', 'lib/findings/state.mjs', 'lib/findings/itemState.mjs']) {
        mkdirSync(dirname(join(dir, f)), { recursive: true });
        copyFileSync(f, join(dir, f));
      }
      const run = async () => {
        const { rows, tombstones } = await rowsOfOrg();
        const input = Object.entries({ ...rows, tombstones }).map(([t, list]) => [`#rows ${t} ${fx.org.id}`, ...list.map((x) => JSON.stringify(x))].join('\n')).join('\n');
        const out = spawnSync(process.execPath, [join(dir, 'ops/host/seal-check.mjs'), 'check'], { input, encoding: 'utf8', cwd: dir });
        return [out.status, out.stdout.trim(), out.stderr.trim()];
      };
      const good = 'seals=1 valid=1 mismatched=0 erased_fields=0 erased_files=0';
      expect(await run()).toEqual([0, good, '']);
      const entry = s.manifest.decisions.find((d) => d.question === 'Q-PP-05') as { id: string };
      const ev = await addEvidence(fx, p, { kind: 'file' });
      await testDb.decisionEvidence.create({ data: { orgId: fx.org.id, versionId: entry.id, evidenceId: ev.id } });
      expect(await run()).toEqual([0, `${good}\nseal=${s.row.id} warnings=1 first=decisions[Q-PP-05].evidence[${ev.id}]`, '']);
      // Two of them: the line counts both. A path that is no plain path is not written to the log.
      const odd = await testDb.evidence.create({ data: { ...(await testDb.evidence.findUniqueOrThrow({ where: { id: ev.id } })), id: '!odd id', requestId: randomUUID() } });
      await testDb.decisionEvidence.create({ data: { orgId: fx.org.id, versionId: entry.id, evidenceId: odd.id } });
      expect(await run()).toEqual([0, `${good}\nseal=${s.row.id} warnings=2 first=-`, '']);
      await withTriggersDisabled('decision_evidence', async () => { await testDb.decisionEvidence.deleteMany({ where: { evidenceId: { in: [ev.id, odd.id] } } }); });
      await withTriggersDisabled('project_facts', async () => { await testDb.$executeRaw`UPDATE project_facts SET value = 'testing' WHERE "projectId" = ${p} AND fact = 'development_stage'`; });
      const { id, value } = s.manifest.facts.find((f) => f.fact === 'development_stage')!;
      expect(await run()).toEqual([1, `seals=1 valid=0 mismatched=1 erased_fields=0 erased_files=0\nseal=${s.row.id} result=mismatch first_difference=facts[${id}].value`, '']);
      await withTriggersDisabled('project_facts', async () => {
        await testDb.$executeRaw`UPDATE project_facts SET value = ${value} WHERE id = ${id}`;
        await testDb.$executeRaw`UPDATE project_facts SET value = 'yes' WHERE "projectId" = ${p} AND fact = 'use_of_system' AND number = 1`;
      });
      expect(await run()).toEqual([1, `seals=1 valid=0 mismatched=1 erased_fields=0 erased_files=0\nseal=${s.row.id} result=mismatch first_difference=facts[${use[0]!.id}].value`, '']);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
  it('a record linked to an answer or an action after the seal is not printed as part of it, and the check says so', async () => {
    await release();
    await say({ 'Q-PP-05': { status: 'done', result: 'concern' } });
    const f = (await testDb.finding.findFirstOrThrow({ where: { projectId: p, source: 'item' } })).id;
    const m = (await act(f, 'planned')).value;
    const s = await seal();
    const ev = await addEvidence(fx, p, { kind: 'file' });
    const entry = s.manifest.decisions.find((d) => d.question === 'Q-PP-05') as { id: string };
    await withOrg(ctxFor(fx, 'owner'), (tx) => tx.decisionEvidence.create({ data: { orgId: fx.org.id, versionId: entry.id, evidenceId: ev.id } }));
    await withOrg(ctxFor(fx, 'owner'), (tx) => tx.mitigationEvidence.create({ data: { orgId: fx.org.id, versionId: m.id, evidenceId: ev.id } }));
    expect(await check(s)).toMatchObject({ kind: 'valid', clockWarnings: [`decisions[Q-PP-05].evidence[${ev.id}]`, `findings[${f}].mitigations[${m.mitigationId}].evidence[${ev.id}]`] });
    const snap = await withOrg(ctxFor(fx, 'owner'), (tx) => readDocumentSnapshot(tx, { projectId: p, reviewId: s.manifest.seal.stageReviewId, sealId: s.row.id, documentType: 'data_card' }), { isolationLevel: 'RepeatableRead' });
    const own = snap.stages['pre-processing']!.decisions.get('Q-PP-05')!;
    const action = snap.stages['pre-processing']!.findings.find((x) => x.finding.id === f)!.mitigations[0]!;
    expect([own.evidence, own.row.evidenceIds, action.id, action.evidence]).toEqual([[], [], m.id, []]);
  });
  it('a row changed or gone behind the application\'s back breaks the seal', async () => {
    await release();
    await say({ 'Q-PP-05': { status: 'done', result: 'concern' }, 'Q-PP-04': { status: 'not_yet' } });
    await decide(fx, p, 'Q-PP-05', 'accepted');
    const s = await seal();
    const d = s.manifest.itemDecisions[0]!.id;
    await withTriggersDisabled('item_decisions', async () => { await testDb.$executeRaw`UPDATE item_decisions SET "endsAt" = "endsAt" + interval '1 year' WHERE id = ${d}`; });
    expect(await check(s)).toMatchObject({ kind: 'mismatch', firstDifference: `itemDecisions[${d}].endsAt` });
  });
  it.each([['item_decisions', 'texts'], ['findings', 'reportedBy'], ['findings', 'reportedHow'], ['mitigation_versions', 'heldBy']])('%s.%s erased by the operator\'s function reads as erased', async (table, field) => {
    await release();
    await say({ 'Q-PP-05': { status: 'done', result: 'concern' } });
    await decide(fx, p, 'Q-PP-05', 'accepted');
    const hand = await raiseByHand();
    await act(hand, 'planned');
    // No page writes the last three yet: the columns are filled as the migration allows them.
    await withTriggersDisabled('findings', async () => { await testDb.$executeRaw`UPDATE findings SET "reportedBy" = 'A clinic lead', "reportedHow" = 'By phone' WHERE id = ${hand}`; });
    await withTriggersDisabled('mitigation_versions', async () => { await testDb.$executeRaw`UPDATE mitigation_versions SET "heldBy" = 'The ministry', "askedOn" = '2026-12-01' WHERE "findingId" = ${hand}`; });
    const s = await seal();
    const id = table === 'item_decisions' ? s.manifest.itemDecisions[0]!.id : table === 'findings' ? hand : (await testDb.mitigationVersion.findFirstOrThrow({ where: { findingId: hand } })).id;
    await testDb.$executeRawUnsafe(`SELECT erase_text_field($1, $2, $3, $4, 'ER-1', 'INSTR-1')`, fx.org.id, table, id, field);
    expect(await check(s)).toMatchObject({ kind: 'valid', erasedFields: 1 });
    await sealOnly();
  });
});
