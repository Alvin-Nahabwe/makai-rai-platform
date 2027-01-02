import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { isLiveSite } from '../../scripts/pen-test-target.mjs';
import { ROOT } from './helpers/repo-files';

/**
 * `scripts/pen-test.mjs` runs by hand, so nothing noticed when the routes it probed were removed: it went on answering
 * "refused" about addresses that no longer existed. Every address it calls is one the application serves.
 */
const SCRIPT = readFileSync(join(ROOT, 'scripts/pen-test.mjs'), 'utf8');

/** The `/api/...` addresses in the code of `script`, comments left out, with `*` for each value put in. */
export function calledPaths(script: string): string[] {
  const code = script.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '');
  return [...new Set([...code.matchAll(/\/api\/(?:\$\{[^}]*\}|[^\s`'"$?:])+/g)].map((m) => m[0].replace(/\$\{[^}]*\}/g, '*')))].sort();
}

/** Whether `app` holds a route file for `path`. A dynamic folder takes any one segment. */
function served(path: string, dir = join(ROOT, 'app')): boolean {
  const [segment, ...rest] = path.split('/').filter(Boolean);
  if (segment === undefined) return existsSync(join(dir, 'route.ts'));
  const folders = readdirSync(dir).filter((f) => statSync(join(dir, f)).isDirectory());
  return folders.some((f) => (f === segment || /^\[[^.\]]+\]$/.test(f)) && served(rest.join('/'), join(dir, f)))
    || folders.some((f) => /^\[\.\.\./.test(f) && existsSync(join(dir, f, 'route.ts')));
}

it('the security script calls only addresses the application serves', () => {
  const paths = calledPaths(SCRIPT);
  expect(paths).toContain('/api/v1/orgs/*/projects/*/evidence');
  expect(paths.filter((p) => !served(p))).toEqual([]);
});

it('the rule finds an address that was removed', () => {
  expect(calledPaths('await fetch(`${BASE}/api/v1/orgs/${slug}/assessments/${id}/evidence`); // /api/comment\n')).toEqual(['/api/v1/orgs/*/assessments/*/evidence']);
  expect(served('/api/v1/orgs/*/assessments/*/evidence')).toBe(false);
});

it('the live site is refused before anything is sent, and a test copy is not', () => {
  for (const host of ['makrai.org', 'www.makrai.org', 'MAKRAI.ORG', 'makrai.org.', 'staging.www.makrai.org', 'staging.makrai.org.www.makrai.org']) expect(isLiveSite(host), host).toBe(true);
  for (const host of ['localhost', '127.0.0.1', 'staging.makrai.org', 'staging.makrai.org.', 'makrai.org.example', 'notmakrai.org']) expect(isLiveSite(host), host).toBe(false);
  // The check stands before the first request in the script.
  const at = SCRIPT.indexOf('if (isLiveSite(hostname)) {');
  expect(at).toBeGreaterThan(0);
  expect(SCRIPT.slice(at, at + 260)).toContain('process.exit(2)');
  expect(SCRIPT.slice(0, at)).not.toMatch(/fetch\(/);
});
