import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import type { OrgRole } from '@prisma/client';
import type { SaveDecisionRequest } from '@/types/api';
import { requestDigest } from '@/lib/data/idempotency';
import { saveDecision } from '@/lib/data/decisions';
import {
  acceptRisk, acceptedRisksToLookAgain, addMitigation, closeByDecision, findingDetail, findingsToCloseByDecision, reopenFinding, updateMitigation,
  withdrawFinding,
} from '@/lib/data/findings';
import { withdrawDecision } from '@/lib/data/decisions';
import { FindingIntegrityError } from '@/lib/findings/lines';
import { lockArea, AreaIsolationError } from '@/lib/data/areaFindings';
import type { TenantTx } from '@/lib/data/tenant';
import { causeOf, closureOf } from '@/lib/findings/closure';
import { loadFindingPage } from '@/lib/findings/pageData';
import type { Identity } from '@/lib/auth/identity';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import { toResponse } from '@/lib/http/toResponse';
import { resetDb, testDb } from '../helpers/db';
import { useFixtureContent } from '../helpers/content';
import { captureLogs } from '../helpers/logCapture';
import { callRoute, sessionAs } from '../helpers/routeDriver';
import { addAcceptedRisk, addDecision, addFinding, addMitigationVersion, addProject, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

/**
 * Task 4 of the findings release (design §6.4, §6.5, §7 "Mitigation form"; rulings PR-2, PR-7): the area finding's lifecycle.
 *
 * 0.0.3-fixture uses area findings: Q-PP-04, Q-PP-05 and Q-PP-06 have primary area PP-03 (controls C-03, C-04, C-06); Q-PP-13
 * (PP-06) carries a condition on Q-PP-GATE-SENSITIVE. An earlier finding is made by saving under 0.0.1-fixture and switching
 * to 0.0.3-fixture (PR-1).
 */

const stage = 'pre-processing' as const;
const D = 'd'.repeat(64);
let fx: OrgFixture;
let cv: string;

beforeEach(async () => {
  await resetDb();
  cv = (await useFixtureContent('0.0.3-fixture')).contentVersionId;
  fx = await buildOrg();
});

const actor = (role: OrgRole) => ({ userId: fx.members[role].userId, role });

/** One save through DEC-a's real path (so lines are raised as in production), its base the question's current version. */
async function decide(projectId: string, questionId: string, status: 'partly' | 'not_yet' | 'done') {
  const base = await testDb.decisionVersion.count({ where: { projectId, questionId } });
  const b: SaveDecisionRequest = {
    requestId: randomUUID(), stage, questionId, baseVersionNumber: base === 0 ? null : base, status, scopeAnswer: null, optionsInPlace: [],
    reasonCode: status === 'not_yet' ? 'ny_planned_later' : null, reason: `Fixture reason ${randomUUID().slice(0, 8)}`,
    decidedBy: { kind: 'member', userId: fx.members.assessor.userId }, declaredDate: '2026-11-20', evidenceIds: [],
  };
  return saveDecision(ctxFor(fx, 'assessor'), actor('assessor'), { ...b, projectId }, requestDigest({ path: { id: projectId }, body: b }));
}

/** A Done (or other) version written directly, as the fixture writes decisions. */
const done = (projectId: string, questionId: string) => addDecision(fx, projectId, { stage, questionId, contentVersionId: cv, status: 'done' });
const gate = (projectId: string, answer: 'yes' | 'no') =>
  addDecision(fx, projectId, { stage, questionId: 'Q-PP-GATE-SENSITIVE', contentVersionId: cv, scopeAnswer: answer });

const areaFinding = async (projectId: string, areaId = 'PP-03') =>
  testDb.finding.findFirstOrThrow({ where: { projectId, source: 'area', riskArea: areaId }, orderBy: { raisedAt: 'desc' }, include: { lines: true } });
const shortfall = (projectId: string, questionId: string) => testDb.finding.findFirstOrThrow({ where: { projectId, questionId, source: 'shortfall' } });

/** The current version id of each question named, as the page would send it. */
async function currentLines(projectId: string, questionIds: readonly string[]) {
  const out = [];
  for (const questionId of questionIds) {
    const v = await testDb.decisionVersion.findFirstOrThrow({ where: { projectId, questionId }, orderBy: { versionNumber: 'desc' }, select: { id: true } });
    out.push({ questionId, decisionVersionId: v.id });
  }
  return out;
}

const closeArea = (projectId: string, findingId: string, lines: Array<{ questionId: string; decisionVersionId: string }>, role: OrgRole = 'assessor') =>
  closeByDecision(ctxFor(fx, role), actor(role), { requestId: randomUUID(), lines, projectId, findingId }, D);
const reopen = (projectId: string, findingId: string) =>
  reopenFinding(ctxFor(fx, 'owner'), actor('owner'), { requestId: randomUUID(), reason: 'Closed too early', eventCode: null, projectId, findingId }, D);
const accept = (projectId: string, findingId: string, mode: 'accept' | 'keep_accepted' = 'accept', lookAgainOn: string | null = null) =>
  acceptRisk(ctxFor(fx, 'owner'), actor('owner'), {
    requestId: randomUUID(), mode, acceptedBy: { kind: 'outside_role', role: 'ethics_committee' }, reason: 'Out of budget this year',
    lookAgainOn, lookAgainNote: mode === 'keep_accepted' ? 'Still out of budget' : null, projectId, findingId,
  }, D);
const mitigation = (status: 'planned' | 'done', followsControl: string | null = null) => ({
  requestId: randomUUID(), what: 'Rebalance the sample', ownerUserId: fx.members.assessor.userId, dueDate: '2026-12-01', status,
  followsControl, closureNote: status === 'done' ? 'Rebalanced' : null, cancelReason: null, evidenceIds: [],
});
const addMit = (projectId: string, findingId: string, status: 'planned' | 'done', followsControl: string | null = null) =>
  addMitigation(ctxFor(fx, 'assessor'), actor('assessor'), { ...mitigation(status, followsControl), projectId, findingId }, D);

const rowsOn = async (findingId: string) => ({
  mitigations: await testDb.mitigationVersion.count({ where: { findingId } }),
  risks: await testDb.acceptedRisk.count({ where: { findingId } }),
  events: await testDb.findingEvent.count({ where: { findingId } }),
});
const allRows = async () => ({
  mitigations: await testDb.mitigationVersion.count(), risks: await testDb.acceptedRisk.count(), events: await testDb.findingEvent.count(),
});

/** An area finding of PP-03 holding lines for Q-PP-04 and Q-PP-05, both since saved Done. */
async function closableArea(projectId: string) {
  await decide(projectId, 'Q-PP-04', 'partly');
  await decide(projectId, 'Q-PP-05', 'not_yet');
  await done(projectId, 'Q-PP-04');
  await done(projectId, 'Q-PP-05');
  return areaFinding(projectId);
}

/** An earlier (shortfall) finding on Q-PP-04, made under 0.0.1-fixture; the content is 0.0.3-fixture again afterwards. */
/** The fixture switch, by a name the hooks lint does not read as a React hook (it is a plain async test helper). */
const switchContent = useFixtureContent;
async function earlierOn(projectId: string, questionId = 'Q-PP-04') {
  await switchContent('0.0.1-fixture');
  await decide(projectId, questionId, 'partly');
  cv = (await switchContent('0.0.3-fixture')).contentVersionId;
  return shortfall(projectId, questionId);
}

describe('close by decision on an area finding (design §6.5, route 11, PR-7)', () => {
  it('AC 2: close by decision on an area finding succeeds when every line is in place, writes one attributable row, and leaves it closed', async () => {
    const p = await addProject(fx);
    const area = await closableArea(p.id);
    const lines = await currentLines(p.id, ['Q-PP-04', 'Q-PP-05']);
    expect(await findingsToCloseByDecision(ctxFor(fx, 'assessor'), p.id)).toEqual([expect.objectContaining({ id: area.id, source: 'area', lines })]);
    const before = await allRows();
    const { lines: logged, result } = await captureLogs(() => closeArea(p.id, area.id, [...lines].reverse()));
    expect(result.value).toMatchObject({
      findingId: area.id, kind: 'decision_changed', status: 'done', closureDecisionVersionId: null, versionNumber: 1, what: null,
      owner: { userId: fx.members.assessor.userId }, enteredBy: { userId: fx.members.assessor.userId }, enteredByRole: 'assessor',
    });
    expect(await allRows()).toEqual({ ...before, mitigations: before.mitigations + 1 });
    expect((await findingDetail(ctxFor(fx, 'assessor'), p.id, area.id)).state).toBe('closed_mitigation');
    expect(await findingsToCloseByDecision(ctxFor(fx, 'assessor'), p.id)).toEqual([]);
    expect(logged.filter((l) => l.includes('FINDING_CLOSED'))).toHaveLength(1);
  });

  it('PR-7: refuses a stale line set with area_lines_stale and writes nothing', async () => {
    const p = await addProject(fx);
    const area = await closableArea(p.id);
    const raising = area.lines.map((l) => ({ questionId: l.questionId, decisionVersionId: l.decisionVersionId }));
    const current = await currentLines(p.id, ['Q-PP-04', 'Q-PP-05']);
    const before = await allRows();
    await expect(closeArea(p.id, area.id, raising)).rejects.toMatchObject({ status: 409, code: 'area_lines_stale' });
    await expect(closeArea(p.id, area.id, current.slice(0, 1))).rejects.toMatchObject({ status: 409, code: 'area_lines_stale' });
    await expect(closeArea(p.id, area.id, [...current, { questionId: 'Q-PP-06', decisionVersionId: current[0].decisionVersionId }]))
      .rejects.toMatchObject({ status: 409, code: 'area_lines_stale' });
    expect(await allRows()).toEqual(before);
  });

  it('a current line set with a line still short is refused on lines (422) and writes nothing', async () => {
    const p = await addProject(fx);
    await decide(p.id, 'Q-PP-04', 'partly');
    await decide(p.id, 'Q-PP-05', 'partly');
    await done(p.id, 'Q-PP-04');
    const area = await areaFinding(p.id);
    const before = await allRows();
    await expect(closeArea(p.id, area.id, await currentLines(p.id, ['Q-PP-04', 'Q-PP-05'])))
      .rejects.toMatchObject({ status: 422, code: 'validation', extra: { fields: [{ field: 'lines', message: FINDINGS_COPY.fields.closingLines }] } });
    expect(await allRows()).toEqual(before);
  });

  it('T4-R6: a line whose question running content no longer holds counts as withdrawn and does not block a close', async () => {
    const p = await addProject(fx);
    await decide(p.id, 'Q-PP-04', 'partly');
    const area = await areaFinding(p.id);
    // A line of a question this content does not hold (as a later content version could drop one): written as rows.
    const removed = await addDecision(fx, p.id, { stage, questionId: 'Q-PP-REMOVED', contentVersionId: cv, status: 'partly' });
    await testDb.findingLine.create({ data: { orgId: fx.org.id, projectId: p.id, stage, areaFindingId: area.id, questionId: 'Q-PP-REMOVED', decisionVersionId: removed.id } });
    await done(p.id, 'Q-PP-04');
    const lines = await currentLines(p.id, ['Q-PP-04', 'Q-PP-REMOVED']);
    expect(await findingsToCloseByDecision(ctxFor(fx, 'assessor'), p.id)).toEqual([expect.objectContaining({ id: area.id, lines: expect.arrayContaining(lines) })]);
    expect((await closeArea(p.id, area.id, lines)).value.status).toBe('done');
  });

  it('a body that does not match the finding is refused: lines for an earlier finding, a decision version for an area finding', async () => {
    const p = await addProject(fx);
    const earlier = await earlierOn(p.id);
    await decide(p.id, 'Q-PP-05', 'partly');
    await done(p.id, 'Q-PP-05');
    const a = await areaFinding(p.id);
    const v = await done(p.id, 'Q-PP-04');
    await expect(closeByDecision(ctxFor(fx, 'assessor'), actor('assessor'),
      { requestId: randomUUID(), lines: [{ questionId: 'Q-PP-04', decisionVersionId: v.id }], projectId: p.id, findingId: earlier.id }, D))
      .rejects.toMatchObject({ status: 422, extra: { fields: [{ field: 'lines', message: FINDINGS_COPY.fields.closeShapeShortfall }] } });
    await expect(closeByDecision(ctxFor(fx, 'assessor'), actor('assessor'),
      { requestId: randomUUID(), decisionVersionId: v.id, projectId: p.id, findingId: a.id }, D))
      .rejects.toMatchObject({ status: 422, extra: { fields: [{ field: 'decisionVersionId', message: FINDINGS_COPY.fields.closeShapeArea }] } });
  });

  it('PR-2: a reopened area finding closed by decision is offered for closing again only after a later save on one of its questions', async () => {
    const p = await addProject(fx);
    const area = await closableArea(p.id);
    await closeArea(p.id, area.id, await currentLines(p.id, ['Q-PP-04', 'Q-PP-05']));
    await reopen(p.id, area.id);
    expect((await findingDetail(ctxFor(fx, 'assessor'), p.id, area.id)).state).toBe('open');
    expect(await findingsToCloseByDecision(ctxFor(fx, 'assessor'), p.id)).toEqual([]);
    const before = await allRows();
    await expect(closeArea(p.id, area.id, await currentLines(p.id, ['Q-PP-04', 'Q-PP-05'])))
      .rejects.toMatchObject({ status: 422, code: 'area_needs_new_save', extra: { fields: [{ field: 'lines', message: FINDINGS_COPY.fields.areaNeedsNewSave }] } });
    expect(await allRows()).toEqual(before);
    await done(p.id, 'Q-PP-05');
    const lines = await currentLines(p.id, ['Q-PP-04', 'Q-PP-05']);
    expect(await findingsToCloseByDecision(ctxFor(fx, 'assessor'), p.id)).toEqual([expect.objectContaining({ id: area.id, lines })]);
    expect((await closeArea(p.id, area.id, lines)).value).toMatchObject({ kind: 'decision_changed', closureDecisionVersionId: null });
  });

  it('T4-R3: after a closure by acceptance, a reopened area finding is offered at once, even if it was closed by decision before', async () => {
    const p = await addProject(fx);
    const area = await closableArea(p.id);
    await closeArea(p.id, area.id, await currentLines(p.id, ['Q-PP-04', 'Q-PP-05']));
    await reopen(p.id, area.id);
    await accept(p.id, area.id);                                    // the last closure is now an acceptance
    await reopen(p.id, area.id);
    const lines = await currentLines(p.id, ['Q-PP-04', 'Q-PP-05']);
    expect(await findingsToCloseByDecision(ctxFor(fx, 'assessor'), p.id)).toEqual([expect.objectContaining({ id: area.id, lines })]);
    expect((await closeArea(p.id, area.id, lines)).value).toMatchObject({ kind: 'decision_changed', closureDecisionVersionId: null });
  });

  // Task 14 security review L-2: an update keeps the mitigation's kind, so an edited decision closure (version 2 or later) must
  // not read as an area close-by-decision; only the closure's own version 1 does.
  it('L-2: after an edited decision closure closes a reopened area finding, the next reopen offers it at once', async () => {
    const p = await addProject(fx);
    const area = await closableArea(p.id);
    const closure = (await closeArea(p.id, area.id, await currentLines(p.id, ['Q-PP-04', 'Q-PP-05']))).value;
    await reopen(p.id, area.id);
    const edited = await updateMitigation(ctxFor(fx, 'assessor'), actor('assessor'), {
      ...mitigation('done'), baseVersionNumber: 1, changeNote: 'Recorded the closure in full',
      projectId: p.id, findingId: area.id, mitigationId: closure.mitigationId,
    } as never, D);
    expect(edited.value).toMatchObject({ kind: 'decision_changed', closureDecisionVersionId: null, versionNumber: 2 });
    expect((await findingDetail(ctxFor(fx, 'assessor'), p.id, area.id)).state).toBe('closed_mitigation');
    await reopen(p.id, area.id);
    const lines = await currentLines(p.id, ['Q-PP-04', 'Q-PP-05']);
    expect(await findingsToCloseByDecision(ctxFor(fx, 'assessor'), p.id)).toEqual([expect.objectContaining({ id: area.id, lines })]);
    expect((await closeArea(p.id, area.id, lines)).value).toMatchObject({ kind: 'decision_changed', closureDecisionVersionId: null });
  });

  it('refuses close by decision while area work is open (finding_has_open_work) and writes nothing', async () => {
    const p = await addProject(fx);
    const area = await closableArea(p.id);
    await addMitigationVersion(fx, area.id, { status: 'planned', owner: 'assessor', dueDate: '2099-01-01' });
    expect(await findingsToCloseByDecision(ctxFor(fx, 'assessor'), p.id)).toEqual([]);
    const before = await allRows();
    await expect(closeArea(p.id, area.id, await currentLines(p.id, ['Q-PP-04', 'Q-PP-05'])))
      .rejects.toMatchObject({ status: 409, code: 'finding_has_open_work', message: FINDINGS_COPY.failures.openWork });
    expect(await allRows()).toEqual(before);
  });

  it('Review Focus 3: the gate answered no puts Q-PP-13\'s line in place and lists the area in findingsToCloseByDecision', async () => {
    const p = await addProject(fx);
    await gate(p.id, 'yes');
    await decide(p.id, 'Q-PP-13', 'not_yet');
    const area = await areaFinding(p.id, 'PP-06');
    expect(await findingsToCloseByDecision(ctxFor(fx, 'assessor'), p.id)).toEqual([]);
    await gate(p.id, 'no');
    const lines = await currentLines(p.id, ['Q-PP-13']);
    expect(await findingsToCloseByDecision(ctxFor(fx, 'assessor'), p.id)).toEqual([expect.objectContaining({ id: area.id, lines })]);
    expect((await closeArea(p.id, area.id, lines)).value).toMatchObject({ kind: 'decision_changed', status: 'done', closureDecisionVersionId: null });
  });

  it('a gate answered yes again after no puts the line back to short: the close is refused', async () => {
    const p = await addProject(fx);
    await gate(p.id, 'yes');
    await decide(p.id, 'Q-PP-13', 'not_yet');
    const area = await areaFinding(p.id, 'PP-06');
    await gate(p.id, 'no');
    const lines = await currentLines(p.id, ['Q-PP-13']);
    await gate(p.id, 'yes');
    await expect(closeArea(p.id, area.id, lines)).rejects.toMatchObject({ status: 422, extra: { fields: [{ field: 'lines' }] } });
  });

  it('a line whose raising version was withdrawn counts as withdrawn, and the area can be closed', async () => {
    const p = await addProject(fx);
    await decide(p.id, 'Q-PP-04', 'partly');
    const area = await areaFinding(p.id);
    await addDecision(fx, p.id, { stage, questionId: 'Q-PP-04', contentVersionId: cv, status: 'withdrawn', withdrawalCode: 'entered_in_error' });
    const lines = await currentLines(p.id, ['Q-PP-04']);
    expect(await findingsToCloseByDecision(ctxFor(fx, 'assessor'), p.id)).toEqual([expect.objectContaining({ id: area.id, lines })]);
    expect((await closeArea(p.id, area.id, lines)).value.kind).toBe('decision_changed');
  });
});

describe('causeOf and closureOf for an area closure (review I-6)', () => {
  it('causeOf gives an area closure the label closed by decision', () => {
    expect(causeOf('decision_changed', undefined, null, 'area')).toBe('closed_by_decision');
    // A team finding or a legacy record with no version keeps no cause (rule A: never a guessed cause).
    expect(causeOf('decision_changed', undefined, null, 'team')).toBeNull();
    expect(causeOf('decision_changed', undefined, 'Q-PP-01', 'shortfall')).toBeNull();
    expect(causeOf('action', undefined, null, 'area')).toBeNull();
  });

  it('closureOf reads an area closure record with no decision version as closed by decision', () => {
    const record = { current: { kind: 'decision_changed' as const, status: 'done' as const, findingSeq: 1, closureDecisionVersionId: null }, versions: 1 };
    expect(closureOf({ state: 'closed_mitigation', source: 'area', questionId: null, reopenedAt: 0, mitigations: [record], decisions: new Map() }))
      .toEqual({ record, cause: 'closed_by_decision' });
  });
});

describe('an open earlier finding in the area blocks closing it (design §6.5, AC 6)', () => {
  async function arranged() {
    const p = await addProject(fx);
    const earlier = await earlierOn(p.id, 'Q-PP-04');           // open, placed in PP-03 by running content
    await decide(p.id, 'Q-PP-05', 'partly');
    const area = await areaFinding(p.id);
    return { p, earlier, area };
  }

  it('accept risk on the area is refused with earlier_finding_open and writes nothing', async () => {
    const { p, earlier, area } = await arranged();
    const before = await allRows();
    await expect(accept(p.id, area.id)).rejects.toMatchObject({ status: 409, code: 'earlier_finding_open', message: FINDINGS_COPY.failures.earlierFindingOpen });
    expect(await allRows()).toEqual(before);
    expect(await rowsOn(earlier.id)).toEqual({ mitigations: 0, risks: 0, events: 0 });
  });

  it('close by decision on the area is refused with earlier_finding_open and writes nothing', async () => {
    const { p, area } = await arranged();
    await done(p.id, 'Q-PP-05');
    const before = await allRows();
    await expect(closeArea(p.id, area.id, await currentLines(p.id, ['Q-PP-05']))).rejects.toMatchObject({ status: 409, code: 'earlier_finding_open' });
    expect(await allRows()).toEqual(before);
    expect(await findingsToCloseByDecision(ctxFor(fx, 'assessor'), p.id)).toEqual([]);
  });

  it('a mitigation marked done that would close the area is refused with earlier_finding_open and writes nothing', async () => {
    const { p, area } = await arranged();
    const before = await allRows();
    await expect(addMit(p.id, area.id, 'done')).rejects.toMatchObject({ status: 409, code: 'earlier_finding_open' });
    expect(await allRows()).toEqual(before);
    // A planned mitigation leaves the area open: allowed.
    expect((await addMit(p.id, area.id, 'planned')).value.status).toBe('planned');
  });

  it('a mitigation cancelled that would close the area is refused with earlier_finding_open and writes nothing', async () => {
    const { p, area } = await arranged();
    const planned = await addMitigationVersion(fx, area.id, { status: 'planned', owner: 'assessor', dueDate: '2026-12-01' });
    await addMitigationVersion(fx, area.id, { status: 'done', owner: 'assessor', dueDate: '2026-12-01' });
    const before = await allRows();
    await expect(updateMitigation(ctxFor(fx, 'assessor'), actor('assessor'), {
      ...mitigation('planned'), status: 'cancelled', cancelReason: 'Not needed', baseVersionNumber: 1, changeNote: null,
      projectId: p.id, findingId: area.id, mitigationId: planned.mitigationId,
    } as never, D)).rejects.toMatchObject({ status: 409, code: 'earlier_finding_open' });
    expect(await allRows()).toEqual(before);
  });

  it('with the earlier finding closed, the same close by decision succeeds', async () => {
    const { p, earlier, area } = await arranged();
    await addMitigationVersion(fx, earlier.id, { status: 'done', owner: 'assessor', dueDate: '2026-12-01' });
    await done(p.id, 'Q-PP-05');
    expect((await closeArea(p.id, area.id, await currentLines(p.id, ['Q-PP-05']))).value.status).toBe('done');
  });
});

describe('withdrawing and reopening (design §6.5, AC 6, AC 11, PR-7)', () => {
  it('AC 11: an area finding cannot be withdrawn (cannot_withdraw_area) and nothing is written', async () => {
    const p = await addProject(fx);
    await decide(p.id, 'Q-PP-04', 'partly');
    const area = await areaFinding(p.id);
    await expect(withdrawFinding(ctxFor(fx, 'owner'), actor('owner'), { requestId: randomUUID(), reason: 'Raised in error', eventCode: null, projectId: p.id, findingId: area.id }, D))
      .rejects.toMatchObject({ status: 409, code: 'cannot_withdraw_area' });
    expect(await rowsOn(area.id)).toEqual({ mitigations: 0, risks: 0, events: 0 });
  });

  it('AC 11: reopen refuses an area finding while another is open for the same area (area_already_open)', async () => {
    const p = await addProject(fx);
    await decide(p.id, 'Q-PP-04', 'partly');
    const first = await areaFinding(p.id);
    await addAcceptedRisk(fx, first.id, {});
    await decide(p.id, 'Q-PP-05', 'partly');                       // a new PP-03 area finding opens
    const second = await areaFinding(p.id);
    expect(second.id).not.toBe(first.id);
    await expect(reopen(p.id, first.id)).rejects.toMatchObject({ status: 409, code: 'area_already_open' });
    expect(await rowsOn(first.id)).toMatchObject({ events: 0 });
    // Once the other is closed, the reopen goes through.
    await addAcceptedRisk(fx, second.id, {});
    expect((await reopen(p.id, first.id)).value.kind).toBe('reopened');
  });

  it('AC 6 (PR-7): reopening a closed earlier finding is refused with finding_already_open while its question has a line in an open area finding', async () => {
    const p = await addProject(fx);
    const earlier = await earlierOn(p.id, 'Q-PP-04');
    await addMitigationVersion(fx, earlier.id, { status: 'done', owner: 'assessor', dueDate: '2026-12-01' });
    await decide(p.id, 'Q-PP-04', 'partly');                       // closed by mitigation, not accepted: a line on PP-03
    const area = await areaFinding(p.id);
    expect(area.lines.map((l) => l.questionId)).toEqual(['Q-PP-04']);
    await expect(reopen(p.id, earlier.id)).rejects.toMatchObject({ status: 409, code: 'finding_already_open' });
    expect(await rowsOn(earlier.id)).toMatchObject({ events: 0 });
    // With the area finding closed, the line no longer blocks.
    await addAcceptedRisk(fx, area.id, {});
    expect((await reopen(p.id, earlier.id)).value.kind).toBe('reopened');
  });

  it('T4-R1: reopening an area finding is refused with earlier_finding_open while one of its line questions has an open earlier finding', async () => {
    const p = await addProject(fx);
    const earlier = await earlierOn(p.id, 'Q-PP-04');
    await addMitigationVersion(fx, earlier.id, { status: 'done', owner: 'assessor', dueDate: '2026-12-01' });
    await decide(p.id, 'Q-PP-04', 'partly');
    const area = await areaFinding(p.id);
    await addAcceptedRisk(fx, area.id, {});
    await reopen(p.id, earlier.id);                                 // allowed: no open area finding holds the line
    await expect(reopen(p.id, area.id)).rejects.toMatchObject({ status: 409, code: 'earlier_finding_open', message: FINDINGS_COPY.failures.earlierFindingOpen });
    expect(await rowsOn(area.id)).toMatchObject({ events: 0 });
    // With the earlier finding closed again, the area reopens.
    await addMitigationVersion(fx, earlier.id, { status: 'done', owner: 'assessor', dueDate: '2026-12-02' });
    expect((await reopen(p.id, area.id)).value.kind).toBe('reopened');
  });
});

describe('route 11 and read-only projects (Review Focus 4, 5)', () => {
  const F = 'app/api/v1/orgs/[slug]/projects/[id]/findings/[findingId]/';
  const call = (file: string, role: OrgRole, params: Record<string, string>, body: unknown) => {
    sessionAs(fx.members[role].userId);
    return callRoute(F + file, 'POST', { slug: fx.org.slug, params, body });
  };

  it('Review Focus 4: a member without mitigation:write gets 403 on area close by decision', async () => {
    const p = await addProject(fx);
    const area = await closableArea(p.id);
    const lines = await currentLines(p.id, ['Q-PP-04', 'Q-PP-05']);
    const before = await allRows();
    const res = await call('close-by-decision/route.ts', 'reviewer', { id: p.id, findingId: area.id }, { requestId: randomUUID(), lines });
    expect(res.status).toBe(403);
    expect(await allRows()).toEqual(before);
    const ok = await call('close-by-decision/route.ts', 'assessor', { id: p.id, findingId: area.id }, { requestId: randomUUID(), lines });
    expect(ok.status).toBe(201);
    expect(await ok.json()).toMatchObject({ findingId: area.id, kind: 'decision_changed', closureDecisionVersionId: null });
  });

  it('S9: a repeat of an area close replays (201 then 200, one row); changed lines under the same request id are refused', async () => {
    const p = await addProject(fx);
    const area = await closableArea(p.id);
    const lines = await currentLines(p.id, ['Q-PP-04', 'Q-PP-05']);
    const requestId = randomUUID();
    const first = await call('close-by-decision/route.ts', 'assessor', { id: p.id, findingId: area.id }, { requestId, lines });
    expect(first.status).toBe(201);
    const again = await call('close-by-decision/route.ts', 'assessor', { id: p.id, findingId: area.id }, { requestId, lines });
    expect(again.status).toBe(200);
    expect(await again.json()).toEqual(await first.json());
    const changed = await call('close-by-decision/route.ts', 'assessor', { id: p.id, findingId: area.id }, { requestId, lines: lines.slice(0, 1) });
    expect(changed.status).toBe(409);
    expect(await changed.json()).toMatchObject({ code: 'request_id_reused' });
    expect(await testDb.mitigationVersion.count({ where: { findingId: area.id } })).toBe(1);
  });

  it('S2: an area finding of another project or organisation is not found (404) and nothing is written', async () => {
    const p = await addProject(fx);
    const area = await closableArea(p.id);
    const lines = await currentLines(p.id, ['Q-PP-04', 'Q-PP-05']);
    const otherProject = await addProject(fx);
    const before = await allRows();
    const wrongProject = await call('close-by-decision/route.ts', 'assessor', { id: otherProject.id, findingId: area.id }, { requestId: randomUUID(), lines });
    expect(wrongProject.status).toBe(404);
    const otherOrg = await buildOrg();
    const op = await addProject(otherOrg);
    sessionAs(otherOrg.members.assessor.userId);
    const wrongOrg = await callRoute(F + 'close-by-decision/route.ts', 'POST', { slug: otherOrg.org.slug, params: { id: op.id, findingId: area.id }, body: { requestId: randomUUID(), lines } });
    expect(wrongOrg.status).toBe(404);
    expect(await allRows()).toEqual(before);
  });

  it('route 11 answers a stale area line set with 409 area_lines_stale', async () => {
    const p = await addProject(fx);
    const area = await closableArea(p.id);
    const res = await call('close-by-decision/route.ts', 'assessor', { id: p.id, findingId: area.id },
      { requestId: randomUUID(), lines: area.lines.map((l) => ({ questionId: l.questionId, decisionVersionId: l.decisionVersionId })) });
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ code: 'area_lines_stale' });
  });

  it('Review Focus 5: an archived project refuses area actions', async () => {
    const p = await addProject(fx);
    const area = await closableArea(p.id);
    const lines = await currentLines(p.id, ['Q-PP-04', 'Q-PP-05']);
    await testDb.project.update({ where: { id: p.id }, data: { archivedAt: new Date() } });
    const before = await allRows();
    const archived = { status: 409, code: 'project_archived' };
    await expect(closeArea(p.id, area.id, lines)).rejects.toMatchObject(archived);
    await expect(accept(p.id, area.id)).rejects.toMatchObject(archived);
    await expect(addMit(p.id, area.id, 'planned')).rejects.toMatchObject(archived);
    await expect(reopen(p.id, area.id)).rejects.toMatchObject(archived);
    expect(await allRows()).toEqual(before);
  });
});

