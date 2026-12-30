import { parseFindingSource } from '@/lib/findings/source';
import { randomUUID } from 'node:crypto';
import type { OrgRole, Prisma } from '@prisma/client';
import { assertTypedFindings } from '@/lib/data/typedOnly';
import { assertCan, withOrg, ForbiddenError, NotFoundError, type OrgContext, type TenantTx } from '@/lib/data/tenant';
import type {
  Actor, CalendarDate, FieldError, FindingEventKind, FindingState, MitigationKind, MitigationStatus, OutsideRole, Stage,
  StoredDecisionStatus, WriteOutcome,
} from '@/types/record';
import type {
  AcceptedRiskView, AcceptRiskRequest, AddMitigationRequest, AreaFindingSummary, AreaLineRef, CloseByDecisionRequest, DeciderView,
  FindingDetailView, FindingEventRequest, FindingEventView, FindingMovedConflict, FindingView, MitigationVersionView, UpdateMitigationRequest, UserRef,
} from '@/types/api';
import { AppError, ConflictError, ValidationFailed } from '@/lib/http/errors';
import { can } from '@/lib/authz/policy';
import { derivedRequestId, idempotentWrite } from '@/lib/data/idempotency';
import { isUniqueViolation, uniqueViolationIndex } from '@/lib/data/pgErrors';
import { assertProjectWritable } from '@/lib/data/projectGuard';
import { assertEvidenceAttachable } from '@/lib/data/evidenceGuard';
import { erasedFields, evidenceViews } from '@/lib/data/views';
import { sealsIncludingRows } from '@/lib/data/seals';
import { listedContents, loadContent, runningContent } from '@/lib/content/loader';
import { usesAreaFindings } from '@/lib/content/findingFields';
import { usesTypedFindings } from '@/lib/content/typedFindings';
import { assertNoEarlierFindingOpen, earlierAreasOf, lockAreaOfFinding, lockAreasOfOldFinding, openEarlierAreas, raiseAreaLine } from '@/lib/data/areaFindings';
import { closedConflict, people, refuseOnItems } from '@/lib/data/findingConflicts';
import {
  EVENT_SELECT, MITIGATION_SELECT, RISK_SELECT, currentRisk, loadRecords, lockFinding, nextFindingSeq, raisesAfterAcceptance, reopenedAt,
  type EventRow, type FindingRecord, type MitigationRow, type RiskRow,
} from '@/lib/data/findingRecords';
import { itemDecisionViews, DECISION_SELECT } from '@/lib/data/itemDecisions';
import { logRaised, raiseFromOldFinding, type RaisedItem } from '@/lib/data/itemWrites';
import { currentVersions, gateNoCounts, gateOf, lineStates, type LineState } from '@/lib/data/oldFindings';
import { isOver } from '@/lib/findings/itemState';
import type { ItemWithState } from '@/lib/data/items';
import { questionOfAnswer } from '@/lib/question/changedSince';
import { FindingIntegrityError, areaFindingName, controlChoice, controlCoverage, itemLine, placeEarlierFinding, shownLine, type ShownLine } from '@/lib/findings/lines';
import { contentRefById } from '@/lib/data/framework';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import { ACTION_FIELDS_COPY } from '@/lib/findings/action/copy';
import { STORED_CANCEL_REASONS } from '@/lib/findings/storedCancelReasons';
import { FINDING_MESSAGES, parseAcceptRisk, parseAddMitigation, parseCloseByDecision, parseFindingEvent, parseUpdateMitigation } from '@/lib/findings/validate';
import { eatDate, isOverdue } from '@/lib/followup/overdue';
import { logSecurityEvent } from '@/lib/security-logger';

/**
 * Findings service (SRS 9.4 "Findings service" row; FR-FND-01, 03 to 07): shortfall findings, mitigation
 * versions, accepted risks and finding events, and each finding's state derived by 5.3 item 11
 * (`deriveFindingState`) from exactly those rows. Every read and write runs inside `withOrg`, so row-level security
 * scopes it to the context's organisation, and every lookup is also scoped to the route's project, so a finding of
 * another project or organisation is not found (NFR-SEC-02). Rows are only ever inserted (append-only).
 *
 * Every write to an existing finding first takes the per-finding transaction lock (`lockFinding`), the same key the
 * `finding_seq_assign()` trigger takes (prisma/migrations/20261030000300_v060_03_tenant/migration.sql:347), so the
 * state a write checks is the state its insert lands on, and two writes to one finding never interleave.
 */

// ─── Locks ───────────────────────────────────────────────────────────────────────────────────────

/**
 * The finding's lock and, for a shortfall finding, the lock of every shortfall finding of its question and of every area
 * finding holding a line of its question, in id order: the set and order onShortfallSaved and raiseAreaLine take (after the
 * area key, which the caller takes first), so a reopen and a save on one question serialise and never deadlock, and the
 * reopen's checks that no other shortfall of the question is open and no open area finding holds its line hold until it
 * commits. A finding of another project reads as none here; loadFinding then answers 404.
 */
async function lockFindingAndQuestion(tx: TenantTx, projectId: string, findingId: string): Promise<void> {
  const f = await tx.finding.findFirst({ where: { id: findingId, projectId }, select: { source: true, questionId: true } });
  if (f === null || f.source !== 'shortfall' || f.questionId === null) {
    await lockFinding(tx, findingId);
    return;
  }
  const ids = await tx.finding.findMany({
    where: { projectId, OR: [{ questionId: f.questionId, source: 'shortfall' }, { source: 'area', lines: { some: { questionId: f.questionId } } }] },
    select: { id: true }, orderBy: { id: 'asc' },
  });
  for (const { id } of ids) await lockFinding(tx, id);
}

// ─── Views ───────────────────────────────────────────────────────────────────────────────────────

const iso = (d: Date) => d.toISOString();
const day = (d: Date): CalendarDate => d.toISOString().slice(0, 10);

/** The one element of a result that must hold exactly one: a row just inserted or found in the same transaction. */
function one<T>(xs: readonly T[], what: string): T {
  if (xs.length !== 1) throw new Error(`findings: expected exactly one ${what}, got ${xs.length}`);
  return xs[0];
}

/** Every mitigation version view: names with the former-member mark, evidence with its erased mark, erased fields (FR-REV-08). */
export async function mitigationViews(tx: TenantTx, rows: readonly MitigationRow[]): Promise<MitigationVersionView[]> {
  if (rows.length === 0) return [];
  const [person, evidence, erased] = await Promise.all([
    people(tx, rows.flatMap((r) => [r.ownerUserId, r.enteredById, ...r.confirmations.map((c) => c.confirmedById)])),
    evidenceViews(tx, rows.flatMap((r) => r.evidence.map((e) => e.evidenceId))),
    erasedFields(tx, 'mitigation_versions', rows.map((r) => r.id)),
  ]);
  const item = (r: MitigationRow, id: string) => {
    const v = evidence.get(id);
    // mitigation_evidence holds a foreign key to evidence, whose rows are never deleted (5.3 item 8).
    if (v === undefined) throw new Error(`findings view: mitigation version ${r.id} attaches evidence ${id}, which has no evidence row`);
    return v;
  };
  return rows.map((r): MitigationVersionView => ({
    id: r.id, findingId: r.findingId, mitigationId: r.mitigationId, versionNumber: r.versionNumber, baseVersionNumber: r.baseVersionNumber,
    what: r.what, changeNote: r.changeNote, owner: person(r.id, r.ownerUserId), dueDate: day(r.dueDate),
    status: r.status as MitigationStatus, kind: r.kind as MitigationKind, followsControl: r.followsControl, closureNote: r.closureNote,
    closureDecisionVersionId: r.closureDecisionVersionId, cancelReason: r.cancelReason, enteredBy: person(r.id, r.enteredById),
    enteredByRole: r.enteredByRole, findingSeq: r.findingSeq, receivedAt: iso(r.receivedAt),
    evidence: r.evidence.map((e) => item(r, e.evidenceId)).sort((x, y) => x.uploadedAt.localeCompare(y.uploadedAt) || x.id.localeCompare(y.id)),
    erasedFields: erased.get(r.id)?.fields ?? [], heldBy: r.heldBy, askedOn: r.askedOn === null ? null : day(r.askedOn),
    // The database keeps one for each version.
    confirmation: r.confirmations.map((c) => ({ by: person(r.id, c.confirmedById), byRole: c.confirmedByRole, receivedAt: iso(c.receivedAt), evidenceId: c.evidenceId })).at(0) ?? null,
  }));
}

async function riskViews(tx: TenantTx, rows: readonly RiskRow[]): Promise<AcceptedRiskView[]> {
  if (rows.length === 0) return [];
  const [person, erased] = await Promise.all([
    people(tx, rows.flatMap((r) => (r.acceptedByUserId ? [r.enteredById, r.acceptedByUserId] : [r.enteredById]))),
    erasedFields(tx, 'accepted_risks', rows.map((r) => r.id)),
  ]);
  return rows.map((r): AcceptedRiskView => {
    let acceptedBy: DeciderView;
    if (r.acceptedByUserId !== null) acceptedBy = { kind: 'member', user: person(r.id, r.acceptedByUserId) };
    else if (r.acceptedByRole !== null) acceptedBy = { kind: 'outside_role', role: r.acceptedByRole as OutsideRole };
    // acceptRisk always stores one of the two (accepted_risks_accepted_by_check allows none, so the rule is the writer's).
    else throw new Error(`findings view: accepted risk ${r.id} names nobody who accepted it`);
    return {
      id: r.id, findingId: r.findingId, acceptedBy, accepterRole: r.accepterRole, reason: r.reason, lookAgainNote: r.lookAgainNote,
      lookAgainOn: r.lookAgainOn === null ? null : day(r.lookAgainOn), enteredBy: person(r.id, r.enteredById), enteredByRole: r.enteredByRole,
      findingSeq: r.findingSeq, receivedAt: iso(r.receivedAt), erasedFields: erased.get(r.id)?.fields ?? [],
    };
  });
}

