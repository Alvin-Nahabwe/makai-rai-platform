import { codePoints } from '@/lib/content/codePoints';
import type { AnswerKind, AnswerPart, HeldPart, LoadedQuestion, PartChoice, PartId, ResultMeaning } from '@/types/content';

/**
 * The parts an answer can have beside its reason: which kind of question has which, and the content check's rules for them.
 * Pure. A blank text is not named here: `checkBlankTexts` (lib/content/validate.ts) names every blank text of the content.
 */

/** The parts each kind can have, in the order the form shows them. A version may ask for fewer; for a text part it says so in `heldParts`. */
export const PARTS_OF_KIND: Readonly<Record<AnswerKind, readonly PartId[]>> = {
  examination: ['result', 'missing', 'threshold', 'before', 'groups', 'basis'],
  safeguard: ['in_place', 'basis'],
  record: ['basis'],
  duty: ['basis'],
};
const TYPE_OF: Readonly<Record<PartId, AnswerPart['type']>> = {
  result: 'choice', missing: 'text', threshold: 'text', before: 'choice', groups: 'text', in_place: 'text', basis: 'choice',
};
const PART_IDS = Object.keys(TYPE_OF) as PartId[];
/** Every field of a part, a choice and a held part. The types make each list complete, so a new field has to be named here. */
export const PART_FIELDS = Object.keys({ id: 1, type: 1, label: 1, hint: 1, readingLabel: 1, choices: 1, showsAfter: 1, besideForm: 1 } satisfies Record<keyof AnswerPart, 1>);
export const CHOICE_FIELDS = Object.keys({ code: 1, label: 1, sentence: 1, help: 1, meaning: 1 } satisfies Record<keyof PartChoice, 1>);
export const HELD_FIELDS = Object.keys({ part: 1, sentence: 1, none: 1 } satisfies Record<keyof HeldPart, 1>);
/** What a signer cannot see on the sheet: a line break, a tab, two spaces, a character with no width or no ink (U+2800 is an empty Braille cell). */
const UNSEEN = /[^\S ]|\p{C}|\p{Default_Ignorable_Code_Point}|\u2800| {2}/u;
const MEANINGS: readonly ResultMeaning[] = ['none', 'fixed', 'concern', 'too_little'];
/** A code is stored, sealed and exported, so it is plain and never a label. */
const CODE_RE = /^[a-z][a-z0-9_]{0,39}$/;
const MAX = { label: 120, hint: 450, readingLabel: 60, source: 450, held: 200, choiceLabel: 80, sentence: 200, help: 200 } as const;

type Fields = Record<string, unknown>;
const isObject = (v: unknown): v is Fields => typeof v === 'object' && v !== null && !Array.isArray(v);
const show = (v: unknown): string => JSON.stringify(v) ?? String(v);
const isPartId = (v: unknown): v is PartId => (PART_IDS as readonly unknown[]).includes(v);

/** Says what is wrong with a text that a person reads; a blank one is named elsewhere. */
export function checkText(v: unknown, where: string, max: number, say: (problem: string) => void): void {
  if (typeof v !== 'string') return say(`${where} is not a text`);
  if (v.trim() === '') return;
  if (v !== v.trim()) return say(`${where} starts or ends with a space`);
  if (UNSEEN.test(v)) say(`${where} has a line break, a double space or a character that cannot be seen`);
  if (codePoints(v) > max) say(`${where} has ${codePoints(v)} characters; at most ${max} allowed`);
}