describe('the mitigation form\'s control choice on an area finding (design §7, AC 12)', () => {
  it('writeMitigation on an area finding refuses a followsControl outside the area\'s controls, and keeps a stored one on update', async () => {
    const p = await addProject(fx);
    await decide(p.id, 'Q-PP-04', 'partly');
    const area = await areaFinding(p.id);
    const before = await allRows();
    await expect(addMit(p.id, area.id, 'planned', 'C-01')).rejects.toMatchObject({ status: 422, extra: { fields: [{ field: 'followsControl' }] } });
    expect(await allRows()).toEqual(before);
    expect((await addMit(p.id, area.id, 'planned', 'C-06')).value.followsControl).toBe('C-06');
    // A mitigation stored before the restriction, following a control outside PP-03 (a pilot row), stays editable.
    const stored = await addMitigationVersion(fx, area.id, { status: 'planned', owner: 'assessor', dueDate: '2026-12-01', followsControl: 'C-01' });
    const update = (followsControl: string) => updateMitigation(ctxFor(fx, 'assessor'), actor('assessor'), {
      ...mitigation('planned', followsControl), status: 'in_progress', baseVersionNumber: 1, changeNote: null,
      projectId: p.id, findingId: area.id, mitigationId: stored.mitigationId,
    } as never, D);
    await expect(update('C-02')).rejects.toMatchObject({ status: 422, extra: { fields: [{ field: 'followsControl' }] } });
    expect((await update('C-01')).value).toMatchObject({ followsControl: 'C-01', status: 'in_progress', versionNumber: 2 });
  });

  // T9-R3, the owner's answer of 1 Dec 2026 ("Hide them in the form too"): while no open line is a practice some control covers,
  // the server accepts none of the area's controls, as the page offers none. 0.0.3-fixture: Q-PP-02 carries noControlCovers,
  // Q-PP-07 does not; both have primary area PP-01 (C-01, C-02, C-20).
  it('T9-R3: refuses each of the area\'s controls while every open line is flagged noControlCovers, and accepts them once a covered line is open', async () => {
    const p = await addProject(fx);
    await decide(p.id, 'Q-PP-02', 'partly');
    const area = await areaFinding(p.id, 'PP-01');
    const before = await allRows();
    for (const c of ['C-01', 'C-02', 'C-20']) {
      // The owner, 2 Dec 2026 ("match the server"): the server's refusal says why, in the words the page's refusal uses.
      await expect(addMit(p.id, area.id, 'planned', c)).rejects.toMatchObject({
        status: 422, extra: { fields: [{ field: 'followsControl', message: FINDINGS_COPY.fields.followsControlNoneCovered }] },
      });
    }
    expect(await allRows()).toEqual(before);
    // A mitigation of the team's own, following no control, is still written.
    expect((await addMit(p.id, area.id, 'planned')).value.followsControl).toBeNull();
    await decide(p.id, 'Q-PP-07', 'partly');
    expect((await addMit(p.id, area.id, 'planned', 'C-20')).value.followsControl).toBe('C-20');
  });

  it('the owner, 2 Dec 2026: a control sent for an open area finding with no open line left is refused in the no-open-line words', async () => {
    const p = await addProject(fx);
    await decide(p.id, 'Q-PP-07', 'partly');
    await decide(p.id, 'Q-PP-07', 'done');
    const area = await areaFinding(p.id, 'PP-01');
    await expect(addMit(p.id, area.id, 'planned', 'C-01')).rejects.toMatchObject({
      status: 422, extra: { fields: [{ field: 'followsControl', message: FINDINGS_COPY.fields.followsControlNoOpenLine }] },
    });
  });

  it('the owner, 2 Dec 2026 ("Treat them the same"): an earlier finding on a question no control covers is offered and accepts none of its area\'s controls', async () => {
    const p = await addProject(fx);
    const earlier = await earlierOn(p.id, 'Q-PP-02');               // placed in PP-01; Q-PP-02 carries noControlCovers
    await expect(addMit(p.id, earlier.id, 'planned', 'C-01')).rejects.toMatchObject({
      status: 422, extra: { fields: [{ field: 'followsControl', message: FINDINGS_COPY.fields.followsControlNoneCovered }] },
    });
    expect((await addMit(p.id, earlier.id, 'planned')).value.followsControl).toBeNull();
    const page = await loadFindingPage(ctxFor(fx, 'assessor'), { userId: fx.members.assessor.userId } as Identity, { projectId: p.id, findingId: earlier.id });
    expect(page.controls).toEqual([]);
    expect(page.controlCoverage).toBe('none_covered');
  });

  it('a control outside the finding\'s list, while it offers controls, keeps the existing words', async () => {
    const p = await addProject(fx);
    await decide(p.id, 'Q-PP-07', 'partly');
    const area = await areaFinding(p.id, 'PP-01');
    await expect(addMit(p.id, area.id, 'planned', 'C-03')).rejects.toMatchObject({
      status: 422, extra: { fields: [{ field: 'followsControl', message: FINDINGS_COPY.fields.followsControl }] },
    });
  });

  it('T9-R3: an update keeps a stored control while the area\'s controls are withheld, and refuses a change to another', async () => {
    const p = await addProject(fx);
    await decide(p.id, 'Q-PP-02', 'partly');
    const area = await areaFinding(p.id, 'PP-01');
    const stored = await addMitigationVersion(fx, area.id, { status: 'planned', owner: 'assessor', dueDate: '2026-12-01', followsControl: 'C-01' });
    const update = (followsControl: string) => updateMitigation(ctxFor(fx, 'assessor'), actor('assessor'), {
      ...mitigation('planned', followsControl), status: 'in_progress', baseVersionNumber: 1, changeNote: null,
      projectId: p.id, findingId: area.id, mitigationId: stored.mitigationId,
    } as never, D);
    await expect(update('C-02')).rejects.toMatchObject({ status: 422, extra: { fields: [{ field: 'followsControl' }] } });
    expect((await update('C-01')).value).toMatchObject({ followsControl: 'C-01', versionNumber: 2 });
  });
});