async function eventViews(tx: TenantTx, rows: readonly EventRow[]): Promise<FindingEventView[]> {
  if (rows.length === 0) return [];
  const person = await people(tx, rows.map((r) => r.byId));
  return rows.map((r): FindingEventView => ({
    id: r.id, findingId: r.findingId, kind: r.kind as FindingEventKind, eventCode: r.eventCode, reason: r.reason,
    by: person(r.id, r.byId), at: iso(r.at), findingSeq: r.findingSeq,
  }));
}

/**
 * The cancel reason of the versions an acceptance saves (FR-FND-05, 5.3 item 11 rule 2). STORED: NEVER REWORD. It is a
 * data constant (lib/findings/storedCancelReasons.ts), not the copy sentence, so a copy edit cannot change what is stored.
 * Rows written before the `riskAccepted` wording hold "risk accepted"; the finding page shows both in the copy sentence
 * (`cancelReasonText`).
 */
const RISK_ACCEPTED_REASON = STORED_CANCEL_REASONS.riskAccepted;

const isOpenWork = (m: { status: string }) => m.status === 'planned' || m.status === 'in_progress';

/**
 * Each area finding's summary: its name by `areaFindingName` and its line questions in the order they were
 * added (`linkedAt`, then id). One statement for the lines of all of them; the first line's content version is read only for an
 * area running content no longer holds (retired). No statement at all when `records` holds no area finding. An area finding
 * with no line, or without its risk area, breaks what the raising write guarantees: `FindingIntegrityError`.
 */
async function areaSummaries(tx: TenantTx, records: readonly FindingRecord[]): Promise<Map<string, AreaFindingSummary>> {
  const area = records.filter((r) => r.finding.source === 'area' || r.finding.source === 'item');
  const out = new Map<string, AreaFindingSummary>();
  if (area.length === 0) return out;
  const rows = await tx.findingLine.findMany({
    where: { projectId: { in: [...new Set(area.map((r) => r.finding.projectId))] }, areaFindingId: { in: area.map((r) => r.finding.id) } },
    select: { areaFindingId: true, questionId: true, decisionVersion: { select: { contentVersionId: true } } },
    orderBy: [{ linkedAt: 'asc' }, { id: 'asc' }],
  });
  const running = runningContent();
  for (const r of area) {
    const mine = rows.filter((l) => l.areaFindingId === r.finding.id);
    const areaId = r.finding.riskArea;
    // findings_area_check: an area finding names its risk area; raiseAreaLine inserts the finding with its first line.
    if (areaId === null) throw new FindingIntegrityError(`findings: area finding ${r.finding.id} has no risk area`);
    if (mine.length === 0) throw new FindingIntegrityError(`findings: area finding ${r.finding.id} has no line`);
    const firstLine = running.areas.has(areaId) ? null : loadContent((await contentRefById(tx, mine[0].decisionVersion.contentVersionId)).semver as never);
    const moved = r.old.movedTo.map((m) => m.questionId);
    out.set(r.finding.id, { ...areaFindingName(areaId, running, firstLine), questionIds: mine.map((l) => l.questionId), ...(moved.length > 0 && { moved }) });
  }
  return out;
}

/** The list views of the records, with `overdueMitigations` counted against `today` (FR-FUP-02's rule, `isOverdue`); an area finding with its `area`. */
async function findingViews(tx: TenantTx, records: readonly FindingRecord[], today: CalendarDate): Promise<FindingView[]> {
  if (records.length === 0) return [];
  const person = await people(tx, records.map((r) => r.finding.raisedById));
  const areas = await areaSummaries(tx, records);
  return records.map((r): FindingView => {
    const { finding: f, current, state, items } = r;
    const open = current.filter(isOpenWork);
    const last = r.old.acceptances.at(-1);
    const ended = state === 'open' && last !== undefined && last.findingSeq > reopenedAt(r) ? last.endedAlone : null;
    const area = areas.get(f.id);
    return {
      id: f.id, projectId: f.projectId, stage: f.stage as Stage, source: parseFindingSource(f.source), questionId: f.questionId,
      decisionVersionId: f.decisionVersionId, riskArea: f.riskArea, title: f.title, description: f.description,
      raisedBy: person(f.id, f.raisedById), raisedAt: iso(f.raisedAt), state,
      openMitigations: open.length, hasNoMitigation: open.length === 0,
      overdueMitigations: current.filter((m) => isOverdue({ status: m.status as MitigationStatus, dueDate: day(m.dueDate) }, state, today)).length,
      ...(area === undefined ? {} : { area }),
      ...(items.length === 0 ? {} : { items: { type: items[0].type, list: items.map((i) => ({ id: i.id, questionId: i.questionId, sentence: itemSentence(i), state: i.state, raisedBy: i.raisedBy, due: i.due, until: i.until, found: i.found, endedAlone: i.endedAlone })) } }),
      ...(last === undefined || (state !== 'accepted' && ended === null) ? {} : { acceptance: { until: state === 'accepted' ? last.lastDay : null, endedAlone: ended } }),
    };
  });
}

/**
 * What is the matter with an item, in the running words of its question; in those of the answer that raised it where the question asks
 * something else since, or is no longer there. Content that raises items has a sentence for every type (`checkTypedFindings`). An item can
 * also be raised from an answer that is older than findings with types: where the running words have no sentence of its type any more, it
 * reads as in the newest version that has one.
 */
function itemSentence(i: ItemWithState): string {
  const [now, then] = [runningContent().questions.get(i.questionId), loadContent(i.semver).questions.get(i.questionId)];
  const s = [questionOfAnswer(now, then, i.semver, null), now, then].map((q) => q?.findingSentences?.[i.type]).find((x) => x !== undefined)
    ?? listedContents().map((c) => c.questions.get(i.questionId)?.findingSentences?.[i.type]).find((x) => x !== undefined);
  if (s === undefined) throw new FindingIntegrityError(`findings: no content words item ${i.id} (${i.type}) of ${i.questionId}`);
  return s;
}

/** The finding of the project with its rows, or `NotFoundError` (a finding of another project or organisation is not found, NFR-SEC-02). */
async function loadFinding(tx: TenantTx, projectId: string, findingId: string): Promise<FindingRecord> {
  const [record] = await loadRecords(tx, { id: findingId, projectId });
  if (record === undefined) throw new NotFoundError();
  return record;
}

/** NFR-OBS-01: FINDING_CLOSED after the transaction committed, never for a replay, ids only (NFR-PRIV-03). */
function logClosed(ctx: OrgContext, actor: Actor, findingId: string, state: FindingState): void {
  logSecurityEvent('FINDING_CLOSED', 'info', { userId: actor.userId, details: { orgId: ctx.orgId, findingId, state } });
}

// ─── Shortfall findings (FR-FND-01) ──────────────────────────────────────────────────────────────

/** A question's shortfall findings in the order they were raised: by the number of the version that raised each, never by a time. */
const BY_RAISING_VERSION: Prisma.FindingOrderByWithRelationInput[] = [{ decisionVersion: { versionNumber: 'asc' } }, { id: 'asc' }];

/** What a save raised: a shortfall finding, or a line on an area finding or an item on a finding of open items (created by this save when `createdArea`). */
export type RaisedFinding =
  | { source: 'shortfall'; findingId: string }
  | { source: 'area' | 'item'; findingId: string; lineId: string; createdArea: boolean };

/**
 * Called by the decision service inside its save transaction, after the version insert (SRS 9.4 sequence).
 * FR-FND-01: only a `partly` or `not_yet` version raises a finding, and only when the question has no
 * open shortfall finding (team findings never count, FR-FND-02). When the question's latest shortfall finding L is
 * closed by an accepted risk A, a new one is raised only if a version numbered above V_A and below this one has status
 * `done` or `not_applicable`, or this status is worse than V_A's, where V_A is the question's highest-numbered version
 * below this one received at or before A. V_A excludes this version itself: a save that waited on L's lock behind
 * an acceptance would otherwise compare its status with itself. Only `partly` and `not_yet` are ranked, so a V_A of
 * any other status (done, a withdrawal) opens a new finding: the rule never hides a shortfall it cannot rank.
 *
 * The question's shortfall findings are locked (in id order) before their state is read, so an acceptance or a reopen
 * in flight is either seen committed or waits for this save. Returns `null`, not a throw, when nothing is raised. The
 * new finding carries `derivedRequestId(request.requestId, 'findings:' + version.id)` and `request.digest`. No log
 * line here: the decision service logs `FINDING_RAISED` after its save commits.
 *
 * Findings release: when the version's own content version (the running one it was saved
 * against) uses area findings, no shortfall finding is raised: `raiseAreaLine` (lib/data/areaFindings.ts) adds a line to
 * the area finding of the question's primary area instead, under that area's lock, and the result says which.
 */
