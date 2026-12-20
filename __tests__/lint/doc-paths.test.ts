import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT, repoFiles } from './helpers/repo-files';

/**
 * A document that names a file names one that is in the repository. Two forms are checked in every Markdown file
 * that `repoFiles()` returns (tracked, or untracked and not ignored) outside the dated records: a relative Markdown
 * link or image, and a path in backticks that starts at a top-level directory of the repository. A backticked path
 * that starts with `../` is not checked, and fenced code, URLs and links that are only an anchor are skipped. A
 * reader who follows either form should land on a file.
 *
 * Dated records (docs/adr, docs/releases, docs/content and docs/security) are left out because they describe the
 * tree as it stood on their date. A path with a wildcard or a placeholder is a pattern, not a file. A path with no
 * extension may name a module (`lib/data/tenant` for `lib/data/tenant.ts`). A line suffix on a backticked path (`:12`,
 * `:12-15`, or a comma list such as `:15,238`) is dropped before the lookup; the lines themselves are not checked.
 * `ALLOWED` lists the few sentences that name a missing file on purpose; an entry that no longer matches fails, so
 * the list cannot outlive its reason.
 */

const DATED = /^docs\/(adr|releases|content|security)\//;
const MODULE_EXTENSIONS = ['.ts', '.tsx', '.mjs', '.js'];

/** `file` then the path exactly as the document writes it, and why it may name nothing. */
const ALLOWED: ReadonlyArray<readonly [file: string, path: string, why: string]> = [
  ['CONTRIBUTING.md', 'lib/db', 'the sentence says that no such module exists'],
  ['docs/COMMIT_CONVENTION.md', 'docs/planning/2026-08-14-collaboration-model-proposal.md', 'the diff of an example commit adds this file; it is no longer in the tree'],
  ['docs/COMMIT_CONVENTION.md', 'docs/DEFERRED_REGISTER.md', 'names a file that earlier commits held'],
  ['docs/COMMIT_CONVENTION.md', 'docs/audits/2026-08-17-full-platform-audit-appendix.md', 'names a file that earlier commits held'],
];

const files = repoFiles();
const tracked = new Set(files);
const directories = new Set<string>();
for (const f of files) for (let d = dirname(f); d !== '.'; d = dirname(d)) directories.add(d);
const topLevel = new Set(files.filter((f) => f.includes('/')).map((f) => f.split('/')[0]));

const resolves = (path: string): boolean => {
  const p = path.replace(/\/$/, '');
  return tracked.has(p) || directories.has(p) || MODULE_EXTENSIONS.some((e) => tracked.has(p + e));
};

/** A link target with its %-escapes read; one that is not a valid escape is left as written. */
function unescaped(target: string): string {
  try { return decodeURIComponent(target); } catch { return target; }
}

