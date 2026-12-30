import { parseFindingSource } from '@/lib/findings/source';
import type { Prisma } from '@prisma/client';
import { itemsWithStates, readItemInputs, stateOfFinding, type ItemWithState } from '@/lib/data/items';
import { FindingIntegrityError } from '@/lib/findings/lines';
import { readOldFacts, type OldFindingFacts } from '@/lib/data/oldFindings';
import type { TenantTx } from '@/lib/data/tenant';
import type { FindingEventKind, FindingState, MitigationStatus, StoredDecisionStatus } from '@/types/record';
import { deriveFindingState } from '@/lib/findings/state';

/**
 * The finding records both the findings service (lib/data/findings.ts) and area findings (lib/data/areaFindings.ts) read:
 * the row selects, a finding with the rows its state is derived from (5.3 item 11), the per-finding lock, and FR-FND-01's
 * accepted-risk rule. A module of its own so neither service imports the other's internals (no import cycle).
 */

export const FINDING_SELECT = {
  id: true, projectId: true, stage: true, source: true, questionId: true, decisionVersionId: true, riskArea: true, title: true,
  description: true, raisedById: true, raisedAt: true,
} satisfies Prisma.FindingSelect;
export const EVENT_SELECT = {
  id: true, findingId: true, kind: true, eventCode: true, reason: true, byId: true, at: true, findingSeq: true,
} satisfies Prisma.FindingEventSelect;
export const MITIGATION_SELECT = {
  id: true, findingId: true, mitigationId: true, versionNumber: true, baseVersionNumber: true, what: true, changeNote: true,
  ownerUserId: true, dueDate: true, status: true, kind: true, followsControl: true, closureNote: true, closureDecisionVersionId: true,
  cancelReason: true, enteredById: true, enteredByRole: true, findingSeq: true, receivedAt: true, evidence: { select: { evidenceId: true } },
  heldBy: true, askedOn: true, confirmations: { select: { confirmedById: true, confirmedByRole: true, receivedAt: true, evidenceId: true } },
} satisfies Prisma.MitigationVersionSelect;
export const RISK_SELECT = {
  id: true, findingId: true, acceptedByUserId: true, acceptedByRole: true, accepterRole: true, reason: true, lookAgainNote: true,
  lookAgainOn: true, enteredById: true, enteredByRole: true, findingSeq: true, receivedAt: true,
} satisfies Prisma.AcceptedRiskSelect;

export type FindingRow = Prisma.FindingGetPayload<{ select: typeof FINDING_SELECT }>;
export type EventRow = Prisma.FindingEventGetPayload<{ select: typeof EVENT_SELECT }>;
export type MitigationRow = Prisma.MitigationVersionGetPayload<{ select: typeof MITIGATION_SELECT }>;
export type RiskRow = Prisma.AcceptedRiskGetPayload<{ select: typeof RISK_SELECT }>;

/** A finding with every row its state is computed from, and the state (5.3 item 11). */
export interface FindingRecord {
  finding: FindingRow;
  events: EventRow[];                       // by findingSeq
  versions: MitigationRow[];                // every mitigation version, by findingSeq
  current: MitigationRow[];                 // the highest-numbered version of each mitigation, by first findingSeq
  risks: RiskRow[];                         // by findingSeq
  /** Of a finding of source `item`: its open items, each with its state. Empty for every other. */
  items: ItemWithState[];
  /** Of a finding from before findings had types, or raised by hand: its decisions, and where its questions stand now. */
  old: OldFindingFacts;
  state: FindingState;
}

/**
 * SELECT pg_advisory_xact_lock(hashtextextended('finding:' || id, 0)): held to the end of the transaction. A row lock
 * is not available: the app role holds only SELECT and INSERT on these append-only tables, and FOR UPDATE needs UPDATE.
 */