export async function onShortfallSaved(
  tx: TenantTx,
  ctx: OrgContext,
  version: { id: string; projectId: string; stage: Stage; questionId: string; status: StoredDecisionStatus | null; enteredById: string },
  request: { requestId: string; digest: string },
): Promise<RaisedFinding | null> {
  if (version.status !== 'partly' && version.status !== 'not_yet') return null;
  const own = await tx.decisionVersion.findUniqueOrThrow({
    where: { id: version.id }, select: { versionNumber: true, contentVersion: { select: { semver: true } } },
  });
  const content = loadContent(own.contentVersion.semver);
  if (usesAreaFindings(content)) {
    const raised = await raiseAreaLine(tx, ctx, { ...version, status: version.status, versionNumber: own.versionNumber }, request, content);
    return raised === null ? null : { source: 'area', findingId: raised.areaFindingId, lineId: raised.lineId, createdArea: raised.createdArea };
  }
  const where = { projectId: version.projectId, questionId: version.questionId, source: 'shortfall' };
  const ids = (await tx.finding.findMany({ where, select: { id: true }, orderBy: { id: 'asc' } })).map((f) => f.id);
  for (const id of ids) await lockFinding(tx, id);
  const records = await loadRecords(tx, where, BY_RAISING_VERSION);
  if (records.some((r) => r.state === 'open')) return null;
  const latest = records.at(-1);
  if (latest !== undefined && latest.state === 'closed_accepted_risk' && !(await raisesAfterAcceptance(tx, version, latest))) return null;
  const created = await tx.finding.create({
    data: {
      orgId: ctx.orgId, projectId: version.projectId, stage: version.stage, source: 'shortfall', questionId: version.questionId,
      decisionVersionId: version.id, riskArea: null, title: null, description: null, raisedById: version.enteredById,
      requestId: derivedRequestId(request.requestId, 'findings:' + version.id), requestDigest: request.digest,
    },
    select: { id: true },
  });
  return { source: 'shortfall', findingId: created.id };
}

// ─── Mitigations (FR-FND-03, FR-FND-04) ──────────────────────────────────────────────────────────

/** The unique index that numbers a mitigation's versions (5.3 item 3): the backstop behind the finding lock. */
const MITIGATION_VERSION_INDEX = 'mitigation_versions_orgId_mitigationId_versionNumber_key';

/** True when the account is an active member of the transaction's organisation whose role holds `mitigation:write` (FR-FND-03). */
async function mayOwnMitigation(tx: TenantTx, userId: string): Promise<boolean> {
  const m = await tx.membership.findFirst({ where: { userId, status: 'active' }, select: { role: true } });
  return m !== null && can(m.role, 'mitigation:write');
}

/** The view of one stored mitigation version, by id (the replay of `idempotentWrite`). */
async function mitigationViewById(tx: TenantTx, id: string): Promise<MitigationVersionView> {
  return one(await mitigationViews(tx, await tx.mitigationVersion.findMany({ where: { id }, select: MITIGATION_SELECT })), `mitigation version ${id}`);
}

/**
 * Whether a mitigation of the finding may follow `control`: one of
 * `controlChoice` over running content, the list the page offers; or, on an update, the mitigation's current stored value,
 * kept unchanged (`stored`), so a pilot mitigation stays editable, even one following a control running content no longer
 * holds (the form shows it labelled as no longer offered). Null when it may; otherwise the field message, which
 * names why when the finding offers no control because of its lines (`controlCoverage`), so a write that
 * lost a race to a save hiding the controls says what S-15 would now say.
 */
async function controlRefusal(tx: TenantTx, projectId: string, { finding: f, items }: FindingRecord, control: string, stored: string | null): Promise<string | null> {
  // The stored value is kept unchanged on update, even when running content no longer holds it.
  if (control === stored) return null;
  const content = runningContent();
  if (!content.controls.has(control)) return FINDING_MESSAGES.followsControl;
  const source = parseFindingSource(f.source);
  // An area finding's live lines, read under the area key the write holds, with what the same content says of
  // each question's controls (as S-15 reads them, `lib/findings/pageData.ts`). Other findings have no lines read here.
  let lines: ShownLine[] = [];
  if (source === 'area') {
    const states = (await lineStates(tx, projectId, [{ ...f, source }])).get(f.id);
    // lineStates keys every finding it is given before it reads a row, and the raising write inserts an area finding with its
    // first line: no entry, or an empty one, is a fault, never "no open line".
    if (states === undefined || states.length === 0) throw new FindingIntegrityError(`findings: area finding ${f.id} has no line`);
    lines = states.map((l) => shownLine(l, content));
  }
  if (source === 'item') lines = items.map((i) => itemLine(i.type, i, content));
  const finding = { source, riskArea: f.riskArea, questionId: f.questionId };
  if (controlChoice(finding, content, lines).some((c) => c.id === control)) return null;
  switch (controlCoverage(finding, content, lines)) {
    case 'none_covered': return FINDING_MESSAGES.followsControlNoneCovered;
    case 'no_open_line': return FINDING_MESSAGES.followsControlNoOpenLine;
    case 'covered': return FINDING_MESSAGES.followsControl;
  }
}

type MitigationWrite = {
  projectId: string; findingId: string;
  /**
   * null: a new mitigation (`addMitigation`); otherwise the mitigation updated (`updateMitigation`) with the base the
   * person saw.
   */
  update: { mitigationId: string; baseVersionNumber: number; changeNote: string | null } | null;
  req: AddMitigationRequest;
};

/**
 * One mitigation version, retry-safe by request id and digest (`idempotentWrite`, 5.3 item 4), inside one transaction in
 * this order: the project is writable; the finding lock; the finding of this project (else 404) and, for an update, the
 * mitigation of this finding (else 404); the finding is open (else 409 `finding_not_open` with who closed it and when);
 * for an update, the current version is not cancelled (cancelled is final, 5.3 item 11) and is the base (else 409
 * `base_version_moved` with the current version, FR-FND-03); the owner is an active member whose role holds
 * `mitigation:write`, one text for a viewer, a former member and a stranger alike, so the answer does not reveal
 * membership; `followsControl` is a control of the running content; a due date moved later carries a change note; the
 * evidence is of this project. The version is entered by the session's account and role; the database sets the
 * received time. FINDING_CLOSED is logged after the commit when the version closed the finding.
 */
async function writeMitigation(ctx: OrgContext, actor: Actor, w: MitigationWrite, digest: string): Promise<WriteOutcome<MitigationVersionView>> {
  const { req } = w;
  let closed = false;
  let raised: RaisedItem[] = [];
  let outcome: WriteOutcome<MitigationVersionView>;
  try {
    outcome = await idempotentWrite(ctx, {
      table: 'mitigation_versions', requestId: req.requestId, digest, actorUserId: actor.userId, replay: mitigationViewById,
      write: async (tx) => {
        await assertProjectWritable(tx, w.projectId);
        const areaId = await lockAreasOfOldFinding(tx, w.projectId, w.findingId);
        await lockFinding(tx, w.findingId);
        const record = await loadFinding(tx, w.projectId, w.findingId);
        let current: MitigationRow | null = null;
        if (w.update !== null) {
          const mitigationId = w.update.mitigationId;
          current = record.current.find((m) => m.mitigationId === mitigationId) ?? null;
          if (current === null) throw new NotFoundError();
        }
        // Work on open items goes on until its owner ends it; no new work starts where nothing is open. The same holds for an older finding
        // whose questions have moved, and one that is accepted until a last day may be worked on all the while.
        const typed = record.items.length > 0 || record.state === 'moved';
        const over = record.items.length > 0 ? record.items.every((i) => isOver(i.state.state)) : record.state !== 'open' && record.state !== 'accepted';
        const ends = req.status === 'done' || req.status === 'cancelled';
        if (over && (!typed || current === null || !ends)) {
          if (typed && current !== null) throw new ValidationFailed([{ field: 'status', message: record.state === 'moved' ? FINDING_MESSAGES.allMoved : FINDING_MESSAGES.nothingOpen }]);
          throw new ConflictError('finding_not_open', await closedConflict(tx, record));
        }
        // Only an update has a current version (a new mitigation has none).
        if (current !== null) {
          if (current.status === 'cancelled') throw new ValidationFailed([{ field: 'status', message: FINDING_MESSAGES.cancelledFinal }]);
          if (w.update?.baseVersionNumber !== current.versionNumber) {
            throw new ConflictError('base_version_moved', one(await mitigationViews(tx, [current]), `mitigation version ${current.id}`));
          }
        }
        const errors: FieldError[] = [];
        if (!(await mayOwnMitigation(tx, req.ownerUserId))) errors.push({ field: 'ownerUserId', message: FINDING_MESSAGES.ownerUserId });
        const refused = req.followsControl === null ? null : await controlRefusal(tx, w.projectId, record, req.followsControl, current?.followsControl ?? null);
        if (refused !== null) errors.push({ field: 'followsControl', message: refused });
        if (current !== null && w.update?.changeNote === null && req.dueDate > day(current.dueDate)) {
          errors.push({ field: 'changeNote', message: FINDING_MESSAGES.changeNote });
        }
        if (req.held != null) assertTypedFindings();
        if (req.held?.askedOn != null && req.held.askedOn > eatDate(new Date())) errors.push({ field: 'askedOn', message: ACTION_FIELDS_COPY.askedOnLater });
        if (errors.length > 0) throw new ValidationFailed(errors);
        await assertEvidenceAttachable(tx, w.projectId, req.evidenceIds);
        const created = await tx.mitigationVersion.create({
          data: {
            orgId: ctx.orgId, findingId: w.findingId, mitigationId: w.update?.mitigationId ?? randomUUID(),
            versionNumber: (current?.versionNumber ?? 0) + 1, baseVersionNumber: w.update?.baseVersionNumber ?? null,
            what: req.what, changeNote: w.update?.changeNote ?? null, ownerUserId: req.ownerUserId,
            dueDate: new Date(`${req.dueDate}T00:00:00.000Z`), status: req.status,
            // An update keeps the mitigation's kind, as acceptRisk's cancelled versions do, so a decision closure is not relabelled.
            kind: current?.kind ?? 'action', followsControl: req.followsControl,
            closureNote: req.closureNote, closureDecisionVersionId: null, cancelReason: req.cancelReason,
            ...(req.held === undefined ? { heldBy: current?.heldBy ?? null, askedOn: current?.askedOn ?? null }
              : { heldBy: req.held?.by ?? null, askedOn: req.held?.askedOn == null ? null : new Date(`${req.held.askedOn}T00:00:00.000Z`) }),
            enteredById: actor.userId, enteredByRole: actor.role, findingSeq: await nextFindingSeq(tx, w.findingId),
            requestId: req.requestId, requestDigest: digest,
          },
          select: { id: true },
        });
        if (req.evidenceIds.length > 0) {
          await tx.mitigationEvidence.createMany({ data: req.evidenceIds.map((evidenceId) => ({ orgId: ctx.orgId, versionId: created.id, evidenceId })) });
        }
        closed = record.state === 'open' && (await loadFinding(tx, w.projectId, w.findingId)).state === 'closed_mitigation';
        // A version that closes an area finding (done, or a cancel of its last open work) while an
        // earlier finding in the area is open is refused; the throw rolls this transaction back, so nothing is written.
        if (closed && areaId !== null) await assertNoEarlierFindingOpen(tx, w.projectId, record.finding.stage as Stage, areaId);
        if (closed) {
          const f = { ...record.finding, source: parseFindingSource(record.finding.source) };
          const lines = (await lineStates(tx, w.projectId, [f])).get(f.id) ?? [];
          raised = await raiseFromOldFinding(tx, ctx, { projectId: w.projectId, stage: f.stage as Stage }, lines.filter((l) => l.status === 'short').map((l) => l.questionId), actor.userId, { requestId: req.requestId, digest }, new Date());
        }
        return mitigationViewById(tx, created.id);
      },
    });
  } catch (e) {
    // idempotentWrite rethrows an attempt's own error only when no row holds this request id, so a violation of the
    // numbering index here is another write that took the number first (5.3 item 3): the conflict it is, with the current version.
    if (w.update !== null && isUniqueViolation(e) && uniqueViolationIndex(e) === MITIGATION_VERSION_INDEX) {
      throw await mitigationMoved(ctx, w, e);
    }
    throw e;
  }
  if (!outcome.replayed && closed) logClosed(ctx, actor, w.findingId, 'closed_mitigation');
  if (!outcome.replayed) logRaised(ctx, actor, w.projectId, raised);
  return outcome;
}

