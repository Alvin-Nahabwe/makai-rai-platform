import { createHash } from 'node:crypto';
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { buildLoadedContent } from '@/lib/content/loader';
import { signOffHash, signOffItems, signOffPayload, type SignOffBatch } from '@/lib/content/signoffs';
import type { LoadedQuestion } from '@/types/content';
import { approvedPracticeSameAs, checkWordingFields, validateContentVersion } from '@/lib/content/validate';

/**
 * Per-question wording (content 5.2.0): `answerLabels` and `answerPrompts` on every non-gate question, `reasonPrompt` on
 * the gate only (plan decision D1). Every case edits a temporary copy of the 0.0.2 fixture, so the committed fixture is untouched.
 */

const FIXTURES = join(process.cwd(), '__tests__', 'fixtures', 'content');
const BATCHES: readonly SignOffBatch[] = ['pre-processing', 'in-processing', 'post-processing', 'help-and-reason-codes',
  'question-set:pre-processing', 'question-set:in-processing', 'question-set:post-processing'];
const GATE = 'Q-PP-GATE-SENSITIVE';
const KEYS = ['done', 'partly', 'not_yet', 'not_applicable'] as const;

type Json = Record<string, any>;   // eslint-disable-line @typescript-eslint/no-explicit-any -- the files are edited as plain JSON
const roots: string[] = [];
afterAll(() => { for (const r of roots) rmSync(r, { recursive: true, force: true }); });

const json = (p: string): Json => JSON.parse(readFileSync(p, 'utf8'));
const write = (p: string, v: unknown) => writeFileSync(p, JSON.stringify(v, null, 2) + '\n');
const questionsOf = (bank: Json): Json[] => Object.values(bank.stages as Json).flatMap((s: Json) => s.modules.flatMap((m: Json) => m.questions));

const LABELS = { done: 'Yes', partly: 'In part', not_yet: 'Not yet', not_applicable: 'Does not apply' };
const PROMPTS = { done: 'Say what you did and where it is kept.', partly: 'Say what is done and what is left.',
  not_yet: 'Say what stops you and who will start it.', not_applicable: 'Say why this does not apply to your project.' };

/**
 * A complete, signed copy of the fixture whose non-gate questions carry labels and prompts and no reasonPrompt; `edit` changes it before
 * signing. It is named `semver` (default 5.2.1, a version that words its answers per question, ruling P91), its files' `meta.version` too.
 */
function wordedCopy(edit: (qs: Json[]) => void = () => undefined, semver = '5.2.1'): string {
  const dir = join(mkdtempSync(join(tmpdir(), 'cnt-wording-')), semver);
  roots.push(join(dir, '..'));
  cpSync(join(FIXTURES, '0.0.2-fixture'), dir, { recursive: true });
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.json'))) {
    const v = json(join(dir, f));
    if (v !== null && typeof v === 'object' && !Array.isArray(v) && typeof v.meta === 'object' && v.meta !== null && 'version' in v.meta) {
      v.meta.version = semver;
      write(join(dir, f), v);
    }
  }
  const bank = json(join(dir, 'questionBank.json'));
  const qs = questionsOf(bank);
  const base = new Map(questionsOf(json('data/questionBank.json')).map((q) => [q.id, q.text as string]));
  for (const q of qs) {
    if (q.id.includes('-EXTRA-') && /^When /.test(q.helpText ?? '')) q.helpText = 'Guidance for every team that answers this question.';
    // The fixture rewords three stems; with no proposal the check wants the 4.0.0 ones.
    if (base.has(q.id)) q.text = base.get(q.id)!;
    if (q.id === GATE) continue;
    q.answerLabels = { ...LABELS };
    q.answerPrompts = { ...PROMPTS };
    delete q.reasonPrompt;
  }
  edit(qs);
  write(join(dir, 'questionBank.json'), bank);
  const areasPath = join(dir, 'assessmentAreas.json');
  const areas = json(areasPath);
  for (const a of areas.areas) for (const r of a.references ?? []) if (typeof r.url === 'string') r.url = r.url.replace(/^http:/, 'https:');
  write(areasPath, areas);
  const c = buildLoadedContent(basename(dir), (f) => readFileSync(join(dir, f)));
  write(join(dir, 'signoffs.json'), { records: BATCHES.map((batch) => {
    const p = signOffPayload(c, batch);
    return { batch, approver: 'Owner', at: '2026-10-31T10:00:00.000Z', sha256: signOffHash(p), items: signOffItems(p) };
  }) });
  return dir;
}
const problemsOf = (dir: string) => validateContentVersion(dir, { baselineDir: 'data', proposalFile: null, completeness: true });
const firstNonGate = (qs: Json[]): Json => qs.find((q) => q.id !== GATE)!;

