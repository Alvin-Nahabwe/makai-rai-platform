import type { GroupRow } from '@/lib/decision/groupRows';

/** What only the rows in the form need (components/decision/GroupRows.tsx), apart from what every page with the form loads. */
export const BOXES = ['group', 'cases', 'figure'] as const;
export const EMPTY: GroupRow = { group: '', cases: '', figure: '' };

/**
 * "Refugees, 7, 0.42" on each of several lines, as from a text or a file of values: the columns, or null where the lines can say something
 * else. "1,200" and "0,42" are numbers, so a comma without a space parts a line only where a point in the figure shows that it is no decimal
 * one. Years and a name that stands there twice show that these are no numbers of cases; and behind a name that ends in a number, as in "Grade 3, 4, 5", only a figure with a point or a percent sign shows that these are columns.
 */
function columns(lines: readonly string[]): string[][] | null {
  if (lines.length < 2) return null;
  for (const mark of [';', /,\s+/, ',']) {
    const cells = lines.map((l) => l.split(mark).map((c) => c.trim()));
    const sure = ([name, , figure = '']: string[]): boolean => (mark === ',' ? /\.\d/.test(figure) && !/^\d{3}\./.test(figure) : !/\d$/.test(name) || /[.,]\d|%/.test(figure));
    const years = cells.every((c) => /^(?:19|20)\d\d$/.test(c[1]));
    if (cells.every((c) => (c.length === 2 || c.length === 3) && c[0] !== '' && /^\d+$/.test(c[1]) && sure(c)) && !years && new Set(cells.map((c) => c[0])).size === cells.length) return cells;
  }
  return null;
}
/** The same where one line of headings stands above them: it keeps its words, in a row of its own. */
function listed(lines: readonly string[]): string[][] | null {
  const [head, ...below] = lines;
  const under = /\d/.test(head) ? null : columns(below);
  return under === null ? columns(lines) : [[head], ...under];
}

/**
 * Lines or columns pasted into the box `box` of row `at`, as from a spreadsheet: a line for each row, from that box to the right. They
 * fill the boxes there when all of these are empty, and are new rows below when one is not, so that nothing typed is replaced. What has
 * no box stays in the last one. Null for a single value, which the browser pastes. `last` is the last row that was filled. Lines without
 * a tab are columns too where a semicolon or a comma parts each of them in the same way (`listed`); otherwise each line is a name.
 */
export function pasteRows(rows: readonly GroupRow[], at: number, box: (typeof BOXES)[number], text: string): { rows: GroupRow[]; last: number } | null {
  const raw = text.replace(/\r\n?/g, '\n').replace(/\n+$/, '').split('\n');
  const lines = box !== 'group' || text.includes('\t') ? raw.map((l) => l.split('\t')) : listed(raw) ?? raw.map((l) => [l]);
  if (text.trim() === '' || (lines.length === 1 && lines[0].length === 1)) return null;
  const from = BOXES.indexOf(box);
  const boxOf = (column: number): (typeof BOXES)[number] => BOXES[Math.min(from + column, BOXES.length - 1)];
  const put = (row: GroupRow, cells: readonly string[]): GroupRow => cells.reduce((r, c, k) => ({ ...r, [boxOf(k)]: `${r[boxOf(k)]} ${c}`.trim() }), row);
  const free = lines.every((cells, i) => cells.every((_, k) => (rows[at + i] ?? EMPTY)[boxOf(k)].trim() === ''));
  if (!free) return { rows: [...rows.slice(0, at + 1), ...lines.map((cells) => put(EMPTY, cells)), ...rows.slice(at + 1)], last: at + lines.length };
  const filled = lines.map((cells, i) => put(rows[at + i] ?? EMPTY, cells));
  return { rows: [...rows.slice(0, at), ...filled, ...rows.slice(at + lines.length)], last: at + lines.length - 1 };
}
