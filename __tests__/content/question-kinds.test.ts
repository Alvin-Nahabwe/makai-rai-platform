import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { buildLoadedContent } from '@/lib/content/loader';
import { validateContentVersion } from '@/lib/content/validate';
import { parseFieldMap } from '@/lib/documents/fieldMaps';
import { typedBoxes } from '@/lib/documents/resolve';
import { DOCUMENT_TYPES } from '@/types/record';

/**
 * FR-CNT-01: the kind, the moment and the rule of every question of 5.4.0, written down apart from the bank. The signed sheets are made from
 * the bank, so a slip there shows in them as a change that looks meant. Whoever changes one of these changes this list too, on purpose.
 */
const KINDS: ReadonlyArray<[kind: string, due: string, rule: string, ids: string]> = [
  ['examination', 'before_data', '-', 'Q-PP-01 Q-PP-05 Q-PP-07 Q-PP-18'],
  ['examination', 'before_use', '-', 'Q-PP-04 Q-PP-09 Q-PP-11 Q-PP-12 Q-PP-16 Q-PP-17 Q-PP-19 Q-PP-20 Q-PP-22 Q-PP-23 Q-IP-02 Q-IP-03 Q-IP-04 Q-IP-06 Q-IP-07 Q-IP-08 Q-IP-11 Q-IP-13 Q-IP-14 Q-IP-15 Q-IP-16 Q-IP-17 Q-IP-18 Q-IP-19 Q-IP-22 Q-IP-24 Q-PO-24'],
  ['examination', 'in_use', '-', 'Q-PO-12 Q-PO-21'],
  ['safeguard', 'before_data', '-', 'Q-IP-21 Q-PO-11'],
  ['safeguard', 'before_data', 'exception', 'Q-PP-14 Q-PP-21'],
  ['safeguard', 'before_use', '-', 'Q-PO-03 Q-PO-05 Q-PO-08 Q-PO-09 Q-PO-14 Q-PO-18'],
  ['safeguard', 'in_use', '-', 'Q-PO-01 Q-PO-02 Q-PO-13 Q-PO-16 Q-PO-17'],
  ['duty', 'before_data', 'exception', 'Q-PP-13'],
  ['duty', 'before_data', 'no_exception', 'Q-PO-22'],
  ['record', '-', '-', 'Q-PP-02 Q-PP-03 Q-PP-08 Q-IP-01 Q-IP-10 Q-IP-12 Q-IP-20 Q-PO-10'],
  ['-', '-', '-', 'Q-PP-24 Q-IP-09 Q-PO-04 Q-PO-06 Q-PO-07 Q-PO-15 Q-PO-20 Q-PO-23'],
];
/** What the sentence of each result has to say, so that two sentences that changed places are seen. */
const SAYS = { none: /\b(no|not|none|every|enough|never)\b|justifies/, fixed: /dealt with|no longer concerns|put (them|this) right/, concern: /\bfound\b|concern/, too_little: /too little information/ } as const;
const c = buildLoadedContent('5.4.0', (f) => readFileSync(`data/content/5.4.0/${f}`));
const questions = [...c.questions.values()].filter((q) => q.type !== 'gate');

it('every question has the kind, the moment and the rule that this list gives it', () => {
  const listed = KINDS.flatMap(([kind, due, rule, ids]) => ids.split(' ').map((id) => `${id} ${kind} ${due} ${rule}`)).sort();
  expect(questions.map((q) => `${q.id} ${q.kind ?? '-'} ${q.due ?? '-'} ${q.ruleBehind ?? '-'}`).sort()).toEqual(listed);
  expect(listed).toHaveLength(66);
});