/**
 * The 409 for a base that is not the current version, carrying the mitigation's current version read anew, of this
 * finding and project. Every writer takes the finding lock, so this backstop fires only for a writer that did not, and
 * no test reaches it (5.3 item 3 keeps it as the backstop).
 * With no version past the base to show, the violation is not a lost race, and is rethrown unchanged.
 */
async function mitigationMoved(ctx: OrgContext, w: MitigationWrite, violation: unknown): Promise<unknown> {
  const update = w.update as NonNullable<MitigationWrite['update']>;
  const cur = await withOrg(ctx, async (tx) => {
    const row = await tx.mitigationVersion.findFirst({
      where: { mitigationId: update.mitigationId, findingId: w.findingId, finding: { projectId: w.projectId } },
      select: MITIGATION_SELECT, orderBy: { versionNumber: 'desc' },
    });
    return row === null || row.versionNumber <= update.baseVersionNumber ? null : one(await mitigationViews(tx, [row]), `mitigation ${update.mitigationId}`);
  });
  if (cur === null) return violation;
  return new ConflictError('base_version_moved', cur);
}

/**
 * `POST /api/v1/orgs/[slug]/projects/[id]/findings/[findingId]/mitigations`: version 1 of a new mitigation of an open
 * finding (FR-FND-03, FR-FND-04).
 */
export async function addMitigation(
  ctx: OrgContext, actor: Actor, a: AddMitigationRequest & { projectId: string; findingId: string }, digest: string,
): Promise<WriteOutcome<MitigationVersionView>> {
  assertCan(ctx, 'mitigation:write');
  return writeMitigation(ctx, actor, { projectId: a.projectId, findingId: a.findingId, update: null, req: parseAddMitigation(a) }, digest);
}

/**
 * `POST /api/v1/orgs/[slug]/projects/[id]/findings/[findingId]/mitigations/[mitigationId]`: the next version of a
 * mitigation, based on the version the person last saw (FR-FND-03, IC-7).
 */
export async function updateMitigation(
  ctx: OrgContext, actor: Actor,
  a: UpdateMitigationRequest & { projectId: string; findingId: string; mitigationId: string }, digest: string,
): Promise<WriteOutcome<MitigationVersionView>> {
  assertCan(ctx, 'mitigation:write');
  const req = parseUpdateMitigation(a);
  return writeMitigation(ctx, actor, {
    projectId: a.projectId, findingId: a.findingId, req,
    update: { mitigationId: a.mitigationId, baseVersionNumber: req.baseVersionNumber, changeNote: req.changeNote },
  }, digest);
}

// ─── Accepted risks (FR-FND-05) ──────────────────────────────────────────────────────────────────

async function riskViewById(tx: TenantTx, id: string): Promise<AcceptedRiskView> {
  return one(await riskViews(tx, await tx.acceptedRisk.findMany({ where: { id }, select: RISK_SELECT })), `accepted risk ${id}`);
}

/**
 * `POST /api/v1/orgs/[slug]/projects/[id]/findings/[findingId]/accepted-risks` (FR-FND-05): `accept` closes an open
 * finding as an accepted risk; `keep_accepted` records "Looked at again: keep
 * accepted" on a finding closed by one, a new accepted risk that becomes the current one. Any other state answers 409
 * `finding_not_open` with who closed it and when (7.4.4), or `finding_already_open` for `keep_accepted` on an open
 * finding. Under the finding lock, in one transaction: the accepted risk, entered by the session's account and role,
 * with `accepterRole` the role at the time of a member who accepted (a current member, else 422; an outside role is
 * stored as itself); then, for every mitigation whose current version is planned or in progress, a cancelled version
 * with the stored acceptance reason (`RISK_ACCEPTED_REASON`, from `STORED_CANCEL_REASONS`: data, not copy) based on it (5.3 item 11 rule 2), whose request id is
 * `derivedRequestId(requestId, 'mitigation_versions:' + mitigationId)`. RISK_ACCEPTED, and for `accept` FINDING_CLOSED,
 * are logged after the commit.
 */
export async function acceptRisk(
  ctx: OrgContext, actor: Actor, a: AcceptRiskRequest & { projectId: string; findingId: string }, digest: string,
): Promise<WriteOutcome<AcceptedRiskView>> {
  assertCan(ctx, 'risk:accept');
  const req = parseAcceptRisk(a);
  const outcome = await idempotentWrite(ctx, {
    table: 'accepted_risks', requestId: req.requestId, digest, actorUserId: actor.userId, replay: riskViewById,
    write: async (tx) => {
      await assertProjectWritable(tx, a.projectId);
      const areaId = await lockAreaOfFinding(tx, a.projectId, a.findingId, { earlier: false });
      await lockFinding(tx, a.findingId);
      const record = await loadFinding(tx, a.projectId, a.findingId);
      refuseOnItems(record.finding);
      // Where findings have types an acceptance names who bears the consequence and its last day (`recordItemDecision`). A form that was
      // opened before then sends neither.
      if (usesTypedFindings(runningContent())) throw new AppError(409, 'accept_form_changed', FINDINGS_COPY.failures.acceptFormChanged);
      const wanted: FindingState = req.mode === 'accept' ? 'open' : 'closed_accepted_risk';
      if (record.state !== wanted) {
        if (record.state === 'open') throw new ConflictError('finding_already_open');
        throw new ConflictError('finding_not_open', await closedConflict(tx, record));
      }
      // Accepting closes the area finding, refused while an earlier finding in the area is open. Keep accepted
      // closes nothing (the finding is already closed), so it is not refused.
      if (areaId !== null && req.mode === 'accept') await assertNoEarlierFindingOpen(tx, a.projectId, record.finding.stage as Stage, areaId);
      let accepterRole: OrgRole | null = null;
      if (req.acceptedBy.kind === 'member') {
        const userId = req.acceptedBy.userId;
        // memberHistory's 'member' rule (lib/data/views.ts: a membership row of this organisation, RLS-scoped), read
        // here directly because the role at the time is needed too (accepterRole).
        const m = await tx.membership.findFirst({ where: { userId }, select: { role: true } });
        if (m === null) throw new ValidationFailed([{ field: 'acceptedBy', message: FINDING_MESSAGES.acceptedBy }]);
        accepterRole = m.role;
      }
      const created = await tx.acceptedRisk.create({
        data: {
          orgId: ctx.orgId, findingId: a.findingId,
          acceptedByUserId: req.acceptedBy.kind === 'member' ? req.acceptedBy.userId : null,
          acceptedByRole: req.acceptedBy.kind === 'outside_role' ? req.acceptedBy.role : null,
          accepterRole, reason: req.reason, lookAgainNote: req.lookAgainNote,
          lookAgainOn: req.lookAgainOn === null ? null : new Date(`${req.lookAgainOn}T00:00:00.000Z`),
          enteredById: actor.userId, enteredByRole: actor.role, findingSeq: await nextFindingSeq(tx, a.findingId),
          requestId: req.requestId, requestDigest: digest,
        },
        select: { id: true },
      });
      for (const m of record.current.filter(isOpenWork)) {
        await tx.mitigationVersion.create({
          data: {
            orgId: ctx.orgId, findingId: a.findingId, mitigationId: m.mitigationId, versionNumber: m.versionNumber + 1,
            baseVersionNumber: m.versionNumber, what: m.what, changeNote: null, ownerUserId: m.ownerUserId, dueDate: m.dueDate,
            status: 'cancelled', kind: m.kind, followsControl: m.followsControl, closureNote: null, closureDecisionVersionId: null,
            cancelReason: RISK_ACCEPTED_REASON, heldBy: m.heldBy, askedOn: m.askedOn, enteredById: actor.userId, enteredByRole: actor.role,
            findingSeq: await nextFindingSeq(tx, a.findingId),
            requestId: derivedRequestId(req.requestId, 'mitigation_versions:' + m.mitigationId), requestDigest: digest,
          },
        });
      }
      return riskViewById(tx, created.id);
    },
  });
  if (!outcome.replayed) {
    logSecurityEvent('RISK_ACCEPTED', 'info', {
      userId: actor.userId, details: { orgId: ctx.orgId, findingId: a.findingId, acceptedRiskId: outcome.value.id },
    });
    if (req.mode === 'accept') logClosed(ctx, actor, a.findingId, 'closed_accepted_risk');
  }
  return outcome;
}

