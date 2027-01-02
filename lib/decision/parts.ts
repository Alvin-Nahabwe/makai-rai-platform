import { PART_MESSAGES } from '@/lib/decision/copy';
import { isWrong, readGroups, tidyGroups } from '@/lib/decision/groupRows';
import { LONE_SURROGATE, REASON_MAX, reasonLength } from '@/lib/decision/rules';
import type { AnswerPart, PartChoice } from '@/types/content';
import type { AnswerParts, FieldError, PartCodes, PartTexts, StoredDecisionStatus } from '@/types/record';

/**
 * The parts of an answer (FR-DEC-01): which ones an answer can have, what a request may carry, and the form they are stored and sealed
 * in. Pure, and shared by the decision service and the form, so both read the same rule.
 */

/** What these rules read of a part, so the page's shorter parts (lib/question/panelQuestion.ts) fit as the content's own do. */
type Part = Omit<AnswerPart, 'choices' | 'readingLabel'> & { choices?: readonly Pick<PartChoice, 'code' | 'meaning'>[] };
type WithParts<P extends Part = Part> = { answerParts?: readonly P[] };

/** Whether an answer with this status to this question has parts at all: "Yes" and "Partly", when the question asks for any. */
export function answerHasParts(q: WithParts, status: StoredDecisionStatus | null): boolean {
  return (status === 'done' || status === 'partly') && (q.answerParts?.length ?? 0) > 0;
}

/** The parts the form shows for this answer, in the question's order: "what was missing" only after a result that means too little. */
export function partsFor<P extends Part>(q: WithParts<P>, status: StoredDecisionStatus | null, codes: PartCodes): readonly P[] {
  if (!answerHasParts(q, status)) return [];
  const parts = q.answerParts ?? [];
  const chosen = parts.find((p) => p.id === 'result')?.choices?.find((c) => c.code === codes.result);
  return parts.filter((p) => p.showsAfter === undefined || chosen?.meaning === p.showsAfter.meaning);
}

/** Whether the team says that it had decided no threshold when it saw the results: an empty threshold is then an answer and no gap. */
export const hadNoThreshold = (codes: PartCodes | null | undefined): boolean => codes?.before === 'not_decided';

/** The code of the result that asks what was missing; null where the question does not ask it. */
export function missingAfter(q: WithParts): string | null {
  const after = q.answerParts?.find((p) => p.showsAfter !== undefined)?.showsAfter;
  return after === undefined ? null : q.answerParts?.find((p) => p.id === after.part)?.choices?.find((c) => c.meaning === after.meaning)?.code ?? null;
}

/**
 * What a save sends of the typed parts, or undefined where the answer has none or its page never showed them (`typed` is absent).
 * Blank texts and an unshown "what was missing" stay in the browser. Anything else that the question does not ask for is sent, so
 * that the server refuses it by name and it is never dropped without a word.
 */
export function partsToSend(typed: AnswerParts | undefined, status: StoredDecisionStatus | null, after: string | null): AnswerParts | undefined {
  if (typed === undefined || (status !== 'done' && status !== 'partly')) return undefined;
  const hidden = after !== null && typed.codes.result !== after;
  const texts = Object.entries(typed.texts).map(([id, t]): [string, string] => [id, id === 'groups' ? tidyGroups(t) : t]).filter(([id, t]) => t.trim() !== '' && !(id === 'missing' && hidden));
  return { codes: { ...typed.codes }, texts: Object.fromEntries(texts) };
}

/** `absent`: the answer has parts and the request did not send the set, so its page never showed them. */
export type ParsedParts = { parts: AnswerParts | null } | { errors: FieldError[] } | { absent: true };

/**
 * The parts of a request against the question. Everything filled that the answer cannot hold is refused by its name and nothing is
 * dropped; an empty text is no text and never an error, and a choice nobody made is not sent at all. `parts` is null where the answer has none.
 */
export function parseParts(raw: AnswerParts | undefined, q: WithParts, status: StoredDecisionStatus | null): ParsedParts {
  const has = answerHasParts(q, status);
  if (raw === undefined) return has ? { absent: true } : { parts: null };
  const errors: FieldError[] = [];
  const refuse = (part: string, message: string): void => { errors.push({ field: `parts.${part}`, message }); };
  const asked = has ? (q.answerParts ?? []) : [];
  const shown = partsFor(q, status, raw.codes);
  const codes: Record<string, string> = {};
  const texts: Record<string, string> = {};
  for (const [id, code] of Object.entries(raw.codes)) {
    const part = asked.find((p) => p.id === id && p.type === 'choice');
    if (part === undefined) refuse(id, PART_MESSAGES.notAsked(id));
    else if (!part.choices?.some((c) => c.code === code)) refuse(id, PART_MESSAGES.notInList(part.label));
    else codes[id] = code;
  }
  for (const [id, typed] of Object.entries(raw.texts)) {
    const text = id === 'groups' ? tidyGroups(typed) : typed.trim();
    if (text === '') continue;
    const part = asked.find((p) => p.id === id && p.type === 'text');
    if (part === undefined) refuse(id, PART_MESSAGES.notAsked(id));
    else if (!shown.includes(part)) refuse(id, PART_MESSAGES.onlyAfterTooLittle(part.label));
    // Counted as the reason is: as typed, in code points, before NFC joins any of them.
    else if (reasonLength(typed) > REASON_MAX) refuse(id, PART_MESSAGES.tooLong(part.label, reasonLength(typed)));
    else if (text.includes('\u0000') || LONE_SURROGATE.test(text)) refuse(id, PART_MESSAGES.notStorable(part.label));
    else {
      const wrong = id === 'groups' ? readGroups(text).map((r) => r.cases).filter(isWrong) : [];
      if (wrong.length > 0) refuse(id, PART_MESSAGES.groupCases(part.label, wrong));
      else texts[id] = text.normalize('NFC');
    }
  }
  if (errors.length > 0) {
    // In the form's order, whatever order the request had; a part the answer does not have comes last.
    const place = (e: FieldError): number => { const i = asked.findIndex((p) => `parts.${p.id}` === e.field); return i < 0 ? asked.length : i; };
    return { errors: errors.sort((a, b) => place(a) - place(b)) };
  }
  return { parts: has ? { codes, texts } : null };
}

/** The parts of a stored answer, or null when it has none. Texts that were erased read as no texts; the caller has the mark. */
export function storedParts(v: { partCodes: PartCodes | null; partTexts: string | null }): AnswerParts | null {
  if (v.partCodes === null) return null;
  return { codes: { ...v.partCodes }, texts: v.partTexts === null ? {} : (JSON.parse(v.partTexts) as PartTexts) };
}