/** The content check of one question's `kind`, `source`, `answerParts` and `heldParts`. Each problem names the question. */
export function checkAnswerParts(q: LoadedQuestion, report: (problem: string) => void): void {
  const say = (p: string): void => report(`question ${q.id}: ${p}`);
  const { kind, source, answerParts: parts, heldParts: held } = q as unknown as Fields;
  if (kind === undefined && source === undefined && parts === undefined && held === undefined) return;
  if (q.type === 'gate') return say('the gate has no answer parts, no kind and no source');

  const text = (v: unknown, where: string, max: number): void => checkText(v, where, max, say);
  /** A field that no rule knows is not on the signer's sheet either, so it is refused and not passed over. */
  const known = (v: Fields, where: string, fields: readonly string[]): void => {
    for (const k of Object.keys(v)) if (!fields.includes(k)) say(`${where}: ${show(k)} is not a known field`);
  };

  const ofKind = typeof kind === 'string' && Object.hasOwn(PARTS_OF_KIND, kind) ? PARTS_OF_KIND[kind as AnswerKind] : null;
  if (kind !== undefined && ofKind === null) say(`kind ${show(kind)} is not one of ${Object.keys(PARTS_OF_KIND).join(', ')}`);
  if (source !== undefined) text(source, 'source', MAX.source);
  const has = parts !== undefined || held !== undefined;
  if (has && kind === undefined) say('has answer parts and no kind');
  if (has && source === undefined) say('has answer parts and no source');
  if (!has && (kind === undefined) !== (source === undefined)) say('has a kind and no source, or a source and no kind');
  const fits = (id: unknown): boolean => {
    if (!isPartId(id)) { say(`the part ${show(id)} is not one of ${PART_IDS.join(', ')}`); return false; }
    if (ofKind !== null && !ofKind.includes(id)) { say(`a question of kind ${String(kind)} has no part ${id}`); return false; }
    return true;
  };

  const asked = new Map<PartId, Fields>();
  if (parts !== undefined && !Array.isArray(parts)) say('answerParts is not a list');
  if (Array.isArray(parts) && parts.length === 0) say('answerParts is empty; a question without parts has none');
  (Array.isArray(parts) ? parts : []).forEach((p: unknown, i: number) => {
    if (!isObject(p)) return say(`answerParts[${i}] is not an object`);
    if (!fits(p.id)) return;
    const id = p.id as PartId;
    if (asked.has(id)) return say(`asks for ${id} twice`);
    asked.set(id, p);
    checkPart(id, p);
  });

  const heldIds = new Set<PartId>();
  if (held !== undefined && !Array.isArray(held)) say('heldParts is not a list');
  if (Array.isArray(held) && held.length === 0) say('heldParts is empty; a question that holds nothing back has none');
  (Array.isArray(held) ? held : []).forEach((h: unknown, i: number) => {
    if (!isObject(h)) return say(`heldParts[${i}] is not an object`);
    if (!fits(h.part)) return;
    const id = h.part as PartId;
    if (heldIds.has(id)) return say(`heldParts names ${id} twice`);
    heldIds.add(id);
    if (asked.has(id)) say(`${id} is both asked and held back`);
    known(h, `heldParts.${id}`, HELD_FIELDS);
    if (h.none === undefined) text(h.sentence, `heldParts.${id}: sentence`, MAX.held);
    else if (h.none !== true) say(`heldParts.${id}: none is not true`);
    else if (h.sentence !== undefined) say(`heldParts.${id}: has a sentence and says that it has none`);
  });

  if (kind === 'examination' && has && !asked.has('result')) say('an examination has no result');
  // A document prints nothing where a text is neither asked for nor held back, and its reader takes that for "nothing to say".
  if (has) for (const id of ofKind ?? []) if (TYPE_OF[id] === 'text' && !asked.has(id) && !heldIds.has(id)) say(`neither asks for ${id} nor says that it does not`);
  const order = [...asked.keys()];
  if (ofKind !== null && order.join() !== ofKind.filter((id) => asked.has(id)).join()) say(`asks for its parts in the order ${order.join(', ')}; it is ${ofKind.join(', ')}`);
  if (asked.has('before') && !asked.has('threshold')) say('asks whether the threshold was set before, and not for the threshold');

  function checkPart(id: PartId, p: Fields): void {
    const at = `answerParts.${id}`;
    known(p, at, PART_FIELDS);
    text(p.label, `${at}: label`, MAX.label);
    text(p.readingLabel, `${at}: readingLabel`, MAX.readingLabel);
    if (p.hint !== undefined) text(p.hint, `${at}: hint`, MAX.hint);
    if (id === 'missing') {
      const s = p.showsAfter;
      if (!(isObject(s) && s.part === 'result' && s.meaning === 'too_little' && Object.keys(s).length === 2)) say(`${at} has to show after a result that means too_little`);
    } else if (p.showsAfter !== undefined) say(`${at}: only missing has showsAfter`);
    if (p.besideForm !== undefined && id !== 'groups') say(`${at}: only groups has besideForm`);
    else if (p.besideForm !== undefined && p.besideForm !== 'targetPopulation') say(`${at}: besideForm is not targetPopulation`);
    if (p.type !== TYPE_OF[id]) return say(`${at}: type ${show(p.type)} is not ${TYPE_OF[id]}`);
    if (p.type === 'text') { if (p.choices !== undefined) say(`${at} is a text and has choices`); return; }
    if (!Array.isArray(p.choices)) return say(`${at} has no choices`);
    if (p.choices.length < 2) say(`${at} has ${p.choices.length} choice${p.choices.length === 1 ? '' : 's'}; a person needs at least 2`);
    const seen = { code: new Set<unknown>(), label: new Set<unknown>() };
    const meant: unknown[] = [];
    p.choices.forEach((c: unknown, i: number) => {
      if (!isObject(c)) return say(`${at}.choices[${i}] is not an object`);
      const of = `${at}: choice ${show(c.code)}`;
      if (typeof c.code !== 'string' || !CODE_RE.test(c.code)) say(`${at}: ${show(c.code)} is not a code (small letters, digits and _)`);
      for (const f of ['code', 'label'] as const) {
        if (seen[f].has(c[f])) say(`${at}: the ${f} ${show(c[f])} is used twice`);
        seen[f].add(c[f]);
      }
      known(c, of, CHOICE_FIELDS);
      text(c.label, `${of}: label`, MAX.choiceLabel);
      text(c.sentence, `${of}: sentence`, MAX.sentence);
      if (c.help !== undefined) text(c.help, `${of}: help`, MAX.help);
      if (id !== 'result') { if (c.meaning !== undefined) say(`${of} has a meaning; only a result has one`); return; }
      if (c.meaning === undefined) say(`${of} has no meaning`);
      else if (!(MEANINGS as readonly unknown[]).includes(c.meaning)) say(`${of} has the meaning ${show(c.meaning)}; it is one of ${MEANINGS.join(', ')}`);
      meant.push(c.meaning);
    });
    if (id === 'result') for (const m of ['concern', 'too_little'] as const) {
      const n = meant.filter((x) => x === m).length;
      if (n !== 1) say(`${at} has ${n} choices that mean ${m}; a result has exactly one`);
    }
  }
}
