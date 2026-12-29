import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { buildLoadedContent } from '@/lib/content/loader';
import { signOffHash, signOffItems, signOffPayload } from '@/lib/content/signoffs';
import { validateContentVersion } from '@/lib/content/validate';
import { renderTextTables } from '@/scripts/content/render-tables';
import { buildRecord } from '@/scripts/content/sign-off';
import { STAGES } from '@/types/record';

/**
 * The batch `areas-and-descriptions`, which a version from 5.4.0 on needs signed: every text of the risk areas, stages, modules and
 * the platform that no other batch holds. Each case is a copy of content 5.3.0 under a later name, beside the published versions.
 */

type Json = Record<string, any>;   // eslint-disable-line @typescript-eslint/no-explicit-any -- the files are edited as plain JSON
const REAL = join(process.cwd(), 'data', 'content');
const PROPOSAL = join(process.cwd(), 'docs', 'content', 'question-set-5.3.0', 'proposal.json');
const EARLIER = ['5.0.0', '5.1.0', '5.2.0', '5.2.1', '5.3.0'];
const BATCH = 'areas-and-descriptions';
const SIGNED = [...STAGES, 'help-and-reason-codes', 'risk-mapping', ...STAGES.map((s) => `question-set:${s}` as const), BATCH] as const;
const roots: string[] = [];
afterAll(() => { for (const r of roots) rmSync(r, { recursive: true, force: true }); });
const json = (p: string): Json => JSON.parse(readFileSync(p, 'utf8'));
const write = (p: string, v: unknown) => writeFileSync(p, `${JSON.stringify(v, null, 2)}\n`);
const load = (dir: string, semver = '5.4.0') => buildLoadedContent(semver as never, (f) => readFileSync(join(dir, f)));
type Files = { areas: Json; bank: Json; config: Json };
const FILE = { areas: 'assessmentAreas.json', bank: 'questionBank.json', config: 'projectConfig.json' } as const;

function copy(edit: (f: Files) => void = () => {}, batches: readonly string[] = SIGNED): string {
  const root = mkdtempSync(join(tmpdir(), 'cnt-areas-'));
  roots.push(root);
  for (const v of EARLIER) symlinkSync(join(REAL, v), join(root, v));
  write(join(root, 'index.json'), { running: '5.3.0', versions: [...EARLIER, '5.4.0'] });
  const dir = join(root, '5.4.0');
  cpSync(join(REAL, '5.3.0'), dir, { recursive: true });
  change(dir, (f) => { f.areas.meta.version = '5.4.0'; f.bank.meta.version = '5.4.0'; edit(f); });
  const c = load(dir);
  write(join(dir, 'signoffs.json'), { records: batches.map((batch) => {
    const p = signOffPayload(c, batch as never);
    return { batch, approver: 'Product owner, MAK-AI', at: '2026-12-29T09:00:00.000Z', sha256: signOffHash(p), items: signOffItems(p) };
  }) });
  return dir;
}
function change(dir: string, edit: (f: Files) => void): void {
  const f = Object.fromEntries(Object.entries(FILE).map(([k, name]) => [k, json(join(dir, name))])) as Files;
  edit(f);
  for (const [k, name] of Object.entries(FILE)) write(join(dir, name), f[k as keyof Files]);
}
const check = (dir: string) => validateContentVersion(dir, { baselineDir: 'data', proposalFile: PROPOSAL, completeness: true });
const area = (f: Files, id: string): Json => f.areas.areas.find((a: Json) => a.id === id);