// ─── Finding events (FR-FND-07) ──────────────────────────────────────────────────────────────────

async function eventViewById(tx: TenantTx, id: string): Promise<FindingEventView> {
  return one(await eventViews(tx, await tx.findingEvent.findMany({ where: { id }, select: EVENT_SELECT })), `finding event ${id}`);
}

/**
 * One finding event, retry-safe (`idempotentWrite` on `finding_events`, replayed only as an event of the same kind), under the finding lock: the project is writable,
 * the finding is of this project (else 404), `refuse` passes on the finding as it stands, and the event is recorded with
 * the reason, by the session's account, with the next findingSeq (the database sets the time).
 */
async function writeEvent(
  ctx: OrgContext, actor: Actor, a: FindingEventRequest & { projectId: string; findingId: string }, digest: string,
  kind: FindingEventKind, refuse: (tx: TenantTx, r: FindingRecord) => Promise<void> | void,
): Promise<WriteOutcome<FindingEventView>> {
  const req = parseFindingEvent(a);
  // The reopen and withdrawal routes take the same body and path ids, so their digests are equal and both key on
  // finding_events: a request
  // id first used for the other kind is the changed-request refusal, never a replay of the other action (5.3 item 4).
  const replay = async (tx: TenantTx, id: string): Promise<FindingEventView> => {
    const seen = await eventViewById(tx, id);
    if (seen.kind !== kind) throw new AppError(409, 'request_id_reused');
    return seen;
  };
  return idempotentWrite(ctx, {
    table: 'finding_events', requestId: req.requestId, digest, actorUserId: actor.userId, replay,
    write: async (tx) => {
      await assertProjectWritable(tx, a.projectId);
      // The area key before any finding lock; an earlier finding's reopen takes its placed area's key.
      await lockAreaOfFinding(tx, a.projectId, a.findingId, { earlier: kind === 'reopened' });
      await lockFindingAndQuestion(tx, a.projectId, a.findingId);
      await refuse(tx, await loadFinding(tx, a.projectId, a.findingId));
      const created = await tx.findingEvent.create({
        data: {
          orgId: ctx.orgId, findingId: a.findingId, kind, eventCode: null, reason: req.reason, byId: actor.userId,
          findingSeq: await nextFindingSeq(tx, a.findingId), requestId: req.requestId, requestDigest: digest,
        },
        select: { id: true },
      });
      return eventViewById(tx, created.id);
    },
  });
}

/**
 * `POST /api/v1/orgs/[slug]/projects/[id]/findings/[findingId]/reopen` (FR-FND-07): reopen a closed finding with a
 * reason. Its earlier accepted risks and done mitigations count no
 * longer (5.3 item 11's R); they stay in its history. A withdrawn finding cannot be reopened (409 `finding_withdrawn`),
 * nor an open one (409 `finding_already_open`). An earlier (shortfall) finding is not reopened while another of
 * its question is open or its question has a line in an open area finding (409 `finding_already_open`); an area
 * finding is not reopened while another area finding of its (project, stage, area) is open (409 `area_already_open`).
 */
export async function reopenFinding(
  ctx: OrgContext, actor: Actor, a: FindingEventRequest & { projectId: string; findingId: string }, digest: string,
): Promise<WriteOutcome<FindingEventView>> {
  assertCan(ctx, 'finding:reopen');
  return writeEvent(ctx, actor, a, digest, 'reopened', async (tx, r) => {
    refuseOnItems(r.finding);
    if (r.state === 'withdrawn') throw new ConflictError('finding_withdrawn');
    if (r.state === 'open') throw new ConflictError('finding_already_open');
    // Nothing would be left to look at here: each question goes on where it stands now.
    if (r.old.allMoved) throw new AppError(409, 'finding_moved', FINDINGS_COPY.failures.moved, { current: { to: r.old.movedTo } satisfies FindingMovedConflict });
    // FR-FND-01 keeps one open shortfall per question: with another one open, this one stays closed.
    if (r.finding.source === 'shortfall') {
      const others = await loadRecords(tx, {
        projectId: a.projectId, questionId: r.finding.questionId, source: 'shortfall', id: { not: r.finding.id },
      });
      if (others.some((o) => o.state === 'open')) throw new ConflictError('finding_already_open');
      // Nor while the question has a line in an open area finding, which represents it now.
      // findings_shortfall_check: a shortfall finding names its question.
      if (r.finding.questionId === null) throw new FindingIntegrityError(`findings: shortfall finding ${r.finding.id} names no question`);
      const holding = await loadRecords(tx, { projectId: a.projectId, source: 'area', lines: { some: { questionId: r.finding.questionId } } });
      if (holding.some((o) => o.state === 'open')) throw new ConflictError('finding_already_open');
    }
    // At most one open area finding per (project, stage, area), checked under that area's key.
    if (r.finding.source === 'area') {
      const others = await loadRecords(tx, {
        projectId: a.projectId, stage: r.finding.stage, source: 'area', riskArea: r.finding.riskArea, id: { not: r.finding.id },
      });
      if (others.some((o) => o.state === 'open')) throw new AppError(409, 'area_already_open', FINDINGS_COPY.failures.areaAlreadyOpen);
      // Nor while one of its line questions has an open earlier finding, which would leave the question open
      // twice. Serialised: an earlier finding's reopen locks this area finding too (lockFindingAndQuestion, a holder of its line).
      const questions = (await tx.findingLine.findMany({ where: { areaFindingId: r.finding.id }, select: { questionId: true } })).map((l) => l.questionId);
      const earlier = questions.length === 0 ? [] : await loadRecords(tx, { projectId: a.projectId, source: 'shortfall', questionId: { in: questions } });
      if (earlier.some((o) => o.state === 'open')) throw new AppError(409, 'earlier_finding_open', FINDINGS_COPY.failures.earlierFindingOpen);
    }
  });
}

/**
 * `POST /api/v1/orgs/[slug]/projects/[id]/findings/[findingId]/withdrawal` (FR-FND-07): withdraw a team finding raised
 * in error, with a reason. A shortfall finding cannot be
 * withdrawn (409 `cannot_withdraw_shortfall`: its decision is withdrawn instead, FR-DEC-08), nor an area finding (409
 * `cannot_withdraw_area`); a withdrawn one answers 409
 * `finding_withdrawn`. The object rule (S-15 row) is judged on the finding read under the lock: its
 * raiser, an owner or an admin may withdraw it; anyone else holding `finding:withdraw` gets 403 `forbidden`. A withdrawn
 * finding never counts as closed (5.3 item 11 rule 1).
 */
export async function withdrawFinding(
  ctx: OrgContext, actor: Actor, a: FindingEventRequest & { projectId: string; findingId: string }, digest: string,
): Promise<WriteOutcome<FindingEventView>> {
  assertCan(ctx, 'finding:withdraw');
  return writeEvent(ctx, actor, a, digest, 'withdrawn', (_tx, r) => {
    refuseOnItems(r.finding);
    if (r.finding.source === 'shortfall') throw new ConflictError('cannot_withdraw_shortfall');
    // An area finding is closed by its lines' answers, never withdrawn.
    if (r.finding.source === 'area') throw new AppError(409, 'cannot_withdraw_area', FINDINGS_COPY.failures.cannotWithdrawArea);
    if (r.state === 'withdrawn') throw new ConflictError('finding_withdrawn');
    if (actor.role !== 'owner' && actor.role !== 'admin' && r.finding.raisedById !== actor.userId) {
      throw new ForbiddenError('finding:withdraw', actor.role);
    }
  });
}