describe('wording fields', () => {
  it('wording fields: a version with answerLabels on every non-gate question and reasonPrompt only on the gate passes', () => {
    expect(problemsOf(wordedCopy())).toEqual([]);
  });

  it('wording fields: a non-gate question with answerLabels but no answerPrompts fails', () => {
    const dir = wordedCopy((qs) => { delete firstNonGate(qs).answerPrompts; });
    expect(problemsOf(dir).join('\n')).toMatch(/question Q-[A-Z-0-9]+: answerPrompts is missing/);
  });

  it('wording fields: two equal labels on one question fail', () => {
    const dir = wordedCopy((qs) => { firstNonGate(qs).answerLabels.partly = 'Yes'; });
    expect(problemsOf(dir).join('\n')).toMatch(/answerLabels: "Yes" is used twice/);
  });

  it('wording fields: a 41-character label and a 201-character prompt fail', () => {
    const dir = wordedCopy((qs) => {
      const q = firstNonGate(qs);
      q.answerLabels.done = 'x'.repeat(41);
      q.answerPrompts.partly = 'x'.repeat(201);
    });
    const p = problemsOf(dir).join('\n');
    expect(p).toMatch(/answerLabels\.done has 41 characters; 1 to 40 required/);
    expect(p).toMatch(/answerPrompts\.partly has 201 characters; 1 to 200 required/);
  });

  it('wording fields: a three-sentence prompt fails', () => {
    const dir = wordedCopy((qs) => { firstNonGate(qs).answerPrompts.not_yet = 'Say what stops you. Name who starts it. Give a date.'; });
    expect(problemsOf(dir).join('\n')).toMatch(/answerPrompts\.not_yet has 3 sentences; at most 2 allowed/);
  });

  it('wording fields: a gate with answerLabels fails, and a gate without reasonPrompt fails', () => {
    const withLabels = wordedCopy((qs) => { qs.find((q) => q.id === GATE)!.answerLabels = { ...LABELS }; });
    expect(problemsOf(withLabels).join('\n')).toMatch(new RegExp(`question ${GATE}: .*answerLabels`));
    const noReason = wordedCopy((qs) => { delete qs.find((q) => q.id === GATE)!.reasonPrompt; });
    expect(problemsOf(noReason).join('\n')).toMatch(new RegExp(`question ${GATE}: reasonPrompt`));
  });

  it('wording fields: the four keys and no others are required on a label set', () => {
    const dir = wordedCopy((qs) => { delete firstNonGate(qs).answerLabels.not_applicable; });
    expect(problemsOf(dir).join('\n')).toMatch(/answerLabels\.not_applicable is missing/);
    expect(KEYS).toHaveLength(4);
  });
});

