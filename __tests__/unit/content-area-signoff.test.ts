import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { buildLoadedContent } from '@/lib/content/loader';
import { signOffHash, signOffItems, signOffPayload } from '@/lib/content/signoffs';
import { checkBlankTexts, validateContentVersion } from '@/lib/content/validate';
import { hashFieldMaps } from '@/lib/content/fieldMapHash';
import { withFieldMaps } from '@/lib/documents/fieldMaps';
import { renderTextTables } from '@/scripts/content/render-tables';
import { buildRecord } from '@/scripts/content/sign-off';
import { STAGES } from '@/types/record';

/**
 * The batch `other-content`, which a version from 5.4.0 on needs signed: every text and setting that a page or a rule reads and
 * no other batch holds. Each case is a copy of content 5.3.0 under a later name, beside the published versions.
 */

type Json = Record<string, any>;   // eslint-disable-line @typescript-eslint/no-explicit-any -- the files are edited as plain JSON
const REAL = join(process.cwd(), 'data', 'content');
const PROPOSAL = join(process.cwd(), 'docs', 'content', 'question-set-5.3.0', 'proposal.json');
const EARLIER = ['5.0.0', '5.1.0', '5.2.0', '5.2.1', '5.3.0'];
const BATCH = 'other-content';
const SIGNED = [...STAGES, 'help-and-reason-codes', 'risk-mapping', ...STAGES.map((s) => `question-set:${s}` as const), BATCH] as const;
const roots: string[] = [];
afterAll(() => { for (const r of roots) rmSync(r, { recursive: true, force: true }); });
const json = (p: string): Json => JSON.parse(readFileSync(p, 'utf8'));
const write = (p: string, v: unknown) => writeFileSync(p, `${JSON.stringify(v, null, 2)}\n`);
const MAPS = join(process.cwd(), 'data', 'fieldmaps');
const load = (dir: string, semver = '5.4.0') => withFieldMaps(buildLoadedContent(semver as never, (f) => readFileSync(join(dir, f))), (t) => readFileSync(join(MAPS, `${t}.json`)));
type Files = { areas: Json; bank: Json; config: Json };
const FILE = { areas: 'assessmentAreas.json', bank: 'questionBank.json', config: 'projectConfig.json' } as const;

