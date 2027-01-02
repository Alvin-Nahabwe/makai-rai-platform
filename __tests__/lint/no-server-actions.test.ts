import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import type * as TS from 'typescript';
import { describe, expect, it } from 'vitest';
import { ROOT, repoFiles } from './helpers/repo-files';

// Loaded with require so Vite does not try to read typescript's source map.
const ts = createRequire(__filename)('typescript') as typeof TS;

/**
 * This application has no server action. Next.js encrypts the values a server action closes over with a key made at
 * build time, and the published image carries that key, so whoever can read the image can read and forge those values.
 * That harms nobody while no action exists. Before the first one is added, the host has to supply its own key
 * (`NEXT_SERVER_ACTIONS_ENCRYPTION_KEY`), and this test is then changed with it.
 *
 * The directive has two forms: the first statement of a file, which makes every export an action, and the first statement
 * of a function's body. Files are parsed, so the words in a comment or in an ordinary string are not a directive.
 */
export function serverDirectives(text: string, fileName: string): number[] {
  const source = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true, /\.(tsx|jsx)$/.test(fileName) ? ts.ScriptKind.TSX : undefined);
  const lines: number[] = [];
  const prologue = (statements: TS.NodeArray<TS.Statement>) => {
    for (const s of statements) {
      if (!ts.isExpressionStatement(s) || !ts.isStringLiteral(s.expression)) return;
      if (s.expression.text === 'use server') lines.push(source.getLineAndCharacterOfPosition(s.getStart()).line + 1);
    }
  };
  const visit = (node: TS.Node): void => {
    if (ts.isSourceFile(node)) prologue(node.statements);
    else if (ts.isBlock(node) && ts.isFunctionLike(node.parent)) prologue(node.statements);
    ts.forEachChild(node, visit);
  };
  visit(source);
  return lines;
}

const CODE = /^(app|components|lib)\/.*\.(ts|tsx|mts|cts|js|jsx|mjs|cjs)$|^(proxy|instrumentation(-client)?)\.(ts|js)$/;

describe('no server action without its own key', () => {
  it('finds the file form, after another directive too', () => {
    expect(serverDirectives(`'use server';\nexport async function save() {}\n`, 'a.ts')).toEqual([1]);
    expect(serverDirectives(`// why\n"use strict";\n"use server"\nexport const a = 1;\n`, 'a.ts')).toEqual([3]);
  });

  it('finds the function form in a declaration, an arrow function and a method', () => {
    expect(serverDirectives(`export default function Page() {\n  async function save(f: FormData) {\n    'use server';\n  }\n  return <form action={save} />;\n}\n`, 'a.tsx')).toEqual([3]);
    expect(serverDirectives(`export const save = async () => {\n  'use server';\n};\n`, 'a.ts')).toEqual([2]);
    expect(serverDirectives(`export const o = {\n  async save() {\n    'use server';\n  },\n};\n`, 'a.ts')).toEqual([3]);
  });

  it('does not take the words elsewhere for the directive', () => {
    expect(serverDirectives(`// 'use server'\nconst s = 'use server';\nif (s) {\n  'use server';\n}\n'use server';\n`, 'a.ts')).toEqual([]);
    expect(serverDirectives(`'use client';\nexport const a = 1;\n`, 'a.tsx')).toEqual([]);
  });

  it('no file the server or the browser runs holds one', () => {
    const files = repoFiles().filter((f) => CODE.test(f));
    expect(files.length, 'files read').toBeGreaterThan(500);
    const found = files.flatMap((f) => serverDirectives(readFileSync(join(ROOT, f), 'utf8'), f).map((line) => `${f}:${line}`));
    expect(found).toEqual([]);
  });
});
