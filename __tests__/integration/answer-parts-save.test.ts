import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import type { OrgRole } from '@prisma/client';
import type { DecisionVersionView, SaveDecisionBody } from '@/types/api';
import type { AnswerParts } from '@/types/record';
import { currentDecisions, decisionHistory, withdrawDecision } from '@/lib/data/decisions';
import { readDraftRecord } from '@/lib/data/documents';
import { withOrg, type TenantTx } from '@/lib/data/tenant';
import { requestDigest } from '@/lib/data/idempotency';
import { runningContent } from '@/lib/content/loader';
import { REQUEST_MESSAGES } from '@/lib/decision/copy';
import { POST } from '@/app/api/v1/orgs/[slug]/projects/[id]/decisions/route';
import { resetDb, testDb } from '../helpers/db';
import { useFixtureContent, type FixtureSemver } from '../helpers/content';
import { clearSession, sessionFor } from '../helpers/authSession';
import { addProject, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

/** The parts of an answer through the save route and the readers, on the fixture whose Q-IP-04 asks for a result, what was missing and a threshold. */

let fx: OrgFixture;
let project: { id: string };
const WITH_PARTS: FixtureSemver = '0.0.5-fixture';

beforeEach(async () => {
  await resetDb();
  await useFixtureContent(WITH_PARTS);
  fx = await buildOrg();
  project = await addProject(fx);
  clearSession();
});

const CONCERN: AnswerParts = { codes: { result: 'concern' }, texts: { threshold: '5 points' } };
const NONE: AnswerParts = { codes: {}, texts: {} };
type Body = Omit<SaveDecisionBody, 'parts'> & { parts?: unknown };
const body = (parts: unknown, over: Partial<Body> = {}): Body => ({
  requestId: randomUUID(), stage: 'in-processing', questionId: 'Q-IP-04', baseVersionNumber: null, contentSemver: runningContent().semver,
  status: 'done', scopeAnswer: null, optionsInPlace: [], reasonCode: null, reason: 'Checked.', decidedBy: { kind: 'member', userId: fx.members.assessor.userId },
  declaredDate: '2026-10-12', evidenceIds: [], ...(parts !== undefined && { parts }), ...over,
});
const post = async (b: Body, role: OrgRole = 'assessor', org = fx) => {
  sessionFor(org.members[role].userId);
  const r = await POST(new NextRequest(`http://localhost/api/v1/orgs/${fx.org.slug}/projects/${project.id}/decisions`,
    { method: 'POST', body: JSON.stringify(b), headers: { 'content-type': 'application/json' } }), { params: Promise.resolve({ slug: fx.org.slug, id: project.id }) });
  return { status: r.status, json: await r.json() };
};
const saved = async (b: Body): Promise<DecisionVersionView> => {
  const r = await post(b);
  expect(r.status, JSON.stringify(r.json)).toBe(201);
  return r.json;
};
const rows = () => testDb.decisionVersion.findMany({ where: { projectId: project.id }, orderBy: { versionNumber: 'asc' } });

describe('FR-DEC-01, FR-DEC-02: saving the parts of an answer', () => {
  it('stores the codes and the texts, and every reader gives them back', async () => {
    const view = await saved(body(CONCERN));
    expect(view).toMatchObject({ parts: CONCERN, partTextsErased: null });
    expect(await rows()).toMatchObject([{ partCodes: { result: 'concern' }, partTexts: '{"threshold":"5 points"}' }]);
    const ctx = ctxFor(fx, 'viewer');
    expect((await currentDecisions(ctx, project.id, 'in-processing')).get('Q-IP-04')).toEqual(view);
    expect(await decisionHistory(ctx, project.id, 'Q-IP-04')).toEqual([view]);
  });
  const draftOf = (tx: TenantTx) => readDraftRecord(tx, project.id, { userId: fx.members.owner.userId, role: 'owner' });
  it.each([['reason', [true, false]], ['partTexts', [false, true]]])('FR-REV-08: an erasure of %s marks that text alone, in the history and to a document', async (field, marks) => {
    const view = await saved(body(CONCERN));
    await testDb.tombstone.create({ data: { orgId: fx.org.id, targetTable: 'decision_versions', targetId: view.id, field, digest: 'a'.repeat(64), erasureCode: 'ER-1', instructionReference: 'INSTR-1' } });
    const [seen] = await decisionHistory(ctxFor(fx, 'viewer'), project.id, 'Q-IP-04');
    expect([seen!.reasonErased, seen!.partTextsErased].map((m) => m !== null)).toEqual(marks);
    const draft = await withOrg(ctxFor(fx, 'owner'), draftOf, { isolationLevel: 'RepeatableRead' });
    const printed = draft.stages['in-processing'].decisions.get('Q-IP-04')!;
    expect([printed.reasonErased, printed.partTextsErased].map((m) => m !== null)).toEqual(marks);
  });
  it('FR-REV-08: two texts erased on two days are each shown with their own', async () => {
    const view = await saved(body(CONCERN));
    // The database sets the time of a real one, so a table of this transaction's own stands in for it. The application's role may make none.
    const draft = await testDb.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_org_id', ${fx.org.id}, true)`;
      await tx.$executeRaw`CREATE TEMP TABLE tombstones (LIKE public.tombstones) ON COMMIT DROP`;
      for (const [field, at] of [['reason', '2026-12-01T10:00:00Z'], ['partTexts', '2026-12-20T10:00:00Z']]) {
        await tx.$executeRaw`INSERT INTO tombstones ("id", "orgId", "targetTable", "targetId", "field", "digest", "erasureCode", "instructionReference", "at")
          VALUES (${randomUUID()}, ${fx.org.id}, 'decision_versions', ${view.id}, ${field}, ${'a'.repeat(64)}, 'ER-1', 'INSTR-1', ${at}::timestamptz)`;
      }
      return draftOf(tx as unknown as TenantTx);
    });
    const printed = draft.stages['in-processing'].decisions.get('Q-IP-04')!;
    expect([printed.reasonErased, printed.partTextsErased]).toEqual([{ erasedOn: '2026-12-01' }, { erasedOn: '2026-12-20' }]);
  });
  it('a missing part never blocks a save and is not filled in', async () => {
    let base: number | null = null;
    for (const parts of [NONE, { codes: { result: 'too_little' }, texts: {} }, { codes: {}, texts: { threshold: 'x' } }]) {
      const v: DecisionVersionView = await saved(body(parts, { baseVersionNumber: base }));
      expect(v.parts).toEqual(parts);
      base = v.versionNumber;
    }
  });
  it('an answer without parts stores none: "Not yet", "Does not apply", a question that has none', async () => {
    const one = await saved(body(CONCERN));
    const two = await saved(body(NONE, { status: 'not_yet', reasonCode: 'ny_planned_later', reason: '', baseVersionNumber: one.versionNumber }));
    expect(two.parts).toBeNull();
    await saved(body(undefined, { stage: 'pre-processing', questionId: 'Q-PP-01' }));
    expect((await rows()).map((r) => [r.partCodes, r.partTexts])).toEqual(expect.arrayContaining([[{ result: 'concern' }, '{"threshold":"5 points"}'], [null, null], [null, null]]));
    expect((await decisionHistory(ctxFor(fx, 'viewer'), project.id, 'Q-IP-04')).map((v) => v.parts)).toEqual([null, CONCERN]);
  });
  it.each<[string, unknown, Partial<Body>, string]>([
    ['an unknown part', { codes: { severity: 'SECRET' }, texts: {} }, {}, 'parts.severity'],
    ['an unknown code', { codes: { result: 'SECRET' }, texts: {} }, {}, 'parts.result'],
    ['a result as a list', { codes: { result: ['concern'] }, texts: {} }, {}, 'parts'],
    ['a part under "Not yet"', { codes: { result: 'concern' }, texts: {} }, { status: 'not_yet', reasonCode: 'ny_planned_later' }, 'parts.result'],
    ['a part of a question that has none', { codes: { result: 'concern' }, texts: {} }, { stage: 'pre-processing', questionId: 'Q-PP-01' }, 'parts.result'],
    ['a name that is not a part name', { codes: { 'caf\u00e9': 'a', 'cafe\u0301': 'b' }, texts: {} }, {}, 'parts'],
  ])('%s is refused by its field, and nothing is stored', async (_what, parts, over, field) => {
    const r = await post(body(parts, over));
    expect(r).toMatchObject({ status: 422, json: { fields: [{ field }] } });
    expect(JSON.stringify(r.json)).not.toContain('SECRET');
    expect(await rows()).toHaveLength(0);
  });
  it('the problems of a save come in the order of the form, the parts between the main reason and the reason', async () => {
    const r = await post(body({ codes: { result: 'fine' }, texts: { threshold: 'x'.repeat(4001) } }, { reason: 'y'.repeat(4001), declaredDate: '' }));
    expect(r.json.fields.map((f: { field: string }) => f.field)).toEqual(['reason', 'parts.result', 'parts.threshold', 'declaredDate']);
  });
});