/**
 * `POST /api/v1/orgs/[slug]/projects/[id]/findings/[findingId]/close-by-decision` (FR-FND-06, FR-DEC-08): the one action
 * that closes an open shortfall finding by the decision that resolved it.
 * Under the finding lock: the finding of this project is open (else 409 `finding_not_open`), none of its mitigations is
 * Planned or In progress (else 409 `finding_has_open_work` with the close box's sentence as its message; S-14 and S-15
 * already hide the action then), and the request names the decision version
 * `findingsToCloseByDecision` gives for it, read in the same transaction (else 422 on `decisionVersionId`, one fixed text
 * for a version that does not qualify, is stale or is of another organisation). It inserts version 1 of a new mitigation:
 * kind `decision_withdrawn` for a withdrawal, otherwise `decision_changed`; status done; owned by the person acting; due
 * today (East Africa Time); no `what`; `closureDecisionVersionId` the version.
 *
 * On an area finding, under the area key of its `riskArea` and then its finding
 * lock, the body is `{ lines }` and the refusals are, in this order: a body of the other shape (422 on that field), not open
 * (409 `finding_not_open`), open work (409 `finding_has_open_work`), an open earlier finding shown in the area (409
 * `earlier_finding_open`), a line set that is not the area finding's lines with each question's current version (409
 * `area_lines_stale`, with the current set), a set that is current with a line still short (422 on `lines`), and the
 * wait after a reopen closed by decision (422 `area_needs_new_save` on `lines`). It inserts the same version 1 with kind `decision_changed` and
 * `closureDecisionVersionId` NULL: the row names its person and time, and no single version closes an area.
 * FINDING_CLOSED is logged after the commit when it closed the finding.
 */
export async function closeByDecision(
  ctx: OrgContext, actor: Actor, a: CloseByDecisionRequest & { projectId: string; findingId: string }, digest: string,
): Promise<WriteOutcome<MitigationVersionView>> {
  assertCan(ctx, 'mitigation:write');
  const req = parseCloseByDecision(a);
  let closed = false;
  const outcome = await idempotentWrite(ctx, {
    table: 'mitigation_versions', requestId: req.requestId, digest, actorUserId: actor.userId, replay: mitigationViewById,
    write: async (tx) => {
      await assertProjectWritable(tx, a.projectId);
      const areaId = await lockAreaOfFinding(tx, a.projectId, a.findingId, { earlier: false });
      await lockFinding(tx, a.findingId);
      const record = await loadFinding(tx, a.projectId, a.findingId);
      refuseOnItems(record.finding);
      // A body of the other shape gets a message about its own shape, on the field it sent.
      if (record.finding.source === 'area' && !('lines' in req)) {
        throw new ValidationFailed([{ field: 'decisionVersionId', message: FINDINGS_COPY.fields.closeShapeArea }]);
      }
      if (record.finding.source !== 'area' && 'lines' in req) throw new ValidationFailed([{ field: 'lines', message: FINDINGS_COPY.fields.closeShapeShortfall }]);
      if (record.state !== 'open') throw new ConflictError('finding_not_open', await closedConflict(tx, record));
      if (record.current.some(isOpenWork)) throw new AppError(409, 'finding_has_open_work', FINDINGS_COPY.failures.openWork);
      let kind: 'decision_changed' | 'decision_withdrawn';
      let closureDecisionVersionId: string | null;
      if ('lines' in req) {
        // lockAreaOfFinding answers an area finding with its risk area (findings_area_check), so this holds.
        if (areaId === null) throw new FindingIntegrityError(`findings: area finding ${a.findingId} took no area key`);
        await assertNoEarlierFindingOpen(tx, a.projectId, record.finding.stage as Stage, areaId);
        // Read once: the line set, and the verdict on it; the earlier-finding check was just made under the key.
        const now = (await areaVerdicts(tx, a.projectId, [record], () => false)).get(a.findingId);
        if (now === undefined) throw new FindingIntegrityError(`findings: area finding ${a.findingId} has no verdict`);
        if (!sameLines(now.lines, req.lines)) {
          throw new AppError(409, 'area_lines_stale', FINDINGS_COPY.failures.areaLinesStale, { current: { lines: now.lines } });
        }
        if (now.why === 'needs_new_save') {
          throw new AppError(422, 'area_needs_new_save', FINDINGS_COPY.failures.areaNeedsNewSave, { fields: [{ field: 'lines', message: FINDINGS_COPY.fields.areaNeedsNewSave }] });
        }
        if (now.why !== 'closable') throw new ValidationFailed([{ field: 'lines', message: FINDING_MESSAGES.lines }]);
        [kind, closureDecisionVersionId] = ['decision_changed', null];
      } else {
        const closure = (await decisionClosures(tx, a.projectId, [record])).get(a.findingId);
        if (closure === undefined || closure.reason === 'area_in_place' || closure.decisionVersionId !== req.decisionVersionId) {
          throw new ValidationFailed([{ field: 'decisionVersionId', message: FINDING_MESSAGES.decisionVersionId }]);
        }
        [kind, closureDecisionVersionId] = [closure.reason === 'decision_withdrawn' ? 'decision_withdrawn' : 'decision_changed', closure.decisionVersionId];
      }
      const created = await tx.mitigationVersion.create({
        data: {
          orgId: ctx.orgId, findingId: a.findingId, mitigationId: randomUUID(), versionNumber: 1, baseVersionNumber: null,
          what: null, changeNote: null, ownerUserId: actor.userId, dueDate: new Date(`${eatDate(new Date())}T00:00:00.000Z`),
          status: 'done', kind, followsControl: null, closureNote: null, closureDecisionVersionId, cancelReason: null,
          enteredById: actor.userId, enteredByRole: actor.role, findingSeq: await nextFindingSeq(tx, a.findingId),
          requestId: req.requestId, requestDigest: digest,
        },
        select: { id: true },
      });
      closed = (await loadFinding(tx, a.projectId, a.findingId)).state === 'closed_mitigation';
      return mitigationViewById(tx, created.id);
    },
  });
  if (!outcome.replayed && closed) logClosed(ctx, actor, a.findingId, 'closed_mitigation');
  return outcome;
}

/** Two line sets name the same questions with the same versions, in any order (both have unique question ids). */
function sameLines(x: readonly AreaLineRef[], y: readonly AreaLineRef[]): boolean {
  const byQuestion = new Map(x.map((l) => [l.questionId, l.decisionVersionId]));
  return x.length === y.length && y.every((l) => byQuestion.get(l.questionId) === l.decisionVersionId);
}

/**
 * S-14's list (UX-15): the project's findings, of one stage when given, oldest raised first, each with its derived state;
 * `today` sets `overdueMitigations` and defaults to `eatDate(new Date())` (overdue is decided in East Africa Time, FR-FUP-02).
 */
export async function listFindings(
  ctx: OrgContext, projectId: string, stage?: Stage, today?: CalendarDate,
): Promise<FindingView[]> {
  return withOrg(ctx, async (tx) => findingViews(
    tx, await loadRecords(tx, stage === undefined ? { projectId } : { projectId, stage }), today ?? eatDate(new Date()),
  ));
}

/** The findings with these ids, as the lists show them, in the caller's transaction. */
export const findingViewsOf = async (tx: TenantTx, ids: readonly string[], today: CalendarDate): Promise<FindingView[]> =>
  findingViews(tx, await loadRecords(tx, { id: { in: [...ids] } }), today);

/** The findings of the project with these ids, as the list shows them. */
export async function findingsById(ctx: OrgContext, projectId: string, ids: readonly string[]): Promise<FindingView[]> {
  if (ids.length === 0) return [];
  return withOrg(ctx, async (tx) => findingViews(tx, await loadRecords(tx, { projectId, id: { in: [...ids] } }), eatDate(new Date())));
}

/** Active members whose current role holds `mitigation:write`, sorted by name (UX-16), for the owner select. */
export async function mitigationOwnerCandidates(ctx: OrgContext): Promise<UserRef[]> {
  return withOrg(ctx, async (tx) => {
    const members = await tx.membership.findMany({ where: { status: 'active' }, select: { userId: true, role: true } });
    const owners = members.filter((m) => can(m.role, 'mitigation:write'));
    const person = await people(tx, owners.map((m) => m.userId));
    return owners.map((m) => person(`membership of ${m.userId}`, m.userId))
      .sort((x, y) => x.name.localeCompare(y.name) || x.userId.localeCompare(y.userId));
  });
}

/**
 * S-15's read (FR-FND-03 to 07): the finding, each mitigation's current version and version count, the current accepted
 * risk (null after a reopen) and every accepted risk newest first, the events, and the seals that include the
 * finding (`sealsIncludingRows`). A finding of another project or organisation is not found.
 */
export async function findingDetail(
  ctx: OrgContext, projectId: string, findingId: string,
): Promise<FindingDetailView> {
  const detail = await withOrg(ctx, async (tx) => {
    const record = await loadFinding(tx, projectId, findingId);
    const whole = record.finding.source === 'item' ? null : await tx.itemDecision.findMany({ where: { findingId }, select: DECISION_SELECT, orderBy: { findingSeq: 'desc' } });
    const [[view], reported, currents, risks, events, decisions] = await Promise.all([
      findingViews(tx, [record], eatDate(new Date())),
      reportOf(tx, record.finding),
      mitigationViews(tx, record.current),
      riskViews(tx, [...record.risks].reverse()),
      eventViews(tx, record.events),
      whole === null ? null : itemDecisionViews(tx, whole),
    ]);
    const count = (mitigationId: string) => record.versions.filter((v) => v.mitigationId === mitigationId).length;
    const active = currentRisk(record);
    return {
      ...view, ...(reported !== null && { reported }),
      mitigations: currents.map((current) => ({ mitigationId: current.mitigationId, current, versions: count(current.mitigationId) })),
      acceptedRisk: active === null ? null : one(risks.filter((r) => r.id === active.id), `current accepted risk of finding ${findingId}`),
      acceptedRisks: risks,
      events, ...(decisions !== null && { decisions }),
    };
  });
  const seals = (await sealsIncludingRows(ctx, [findingId])).get(findingId) ?? [];
  return { ...detail, seals };
}

