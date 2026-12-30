import { partsFor } from '@/lib/decision/parts';
import { answerLabel, answerPrompt } from '@/lib/question/answerWords';
import type { AnswerKey, ContentQuestion, QuestionText } from '@/types/content';
import type { AnswerParts, StoredDecisionStatus } from '@/types/record';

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
 * What was given for the part `id` of an answer and the running question cannot hold: the `code` of a choice or a `text`. `part` and
 * `choice` are the words it was given in, left out where the page does not have them; `asked` when the question still has the part.
 */
export interface LostPart { id: string; part?: string; code?: string; choice?: string; text?: string; asked?: true }

/** What `carryParts` reads of a question's parts. */
type PartWords = { answerParts?: ReadonlyArray<{ id: string; type: string; label: string; choices?: ReadonlyArray<{ code: string; label: string }> }> };

/**
 * The parts of an answer from another version, as far as the running question asks for them. The rest is in `lost`, for the form to
 * show, never dropped without a word. `then`: the question the parts were filled in under, where the page has it. `earlier`: what an
 * earlier change of version took out. A text goes back when its box is asked again and is empty, because this is the only copy of it. A
 * choice does not: it is one press for the person, and a tick that comes back by itself would be sent without anyone having made it.
 */
export function carryParts(typed: AnswerParts, now: PartWords, then?: PartWords, earlier: readonly LostPart[] = []): { parts: AnswerParts; lost: LostPart[] } {
  const find = (q: PartWords | undefined, id: string) => q?.answerParts?.find((p) => p.id === id);
  const offers = (id: string, code: string): boolean => find(now, id)?.choices?.some((c) => c.code === code) === true;
  const labelOf = (id: string): { part?: string } => { const label = (find(then, id) ?? find(now, id))?.label; return label === undefined ? {} : { part: label }; };
  const codes: Record<string, string> = {};
  const texts: Record<string, string> = {};
  const lost: LostPart[] = [];
  for (const [id, code] of Object.entries(typed.codes)) {
    if (offers(id, code)) { codes[id] = code; continue; }
    const choice = find(then, id)?.choices?.find((c) => c.code === code)?.label;
    lost.push({ id, ...labelOf(id), code, ...(choice !== undefined && { choice }) });
  }
  for (const [id, text] of Object.entries(typed.texts)) {
    if (find(now, id)?.type === 'text') texts[id] = text;
    else if (text.trim() !== '') lost.push({ id, ...labelOf(id), text });
  }
  for (const l of earlier) {
    if (l.code !== undefined) {
      if (codes[l.id] === undefined) lost.push(l);
    } else if (l.text !== undefined) {
      if (find(now, l.id)?.type === 'text' && (texts[l.id] ?? '').trim() === '') texts[l.id] = l.text; else lost.push(l);
    }
  }
  return {
    parts: { codes, texts },
    lost: lost.map(({ asked: _then, ...l }) => (find(now, l.id) !== undefined ? { ...l, asked: true as const } : l)),
  };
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

/**
 * Whether a "Yes" or "Partly" was given before its question asked for one of its parts. `then` is the question in the version the
 * answer was given under. It ends when the team answers again, whatever they fill in: an empty part is then theirs to leave.
 */
export function newPartsSince(
  current: { status: StoredDecisionStatus | null; parts?: AnswerParts | null } | null, then: { answerParts?: readonly { id: string }[] }, now: Parameters<typeof partsFor>[0],
): boolean {
  // The parts that this answer would be asked for today: "what was missing" is asked after one result only.
  return partsFor(now, current?.status ?? null, current?.parts?.codes ?? {}).some((p) => !(then.answerParts ?? []).some((x) => x.id === p.id));
}
