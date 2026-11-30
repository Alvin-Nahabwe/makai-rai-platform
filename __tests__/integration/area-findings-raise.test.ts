import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import type { SaveDecisionRequest } from '@/types/api';
import { derivedRequestId, requestDigest } from '@/lib/data/idempotency';
import { saveDecision } from '@/lib/data/decisions';
import { raiseAreaLine } from '@/lib/data/areaFindings';
import { withOrg } from '@/lib/data/tenant';
import { loadContent } from '@/lib/content/loader';
import { resetDb, testDb } from '../helpers/db';
import { useFixtureContent } from '../helpers/content';
import { captureLogs } from '../helpers/logCapture';
import { addAcceptedRisk, addDecision, addMitigationVersion, addProject, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

/**
 * Task 3 of the findings release (design §6.2, §6.3; rulings PR-1, PR-4, PR-6): from a content version that uses area
 * findings, a Partly or Not yet save adds a line to the open area finding of its question's primary area, creating that
 * area finding when none is open, under the area's advisory lock, and raises no per-question shortfall finding.
 *
 * 0.0.3-fixture uses area findings: Q-PP-04, Q-PP-05 and Q-PP-06 have primary area PP-03 (pre-processing). 0.0.1-fixture does
 * not, so an earlier finding is made by saving under 0.0.1-fixture and then switching to 0.0.3-fixture (PR-1).
 */

const stage = 'pre-processing' as const;
let fx: OrgFixture;

beforeEach(async () => {
  await resetDb();
  await useFixtureContent('0.0.3-fixture');
  fx = await buildOrg();
});

const assessor = () => ({ userId: fx.members.assessor.userId, role: 'assessor' as const });

/** One save through DEC-a's real path, its base being the question's current version number. */
async function decide(projectId: string, questionId: string, status: 'partly' | 'not_yet' | 'done') {
  const base = await testDb.decisionVersion.count({ where: { projectId, questionId } });
  const b: SaveDecisionRequest = {
    requestId: randomUUID(), stage, questionId, baseVersionNumber: base === 0 ? null : base, status, scopeAnswer: null, optionsInPlace: [],
    reasonCode: status === 'not_yet' ? 'ny_planned_later' : null, reason: `Fixture reason ${randomUUID().slice(0, 8)}`,
    decidedBy: { kind: 'member', userId: fx.members.assessor.userId }, declaredDate: '2026-11-20', evidenceIds: [],
  };
  return saveDecision(ctxFor(fx, 'assessor'), assessor(), { ...b, projectId }, requestDigest({ path: { id: projectId }, body: b }));
}

const areaFindings = (projectId: string) =>
  testDb.finding.findMany({ where: { projectId, source: 'area' }, orderBy: { raisedAt: 'asc' }, include: { lines: true } });
const shortfalls = (projectId: string) => testDb.finding.findMany({ where: { projectId, source: 'shortfall' } });
const lines = (projectId: string) => testDb.findingLine.findMany({ where: { projectId } });

describe('raising lines from a save (design §6.3)', () => {
  it('AC 1: three Partly saves in one area give one area finding, three lines, no shortfall row', async () => {
    const p = await addProject(fx);
    const saved = [];
    for (const q of ['Q-PP-04', 'Q-PP-05', 'Q-PP-06']) saved.push(await decide(p.id, q, 'partly'));
    const areas = await areaFindings(p.id);
    expect(areas).toHaveLength(1);
    expect(areas[0]).toMatchObject({
      stage, riskArea: 'PP-03', questionId: null, decisionVersionId: null, title: null, description: null,
      raisedById: fx.members.assessor.userId,
    });
    // The first save created the area finding, with the request id derived as onShortfallSaved derives today's.
    const firstVersion = await testDb.decisionVersion.findFirstOrThrow({ where: { projectId: p.id, questionId: 'Q-PP-04' } });
    const firstRequest = await testDb.decisionVersion.findUniqueOrThrow({ where: { id: firstVersion.id }, select: { requestId: true } });
    expect(areas[0].requestId).toBe(derivedRequestId(firstRequest.requestId, 'area-findings:' + firstVersion.id));
    expect(areas[0].lines.map((l) => l.questionId).sort()).toEqual(['Q-PP-04', 'Q-PP-05', 'Q-PP-06']);
    expect(await shortfalls(p.id)).toHaveLength(0);
  });

  it('AC 5 (§6.3 step 1): a save on a question with an open earlier finding adds no line and succeeds', async () => {
    const p = await addProject(fx);
    await useFixtureContent('0.0.1-fixture');
    await decide(p.id, 'Q-PP-04', 'partly');
    expect(await shortfalls(p.id)).toHaveLength(1);
    await useFixtureContent('0.0.3-fixture');
    const out = await decide(p.id, 'Q-PP-04', 'not_yet');
    expect(out.replayed).toBe(false);
    expect(await lines(p.id)).toHaveLength(0);
    expect(await areaFindings(p.id)).toHaveLength(0);
    expect(await shortfalls(p.id)).toHaveLength(1);
  });

  it('AC 3, AC 5 (§6.3 step 2): an accepted earlier finding\'s question saved again at the same level adds no line; saved worse adds one', async () => {
    const p = await addProject(fx);
    await useFixtureContent('0.0.1-fixture');
    await decide(p.id, 'Q-PP-04', 'partly');
    const [earlier] = await shortfalls(p.id);
    await addAcceptedRisk(fx, earlier.id, {});
    await useFixtureContent('0.0.3-fixture');
    await decide(p.id, 'Q-PP-04', 'partly');
    expect(await lines(p.id)).toHaveLength(0);
    await decide(p.id, 'Q-PP-04', 'not_yet');
    const areas = await areaFindings(p.id);
    expect(areas).toHaveLength(1);
    expect(areas[0].lines.map((l) => l.questionId)).toEqual(['Q-PP-04']);
    expect(await shortfalls(p.id)).toHaveLength(1);
  });

  it('AC 3 (§6.3 step 2, PR-4): an accepted area finding\'s question saved again at the same level adds no line; saved worse adds one', async () => {
    const p = await addProject(fx);
    await decide(p.id, 'Q-PP-04', 'partly');
    const [accepted] = await areaFindings(p.id);
    await addAcceptedRisk(fx, accepted.id, {});
    await decide(p.id, 'Q-PP-04', 'partly');
    expect(await areaFindings(p.id)).toHaveLength(1);
    expect(await lines(p.id)).toHaveLength(1);
    await decide(p.id, 'Q-PP-04', 'not_yet');
    const areas = await areaFindings(p.id);
    expect(areas).toHaveLength(2);
    expect(areas[0].id).toBe(accepted.id);
    expect(areas[0].lines).toHaveLength(1);                        // a closed area finding never gains a line (C1)
    expect(areas[1].lines.map((l) => l.questionId)).toEqual(['Q-PP-04']);
  });

  it('PR-4: an acceptance followed by an area finding closed by mitigation does not suppress a new line', async () => {
    const p = await addProject(fx);
    await useFixtureContent('0.0.1-fixture');
    await decide(p.id, 'Q-PP-04', 'partly');
    const [earlier] = await shortfalls(p.id);
    await addAcceptedRisk(fx, earlier.id, {});                     // accepted at Partly
    await useFixtureContent('0.0.3-fixture');
    await decide(p.id, 'Q-PP-04', 'not_yet');                      // worse: a line on a new area finding
    const [first] = await areaFindings(p.id);
    await addMitigationVersion(fx, first.id, { status: 'done', owner: 'assessor', dueDate: '2026-11-25' });
    // L is now the area finding (raised later than the earlier finding), closed by mitigation: step 2 does not apply.
    await decide(p.id, 'Q-PP-04', 'partly');
    const areas = await areaFindings(p.id);
    expect(areas).toHaveLength(2);
    expect(areas[1].lines.map((l) => l.questionId)).toEqual(['Q-PP-04']);
  });

  it('§6.3 step 3: a question already on the open area finding gets no second line', async () => {
    const p = await addProject(fx);
    await decide(p.id, 'Q-PP-04', 'partly');
    await decide(p.id, 'Q-PP-04', 'not_yet');
    expect(await lines(p.id)).toHaveLength(1);
    expect(await areaFindings(p.id)).toHaveLength(1);
  });

  it('§6.3 step 4: a save that creates an area finding logs FINDING_RAISED with source area and FINDING_LINE_ADDED', async () => {
    const p = await addProject(fx);
    const first = await captureLogs(() => decide(p.id, 'Q-PP-04', 'partly'));
    const [area] = await areaFindings(p.id);
    const raised = first.lines.filter((l) => l.includes('FINDING_RAISED'));
    expect(raised).toHaveLength(1);
    expect(JSON.parse(raised[0])).toMatchObject({ event: 'FINDING_RAISED', details: { projectId: p.id, findingId: area.id, source: 'area' } });
    const added = first.lines.filter((l) => l.includes('FINDING_LINE_ADDED'));
    expect(added).toHaveLength(1);
    expect(JSON.parse(added[0])).toMatchObject({
      event: 'FINDING_LINE_ADDED', details: { projectId: p.id, findingId: area.id, lineId: area.lines[0].id, versionId: area.lines[0].decisionVersionId },
    });
    // A second line on the same area finding: a line is logged, no finding is raised.
    const second = await captureLogs(() => decide(p.id, 'Q-PP-05', 'not_yet'));
    expect(second.lines.filter((l) => l.includes('FINDING_RAISED'))).toHaveLength(0);
    expect(second.lines.filter((l) => l.includes('FINDING_LINE_ADDED'))).toHaveLength(1);
    // A save that adds nothing logs neither.
    const third = await captureLogs(() => decide(p.id, 'Q-PP-05', 'partly'));
    expect(third.lines.filter((l) => /FINDING_RAISED|FINDING_LINE_ADDED/.test(l))).toHaveLength(0);
  });

  it('AC 3 (no silent cover): a new shortfall after the area finding closed opens a new area finding', async () => {
    const p = await addProject(fx);
    await decide(p.id, 'Q-PP-04', 'partly');
    const [first] = await areaFindings(p.id);
    await addMitigationVersion(fx, first.id, { status: 'done', owner: 'assessor', dueDate: '2026-11-25' });
    await decide(p.id, 'Q-PP-05', 'not_yet');
    const areas = await areaFindings(p.id);
    expect(areas).toHaveLength(2);
    expect(areas[0].lines.map((l) => l.questionId)).toEqual(['Q-PP-04']);
    expect(areas[1].lines.map((l) => l.questionId)).toEqual(['Q-PP-05']);
  });

  it('AC 10: two parallel saves of different questions in one area give one area finding, two lines, two successful saves (10 runs)', async () => {
    for (let i = 0; i < 10; i++) {
      const p = await addProject(fx);
      const r = await Promise.allSettled([decide(p.id, 'Q-PP-04', 'partly'), decide(p.id, 'Q-PP-05', 'not_yet')]);
      expect(r.map((x) => x.status), JSON.stringify(r.map((x) => (x.status === 'rejected' ? String(x.reason) : 'ok')))).toEqual(['fulfilled', 'fulfilled']);
      const areas = await areaFindings(p.id);
      expect(areas).toHaveLength(1);
      expect(areas[0].lines.map((l) => l.questionId).sort()).toEqual(['Q-PP-04', 'Q-PP-05']);
    }
  });

  it('PR-1: content without area findings (0.0.1-fixture) still raises shortfall findings', async () => {
    const p = await addProject(fx);
    await useFixtureContent('0.0.1-fixture');
    await decide(p.id, 'Q-PP-04', 'partly');
    expect(await shortfalls(p.id)).toHaveLength(1);
    expect(await areaFindings(p.id)).toHaveLength(0);
    expect(await lines(p.id)).toHaveLength(0);
  });

  it('S4: a line the database refuses surfaces as the named error area_line_refused, never an unnamed 500', async () => {
    const p = await addProject(fx);
    const cv = await useFixtureContent('0.0.3-fixture');
    // The version is stored as Done, so finding_lines_check_refs refuses a line on it (23514).
    const v = await addDecision(fx, p.id, { stage, questionId: 'Q-PP-04', contentVersionId: cv.contentVersionId, status: 'done' });
    const ctx = ctxFor(fx, 'assessor');
    const attempt = withOrg(ctx, (tx) => raiseAreaLine(tx, ctx, {
      id: v.id, projectId: p.id, stage, questionId: 'Q-PP-04', status: 'partly', versionNumber: v.versionNumber, enteredById: fx.members.assessor.userId,
    }, { requestId: randomUUID(), digest: 'a'.repeat(64) }, loadContent('0.0.3-fixture')));
    const refused = await attempt.then(() => null, (e: unknown) => e);
    expect(refused).toMatchObject({ status: 500, code: 'area_line_refused', logCause: '23514:finding_lines_check_refs:version_status' });
    expect((refused as { cause?: unknown }).cause).toMatchObject({ name: 'PrismaClientKnownRequestError' });
    expect(await lines(p.id)).toHaveLength(0);
    expect(await areaFindings(p.id)).toHaveLength(0);
  });

  it('db Low-3: raising a line refuses to run outside READ COMMITTED, on which the one-open-area-finding rule relies', async () => {
    const p = await addProject(fx);
    const cv = await useFixtureContent('0.0.3-fixture');
    const v = await addDecision(fx, p.id, { stage, questionId: 'Q-PP-04', contentVersionId: cv.contentVersionId, status: 'partly' });
    const ctx = ctxFor(fx, 'assessor');
    const attempt = withOrg(ctx, (tx) => raiseAreaLine(tx, ctx, {
      id: v.id, projectId: p.id, stage, questionId: 'Q-PP-04', status: 'partly', versionNumber: v.versionNumber, enteredById: fx.members.assessor.userId,
    }, { requestId: randomUUID(), digest: 'a'.repeat(64) }, loadContent('0.0.3-fixture')), { isolationLevel: 'RepeatableRead' });
    await expect(attempt).rejects.toThrow(/READ COMMITTED/);
    expect(await areaFindings(p.id)).toHaveLength(0);
  });
});
