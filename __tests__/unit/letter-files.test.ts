import { existsSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isLetterFile, letterFileBytes } from '@/e2e/helpers/letterFiles';

const PARTS = {
  '/orgs/a/projects/b': 40_000,
  '/_next/static/media/overpass_latin_core-s.p.2bka3swtoo481.woff2': 27_550,
  '/_next/static/media/overpass_latin_rest.3t8ik4k6py_h9.woff2': 16_668,
  '/_next/static/media/overpass_latin_ext_common.2a1wvai5bssag.woff2': 14_520,
  '/_next/static/media/overpass_latin_ext_rest.2cevbxqd0fsqg.woff2': 40_000,
  '/_next/static/media/another_face.abc.woff2': 9_000,
};

describe('the letter files a first visit leaves out of the question page\'s limit', () => {
  it('adds up the three files that names and answers fetch, and nothing else', () => {
    expect(letterFileBytes(PARTS)).toBe(16_668 + 14_520 + 40_000);
  });

  it('counts the first file and any other font toward the limit', () => {
    expect(Object.keys(PARTS).filter(isLetterFile)).toHaveLength(3);
    expect(isLetterFile('/_next/static/media/overpass_latin_core-s.p.2bka3swtoo481.woff2')).toBe(false);
    expect(isLetterFile('/_next/static/media/another_face.abc.woff2')).toBe(false);
  });

  it('leaves a page with plain letters as it is', () => {
    expect(letterFileBytes({ '/a': 5, '/_next/static/media/overpass_latin_core-s.p.2b.woff2': 7 })).toBe(0);
  });

  it('names exactly the font files the app has beside the first one', () => {
    expect(existsSync('app/fonts')).toBe(true);
    const files = readdirSync('app/fonts').filter((f) => f.endsWith('.woff2')).map((f) => `/_next/static/media/${f.replace(/-/g, '_')}`);
    expect(files.filter((f) => !isLetterFile(f))).toEqual(['/_next/static/media/overpass_latin_core.woff2']);
    expect(files.filter(isLetterFile)).toHaveLength(3);
  });
});
