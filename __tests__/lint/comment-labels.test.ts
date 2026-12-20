import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { ROOT, repoFiles } from './helpers/repo-files';
import allowances from './comment-labels.json';

/**
 * A code comment says why the code is as it is, in words a reader of this repository can follow. It does not cite
 * the process that built the code: a task, plan or round number, who decided something, a review id, a row of a
 * private table, or a path or line number in a record that is not in the repository. This test reads the comments
 * of the code that `repoFiles()` returns (tracked, or untracked and not ignored) and fails on such a citation.
 *
 * Only comment text is read. A string, a template literal, a regular expression, a URL and JSX text are code, so
 * a test title or a message that carries a label is not reported. TypeScript and JavaScript files are parsed with
 * the compiler; the other kinds are scanned for their own comment marker outside quotes.
 *
 * `comment-labels.json` holds two lists. `frozen` names files this test does not read, by class and with the
 * reason (pinned by another test, hashed in a published document, or deployment files). `kept` names single lines where a
 * pattern matches an ordinary word of the product, by file and by the text of the line, so an entry survives edits
 * elsewhere in the file. An entry that matches nothing fails: neither list keeps an entry that no longer applies.
 */

type Frozen = { paths?: string[]; listedIn?: string; why: string };
type Allowances = { frozen: Frozen[]; kept: Array<{ file: string; text: string; why: string }> };
const { frozen, kept } = allowances as Allowances;

/** The files of a frozen class: its own paths, plus the `files` array of the JSON document it names. */
function frozenPaths(entry: Frozen): string[] {
  const listed = entry.listedIn ? (JSON.parse(readFileSync(join(ROOT, entry.listedIn), 'utf8')) as { files: string[] }).files : [];
  return [...(entry.paths ?? []), ...listed];
}

const SCRIPT_EXTENSIONS = ['.ts', '.tsx', '.mts', '.mjs', '.js'];
/** The comment marker of the other kinds of file: `#` after white space, `--`, `//`, and the block form where the kind has one. */
const MARKERS: Record<string, { line?: string; block?: boolean }> = {
  '.css': { block: true },
  '.sql': { line: '--', block: true },
  '.prisma': { line: '//' },
  '.sh': { line: '#' },
  '.yml': { line: '#' },
  '.yaml': { line: '#' },
  '.conf': { line: '#' },
};
const EXTENSIONS = [...SCRIPT_EXTENSIONS, ...Object.keys(MARKERS)];
/** Not code of this application, or text whose wording is a record: migrations, content, documents, fixtures, public files, notebooks. */
const NOT_READ = /^(prisma\/migrations\/|data\/|docs\/|__tests__\/fixtures\/|public\/|notebooks\/)/;