describe('FR-DEC-05, FR-DEC-07: what counts as a change, a repeat and a conflict', () => {
  it('a change in one part alone is a new version; the same answer again is no change', async () => {
    let v = await saved(body(CONCERN));
    for (const parts of [
      { codes: { result: 'none' }, texts: { threshold: '5 points' } }, { codes: { result: 'none' }, texts: { threshold: '6 points' } }, { codes: { result: 'none' }, texts: {} },
      { codes: { result: 'too_little' }, texts: {} }, { codes: { result: 'too_little' }, texts: { missing: 'recordings' } }, NONE,
    ]) {
      v = await saved(body(parts, { baseVersionNumber: v.versionNumber }));
      expect(v.parts).toEqual(parts);
      const again = await post(body({ ...parts, texts: { ...parts.texts, threshold: ` ${(parts.texts as { threshold?: string }).threshold ?? ''} ` } }, { baseVersionNumber: v.versionNumber }));
      expect(again).toMatchObject({ status: 422, json: { fields: [{ field: 'form' }] } });
    }
    expect(await rows()).toHaveLength(7);
  });
  it('the same request again is the first one; the same id with another part is refused', async () => {
    const b = body(CONCERN);
    const first = await saved(b);
    expect(await post(b)).toEqual({ status: 200, json: first });
    for (const parts of [{ ...CONCERN, codes: { result: 'none' } }, { ...CONCERN, texts: { threshold: '6 points' } }, NONE, undefined]) {
      const other = { ...b, parts };
      if (parts === undefined) delete other.parts;
      expect(await post(other)).toMatchObject({ status: 409, json: { code: 'request_id_reused' } });
    }
    expect(await rows()).toHaveLength(1);
  });
  it('a request without the parts is refused where the answer has them, after a conflict has had its say', async () => {
    expect(await post(body(undefined))).toMatchObject({ status: 422, json: { fields: [{ field: 'form', message: REQUEST_MESSAGES.parts }] } });
    await saved(body(CONCERN));
    const late = await post(body(undefined));
    expect(late).toMatchObject({ status: 409, json: { code: 'base_version_moved', current: { parts: CONCERN } } });
    expect(await rows()).toHaveLength(1);
  });
  it('a save made before the questions had parts and sent again after is the save it was', async () => {
    await useFixtureContent('0.0.3-fixture');
    const b = body(undefined);
    const first = await saved(b);
    await useFixtureContent(WITH_PARTS);
    expect(await post(b)).toEqual({ status: 200, json: first });
    expect(first.parts).toBeNull();
  });
});

