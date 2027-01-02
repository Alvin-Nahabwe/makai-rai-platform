import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
vi.unmock('@/lib/content/root');
import { hashFieldMaps } from '@/lib/content/fieldMapHash';
import { buildLoadedContent } from '@/lib/content/loader';
import { signOffHash, signOffPayload } from '@/lib/content/signoffs';
import { validateContentVersion } from '@/lib/content/validate';
import { contentWithFieldMaps, loadFieldMapOf, withFieldMaps } from '@/lib/documents/fieldMaps';
import { renderTextTables } from '@/scripts/content/render-tables';
import { DOCUMENT_TYPES, type DocumentType } from '@/types/record';

/**
 * The document field maps that a content version from 5.4.0 on has of its own (FR-CNT-02, FR-DOC-01): the check requires them, the
 * ninth signature covers them, and a complete version has their hash in `index.json`.
 */
type Json = Record<string, any>;   // eslint-disable-line @typescript-eslint/no-explicit-any -- the files are edited as plain JSON
const REAL = join(process.cwd(), 'data', 'content');
const VERSION = '5.4.0';
const roots: string[] = [];
afterAll(() => { for (const r of roots) rmSync(r, { recursive: true, force: true }); });
const json = (p: string): Json => JSON.parse(readFileSync(p, 'utf8'));
const write = (p: string, v: unknown) => writeFileSync(p, `${JSON.stringify(v, null, 2)}\n`);

/** A copy of content 5.4.0 beside the earlier versions, or of `version` with 5.4.0's maps added to it. Unsigned, so that only the maps are spoken of. */
function copy(edit: (dir: string, index: Json) => void = () => {}, version = VERSION): string {
  const root = mkdtempSync(join(tmpdir(), 'cnt-maps-'));
  roots.push(root);
  const index = json(join(REAL, 'index.json'));
  for (const v of index.versions as string[]) if (v !== version) symlinkSync(join(REAL, v), join(root, v));
  const dir = join(root, version);
  cpSync(join(REAL, version), dir, { recursive: true });
  if (version === VERSION) write(join(dir, 'signoffs.json'), { records: [] });
  if (version !== VERSION) cpSync(join(REAL, VERSION, 'fieldmaps'), join(dir, 'fieldmaps'), { recursive: true });
  edit(dir, index);
  write(join(root, 'index.json'), index);
  return dir;
}
const mapFile = (dir: string, t: DocumentType) => join(dir, 'fieldmaps', `${t}.json`);
const hashOf = (dir: string) => hashFieldMaps((t) => readFileSync(mapFile(dir, t)));
const said = (dir: string, completeness: boolean) => validateContentVersion(dir, { baselineDir: 'data', proposalFile: join('docs', 'content', 'question-set-5.4.0', 'proposal.json'), completeness })
  .filter((p) => /field map/i.test(p));

describe('the field maps of a content version', () => {
  it('5.4.0 has its own, and each can be read against its questions', () => {
    expect(json(join(REAL, 'index.json')).fieldMaps).toEqual({ [VERSION]: hashOf(join(REAL, VERSION)) });
    for (const t of DOCUMENT_TYPES) expect(loadFieldMapOf(t, VERSION).documentType).toBe(t);
    expect(said(copy(), false)).toEqual([]);
  });

  it('a complete version has their hash in index.json, and the check says which value to write', () => {
    const dir = copy((_, i) => { i.fieldMaps[VERSION] = null; });
    const hash = hashOf(dir);
    expect(said(dir, true)).toEqual([`${VERSION}: field maps: index.json holds no hash for them; write "fieldMaps": { "${VERSION}": "${hash}" }`]);
    expect(said(copy((_, i) => { i.fieldMaps[VERSION] = hash; }), true)).toEqual([]);
    expect(said(copy((_, i) => { i.fieldMaps[VERSION] = '0'.repeat(64); }), true)).toEqual([`${VERSION}: field maps: the hash in index.json is not theirs, which is ${hash}`]);
    // A wrong hash is no work in progress: the loader refuses it, so the check of an unfinished version says it too.
    expect(said(copy((_, i) => { i.fieldMaps[VERSION] = '0'.repeat(64); }), false)).toHaveLength(1);
  });

  it('a version from 5.4.0 on without them is refused, and so is a map that index.json does not name', () => {
    const none = copy((dir, i) => { rmSync(join(dir, 'fieldmaps'), { recursive: true }); delete i.fieldMaps; });
    expect(said(none, true)).toEqual([expect.stringContaining(`${VERSION}: field maps: a version from 5.4.0 on has its own`)]);
    expect(said(copy((_, i) => { delete i.fieldMaps; }), true)).toEqual([expect.stringContaining('index.json does not name them')]);
    expect(said(copy((dir) => rmSync(mapFile(dir, 'data_card'))), true)).toEqual([expect.stringContaining('field maps: data_card.json cannot be read')]);
  });

  it('a map that asks for a question the version does not have is refused by name', () => {
    const dir = copy((d) => {
      const file = mapFile(d, 'model_card');
      const map = json(file);
      map.fields.find((f: Json) => f.sources.some((s: Json) => s.kind === 'record')).sources.find((s: Json) => s.kind === 'record').questionId = 'Q-IP-99';
      write(file, map);
    });
    expect(said(dir, false)).toEqual([expect.stringMatching(/field maps: model_card\.json: .*Q-IP-99 is not in content 5\.4\.0/)]);
  });

  it('an earlier version keeps the shared maps and needs none', () => {
    expect(said(join(REAL, '5.3.0'), true)).toEqual([]);
    expect(contentWithFieldMaps('5.3.0').fieldMaps).toBeUndefined();
    // Maps of its own would change what documents print from seals made before there were any, and no signature covers them.
    for (const hash of [null, hashOf(join(REAL, VERSION))]) {
      const given = copy((_, i) => { i.fieldMaps['5.3.0'] = hash; }, '5.3.0');
      expect(said(given, true)).toEqual([expect.stringContaining('5.3.0: field maps: a version before 5.4.0 has none of its own')]);
      expect(said(given, false)).toEqual([expect.stringContaining('5.3.0: field maps: a version before 5.4.0 has none of its own')]);
    }
    // Named in the index without a folder: the loader would look for maps that are not there.
    const named = copy((dir, i) => { rmSync(join(dir, 'fieldmaps'), { recursive: true }); i.fieldMaps['5.3.0'] = null; }, '5.3.0');
    expect(said(named, false)).toEqual([expect.stringContaining('5.3.0: field maps: a version before 5.4.0 has none of its own')]);
  });
});

