import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { AREA_LINES_MAX, usesAreaFindings } from '@/lib/content/findingFields';
import { AREA_LINES_MAX as AREA_LINES_MAX_PARSER } from '@/lib/findings/validate';
import { buildLoadedContent } from '@/lib/content/loader';
import { signOffHash, signOffItems, signOffPayload, type SignOffBatch } from '@/lib/content/signoffs';
import { checkAreaLineCap, validateContentVersion } from '@/lib/content/validate';

/**
 * The findings release's content fields (design section 5): `primaryArea`, `tier`, `gapSentence` and `noControlCovers` on the
 * non-gate questions, the content check's rules for them, QC-02 amended (D-411, rulings T1-R1 to T1-R3), and the fixture
 * `0.0.3-fixture`. Production content 5.2.1 is the test base: each case works on a temporary copy relabelled 5.3.0.
 *
 * The 5.2.1 copy changes two questions before it takes the fields, because a primary area must lie in the question's own stage and
 * among its mapped areas, and in 5.2.1 two pre-processing questions map only to a post-processing area: Q-PP-07 (PO-05) gets PP-01
 * added to its `gaps` and Q-PP-08 (PO-07) gets PP-02. The edit is this copy's own; no committed file changes.
 */

const REAL = join(process.cwd(), 'data', 'content', '5.2.1');
const FIXTURES = join(process.cwd(), '__tests__', 'fixtures', 'content');
const PROPOSAL = join(process.cwd(), 'docs', 'content', 'question-set-5.2.1', 'proposal.json');
const BATCHES: readonly SignOffBatch[] = ['pre-processing', 'in-processing', 'post-processing', 'help-and-reason-codes',
  'question-set:pre-processing', 'question-set:in-processing', 'question-set:post-processing', 'risk-mapping'];
const AT = '2026-11-30T10:00:00.000Z';

type Json = Record<string, any>;   // eslint-disable-line @typescript-eslint/no-explicit-any -- the files are edited as plain JSON
const roots: string[] = [];
afterAll(() => { for (const r of roots) rmSync(r, { recursive: true, force: true }); });

const json = (p: string): Json => JSON.parse(readFileSync(p, 'utf8'));
const write = (p: string, v: unknown) => writeFileSync(p, JSON.stringify(v, null, 2) + '\n');
const questionsOf = (bank: Json): Json[] => Object.values(bank.stages as Json).flatMap((s: Json) => s.modules.flatMap((m: Json) => m.questions));
const areasOfQuestion = (q: Json): string[] => [...new Set<string>([...(q.gaps ?? []),
  ...Object.values((q.optionGapMap ?? {}) as Json).flatMap((es: unknown) => (es as Array<string | Json>).map((e) => (typeof e === 'string' ? e : e.area as string)))])];
const WORDS_15 = 'The team has not yet written down what it checks, who checks it and when.';

interface Copy { dir: string; bank: Json; areas: Json; qs: Json[] }

/** A copy of 5.2.1 named 5.3.0 whose non-gate questions carry the four fields; `edit` runs before anything is written. */
function areaCopy(edit: (c: Copy) => void = () => undefined, opts: { fields?: boolean; sign?: boolean } = {}): string {
  const { fields = true, sign = false } = opts;
  const root = mkdtempSync(join(tmpdir(), 'cnt-findings-'));
  roots.push(root);
  const dir = join(root, '5.3.0');
  cpSync(REAL, dir, { recursive: true });
  const index = json(join(REAL, '..', 'index.json'));
  write(join(root, 'index.json'), { running: '5.3.0', versions: [...index.versions, '5.3.0'] });
  const bank = json(join(dir, 'questionBank.json'));
  const areas = json(join(dir, 'assessmentAreas.json'));
  bank.meta.version = '5.3.0';
  areas.meta.version = '5.3.0';
  const qs = questionsOf(bank);
  const stageOfArea = new Map<string, string>(areas.areas.map((a: Json) => [a.id, a.stage]));
  const byId = new Map(qs.map((q) => [q.id, q]));
  byId.get('Q-PP-07')!.gaps.push('PP-01');
  byId.get('Q-PP-08')!.gaps.push('PP-02');
  if (fields) {
    for (const [stage, s] of Object.entries(bank.stages as Json)) {
      let n = 0;
      for (const q of (s as Json).modules.flatMap((m: Json) => m.questions as Json[])) {
        if (q.type === 'gate') continue;
        q.primaryArea = areasOfQuestion(q).filter((a) => stageOfArea.get(a) === stage).sort()[0];
        q.tier = n % 2 === 0 ? 'must-have' : 'good-practice';
        q.gapSentence = n === 0 ? WORDS_15 : `Fixture gap sentence for ${q.id}.`;
        n += 1;
      }
    }
  }
  edit({ dir, bank, areas, qs });
  write(join(dir, 'questionBank.json'), bank);
  write(join(dir, 'assessmentAreas.json'), areas);
  if (sign) signAll(dir);
  return dir;
}

