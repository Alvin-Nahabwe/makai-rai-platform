import type { AcceptedRiskView, AreaFindingSummary, FindingView } from '@/types/api';
import type { CalendarDate, FindingState, Stage, StoredDecisionStatus } from '@/types/record';
import { OUTSIDE_ROLE_LABELS } from '@/lib/decision/copy';
import { answerLabel } from '@/lib/question/answerWords';
import { termPattern } from '@/lib/vocabulary/firstUse';
import type { ContentQuestion } from '@/types/content';
import { formatDay } from '@/lib/format/dates';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import { STORED_CANCEL_REASONS } from '@/lib/findings/storedCancelReasons';

/**
 * The labels of the findings screens (SRS 7.5.6 line 2529 to 2532, 7.5.8), built from the words of `FINDINGS_COPY`
 * (lib/findings/copy.ts). Plain constants and functions with no imports from the server, so a client component can
 * import this module. The mitigation status words ("Planned", "In progress", "Done", "Cancelled") are not here: they stay
 * in `components/findings/MitigationForm.tsx` (`MitigationStatusWord`, which the page and the form share), where the
 * claims allow-list (`__tests__/lint/claim-allowlist.json`) names "In progress".
 */

/** The outside roles of FR-DEC-01 (SRS line 737), the one list S-12's "Decided by" and S-15's "Accepted by" share. */
export { OUTSIDE_ROLE_LABELS } from '@/lib/decision/copy';

/** The stage as the pages write it. */
export const STAGE_NAMES: Readonly<Record<Stage, string>> = FINDINGS_COPY.stages;

/**
 * The accepter as the label names them (A3, the coordinator, 14 Nov 2026): the role or the person ALONE, with no marker, so
 * the label never nests parentheses. The marker ("(former member)", the outside role's) stays on the history line, which
 * keeps `deciderLabel(…, 'record')` (lib/decision/copy.ts). The accept form quotes this same form (`acceptedWho`).
 */
export function acceptedByName(d: AcceptedRiskView['acceptedBy']): string {
  return d.kind === 'outside_role' ? OUTSIDE_ROLE_LABELS[d.role] : d.user.name;
}

/** C#411: "Open", "Closed by a mitigation", "Closed by an accepted risk (<who>)", "Withdrawn". `<who>` is `acceptedByName`. */
export function findingStateLabel(state: FindingState, accepted: Pick<AcceptedRiskView, 'acceptedBy'> | null): string {
  switch (state) {
    case 'open': return FINDINGS_COPY.labels.open;
    case 'closed_mitigation': return FINDINGS_COPY.labels.closedByMitigation;
    case 'withdrawn': return FINDINGS_COPY.labels.withdrawn;
    case 'closed_accepted_risk':
      return accepted === null ? FINDINGS_COPY.labels.closedByAcceptedRisk : FINDINGS_COPY.labels.closedByAcceptedRiskBy(acceptedByName(accepted.acceptedBy));
  }
}

/**
 * The decision status as 7.5.6 words it: the question's own word for it when the caller passes the question
 * (D4: the caller passes the question of the version the decision was made under, its own version, not the running one),
 * else the shared word. Withdrawn and no status have one wording.
 */
export function decisionStatusWord(status: StoredDecisionStatus | null, question?: Pick<ContentQuestion, 'answerLabels'>): string {
  if (status === 'withdrawn') return FINDINGS_COPY.labels.withdrawn;
  if (status === null) return FINDINGS_COPY.labels.noStatus;
  return answerLabel(question ?? {}, status);
}

/** A finding `source` no reader knows (findings release design §6.9: no reader takes a default branch). */
export class UnknownFindingSourceError extends Error {
  constructor(source: unknown, where: string) {
    super(`${where}: unknown finding source ${JSON.stringify(source)}`);
    this.name = 'UnknownFindingSourceError';
  }
}

/** The default branch of every exhaustive `switch` on a finding's `source`: never reached while the type holds, a named error if a row breaks it. */
export function unknownFindingSource(source: never, where: string): never {
  throw new UnknownFindingSourceError(source, where);
}

/** An area finding's summary (`FindingView.area`, set by the findings service for `source = 'area'`); a view without it is a defect. */
export function areaOf(f: Pick<FindingView, 'area'> & { id?: string }): AreaFindingSummary {
  if (f.area === undefined) throw new Error(`labels: area finding ${f.id ?? '(no id)'} was read without its area summary`);
  return f.area;
}

