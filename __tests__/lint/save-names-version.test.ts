import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

/**
 * A save is checked against the content version the person had on screen. The save service takes that version as optional, because
 * a test saves under whatever version runs, so a caller that leaves it out would skip the check without a word. The route's
 * request cannot (`parseSaveDecisionRequest` refuses one without it, and its type says so); any other caller names it here.
 */
const FROM_REQUEST = 'app/api/v1/orgs/[slug]/projects/[id]/decisions/route.ts';
const OWN = 'lib/data/decisions.ts';

it('every caller of the save service outside the tests names the content version', () => {
  const callers = ['app', 'components', 'lib', 'scripts']
    .flatMap((root) => readdirSync(root, { recursive: true, encoding: 'utf8' }).map((f) => join(root, f)))
    .filter((f) => /\.(ts|tsx|mjs)$/.test(f) && f !== OWN)
    .map((f) => [f, readFileSync(f, 'utf8')] as const)
    .filter(([, s]) => /\bsaveDecision\(/.test(s));
  expect(callers.map(([f]) => f)).toContain(FROM_REQUEST);
  for (const [f, s] of callers) {
    if (f === FROM_REQUEST) expect(s).toMatch(/const request = parseSaveDecisionRequest\([\s\S]*\bsaveDecision\([^;]*\.\.\.request\b/);
    else for (const [call] of s.matchAll(/\bsaveDecision\([^;]*/g)) expect(call, f).toContain('contentSemver:');
  }
});