describe('the control choice for every kind of finding (design §7, ruling T4-R2)', () => {
  const pageControls = async (projectId: string, findingId: string) =>
    (await loadFindingPage(ctxFor(fx, 'assessor'), { userId: fx.members.assessor.userId } as Identity, { projectId, findingId })).controls.map((c) => c.id);

  it('an earlier finding follows only its placed area\'s controls; the page offers the same list; a stored one is kept on update', async () => {
    const p = await addProject(fx);
    const earlier = await earlierOn(p.id, 'Q-PP-04');               // placed in PP-03
    await expect(addMit(p.id, earlier.id, 'planned', 'C-01')).rejects.toMatchObject({ status: 422, extra: { fields: [{ field: 'followsControl' }] } });
    expect((await addMit(p.id, earlier.id, 'planned', 'C-04')).value.followsControl).toBe('C-04');
    expect(await pageControls(p.id, earlier.id)).toEqual(['C-03', 'C-04', 'C-06']);
    const stored = await addMitigationVersion(fx, earlier.id, { status: 'planned', owner: 'assessor', dueDate: '2026-12-01', followsControl: 'C-20' });
    expect((await updateMitigation(ctxFor(fx, 'assessor'), actor('assessor'), {
      ...mitigation('planned', 'C-20'), status: 'in_progress', baseVersionNumber: 1, changeNote: null,
      projectId: p.id, findingId: earlier.id, mitigationId: stored.mitigationId,
    } as never, D)).value.followsControl).toBe('C-20');
  });

  it('a team finding follows its risk area\'s controls, or any control when it has none; the page offers the same lists', async () => {
    const p = await addProject(fx);
    const withArea = await addFinding(fx, p.id, { stage, source: 'team', riskArea: 'PP-01' });
    const noArea = await addFinding(fx, p.id, { stage, source: 'team', riskArea: null });
    await expect(addMit(p.id, withArea.id, 'planned', 'C-03')).rejects.toMatchObject({ status: 422, extra: { fields: [{ field: 'followsControl' }] } });
    expect((await addMit(p.id, withArea.id, 'planned', 'C-20')).value.followsControl).toBe('C-20');
    expect((await addMit(p.id, noArea.id, 'planned', 'C-03')).value.followsControl).toBe('C-03');
    expect(await pageControls(p.id, withArea.id)).toEqual(['C-01', 'C-02', 'C-20']);
    expect(await pageControls(p.id, noArea.id)).toHaveLength(28);
  });

  it('an area finding\'s page offers its area\'s controls only', async () => {
    const p = await addProject(fx);
    await decide(p.id, 'Q-PP-04', 'partly');
    const area = await areaFinding(p.id);
    expect(await pageControls(p.id, area.id)).toEqual(['C-03', 'C-04', 'C-06']);
  });
});

