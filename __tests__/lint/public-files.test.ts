import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Files under `public/` are served to anyone, so they carry no internal notes. Search engines may read
 * the About and Help pages and nothing else.
 */
const REPO_ROOT = join(__dirname, '..', '..');
const read = (rel: string) => readFileSync(join(REPO_ROOT, rel), 'utf8');

describe('public files', () => {
  it('robots.txt opens About and Help to search engines and closes everything else, with no comment', () => {
    expect(read('public/robots.txt')).toBe('User-agent: *\nAllow: /about$\nAllow: /help$\nDisallow: /\n');
    // The two pages exist at those addresses.
    for (const page of ['app/(public)/about/page.tsx', 'app/help/page.tsx']) expect(read(page).length, page).toBeGreaterThan(0);
  });

  it('service-parameters.json has no `source` key', () => {
    expect(JSON.parse(read('public/service-parameters.json'))).not.toHaveProperty('source');
  });
});
