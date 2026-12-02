import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compareWithBase, loadContentFrom, main, medianQuestionWords, questionWords } from '../../scripts/content/question-words.mjs';
import type { ContentIndexFile } from '@/types/content';
import { readFileSync } from 'node:fs';

/**
 * Per-question wording, the owner's length rule of 25 November 2026 ("Never longer, read aloud"): no question of a version
 * whose questions carry answerPrompts is longer than its own 5.1.0 text. A question's length is words(text) +
 * words(expectedPractice) + words(whyAsked) + words(the longest answerPrompt, or reasonPrompt for the gate), split on single
 * spaces as in audit B section 8, whose median for 5.1.0 is 121. The medians are measured and shown at the sittings; they are
 * not tested. The read-aloud check is the copy skills' and is not a test either.
 */

const CONTENT = join(process.cwd(), 'data', 'content');
const index = JSON.parse(readFileSync(join(CONTENT, 'index.json'), 'utf8')) as ContentIndexFile;
const load = (v: string) => loadContentFrom(join(CONTENT, v));

describe('questionWords and medianQuestionWords', () => {
  it('splits on single spaces and takes the longest answerPrompt, or reasonPrompt when there is none', () => {
    const base = { text: 'a b', expectedPractice: 'c d e', whyAsked: 'f' };
    expect(questionWords({ ...base, reasonPrompt: 'g h i j' } as never)).toBe(2 + 3 + 1 + 4);
    expect(
      questionWords({ ...base, answerPrompts: { done: 'x', partly: 'x y z', not_yet: 'x y', not_applicable: 'x y z w' } } as never),
    ).toBe(2 + 3 + 1 + 4);
  });

  it('the median of an odd count is the middle value and of an even count the mean of the two middle values', () => {
    const q = (n: number) => ({ text: Array(n).fill('w').join(' '), expectedPractice: 'e', whyAsked: 'w', reasonPrompt: 'r' });
    const c = (ns: number[]) => ({ questions: new Map(ns.map((n, i) => [`Q${i}`, q(n)])) }) as never;
    expect(medianQuestionWords(c([5, 1, 3]))).toBe(3 + 3);
    expect(medianQuestionWords(c([1, 2, 3, 4]))).toBe(2.5 + 3);
  });

  it("5.1.0 measures 121, the audit's figure", () => {
    expect(medianQuestionWords(load('5.1.0'))).toBe(121);
  });

  it('an empty or missing text counts no words', () => {
    expect(questionWords({ text: '', expectedPractice: 'a', whyAsked: 'b', reasonPrompt: 'c' } as never)).toBe(3);
    expect(questionWords({ text: 'a', expectedPractice: 'b', whyAsked: 'c' } as never)).toBe(3);
  });

  it('compareWithBase lists each question with its words now and in the base version, and marks the longer ones', () => {
    const q = (n: number) => ({ text: Array(n).fill('w').join(' '), expectedPractice: 'e', whyAsked: 'w', reasonPrompt: 'r' });
    const now = { questions: new Map([['Q-A', q(3)], ['Q-B', q(5)], ['Q-C', q(2)]]) } as never;
    const base = { questions: new Map([['Q-A', q(3)], ['Q-B', q(4)]]) } as never;
    expect(compareWithBase(now, base)).toEqual([
      { id: 'Q-A', words: 6, baseWords: 6, longer: false },
      { id: 'Q-B', words: 8, baseWords: 7, longer: true },
      // A question the base does not hold has nothing to be longer than.
      { id: 'Q-C', words: 5, baseWords: null, longer: false },
    ]);
  });

  it('the command prints each question against 5.1.0 and fails when one is longer', () => {
    const logs: string[] = [];
    const log = console.log;
    console.log = (s: string) => { logs.push(s); };
    try {
      expect(main([join(CONTENT, '5.2.0')])).toBe(0);
    } finally {
      console.log = log;
    }
    expect(logs).toContain('median=96');
    expect(logs.filter((l) => /^Q-[A-Z]+-[0-9A-Z-]+ words=\d+ 5\.1\.0=\d+$/.test(l))).toHaveLength(67);
    expect(logs).toContain('longer than 5.1.0: none');
  });

  // The owner's allowances, each a named question of 5.2.1 and the words it may be over its 5.1.0 text (owner's answers, 28 Nov 2026):
  // Q-PO-06 1 ("The where-ask, allow 1 word (Recommended)", 100 of 99); Q-PP-24 2 ("Allow your prompt (+2 words) (Recommended)", 132 of 130);
  // Q-IP-14 1 ("Allow your stem (+1 word) (Recommended)", 94 of 93); Q-PO-11 1 ("Allow your stem (+1 word) (Recommended)", 120 of 119);
  // Q-PO-15 5 ("Allow your stem (+5 words) (Recommended)", 131 of 126).
  const ALLOWED = new Map([['Q-PO-06', 1], ['Q-PP-24', 2], ['Q-IP-14', 1], ['Q-PO-11', 1], ['Q-PO-15', 5]]);
  // Ruling T9-R6 (30 Nov 2026): a version after 5.2.1 keeps a question's allowance only where every text the count reads is
  // identical to 5.2.1's; a changed text gets no allowance.
  const MEASURED = ['text', 'expectedPractice', 'whyAsked', 'answerPrompts', 'reasonPrompt'] as const;
  type Measured = Partial<Record<(typeof MEASURED)[number], unknown>>;
  const sameMeasuredTexts = (a: Measured | undefined, b: Measured | undefined): boolean =>
    a !== undefined && b !== undefined && MEASURED.every((k) => JSON.stringify(a[k]) === JSON.stringify(b[k]));
  type Loaded = { questions: ReadonlyMap<string, Measured> };
  const tooLong = (v: string, c: Loaded, was: Loaded, v521: Loaded, versions: readonly string[]): string[] => {
    const later = versions.indexOf(v) > versions.indexOf('5.2.1') && versions.includes('5.2.1');
    const allowance = (id: string): number =>
      v === '5.2.1' || (later && sameMeasuredTexts(c.questions.get(id), v521.questions.get(id))) ? (ALLOWED.get(id) ?? 0) : 0;
    return compareWithBase(c as never, was as never)
      .filter((r) => r.longer && !(r.baseWords !== null && r.words - r.baseWords <= allowance(r.id)))
      .map((r) => `${r.id} ${r.words} > ${r.baseWords}`);
  };
  it("never longer: no question of a version whose questions carry answerPrompts is longer than its own 5.1.0 text (owner, 25 Nov 2026)", () => {
    const was = load('5.1.0');
    const v521 = load('5.2.1');
    for (const v of index.versions) {
      const c = load(v);
      if (![...c.questions.values()].some((q) => q.answerPrompts !== undefined)) continue;
      expect(tooLong(v, c, was, v521, index.versions), v).toEqual([]);
    }
  });

  it("(T9-R6) a later version keeps an allowance for a text identical to 5.2.1's, and loses it for a changed or lengthened one", () => {
    const was = load('5.1.0');
    const v521 = load('5.2.1');
    const versions = ['5.0.0', '5.1.0', '5.2.0', '5.2.1', '9.9.9'];
    const withQ = (id: string, edit: (q: Measured) => Measured): Loaded =>
      ({ questions: new Map([...v521.questions].map(([k, q]) => [k, k === id ? edit(q) : q])) });
    // Identical texts: the five allowances hold, as in 5.2.1.
    expect(tooLong('9.9.9', v521, was, v521, versions)).toEqual([]);
    // A lengthened text loses its allowance.
    expect(tooLong('9.9.9', withQ('Q-PO-15', (q) => ({ ...q, text: `${String(q.text)} again` })), was, v521, versions)).toEqual(['Q-PO-15 132 > 126']);
    // A changed text of the same length loses it too.
    expect(tooLong('9.9.9', withQ('Q-PO-06', (q) => ({ ...q, whyAsked: String(q.whyAsked).replace(/\S+$/, 'changed.') })), was, v521, versions)).toEqual(['Q-PO-06 100 > 99']);
    // A version listed before 5.2.1 never had the allowances.
    expect(tooLong('5.2.0', v521, was, v521, versions)).toHaveLength(5);
  });
});
