import { STATUS_OPTIONS } from '@/lib/decision/copy';
import type { AnswerKey, ContentQuestion } from '@/types/content';
import type { DecisionVersionView } from '@/types/api';
import type { QuestionPanelData } from '@/lib/question/panel';

/**
 * The one lookup for a question's own words (content 5.2.0) and for "the practice changed" (FR-CNT-08).
 * A question without `answerLabels` or `answerPrompts` (the gate, content before 5.2.0) falls back to the
 * shared status words and to `reasonPrompt`.
 */

/** What a question calls its answers: the four, and the fifth that some have, that a body waived it. */
export type AnswerNames = Pick<ContentQuestion, 'answerLabels' | 'waived'>;

/**
 * The question's label for a stored status, else the shared one; a status outside the four is refused by name. `waived`: the answer said that a
 * body waived it, which is stored as "Not yet" and has a label of its own where the question's words are known.
 */
export function answerLabel(q: AnswerNames, status: AnswerKey, waived: boolean = false): string {
  if (waived && q.waived !== undefined) return q.waived.label;
  const own = q.answerLabels?.[status];
  if (own !== undefined) return own;
  const shared = STATUS_OPTIONS.find((o) => o.value === status);
  if (shared === undefined) throw new Error(`answerLabel: no word for status ${JSON.stringify(status)}`);
  return shared.label;
}

/**
 * The question whose words name a version's answer: the one of the content version it was given under, when the page holds it
 * (the running one, or the current answer's). Any other version gives no words of its own, so `answerLabel` says the shared ones.
 * `data` is the page's own panel: one with a reply's version as its current one (`panelWithNewest`) may still hold the earlier answer's words.
 */
export function questionOfVersion(
  v: Pick<DecisionVersionView, 'content'>, data: Pick<QuestionPanelData, 'question' | 'runningQuestion' | 'contentSemver' | 'current'>,
): AnswerNames {
  if (v.content.semver === data.contentSemver) return data.runningQuestion;
  return v.content.semver === data.current?.content.semver && data.current.status !== 'withdrawn' ? data.question : {};
}

/** What to write in the reason box for the status; `reasonPrompt` (or '') when the question has no per-status prompt or no status is chosen. */
export function answerPrompt(q: Pick<ContentQuestion, 'answerPrompts' | 'reasonPrompt'>, status: AnswerKey | null): string {
  if (q.answerPrompts !== undefined && status !== null) return q.answerPrompts[status];
  return q.reasonPrompt ?? '';
}

/**
 * True when the practice a decision was answered against reads differently now and the running question does
 * not list the answered version in `practiceSameAs`. A `then` that does not hold the question counts as changed.
 */
export function practiceChanged(
  then: Pick<ContentQuestion, 'expectedPractice'> | undefined, thenSemver: string,
  now: Pick<ContentQuestion, 'expectedPractice' | 'practiceSameAs'>,
): boolean {
  if (then === undefined) return true;
  return then.expectedPractice !== now.expectedPractice && !(now.practiceSameAs ?? []).includes(thenSemver);
}
