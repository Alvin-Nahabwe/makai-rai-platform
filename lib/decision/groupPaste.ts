import type { GroupRow } from '@/lib/decision/groupRows';

/** What only the rows in the form need (components/decision/GroupRows.tsx), apart from what every page with the form loads. */
export const BOXES = ['group', 'cases', 'figure'] as const;
export const EMPTY: GroupRow = { group: '', cases: '', figure: '' };

/**
 * "Refugees, 7, 0.42" on each of several lines, as from a text or a file of values: the columns, or null where the lines say something else.
 * A comma counts only before a space: "1,200" and "0,42" are numbers.
 */
function listed(lines: readonly string[]): string[][] | null {
  if (lines.length < 2) return null;
  for (const mark of [';', /,\s+/]) {
    const cells = lines.map((l) => l.split(mark).map((c) => c.trim()));
    if (cells.every((c) => (c.length === 2 || c.length === 3) && c[0] !== '' && /^\d+$/.test(c[1]))) return cells;
  }
  return null;
}

/** A number of cases as people write it behind a name: "71 of 100", "n = 4", "fewer than 10"; `plain`: also "4" alone. Null for anything else. */
function numbers(s: string, plain: boolean): { cases: string; figure: string } | null {
  const of = /^\d{1,9} ?(?:of|out of|\/) ?(\d{1,9})$/i.exec(s);
  if (of !== null) return { cases: of[1], figure: s };
  const n = /^n ?= ?(\d{1,9})$/i.exec(s);
  if (n !== null) return { cases: n[1], figure: '' };
  return /^(?:fewer|less) than (?:10|[1-9])$/i.test(s) || (plain && /^\d{1,9}$/.test(s)) ? { cases: s, figure: '' } : null;
}

/**
 * A row whose numbers all stand in the box of its name ("Under 5s, 3 of 4"), with each in its own box; any other row as it is. A number alone
 * counts behind a comma or a semicolon only, because "Grade: 4" and "Grade (4)" are names.
 */
export function withOwnNumbers(row: GroupRow): GroupRow {
  if (row.cases.trim() !== '') return row;
  const text = row.group.replace(/\s+/g, ' ').trim().replace(/ ?\(([^()]*)\)$/, ': $1');
  for (const mark of text.matchAll(/([,;:]) /g)) {
    const [piece, ...rest] = text.slice(mark.index + 2).split(/[,;] /);
    const [group, found] = [text.slice(0, mark.index).trim(), numbers(piece, mark[1] !== ':')];
    if (group !== '' && found !== null) return { group, cases: found.cases, figure: [found.figure, ...rest, row.figure].filter((x) => x !== '').join(', ') };
  }
  return row;
}
const parted = (line: string): string[] => { const { group, cases, figure } = withOwnNumbers({ group: line, cases: '', figure: '' }); return cases === '' ? [line] : [group, cases, figure]; };

/**
 * Lines or columns pasted into the box `box` of row `at`, as from a spreadsheet: a line for each row, from that box to the right. They
 * fill the boxes there when all of these are empty, and are new rows below when one is not, so that nothing typed is replaced. What has
 * no box stays in the last one. Null for a single value, which the browser pastes. `last` is the last row that was filled. Lines without
 * a tab are columns too where a semicolon, or a comma and a space, stands before a number in each of them (`listed`); otherwise each line
 * that says its own numbers is parted (`withOwnNumbers`).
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