/** Signs every batch, risk-mapping included, with the repo's own payload and hash functions. */
function signAll(dir: string): void {
  const c = buildLoadedContent(basename(dir), (f) => readFileSync(join(dir, f)));
  write(join(dir, 'signoffs.json'), { records: BATCHES.map((batch) => {
    const p = signOffPayload(c, batch);
    return { batch, approver: 'Product owner, MAK-AI', at: AT, sha256: signOffHash(p), items: signOffItems(p) };
  }) });
}

const check = (dir: string, completeness = false): string[] => validateContentVersion(dir, { baselineDir: 'data', proposalFile: PROPOSAL, completeness });
const mutate = (dir: string, file: string, edit: (v: Json) => void): void => { const v = json(join(dir, file)); edit(v); write(join(dir, file), v); };
const question = (dir: string, id: string, edit: (q: Json) => void): void => mutate(dir, 'questionBank.json', (bank) => edit(questionsOf(bank).find((q) => q.id === id)!));

describe('findings fields in the content check', () => {
  it('the 5.2.1 test base, relabelled 5.3.0 with the four fields, passes the check without and with completeness', () => {
    expect(check(areaCopy())).toEqual([]);
    expect(check(areaCopy(() => undefined, { sign: true }), true)).toEqual([]);
  });

  it('refuses a primaryArea from another stage', () => {
    const dir = areaCopy(({ qs }) => { qs.find((q) => q.id === 'Q-PP-07')!.primaryArea = 'PO-05'; });
    expect(check(dir).join('\n')).toMatch(/question Q-PP-07: primaryArea "PO-05" is not in its own stage/);
  });

  it('refuses a primaryArea outside the question\'s areas', () => {
    const dir = areaCopy(({ qs }) => {
      const q = qs.find((x) => x.id === 'Q-PP-01')!;
      q.primaryArea = ['PP-01', 'PP-02', 'PP-03', 'PP-04', 'PP-05', 'PP-06', 'PP-07'].find((a) => !areasOfQuestion(q).includes(a));
    });
    expect(check(dir).join('\n')).toMatch(/question Q-PP-01: primaryArea "PP-\d+" is not one of the areas it maps to/);
  });

  it('refuses a primaryArea that is not a risk area', () => {
    const dir = areaCopy(({ qs }) => { qs.find((q) => q.id === 'Q-PP-01')!.primaryArea = 'XX-99'; });
    expect(check(dir).join('\n')).toMatch(/question Q-PP-01: primaryArea "XX-99" is not a risk area/);
  });

  it('requires tier and gapSentence on every non-gate question from 5.3.0', () => {
    const noTier = check(areaCopy(({ qs }) => { delete qs.find((q) => q.id === 'Q-IP-01')!.tier; })).join('\n');
    expect(noTier).toMatch(/question Q-IP-01: tier is missing/);
    const noSentence = check(areaCopy(({ qs }) => { delete qs.find((q) => q.id === 'Q-IP-01')!.gapSentence; })).join('\n');
    expect(noSentence).toMatch(/question Q-IP-01: gapSentence is missing/);
  });

  it('refuses a tier that is not must-have or good-practice', () => {
    const dir = areaCopy(({ qs }) => { qs.find((q) => q.id === 'Q-IP-01')!.tier = 'nice-to-have'; });
    expect(check(dir).join('\n')).toMatch(/question Q-IP-01: tier "nice-to-have" is not must-have or good-practice/);
  });

  it('refuses a gate that carries a finding field', () => {
    const dir = areaCopy(({ qs }) => { qs.find((q) => q.type === 'gate')!.tier = 'must-have'; });
    expect(check(dir).join('\n')).toMatch(/question Q-PP-GATE-SENSITIVE: a gate carries no primaryArea, tier, gapSentence or noControlCovers/);
  });

  it('refuses noControlCovers when it is not true', () => {
    const dir = areaCopy(({ qs }) => { qs.find((q) => q.id === 'Q-IP-01')!.noControlCovers = false; });
    expect(check(dir).join('\n')).toMatch(/question Q-IP-01: noControlCovers is not true \(leave it out\)/);
  });

  it('does not require them before 5.3.0: 5.2.1 unchanged passes', () => {
    expect(validateContentVersion(REAL, { baselineDir: 'data', proposalFile: PROPOSAL, completeness: true })).toEqual([]);
  });

  it('refuses tier, gapSentence and noControlCovers on a version with no primaryArea', () => {
    const dir = areaCopy(({ qs }) => { for (const q of qs) delete q.primaryArea; });
    // every question still carries tier and gapSentence; with no primaryArea the version does not use area findings, and from 5.3.0 it must
    const problems = check(dir).join('\n');
    expect(problems).toMatch(/question Q-IP-01: tier is present without a primaryArea/);
    expect(problems).toMatch(/from 5\.3\.0 a version must use area findings/);
  });

  it('refuses a version from 5.3.0 with no finding fields at all', () => {
    const problems = check(areaCopy(() => undefined, { fields: false })).join('\n');
    expect(problems).toMatch(/5\.3\.0: from 5\.3\.0 a version must use area findings \(primaryArea on every non-gate question\)/);
  });

  it('refuses a gapSentence over 15 words, and one of more than one sentence', () => {
    const long = check(areaCopy(({ qs }) => { qs.find((q) => q.id === 'Q-IP-01')!.gapSentence = `${WORDS_15.slice(0, -1)} again.`; })).join('\n');
    expect(long).toMatch(/question Q-IP-01: gapSentence has 16 words; at most 15 allowed/);
    const two = check(areaCopy(({ qs }) => { qs.find((q) => q.id === 'Q-IP-01')!.gapSentence = 'No one checks it. Nobody signs it.'; })).join('\n');
    expect(two).toMatch(/question Q-IP-01: gapSentence has 2 sentences; exactly 1 required/);
    const none = check(areaCopy(({ qs }) => { qs.find((q) => q.id === 'Q-IP-01')!.gapSentence = 'No one checks it'; })).join('\n');
    expect(none).toMatch(/question Q-IP-01: gapSentence has 0 sentences; exactly 1 required/);
  });

  it('accepts a gapSentence of exactly 15 words', () => {
    expect(WORDS_15.split(/\s+/)).toHaveLength(15);
    expect(check(areaCopy(({ qs }) => { qs.find((q) => q.id === 'Q-IP-01')!.gapSentence = WORDS_15; }))).toEqual([]);
  });

  it('refuses a version where only some non-gate questions carry primaryArea', () => {
    const dir = areaCopy(({ qs }) => { delete qs.find((q) => q.id === 'Q-IP-01')!.primaryArea; });
    expect(check(dir).join('\n')).toMatch(/question Q-IP-01: primaryArea is missing; some non-gate questions carry it, so all must/);
  });

  it('allows a control no area lists from 5.3.0 while the catalogue stays at 28', () => {
    const unlisted = areaCopy(({ areas }) => { for (const a of areas.areas) a.controls = (a.controls ?? []).filter((c: string) => c !== 'C-01'); });
    expect(check(unlisted)).toEqual([]);
    const dropped = areaCopy(({ areas }) => {
      areas.controls = areas.controls.filter((c: Json) => c.id !== 'C-01');
      for (const a of areas.areas) a.controls = (a.controls ?? []).filter((c: string) => c !== 'C-01');
    });
    expect(check(dropped).join('\n')).toMatch(/has 27 controls; 28 required/);
  });

  it('keeps the reach rule for a version that does not use area findings', () => {
    const dir = join(mkdtempSync(join(tmpdir(), 'cnt-findings-')), '5.2.1');
    roots.push(join(dir, '..'));
    cpSync(REAL, dir, { recursive: true });
    mutate(dir, 'assessmentAreas.json', (areas) => { for (const a of areas.areas) a.controls = (a.controls ?? []).filter((c: string) => c !== 'C-01'); });
    expect(validateContentVersion(dir, { baselineDir: 'data', proposalFile: PROPOSAL, completeness: false }).join('\n')).toMatch(/control C-01: no question reaches it/);
  });

  // Task 4 re-review M-c: lockAreasForDecisionSave reads the dependents' lines in the gate's own stage, so a dependent in another stage
  // would take no key; the content check refuses it.
  it('refuses a question conditioned on a gate of another stage', () => {
    const dir = areaCopy(({ bank }) => {
      const pp = (bank.stages['pre-processing'].modules as Json[]);
      const from = pp.find((m) => (m.questions as Json[]).some((q) => q.condition !== undefined))!;
      const moved = (from.questions as Json[]).find((q) => q.condition !== undefined)!;
      from.questions = (from.questions as Json[]).filter((q) => q !== moved);
      (bank.stages['in-processing'].modules as Json[])[0].questions.push(moved);
    });
    expect(check(dir).join('\n')).toMatch(/question Q-PP-1[34]: its condition names Q-PP-GATE-SENSITIVE, a gate of another stage/);
  });

  it('accepts the 5.3.0 test copy, whose conditioned questions share the gate stage', () => {
    expect(check(areaCopy()).join('\n')).not.toMatch(/a gate of another stage/);
  });
});

