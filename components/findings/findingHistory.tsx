import type { ReactElement } from 'react';
import { deciderLabel } from '@/lib/decision/copy';
import { formatDay } from '@/lib/format/dates';
import { unknownFindingSource } from '@/lib/findings/source';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import { accepterClause } from '@/lib/findings/labels';
import type { FindingPageData } from '@/lib/findings/pageData';

/**
 * S-15's history (W-5's last region), split from FindingPageView.tsx so that file keeps its size. It has one line
 * per event, mitigation version, closing record and acceptance, in `findingSeq` order.
 */

const M = FINDINGS_COPY.mitigation;

/** One line of the history, oldest first (W-5's last region). `by` is null for a line that names its person in its text. */
export interface HistoryEntry { seq: number; at: string; by: string | null; text: ReactElement | string }

/** The history's first line, by the finding's kind: an area finding is never "raised by the team". */
function firstLineOf(d: FindingPageData): string {
  const f = d.detail;
  switch (f.source) {
    case 'area': case 'item': return M.openedBySave;
    case 'team': return M.raisedByTeam;
    // A shortfall whose raising version did not load is still from a decision, never "raised by the team".
    case 'shortfall': return d.version !== null ? M.raisedFromDecision(d.version.statusWord) : `${FINDINGS_COPY.labels.fromDecision}.`;
    default: return unknownFindingSource(f.source, 'S-15 history');
  }
}

export function historyOf(d: FindingPageData): HistoryEntry[] {
  const f = d.detail;
  const out: HistoryEntry[] = [{ seq: 0, at: f.raisedAt, by: f.raisedBy.name, text: firstLineOf(d) }];
  for (const e of f.events) out.push({ seq: e.findingSeq, at: e.at, by: e.by.name, text: <>{e.kind === 'reopened' ? M.reopened : M.withdrawn}{e.reason === null ? '.' : <>: <bdi>{e.reason}</bdi></>}</> });
  for (const m of d.mitigations) {
    for (const h of m.history) {
      out.push({ seq: h.findingSeq, at: h.receivedAt, by: h.enteredBy.name,
        text: <>{h.versionNumber === 1 ? M.added : M.updated(h.versionNumber)}{M.assignedToClause} <bdi>{h.owner.name}</bdi>{M.dueClause(formatDay(h.dueDate))}</> });
    }
  }
  // A closing record's line says whether it closed the finding; never "Mitigation added".
  for (const r of d.closingRecords) {
    const v = r.current;
    out.push(r.closedFinding
      ? { seq: v.findingSeq, at: v.receivedAt, by: null, text: <>{M.findingClosedBy} <bdi>{v.enteredBy.name}</bdi>.</> }
      : { seq: v.findingSeq, at: v.receivedAt, by: v.enteredBy.name, text: M.pressedWhileOpen });
  }
  for (const r of f.acceptedRisks) {
    out.push({ seq: r.findingSeq, at: r.receivedAt, by: r.enteredBy.name,
      text: <>{M.riskAcceptedBy} <bdi>{deciderLabel(r.acceptedBy, '', 'record')}</bdi>{accepterClause(r.acceptedBy.kind, r.accepterRole)}{r.reason === null ? '.' : <>: <bdi>{r.reason}</bdi></>}</> });
  }
  return out.sort((x, y) => x.seq - y.seq);
}

