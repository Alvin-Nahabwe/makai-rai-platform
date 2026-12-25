import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { repoFiles } from './helpers/repo-files';

/**
 * Words the browser is not sent. A browser file that imports a copy module, directly or through another module, ships
 * all of it, and a page's first visit has a byte limit (NFR-PERF-02). Two modules must stay out:
 *  - lib/question/copy.ts, the words of the question, stage and history pages, which the server renders: out of every
 *    browser file. The words the browser does draw are in lib/question/card/copy.ts.
 *  - lib/legal/acceptances/copy.ts, the words of the sign-up and consent form: out of the frame that every page has
 *    (components/layout). The frame's one shared sentence is in lib/client/signOut/copy.ts.
 *
 * The walk starts at 'use client' files and follows static imports, re-exports and `import()` over relative and
 * `@/` specifiers. An `import type` or `export type` declaration is erased by the compiler, so it is not followed.
 */
const SERVER_WORDS = 'lib/question/copy.ts';
const CARD_WORDS = 'lib/question/card/copy.ts';
const CONSENT_WORDS = 'lib/legal/acceptances/copy.ts';
const SIGN_OUT_WORDS = 'lib/client/signOut/copy.ts';
const EXTENSIONS = ['.ts', '.tsx'];
const SPECIFIER = /\b(?:import|export)\s+(type\b)?[^'"`;]*?\bfrom\s*['"]([^'"]+)['"]|\bimport\s*\(?\s*(['"])([^'"]+)\3/g;

const withoutComments = (src: string): string => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');

/** What `src` imports at run time. */
function importsOf(src: string): string[] {
  return [...withoutComments(src).matchAll(SPECIFIER)].filter((m) => m[1] === undefined).map((m) => m[2] ?? m[4]);
}

/** The source file a specifier names; null for a package, a stylesheet or data. */
function fileOf(from: string, spec: string): string | null {
  const base = spec.startsWith('@/') ? spec.slice(2) : spec.startsWith('.') ? path.posix.join(path.posix.dirname(from), spec) : null;
  if (base === null || /\.(css|json)$/.test(base)) return null;
  const hit = [base, ...EXTENSIONS.map((e) => base + e), ...EXTENSIONS.map((e) => `${base}/index${e}`)].find((c) => existsSync(c) && statSync(c).isFile());
  if (hit === undefined) throw new Error(`${from}: cannot resolve the import '${spec}'`);
  return hit;
}

/** Every file the roots reach, each with the file that led to it. */
function reached(roots: readonly string[]): Map<string, string | null> {
  const from = new Map<string, string | null>(roots.map((r) => [r, null]));
  for (const [file] of from) {   // a Map visits the entries added while it is walked
    for (const spec of importsOf(readFileSync(file, 'utf8'))) {
      const next = fileOf(file, spec);
      if (next !== null && !from.has(next)) from.set(next, file);
    }
  }
  return from;
}

/** How `file` is reached, from the root down; null when it is not. */
function chain(map: Map<string, string | null>, file: string): string | null {
  if (!map.has(file)) return null;
  const steps = [file];
  for (let at = map.get(file); at !== null && at !== undefined; at = map.get(at)) steps.push(at);
  return steps.reverse().join(' -> ');
}

describe('words the browser is not sent', () => {
  const clientFiles = repoFiles().filter((f) => /^(app|components|lib)\/.*\.tsx?$/.test(f) && /^\s*['"]use client['"]/.test(withoutComments(readFileSync(f, 'utf8'))));

  it('NFR-PERF-02: no browser file reaches the server-rendered words of the question, stage and history pages', () => {
    const map = reached(clientFiles);
    // The walk is not empty: it starts at the decision form and reaches the words the form does ship.
    expect(clientFiles).toContain('components/decision/DecisionForm.tsx');
    expect(map.has(CARD_WORDS), `${CARD_WORDS} is reached`).toBe(true);
    expect(chain(map, SERVER_WORDS)).toBeNull();
  });

  it('NFR-PERF-02: the frame of every page does not reach the words of the sign-up and consent form', () => {
    const frame = clientFiles.filter((f) => f.startsWith('components/layout/'));
    const map = reached(frame);
    expect(frame).toEqual(expect.arrayContaining(['components/layout/GateSignOut.tsx', 'components/layout/Rail.tsx']));
    expect(map.has(SIGN_OUT_WORDS), `${SIGN_OUT_WORDS} is reached`).toBe(true);
    expect(chain(map, CONSENT_WORDS)).toBeNull();
  });

  it('the walk reads an import, a re-export and a dynamic import, and no type-only one', () => {
    const src = `import { a } from '@/a';\nimport type { B } from '@/b';\nexport { c } from './c';\nexport type { D } from './d';\nimport './e';\nconst f = () => import('@/f');\n// import g from '@/g'\nimport {\n  h,\n} from '@/h';`;
    expect(importsOf(src)).toEqual(['@/a', './c', './e', '@/f', '@/h']);
  });
});
