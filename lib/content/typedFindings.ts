import { GAP_SENTENCE_MAX_WORDS } from '@/lib/content/findingFields';
import { checkText } from '@/lib/content/answerParts';
import { sentenceCount } from '@/lib/content/sentences';
import { type DuePoint, type ItemType, type RuleKind, typesOf } from '@/lib/findings/itemState';
import { ANSWER_KEYS, type LoadedContent, type LoadedQuestion } from '@/types/content';

/**
 * What a question's answers can put on the list of open items: a content version whose questions carry `findingSentences` raises items by
 * type (`lib/findings/itemState.mjs`), and every earlier version raises what it raised before. Pure.
 */

export const DUE_POINTS: readonly DuePoint[] = ['before_data', 'before_use', 'in_use'];
const FIELDS = ['due', 'ruleBehind', 'findingSentences', 'waived', 'needsUse'] as const;
const LABEL_MAX = 40;
const PROMPT_MAX = 200;

/** Whether a version raises items by type. The content check makes it all or nothing, so one question that carries the field is enough. */
export function usesTypedFindings(content: LoadedContent): boolean {
  for (const q of content.questions.values()) if (q.findingSentences !== undefined) return true;
  return false;
}

/** The kind of a question as the rule of states reads it. A question whose kind is not settled has none in the content. */
export function ruleKindOf(q: Pick<LoadedQuestion, 'kind' | 'ruleBehind' | 'answerParts'>): RuleKind {
  if (q.ruleBehind !== undefined) return 'rule';
  if (q.kind === undefined) return 'general';
  // The content check gives every duty a rule.
  if (q.kind === 'duty') return 'rule';
  if (q.kind === 'examination' && !q.answerParts?.some((p) => p.id === 'result')) return 'examination_without_result';
  return q.kind;
}

/** The types an answer to the question can raise. */
export const typesOfQuestion = (q: Pick<LoadedQuestion, 'kind' | 'ruleBehind' | 'answerParts'>): readonly ItemType[] => typesOf(ruleKindOf(q));

/** The content check of one question's `due`, `ruleBehind`, `findingSentences`, `waived` and `needsUse`. `required`: whether the version raises items by type. */
export function checkTypedFindings(q: LoadedQuestion, required: boolean, report: (problem: string) => void): void {
  const say = (p: string): void => report(`question ${q.id}: ${p}`);
  const present = FIELDS.filter((f) => q[f] !== undefined);
  if (q.type === 'gate') { if (present.length > 0) say(`the gate has no ${present.join(', ')}`); return; }
  if (!required) { for (const f of present) say(`has ${f}, and no question of this version has findingSentences`); return; }

  const rule: unknown = q.ruleBehind;
  if (rule !== undefined && rule !== 'exception' && rule !== 'no_exception') say(`ruleBehind ${JSON.stringify(rule)} is not exception or no_exception`);
  if (q.kind === 'duty' && rule === undefined) say('is a duty and names no ruleBehind');

  // A "No" to the gate takes a question off the list, also one that found a problem. What has to be settled may go with the data it is about.
  if (q.kind === 'examination' && q.condition !== undefined) say('is an examination that is asked only under a condition; a changed condition would take a problem that it found off the list');

  // Unlike a condition this takes no problem off the list: a question with a finding is never left out for it. So a check may have it.
  const needsUse: unknown = q.needsUse;
  if (needsUse !== undefined && needsUse !== true) say(`needsUse ${JSON.stringify(needsUse)} is not true (leave it out when the question does not need it)`);
  if (needsUse !== undefined && q.condition !== undefined) say('has needsUse beside a condition; a page could then name the wrong reason why it is not asked');
  if (needsUse !== undefined && rule !== undefined) say('has needsUse, and a rule stands behind it; what a rule asks does not go because nobody uses the system');

  const types = typesOfQuestion(q);
  const sentences: unknown = q.findingSentences;
  if (types.length === 0) { if (sentences !== undefined) say('raises nothing and has findingSentences'); }
  else if (typeof sentences !== 'object' || sentences === null || Array.isArray(sentences)) say(`has no findingSentences; it raises ${types.join(' and ')}`);
  else {
    const given = sentences as Record<string, unknown>;
    for (const t of Object.keys(given)) if (!(types as readonly string[]).includes(t)) say(`findingSentences.${t}: the question raises ${types.join(' and ')}`);
    for (const t of types) {
      const s = given[t];
      if (s === undefined) { say(`findingSentences.${t} is missing`); continue; }
      checkText(s, `findingSentences.${t}`, PROMPT_MAX, say);
      if (typeof s !== 'string' || s.trim() === '') continue;
      const words = s.trim().split(/\s+/).length;
      if (words > GAP_SENTENCE_MAX_WORDS) say(`findingSentences.${t} has ${words} words; at most ${GAP_SENTENCE_MAX_WORDS} allowed`);
      if (sentenceCount(s) !== 1) say(`findingSentences.${t} has ${sentenceCount(s)} sentences; exactly 1 required`);
    }
  }

  // `itemState` works from stored rows alone, without the content that would say what a code means.
  for (const c of q.answerParts?.find((p) => p.id === 'result')?.choices ?? []) {
    if (c.code !== c.meaning) say(`the result ${JSON.stringify(c.code)} means ${c.meaning}; the rule of states reads the code, so its code has to be ${JSON.stringify(c.meaning)}`);
  }

  // A problem that was found and one whose kind is not settled are never "later", and what raises nothing cannot be due.
  const due: unknown = q.due;
  const needs = types.some((t) => t !== 'concern' && t !== 'general');
  if (needs && due === undefined) say('has no due point');
  if (!needs && due !== undefined) say('has a due point, and nothing it raises waits for one');
  if (due !== undefined && !(DUE_POINTS as readonly unknown[]).includes(due)) say(`due ${JSON.stringify(due)} is not one of ${DUE_POINTS.join(', ')}`);

  const waived: unknown = q.waived;
  if (waived === undefined) return;
  if (rule !== 'exception') say('has an answer for a waiver, and no rule that a body can waive');
  if (typeof waived !== 'object' || waived === null || Array.isArray(waived)) return say('waived is not an object');
  const w = waived as Record<string, unknown>;
  for (const k of Object.keys(w)) if (k !== 'label' && k !== 'prompt') say(`waived.${k} is not a known field`);
  checkText(w.label, 'waived.label', LABEL_MAX, say);
  checkText(w.prompt, 'waived.prompt', PROMPT_MAX, say);
  if (typeof w.prompt === 'string' && sentenceCount(w.prompt) > 2) say(`waived.prompt has ${sentenceCount(w.prompt)} sentences; at most 2 allowed`);
  if (ANSWER_KEYS.some((k) => q.answerLabels?.[k] === w.label)) say(`waived.label ${JSON.stringify(w.label)} is the label of another answer`);
}