describe('QC-02 amended (D-411): the signed risk-mapping record replaces the 4.0.0 pair comparison', () => {
  /** Adds a control to an area's list: a changed (area, control) pair. */
  const addPair = (areas: Json): void => {
    const a = areas.areas.find((x: Json) => x.id === 'PP-01');
    a.controls = [...a.controls, areas.controls.map((c: Json) => c.id).find((id: string) => !a.controls.includes(id))];
  };

  it('a changed (area, control) pair is accepted without the 4.0.0 baseline when the version uses area findings', () => {
    expect(check(areaCopy(({ areas }) => addPair(areas)))).toEqual([]);
  });

  it('a risk-mapping record whose hash no longer matches the mapping is refused under completeness', () => {
    const dir = areaCopy(() => undefined, { sign: true });
    expect(check(dir, true)).toEqual([]);
    mutate(dir, 'assessmentAreas.json', addPair);
    expect(check(dir, true).join('\n')).toMatch(/sign-off risk-mapping: sha256 of records\[7\] does not match the current texts/);
  });

  it('a changed question-to-area mapping also leaves the record unmatched', () => {
    const dir = areaCopy(() => undefined, { sign: true });
    question(dir, 'Q-PP-01', (q) => { q.gaps = [...q.gaps, 'PP-07']; });
    expect(check(dir, true).join('\n')).toMatch(/sign-off risk-mapping: sha256 of records\[7\] does not match the current texts/);
  });

  it('completeness requires the risk-mapping record whatever controlSuggestionsApproved says', () => {
    const dir = areaCopy(() => undefined, { sign: true });
    mutate(dir, 'signoffs.json', (s) => { s.records = s.records.filter((r: Json) => r.batch !== 'risk-mapping'); });
    expect(json(join(dir, 'projectConfig.json')).controlSuggestionsApproved).toBeUndefined();
    expect(check(dir, true).join('\n')).toMatch(/sign-off risk-mapping: no record/);
  });

  it('without completeness, a version that uses area findings needs no record and nothing about pairs is checked', () => {
    const dir = areaCopy(({ areas }) => addPair(areas));
    expect(json(join(dir, 'signoffs.json')).records.some((r: Json) => r.batch === 'risk-mapping')).toBe(false);
    expect(check(dir)).toEqual([]);
  });

  it('before 5.3.0 the 4.0.0 pair comparison is unchanged: a changed pair in a version with no primaryArea is refused', () => {
    const dir = join(mkdtempSync(join(tmpdir(), 'cnt-findings-')), '0.0.2-fixture');
    roots.push(join(dir, '..'));
    cpSync(join(FIXTURES, '0.0.2-fixture'), dir, { recursive: true });
    mutate(dir, 'assessmentAreas.json', addPair);
    const problems = validateContentVersion(dir, { baselineDir: 'data', proposalFile: null, completeness: false }).join('\n');
    expect(problems).toMatch(/\(risk area, control\) pairs differ from the 4\.0\.0 pairs of Q-PP-01 .*\(QC-02\)/);
  });
});