/** Each kind of citation, with the pattern that finds it. */
export const LABELS: ReadonlyArray<readonly [kind: string, pattern: RegExp]> = [
  ['a task, plan or round number', /\b[Tt]ask \d+[a-z]?\b|\b[Pp]lan \d+[A-Za-z]?\b|\b[Rr]ound[- ]\d+\b|\bfix round\b|\b[Tt]asks \d+|\b[Rr]ounds \d+/],
  ['a role in the build process', /\b(the controller|coordinator|[Ll]anes? \d+|[Ll]ane [A-Z]\b|lane lead|the lane|the brief)\b/],
  ['who decided', /\bowner ruling\b|\bowner('s)? (ruling|decision|instruction|rule|order|choice|answer|question)\b|\bthe owner (ruled|said|chose|asked|decided|approved|wanted)\b|\b[Rr]uling [A-Z]{0,3}-?\d+\b|\bRuling [A-Z]|\bruled \d|\bOD-\d+|\bowner default\b/],
  ['a review or audit id', /\breview finding\b|\b(review|reviewer) [A-Z]{1,3}-?\d+\b|\bIMPORTANT-\d|\bre-review\b|\b[Ss][Ff][Hh]\b|\bR\d{1,2}-\d{1,3}\b|\baudit §|\bfinding [A-Z]{1,3}-?\d+\b|\b(WI|PR|O|R|CW|G2)-\d{1,3}\b|\bRL \d+(\.\d+)?\b/],
  ['a review or audit id', /\b[Ff]ix wave\b|\baudit [A-Z] ?\d|\bDF [A-Z]\d|\bdefect \d+\b|\bT\d{2}-[A-Z]\d|\bthreat [A-Z]\d\b|\bRule [A-Z]\d\b|whole-branch review|\bdesign review \d|\bC\d item \d|\bH-S\d|\b[BC]#\d/],
  ['a register row, work unit or gap id', /\bD-\d{3}\b|\bregister row\b|\bthe register\b|\bDEFERRED_REGISTER\b|\bK0[a-z]\b|\b(DEC|REV|FND|ACC)-[a-z]\b|\bgap G\d+/],
  ['a numbered row of a route table', /\b[Rr]outes? \d{1,2}\b|\b[Rr]outes? row \d|\broute decision R\d/],
  ['a document that is not in the repository', /(?<![\w.@-])\/home\/|\.superpowers|Claude outputs|\brecords\/|task-\d+-report|00-master\.md|00-contract|\bAGENTS\.md\b|\bCLAUDE\.md\b|\bPROVENANCE\b|\b[Dd]esign §|\b(design )?spec §|\.remember\/|toolkit-process\//],
  ['a document that is not in the repository', /\b[Ss]pec \d|definitions-howto/],
  ['a line number in the requirements document', /\bSRS,? (lines?|l\.) ?\d|\blines? \d{3,5}\b/],
  ['a tool or agent of the build', /\b(Claude|subagent|sub-agent|superpowers)\b/],
  ['a tool or agent of the build', /modern-web-guidance|\becc:/],
];

/** The kinds of citation that one comment line holds. */
export function labelsIn(comment: string): string[] {
  return [...new Set(LABELS.filter(([, pattern]) => pattern.test(comment)).map(([kind]) => kind))];
}

type Piece = { line: number; comment: string };

/** The comment pieces of a TypeScript or JavaScript file, one per line of a comment, read with the compiler. */
function scriptComments(file: string, src: string): Piece[] {
  const kind = /\.tsx$/.test(file) ? ts.ScriptKind.TSX : /\.[cm]?js$/.test(file) ? ts.ScriptKind.JS : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, kind);
  const seen = new Set<number>();
  const pieces: Piece[] = [];
  const take = (ranges: ts.CommentRange[] | undefined): void => {
    for (const r of ranges ?? []) {
      if (seen.has(r.pos)) continue;
      seen.add(r.pos);
      const first = sf.getLineAndCharacterOfPosition(r.pos).line + 1;
      src.slice(r.pos, r.end).split('\n').forEach((comment, i) => pieces.push({ line: first + i, comment }));
    }
  };
  const jsxText = new Set<number>(); // where JSX text starts: it is text, even with `//` in it, so no trivia is read there
  const findText = (node: ts.Node): void => {
    if (node.kind === ts.SyntaxKind.JsxText) jsxText.add(node.pos);
    ts.forEachChild(node, findText);
  };
  findText(sf);
  const visit = (node: ts.Node): void => {
    if (!jsxText.has(node.pos)) {
      // The compiler splits the trivia before a token: comments after the first line break are leading, those before it trailing.
      take(ts.getLeadingCommentRanges(src, node.pos));
      take(ts.getTrailingCommentRanges(src, node.pos));
    }
    node.getChildren(sf).forEach(visit);
  };
  visit(sf);
  return pieces;
}

/**
 * The comment pieces of any other kind of file. A quote opens a string that ends at the quote or the line; a line
 * marker outside a string starts a comment to the end of the line (`#` only at the start of a line or after white
 * space, so `$#` and `${#x}` are not comments); and the block form, where the kind has one.
 */
function markerComments(ext: string, src: string): Piece[] {
  const { line: marker, block } = MARKERS[ext];
  const pieces: Piece[] = [];
  let n = 1;
  let quote = '';
  let inBlock = false;
  let current = '';
  const flush = (): void => { if (current !== '') pieces.push({ line: n, comment: current }); current = ''; };
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === '\n') { flush(); n++; quote = ''; continue; }
    if (inBlock) {
      current += c;
      if (c === '*' && src[i + 1] === '/') { current += '/'; i++; inBlock = false; flush(); }
      continue;
    }
    if (quote) {
      if (c === '\\') i++;
      else if (c === quote) quote = '';
      continue;
    }
    if (c === '"' || c === "'") { quote = c; continue; }
    if (block && c === '/' && src[i + 1] === '*') { inBlock = true; current = '/*'; i++; continue; }
    if (marker && src.startsWith(marker, i) && (marker !== '#' || i === 0 || /\s/.test(src[i - 1]))) {
      const end = src.indexOf('\n', i);
      current = src.slice(i, end === -1 ? src.length : end);
      flush();
      i = (end === -1 ? src.length : end) - 1;
    }
  }
  flush();
  return pieces;
}

export type Citation = { line: number; text: string; kinds: string[] };

/** The comment lines of `src` that cite something; `text` is the whole source line, trimmed. */
export function citationsIn(file: string, src: string): Citation[] {
  const ext = file.slice(file.lastIndexOf('.'));
  const pieces = SCRIPT_EXTENSIONS.includes(ext) ? scriptComments(file, src) : markerComments(ext, src);
  const lines = src.split('\n');
  return pieces.flatMap(({ line, comment }) => {
    const kinds = labelsIn(comment);
    return kinds.length > 0 ? [{ line, text: lines[line - 1].trim(), kinds }] : [];
  });
}

const frozenList = frozen.flatMap(frozenPaths);
const isFrozen = (file: string): boolean => frozenList.some((p) => (p.endsWith('/') ? file.startsWith(p) : file === p));
const tracked = repoFiles();
const files = tracked.filter((f) => EXTENSIONS.some((e) => f.endsWith(e)) && !NOT_READ.test(f));
const read = files.filter((f) => !isFrozen(f));

const hits = read.flatMap((file) => citationsIn(file, readFileSync(join(ROOT, file), 'utf8')).map((c) => ({ file, ...c })));
const isKept = (h: { file: string; text: string }): boolean => kept.some((k) => k.file === h.file && k.text === h.text);

describe('code comments cite nothing outside the repository', () => {
  it('the scan finds a citation in a comment and passes a plain one (it cannot pass by reading nothing)', () => {
    expect(read.length).toBeGreaterThan(500);
    expect(citationsIn('x.ts', '// Task 9: reads in one transaction')).toEqual([
      { line: 1, text: '// Task 9: reads in one transaction', kinds: ['a task, plan or round number'] },
    ]);
    expect(citationsIn('x.ts', 'const a = 1;\n/**\n * the retention period (NFR-REL-09, SRS line 3179)\n */')).toEqual([
      { line: 3, text: '* the retention period (NFR-REL-09, SRS line 3179)', kinds: ['a line number in the requirements document'] },
    ]);
    expect(citationsIn('x.ts', '// the retention period (NFR-REL-09, SRS 8.4)')).toEqual([]);
    expect(citationsIn('x.ts', 'run(); // as Ruling A-3 says')).toHaveLength(1);
    expect(citationsIn('x.ts', 'const x = 1; // plain')).toEqual([]);
    expect(citationsIn('x.ts', 'const a = 1; // Task 9\nconst b = 2; /* Plan 4 */ const c = 3;').map((c) => c.line)).toEqual([1, 2]);
    expect(labelsIn('/** card and slot tests: Tasks 3 to 5 import it */')).toEqual(['a task, plan or round number']);
    expect(labelsIn('/** rounds 2 and 3 found it */')).toEqual(['a task, plan or round number']);
    expect(labelsIn('* Lane 6, FX2: the card repeats on a page')).toEqual(['a role in the build process']);
    expect(labelsIn('* Lanes 2 and 3 share it')).toEqual(['a role in the build process']);
    expect(labelsIn('* Lane B owns it')).toEqual(['a role in the build process']);
    expect(labelsIn('* refusal line (owner default B21).')).toEqual(['who decided']);
    expect(labelsIn('// fails closed to every spec (SFH-5)')).toEqual(['a review or audit id']);
    expect(labelsIn('// R11-34: the sign-ins took 26.5 s')).toEqual(['a review or audit id']);
    expect(labelsIn('// no separator and no ".." (H-S10)')).toEqual(['a review or audit id']);
    expect(labelsIn('/** the row with C#411\'s label */')).toEqual(['a review or audit id']);
    expect(labelsIn('/** Contract route row 25: the owner invites */')).toEqual(['a numbered row of a route table']);
    expect(labelsIn('/** Planned or In progress (route decision R11) */')).toEqual(['a numbered row of a route table']);
    expect(labelsIn('// as design spec §6.5 says')).toEqual(['a document that is not in the repository']);
    expect(labelsIn('// see .remember/now.md')).toEqual(['a document that is not in the repository']);
    expect(labelsIn('// see toolkit-process/scripts/claims/lib/steps.mjs')).toEqual(['a document that is not in the repository']);
    for (const c of ['* Fix wave item 14: the end screen', '* (silent-failure audit I3)', '/* the error page (audit A 8 and 9) */', '/* one line each (DF I4) */', '// defect 14',
      '// the final state decides (T24-V12)', '* (requireIdentity, threat A7)', '* Rule C2, pure: the next question', '* C6 whole-branch review, orphan sweep', '* (design review 16)', '* the functions (C4 item 7)']) {
      expect(labelsIn(c), c).toEqual(['a review or audit id']);
    }
    for (const c of ['* the browser-tab title (spec 7.5)', '/* Spec 9.7: both versions */', '* aria-describedby (definitions-howto.md)']) expect(labelsIn(c), c).toEqual(['a document that is not in the repository']);
    for (const c of ['* leaves the field (modern-web-guidance validate-input-after-interaction)', '// as ecc:security-review asks']) expect(labelsIn(c), c).toEqual(['a tool or agent of the build']);
  });

  it('a route number from a table outside the repository is a citation; a route named by its path or its job is not', () => {
    expect(citationsIn('x.ts', '// route 11 saves the draft')[0]?.kinds).toEqual(['a numbered row of a route table']);
    expect(citationsIn('x.ts', '// Routes 9 and 10 share the check')[0]?.kinds).toEqual(['a numbered row of a route table']);
    expect(citationsIn('x.ts', '// the route that saves a draft, POST /api/drafts')).toEqual([]);
    expect(citationsIn('x.ts', '// route 123 and routes of the page')).toEqual([]);
    expect(citationsIn('x.ts', '// the data is in lib/home/load.ts')).toEqual([]);
    expect(citationsIn('x.ts', '// a path such as /home/someone/work is a private one')).toHaveLength(1);
  });

  it('text inside a string, a template literal, a regular expression, a URL or JSX text is code and is not read', () => {
    const planted = [
      "const a = 'Task 9';",
      'const b = "// Task 9";',
      'const c = `route 11 ${x} // Task 9`;',
      'const d = /Task 9|route 11/;',
      "const e = 'https://example.test/x'; const f = `${a}// Task 9`;",
      'const g = <p>// Task 9 and route 11</p>;',
      "it('Task 9: saves', () => {});",
    ].join('\n');
    expect(citationsIn('x.tsx', planted)).toEqual([]);
    expect(citationsIn('x.tsx', "const url = 'https://example.test/a'; // Task 9")).toHaveLength(1);
    expect(citationsIn('x.tsx', 'const g = <p>{/* route 11 */}</p>;')).toHaveLength(1);
    expect(citationsIn('x.mjs', "const re = /\\/\\/ Task 9/; // Plan 3")).toHaveLength(1);
  });

  it('the other kinds of file are read for their own comment marker, outside quotes', () => {
    expect(citationsIn('x.sh', 'echo "# Task 9"\nx=$#\n# Task 9: a comment')).toEqual([
      { line: 3, text: '# Task 9: a comment', kinds: ['a task, plan or round number'] },
    ]);
    expect(citationsIn('x.sh', 'run --flag # Plan 4')).toHaveLength(1);
    expect(citationsIn('x.yml', "name: 'Plan 4 # Task 9'\n  # Task 9")).toHaveLength(1);
    expect(citationsIn('x.sql', "SELECT 'Task 9'; -- Task 9\n/* Plan 4\n */")).toHaveLength(2);
    expect(citationsIn('x.css', '.a::before { content: "Task 9"; } /* Task 9 */')).toHaveLength(1);
    expect(citationsIn('x.prisma', '// Task 9\nmodel A { name String @default("// Task 9") }')).toHaveLength(1);
    expect(citationsIn('x.conf', 'location / { # Task 9\n}')).toHaveLength(1);
  });

  it('no comment line cites a task, a ruling, a review, a register row, a route number or a private document', () => {
    expect(
      hits.filter((h) => !isKept(h)).map((h) => `${h.file}:${h.line}: ${h.kinds.join(', ')}: ${h.text}`),
      'a comment cites the process that built the code: say what the code does and why, in words that need no record; if the match is an ordinary word of the product, list the line in comment-labels.json under kept',
    ).toEqual([]);
  });

  it('every kept line still occurs and still matches, and every frozen path still names a file of the repository', () => {
    for (const k of kept) expect(hits.some((h) => h.file === k.file && h.text === k.text), `${k.file}: ${k.text}`).toBe(true);
    for (const entry of frozen) {
      expect(entry.why.trim(), 'a frozen class gives its reason').not.toBe('');
      const paths = frozenPaths(entry);
      expect(paths.length).toBeGreaterThan(0);
      for (const p of paths) expect(tracked.some((f) => (p.endsWith('/') ? f.startsWith(p) : f === p)), p).toBe(true);
    }
  });
});
