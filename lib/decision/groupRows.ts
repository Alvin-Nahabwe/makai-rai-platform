/**
 * The groups that a check compared (the part `groups`). Typed in rows and held as one text, as every other text of an answer is: a line
 * for each group with its name, its number of cases and its figure, separated by tabs. A document prints no figure for a small group.
 */
export type GroupRow = { group: string; cases: string; figure: string };

/** Under this size a figure can point to a person, so a document says "fewer than 10" in place of the number and leaves the figure out. */
const SMALL = 10;

/** What no box can hold, because it separates the boxes and the groups. */
export const oneLine = (s: string): string => s.replace(/[\t\r\n]/g, ' ');
const clean = (s: string): string => s.replace(/\s+/g, ' ').trim();

export function readGroups(text: string): GroupRow[] {
  return text.split('\n').map((l) => { const [group = '', cases = '', ...figure] = l.split('\t'); return { group, cases, figure: figure.join(' ') }; });
}
export const writeGroups = (rows: readonly GroupRow[]): string => rows.map((r) => [r.group, r.cases, r.figure].join('\t')).join('\n');

/** A number of cases as it is stored: its digits, at most nine; "fewer than" and a number up to 10; or as typed where it is neither. */
function cases(typed: string): string {
  const s = clean(typed);
  const few = /^(?:<|(?:fewer|less) than|under) ?(10|[1-9])$/i.exec(s);
  if (few !== null) return `fewer than ${few[1]}`;
  const digits = /^\d{1,3}([ ,]\d{3})+$/.test(s) ? s.replace(/[ ,]/g, '') : s;
  return /^\d{1,9}$/.test(digits) ? digits : s;
}
export const isCount = (stored: string): boolean => /^(\d{1,9}|fewer than (10|[1-9]))$/.test(stored);
export const isSmall = (typed: string): boolean => { const s = cases(typed); return isCount(s) && (s.startsWith('fewer') || Number(s) < SMALL); };
/** A number that a save refuses. */
export const isWrong = (typed: string): boolean => { const s = cases(typed); return s !== '' && !isCount(s); };

/** The typed rows as they are stored and compared: without the empty ones, and '' when none is filled. */
export function tidyGroups(text: string): string {
  return writeGroups(readGroups(text).map((r) => ({ group: clean(r.group), cases: cases(r.cases), figure: clean(r.figure) })).filter((r) => r.group + r.cases + r.figure !== ''));
}
