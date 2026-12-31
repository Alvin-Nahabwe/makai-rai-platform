import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildLoadedContent, loadContent } from '@/lib/content/loader';
import { signOffHash, signOffPayload } from '@/lib/content/signoffs';
import { checkTypedFindings, ruleKindOf, typesOfQuestion, usesTypedFindings } from '@/lib/content/typedFindings';
import { validateContentVersion } from '@/lib/content/validate';
import { renderTextTables } from '@/scripts/content/render-tables';
import type { LoadedQuestion } from '@/types/content';

/** What a content version says about the items its answers raise: the kind the rule reads, the sentences, the due point, the fifth answer. */

/** The committed version itself: the test setup points `loadContent` at the fixtures. */
const loadPublished = (v: string) => buildLoadedContent(v, (f) => readFileSync(join('data', 'content', v, f)));
type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const TYPED = '0.0.8-fixture';
const q = (id: string, v = TYPED): Json => structuredClone(loadContent(v).questions.get(id)) as Json;
function problems(id: string, change: (x: Json) => void = () => {}, required = true): string[] {
  const x = q(id); change(x);
  const out: string[] = [];
  checkTypedFindings(x as unknown as LoadedQuestion, required, (p) => out.push(p));
  return out.map((p) => p.replace(`question ${id}: `, ''));
}

describe('which rule a version follows', () => {
  it('a version whose questions carry the sentences raises by type, and no version before it', () => {
    expect(['0.0.1-fixture', '0.0.3-fixture', '0.0.5-fixture', '0.0.7-fixture', TYPED, '0.0.9-fixture'].map((v) => usesTypedFindings(loadContent(v)))).toEqual([false, false, false, false, true, true]);
  });
  it('a rule comes before the kind, an examination that asks for no result is its own, and no kind is "general"', () => {
    expect(Object.fromEntries(['Q-IP-04', 'Q-PP-01', 'Q-PO-01', 'Q-PP-13', 'Q-PP-14', 'Q-PO-22', 'Q-PP-02', 'Q-PP-15'].map((id) => [id, ruleKindOf(q(id) as unknown as LoadedQuestion)]))).toEqual({
      'Q-IP-04': 'examination', 'Q-PP-01': 'examination_without_result', 'Q-PO-01': 'safeguard', 'Q-PP-13': 'rule', 'Q-PP-14': 'rule', 'Q-PO-22': 'rule', 'Q-PP-02': 'record', 'Q-PP-15': 'general',
    });
    expect(['Q-IP-04', 'Q-PP-01', 'Q-PP-02', 'Q-PP-15'].map((id) => typesOfQuestion(q(id) as unknown as LoadedQuestion))).toEqual([['concern', 'unknown'], ['unknown'], [], ['general']]);
  });
});

const checked = (dir: string): string[] => validateContentVersion(dir, { baselineDir: 'data', proposalFile: null, completeness: true })
  .filter((p) => /due|ruleBehind|findingSentences|waived|raises|sha256/.test(p));

