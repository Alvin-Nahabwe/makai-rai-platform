import type { LoadedContent } from '@/types/content';
import type { StoredDecisionStatus } from '@/types/record';

/**
 * Pure helpers of the findings release (design §6.5, §6.6). They read nothing but their arguments, so a screen, the seal and
 * a document can each apply them to the rows and the content version they hold.
 */

/**
 * A line's live status (design §6.5; never stored), from the version that raised it, its question's current version and
 * whether the question's gate now answers "no". In the order of today's closing rule (`decisionClosures` in
 * lib/data/findings.ts): Done or Doesn't apply is in place; a withdrawal whose base is the raising version is withdrawn
 * (findings.ts, `cur.baseVersionNumber === raisedBy`); a gate answered "no" is in place; anything else is short, a
 * withdrawal of a later version included (the question is then undecided, not in place). A line always has a current
 * version, because its raising version exists. The ticked options never enter: the status is what the person chose.
 */
export function lineStatus(
  raising: { versionNumber: number }, current: { status: StoredDecisionStatus | null; baseVersionNumber: number | null }, gateNo: boolean,
): 'short' | 'in_place' | 'withdrawn' {
  if (current.status === 'done' || current.status === 'not_applicable') return 'in_place';
  if (current.status === 'withdrawn' && current.baseVersionNumber !== null && current.baseVersionNumber === raising.versionNumber) return 'withdrawn';
  if (gateNo) return 'in_place';
  return 'short';
}

/**
 * The tier of an area finding, or of an area heading holding only earlier findings (design §6.5): must-have when any of
 * the questions is a must-have in `content`, else good practice. A question `content` does not hold, or that carries no
 * tier, adds no must-have.
 */
export function areaTier(questionIds: readonly string[], content: LoadedContent): 'must-have' | 'good-practice' {
  return questionIds.some((id) => content.questions.get(id)?.tier === 'must-have') ? 'must-have' : 'good-practice';
}

/**
 * The area an earlier finding shows under (design §6.6): its question's `primaryArea` in `content` (running content on
 * screens). Null when `content` no longer holds the question ("Question removed"), and under content without area findings,
 * whose questions carry no primary area.
 */
export function placeEarlierFinding(questionId: string, content: LoadedContent): string | null {
  return content.questions.get(questionId)?.primaryArea ?? null;
}
