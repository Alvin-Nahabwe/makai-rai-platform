import { usesTypedFindings } from '@/lib/content/typedFindings';
import { questionText, askedOtherwise } from '@/lib/question/changedSince';
import { ANSWER_KEYS, type AnswerKey, type AskedOtherwise, type LoadedContent, type LoadedQuestion, type QuestionText } from '@/types/content';

/**
 * The content check's rules for what a version says of the versions before it: `askedOtherwise` and `optionsBefore`
 * (types/content.ts). A mark left out misleads silently, and a published version cannot be changed, so each rule compares the
 * texts and options with those of the published versions. Whether a reworded text asks something else stays the reviewer's call:
 * the rules refuse what the texts themselves contradict, and a new question text that no entry names.
 */

type Say = (p: string) => void;
const TEXTS: readonly QuestionText[] = ['text', ...ANSWER_KEYS.map((k) => `answerLabels.${k}` as const), ...ANSWER_KEYS.map((k) => `answerPrompts.${k}` as const)];
const filled = (x: unknown): x is string => typeof x === 'string' && x.trim() !== '';
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
/** A list with at least one item, each accepted by `item`, and none twice. */
const listOnce = (v: unknown, item: (x: unknown) => boolean): v is string[] => Array.isArray(v) && v.length > 0 && v.every(item) && new Set(v).size === v.length;

/** The entries of the question that have the right shape; each other one is a problem. */
function entriesOf(q: LoadedQuestion, at: string, say: Say): AskedOtherwise[] {
  const v: unknown = q.askedOtherwise;
  if (v === undefined) return [];
  if (!Array.isArray(v) || v.length === 0) {
    say(`${at}: askedOtherwise is not a list with an entry (leave it out when there is none)`);
    return [];
  }
  return v.filter((e: unknown, i): e is AskedOtherwise => {
    const where = `${at}: askedOtherwise[${i}]`;
    if (!isRecord(e)) { say(`${where} is not an object`); return false; }
    const problems = [
      ...Object.keys(e).filter((k) => !['in', 'answers', 'changed'].includes(k)).map((k) => ` has "${k}", which is not one of in, answers, changed`),
      ...(listOnce(e.in, filled) ? [] : ['.in is not a list of different content versions']),
      ...(e.answers === undefined || listOnce(e.answers, (a) => (ANSWER_KEYS as readonly unknown[]).includes(a)) ? [] : [`.answers is not a list of different answers (${ANSWER_KEYS.join(', ')}); leave it out for all four`]),
      ...(listOnce(e.changed, (t) => (TEXTS as readonly unknown[]).includes(t)) ? [] : ['.changed is not a list of different texts of the question']),
    ];
    for (const p of problems) say(`${where}${p}`);
    return problems.length === 0;
  });
}

function checkAsked(q: LoadedQuestion, earlier: readonly LoadedContent[], say: Say): void {
  const at = `question ${q.id}`;
  if (q.type === 'gate') {
    if (q.askedOtherwise !== undefined) say(`${at}: a gate carries no askedOtherwise`);
    return;
  }
  const entries = entriesOf(q, at, say);
  const now = { ...q, askedOtherwise: entries };
  const versions = new Map(earlier.map((c) => [c.semver as string, c.questions.get(q.id)]));
  const problems = new Set<string>();
  for (const e of entries) {
    for (const v of e.in) {
      const then = versions.get(v);
      if (!versions.has(v)) problems.add(`${at}: askedOtherwise names ${v}, which is not an earlier version listed in index.json`);
      else if (then === undefined) problems.add(`${at}: askedOtherwise names ${v}, which does not hold the question`);
      else for (const t of e.changed) {
        const before = questionText(then, t);
        if (before === questionText(q, t)) problems.add(`${at}: askedOtherwise says ${t} changed since ${v}, but it is the same text`);
        // Another version with the very text of a named one asked the same thing as that one.
        for (const [other, held] of versions) {
          if (held === undefined || questionText(held, t) !== before) continue;
          if ((e.answers ?? ANSWER_KEYS).some((a) => !askedOtherwise(now, other, a).includes(t))) {
            problems.add(`${at}: askedOtherwise names ${v} for ${t}, and ${other} has the same text but is not named for the same answers`);
          }
        }
      }
    }
  }
  // The newest version that holds the question: one that left it out has no words to compare.
  const last = earlier.filter((c) => c.questions.has(q.id)).at(-1);
  const lastQ = last?.questions.get(q.id);
  if (last !== undefined && lastQ !== undefined) {
    // A new question text is another question to every earlier version that words it differently, whichever answer was given there.
    if (lastQ.text !== q.text) for (const [v, then] of versions) {
      if (then === undefined || then.text === q.text) continue;
      const unsaid = ANSWER_KEYS.filter((a) => !askedOtherwise(now, v, a).includes('text'));
      if (unsaid.length > 0) {
        problems.add(`${at}: its text differs from ${v}, but no askedOtherwise entry says so${unsaid.length === ANSWER_KEYS.length ? '' : ` for ${unsaid.join(', ')}`}`);
      }
    }
    for (const v of new Set((lastQ.askedOtherwise ?? []).flatMap((e) => [...e.in]))) {
      const then = versions.get(v);
      if (then === undefined) continue;
      for (const status of ANSWER_KEYS as readonly AnswerKey[]) {
        for (const t of askedOtherwise(lastQ, v, status)) {
          // The text is again the one that version had, so an answer to it needs no mark any more.
          if (questionText(then, t) === questionText(q, t) || askedOtherwise(now, v, status).includes(t)) continue;
          problems.add(`${at}: ${last.semver} marks ${t} as changed since ${v} for ${status}; this version does not`);
        }
      }
    }
  }
  problems.forEach(say);
}