describe('the content check', () => {
  it.each([TYPED, '0.0.9-fixture'])('finds nothing in %s, whose every batch is signed', (v) => {
    expect(checked(join('__tests__', 'fixtures', 'content', v))).toEqual([]);
  });
  it.each<[string, string, (x: Json) => void, string]>([
    ['a question that raises and has no sentences', 'Q-IP-04', (x) => { delete x.findingSentences; }, 'has no findingSentences; it raises concern and unknown'],
    ['one sentence of two', 'Q-IP-04', (x) => { delete x.findingSentences.concern; }, 'findingSentences.concern is missing'],
    ['a sentence of a type it never raises', 'Q-PO-01', (x) => { x.findingSentences.unknown = 'Not known.'; }, 'findingSentences.unknown: the question raises not_in_place'],
    ['a sentence that is too long', 'Q-PO-01', (x) => { x.findingSentences.not_in_place = `${'word '.repeat(15)}more.`; }, 'findingSentences.not_in_place has 16 words; at most 15 allowed'],
    ['two sentences', 'Q-PO-01', (x) => { x.findingSentences.not_in_place = 'No plan. No role.'; }, 'findingSentences.not_in_place has 2 sentences; exactly 1 required'],
    ['a sentence with a line break', 'Q-PO-01', (x) => { x.findingSentences.not_in_place = 'No\nplan.'; }, 'findingSentences.not_in_place has a line break, a double space or a character that cannot be seen'],
    ['a sentence that is no text', 'Q-PO-01', (x) => { x.findingSentences.not_in_place = 3; }, 'findingSentences.not_in_place is not a text'],
    ['a record with a sentence', 'Q-PP-02', (x) => { x.findingSentences = { general: 'Not written.' }; }, 'raises nothing and has findingSentences'],
    ['no due point', 'Q-IP-04', (x) => { delete x.due; }, 'has no due point'],
    ['a result whose code says something else than it means', 'Q-IP-04', (x) => { x.answerParts.find((p: Json) => p.id === 'result').choices.find((c: Json) => c.meaning === 'concern').code = 'gap'; }, 'the result "gap" means concern; the rule of states reads the code, so its code has to be "concern"'],
    ['a due point that is none', 'Q-IP-04', (x) => { x.due = 'before_training'; }, 'due "before_training" is not one of before_data, before_use, in_use'],
    ['a record with a due point', 'Q-PP-02', (x) => { x.due = 'in_use'; }, 'has a due point, and nothing it raises waits for one'],
    ['a general question with one', 'Q-PP-15', (x) => { x.due = 'in_use'; }, 'has a due point, and nothing it raises waits for one'],
    ['a duty without a rule', 'Q-PO-22', (x) => { delete x.ruleBehind; }, 'is a duty and names no ruleBehind'],
    ['a rule that is no such thing', 'Q-PO-22', (x) => { x.ruleBehind = true; }, 'ruleBehind true is not exception or no_exception'],
    ['a waiver where nobody can grant one', 'Q-PO-22', (x) => { x.waived = { label: 'No, waived', prompt: 'Say who.' }; }, 'has an answer for a waiver, and no rule that a body can waive'],
    ['a waiver without a label', 'Q-PP-13', (x) => { delete x.waived.label; }, 'waived.label is not a text'],
    ['a waiver under the words of another answer', 'Q-PP-13', (x) => { x.waived.label = x.answerLabels.not_yet; }, 'waived.label "Not yet" is the label of another answer'],
    ['a waiver with a label that is too long', 'Q-PP-13', (x) => { x.waived.label = 'w'.repeat(41); }, 'waived.label has 41 characters; at most 40 allowed'],
    ['a waiver with a field nobody reads', 'Q-PP-13', (x) => { x.waived.hint = 'a'; }, 'waived.hint is not a known field'],
    ['a need for use that is no "true"', 'Q-PO-21', (x) => { x.needsUse = false; }, 'needsUse false is not true (leave it out when the question does not need it)'],
    ['a need for use beside a rule', 'Q-PO-22', (x) => { x.needsUse = true; }, 'has needsUse, and a rule stands behind it; what a rule asks does not go because nobody uses the system'],
    ['a need for use beside a condition', 'Q-PO-01', (x) => { x.condition = { questionId: 'Q-PP-GATE-SENSITIVE', value: 'yes' }; }, 'has needsUse beside a condition; a page could then name the wrong reason why it is not asked'],
  ])('names %s', (_, id, change, problem) => expect(problems(id, change)).toEqual([problem]));
  it('names an examination that is asked only after a "Yes" to personal data, since a "No" would take its problem off the list', () => {
    const asked = { questionId: 'Q-PP-GATE-SENSITIVE', value: 'yes' };
    expect(problems('Q-IP-04', (x) => { x.condition = asked; })).toEqual(['is an examination that is asked only under a condition; a changed condition would take a problem that it found off the list']);
    expect(q('Q-PP-14').condition).toEqual(asked);
    expect(problems('Q-PP-14')).toEqual([]);
  });
  it('a version without the sentences has none of the fields, and the gate never', () => {
    expect(problems('Q-PO-01', (x) => { delete x.findingSentences; delete x.needsUse; }, false)).toEqual(['has due, and no question of this version has findingSentences']);
    expect(problems('Q-PP-GATE-SENSITIVE')).toEqual([]);
    expect(problems('Q-PP-GATE-SENSITIVE', (x) => { x.due = 'in_use'; })).toEqual(['the gate has no due']);
    expect(problems('Q-PP-GATE-SENSITIVE', (x) => { x.needsUse = true; })).toContain('the gate has no needsUse');
    expect(problems('Q-PO-01', (x) => { delete x.findingSentences; delete x.due; }, false)).toEqual(['has needsUse, and no question of this version has findingSentences']);
  });
  it('asks for all or none: one question without its sentences is named by the check of the whole version', () => {
    const root = mkdtempSync(join(tmpdir(), 'cnt-typed-'));
    try {
      const dir = join(root, TYPED);
      cpSync(join('__tests__', 'fixtures', 'content', TYPED), dir, { recursive: true });
      const file = join(dir, 'questionBank.json');
      const bank = JSON.parse(readFileSync(file, 'utf8')) as Json;
      delete (Object.values(bank.stages) as Json[]).flatMap((s) => s.modules).flatMap((m: Json) => m.questions).find((x: Json) => x.id === 'Q-PO-01')!.findingSentences;
      writeFileSync(file, JSON.stringify(bank));
      expect(checked(dir).filter((p) => !p.includes('sha256'))).toEqual([`${TYPED}: question Q-PO-01: has no findingSentences; it raises not_in_place`]);
    } finally { rmSync(root, { recursive: true, force: true }); }
  });
});

