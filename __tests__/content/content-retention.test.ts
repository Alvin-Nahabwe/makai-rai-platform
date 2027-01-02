/**
 * Content retention: every content version that a `/2` seal names, or that a sealed line's
 * raising decision version was saved under, stays listed in `data/content/index.json`, with its files, in every later
 * release. A delisted version makes the documents of those seals fail to render.
 *
 * Production holds decisions saved under 5.0.0 to 5.3.0 and, from the release that switches it on, under 5.4.0, so all six
 * stay. The list only grows: a release that adds a version appends it here once anything can be sealed under it. The
 * revision tests check the order of `versions` for their own release; this test holds the rule across releases.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const RETAINED = ['5.0.0', '5.1.0', '5.2.0', '5.2.1', '5.3.0', '5.4.0'] as const;

describe('content retention (T6-R4)', () => {
  const index = JSON.parse(readFileSync('data/content/index.json', 'utf8')) as { running: string; versions: string[] };

  it.each(RETAINED)('index.json still lists %s', (version) => {
    expect(index.versions).toContain(version);
  });

  const FILES = ['assessmentAreas.json', 'documentHelp.json', 'projectConfig.json', 'questionBank.json', 'reasonCodes.json', 'signoffs.json'] as const;

  it.each(RETAINED.flatMap((version) => FILES.map((file) => [version, file] as const)))(
    'data/content/%s still holds %s',
    (version, file) => {
      expect(existsSync(join('data/content', version, file))).toBe(true);
    },
  );
});