describe('area actions write nothing onto earlier findings (design §6.5)', () => {
  it('accept risk, keep accepted and look again on an area finding write nothing onto earlier findings', async () => {
    const p = await addProject(fx);
    const earlier = await earlierOn(p.id, 'Q-PP-04');
    await addMitigationVersion(fx, earlier.id, { status: 'done', owner: 'assessor', dueDate: '2026-12-01' });
    const earlierBefore = await rowsOn(earlier.id);
    await decide(p.id, 'Q-PP-05', 'partly');
    const area = await areaFinding(p.id);
    await accept(p.id, area.id, 'accept', '2026-01-01');
    await accept(p.id, area.id, 'keep_accepted', '2026-01-02');
    const due = await acceptedRisksToLookAgain(ctxFor(fx, 'assessor'), p.id, '2026-12-31');
    expect(due.map((f) => f.id)).toEqual([area.id]);
    expect(await rowsOn(earlier.id)).toEqual(earlierBefore);
    expect(await rowsOn(area.id)).toMatchObject({ risks: 2 });
  });
});

describe('the area key refuses an isolation level it cannot rely on (task-3-rereview N1)', () => {
  it('lockArea under REPEATABLE READ throws AreaIsolationError, and the 500 log line names the class', async () => {
    const p = await addProject(fx);
    const thrown = await testDb.$transaction(
      (tx) => lockArea(tx as unknown as TenantTx, p.id, stage, 'PP-03').then(() => null, (e: unknown) => e),
      { isolationLevel: 'RepeatableRead' },
    );
    expect(thrown).toBeInstanceOf(AreaIsolationError);
    const { lines } = await captureLogs(async () => toResponse(thrown));
    expect(lines.some((l) => l.includes('"internal_error"') && l.includes('AreaIsolationError'))).toBe(true);
  });
});