/** The lines of a Markdown file that are prose: fenced code blocks are left out. */
function proseLines(text: string): Array<[number, string]> {
  const out: Array<[number, string]> = [];
  let fenced = false;
  text.split('\n').forEach((line, i) => {
    if (/^\s*(```|~~~)/.test(line)) { fenced = !fenced; return; }
    if (!fenced) out.push([i + 1, line]);
  });
  return out;
}

const LINK = /\[[^\]\n]*\]\(((?:[^()\s]|\([^()\s]*\))+)(?:\s+"[^"]*")?\)/g;
const SPAN = /`([^`\n]+)`/g;
const REPO_PATH = /^(?:\.\/)?((?:[A-Za-z0-9_.@()[\]-]+\/)+[A-Za-z0-9_.@()[\]-]*)(?::\d+(?:-\d+)?(?:,\d+(?:-\d+)?)*)?$/;

export function missingPaths(file: string, text: string): string[] {
  const missing: string[] = [];
  for (const [n, line] of proseLines(text)) {
    for (const m of line.matchAll(LINK)) {
      const target = m[1];
      if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith('#')) continue; // a URL or an anchor
      const path = unescaped(target.split('#')[0].split('?')[0]);
      if (path === '') continue;
      const resolved = path.startsWith('/') ? path.slice(1) : normalize(join(dirname(file), path));
      if (!resolves(resolved)) missing.push(`${file}:${n}: link to ${target}`);
    }
    for (const m of line.matchAll(SPAN)) {
      const path = REPO_PATH.exec(m[1].trim())?.[1]?.replace(/\/$/, '');
      if (path === undefined || !topLevel.has(path.split('/')[0]) || /[*<]/.test(path)) continue;
      if (!resolves(path)) missing.push(`${file}:${n}: \`${path}\``);
    }
  }
  return missing;
}

const documents = files.filter((f) => f.endsWith('.md') && !DATED.test(f));
const found = documents.flatMap((f) => missingPaths(f, readFileSync(join(ROOT, f), 'utf8')));
const allowed = (entry: string): boolean => ALLOWED.some(([file, path]) => entry.startsWith(`${file}:`) && entry.endsWith(`\`${path}\``));

describe('documents name files that exist', () => {
  it('the scan reads documents and finds paths (it cannot pass by reading nothing)', () => {
    expect(documents.length).toBeGreaterThan(20);
    expect(documents).toContain('README.md');
    expect(missingPaths('README.md', 'See [the guide](docs/no-such-file.md) and `lib/no/such-file.ts`.')).toHaveLength(2);
    expect(missingPaths('README.md', 'See [the guide](CONTRIBUTING.md), `lib/data/tenant` and `app/**/page.tsx`.')).toEqual([]);
    expect(missingPaths('README.md', '```\n`lib/no/such-file.ts`\n```')).toEqual([]);
  });

  it('the scan reads links as a browser would: relative to the document, with an anchor, a title or an image, and a malformed escape', () => {
    expect(missingPaths('docs/runbooks/x.md', '[a](../../README.md#top) [b](deployment.md "title") [c](https://example.com/x) [d](#here) [e](/CONTRIBUTING.md)')).toEqual([]);
    expect(missingPaths('docs/runbooks/x.md', '[a](../README.md) [b](no-such.md#top) [c](/no-such.md)')).toEqual([
      'docs/runbooks/x.md:1: link to no-such.md#top',
      'docs/runbooks/x.md:1: link to /no-such.md',
    ]);
    expect(missingPaths('README.md', '![a screenshot](docs/no-such-image.png)')).toEqual(['README.md:1: link to docs/no-such-image.png']);
    expect(missingPaths('README.md', '[a](docs/%zz.md)')).toEqual(['README.md:1: link to docs/%zz.md']);
    expect(missingPaths('README.md', '[a](app/(gate)/page.tsx) [b](app/(gate)/page.tsx "title")')).toEqual([]);
    expect(missingPaths('README.md', '[a](app/(gate)/no-such.tsx) and [b](docs/runbooks/deployment.md)')).toEqual(['README.md:1: link to app/(gate)/no-such.tsx']);
  });

  it('the scan reads backticked paths: a line number is dropped, a directory may end in a slash, a name outside the repository is not a path', () => {
    expect(missingPaths('README.md', '`app/(gate)/page.tsx:47`, `components/legal/RecordAcceptances.tsx:41-44`, `docs/runbooks/` and `./docs/README.md`')).toEqual([]);
    expect(missingPaths('README.md', '`app/(gate)/no-such.tsx:47`, `docs/no-such-dir/` and `./docs/no-such.md`')).toEqual([
      'README.md:1: `app/(gate)/no-such.tsx`',
      'README.md:1: `docs/no-such-dir`',
      'README.md:1: `docs/no-such.md`',
    ]);
    expect(missingPaths('README.md', '`app/(gate)/page.tsx:47,59-60` and `docs/README.md:1-2,5`')).toEqual([]);
    expect(missingPaths('README.md', '`app/(gate)/no-such.tsx:1,5` and `lib/no-such.ts:1-2,5`')).toEqual([
      'README.md:1: `app/(gate)/no-such.tsx`',
      'README.md:1: `lib/no-such.ts`',
    ]);
    expect(missingPaths('README.md', '`../ops/host/README.md`')).toEqual([]);
    expect(missingPaths('README.md', '`read/write`, `and/or`, `no-such-top/file.ts` and `docs/runbooks/*.md`')).toEqual([]);
  });

  it('every relative link and every backticked repository path in a current document names a tracked file', () => {
    expect(found.filter((entry) => !allowed(entry)), 'a document names a file that is not in the repository: correct the path, or list it in ALLOWED with the reason').toEqual([]);
  });

  it('every allowed exception still occurs, and its file still exists', () => {
    for (const [file, path] of ALLOWED) {
      expect(existsSync(join(ROOT, file)), file).toBe(true);
      expect(found.some((entry) => entry.startsWith(`${file}:`) && entry.endsWith(`\`${path}\``)), `${file}: ${path}`).toBe(true);
    }
  });
});
