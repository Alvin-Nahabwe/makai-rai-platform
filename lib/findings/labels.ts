import type { AcceptedRiskView, AreaFindingSummary, FindingItems, FindingView } from '@/types/api';
import type { OrgRole } from '@prisma/client';
import type { CalendarDate, FindingState, Stage, StoredDecisionStatus } from '@/types/record';
import { OUTSIDE_ROLE_LABELS } from '@/lib/decision/copy';
import { answerLabel, type AnswerNames } from '@/lib/question/answerWords';
import { termPattern } from '@/lib/vocabulary/firstUse';
import type { ContentQuestion } from '@/types/content';
import { formatDay } from '@/lib/format/dates';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import { ROLE_WORDS } from '@/lib/review/roles/copy';
import { stripBidiControls } from '@/lib/text/bidi';
import { STORED_CANCEL_REASONS } from '@/lib/findings/storedCancelReasons';
import { unknownFindingSource } from '@/lib/findings/source';
import { FindingIntegrityError } from '@/lib/findings/lines';

/**
 * The labels of the findings screens (SRS 7.5.6, 7.5.8), built from the words of `FINDINGS_COPY`
 * (lib/findings/copy.ts). Plain constants and functions with no imports from the server, so a client component can
 * import this module. The mitigation status words ("Planned", "In progress", "Done", "Cancelled") are not here: they stay
 * in `components/findings/MitigationForm.tsx` (`MitigationStatusWord`, which the page and the form share), where the
 * claims allow-list (`__tests__/lint/claim-allowlist.json`) names "In progress".
 */

/** The outside roles of FR-DEC-01, the one list S-12's "Decided by" and S-15's "Accepted by" share. */
export { OUTSIDE_ROLE_LABELS } from '@/lib/decision/copy';

/** The stage as the pages write it. */
export const STAGE_NAMES: Readonly<Record<Stage, string>> = FINDINGS_COPY.stages;

/**
 * The accepter's name in the label: the person's name or the outside role's label, with no marker, so
 * the label never nests parentheses. `accepterClause` gives what follows it. The marker ("(former member)", the outside role's) stays on
 * the history line, which keeps `deciderLabel(…, 'record')` (lib/decision/copy.ts). The accept form names them the same way (`acceptedWho`).
 */
export function acceptedByName(d: AcceptedRiskView['acceptedBy']): string {
  return d.kind === 'outside_role' ? OUTSIDE_ROLE_LABELS[d.role] : d.user.name;
}

/**
 * What follows an accepter's name: the organisation role stored with the acceptance, or nothing for a member with no
 * stored role and for an outside role (whose label is the name). Apart from the name, so markup can keep the name alone
 * inside <bdi>: the name is the member's text, the clause is the application's. A value that is no role throws: it is never printed.
 */
export function accepterClause(kind: AcceptedRiskView['acceptedBy']['kind'], storedRole: OrgRole | null): string {
  if (kind === 'outside_role' || storedRole === null) return '';
  if (!Object.hasOwn(ROLE_WORDS, storedRole)) throw new Error(`findings: no word for the accepter's role "${storedRole}"`);
  return FINDINGS_COPY.labels.accepterRoleThen(ROLE_WORDS[storedRole]);
}

/**
 * The accepter as plain text: the name, then `accepterClause`. Plain text has no <bdi> between the two, so the name's bidi
 * controls are removed: one left in would turn the direction of the role after it.
 */
export function accepterLine(a: Pick<AcceptedRiskView, 'acceptedBy' | 'accepterRole'>): string {
  return stripBidiControls(acceptedByName(a.acceptedBy)) + accepterClause(a.acceptedBy.kind, a.accepterRole);
}

/** "Open", "Closed by a mitigation", "Closed by an accepted risk (<who>)", "Withdrawn". `<who>` is `accepterLine`. */
export function findingStateLabel(state: FindingState, accepted: Pick<AcceptedRiskView, 'acceptedBy' | 'accepterRole'> | null): string {
  switch (state) {
    case 'open': return FINDINGS_COPY.labels.open;
    case 'closed_mitigation': return FINDINGS_COPY.labels.closedByMitigation;
    case 'withdrawn': return FINDINGS_COPY.labels.withdrawn;
    case 'closed_accepted_risk':
      return accepted === null ? FINDINGS_COPY.labels.closedByAcceptedRisk : FINDINGS_COPY.labels.closedByAcceptedRiskBy(accepterLine(accepted));
    case 'moved': return FINDINGS_COPY.moved.state;
    default: return FINDINGS_COPY.items.state[state];
  }
}

/**
 * The decision status as 7.5.6 words it: the question's own word for it when the caller passes the question
 * (the question of the version the decision was made under, its own version, not the running one),
 * else the shared word. `waived`: the answer said that a body waived it. Withdrawn and no status have one wording.
 */
export function decisionStatusWord(status: StoredDecisionStatus | null, question?: AnswerNames, waived = false): string {
  if (status === 'withdrawn') return FINDINGS_COPY.labels.withdrawn;
  if (status === null) return FINDINGS_COPY.labels.noStatus;
  return answerLabel(question ?? {}, status, waived);
}

export { UnknownFindingSourceError, unknownFindingSource } from '@/lib/findings/source';