describe('a stored control running content no longer holds (sfh H1, ruling T4-R7)', () => {
  it('is accepted unchanged on update; a new mitigation, or a change to it, is refused', async () => {
    const p = await addProject(fx);
    await decide(p.id, 'Q-PP-04', 'partly');
    const area = await areaFinding(p.id);
    const stored = await addMitigationVersion(fx, area.id, { status: 'planned', owner: 'assessor', dueDate: '2026-12-01', followsControl: 'C-RETIRED' });
    const update = (followsControl: string | null, base: number) => updateMitigation(ctxFor(fx, 'assessor'), actor('assessor'), {
      ...mitigation('planned', followsControl), status: 'in_progress', baseVersionNumber: base, changeNote: null,
      projectId: p.id, findingId: area.id, mitigationId: stored.mitigationId,
    } as never, D);
    await expect(addMit(p.id, area.id, 'planned', 'C-RETIRED')).rejects.toMatchObject({ status: 422, extra: { fields: [{ field: 'followsControl' }] } });
    expect((await update('C-RETIRED', 1)).value).toMatchObject({ followsControl: 'C-RETIRED', versionNumber: 2 });
    expect((await update(null, 2)).value).toMatchObject({ followsControl: null, versionNumber: 3 });
    await expect(update('C-RETIRED', 3)).rejects.toMatchObject({ status: 422, extra: { fields: [{ field: 'followsControl' }] } });
  });
});

