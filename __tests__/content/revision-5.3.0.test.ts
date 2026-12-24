/**
 * Content 5.3.0 (the findings release) is 5.2.1 with the four finding fields on every non-gate question (`primaryArea`, `tier`,
 * `gapSentence`, and `noControlCovers` where no control covers the question), the owner's area and control lists, and
 * `controlSuggestionsApproved` in `projectConfig.json`. The owner signed all eight batches,
 * `risk-mapping` among them (`data/content/5.3.0/signoffs.json`), and 5.3.0 is the running version.
 *
 * The question words are 5.2.1's, unchanged: this release adds fields, it rewords nothing. So every question lists 5.2.1 in
 * `practiceSameAs`, and an answer saved under 5.2.1 shows no "good practice changed" marker (content-5-3-0-switch.test.ts).
 */
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';

import { usesAreaFindings } from '@/lib/content/findingFields';
import { loadContent } from '@/lib/content/loader';
import { controlSuggestionsOn } from '@/lib/content/suggestions';
import { validateContentVersion } from '@/lib/content/validate';
import { STAGES } from '@/types/record';

// loadContent reads the real bundle (data/content), not the fixture one the test setup points it at.
vi.unmock('@/lib/content/root');

const OLD = 'data/content/5.2.1';
const NEW = 'data/content/5.3.0';
const PROPOSAL_FILE = 'docs/content/question-set-5.3.0/proposal.json';
const GATE = 'Q-PP-GATE-SENSITIVE';
/** The fields a question's words are made of; 5.3.0 changes none of them. */
const WORDS = ['text', 'expectedPractice', 'whyAsked', 'helpText', 'example', 'reasonPrompt', 'answerLabels', 'answerPrompts', 'evidenceExamples', 'options', 'type', 'principle', 'condition'] as const;

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- the files are read as plain JSON
const read = (dir: string, file: string): Json => JSON.parse(readFileSync(join(dir, file), 'utf8'));
const questionsOf = (bank: Json): Json[] => Object.values(bank.stages as Json).flatMap((s: Json) => s.modules.flatMap((m: Json) => m.questions));

const roots: string[] = [];
afterAll(() => { for (const r of roots) rmSync(r, { recursive: true, force: true }); });

const problems = (dir = NEW): string[] =>
  validateContentVersion(dir, { baselineDir: 'data', proposalFile: PROPOSAL_FILE, completeness: true });

describe('content 5.3.0, signed and running', () => {
  // 25 Dec 2026: the list begins with 5.0.0 to 5.3.0 in that order; a later draft may follow (5.4.0 is listed unsigned while
  // 5.3.0 still runs).
  it('index.json begins with 5.0.0 to 5.3.0 in order, and 5.3.0 runs', () => {
    const index = JSON.parse(readFileSync('data/content/index.json', 'utf8')) as { running: string; versions: string[] };
    expect(index.running).toBe('5.3.0');
    expect(index.versions.slice(0, 5)).toEqual(['5.0.0', '5.1.0', '5.2.0', '5.2.1', '5.3.0']);
  });

  it("holds the owner's eight sign-offs, risk-mapping among them", () => {
    // All eight were signed on 1 Dec 2026 at 10:32 EAT. Each hash is rechecked by the content check.
    const records = read(NEW, 'signoffs.json').records as Json[];
    expect(records.map((r) => r.batch)).toEqual([...STAGES, 'help-and-reason-codes', 'risk-mapping', ...STAGES.map((s) => `question-set:${s}`)]);
    for (const r of records) expect([r.approver, r.at], r.batch).toEqual(['Product owner, MAK-AI', '2026-12-01T10:32:00+03:00']);
  });

  it('the proposal says approved', () => {
    expect(JSON.parse(readFileSync(PROPOSAL_FILE, 'utf8')).status).toBe('approved');
  });

  it('projectConfig.json turns the control suggestions on, and the loaded content says so (F4, F13)', () => {
    expect(read(NEW, 'projectConfig.json').controlSuggestionsApproved).toBe(true);
    expect(controlSuggestionsOn(loadContent('5.3.0'))).toBe(true);
  });

  it('5.3.0 uses area findings and 5.2.1 does not (ruling PR-1)', () => {
    expect(usesAreaFindings(loadContent('5.3.0'))).toBe(true);
    expect(usesAreaFindings(loadContent('5.2.1'))).toBe(false);
  });

  it('the content check, completeness on, finds no problem', () => {
    expect(problems()).toEqual([]);
  });

  it('the content check requires the risk-mapping record: a copy without it is refused by name', () => {
    const root = mkdtempSync(join(tmpdir(), 'rev-5-3-0-'));
    roots.push(root);
    const dir = join(root, '5.3.0');
    cpSync(NEW, dir, { recursive: true });
    writeFileSync(join(root, 'index.json'), readFileSync('data/content/index.json'));
    const s = read(dir, 'signoffs.json');
    s.records = (s.records as Json[]).filter((r) => r.batch !== 'risk-mapping');
    writeFileSync(join(dir, 'signoffs.json'), JSON.stringify(s, null, 2) + '\n');
    expect(problems(dir).join('\n')).toMatch(/sign-off risk-mapping: no record/);
  });

  it("changes no question's words from 5.2.1, and every question lists 5.2.1 in practiceSameAs", () => {
    const was = new Map(questionsOf(read(OLD, 'questionBank.json')).map((q) => [q.id, q]));
    const now = questionsOf(read(NEW, 'questionBank.json'));
    expect(now.map((q) => q.id)).toEqual([...was.keys()]);
    for (const q of now) {
      for (const k of WORDS) expect(q[k], `${q.id} ${k}`).toEqual(was.get(q.id)![k]);
      expect(q.practiceSameAs, q.id).toEqual([...was.get(q.id)!.practiceSameAs, '5.2.1']);
    }
    expect(read(NEW, 'reasonCodes.json')).toEqual(read(OLD, 'reasonCodes.json'));
    expect(read(NEW, 'documentHelp.json')).toEqual(read(OLD, 'documentHelp.json'));
  });

  it('every non-gate question carries a primary area, a tier and a gap sentence; the gate carries none', () => {
    for (const q of questionsOf(read(NEW, 'questionBank.json'))) {
      if (q.id === GATE) {
        expect([q.primaryArea, q.tier, q.gapSentence], q.id).toEqual([undefined, undefined, undefined]);
        continue;
      }
      expect(q.primaryArea, `${q.id} primaryArea`).toMatch(/^(PP|IP|PO)-\d{2}$/);
      expect(['must-have', 'good-practice'], `${q.id} tier`).toContain(q.tier);
      expect(q.gapSentence, `${q.id} gapSentence`).toBeTypeOf('string');
    }
  });
});
