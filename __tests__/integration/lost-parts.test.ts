import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AnswerParts, Stage } from '@/types/record';
import { runningContent } from '@/lib/content/loader';
import { saveDecision, withdrawDecision } from '@/lib/data/decisions';
import { requestDigest } from '@/lib/data/idempotency';
import { PARTS_NOT_HELD } from '@/lib/decision/heldBeyond';
import { parseSaveDecisionRequest } from '@/lib/decision/parse';
import { useFixtureContent } from '../helpers/content';
import { resetDb, testDb } from '../helpers/db';
import { addProject, addStageReview, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';
import { sealFixture } from '../helpers/sealFixture';
import { withTriggersDisabled } from '../helpers/triggers';

/** An answer recorded under later questions, with an earlier version of them running (FR-DEC-01, FR-REV-02). */
vi.setConfig({ testTimeout: 60_000 });
const switchContent = useFixtureContent;
let fx: OrgFixture;
let project: string;
const actor = () => ({ userId: fx.members.owner.userId, role: 'owner' as const });
const stageOf = (q: string): Stage => (q.startsWith('Q-IP') ? 'in-processing' : q.startsWith('Q-PO') ? 'post-processing' : 'pre-processing');
const versions = (questionId: string) => testDb.decisionVersion.count({ where: { projectId: project, questionId } });

async function save(questionId: string, parts: AnswerParts | undefined, over: Record<string, unknown> = {}): Promise<string> {
  const base = await versions(questionId);
  const asks = runningContent().questions.get(questionId)?.answerParts !== undefined;
  const body = parseSaveDecisionRequest({
    requestId: randomUUID(), stage: stageOf(questionId), questionId, baseVersionNumber: base === 0 ? null : base, contentSemver: runningContent().semver, status: 'done',
    scopeAnswer: null, optionsInPlace: [], reasonCode: null, reason: `Reason ${base}.`, decidedBy: { kind: 'member', userId: fx.members.owner.userId }, declaredDate: '2026-12-20',
    evidenceIds: [], ...(asks && { parts: parts ?? { codes: {}, texts: {} } }), ...over,
  });
  return (await saveDecision(ctxFor(fx, 'owner'), actor(), { ...body, projectId: project }, requestDigest({ path: { id: project }, body }))).value.id;
}
async function withdraw(questionId: string): Promise<void> {
  const a = { requestId: randomUUID(), stage: stageOf(questionId), baseVersionNumber: await versions(questionId), withdrawalCode: 'entered_in_error' as const, reason: 'A mistake.' };
  await withdrawDecision(ctxFor(fx, 'owner'), actor(), { ...a, projectId: project, questionId }, requestDigest({ path: { id: project, questionId }, body: a }));
}
const seal = async (stage: Stage) => sealFixture(fx, (await addStageReview(fx, project, { stage })).id, { projectId: project });
const eraseTexts = (id: string) => testDb.$transaction(async (tx) => {
  await tx.$executeRawUnsafe('SET LOCAL ROLE makrai_operator_fn');
  await tx.$executeRaw`SELECT erase_text_field(${fx.org.id}, 'decision_versions', ${id}, 'partTexts', 'PRIV-01', 'TEST-1')`;
});
const textOf = (q: string): string => runningContent().questions.get(q)!.text;
const refusal = (q: string) => ({ status: 409, code: 'parts_not_held', message: PARTS_NOT_HELD.answer(textOf(q)) });

beforeEach(async () => {
  await resetDb();
  await switchContent('0.0.3-fixture');
  await switchContent('0.0.5-fixture');
  await switchContent('0.0.6-fixture');
  fx = await buildOrg();
  project = (await addProject(fx)).id;
});

describe('an earlier version of the questions running', () => {
  it.each([
    ['codes', { codes: { basis: 'record' }, texts: {} }, false],
    ['texts', { codes: {}, texts: { threshold: 'A gap of 5 points.' } }, false],
    ['codes and erased texts', { codes: { basis: 'record' }, texts: { threshold: 'A gap of 5 points.' } }, true],
    ['erased texts', { codes: {}, texts: { threshold: 'A gap of 5 points.' } }, true],
  ] as Array<[string, AnswerParts, boolean]>)('an answer that holds %s is not replaced, withdrawn or sealed without them', async (_n, parts, erased) => {
    const id = await save('Q-IP-04', parts);
    if (erased) await eraseTexts(id);
    await switchContent('0.0.3-fixture');
    await expect(save('Q-IP-04', undefined)).rejects.toMatchObject(refusal('Q-IP-04'));
    await expect(withdraw('Q-IP-04')).rejects.toMatchObject({ ...refusal('Q-IP-04'), message: PARTS_NOT_HELD.withdrawal(textOf('Q-IP-04')) });
    await expect(seal('in-processing')).rejects.toMatchObject({ status: 409, code: 'parts_not_held', message: PARTS_NOT_HELD.stage([textOf('Q-IP-04')]) });
    expect(await versions('Q-IP-04')).toBe(1);
    expect(await testDb.seal.count()).toBe(0);
    // Under the version it was given in, everything goes through again.
    await switchContent('0.0.6-fixture');
    await save('Q-IP-04', { codes: { result: 'none' }, texts: {} });
    await seal('in-processing');
    await withdraw('Q-IP-04');
  });

  it('an answer that holds none works in every way, whatever its earlier versions held', async () => {
    await save('Q-IP-04', { codes: {}, texts: {} });
    await save('Q-IP-08', undefined);
    await save('Q-PO-01', { codes: { basis: 'record' }, texts: {} });
    await save('Q-PO-01', undefined, { status: 'not_yet', reasonCode: 'ny_planned_later' });
    await switchContent('0.0.3-fixture');
    for (const s of ['in-processing', 'post-processing'] as const) await seal(s);
    await save('Q-IP-04', undefined);
    for (const q of ['Q-IP-08', 'Q-PO-01']) await withdraw(q);
  });

  it('stops the seal of its own stage alone, and names each question', async () => {
    await save('Q-IP-04', { codes: { result: 'none' }, texts: {} });
    await save('Q-PO-01', { codes: { basis: 'record' }, texts: {} });
    await save('Q-PO-02', { codes: { basis: 'record' }, texts: {} });
    await save('Q-PO-03', undefined);
    await switchContent('0.0.3-fixture');
    await save('Q-PP-02', undefined);
    await seal('pre-processing');
    await expect(seal('post-processing')).rejects.toMatchObject({ code: 'parts_not_held', message: PARTS_NOT_HELD.stage([textOf('Q-PO-01'), textOf('Q-PO-02')]) });
  });

  it('a question that the personal data answer switches off does not stop the seal', async () => {
    await save('Q-PP-GATE-SENSITIVE', undefined, { status: null, scopeAnswer: 'yes' });
    await save('Q-PP-13', { codes: { basis: 'record' }, texts: {} });
    await switchContent('0.0.3-fixture');
    await expect(seal('pre-processing')).rejects.toMatchObject({ code: 'parts_not_held' });
    await save('Q-PP-GATE-SENSITIVE', undefined, { status: null, scopeAnswer: 'no' });
    await seal('pre-processing');
  });

  it.each([[true, false], [false, true], [null, true]] as const)('a "No" to personal data that the project form contradicts switches nothing off: the form says %s, sealed %s', async (form, sealed) => {
    await switchContent('0.0.8-fixture');
    await switchContent('0.0.9-fixture');
    await save('Q-PP-GATE-SENSITIVE', undefined, { status: null, scopeAnswer: 'yes' });
    const id = await save('Q-PP-14', undefined, { status: 'not_yet', reasonCode: 'ny_planned_later' });
    await withTriggersDisabled('decision_versions', () => testDb.decisionVersion.updateMany({ where: { id }, data: { partCodes: { of_a_later_version: 'x' } } }));
    await save('Q-PP-GATE-SENSITIVE', undefined, { status: null, scopeAnswer: 'no' });
    if (form !== null) await testDb.projectMetadata.create({ data: { orgId: fx.org.id, projectId: project, processesPersonalData: form } });
    await switchContent('0.0.8-fixture');
    if (sealed) await seal('pre-processing');
    else await expect(seal('pre-processing')).rejects.toMatchObject({ code: 'parts_not_held', message: PARTS_NOT_HELD.stage([textOf('Q-PP-14')]) });
  });

  it('back by one small version, only what that version cannot hold is refused', async () => {
    await save('Q-IP-04', { codes: { result: 'none', basis: 'record' }, texts: {} });
    await save('Q-PO-01', { codes: { basis: 'record' }, texts: { in_place: 'A weekly report.' } });
    await switchContent('0.0.5-fixture');
    await expect(save('Q-IP-04', { codes: { result: 'none' }, texts: {} })).rejects.toMatchObject(refusal('Q-IP-04'));
    await save('Q-PO-01', { codes: {}, texts: { in_place: 'A monthly report.' } });
  });

  it('a page that is behind another person\'s save hears of that save first', async () => {
    await save('Q-IP-04', { codes: { basis: 'record' }, texts: {} });
    await switchContent('0.0.3-fixture');
    await expect(save('Q-IP-04', undefined, { baseVersionNumber: null })).rejects.toMatchObject({ code: 'base_version_moved' });
  });
});

describe('a later version running', () => {
  it('an answer whose part it no longer asks for can be changed and sealed', async () => {
    await switchContent('0.0.5-fixture');
    await save('Q-PO-02', { codes: { basis: 'record' }, texts: { in_place: 'A weekly report.' } });
    await switchContent('0.0.6-fixture');
    await seal('post-processing');
    await save('Q-PO-02', { codes: { basis: 'record' }, texts: {} });
  });
});