function copy(edit: (f: Files) => void = () => {}, batches: readonly string[] = SIGNED): string {
  const root = mkdtempSync(join(tmpdir(), 'cnt-areas-'));
  roots.push(root);
  for (const v of EARLIER) symlinkSync(join(REAL, v), join(root, v));
  write(join(root, 'index.json'), { running: '5.3.0', versions: [...EARLIER, '5.4.0'], fieldMaps: { '5.4.0': hashFieldMaps((t) => readFileSync(join(MAPS, `${t}.json`))) } });
  const dir = join(root, '5.4.0');
  cpSync(join(REAL, '5.3.0'), dir, { recursive: true });
  cpSync(MAPS, join(dir, 'fieldmaps'), { recursive: true });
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
/** The copies are content from before findings had types, under a number that asks for them (`TYPED_FINDINGS_FROM`); that is not what is tested here. */
const typesAside = (problems: string[]): string[] => problems.filter((p) => !/has no findingSentences|has no due point/.test(p));
const check = (dir: string) => typesAside(validateContentVersion(dir, { baselineDir: 'data', proposalFile: PROPOSAL, completeness: true }));
const question = (f: Files, id: string): Json => Object.values(f.bank.stages as Json).flatMap((s: Json) => s.modules.flatMap((m: Json) => m.questions)).find((q: Json) => q.id === id);
const area = (f: Files, id: string): Json => f.areas.areas.find((a: Json) => a.id === id);

describe('FR-CNT-02: what no other batch holds is signed from 5.4.0 on', () => {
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
    ['the table of the stages that apply', (f) => { f.config.stageApplicability.deployed.pop(); }],
    ['the whole table of the stages that apply', (f) => { delete f.config.stageApplicability; }],
    ["a question's kind and options", (f) => { Object.assign(question(f, 'Q-PP-08'), { type: 'checklist', options: ['An option nobody signed'] }); }],
    ["a question's options", (f) => { question(f, 'Q-PP-16').options.push('An option nobody signed'); }],
    ["a question's principle", (f) => { question(f, 'Q-PP-08').principle = question(f, 'Q-PP-14').principle; }],
    ["a question's module", (f) => { const [a, b] = f.bank.stages['in-processing'].modules; a.questions.push(b.questions.shift()); }],
    ['the order of the questions', (f) => { f.bank.stages['pre-processing'].modules[0].questions.reverse(); }],
    ['the order of the controls', (f) => { f.areas.controls.reverse(); }],
    ["a question's condition, taken out", (f) => { delete question(f, 'Q-PP-13').condition; }],
    ["a question's condition, added", (f) => { question(f, 'Q-PP-08').condition = { ...question(f, 'Q-PP-13').condition }; }],
  ];
  it.each(EDITS)('%s changed after the signing is refused, and no other batch notices it', (what, edit) => {
    const dir = copy();
    const before = load(dir);
    change(dir, edit);
    const after = load(dir);
    expect(SIGNED.filter((b) => signOffHash(signOffPayload(before, b)) !== signOffHash(signOffPayload(after, b)))).toEqual(what === 'the order of the questions' ? expect.arrayContaining([BATCH]) : [BATCH]);
    expect(check(dir)).toContainEqual(expect.stringMatching(new RegExp(`sign-off ${BATCH}: sha256 of records\\[8\\] does not match the current texts`)));
  });

  it('every kind of value in the files is signed, except the ones named here', () => {
    const dir = copy();
    const raw = new Map(['assessmentAreas.json', 'questionBank.json', 'projectConfig.json', 'documentHelp.json', 'reasonCodes.json'].map((f) => [f, readFileSync(join(dir, f), 'utf8')]));
    const { fieldMaps } = load(dir);
    const hashes = (over: string, text: string) => {
      const c = { ...buildLoadedContent('5.4.0' as never, (f) => Buffer.from(f === over ? text : raw.get(f)!)), fieldMaps };
      return SIGNED.map((b) => signOffHash(signOffPayload(c, b))).join();
    };
    const base = hashes('', '');
    const signed = new Map<string, 'signed' | 'unsigned' | 'refused'>();
    for (const [file, text] of raw) {
      const doc: Json = JSON.parse(text);
      const walk = (node: Json, path: string): void => {
        for (const [k, v] of Object.entries(node)) {
          const at = `${path}.${Array.isArray(node) ? '*' : path.endsWith('optionGapMap') ? '<option>' : STAGES.includes(k as never) ? '<stage>' : k}`;
          if (v !== null && typeof v === 'object') { walk(v, at); continue; }
          if (typeof v !== 'string' || signed.has(at)) continue;
          node[k] = `${v} more`;
          try { signed.set(at, hashes(file, JSON.stringify(doc)) !== base ? 'signed' : 'unsigned'); } catch { signed.set(at, 'refused'); }
          node[k] = v;
        }
      };
      walk(doc, file);
    }
    expect(signed.size).toBeGreaterThan(50);
    const having = (state: string) => [...signed].filter(([, x]) => x === state).map(([at]) => at).sort();
    // No page reads these.
    expect(having('unsigned')).toEqual([
      'assessmentAreas.json.meta.framework', 'assessmentAreas.json.meta.lastUpdated', 'assessmentAreas.json.meta.version',
      'assessmentAreas.json.stages.<stage>.color', 'assessmentAreas.json.stages.<stage>.icon', 'assessmentAreas.json.stages.<stage>.id',
      'projectConfig.json.institution', 'projectConfig.json.principlesSource', 'projectConfig.json.principlesSourceUrl',
      'projectConfig.json.projectName', 'projectConfig.json.version', 'questionBank.json.meta.version',
      'questionBank.json.stages.<stage>.modules.*.questions.*.optionGapMap.<option>.*.role',
    ].sort());
    // "<value> more" is no id, kind or stage, so the loader refuses it. The cases above change a kind, a condition and the table of
    // stages to another valid value; `risk-mapping` signs the ids of controls, and `help-and-reason-codes` a code's status.
    expect(having('refused')).toEqual([
      'assessmentAreas.json.areas.*.controls.*', 'assessmentAreas.json.controls.*.id',
      ...['concept', 'deployed', 'development', 'retired', 'testing'].map((at) => `projectConfig.json.stageApplicability.${at}.*`),
      ...['condition.questionId', 'condition.value', 'type'].map((f) => `questionBank.json.stages.<stage>.modules.*.questions.*.${f}`),
      'reasonCodes.json.codes.*.status',
    ]);
  });

  it('the record lists the areas, stages, modules and the platform, and the sign-off script writes it', () => {
    const c = load(copy());
    const r = buildRecord(c, BATCH, { approver: 'Product owner, MAK-AI', at: '2026-12-29T09:00:00.000Z' });
    expect(r.items).toHaveLength(21 + 3 + 6 + 67 + 2);
    expect(r.items).toEqual(expect.arrayContaining(['area:PP-01', 'stage:post-processing', 'module:pre-problem', 'question:Q-PP-08', 'platform', 'settings']));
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

describe('FR-CNT-01: a blank or missing text is refused', () => {
  const said = (edit: (f: Files) => void) => validateContentVersion(copy(edit), { baselineDir: 'data', proposalFile: PROPOSAL, completeness: false });
  const BLANK: Array<[string, (f: Files) => void]> = [
    ['module pre-problem: title', (f) => { f.bank.stages['pre-processing'].modules[0].title = '  '; }],
    ['question Q-PP-08: text', (f) => { question(f, 'Q-PP-08').text = ' '; }],
    ['question Q-PP-08: helpText', (f) => { question(f, 'Q-PP-08').helpText = '\n'; }],
    ['question Q-PP-08: whyAsked', (f) => { question(f, 'Q-PP-08').whyAsked = '\u200b'; }],
    ['question Q-PP-08: answerPrompts.partly', (f) => { question(f, 'Q-PP-08').answerPrompts.partly = ' '; }],
    ['question Q-PP-08: evidenceExamples.0', (f) => { question(f, 'Q-PP-08').evidenceExamples[0] = ''; }],
    ['risk area PP-03: context', (f) => { area(f, 'PP-03').context = ' '; }],
    ['control C-01: description', (f) => { f.areas.controls.find((c: Json) => c.id === 'C-01').description = '\t'; }],
    ['stage pre-processing: description', (f) => { f.areas.stages['pre-processing'].description = ''; }],
    ['projectConfig.json: description', (f) => { f.config.description = ' '; }],
  ];
  it.each(BLANK)('%s', (what, edit) => { expect(said(edit)).toContain(`5.4.0: ${what} is blank`); });

  it('a help line and a reason code need words too', () => {
    const c = load(copy());
    const say = (over: Json) => { const out: string[] = []; checkBlankTexts({ ...c, ...over } as never, (p) => out.push(p)); return out; };
    expect(say({})).toEqual([]);
    expect(say({ documentHelp: { ...c.documentHelp, data_card: ' ' } })).toEqual(['documentHelp.json: data_card is blank']);
    expect(say({ reasonCodes: c.reasonCodes.map((r, i) => (i === 0 ? { ...r, useWhen: '' } : r)) })).toEqual([`reason code ${c.reasonCodes[0]!.code}: useWhen is blank`]);
  });

  const MISSING: Array<[string, (f: Files) => void]> = [
    ['projectConfig.json has no description', (f) => { delete f.config.description; }],
    ['stage in-processing has no description', (f) => { delete f.areas.stages['in-processing'].description; }],
    ['stage post-processing has no label', (f) => { delete f.areas.stages; }],
    ['risk area PP-03: context is not a text', (f) => { delete area(f, 'PP-03').context; }],
    ['risk area PP-03: mitigated is not a text', (f) => { area(f, 'PP-03').mitigated = 7; }],
    ['risk area PP-01: references.0.relevance is not a text', (f) => { delete area(f, 'PP-01').references[0].relevance; }],
    ['module pre-problem has no description', (f) => { f.bank.stages['pre-processing'].modules[0].description = 7; }],
    ['module pre-problem: momentsOfBias is not a list of texts', (f) => { f.bank.stages['pre-processing'].modules[0].momentsOfBias = 'x'; }],
  ];
  it.each(MISSING)('from 5.4.0 on: %s', (what, edit) => { expect(said(edit)).toContain(`5.4.0: ${what}`); });
});