it('the sentence of a result says what the result means', () => {
  const choices = questions.flatMap((q) => (q.answerParts?.find((p) => p.id === 'result')?.choices ?? []).map((x) => ({ id: q.id, meaning: x.meaning as keyof typeof SAYS, sentence: x.sentence })));
  expect(choices).toHaveLength(32 * 3 + 24);
  expect(choices.filter((x) => !SAYS[x.meaning].test(x.sentence))).toEqual([]);
  // Only the three that name something found or lacking say so.
  expect(choices.filter((x) => x.meaning !== 'too_little' && SAYS.too_little.test(x.sentence))).toEqual([]);
  expect(choices.filter((x) => x.meaning !== 'fixed' && SAYS.fixed.test(x.sentence))).toEqual([]);
});

it('a box says where a team goes whose problems are all dealt with, exactly where it offers that choice', () => {
  const results = questions.flatMap((q) => { const p = q.answerParts?.find((x) => x.id === 'result'); return p === undefined ? [] : [{ id: q.id, offers: p.choices!.some((x) => x.meaning === 'fixed'), last: p.hint?.split('. ').at(-1) }]; });
  const own: Record<string, string> = {
    'Q-PP-07': 'if a change of plan removed the concern', 'Q-PO-12': 'if every problem was put right', 'Q-PO-24': 'if every problem was put right or covered another way',
  };
  for (const r of results) {
    expect(r.last, r.id).toBe(r.offers ? `Otherwise, ${own[r.id] ?? 'if every problem was dealt with'}, choose the answer that says so.`
      : 'If there is none, but a check you made gave no clear result, choose "Too little information to say".');
  }
  expect([results.length, results.filter((r) => r.offers).length]).toEqual([32, 24]);
});

it('a practice that asks for the number of cases of each group keeps small groups out, as its box does', () => {
  const asks = questions.filter((q) => q.expectedPractice.includes('gives the number of cases'));
  expect(asks.map((q) => q.id)).toEqual(['Q-IP-04']);
  for (const q of asks) expect(q.expectedPractice, q.id).toContain('"fewer than 10" for a smaller group');
});

it('a version that nobody has signed yet keeps every limit that signing asks for', () => {
  // Read as if the question set were approved: whether it is, is a person's to say, in the file itself.
  const dir = mkdtempSync(join(tmpdir(), 'proposal-'));
  const proposalFile = join(dir, 'proposal.json');
  writeFileSync(proposalFile, JSON.stringify({ ...JSON.parse(readFileSync('docs/content/question-set-5.4.0/proposal.json', 'utf8')), status: 'approved' }));
  const problems = validateContentVersion('data/content/5.4.0', { baselineDir: 'data', proposalFile, completeness: true });
  rmSync(dir, { recursive: true });
  // What is left is a person's: the signatures, and the hash that the release writes.
  expect(problems.filter((p) => !/: sign-off [a-z:-]+: no record$|: field maps: index\.json holds no hash for them/.test(p))).toEqual([]);
});

it('FR-DOC-03: a box to type in is marked where an answer with groups prints in the same field', () => {
  const marked = (from: string, content = c) => DOCUMENT_TYPES.flatMap((t) => typedBoxes(parseFieldMap(JSON.parse(readFileSync(`${from}/${t}.json`, 'utf8')), content), content).filter((f) => f.groupsPrint).map((f) => f.fieldId)).sort();
  expect(marked('data/content/5.4.0/fieldmaps')).toEqual(['DC-09', 'DC-23', 'MC-15', 'MC-17', 'MC-18', 'MC-19', 'MC-20']);
  expect(marked('data/fieldmaps', buildLoadedContent('5.3.0', (f) => readFileSync(`data/content/5.3.0/${f}`)))).toEqual([]);
  // A field that prints one ticked option of such a question, which no map of 5.4.0 has, is marked too.
  const map = parseFieldMap(JSON.parse(readFileSync('data/content/5.4.0/fieldmaps/model_card.json', 'utf8')), c);
  const only = { ...map, fields: map.fields.filter((f) => f.fieldId === 'MC-19').map((f) => ({ ...f, sources: [...f.sources.filter((s) => s.kind !== 'record'), { kind: 'record_option', questionId: 'Q-IP-04', option: 'x' }] })) } as typeof map;
  expect(typedBoxes(only, c).map((f) => f.groupsPrint)).toEqual([true]);
});
