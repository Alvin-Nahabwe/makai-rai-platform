import { loadContent } from '@/lib/content/loader';
import { practiceChanged } from '@/lib/question/answerWords';
import { askedOtherwise } from '@/lib/question/changedSince';
import type { PanelQuestion } from '@/lib/question/panelQuestion';
import type { LoadedContent, LoadedQuestion } from '@/types/content';
import type { DecisionVersionView } from '@/types/api';

/**
 * FR-CNT-08's marker: a decision is measured against the expected practice of the content version it was
 * answered against (FR-CNT-07); when the running version words that practice differently, S-12 and S-11
 * say so. Only the expected practice is compared: a reworded question text does not change what the
 * decision was measured against. A running question that lists the answered version in `practiceSameAs` is
 * not reworded (see `practiceChanged`).
 */
export function isReworded(answeredAgainst: PanelQuestion, answeredSemver: string, running: PanelQuestion): boolean {
  return practiceChanged(answeredAgainst, answeredSemver, running);
}

/**
 * Each question of `current` answered under another content version than the running one, as that version words it; one it does
 * not hold is left out. A withdrawal is no answer.
 */
export function answeredQuestions(
  current: ReadonlyMap<string, DecisionVersionView>, running: LoadedContent,
  load: (semver: string) => LoadedContent = loadContent,
): Map<string, LoadedQuestion> {
  // One read per content version, not per decision (loadContent re-reads the index each call).
  const loaded = new Map<string, LoadedContent>();
  const out = new Map<string, LoadedQuestion>();
  for (const [questionId, v] of current) {
    if (v.status === 'withdrawn' || v.content.semver === running.semver) continue;
    const content = loaded.get(v.content.semver) ?? load(v.content.semver);
    loaded.set(v.content.semver, content);
    const then = content.questions.get(questionId);
    if (then !== undefined) out.set(questionId, then);
  }
  return out;
}

/**
 * The questions whose current decision (a withdrawal is no decision, 5.3 item 2) was answered against an
 * expected practice the running content now words differently, in question id order. `load` reads a listed
 * content version (default `loadContent`, which throws `unknown_content_version` for one not listed).
 */
export function rewordedQuestionIds(
  current: ReadonlyMap<string, DecisionVersionView>, running: LoadedContent,
  load: (semver: string) => LoadedContent = loadContent,
): string[] {
  const ids: string[] = [];
  for (const [questionId, then] of answeredQuestions(current, running, load)) {
    const now = running.questions.get(questionId);
    if (now !== undefined && isReworded(then, (current.get(questionId) as DecisionVersionView).content.semver, now)) ids.push(questionId);
  }
  return ids.sort();
}

/** The questions that ask something else since their current decision, by the running content's own list, in question id order. */
export function questionsAskedOtherwise(current: ReadonlyMap<string, DecisionVersionView>, running: LoadedContent): string[] {
  return [...current].filter(([questionId, v]) => {
    const now = running.questions.get(questionId);
    return now !== undefined && askedOtherwise(now, v.content.semver, v.status).length > 0;
  }).map(([questionId]) => questionId).sort();
}