describe('S-15 reads closures only for the viewed finding (sfh M4)', () => {
  it('one area finding with a bad line row breaks its own page, not another finding\'s', async () => {
    const p = await addProject(fx);
    await decide(p.id, 'Q-PP-04', 'partly');
    const area = await areaFinding(p.id);
    // A gate-answer-shaped version (no status) as the line question's current version: lineStatus refuses it.
    await addDecision(fx, p.id, { stage, questionId: 'Q-PP-04', contentVersionId: cv, status: null, scopeAnswer: 'yes' });
    const team = await addFinding(fx, p.id, { stage, source: 'team', riskArea: null });
    const page = (findingId: string) => loadFindingPage(ctxFor(fx, 'assessor'), { userId: fx.members.assessor.userId } as Identity, { projectId: p.id, findingId });
    expect((await page(team.id)).detail.id).toBe(team.id);
    await expect(page(area.id)).rejects.toThrow(FindingIntegrityError);
  });
});

describe('concurrency beside AC 10 (task review ⚠️ 1)', () => {
  it('a close by decision racing a Partly save in the same area: both settle, in one of the two serial outcomes (10 runs)', async () => {
    for (let i = 0; i < 10; i++) {
      const p = await addProject(fx);
      const area = await closableArea(p.id);
      const lines = await currentLines(p.id, ['Q-PP-04', 'Q-PP-05']);
      const [closed, saved] = await Promise.allSettled([closeArea(p.id, area.id, lines), decide(p.id, 'Q-PP-04', 'partly')]);
      expect(saved.status).toBe('fulfilled');
      const areas = await testDb.finding.findMany({ where: { projectId: p.id, source: 'area' }, include: { lines: true } });
      if (closed.status === 'fulfilled') {
        // The close first: the area finding is closed, and the save opened a new one holding Q-PP-04.
        expect(areas).toHaveLength(2);
        expect((await findingDetail(ctxFor(fx, 'assessor'), p.id, area.id)).state).toBe('closed_mitigation');
      } else {
        // The save first: the close saw a stale set.
        expect(closed.reason).toMatchObject({ status: 409, code: 'area_lines_stale' });
        expect(areas).toHaveLength(1);
        expect((await findingDetail(ctxFor(fx, 'assessor'), p.id, area.id)).state).toBe('open');
      }
    }
  });

  it('two parallel reopens of two closed area findings in one area: exactly one succeeds, the other is area_already_open (10 runs)', async () => {
    for (let i = 0; i < 10; i++) {
      const p = await addProject(fx);
      await decide(p.id, 'Q-PP-04', 'partly');
      const first = await areaFinding(p.id);
      await addAcceptedRisk(fx, first.id, {});
      await decide(p.id, 'Q-PP-05', 'partly');
      const second = await areaFinding(p.id);
      await addAcceptedRisk(fx, second.id, {});
      const r = await Promise.allSettled([reopen(p.id, first.id), reopen(p.id, second.id)]);
      expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
      const refused = r.find((x): x is PromiseRejectedResult => x.status === 'rejected');
      expect(refused?.reason).toMatchObject({ status: 409, code: 'area_already_open' });
    }
  });
});