export async function lockFinding(tx: TenantTx, findingId: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('finding:' || ${findingId}, 0))`;
}

/** The findings `where` selects, each with its rows and state, in the order of `orderBy`. */
export async function loadRecords(
  tx: TenantTx, where: Prisma.FindingWhereInput, orderBy: Prisma.FindingOrderByWithRelationInput[] = [{ raisedAt: 'asc' }, { id: 'asc' }],
): Promise<FindingRecord[]> {
  const findings = await tx.finding.findMany({ where, select: FINDING_SELECT, orderBy });
  if (findings.length === 0) return [];
  const ids = findings.map((f) => f.id);
  const held = findings.filter((f) => f.source === 'item').map((f) => f.id);
  const [events, versions, risks, inputs, facts] = await Promise.all([
    tx.findingEvent.findMany({ where: { findingId: { in: ids } }, select: EVENT_SELECT, orderBy: { findingSeq: 'asc' } }),
    tx.mitigationVersion.findMany({ where: { findingId: { in: ids } }, select: MITIGATION_SELECT, orderBy: { findingSeq: 'asc' } }),
    tx.acceptedRisk.findMany({ where: { findingId: { in: ids } }, select: RISK_SELECT, orderBy: { findingSeq: 'asc' } }),
    held.length === 0 ? null : readItemInputs(tx, { findingIds: held }),
    readOldFacts(tx, findings.map((f) => ({ id: f.id, projectId: f.projectId, source: parseFindingSource(f.source) }))),
  ]);
  const itemsOf = Map.groupBy(inputs === null ? [] : itemsWithStates(inputs, new Date(inputs.readAt)), (i) => i.findingId);
  const group = <T extends { findingId: string }>(rows: T[]) => {
    const m = new Map<string, T[]>(ids.map((id) => [id, []]));
    for (const r of rows) m.get(r.findingId)?.push(r);
    return m;
  };
  const [ev, mv, ar] = [group(events), group(versions), group(risks)];
  return findings.map((finding) => {
    const vs = mv.get(finding.id) ?? [];
    const latest = new Map<string, MitigationRow>();
    for (const v of vs) {
      const seen = latest.get(v.mitigationId);
      if (seen === undefined || v.versionNumber > seen.versionNumber) latest.set(v.mitigationId, v);
    }
    const current = [...latest.values()];
    const evs = ev.get(finding.id) ?? [];
    const rs = ar.get(finding.id) ?? [];
    const source = parseFindingSource(finding.source);
    const old = facts.get(finding.id) as OldFindingFacts;
    if (source === 'item') {
      const items = itemsOf.get(finding.id);
      // The save that raises an item inserts its finding with it.
      if (items === undefined) throw new FindingIntegrityError(`findings: finding ${finding.id} holds no open item`);
      return { finding, events: evs, versions: vs, current, risks: rs, items, old, state: stateOfFinding(items) };
    }
    const state = deriveFindingState({
      source,
      events: evs.map((e) => ({ kind: e.kind as FindingEventKind, findingSeq: e.findingSeq })),
      currentMitigations: current.map((m) => ({ status: m.status as MitigationStatus, findingSeq: m.findingSeq, at: m.receivedAt.toISOString() })),
      acceptedRisks: rs.map((r) => ({ findingSeq: r.findingSeq })),
      acceptances: old.acceptances, moved: old.moved,
    });
    return { finding, events: evs, versions: vs, current, risks: rs, items: [], old, state };
  });
}

/** The `findingSeq` of the finding's latest reopen, or 0 (5.3 item 11's R). */
export const reopenedAt = (r: FindingRecord) => Math.max(0, ...r.events.filter((e) => e.kind === 'reopened').map((e) => e.findingSeq));

/** The current accepted risk: the one with the highest findingSeq above the latest reopen (5.3 item 11 rule 2), or null. */
export function currentRisk(r: FindingRecord): RiskRow | null {
  const after = r.risks.filter((a) => a.findingSeq > reopenedAt(r));
  return after.length === 0 ? null : after[after.length - 1];
}

/** The acceptance that a finding is closed by or accepted under now, of either kind: when, and who entered it. */
export function acceptanceOf(r: FindingRecord): { id: string; at: Date; enteredById: string } | null {
  if (r.state === 'accepted') {
    const a = r.old.acceptances.at(-1);
    return a === undefined ? null : { id: a.id, at: new Date(a.at), enteredById: a.enteredById };
  }
  const risk = r.state === 'closed_accepted_risk' ? currentRisk(r) : null;
  return risk === null ? null : { id: risk.id, at: risk.receivedAt, enteredById: risk.enteredById };
}

/**
 * 1 + the largest findingSeq of the finding's events, mitigation versions, accepted risks and decisions; read under `lockFinding`,
 * checked by the `finding_seq_assign()` trigger.
 */
export async function nextFindingSeq(tx: TenantTx, findingId: string): Promise<number> {
  const [{ n }] = await tx.$queryRaw<{ n: number }[]>`SELECT (coalesce(max(s), 0) + 1)::int AS n FROM (
    SELECT "findingSeq" AS s FROM "finding_events" WHERE "findingId" = ${findingId}
    UNION ALL SELECT "findingSeq" FROM "mitigation_versions" WHERE "findingId" = ${findingId}
    UNION ALL SELECT "findingSeq" FROM "accepted_risks" WHERE "findingId" = ${findingId}
    UNION ALL SELECT "findingSeq" FROM "item_decisions" WHERE "findingId" = ${findingId}) AS x`;
  return n;
}

/** not_yet is worse than partly (FR-FND-01); no other status is ranked against them. */
const SHORTFALL_RANK: Partial<Record<string, number>> = { partly: 1, not_yet: 2 };

/** An answer to a question: one that is stored, or one that a person may give next, by the number it would take. */
export type AnswerGiven = { projectId: string; questionId: string; status: StoredDecisionStatus | null } & ({ id: string } | { versionNumber: number });

/** FR-FND-01's exception, read on L closed by its current accepted risk A: true when this version raises a new finding. */
export async function raisesAfterAcceptance(
  tx: TenantTx, version: AnswerGiven, latest: FindingRecord,
): Promise<boolean> {
  const risk = acceptanceOf(latest);
  // Both states are derived from exactly such a row (5.3 item 11 rule 2), so none is a state-rule fault.
  if (risk === null) throw new Error(`findings: finding ${latest.finding.id} is closed by an accepted risk it does not hold`);
  const own = 'versionNumber' in version ? version : await tx.decisionVersion.findUniqueOrThrow({ where: { id: version.id }, select: { versionNumber: true } });
  const at = { projectId: version.projectId, questionId: version.questionId };
  const accepted = await tx.decisionVersion.findFirst({
    where: { ...at, versionNumber: { lt: own.versionNumber }, receivedAt: { lte: risk.at } },
    select: { versionNumber: true, status: true }, orderBy: { versionNumber: 'desc' },
  });
  // L was raised by a version of this question below this one, received before A was recorded: none is an integrity fault.
  if (accepted === null) throw new Error(`findings: no decision version of finding ${latest.finding.id}'s question precedes its accepted risk ${risk.id}`);
  const fixedSince = await tx.decisionVersion.count({
    where: { ...at, versionNumber: { gt: accepted.versionNumber, lt: own.versionNumber }, status: { in: ['done', 'not_applicable'] } },
  });
  if (fixedSince > 0) return true;
  const was = accepted.status === null ? undefined : SHORTFALL_RANK[accepted.status];
  const now = version.status === null ? undefined : SHORTFALL_RANK[version.status];
  return was === undefined || now === undefined || now > was;
}
