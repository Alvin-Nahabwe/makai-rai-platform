import { answerLabel, answerPrompt } from '@/lib/question/answerWords';
import type { AnswerKey, ContentQuestion, QuestionText } from '@/types/content';

/**
 * What the running question says of an answer or a draft from an earlier content version. It goes by the question's own signed
 * lists (`askedOtherwise`, `practiceSameAs`, `optionsBefore`), never by comparing texts: most rewordings ask the same thing, and
 * only the content says which do not. Pure, with no server import: the decision form uses it in the browser.
 */

/** The texts whose change gives an answer of `status` from version `semver` another meaning; empty when the question asked the same. */
export function askedOtherwise(now: Pick<ContentQuestion, 'askedOtherwise'>, semver: string, status: AnswerKey): QuestionText[] {
  const holding = (now.askedOtherwise ?? []).filter((e) => e.in.includes(semver) && (e.answers === undefined || e.answers.includes(status)));
  return [...new Set(holding.flatMap((e) => e.changed))];
}

/**
 * A named text as `q`'s version shows it to a person. A version without own labels or help texts shows the shared word and its
 * one `reasonPrompt` (the rules of `answerLabel` and `answerPrompt`).
 */
export function questionText(q: Pick<ContentQuestion, 'text' | 'answerLabels' | 'answerPrompts' | 'reasonPrompt'>, name: QuestionText): string {
  if (name === 'text') return q.text;
  const [field, status] = name.split('.') as ['answerLabels' | 'answerPrompts', AnswerKey];
  return field === 'answerLabels' ? answerLabel(q, status) : answerPrompt(q, status);
}

/**
 * Whether what a person typed under version `semver` was typed for another question or another good practice, so the form asks
 * them to check it. With no answer chosen, any entry of the version counts. A draft of a build that did not store the version
 * (`undefined`) is read as the oldest case: any entry for the answer counts, and so does a practice said to be no earlier one's.
 */
export function draftOutdated(now: Pick<ContentQuestion, 'askedOtherwise' | 'practiceSameAs'>, semver: string | undefined, status: AnswerKey | null): boolean {
  const asked = (now.askedOtherwise ?? []).some((e) =>
    (semver === undefined || e.in.includes(semver)) && (status === null || e.answers === undefined || e.answers.includes(status)));
  if (asked) return true;
  // A question without the list (the personal data question) says nothing of its practice.
  if (now.practiceSameAs === undefined) return false;
  return semver === undefined ? now.practiceSameAs.length === 0 : !now.practiceSameAs.includes(semver);
}

/**
 * Ticks from an earlier version in the running question's names and order. A name the question has stays; an earlier name
 * (`optionsBefore`) gives today's option; any other is in `lost`, for the form to name, never dropped without a word.
 */
export function carryTicks(ticked: readonly string[], now: Pick<ContentQuestion, 'options' | 'optionsBefore'>): { ticks: string[]; lost: string[] } {
  const options = now.options ?? [];
  const today = new Map<string, string>(options.map((o) => [o, o]));
  for (const [option, before] of Object.entries(now.optionsBefore ?? {})) for (const name of before) if (!today.has(name)) today.set(name, option);
  const on = new Set(ticked.map((t) => today.get(t)));
  return { ticks: options.filter((o) => on.has(o)), lost: ticked.filter((t) => !today.has(t)) };
}
