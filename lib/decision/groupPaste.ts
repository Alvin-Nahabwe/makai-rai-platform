import type { GroupRow } from '@/lib/decision/groupRows';

/** What only the rows in the form need (components/decision/GroupRows.tsx), apart from what every page with the form loads. */
export const BOXES = ['group', 'cases', 'figure'] as const;
export const EMPTY: GroupRow = { group: '', cases: '', figure: '' };

/**
 * "Refugees, 7, 0.42" on each of several lines, as from a text or a file of values: the columns, or null where the lines say something else.
 * A comma without a space counts only where a figure with a point can follow: "1,200" and "0,42" are numbers. "Grade 3, 4" may be a name.
 */
function listed(lines: readonly string[]): string[][] | null {
  if (lines.length < 2) return null;
  for (const mark of [';', /,\s+/, ',']) {
    const cells = lines.map((l) => l.split(mark).map((c) => c.trim()));
    const last = (c: string | undefined): boolean => mark !== ',' || c === undefined || /[.%]/.test(c);
    if (cells.every((c) => (c.length === 2 || c.length === 3) && c[0] !== '' && (c.length === 3 || !/\d$/.test(c[0])) && /^\d+$/.test(c[1]) && last(c[2]))) return cells;
  }
  return null;
}

/** A number of cases as people write it beside a group: "71 of 100", "n = 4", "fewer than 10"; `alone`: also "4" or "4 children". Null for anything else. */
function numbers(s: string, alone: boolean): { cases: string; figure: string } | null {
  const of = /^\d{1,9} ?(?:of|out of|\/) ?(\d{1,9})(?: .*)?$/i.exec(s);
  if (of !== null) return { cases: of[1], figure: s };
  if (/^(?:fewer|less) than (?:10|[1-9])$/i.test(s)) return { cases: s, figure: '' };
  const n = /^n ?= ?(\d{1,9})$/i.exec(s) ?? (alone ? /^(\d{1,9})(?: (?:cases?|people|persons|patients|participants|children|women|men|records))?$/i.exec(s) : null);
  return n === null ? null : { cases: n[1], figure: '' };
}

/**
 * A row as it reads where its box for the number of cases is empty and the number stands behind the name ("Under 5s, 3 of 4") or in the figure
 * ("3 of 4"), with the box that it came `from`; any other row as it is. A number alone counts only behind a comma or a semicolon: "Grade: 4" and
 * "Grade (4)" are names. In "Grade 3, 4" it may be part of the name too, so whoever uses it says "may"; with `sure` it counts for that.
 */
export function ownNumbers(row: GroupRow, sure = false): { row: GroupRow; from: (typeof BOXES)[number] } {
  if (row.cases.trim() !== '') return { row, from: 'cases' };
  const text = row.group.replace(/\s+/g, ' ').trim();
  for (const mark of text.matchAll(/[,;:] |;|,(?=\d{1,9}$)| [–-] | ?\(/g)) {
    const name = text.slice(0, mark.index);
    const behind = text.slice(mark.index + mark[0].length);
    const [first] = /^(?:[^,;]|,(?! ))*/.exec(behind) as RegExpExecArray;
    const found = numbers(first.includes('(') ? first : first.replace(/\)$/, ''), /^[,;]/.test(mark[0]) && !(/\d$/.test(name) && (sure || mark[0] === ',')));
    if (name === '' || found === null) continue;
    const group = name.lastIndexOf('(') > name.lastIndexOf(')') ? `${name})` : name;
    return { row: { group, cases: found.cases, figure: [found.figure, ...behind.split(/[,;] |;/).slice(1), row.figure].filter((x) => x !== '').join(', ') }, from: 'group' };
  }
  const found = numbers(row.figure.trim(), false);
  return found === null ? { row, from: 'cases' } : { row: { ...row, cases: found.cases }, from: 'figure' };
}
const parted = (line: string): string[] => { const { group, cases, figure } = ownNumbers({ group: line, cases: '', figure: '' }, true).row; return cases === '' ? [line] : [group, cases, figure]; };

/**
 * Lines or columns pasted into the box `box` of row `at`, as from a spreadsheet: a line for each row, from that box to the right. They
 * fill the boxes there when all of these are empty, and are new rows below when one is not, so that nothing typed is replaced. What has
 * no box stays in the last one. Null for a single value, which the browser pastes. `last` is the last row that was filled. Lines without
 * a tab are columns too where a semicolon, or a comma and a space, stands before a number in each of them (`listed`); otherwise each line
 * that says its own numbers is parted (`ownNumbers`).
 */
export function pasteRows(rows: readonly GroupRow[], at: number, box: (typeof BOXES)[number], text: string): { rows: GroupRow[]; last: number } | null {
  const raw = text.replace(/\r\n?/g, '\n').replace(/\n+$/, '').split('\n');
  const lines = box !== 'group' || text.includes('\t') ? raw.map((l) => l.split('\t')) : listed(raw) ?? raw.map((l) => (raw.length === 1 ? [l] : parted(l)));
  if (text.trim() === '' || (lines.length === 1 && lines[0].length === 1)) return null;
  const from = BOXES.indexOf(box);
  const boxOf = (column: number): (typeof BOXES)[number] => BOXES[Math.min(from + column, BOXES.length - 1)];
  const put = (row: GroupRow, cells: readonly string[]): GroupRow => cells.reduce((r, c, k) => ({ ...r, [boxOf(k)]: `${r[boxOf(k)]} ${c}`.trim() }), row);
  const free = lines.every((cells, i) => cells.every((_, k) => (rows[at + i] ?? EMPTY)[boxOf(k)].trim() === ''));
  if (!free) return { rows: [...rows.slice(0, at + 1), ...lines.map((cells) => put(EMPTY, cells)), ...rows.slice(at + 1)], last: at + lines.length };
  const filled = lines.map((cells, i) => put(rows[at + i] ?? EMPTY, cells));
  return { rows: [...rows.slice(0, at), ...filled, ...rows.slice(at + lines.length)], last: at + lines.length - 1 };
}