describe('FR-DEC-08: a withdrawal has no parts', () => {
  it('writes all three columns empty and leaves the earlier version as it was', async () => {
    const v = await saved(body(CONCERN));
    const w = { requestId: randomUUID(), stage: 'in-processing' as const, baseVersionNumber: v.versionNumber, withdrawalCode: 'entered_in_error' as const, reason: 'Wrong file.' };
    const actor = { userId: fx.members.owner.userId, role: 'owner' as const };
    const out = await withdrawDecision(ctxFor(fx, 'owner'), actor, { ...w, projectId: project.id, questionId: 'Q-IP-04' }, requestDigest(w));
    expect(out.value).toMatchObject({ status: 'withdrawn', parts: null, partTextsErased: null });
    const [one, two] = await rows();
    expect(two).toMatchObject({ partCodes: null, partTexts: null, partTextsSalt: null });
    expect(one).toMatchObject({ partCodes: { result: 'concern' }, partTexts: '{"threshold":"5 points"}' });
    expect(one!.partTextsSalt).toHaveLength(16);
  });
});

describe('NFR-SEC-02: who may save and read the parts', () => {
  it('is who may save and read the reason', async () => {
    await saved(body(CONCERN));
    for (const role of ['owner', 'admin', 'assessor', 'reviewer', 'viewer'] as const) {
      const reason = await post(body(CONCERN, { baseVersionNumber: 99, reason: 'Other.' }), role);
      const part = await post(body(NONE, { baseVersionNumber: 99 }), role);
      expect(part.status, role).toBe(reason.status);
      expect(part.json.code, role).toBe(reason.json.code);
      const v = (await currentDecisions(ctxFor(fx, role), project.id, 'in-processing')).get('Q-IP-04')!;
      expect([v.reason, v.parts], role).toEqual(['Checked.', CONCERN]);
    }
    const other = await buildOrg({ label: 'other' });
    const r = await post(body(CONCERN, { baseVersionNumber: 1 }), 'owner', other);
    expect(r.status).toBe(404);
    expect(JSON.stringify(r.json)).not.toMatch(/concern|points/);
    expect((await currentDecisions(ctxFor(other, 'owner'), project.id, 'in-processing')).size).toBe(0);
  });
});