describe('decision saves of line questions take the area key (db M1, ruling T4-R8)', () => {
  /** Holds the area key of (project, stage, area) in a transaction of its own until `release` is called. */
  function holdArea(projectId: string, areaId: string) {
    let release!: () => void;
    const released = new Promise<void>((r) => { release = r; });
    let held!: () => void;
    const isHeld = new Promise<void>((r) => { held = r; });
    const done = testDb.$transaction(async (tx) => {
      await lockArea(tx as unknown as TenantTx, projectId, stage, areaId);
      held();
      await released;
    }, { timeout: 30_000 });
    return { isHeld, release: async () => { release(); await done; } };
  }
  const settledWithin = <T>(p: Promise<T>, ms: number) =>
    Promise.race([p.then(() => 'settled', () => 'settled'), new Promise<string>((r) => { setTimeout(() => r('waiting'), ms); })]);
  const withdraw = (projectId: string, questionId: string, base: number) => withdrawDecision(ctxFor(fx, 'owner'), actor('owner'), {
    requestId: randomUUID(), stage, baseVersionNumber: base, withdrawalCode: 'entered_in_error', reason: 'Entered in error', projectId, questionId,
  } as never, D);

  it('a Done save of a question with a line in an open area finding waits for that area\'s key', async () => {
    const p = await addProject(fx);
    await decide(p.id, 'Q-PP-04', 'partly');
    const h = holdArea(p.id, 'PP-03');
    await h.isHeld;
    const save = decide(p.id, 'Q-PP-04', 'done');
    expect(await settledWithin(save, 1500)).toBe('waiting');
    await h.release();
    expect((await save).replayed).toBe(false);
  });

  it('a withdrawal of a line question waits for that area\'s key', async () => {
    const p = await addProject(fx);
    await decide(p.id, 'Q-PP-04', 'partly');
    await done(p.id, 'Q-PP-04');
    const h = holdArea(p.id, 'PP-03');
    await h.isHeld;
    const w = withdraw(p.id, 'Q-PP-04', 2);
    expect(await settledWithin(w, 1500)).toBe('waiting');
    await h.release();
    expect((await w).value.status).toBe('withdrawn');
  });

  it('a gate save waits for the key of an open area holding a line of a dependent question (Q-PP-13)', async () => {
    const p = await addProject(fx);
    await gate(p.id, 'yes');
    await decide(p.id, 'Q-PP-13', 'not_yet');
    const h = holdArea(p.id, 'PP-06');
    await h.isHeld;
    const base = await testDb.decisionVersion.count({ where: { projectId: p.id, questionId: 'Q-PP-GATE-SENSITIVE' } });
    const b: SaveDecisionRequest = {
      requestId: randomUUID(), stage, questionId: 'Q-PP-GATE-SENSITIVE', baseVersionNumber: base, status: null, scopeAnswer: 'no', optionsInPlace: [],
      reasonCode: null, reason: 'No personal data after all', decidedBy: { kind: 'member', userId: fx.members.assessor.userId }, declaredDate: '2026-11-20', evidenceIds: [],
    };
    const save = saveDecision(ctxFor(fx, 'assessor'), actor('assessor'), { ...b, projectId: p.id }, requestDigest({ path: { id: p.id }, body: b }));
    expect(await settledWithin(save, 1500)).toBe('waiting');
    await h.release();
    expect((await save).replayed).toBe(false);
  });

  it('a Done save of a question with no line does not wait on another area\'s key', async () => {
    const p = await addProject(fx);
    await decide(p.id, 'Q-PP-04', 'partly');
    const h = holdArea(p.id, 'PP-03');
    await h.isHeld;
    const save = decide(p.id, 'Q-PP-09', 'done');
    expect(await settledWithin(save, 3000)).toBe('settled');
    await h.release();
  });
});