describe('usesAreaFindings (ruling PR-1)', () => {
  const load = (path: string, semver: string) => buildLoadedContent(semver, (f) => readFileSync(join(path, f)));

  it('is false for 5.2.1 and 0.0.1-fixture, true for 0.0.3-fixture', () => {
    expect(usesAreaFindings(load(REAL, '5.2.1'))).toBe(false);
    expect(usesAreaFindings(load(join(FIXTURES, '0.0.1-fixture'), '0.0.1-fixture'))).toBe(false);
    expect(usesAreaFindings(load(join(FIXTURES, '0.0.3-fixture'), '0.0.3-fixture'))).toBe(true);
  });

  it('is true for the 5.3.0 test copy and false once the fields are gone', () => {
    const withFields = areaCopy();
    const without = areaCopy(() => undefined, { fields: false });
    expect(usesAreaFindings(load(withFields, '5.3.0'))).toBe(true);
    expect(usesAreaFindings(load(without, '5.3.0'))).toBe(false);
  });
});

describe('the fixture 0.0.3-fixture', () => {
  const dir = join(FIXTURES, '0.0.3-fixture');
  const load = () => buildLoadedContent('0.0.3-fixture', (f) => readFileSync(join(dir, f)));
  const nonGate = () => [...load().questions.values()].filter((q) => q.type !== 'gate');

  it('passes the content check without completeness', () => {
    expect(validateContentVersion(dir, { baselineDir: 'data', proposalFile: null, completeness: false })).toEqual([]);
  });

  it('carries the fields on every non-gate question, 15-word gap sentences on two, one noControlCovers and both tiers', () => {
    const qs = nonGate();
    expect(qs.length).toBeGreaterThan(0);
    for (const q of qs) {
      expect(q.primaryArea, q.id).toBeTypeOf('string');
      expect(['must-have', 'good-practice'], q.id).toContain(q.tier);
      expect(q.gapSentence, q.id).toBeTypeOf('string');
    }
    expect(qs.filter((q) => q.gapSentence!.split(/\s+/).length === 15).length).toBeGreaterThanOrEqual(2);
    expect(qs.filter((q) => q.noControlCovers === true)).toHaveLength(1);
    expect(new Set(qs.map((q) => q.tier))).toEqual(new Set(['must-have', 'good-practice']));
    expect(load().questions.get('Q-PP-GATE-SENSITIVE')!.primaryArea).toBeUndefined();
  });

  it('holds a checklist whose options sit in two areas of its own stage', () => {
    const c = load();
    const two = [...c.questions.values()].filter((q) => q.type === 'checklist' && new Set(Object.values(q.optionGapMap ?? {}).flat().map((e) => (typeof e === 'string' ? e : e.area))
      .filter((a) => c.areas.get(a)?.stage === q.stage)).size >= 2);
    expect(two.length).toBeGreaterThan(0);
  });

  it('has the G7 table and the control switch', () => {
    const c = load();
    expect(c.controlSuggestionsApproved).toBe(true);
    expect(c.stageApplicability).toEqual({
      concept: ['pre-processing'],
      development: ['pre-processing', 'in-processing'],
      testing: ['pre-processing', 'in-processing', 'post-processing'],
      deployed: ['pre-processing', 'in-processing', 'post-processing'],
      retired: ['pre-processing', 'in-processing', 'post-processing'],
    });
  });

  it('its risk-mapping record is the one the repo\'s own functions compute for its content (T1-R5)', () => {
    const c = load();
    const records = json(join(dir, 'signoffs.json')).records as Json[];
    expect(records.map((r) => r.batch)).toEqual(['risk-mapping']);
    const payload = signOffPayload(c, 'risk-mapping');
    expect(records[0].sha256).toBe(signOffHash(payload));
    expect(records[0].items).toEqual(signOffItems(payload));
    expect(records[0].approver).toBe('Product owner, MAK-AI');
  });
});

describe('no area is the primary area of more than AREA_LINES_MAX non-gate questions (Task 4 ts M1 = sfh M3)', () => {
  const q = (id: string, primaryArea?: string, type = 'likert-5') => ({ id, type, primaryArea }) as unknown as Parameters<typeof checkAreaLineCap>[0][number];
  it('refuses an area holding one question more than route 11 can name in a close, and accepts the cap itself', () => {
    const at = (n: number) => Array.from({ length: n }, (_, i) => q(`Q-PP-${i}`, 'PP-02'));
    const said: string[] = [];
    checkAreaLineCap([...at(AREA_LINES_MAX + 1), q('Q-GATE', undefined, 'gate')], (m) => said.push(m));
    expect(said).toEqual([`area PP-02 is the primary area of ${AREA_LINES_MAX + 1} questions; at most ${AREA_LINES_MAX} allowed (route 11 names each line in a close)`]);
    const none: string[] = [];
    checkAreaLineCap(at(AREA_LINES_MAX), (m) => none.push(m));
    expect(none).toEqual([]);
  });

  it('route 11\'s parser takes its cap from the same constant', () => {
    expect(AREA_LINES_MAX_PARSER).toBe(AREA_LINES_MAX);
  });
});
