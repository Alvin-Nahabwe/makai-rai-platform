import { beforeNumbers, withholdsFigure } from '@/lib/decision/groupSmall';
import { isSmall, readGroups, writeGroups } from '@/lib/decision/groupRows';
import { groupWords } from '@/lib/decision/groupWords';
import { hadNoThreshold } from '@/lib/decision/parts';
import type { AnswerPart, LoadedQuestion, PartId } from '@/types/content';
import type { CalendarDate, DecisionVersionRow } from '@/types/record';
import { FIGURE_WITHHELD, NOT_RECORDED, PART_ASKED_LATER, partTextsErasedLine } from './copy';

/**
 * The parts of one answer as a document prints them (FR-DOC-02). Two versions of the question speak: `own`, the one the answer was
 * saved under, gives the words of what it holds; `asked`, that of the stage's seal (the running one in a draft), says what an answer
 * should hold, so a part it asks for and the answer lacks reads as not recorded, and one it never asked for is not mentioned.
 */
export interface PrintedAnswer { row: DecisionVersionRow; own: LoadedQuestion; asked: LoadedQuestion; textsErasedOn: CalendarDate | null }
/** `texts`: whether a typed text is among the lines, which makes the answer's texts a source of the document. `gap`: whether one says "Not recorded". */
export interface PartLines { lines: string[]; texts: boolean; gap: boolean }

/** The stored texts or codes, read by any part's id: a part has one or the other. */
type ById = Readonly<Partial<Record<PartId, string>>>;
const line = (p: Pick<AnswerPart, 'readingLabel'>, value: string): string => `${p.readingLabel}: ${value}`;

/**
 * The groups in words, a line for each. A figure prints only beside a number of cases of 10 or more. Beside a smaller number, or none, the
 * name prints without what is said there of either.
 */
const printedGroups = (groups: string): string => readGroups(groups).map((r) => {
  if (withholdsFigure(r)) return FIGURE_WITHHELD(beforeNumbers(r.group, ''), 'number of cases not recorded');
  const name = isSmall(r.cases) ? beforeNumbers(r.group, r.cases) : r.group;
  return name.length < r.group.trim().length ? FIGURE_WITHHELD(name, 'fewer than 10 cases') : groupWords(writeGroups([r]), true);
}).filter((l) => l !== '').join('\n');

/** What the answer holds of a part, as its own version words it, or null. A code or a text that version does not define is a broken row. */
function held(a: PrintedAnswer, texts: ById, id: PartId): string | null {
  const codes: ById = a.row.partCodes ?? {};
  const code = codes[id];
  const text = texts[id];
  if (code === undefined && text === undefined) return null;
  const part = a.own.answerParts?.find((p) => p.id === id);
  const value = code === undefined ? text : part?.choices?.find((c) => c.code === code)?.sentence;
  if (part === undefined || value === undefined) throw new Error(`documents: the version ${a.row.id} was saved under does not define its part "${id}"`);
  // The groups are a line each under their label, and a small one has no figure here.
  return id === 'groups' ? `${part.readingLabel}:\n${printedGroups(value)}` : line(part, value);
}

const textsOf = (a: PrintedAnswer): ById => (a.row.partTexts === null ? {} : (JSON.parse(a.row.partTexts) as ById));
const isText = (q: LoadedQuestion, id: PartId): boolean => q.answerParts?.find((p) => p.id === id)?.type === 'text';

/**
 * Every part of the answer, one to a line: those its seal's version asks for, in that order, then those it holds beyond them, then the
 * sentence of each part held back. "What was missing" belongs to one result only and is not mentioned beside another. Erased texts are
 * one line, which does not say which boxes had been filled. An answer other than "Yes" or "Partly" has no parts and gives no line.
 */
export function allPartLines(a: PrintedAnswer): PartLines {
  if (a.row.status !== 'done' && a.row.status !== 'partly') return { lines: [], texts: false, gap: false };
  const texts = textsOf(a);
  const meaning = a.own.answerParts?.find((p) => p.id === 'result')?.choices?.find((c) => c.code === a.row.partCodes?.result)?.meaning;
  const asked = a.asked.answerParts ?? [];
  const beyond = (a.own.answerParts ?? []).filter((p) => !asked.some((x) => x.id === p.id));
  const lines: string[] = [];
  let printed = false;
  let gap = false;
  let erasedSaid = false;
  for (const p of [...asked, ...beyond]) {
    const value = held(a, texts, p.id);
    if (value !== null) {
      lines.push(value);
      printed ||= texts[p.id] !== undefined;
    } else if (p.type === 'text' && a.textsErasedOn !== null) {
      if (!erasedSaid) lines.push(partTextsErasedLine(a.textsErasedOn));
      erasedSaid = true;
    } else if (p.id === 'threshold' && hadNoThreshold(a.row.partCodes)) {
      continue;   // the line after it says so
    } else if (asked.includes(p) && (p.showsAfter === undefined || p.showsAfter.meaning === meaning)) {
      lines.push(line(p, NOT_RECORDED));
      gap = true;
    }
  }
  for (const h of a.asked.heldParts ?? []) {
    if (h.sentence !== undefined && held(a, texts, h.part) === null && (h.part !== 'missing' || meaning === 'too_little')) lines.push(h.sentence);
  }
  return { lines, texts: printed, gap };
}

/** One part by itself, for an answer that can have parts: what the answer holds, else why it holds none. */
export function onePartLine(a: PrintedAnswer, id: PartId): { text: string; texts: boolean; gap: boolean } {
  const texts = textsOf(a);
  const value = held(a, texts, id);
  if (value !== null) return { text: value, texts: texts[id] !== undefined, gap: false };
  if (a.textsErasedOn !== null && (isText(a.asked, id) || isText(a.own, id))) return { text: partTextsErasedLine(a.textsErasedOn), texts: false, gap: false };
  const asked = a.asked.answerParts?.find((p) => p.id === id);
  if (asked !== undefined) return { text: line(asked, NOT_RECORDED), texts: false, gap: true };
  return { text: a.asked.heldParts?.find((h) => h.part === id)?.sentence ?? PART_ASKED_LATER, texts: false, gap: false };
}