describe('the ninth signature covers the field maps', () => {
  const load = (dir: string) => buildLoadedContent(VERSION, (f) => readFileSync(join(dir, f)));
  const signed = (dir: string) => signOffHash(signOffPayload(withFieldMaps(load(dir), (t) => readFileSync(mapFile(dir, t))), 'other-content'));

  it('a changed label, order or source changes what is signed', () => {
    const before = signed(copy());
    const edits: Array<(map: Json) => void> = [(m) => { m.fields[0].label += ' again'; }, (m) => { m.fields.reverse(); }, (m) => { m.fields[0].typedAddition = m.fields[0].typedAddition !== true; }];
    for (const t of DOCUMENT_TYPES) for (const edit of edits) {
      expect(signed(copy((d) => { const m = json(mapFile(d, t)); edit(m); write(mapFile(d, t), m); }))).not.toBe(before);
    }
  });

  it('the sheet that the owner reads shows each of these changes', () => {
    const sheet = (edit: (maps: Record<DocumentType, Json>) => void): string => {
      const maps = Object.fromEntries(DOCUMENT_TYPES.map((t) => [t, json(mapFile(join(REAL, VERSION), t))])) as Record<DocumentType, Json>;
      edit(maps);
      const c = { ...buildLoadedContent(VERSION, (f) => readFileSync(join(REAL, VERSION, f))), fieldMaps: maps as never };
      return renderTextTables(c, VERSION)['other-content']!.split('\n').filter((l) => !l.startsWith('Batch `')).join('\n');
    };
    const before = sheet(() => {});
    let changes = 0;
    for (const t of DOCUMENT_TYPES) {
      const map = json(mapFile(join(REAL, VERSION), t));
      expect(sheet((m) => { m[t].homeStage = 'x'; })).not.toBe(before);
      expect(sheet((m) => { m[t].templateVersion = 'x'; })).not.toBe(before);
      (map.fields as Json[]).forEach((f, i) => {
        for (const k of ['fieldId', 'label', 'section', 'typedAddition']) expect(sheet((m) => { m[t].fields[i][k] = k === 'typedAddition' ? !f[k] : 'x'; }), `${t} ${f.fieldId} ${k}`).not.toBe(before);
        (f.sources as Json[]).forEach((s, j) => {
          for (const k of Object.keys(s)) {
            const other = Array.isArray(s[k]) ? [...s[k], 'x'] : k === 'kind' ? (s.kind === 'mapping' ? 'typed' : 'mapping') : k === 'status' ? false : 'x';
            expect(sheet((m) => { m[t].fields[i].sources[j][k] = other; }), `${t} ${f.fieldId} source ${j} ${k}`).not.toBe(before);
            changes += 1;
          }
        });
      });
    }
    expect(changes).toBeGreaterThan(100);
  }, 60_000);

  it('cannot be made without them: a signature that leaves them out is refused, not written', () => {
    expect(() => signOffPayload(load(copy()), 'other-content')).toThrow('content 5.4.0 is without its field maps');
    expect(contentWithFieldMaps(VERSION).fieldMaps?.model_card.documentType).toBe('model_card');
  });
});
