import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { hashFieldMaps } from '@/lib/content/fieldMapHash';
import { loadContent, runningContent } from '@/lib/content/loader';
import * as root from '@/lib/content/root';
import { loadFieldMap, loadFieldMapOf } from '@/lib/documents/fieldMaps';
import type { FieldMap } from '@/types/documents';
import { DOCUMENT_TYPES, type DocumentType } from '@/types/record';
import { setRunningFixture } from '../setup/content';

/** The field maps of the documents, one set for each content version from 5.4.0 on and one frozen set for every version before (FR-DOC-01). */

const FROZEN = join('data', 'fieldmaps');
const OWN = '0.0.5-fixture';
const frozen = (t: DocumentType): FieldMap => JSON.parse(readFileSync(join(FROZEN, `${t}.json`), 'utf8')) as FieldMap;
const ids = (m: FieldMap): string[] => m.fields.map((f) => f.fieldId);
const withIndex = (fieldMaps: unknown, running = '0.0.1-fixture'): void => {
  const real = root.readContentIndex();
  vi.spyOn(root, 'readContentIndex').mockReturnValue({ ...real, running, fieldMaps } as never);
};

afterEach(() => {
  vi.restoreAllMocks();
  setRunningFixture('0.0.1-fixture');
});

describe('which map a content version has', () => {
  it('a version from before the maps had versions keeps the frozen ones, whatever runs', () => {
    for (const running of ['0.0.1-fixture', '0.0.7-fixture'] as const) {
      setRunningFixture(running);
      for (const v of ['0.0.1-fixture', '0.0.2-fixture', '0.0.3-fixture']) for (const t of DOCUMENT_TYPES) expect(loadFieldMapOf(t, v), `${v} ${t}`).toEqual(frozen(t));
    }
  });

  it('a version with its own maps has those, and the running map is the running version\'s', () => {
    expect(ids(loadFieldMapOf('model_card', OWN))).toContain('MC-90');
    expect(ids(frozen('model_card'))).not.toContain('MC-90');
    expect(loadFieldMap('model_card')).toEqual(frozen('model_card'));
    setRunningFixture(OWN);
    expect(loadFieldMap('model_card')).toEqual(loadFieldMapOf('model_card', OWN));
  });

  it('a map is checked against its own version: a question that the running content lost does not refuse an earlier map', () => {
    setRunningFixture('0.0.7-fixture');
    expect(runningContent().questions.has('Q-IP-08')).toBe(false);
    const names = (m: FieldMap): boolean => JSON.stringify(m).includes('"Q-IP-08"');
    expect([names(loadFieldMapOf('model_card', '0.0.1-fixture')), names(loadFieldMapOf('model_card', '0.0.6-fixture')), names(loadFieldMap('model_card'))]).toEqual([true, true, false]);
  });

  it('a version the index does not list has no map', () => {
    expect(() => loadFieldMapOf('model_card', '9.9.9')).toThrow('unknown_content_version');
  });
});