/** Who outside the team reported a finding that was raised by hand; null for one that nobody did. */
async function reportOf(tx: TenantTx, f: { id: string; source: string }): Promise<NonNullable<FindingDetailView['reported']> | null> {
  if (f.source !== 'team') return null;
  const [r, erased] = await Promise.all([
    tx.finding.findUniqueOrThrow({ where: { id: f.id }, select: { reportedBy: true, reportedHow: true, reportedOn: true } }), erasedFields(tx, 'findings', [f.id]),
  ]);
  const gone = (erased.get(f.id)?.fields ?? []).filter((x) => x === 'reportedBy' || x === 'reportedHow');
  if (r.reportedBy === null && r.reportedHow === null && r.reportedOn === null && gone.length === 0) return null;
  return { by: r.reportedBy, how: r.reportedHow, on: r.reportedOn === null ? null : day(r.reportedOn), erasedFields: gone };
}

/** Which of these findings somebody outside the team reported, a report whose texts were erased since included. */
export async function reportedFromOutside(ctx: OrgContext, ids: readonly string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  return withOrg(ctx, async (tx) => {
    const [rows, erased] = await Promise.all([
      tx.finding.findMany({ where: { id: { in: [...ids] }, OR: [{ reportedBy: { not: null } }, { reportedHow: { not: null } }, { reportedOn: { not: null } }] }, select: { id: true } }),
      erasedFields(tx, 'findings', ids),
    ]);
    return new Set([...rows.map((r) => r.id), ...[...erased].filter(([, e]) => e.fields.some((x) => x === 'reportedBy' || x === 'reportedHow')).map(([id]) => id)]);
  });
}

/** Every version of the mitigation, newest first, with change notes (5.2 "finding history (S-15)"); none for a mitigation of another project. */
export async function mitigationHistory(
  ctx: OrgContext, projectId: string, mitigationId: string,
): Promise<MitigationVersionView[]> {
  return withOrg(ctx, async (tx) => mitigationViews(tx, await tx.mitigationVersion.findMany({
    where: { mitigationId, finding: { projectId } }, select: MITIGATION_SELECT, orderBy: { versionNumber: 'desc' },
  })));
}

// ─── Closing by a decision (FR-FND-06, FR-DEC-08) ────────────────────────────────────────────────

/** What closes an open shortfall (earlier) finding: the reason and the one decision version (FR-FND-06, FR-DEC-08). */
export type ShortfallClosure = { reason: 'decision_done' | 'decision_withdrawn' | 'gate_no'; decisionVersionId: string };
/** What closes an open area finding: every line in place or withdrawn, with each line's question's current version. */
export type AreaClosure = { reason: 'area_in_place'; findingId: string; lines: AreaLineRef[] };
export type DecisionClosure = ShortfallClosure | AreaClosure;
/** A `findingsToCloseByDecision` or `decisionClosureOf` entry for a shortfall (earlier) finding, as opposed to an area finding's line set. */
export const isShortfallClosure = <T extends DecisionClosure>(c: T): c is Extract<T, ShortfallClosure> => c.reason !== 'area_in_place';


/** S-14 and S-15's line data: `lineStates` of the findings, read in one tenant transaction. */
export async function findingLineStates(
  ctx: OrgContext, projectId: string, findings: ReadonlyArray<Pick<FindingView, 'id' | 'source' | 'questionId' | 'decisionVersionId'>>,
): Promise<Map<string, LineState[]>> {
  return withOrg(ctx, async (tx) => lineStates(tx, projectId, findings));
}

/**
 * Each area finding's line set as it stands: every line with its question's current version, and whether every
 * line is "in place" or "withdrawn" (`lineStates`; a removed question's line counts as withdrawn).
 */
async function areaLineSets(
  tx: TenantTx, projectId: string, records: readonly FindingRecord[],
): Promise<Map<string, { lines: AreaLineRef[]; allInPlace: boolean }>> {
  const states = await lineStates(tx, projectId, records.filter((r) => r.finding.source === 'area')
    .map((r) => ({ ...r.finding, source: parseFindingSource(r.finding.source) })));
  return new Map([...states].map(([id, lines]) => [id, {
    lines: lines.map((l) => ({ questionId: l.questionId, decisionVersionId: l.currentVersionId })),
    allInPlace: lines.length > 0 && lines.every((l) => l.status !== 'short'),
  }]));
}

/** The area finding was reopened and its last closure before that reopen was by decision. */
function lastClosedByDecision(r: FindingRecord): boolean {
  const reopen = reopenedAt(r);
  if (reopen === 0) return false;
  // The last closure: the highest findingSeq below the reopen among its accepted risks and done mitigation versions.
  const closings = [
    ...r.risks.filter((x) => x.findingSeq < reopen).map((x) => ({ seq: x.findingSeq, byDecision: false })),
    ...r.versions.filter((m) => m.status === 'done' && m.findingSeq < reopen)
      // An area close-by-decision always writes version 1 (closeByDecision); an update is version 2 or later and keeps the
      // kind, so an edited decision closure is a closure by mitigation here.
      .map((m) => ({ seq: m.findingSeq, byDecision: m.kind === 'decision_changed' && m.closureDecisionVersionId === null && m.versionNumber === 1 })),
  ];
  const last = closings.reduce<{ seq: number; byDecision: boolean } | null>((x, y) => (x === null || y.seq > x.seq ? y : x), null);
  return last !== null && last.byDecision;
}

/**
 * Of `findingIds` (area findings whose last closure was by decision, `lastClosedByDecision`), those whose wait after the reopen is over:
 * one of their lines' questions has a decision version received after the finding's latest reopen. One statement for all of
 * them; the times are compared in SQL, at the database's precision.
 */
async function waitOver(tx: TenantTx, projectId: string, findingIds: readonly string[]): Promise<Set<string>> {
  if (findingIds.length === 0) return new Set();
  const rows = await tx.$queryRaw<{ id: string }[]>`SELECT e."findingId" AS id FROM (
      SELECT "findingId", max("at") AS at FROM "finding_events" WHERE "findingId" = ANY(${[...findingIds]}::text[]) AND "kind" = 'reopened' GROUP BY "findingId"
    ) e WHERE EXISTS (
      SELECT 1 FROM "finding_lines" l JOIN "decision_versions" dv ON dv."projectId" = ${projectId} AND dv."questionId" = l."questionId"
      WHERE l."areaFindingId" = e."findingId" AND dv."receivedAt" > e.at)`;
  return new Set(rows.map((r) => r.id));
}

/** Why an open area finding is or is not closable by decision now, with its line set (each line's current version). */
type AreaVerdict = { lines: AreaLineRef[]; why: 'closable' | 'short' | 'open_work' | 'earlier_open' | 'needs_new_save' };

/**
 * The verdict for each open area finding of `records`, in this order of refusal: a line
 * still short, a mitigation Planned or In progress, an earlier finding shown in its area open, the wait after a reopen. The line sets,
 * the earlier findings and the wait are each read once for all the records (no read per finding). `earlierOpen`, when
 * given, answers for an area its caller already checked under the key.
 */
async function areaVerdicts(
  tx: TenantTx, projectId: string, records: readonly FindingRecord[], earlierOpen?: (stage: string, areaId: string) => boolean,
): Promise<Map<string, AreaVerdict>> {
  const open = records.filter((r) => r.state === 'open' && r.finding.source === 'area');
  const out = new Map<string, AreaVerdict>();
  if (open.length === 0) return out;
  const sets = await areaLineSets(tx, projectId, open);
  const isEarlierOpen = earlierOpen ?? (await openEarlierAreas(tx, projectId));
  const waiting = open.filter(lastClosedByDecision).map((r) => r.finding.id);
  const over = await waitOver(tx, projectId, waiting);
  for (const r of open) {
    const set = sets.get(r.finding.id);
    if (set === undefined) throw new FindingIntegrityError(`findings: area finding ${r.finding.id} has no line set`);
    // findings_area_check: an area finding names its risk area.
    if (r.finding.riskArea === null) throw new FindingIntegrityError(`findings: area finding ${r.finding.id} has no risk area`);
    let why: AreaVerdict['why'] = 'closable';
    if (!set.allInPlace) why = 'short';
    else if (r.current.some(isOpenWork)) why = 'open_work';
    else if (isEarlierOpen(r.finding.stage, r.finding.riskArea)) why = 'earlier_open';
    else if (waiting.includes(r.finding.id) && !over.has(r.finding.id)) why = 'needs_new_save';
    out.set(r.finding.id, { lines: set.lines, why });
  }
  return out;
}

/**
 * The decision that now closes each open shortfall finding of `records`, by FR-FND-06 and FR-DEC-08, in this order: its
 * question's current version is done or not applicable (`decision_done`, that version); it is a withdrawal of the
 * version that raised the finding (`decision_withdrawn`, the withdrawal); the question carries a condition on a gate (in
 * the running content, FR-CNT-04) whose current version answers "no" (`gate_no`, the gate's version). A finding whose mitigations already hold a done decision closure naming that same
 * version is left out: the decision has acted once, and a repeat would only add versions.
 *
 * And each open area finding of `records` that S-14 offers under "Decision now done: close it": every line in
 * place or withdrawn (`areaLineSets`), no mitigation Planned or In progress, no earlier finding shown in its area open, and
 * the wait after a reopen over (`areaVerdicts`); its entry names the line set with the current versions.
 */
