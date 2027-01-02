import type { ReactElement } from 'react';
import { deciderLabel } from '@/lib/decision/copy';
import { formatDay } from '@/lib/format/dates';
import { unknownFindingSource } from '@/lib/findings/source';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import { accepterClause } from '@/lib/findings/labels';
import { FINDING_ITEMS_COPY } from '@/lib/findings/items/copy';
import { PROJECT_COPY } from '@/lib/project/copy';
import type { ItemLogEntry } from '@/lib/findings/itemPage';
import type { FindingPageData } from '@/lib/findings/pageData';
import type { ItemDecisionView } from '@/types/api';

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

const L = FINDING_ITEMS_COPY.page.log;

/** What a decision did, after the name of the person who recorded it. */
function decisionWords(x: ItemDecisionView): string {
  const until = x.lastDay === null ? null : formatDay(x.lastDay);
  switch (x.kind) {
    case 'accepted': return L.accepted(until ?? '');
    case 'exception': return L.exception(until);
    case 'not_examining': return L.not_examining(until);
    case 'no_longer_applies': return x.code === 'recorded_by_mistake' ? L.by_mistake : L.no_longer_applies;
    case 'ended': return x.code === 'worse' ? L.worse : x.code === 'not_all' ? L.not_all : L.ended;
    default: throw new Error(`finding history: a decision of the kind ${JSON.stringify(x.kind)} is about no finding`);
  }
}

/** One line for something that happened to a question, or to the finding as a whole: who, what, and about which question. */
function lineOf(at: string, by: string, words: string, about: string): HistoryEntry {
  return { seq: Infinity, at, by: null, text: <><bdi>{by}</bdi> {words} <bdi>{about}</bdi></> };
}
const logWords = (e: ItemLogEntry): string => (e.kind === 'answer' ? L.answer(e.word, e.result) : e.kind === 'withdrawal' ? L.withdrawal : decisionWords(e.decision));

/** The lines of the history, oldest first: by the finding's own count, and by time once decisions stand among them, which are counted apart. */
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
  const own = out.sort((x, y) => x.seq - y.seq);
  const decided = [
    ...(d.items?.log ?? []).map((e) => lineOf(e.at, e.by.name, logWords(e), d.items?.list.find((i) => i.questionId === e.questionId)?.sentence ?? e.questionId)),
    ...d.mitigations.flatMap((m) => m.history).flatMap((h) => (h.confirmation == null ? [] : [lineOf(h.confirmation.receivedAt, h.confirmation.by.name, L.confirmed, h.what ?? PROJECT_COPY.followUp.erased)])),
    ...(f.decisions ?? []).map((x) => lineOf(x.receivedAt, x.enteredBy.name, decisionWords(x), L.wholeFinding)),
  ];
  // The first line says that the finding was raised, by the save that is the first answer in the list.
  return decided.length === 0 ? own : [...own.slice(0, 1), ...[...own.slice(1), ...decided].sort((x, y) => Date.parse(x.at) - Date.parse(y.at))];
}