/** practiceSameAs names only released versions earlier than the one under check (security review L-1, I-3). */
describe('practiceSameAs', () => {
  const problemsFor = (practiceSameAs: unknown, semver = '5.2.0', listed: readonly string[] = ['5.0.0', '5.1.0', '5.2.0']): string[] => {
    const out: string[] = [];
    checkWordingFields({ id: 'Q-X-01', type: 'single', practiceSameAs } as unknown as LoadedQuestion, false, (p) => out.push(p), { semver, listed });
    return out;
  };

  it('practiceSameAs: a listed, earlier version passes, and so does an empty list', () => {
    expect(problemsFor(['5.0.0', '5.1.0'])).toEqual([]);
    expect(problemsFor(['5.1.0'])).toEqual([]);
    expect(problemsFor([])).toEqual([]);
  });

  it('practiceSameAs: a version index.json does not list fails', () => {
    expect(problemsFor(['5.0.1']).join('\n')).toMatch(/question Q-X-01: practiceSameAs "5\.0\.1" is not a version listed in index\.json/);
  });

  it('practiceSameAs: the version itself and a later version fail', () => {
    expect(problemsFor(['5.2.0']).join('\n')).toMatch(/practiceSameAs "5\.2\.0" is not earlier than 5\.2\.0/);
    expect(problemsFor(['5.1.0'], '5.0.0').join('\n')).toMatch(/practiceSameAs "5\.1\.0" is not earlier than 5\.0\.0/);
    expect(problemsFor(['5.10.0'], '5.9.0', ['5.9.0', '5.10.0']).join('\n')).toMatch(/not earlier than 5\.9\.0/);
  });

  /** The index.json that sits beside a release's version directories; a temporary copy has none until a case writes one. */
  const withIndex = (dir: string): string => {
    write(join(dir, '..', 'index.json'), { running: '5.2.0', versions: ['5.0.0', '5.1.0', '5.2.0', '5.2.1', '5.3.0'] });
    return dir;
  };

  it('practiceSameAs: through validateContentVersion, an unknown and a later version are refused', () => {
    const unknown = withIndex(wordedCopy((qs) => { firstNonGate(qs).practiceSameAs = ['9.9.9']; }));
    expect(problemsOf(unknown).join('\n')).toMatch(/practiceSameAs "9\.9\.9" is not a version listed in index\.json/);
    // 5.3.0 is listed beside the version but is later than the copy under check (5.2.1).
    const later = withIndex(wordedCopy((qs) => { firstNonGate(qs).practiceSameAs = ['5.3.0']; }));
    expect(problemsOf(later).join('\n')).toMatch(/practiceSameAs "5\.3\.0" is not earlier than 5\.2\.1/);
  });

  it('practiceSameAs: an index.json that is not beside the version is one problem, not a pass', () => {
    const dir = wordedCopy((qs) => { firstNonGate(qs).practiceSameAs = ['5.0.0']; });
    expect(problemsOf(dir).join('\n')).toMatch(/index\.json cannot be read, so practiceSameAs cannot be checked/);
  });

  it('M-7: an unreadable or malformed index.json is one problem, not one more for every practiceSameAs entry', () => {
    const twoQuestions = (qs: Json[]) => { for (const q of qs.filter((x) => x.id !== GATE).slice(0, 2)) q.practiceSameAs = ['0.0.1-fixture']; };
    const missing = problemsOf(wordedCopy(twoQuestions));
    expect(missing.filter((p) => /practiceSameAs/.test(p))).toHaveLength(1);
    const malformed = wordedCopy(twoQuestions);
    write(join(malformed, '..', 'index.json'), { running: 'x', versions: 'all' });
    const problems = problemsOf(malformed);
    expect(problems.filter((p) => /practiceSameAs/.test(p))).toHaveLength(1);
    expect(problems.join('\n')).toMatch(/versions is not a list of strings, so practiceSameAs cannot be checked/);
  });

  it('M-7: a version named twice in one practiceSameAs is a problem', () => {
    expect(problemsFor(['5.0.0', '5.1.0', '5.0.0']).join('\n')).toMatch(/question Q-X-01: practiceSameAs names "5\.0\.0" twice/);
  });
});

describe('label edges (M-7)', () => {
  it('M-7: a label made only of spaces, or with a space at either end, is a problem; so a label cannot pass as different by a trailing space', () => {
    const blank = wordedCopy((qs) => { firstNonGate(qs).answerLabels.done = '   '; });
    expect(problemsOf(blank).join('\n')).toMatch(/answerLabels\.done starts or ends with a space/);
    const trailing = wordedCopy((qs) => { const q = firstNonGate(qs); q.answerLabels.partly = `${q.answerLabels.done} `; });
    expect(problemsOf(trailing).join('\n')).toMatch(/answerLabels\.partly starts or ends with a space/);
  });

  it('M-7: a prompt made only of spaces is a problem', () => {
    const blank = wordedCopy((qs) => { firstNonGate(qs).answerPrompts.not_yet = ' '; });
    expect(problemsOf(blank).join('\n')).toMatch(/answerPrompts\.not_yet starts or ends with a space/);
  });
});