/** An area finding's name (design §6.6): its area's name, with "(area retired)" when running content no longer holds the area. */
export function areaFindingTitle(f: Pick<FindingView, 'area'> & { id?: string }): string {
  const a = areaOf(f);
  return a.retired ? FINDINGS_COPY.finding.areaRetired(a.name) : a.name;
}

/**
 * C#414: "From a decision: <status>" (or "From a decision" when the version is not known, G-a9), "Raised by the team", or for an
 * area finding "Area finding" with its line count (design §6.9).
 */
export function findingSourceLabel(
  f: Pick<FindingView, 'source' | 'questionId' | 'area'> & { id?: string },
  version: { versionNumber: number; status: StoredDecisionStatus | null; question?: Pick<ContentQuestion, 'answerLabels'> } | null,
): string {
  switch (f.source) {
    case 'team': return FINDINGS_COPY.labels.raisedByTeam;
    case 'area': return FINDINGS_COPY.labels.areaFinding(areaOf(f).questionIds.length);
    case 'shortfall':
      if (version === null) return FINDINGS_COPY.labels.fromDecision;
      return FINDINGS_COPY.labels.fromDecisionWith(decisionStatusWord(version.status, version.question), countsAsWord(version.status, version.question ?? {}));
    default: return unknownFindingSource(f.source, 'findingSourceLabel');
  }
}

/**
 * M-3 (owner, 27 Nov 2026): the shared word a question's own label counts as, when the label does not hold that word as whole words
 * (the test the answer cards use, components/ui/RadioCards.tsx `labelOf`); null for an unlabelled version, a withdrawal or no status.
 */
export function countsAsWord(status: StoredDecisionStatus | null, question: Pick<ContentQuestion, 'answerLabels'>): string | null {
  if (status === null || status === 'withdrawn' || question.answerLabels === undefined) return null;
  const word = answerLabel({}, status);
  return termPattern(word).test(answerLabel(question, status)) ? null : word;
}

/**
 * 7.5.6 "Overdue: was due <date>" in the two parts the markup needs: the overdue colour marks `label` only (spec 7.1), and
 * `label + rest` is the phrase. The date is written day, short month, year (7.5.8).
 */
export function overdueLabel(dueDate: CalendarDate): { label: string; rest: string } {
  return { label: FINDINGS_COPY.labels.overdue, rest: FINDINGS_COPY.labels.wasDue(formatDay(dueDate)) };
}

/** S-14's stage heading with its count: "<Stage>: <n> findings", "<Stage>: 1 finding" for one (UX-07; owner default B40, R13-9). */
export function stageCountHeading(stageName: string, n: number): string {
  return FINDINGS_COPY.labels.stageCount(stageName, n);
}

/** F7 (B4 I3): every cancel reason the platform has stored for an acceptance; each is shown in the copy sentence. */
const PLATFORM_CANCEL_REASONS: ReadonlySet<string> = new Set(Object.values(STORED_CANCEL_REASONS));

/** A mitigation's stored cancel reason as the finding page shows it: one an acceptance wrote, in LD-25's words; any other as stored. */
export function cancelReasonText(stored: string): string {
  return PLATFORM_CANCEL_REASONS.has(stored) ? FINDINGS_COPY.mitigation.riskAcceptedCancel : stored;
}

/**
 * A changed finding's name on the stage review page (C4 CR-5; C#3; design §6.9): its title, else its question's words in running
 * content (`questionText`) or the question id, else the review's word for a finding (`erased`); an area finding its area's name.
 */
export function reviewFindingLabel(
  f: Pick<FindingView, 'id' | 'source' | 'title' | 'questionId' | 'area'>, questionText: ReadonlyMap<string, string>, erased: string,
): string {
  switch (f.source) {
    case 'team': case 'shortfall': {
      // As before this release: a title first (a team finding's; erased to null, its question's words), else the word for a finding.
      if (f.title !== null) return f.title;
      return f.questionId === null ? erased : questionText.get(f.questionId) ?? f.questionId;
    }
    case 'area': return areaFindingTitle(f);
    default: return unknownFindingSource(f.source, 'reviewFindingLabel');
  }
}