describe('from 5.4.0 on', () => {
  const real = (change: (questions: Json[]) => void): string[] => {
    const root = mkdtempSync(join(tmpdir(), 'cnt-typed-'));
    try {
      cpSync(join('data', 'content'), root, { recursive: true });
      const file = join(root, '5.4.0', 'questionBank.json');
      const bank = JSON.parse(readFileSync(file, 'utf8')) as Json;
      change((Object.values(bank.stages) as Json[]).flatMap((s) => s.modules).flatMap((m: Json) => m.questions));
      writeFileSync(file, JSON.stringify(bank));
      return validateContentVersion(join(root, '5.4.0'), { baselineDir: 'data', proposalFile: null, completeness: false }).filter((p) => !p.includes('4.0.0'));   // without the approved proposal every later stem is named
    } finally { rmSync(root, { recursive: true, force: true }); }
  };
  it('a version raises findings by type, by its number and not by what it holds', () => {
    expect(real(() => {})).toEqual([]);
    const without = real((questions) => { for (const x of questions) for (const f of ['findingSentences', 'due', 'ruleBehind', 'waived']) delete x[f]; });
    expect(without).toContain('5.4.0: question Q-IP-04: has no findingSentences; it raises concern and unknown');
    expect(without.filter((p) => p.includes('has no findingSentences'))).toHaveLength(58);
  });
  it('one examination of 5.4.0 asks for no result, and no other', () => {
    const c = loadPublished('5.4.0');
    const by = new Map<string, string[]>();
    for (const x of c.questions.values()) if (x.type !== 'gate') { const k = ruleKindOf(x); by.set(k, [...(by.get(k) ?? []), x.id]); }
    expect(by.get('examination_without_result')).toEqual(['Q-PP-01']);
    expect(Object.fromEntries([...by].map(([k, ids]) => [k, ids.length]))).toEqual({ examination: 32, examination_without_result: 1, safeguard: 13, rule: 4, record: 8, general: 8 });
  });
});

describe('what is signed', () => {
  it.each(['due', 'ruleBehind', 'findingSentences', 'waived'])('a change of %s leaves the stage unsigned', (field) => {
    const c = loadContent(TYPED);
    const was = c.questions.get('Q-PP-13')!;
    const other = { due: 'in_use', ruleBehind: 'no_exception', findingSentences: { required: 'Another.' }, waived: { label: 'Waived', prompt: 'Say who.' } }[field];
    expect(was[field as 'due']).not.toEqual(other);
    const changed = { ...c, questions: new Map(c.questions).set('Q-PP-13', { ...was, [field]: other } as LoadedQuestion) };
    expect(signOffHash(signOffPayload(changed, 'pre-processing'))).not.toBe(signOffHash(signOffPayload(c, 'pre-processing')));
  });
  it('a question that comes to need use, or no longer needs it, leaves the stage unsigned', () => {
    const c = loadContent(TYPED);
    const hash = (id: string, needsUse?: true) => signOffHash(signOffPayload({ ...c, questions: new Map(c.questions).set(id, { ...c.questions.get(id)!, needsUse }) }, 'post-processing'));
    const was = signOffHash(signOffPayload(c, 'post-processing'));
    expect([hash('Q-PO-21', true), hash('Q-PO-22')]).toEqual([was, was]);
    expect(hash('Q-PO-21')).not.toBe(was);
    expect(hash('Q-PO-02', true)).not.toBe(was);
  });
  it('stands on the signer\'s sheet beside the question, in words', () => {
    const sheet = renderTextTables(loadContent(TYPED), TYPED)['pre-processing'];
    const of = (id: string): string => sheet.split(`## ${id}\n`)[1].split('\n## ')[0];
    expect(of('Q-PP-13')).toContain('| A rule stands behind it (not on a page) | yes, and the body that made it can grant an exception |');
    expect(of('Q-PP-13')).toContain('| An open item can wait | until data collection has started or development begins |');
    expect(of('Q-PP-13')).toContain('| Open item, a rule stands behind it and it is not settled | Not settled yet: what Q-PP-13 asks for. |');
    expect(of('Q-PP-13')).toContain('| Fifth answer, a waiver: label | No, a body waived it |');
    expect(of('Q-PP-13')).toContain('| Fifth answer, a waiver: prompt | Say for which data the body waived it. |');
    expect(of('Q-PP-16')).toContain('| Open item, a check found a problem | The check of Q-PP-16 found a problem. |');
    expect(of('Q-PP-16')).toContain('| Open item, not known yet | Not known yet: the outcome of Q-PP-16. |');
    expect(renderTextTables(loadContent(TYPED), TYPED)['post-processing']).toContain('| A rule stands behind it (not on a page) | yes, and nobody can grant an exception |');
  });
});