function checkOptions(q: LoadedQuestion, earlier: readonly LoadedContent[], say: Say): void {
  const at = `question ${q.id}`;
  const field: unknown = q.optionsBefore;
  if (q.type !== 'checklist') {
    if (field !== undefined) say(`${at}: only a checklist carries optionsBefore`);
    return;
  }
  const options: unknown = q.options;
  // A checklist without a list of options is a line of the structure rules.
  if (!Array.isArray(options)) return;
  if (!listOnce(options, filled)) say(`${at}: options holds an empty name or one name twice`);
  const offered = new Map<string, string>();
  for (const c of earlier) for (const o of c.questions.get(q.id)?.options ?? []) offered.set(o, c.semver);
  const names = new Set<string>();
  if (field !== undefined && !isRecord(field)) say(`${at}: optionsBefore is not an object`);
  for (const [option, before] of Object.entries(isRecord(field) ? field : {})) {
    if (!options.includes(option)) say(`${at}: optionsBefore key ${JSON.stringify(option)} is not one of its options`);
    if (!listOnce(before, filled)) {
      say(`${at}: optionsBefore[${JSON.stringify(option)}] is not a list of names, each once`);
      continue;
    }
    for (const name of before) {
      if (options.includes(name)) say(`${at}: optionsBefore names ${JSON.stringify(name)}, which is an option now`);
      if (names.has(name)) say(`${at}: optionsBefore names ${JSON.stringify(name)} twice`);
      if (!offered.has(name)) say(`${at}: optionsBefore names ${JSON.stringify(name)}, which no earlier version offers`);
      names.add(name);
    }
  }
  // A tick under a name that leads nowhere would be lost when a team edits its answer.
  for (const [name, semver] of offered) if (!options.includes(name) && !names.has(name)) say(`${at}: option ${JSON.stringify(name)} of ${semver} is neither an option now nor an earlier name of one`);
}

/**
 * A question that needs somebody who uses the system is not asked where a project has said that nobody does. Given to a question that a
 * version with findings by type already asks, the key would take it away from such projects without anybody's act. Without the key it is asked again.
 */
function checkNeedsUse(q: LoadedQuestion, earlier: readonly LoadedContent[], say: Say): void {
  if (q.needsUse === undefined) return;
  const asked = earlier.filter((c) => usesTypedFindings(c) && c.questions.has(q.id) && c.questions.get(q.id)!.needsUse === undefined).at(-1);
  if (asked !== undefined) say(`question ${q.id}: has needsUse, and ${asked.semver} asks it of every project; projects that said that nobody uses the system would lose it without anybody's act, so give the question an identifier of its own`);
}

/** Every question against the published versions before it, `earlier` oldest first. */
export function checkChanges(questions: readonly LoadedQuestion[], earlier: readonly LoadedContent[], say: Say): void {
  // Without one there is nothing to compare with, and every rule below would pass.
  if (earlier.length === 0) return say('index.json lists no earlier version, so what changed since one cannot be checked');
  for (const q of questions) {
    checkAsked(q, earlier, say);
    checkOptions(q, earlier, say);
    checkNeedsUse(q, earlier, say);
  }
}