/**
 * D-426 (owner, 25 Nov 2026: "Close it in the redo"; ruling P18): where the version's approved proposal carries
 * `practiceSameAs`, the bank's value for each question must be the proposal's; a proposal that carries none is checked as before.
 */
describe('practiceSameAs against the approved proposal (D-426)', () => {
  const listed = ['5.0.0', '5.1.0', '5.2.0'];
  const problemsFor = (practiceSameAs: unknown, approved: ReadonlyMap<string, readonly string[]> | null): string[] => {
    const out: string[] = [];
    checkWordingFields({ id: 'Q-X-01', type: 'single', practiceSameAs } as unknown as LoadedQuestion, false, (p) => out.push(p),
      { semver: '5.2.1', listed, approved });
    return out;
  };

  it('D-426: a bank value equal to the approved proposal\'s passes', () => {
    expect(problemsFor(['5.1.0', '5.2.0'], new Map([['Q-X-01', ['5.1.0', '5.2.0']]]))).toEqual([]);
    expect(problemsFor([], new Map([['Q-X-01', []]]))).toEqual([]);
  });

  it('D-426: a bank value that differs from the approved proposal\'s is a problem', () => {
    expect(problemsFor(['5.0.0', '5.1.0'], new Map([['Q-X-01', ['5.1.0']]])).join('\n'))
      .toMatch(/question Q-X-01: practiceSameAs \["5\.0\.0","5\.1\.0"\] is not the one the approved proposal gives it \(\["5\.1\.0"\]\)/);
    // A bank value where the proposal gives the question none, and none where the proposal gives one, differ too.
    expect(problemsFor(['5.1.0'], new Map()).join('\n')).toMatch(/practiceSameAs \["5\.1\.0"\] is not the one the approved proposal gives it \(none\)/);
    expect(problemsFor(undefined, new Map([['Q-X-01', ['5.1.0']]])).join('\n')).toMatch(/practiceSameAs none is not the one the approved proposal gives it/);
  });

  it('D-426: a proposal that carries no practiceSameAs (5.0.0, 5.1.0, 5.2.0) leaves the bank value checked as before', () => {
    expect(problemsFor(['5.0.0', '5.1.0'], null)).toEqual([]);
  });

  /** An approved proposal over the 4.0.0 bank that keeps every question; `sameAs` puts practiceSameAs on named actions. */
  const proposalFile = (sameAs: Record<string, unknown>): string => {
    const baseBytes = readFileSync('data/questionBank.json');
    const actions = questionsOf(JSON.parse(baseBytes.toString('utf8'))).map((q) => ({
      action: 'keep', id: q.id, originalText: q.text, reason: 'r', ...(q.id in sameAs && { practiceSameAs: sameAs[q.id] }),
    }));
    const file = join(mkdtempSync(join(tmpdir(), 'cnt-proposal-')), 'proposal.json');
    roots.push(join(file, '..'));
    write(file, { base: { commit: 'd13be0c', file: 'data/questionBank.json', sha256: createHash('sha256').update(baseBytes).digest('hex') },
      status: 'approved', actions, newQuestions: [], survivors: [], decisions: { 'OD-08': 'a', 'OD-09': 'a', 'OD-C3': 'a' }, repoints: [], disputed: [] });
    return file;
  };
  const withIndex = (dir: string): string => {
    write(join(dir, '..', 'index.json'), { running: '5.2.0', versions: ['5.1.0', '5.2.0', '5.2.1'] });
    return dir;
  };
  const checkWith = (dir: string, file: string) => validateContentVersion(dir, { baselineDir: 'data', proposalFile: file, completeness: true });

  it('D-426 (P90): from 5.2.1, through validateContentVersion, the bank must hold the practiceSameAs the approved proposal gives each question', () => {
    let id = '';
    const dir = withIndex(wordedCopy((qs) => { const q = firstNonGate(qs); id = q.id; q.practiceSameAs = ['5.1.0']; }));
    expect(checkWith(dir, proposalFile({ [id]: ['5.1.0'] }))).toEqual([]);
    expect(checkWith(dir, proposalFile({ [id]: [] })).join('\n')).toMatch(new RegExp(`question ${id}: practiceSameAs \\["5\\.1\\.0"\\] is not the one the approved proposal gives it \\(\\[\\]\\)`));
    // The proposal carries the field for another question only: this question's bank value is still held to it (none).
    const other = 'Q-PO-01';
    expect(checkWith(dir, proposalFile({ [other]: [] })).join('\n')).toMatch(new RegExp(`question ${id}: practiceSameAs .* \\(none\\)`));
  });

  it('P90: from 5.2.1 an approved proposal that carries no practiceSameAs at all is one problem', () => {
    const dir = withIndex(wordedCopy((qs) => { firstNonGate(qs).practiceSameAs = ['5.1.0']; }));
    const problems = checkWith(dir, proposalFile({}));
    expect(problems.filter((p) => /carries no practiceSameAs/.test(p))).toEqual([
      expect.stringMatching(/the approved proposal carries no practiceSameAs; from 5\.2\.1 it gives each question's/),
    ]);
  });

  it('P90: a version before 5.2.1 is checked as before: the proposal\'s practiceSameAs is not compared with the bank', () => {
    let id = '';
    const dir = withIndex(wordedCopy((qs) => { const q = firstNonGate(qs); id = q.id; q.practiceSameAs = ['5.1.0']; }, '5.2.0'));
    write(join(dir, '..', 'index.json'), { running: '5.2.0', versions: ['5.1.0', '5.2.0'] });
    expect(checkWith(dir, proposalFile({ [id]: [] })).filter((p) => /practiceSameAs/.test(p))).toEqual([]);
  });

  it('D-426: a proposal action whose practiceSameAs is not a list of versions is named', () => {
    let id = '';
    const dir = withIndex(wordedCopy((qs) => { id = firstNonGate(qs).id; }));
    expect(checkWith(dir, proposalFile({ [id]: '5.1.0' })).join('\n')).toMatch(/actions\[\d+\] \(Q-[A-Z0-9-]+\): practiceSameAs is not a list of content versions/);
  });

  it('P90: a replace action\'s practiceSameAs is held against its new question (newId)', () => {
    const base = questionsOf(json('data/questionBank.json'));
    const actions = (sameAs: unknown) => base.map((q) => (q.id === 'Q-PP-06'
      ? { action: 'replace', id: q.id, originalText: q.text, newId: 'Q-PP-24', reason: 'r', practiceSameAs: sameAs }
      : { action: 'keep', id: q.id, originalText: q.text, reason: 'r' }));
    const asProposal = (sameAs: unknown) => ({ status: 'approved', actions: actions(sameAs), newQuestions: [{ id: 'Q-PP-24', text: 'x' }] });
    const approved = approvedPracticeSameAs(asProposal(['5.1.0']).actions as never);
    expect(approved?.get('Q-PP-24')).toEqual(['5.1.0']);
    expect(approved?.has('Q-PP-06')).toBe(false);
  });
});

/** Ruling P91: whether a version words its answers per question is decided by its version (from 5.2.0), not read from its data. */
describe('labels by version (P91)', () => {
  it('P91: a version from 5.2.0 whose questions carry no labels fails the content check', () => {
    const plain = wordedCopy((qs) => {
      for (const q of qs) {
        if (q.id === GATE) continue;
        delete q.answerLabels;
        delete q.answerPrompts;
        q.reasonPrompt = 'Say what was done and why.';
      }
    });
    const problems = problemsOf(plain).join('\n');
    expect(problems).toMatch(/question Q-[A-Z0-9-]+: answerLabels is missing/);
    expect(problems).toMatch(/question Q-[A-Z0-9-]+: reasonPrompt is not allowed; its answerPrompts say what to write/);
  });

  it('P91: a version before 5.2.0 that carries answer prompts is a problem, named by version', () => {
    const early = wordedCopy(() => undefined, '5.1.9');
    expect(problemsOf(early).join('\n')).toMatch(/answerPrompts is present, but a version before 5\.2\.0 words its answers with the shared words/);
  });
});