describe('FR-CNT-02: the texts of the risk areas, stages, modules and the platform are signed from 5.4.0 on', () => {
  it('a version with the ninth record passes; without it, it is refused by name', () => {
    expect(check(copy())).toEqual([]);
    const said = check(copy(undefined, SIGNED.filter((b) => b !== BATCH)));
    expect(said).toEqual([expect.stringContaining(`sign-off ${BATCH}: no record`)]);
  });

  it('5.3.0 is complete with the eight records that it has', () => {
    expect((json(join(REAL, '5.3.0', 'signoffs.json')).records as Json[]).some((r) => r.batch === BATCH)).toBe(false);
    expect(check(join(REAL, '5.3.0'))).toEqual([]);
  });

  const EDITS: Array<[string, (f: Files) => void]> = [
    ...['description', 'context', 'introduced', 'exposed', 'mitigated'].map((k): [string, (f: Files) => void] => [`an area's ${k}`, (f) => { area(f, 'PP-03')[k] += ' More.'; }]),
    ["an area's principle", (f) => { area(f, 'PP-03').principle = area(f, 'PP-06').principle; }],
    ["a reference's citation", (f) => { f.areas.areas.find((a: Json) => a.references?.length > 0).references[0].citation += ' (2nd ed.)'; }],
    ["a reference's link", (f) => { f.areas.areas.flatMap((a: Json) => a.references ?? []).find((r: Json) => r.url).url += '?x=1'; }],
    ["a stage's description", (f) => { f.areas.stages['in-processing'].description += ' More.'; }],
    ["a module's title", (f) => { f.bank.stages['pre-processing'].modules[0].title += ' again'; }],
    ["a module's description", (f) => { f.bank.stages['pre-processing'].modules[0].description += ' More.'; }],
    ["a module's list of kinds of bias", (f) => { f.bank.stages['pre-processing'].modules[0].momentsOfBias[0] += ' again'; }],
    ["the platform's description", (f) => { f.config.description += ' More.'; }],
  ];
  it.each(EDITS)('%s changed after the signing is refused, and no other batch notices it', (_what, edit) => {
    const dir = copy();
    const before = load(dir);
    change(dir, edit);
    const after = load(dir);
    expect(SIGNED.filter((b) => signOffHash(signOffPayload(before, b)) !== signOffHash(signOffPayload(after, b)))).toEqual([BATCH]);
    expect(check(dir)).toContainEqual(expect.stringMatching(new RegExp(`sign-off ${BATCH}: sha256 of records\\[8\\] does not match the current texts`)));
  });

  it('every kind of value in the files is signed, except the ones named here', () => {
    const dir = copy();
    const raw = new Map(['assessmentAreas.json', 'questionBank.json', 'projectConfig.json', 'documentHelp.json', 'reasonCodes.json'].map((f) => [f, readFileSync(join(dir, f), 'utf8')]));
    const hashes = (over: string, text: string) => {
      const c = buildLoadedContent('5.4.0' as never, (f) => Buffer.from(f === over ? text : raw.get(f)!));
      return SIGNED.map((b) => signOffHash(signOffPayload(c, b))).join();
    };
    const base = hashes('', '');
    const signed = new Map<string, boolean>();
    for (const [file, text] of raw) {
      const doc: Json = JSON.parse(text);
      const walk = (node: Json, path: string): void => {
        for (const [k, v] of Object.entries(node)) {
          const at = `${path}.${Array.isArray(node) ? '*' : path.endsWith('optionGapMap') ? '<option>' : STAGES.includes(k as never) ? '<stage>' : k}`;
          if (v !== null && typeof v === 'object') { walk(v, at); continue; }
          if (typeof v !== 'string' || signed.has(at)) continue;
          node[k] = `${v} more`;
          // A change that the loader or a payload refuses cannot be served, so it needs no signature.
          try { signed.set(at, hashes(file, JSON.stringify(doc)) !== base); } catch { signed.set(at, true); }
          node[k] = v;
        }
      };
      walk(doc, file);
    }
    expect(signed.size).toBeGreaterThan(50);
    expect([...signed].filter(([, ok]) => !ok).map(([at]) => at).sort()).toEqual([
      // No page reads these.
      'assessmentAreas.json.meta.framework', 'assessmentAreas.json.meta.lastUpdated', 'assessmentAreas.json.meta.version',
      'assessmentAreas.json.stages.<stage>.color', 'assessmentAreas.json.stages.<stage>.icon', 'assessmentAreas.json.stages.<stage>.id',
      'projectConfig.json.institution', 'projectConfig.json.principlesSource', 'projectConfig.json.principlesSourceUrl',
      'projectConfig.json.projectName', 'projectConfig.json.version', 'questionBank.json.meta.version',
      'questionBank.json.stages.<stage>.modules.*.questions.*.optionGapMap.<option>.*.role',
      // An option must be a key of the question's optionGapMap (the content check), and `risk-mapping` signs those keys.
      'questionBank.json.stages.<stage>.modules.*.questions.*.options.*',
      // A kept question keeps its principle, and a new one has the approved proposal's (the content check). No page reads it.
      'questionBank.json.stages.<stage>.modules.*.questions.*.principle',
    ].sort());
  });

  it('the record lists the areas, stages, modules and the platform, and the sign-off script writes it', () => {
    const c = load(copy());
    const r = buildRecord(c, BATCH, { approver: 'Product owner, MAK-AI', at: '2026-12-29T09:00:00.000Z' });
    expect(r.items).toHaveLength(21 + 3 + 6 + 1);
    expect(r.items).toEqual(expect.arrayContaining(['area:PP-01', 'stage:post-processing', 'module:pre-problem', 'platform']));
    expect(r.sha256).toBe(signOffHash(signOffPayload(c, BATCH)));
  });

  it('content without these texts cannot be signed', () => {
    const c = load(copy());
    expect(() => signOffPayload({ ...c, descriptions: undefined }, BATCH)).toThrow('the content holds no descriptions of its stages and modules');
  });

  it('the rendered sheet names the batch and its hash', () => {
    const c = load(copy());
    expect(Object.values(renderTextTables(c, '5.4.0')).join('\n')).toContain(signOffHash(signOffPayload(c, BATCH)));
  });
});

describe('FR-CNT-01: a blank text is refused', () => {
  const questions = (f: Files): Json[] => Object.values(f.bank.stages as Json).flatMap((s: Json) => s.modules.flatMap((m: Json) => m.questions));
  const said = (edit: (f: Files) => void) => validateContentVersion(copy(edit), { baselineDir: 'data', proposalFile: PROPOSAL, completeness: false });
  it('a module title, a question, a help line, a stage and the platform each need words', () => {
    expect(said((f) => { f.bank.stages['pre-processing'].modules[0].title = '  '; })).toContainEqual(expect.stringContaining('module pre-problem: title is blank'));
    expect(said((f) => { questions(f)[0]!.text = ' '; })).toContainEqual(expect.stringMatching(/question \S+: text is blank/));
    expect(said((f) => { questions(f)[0]!.helpText = '\n'; })).toContainEqual(expect.stringMatching(/question \S+: helpText is blank/));
    expect(said((f) => { f.areas.stages['pre-processing'].description = ''; })).toContainEqual(expect.stringContaining('stage pre-processing: description is blank'));
    expect(said((f) => { f.config.description = ' '; })).toContainEqual(expect.stringContaining('projectConfig.json: description is blank'));
  });
});