describe('the second hash', () => {
  const read = (v: string, t: DocumentType): Buffer => readFileSync(join('__tests__', 'fixtures', 'content', v, 'fieldmaps', `${t}.json`));

  it('is over the three files in one order, each by its name', () => {
    const line = (t: DocumentType): string => `fieldmaps/${t}.json:${createHash('sha256').update(read(OWN, t)).digest('hex')}`;
    expect(hashFieldMaps((t) => read(OWN, t))).toBe(createHash('sha256').update(DOCUMENT_TYPES.map(line).join('\n')).digest('hex'));
  });

  it('a map that changed after its hash was written is refused by version, and the content still loads, so saves go on', () => {
    const real = root.readFieldMapBytes;
    vi.spyOn(root, 'readFieldMapBytes').mockImplementation((v, t) => (t === 'data_card' ? Buffer.from(real(v, t).toString('utf8').replace('Licence', 'License')) : real(v, t)));
    // Any of the three: the hash is one for the set.
    for (const t of DOCUMENT_TYPES) expect(() => loadFieldMapOf(t, OWN)).toThrow(`field maps of content ${OWN}: the files do not match the hash in index.json`);
    expect(loadContent(OWN).semver).toBe(OWN);
    expect(loadFieldMapOf('data_card', '0.0.1-fixture')).toEqual(frozen('data_card'));
  });

  it('a version that is not released yet may have none, and the running one may not', () => {
    const { fieldMaps } = root.readContentIndex();
    withIndex({ ...fieldMaps, [OWN]: null });
    expect(ids(loadFieldMapOf('model_card', OWN))).toContain('MC-90');
    vi.restoreAllMocks();
    withIndex({ ...fieldMaps, [OWN]: null }, OWN);
    expect(() => loadFieldMapOf('model_card', OWN)).toThrow(`content index.json: the running version ${OWN} has field maps without a hash`);
  });

  it.each([
    ['a list', []], ['a version that is not listed', { '9.9.9': null }], ['a hash that is not one', { [OWN]: 'abc' }], ['a number', { [OWN]: 1 }],
  ])('the index is refused when fieldMaps is %s', (_n, fieldMaps) => {
    withIndex(fieldMaps);
    expect(() => loadContent('0.0.1-fixture')).toThrow(/^content index\.json: fieldMaps/);
  });
});

describe('the committed maps', () => {
  /** Every directory of maps in the repository: the frozen one, and one for each real content version that has its own. */
  const dirs = (): string[] => [FROZEN, ...readdirSync(join('data', 'content'), { withFileTypes: true }).filter((d) => d.isDirectory())
    .map((d) => join('data', 'content', d.name)).filter((d) => readdirSync(d).includes('fieldmaps')).map((d) => join(d, 'fieldmaps'))];

  it('the frozen maps have not changed', () => {
    const sha = (t: DocumentType): string => createHash('sha256').update(readFileSync(join(FROZEN, `${t}.json`))).digest('hex');
    expect(Object.fromEntries(DOCUMENT_TYPES.map((t) => [t, sha(t)]))).toMatchInlineSnapshot(`
      {
        "data_card": "74f4033ec9c9113bee2469f2d6958f10c68bbc9993c0ad507c689f06362990ff",
        "mitigation_plan": "c66b0d54c4800ce08ca3f82fc15a71c290ca6b86b0589ffabcf1ac8a03c14840",
        "model_card": "6d517254857977e69bded2c5d2604ec5ec6d7c22aeba7d51f992e9e20a299c9a",
      }
    `);
  });

  // Typed values are stored by field number, so a number given to another field would print one field's words under another's heading.
  it('a field number stands for one thing in every map', () => {
    const used = JSON.parse(readFileSync(join('__tests__', 'fixtures', 'field-numbers.json'), 'utf8')) as Record<string, string>;
    const seen = new Map<string, Set<string>>();
    for (const dir of dirs()) for (const t of DOCUMENT_TYPES) {
      const m = JSON.parse(readFileSync(join(dir, `${t}.json`), 'utf8')) as FieldMap;
      expect(new Set(ids(m)).size, `${dir} ${t}: a number twice`).toBe(m.fields.length);
      for (const f of m.fields) seen.set(f.fieldId, (seen.get(f.fieldId) ?? new Set()).add(f.label));
    }
    expect([...seen.keys()].filter((id) => !Object.hasOwn(used, id)), 'write what a new number stands for in field-numbers.json').toEqual([]);
    for (const [id, labels] of seen) for (const label of labels) expect(used[id].split(' | '), `${id}: a label the list does not give; is it still the same field?`).toContain(label);
  });

  it('only what shows the running content reads the running map; a document takes the version of its seal', () => {
    const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? files(join(dir, d.name)) : /\.tsx?$/.test(d.name) ? [join(dir, d.name)] : []));
    const importers = ['app', 'components', 'lib'].flatMap(files).filter((f) => /\bloadFieldMap\b/.test(readFileSync(f, 'utf8')));
    expect(importers.sort()).toEqual(['components/report/WorkingReportView.tsx', 'lib/documents/fieldMaps.ts', 'lib/documents/render/workingReport.tsx', 'lib/question/panel.ts']);
  });
});
