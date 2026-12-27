import { answerLabel, answerPrompt } from '@/lib/question/answerWords';
import type { AnswerKey, ContentQuestion, QuestionText } from '@/types/content';
import type { StoredDecisionStatus } from '@/types/record';

/**
 * What the running question says of an answer or a draft from an earlier content version. It goes by the question's own signed
 * lists (`askedOtherwise`, `practiceSameAs`, `optionsBefore`), never by comparing texts: most rewordings ask the same thing, and
 * only the content says which do not. Pure, with no server import: the decision form uses it in the browser.
 */

/**
 * The texts whose change gives an answer of `status` from version `semver` another meaning; empty when the question asked the same,
 * and for a withdrawal or the personal data question's answer, which have no status an entry could hold.
 */
export function askedOtherwise(now: Pick<ContentQuestion, 'askedOtherwise'>, semver: string, status: StoredDecisionStatus | null): QuestionText[] {
  if (status === null || status === 'withdrawn') return [];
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
 * The question whose sentences speak of an answer: today's (`now`), unless it asks something else of that answer; then the one of
 * the version the answer was given under (`then`), so a gap nobody was asked about is never said to be the team's.
 */
export function questionOfAnswer<Q extends Pick<ContentQuestion, 'askedOtherwise'>>(
  now: Q | undefined, then: Q | undefined, semver: string, status: StoredDecisionStatus | null,
): Q | undefined {
  return now !== undefined && then !== undefined && askedOtherwise(now, semver, status).length > 0 ? then : now;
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
  // A question without the list says nothing of its practice.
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

/**
 * What a team that ticked options under an earlier version finds different: whether a ticked one has another name now, and how
 * many of today's options that version did not have under any name. Nothing for an answer without ticks.
 */
export function optionChanges(ticked: readonly string[], then: Pick<ContentQuestion, 'options'>, now: Pick<ContentQuestion, 'options' | 'optionsBefore'>): { renamed: boolean; added: number } {
  if (ticked.length === 0) return { renamed: false, added: 0 };
  const options = now.options ?? [];
  const namesOf = (option: string) => [option, ...(now.optionsBefore?.[option] ?? [])];
  return {
    renamed: ticked.some((t) => !options.includes(t) && options.some((o) => namesOf(o).includes(t))),
    added: options.filter((o) => !namesOf(o).some((name) => (then.options ?? []).includes(name))).length,
  };
}