async function decisionClosures(
  tx: TenantTx, projectId: string, records: readonly FindingRecord[], earlierOpen?: (stage: string, areaId: string) => boolean,
): Promise<Map<string, DecisionClosure>> {
  const out = new Map<string, DecisionClosure>();
  for (const [findingId, v] of await areaVerdicts(tx, projectId, records, earlierOpen)) {
    if (v.why === 'closable') out.set(findingId, { reason: 'area_in_place', findingId, lines: v.lines });
  }
  const open = records.filter((r) => r.state === 'open' && r.finding.source === 'shortfall' && r.finding.questionId !== null);
  if (open.length === 0) return out;
  const questions = open.map((r) => r.finding.questionId as string);
  const running = runningContent();
  const current = await currentVersions(tx, projectId, [...questions, ...questions.map((q) => gateOf(running, q)).filter((g): g is string => g !== null)]);
  const raising = await tx.decisionVersion.findMany({
    where: { id: { in: open.map((r) => r.finding.decisionVersionId as string) } }, select: { id: true, versionNumber: true },
  });
  const raisedBy = new Map(raising.map((v) => [v.id, v.versionNumber]));
  const counts = await gateNoCounts(tx, projectId);
  for (const r of open) {
    const questionId = r.finding.questionId as string;
    const cur = current.get(questionId);
    const gate = gateOf(running, questionId);
    const gateNow = gate === null ? undefined : current.get(gate);
    let closure: ShortfallClosure | null = null;
    if (cur !== undefined && (cur.status === 'done' || cur.status === 'not_applicable')) {
      closure = { reason: 'decision_done', decisionVersionId: cur.id };
    } else if (cur !== undefined && cur.status === 'withdrawn' && cur.baseVersionNumber !== null
      && cur.baseVersionNumber === raisedBy.get(r.finding.decisionVersionId as string)) {
      closure = { reason: 'decision_withdrawn', decisionVersionId: cur.id };
    } else if (gateNow !== undefined && gateNow.scopeAnswer === 'no' && counts) {
      closure = { reason: 'gate_no', decisionVersionId: gateNow.id };
    }
    const acted = closure !== null && r.current.some((m) =>
      m.status === 'done' && m.kind !== 'action' && m.closureDecisionVersionId === (closure as ShortfallClosure).decisionVersionId);
    if (closure !== null && !acted) out.set(r.finding.id, closure);
  }
  return out;
}

/**
 * S-14's "Decision now done: close it" and "Decision withdrawn: close it" (FR-FND-06, FR-DEC-08, UX-15): the open shortfall
 * findings of the project that a decision now closes, each with the reason and the decision version that closes it, and
 * the open area findings whose lines are all in place, each with its line set (reason `area_in_place`).
 * Nothing closes automatically: a person acts on each with `closeByDecision`.
 */
export async function findingsToCloseByDecision(
  ctx: OrgContext, projectId: string,
): Promise<Array<FindingView & DecisionClosure>> {
  return withOrg(ctx, async (tx) => {
    const records = await loadRecords(tx, { projectId, source: { in: ['shortfall', 'area'] } });
    // Every shortfall record of the project is loaded here, so the earlier findings open in each area come from them.
    const closures = await decisionClosures(tx, projectId, records, earlierAreasOf(records));
    const listed = records.filter((r) => closures.has(r.finding.id));
    const views = await findingViews(tx, listed, eatDate(new Date()));
    return views.map((v) => ({ ...v, ...(closures.get(v.id) as DecisionClosure) }));
  });
}

/**
 * S-15's close box: the decision closure of the one finding viewed, or null. Of the findings, only the viewed one's
 * rows and lines are checked, so a fault in another area finding never breaks this page. For an open area finding the
 * project's shortfall records are also loaded (`openEarlierAreas`, "no earlier finding shown in its area open"),
 * read for their state only. A finding of another project or organisation is not found.
 */
export async function decisionClosureOf(ctx: OrgContext, projectId: string, findingId: string): Promise<DecisionClosure | null> {
  return withOrg(ctx, async (tx) => (await decisionClosures(tx, projectId, [await loadFinding(tx, projectId, findingId)])).get(findingId) ?? null);
}

/**
 * S-14's "Accepted risks to look at again" (FR-FND-05, UX-15): findings of the project closed by an accepted risk whose
 * current accepted risk has a look-again date of `today` or earlier. A "keep accepted" with a later date takes the
 * finding off the list until then; a reopen makes the earlier acceptance count no longer (FR-FND-07). Where findings have types every
 * acceptance has a last day, so one from before without a review date is on the list too, until it is renewed with a last day or the finding
 * is opened again; not one whose questions have all moved to newer findings, and none in an archived project.
 */
export async function acceptedRisksToLookAgain(
  ctx: OrgContext, projectId: string, today: CalendarDate,
): Promise<FindingView[]> {
  return withOrg(ctx, async (tx) => {
    const typed = usesTypedFindings(runningContent());
    if (typed && (await tx.project.findFirst({ where: { id: projectId }, select: { archivedAt: true } }))?.archivedAt != null) return [];
    const due = (await loadRecords(tx, { projectId })).filter((r) => {
      const risk = r.state === 'closed_accepted_risk' ? currentRisk(r) : null;
      if (risk === null || (typed && r.old.allMoved)) return false;
      return risk.lookAgainOn === null ? typed : day(risk.lookAgainOn) <= today;
    });
    return findingViews(tx, due, today);
  });
}

/**
 * The question's open shortfall (earlier) finding, or null; team findings never count (FR-FND-02). S-12 links to it (UX-09) when the
 * question has no line in an open area finding (`questionFindingLink`).
 * `closable: true` when a decision closure is available for it and no mitigation of it is planned or in progress
 * (S-15 then offers "Close finding"); the field is absent otherwise.
 */
export async function openShortfallForQuestion(
  ctx: OrgContext, projectId: string, questionId: string,
): Promise<{ findingId: string; closable?: true } | null> {
  return withOrg(ctx, async (tx) => {
    const records = await loadRecords(tx, { projectId, questionId, source: 'shortfall' }, BY_RAISING_VERSION);
    const open = records.filter((r) => r.state === 'open');
    // The latest raised, should a reopen of an older one have left two open.
    const last = open.at(-1);
    if (last === undefined) return null;
    return (await earlierClosable(tx, projectId, last)) ? { findingId: last.finding.id, closable: true } : { findingId: last.finding.id };
  });
}

/**
 * The question page's link: the finding of the question's open item (the latest raised), else the open area finding holding a line of the
 * question that has not moved, else the
 * question's open earlier (shortfall) finding (the latest raised, should a reopen have left two open), else null. `areaId` is
 * the area finding's own `riskArea`, or the area the earlier finding is placed in by running content (`placeEarlierFinding`;
 * null without area findings or for a question running content no longer holds). Runs in the caller's tenant transaction.
 *
 * A moved primary area can leave the question on lines of two open area findings. Which one the page links to is chosen here:
 * the one whose area is the question's primary area in running content, else the latest raised.
 */
export async function questionFindingLink(
  tx: TenantTx, projectId: string, questionId: string,
): Promise<{ kind: 'area' | 'earlier' | 'item'; findingId: string; areaId: string | null } | null> {
  const running = runningContent();
  const [items, areas] = [await loadRecords(tx, { projectId, source: 'item', lines: { some: { questionId } } }), await loadRecords(tx, { projectId, source: 'area', lines: { some: { questionId } } })];
  const item = items.filter((r) => r.items.some((i) => i.questionId === questionId && i.state.state === 'open')).at(-1);
  if (item !== undefined) return { kind: 'item', findingId: item.finding.id, areaId: item.finding.riskArea };
  const holding = areas.filter((r) => r.state === 'open' && !r.old.movedTo.some((m) => m.questionId === questionId));
  if (holding.length > 0) {
    const primary = running.questions.get(questionId)?.primaryArea;
    const pick = holding.find((r) => r.finding.riskArea === primary) ?? (holding.at(-1) as FindingRecord);
    return { kind: 'area', findingId: pick.finding.id, areaId: pick.finding.riskArea };
  }
  const earlier = (await loadRecords(tx, { projectId, questionId, source: 'shortfall' }, BY_RAISING_VERSION)).filter((r) => r.state === 'open').at(-1);
  if (earlier === undefined) return null;
  const place = usesAreaFindings(running) ? placeEarlierFinding(questionId, running) : null;
  return { kind: 'earlier', findingId: earlier.finding.id, areaId: place?.kind === 'area' ? place.areaId : null };
}

/** The area finding's name (`areaFindingName`), from its own rows, in the caller's tenant transaction; `NotFoundError` for another project's. */
export async function areaFindingNameIn(tx: TenantTx, projectId: string, findingId: string): Promise<{ name: string; retired: boolean }> {
  const record = await loadFinding(tx, projectId, findingId);
  const summary = (await areaSummaries(tx, [record])).get(findingId);
  if (summary === undefined) throw new FindingIntegrityError(`findings: ${findingId} is not an area finding`);
  return { name: summary.name, retired: summary.retired };
}

/**
 * Whether the earlier (shortfall) finding can be closed by a decision now (`earlierClosable`), in the caller's tenant transaction so the
 * question page reads its link and this in one snapshot. `NotFoundError` for another project's finding.
 */
export async function earlierFindingClosable(tx: TenantTx, projectId: string, findingId: string): Promise<boolean> {
  return earlierClosable(tx, projectId, await loadFinding(tx, projectId, findingId));
}

/**
 * The rule, written once: an earlier finding can be closed by a decision now when a decision closure is
 * available for it and no mitigation of it is planned or in progress. `openShortfallForQuestion` and `earlierFindingClosable` both
 * read it.
 */
async function earlierClosable(tx: TenantTx, projectId: string, record: FindingRecord): Promise<boolean> {
  return !record.current.some(isOpenWork) && (await decisionClosures(tx, projectId, [record])).has(record.finding.id);
}