/** An area finding's summary (`FindingView.area`, set by the findings service for `source = 'area'`); a view without it is a defect. */
export function areaOf(f: Pick<FindingView, 'area'> & { id?: string }): AreaFindingSummary {
  if (f.area === undefined) throw new FindingIntegrityError(`labels: area finding ${f.id ?? '(no id)'} was read without its area summary`);
  return f.area;
}

/** The questions that an area finding is still about: a question that moved to a newer finding is counted and listed there alone. */
export function questionsStillOn(f: Pick<FindingView, 'area'> & { id?: string }): string[] {
  const { questionIds, moved = [] } = areaOf(f);
  return questionIds.filter((q) => !moved.includes(q));
}

/** An area finding's name: its area's name, with "(area retired)" when running content no longer holds the area. */
export function areaFindingTitle(f: Pick<FindingView, 'area'> & { id?: string }): string {
  const a = areaOf(f);
  return a.retired ? FINDINGS_COPY.finding.areaRetired(a.name) : a.name;
}

/** The open items of a finding of source `item` (`FindingView.items`); a view without them is a defect. */
export function itemsOf(f: Pick<FindingView, 'items'> & { id?: string }): FindingItems {
  if (f.items === undefined) throw new FindingIntegrityError(`labels: finding ${f.id ?? '(no id)'} was read without its open items`);
  return f.items;
}

/** What a finding of open items is called: a problem that was found by its question's own sentence, any other by its area and what is the matter. */
export function itemFindingTitle(f: Pick<FindingView, 'area' | 'items'> & { id?: string }): string {
  const { type, list } = itemsOf(f);
  // A problem has a finding of its own, so each of its items is about the one question.
  if (type === 'concern') return list[list.length - 1].sentence;
  return FINDINGS_COPY.items.title(areaFindingTitle(f), type);
}

/**
 * "From a decision: <status>" (or "From a decision" when the version is not known), "Raised by the team", or for an
 * area finding "Area finding" with its line count.
 */
export function findingSourceLabel(
  f: Pick<FindingView, 'source' | 'questionId' | 'area' | 'items'> & { id?: string },
  version: { versionNumber: number; status: StoredDecisionStatus | null; question?: Pick<ContentQuestion, 'answerLabels'> } | null,
): string {
  switch (f.source) {
    case 'team': return FINDINGS_COPY.labels.raisedByTeam;
    case 'area': return FINDINGS_COPY.labels.areaFinding(areaOf(f).questionIds.length);
    case 'item': return FINDINGS_COPY.items.source(new Set(itemsOf(f).list.map((i) => i.questionId)).size);
    case 'shortfall':
      if (version === null) return FINDINGS_COPY.labels.fromDecision;
      return FINDINGS_COPY.labels.fromDecisionWith(decisionStatusWord(version.status, version.question), countsAsWord(version.status, version.question ?? {}));
    default: return unknownFindingSource(f.source, 'findingSourceLabel');
  }
}

/**
 * The shared word a question's own label counts as, when the label does not hold that word as whole words
 * (the test the answer cards use, components/ui/RadioCards.tsx `labelOf`); null for an unlabelled version, a withdrawal or no status.
 */
export function countsAsWord(status: StoredDecisionStatus | null, question: Pick<ContentQuestion, 'answerLabels'>): string | null {
  if (status === null || status === 'withdrawn' || question.answerLabels === undefined) return null;
  const word = answerLabel({}, status);
  return termPattern(word).test(answerLabel(question, status)) ? null : word;
}

/**
 * 7.5.6 "Overdue: was due <date>" in the two parts the markup needs: the overdue colour marks `label` only, and
 * `label + rest` is the phrase. The date is written day, short month, year (7.5.8).
 */
export function overdueLabel(dueDate: CalendarDate): { label: string; rest: string } {
  return { label: FINDINGS_COPY.labels.overdue, rest: FINDINGS_COPY.labels.wasDue(formatDay(dueDate)) };
}

/** Every cancel reason the platform has stored for an acceptance; each is shown in the copy sentence. */
const PLATFORM_CANCEL_REASONS: ReadonlySet<string> = new Set(Object.values(STORED_CANCEL_REASONS));

/** A mitigation's stored cancel reason as the finding page shows it: one an acceptance wrote, in the copy sentence; any other as stored. */
export function cancelReasonText(stored: string): string {
  return PLATFORM_CANCEL_REASONS.has(stored) ? FINDINGS_COPY.mitigation.riskAcceptedCancel : stored;
}

/**
 * A changed finding's name on the stage review page: its title, else its question's words in running
 * content (`questionText`) or the question id, else the review's word for a finding (`erased`); an area finding its area's name.
 */
export function reviewFindingLabel(
  f: Pick<FindingView, 'id' | 'source' | 'title' | 'questionId' | 'area' | 'items'>, questionText: ReadonlyMap<string, string>, erased: string,
): string {
  switch (f.source) {
    case 'team': case 'shortfall': {
      // As before this release: a title first (a team finding's; erased to null, its question's words), else the word for a finding.
      if (f.title !== null) return f.title;
      return f.questionId === null ? erased : questionText.get(f.questionId) ?? f.questionId;
    }
    case 'area': return areaFindingTitle(f);
    case 'item': return itemFindingTitle(f);
    default: return unknownFindingSource(f.source, 'reviewFindingLabel');
  }
}
