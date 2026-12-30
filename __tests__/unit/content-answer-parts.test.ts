import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { CHOICE_FIELDS, HELD_FIELDS, PARTS_OF_KIND, PART_FIELDS, checkAnswerParts } from '@/lib/content/answerParts';
import { buildLoadedContent } from '@/lib/content/loader';
import { signOffHash, signOffPayload } from '@/lib/content/signoffs';
import { validateContentVersion } from '@/lib/content/validate';
import { withFieldMaps } from '@/lib/documents/fieldMaps';
import { renderTextTables } from '@/scripts/content/render-tables';
import type { AnswerPart, LoadedContent, LoadedQuestion } from '@/types/content';
import type { Stage } from '@/types/record';

/** The parts of an answer (step 1): what the content check refuses, what a sign-off covers and what the signer reads. */

const VERSION = '5.4.0';
const STAGES: readonly Stage[] = ['pre-processing', 'in-processing', 'post-processing'];
type Json = Record<string, any>;   // eslint-disable-line @typescript-eslint/no-explicit-any -- the content is edited as plain JSON
/** The committed content itself: the test setup points `loadContent` at the fixtures. */
const load = (semver: string): LoadedContent => {
  const c = buildLoadedContent(semver, (f) => readFileSync(join('data', 'content', semver, f)));
  return semver === VERSION ? withFieldMaps(c, (t) => readFileSync(join('data', 'content', semver, 'fieldmaps', `${t}.json`))) : c;
};
const roots: string[] = [];
afterAll(() => { for (const r of roots) rmSync(r, { recursive: true, force: true }); });

const choice = (code: string, meaning?: string): Json => ({ code, label: `Label of ${code}`, sentence: `The team reported ${code}.`, ...(meaning !== undefined && { meaning }) });
const RESULT: Json = { id: 'result', type: 'choice', label: 'What did the comparison show?', readingLabel: 'What the comparison showed',
  choices: [choice('none', 'none'), { ...choice('concern', 'concern'), help: 'Also when one group differs.' }, choice('too_little', 'too_little')] };
const MISSING: Json = { id: 'missing', type: 'text', label: 'What was missing?', hint: 'For example, too few people.', readingLabel: 'What was missing', showsAfter: { part: 'result', meaning: 'too_little' } };
const THRESHOLD: Json = { id: 'threshold', type: 'text', label: 'What would have concerned you?', readingLabel: 'What would have concerned the team' };
const BEFORE: Json = { id: 'before', type: 'choice', label: 'Was that set before?', readingLabel: 'Set before the results', choices: [choice('yes'), choice('no')] };
const IN_PLACE: Json = { id: 'in_place', type: 'text', label: 'What is in place?', readingLabel: 'What is in place' };
const BASIS: Json = { id: 'basis', type: 'choice', label: 'What does this rest on?', readingLabel: 'What this rests on', choices: [choice('statement'), choice('record')] };
const EXAMINATION = (): Json => structuredClone({ kind: 'examination', source: 'Method, section 3', answerParts: [RESULT, MISSING, THRESHOLD, BEFORE, BASIS],
  heldParts: [{ part: 'groups', sentence: 'This version does not ask which groups were compared.' }] });
const part = (q: Json, id: string): Json => q.answerParts.find((p: Json) => p.id === id);

const problems = (q: Json): string[] => {
  const out: string[] = [];
  checkAnswerParts({ id: 'Q-IP-04', type: 'likert', ...q } as unknown as LoadedQuestion, (p) => out.push(p));
  return out;
};

describe('FR-CNT-01: the content check refuses a broken part of an answer', () => {
  it.each<[string, Json]>([
    ['an examination', EXAMINATION()],
    ['a safeguard', { kind: 'safeguard', source: 's', answerParts: [IN_PLACE, BASIS] }],
    ['a safeguard whose text is held back', { kind: 'safeguard', source: 's', answerParts: [BASIS], heldParts: [{ part: 'in_place', sentence: 'This version does not ask what is in place.' }] }],
    ['a record', { kind: 'record', source: 's', answerParts: [BASIS] }],
    ['an examination that compares no groups', { ...EXAMINATION(), heldParts: [{ part: 'groups', none: true }] }],
    ['a kind with no part', { kind: 'duty', source: 's' }],
    ['a question with none of it', {}],
  ])('%s passes', (_what, q) => { expect(problems(q)).toEqual([]); });

  it.each<[string, (q: Json) => void, string]>([
    ['a choice part with no choices', (q) => { delete part(q, 'basis').choices; }, 'answerParts.basis has no choices'],
    ['a choice part with one choice', (q) => { part(q, 'basis').choices.pop(); }, 'answerParts.basis has 1 choice'],
    ['two choices with one code', (q) => { part(q, 'basis').choices[1].code = 'statement'; }, 'answerParts.basis: the code "statement" is used twice'],
    ['two choices with one label', (q) => { part(q, 'basis').choices[1].label = part(q, 'basis').choices[0].label; }, 'is used twice'],
    ['a code that is no code', (q) => { part(q, 'basis').choices[1].code = 'A record'; }, 'answerParts.basis: "A record" is not a code'],
    ['a part of type "number"', (q) => { part(q, 'threshold').type = 'number'; }, 'answerParts.threshold: type "number" is not text'],
    ['a text part given as a choice', (q) => { part(q, 'threshold').type = 'choice'; }, 'answerParts.threshold: type "choice" is not text'],
    ['a text part with choices', (q) => { part(q, 'threshold').choices = [choice('a'), choice('b')]; }, 'answerParts.threshold is a text and has choices'],
    ['a question of kind "advice"', (q) => { q.kind = 'advice'; }, 'kind "advice" is not one of examination, safeguard, record, duty'],
    ['parts without a kind', (q) => { delete q.kind; }, 'has answer parts and no kind'],
    ['parts without a source', (q) => { delete q.source; }, 'has answer parts and no source'],
    ['an examination with no concern', (q) => { part(q, 'result').choices[1].meaning = 'none'; }, 'answerParts.result has 0 choices that mean concern'],
    ['an examination with two concerns', (q) => { part(q, 'result').choices[0].meaning = 'concern'; }, 'answerParts.result has 2 choices that mean concern'],
    ['an examination with no too_little', (q) => { part(q, 'result').choices[2].meaning = 'none'; }, 'answerParts.result has 0 choices that mean too_little'],
    ['an examination with two too_little', (q) => { part(q, 'result').choices[0].meaning = 'too_little'; }, 'answerParts.result has 2 choices that mean too_little'],
    ['a result with no meaning', (q) => { delete part(q, 'result').choices[0].meaning; }, 'answerParts.result: choice "none" has no meaning'],
    ['a result with an unknown meaning', (q) => { part(q, 'result').choices[0].meaning = 'good'; }, 'answerParts.result: choice "none" has the meaning "good"'],
    ['a meaning outside the result', (q) => { part(q, 'basis').choices[0].meaning = 'none'; }, 'answerParts.basis: choice "statement" has a meaning'],
    ['a part twice', (q) => { q.answerParts.push(structuredClone(BASIS)); }, 'asks for basis twice'],
    ['an unknown part', (q) => { q.answerParts.push({ ...BASIS, id: 'extra' }); }, 'the part "extra" is not one of'],
    ['a part of another kind', (q) => { q.answerParts.push(IN_PLACE); }, 'a question of kind examination has no part in_place'],
    ['an examination without a result', (q) => { q.answerParts.shift(); }, 'an examination has no result'],
    ['a result with nobody asked what was missing', (q) => { q.answerParts.splice(1, 1); }, 'neither asks for missing nor says that it does not'],
    ['an examination silent about the groups', (q) => { delete q.heldParts; }, 'neither asks for groups nor says that it does not'],
    ['an examination silent about the threshold', (q) => { q.answerParts.splice(2, 2); }, 'neither asks for threshold nor says that it does not'],
    ['an empty list of held parts', (q) => { q.heldParts = []; }, 'heldParts is empty'],
    ['a kind given as a list', (q) => { q.kind = ['duty']; }, 'kind ["duty"] is not one of'],
    ['parts in another order', (q) => { q.answerParts.reverse(); }, 'asks for its parts in the order basis, before, threshold, missing, result'],
    ['a line break inside a label', (q) => { part(q, 'basis').label = 'What does\nthis rest on?'; }, 'answerParts.basis: label has a line break'],
    ['two spaces inside a sentence', (q) => { q.heldParts[0].sentence = 'It does  not ask.'; }, 'heldParts.groups: sentence has a line break, a double space'],
    ...['\u200b', '\u034f', '\ufe0f', '\u2800', '\u3164', '\u115f'].map((c): [string, (q: Json) => void, string] => [
      `a character that cannot be seen, U+${c.charCodeAt(0).toString(16)}`, (q) => { part(q, 'result').choices[0].label = `No${c} concern`; }, 'label has a line break, a double space or a character that cannot be seen',
    ]),
    ['what was missing, shown always', (q) => { delete part(q, 'missing').showsAfter; }, 'answerParts.missing has to show after a result that means too_little'],
    ['a line of the form beside another box', (q) => { part(q, 'missing').besideForm = 'targetPopulation'; }, 'answerParts.missing: only groups has besideForm'],
    ['a line of another field of the form', (q) => { delete q.heldParts; q.answerParts.splice(4, 0, { id: 'groups', type: 'text', label: 'Which groups?', readingLabel: 'Groups', besideForm: 'country' }); }, 'answerParts.groups: besideForm is not targetPopulation'],
    ['another part shown late', (q) => { part(q, 'basis').showsAfter = { part: 'result', meaning: 'too_little' }; }, 'answerParts.basis: only missing has showsAfter'],
    ['a yes or no about a threshold nobody asks for', (q) => { q.answerParts.splice(2, 1); }, 'asks whether the threshold was set before, and not for the threshold'],
    ['a kind with no source', (q) => { for (const k of ['source', 'answerParts', 'heldParts']) delete q[k]; }, 'has a kind and no source, or a source and no kind'],
    ['a source with no kind', (q) => { for (const k of ['kind', 'answerParts', 'heldParts']) delete q[k]; }, 'has a kind and no source, or a source and no kind'],
    ['no reading label', (q) => { delete part(q, 'basis').readingLabel; }, 'answerParts.basis: readingLabel is not a text'],
    ['no label', (q) => { part(q, 'basis').label = 3; }, 'answerParts.basis: label is not a text'],
    ['a choice without a sentence', (q) => { delete part(q, 'basis').choices[0].sentence; }, 'answerParts.basis: choice "statement": sentence is not a text'],
    ['a label that is too long', (q) => { part(q, 'basis').label = 'x'.repeat(121); }, 'answerParts.basis: label has 121 characters'],
    ['a label with a space at its end', (q) => { part(q, 'basis').label += ' '; }, 'answerParts.basis: label starts or ends with a space'],
    ['a part both asked and held back', (q) => { q.heldParts[0].part = 'basis'; }, 'basis is both asked and held back'],
    ['a held part of another kind', (q) => { q.heldParts.push({ part: 'in_place', sentence: 's' }); }, 'a question of kind examination has no part in_place'],
    ['a held part with no sentence', (q) => { delete q.heldParts[0].sentence; }, 'heldParts.groups: sentence is not a text'],
    ['a held part with a sentence that also says it has none', (q) => { q.heldParts[0].none = true; }, 'heldParts.groups: has a sentence and says that it has none'],
    ['a held part whose "none" is not true', (q) => { q.heldParts[0] = { part: 'groups', none: false }; }, 'heldParts.groups: none is not true'],
    ['a field nobody signs, on a part', (q) => { part(q, 'basis').order = 1; }, 'answerParts.basis: "order" is not a known field'],
    ['a field nobody signs, on a choice', (q) => { part(q, 'basis').choices[0].note = 'n'; }, 'answerParts.basis: choice "statement": "note" is not a known field'],
    ['a field nobody signs, on a held part', (q) => { q.heldParts[0].note = 'n'; }, 'heldParts.groups: "note" is not a known field'],
    ['parts that are no list', (q) => { q.answerParts = {}; }, 'answerParts is not a list'],
    ['an empty list of parts', (q) => { q.answerParts = []; }, 'answerParts is empty'],
    ['a part that is no object', (q) => { q.answerParts[0] = 'result'; }, 'answerParts[0] is not an object'],
    ['held parts that are no list', (q) => { q.heldParts = 'groups'; }, 'heldParts is not a list'],
  ])('%s is refused, with the question named', (_what, edit, says) => {
    const q = EXAMINATION();
    edit(q);
    const got = problems(q);
    expect(got.join('\n')).toContain(says);
    for (const p of got) expect(p).toMatch(/^question Q-IP-04: /);
  });

  it('the gate has none of it', () => {
    expect(problems({ ...EXAMINATION(), type: 'gate' }).join('\n')).toContain('the gate has no answer parts');
  });

  it('is part of the check of a content version', () => {
    const dir = join(mkdtempSync(join(tmpdir(), 'cnt-parts-')), VERSION);
    roots.push(join(dir, '..'));
    cpSync(`data/content/${VERSION}`, dir, { recursive: true });
    const file = join(dir, 'questionBank.json');
    const bank = JSON.parse(readFileSync(file, 'utf8')) as Json;
    const q = (Object.values(bank.stages) as Json[]).flatMap((s) => s.modules).flatMap((m: Json) => m.questions).find((x: Json) => x.id === 'Q-IP-04')!;
    const check = (): string[] => {
      writeFileSync(file, `${JSON.stringify(bank, null, 2)}\n`);
      return validateContentVersion(dir, { baselineDir: 'data', proposalFile: null, completeness: false }).filter((p) => p.includes('answerParts'));
    };
    Object.assign(q, EXAMINATION());
    expect(check()).toEqual([]);
    part(q, 'result').choices[1].meaning = 'none';
    expect(check()).toEqual(['5.4.0: question Q-IP-04: answerParts.result has 0 choices that mean concern; a result has exactly one']);
    part(q, 'result').choices[1].meaning = 'concern';
    part(q, 'result').choices[1].sentence = ' ';
    expect(check()).toEqual(['5.4.0: question Q-IP-04: answerParts.0.choices.1.sentence is blank']);
  });
});

/** The draft with one examination in the in-processing stage; `edit` changes that question. */
function withParts(edit: (q: Json) => void = () => undefined): LoadedContent {
  const c = load(VERSION);
  const q = { ...structuredClone(c.questions.get('Q-IP-04')!), ...EXAMINATION() } as Json;
  q.heldParts = [{ part: 'groups', sentence: 'This version does not ask which groups were compared.' }];
  edit(q);
  return { ...c, questions: new Map([...c.questions].map(([id, x]) => [id, id === q.id ? (q as LoadedQuestion) : x])) };
}
const hashes = (c: LoadedContent) => STAGES.map((s) => signOffHash(signOffPayload(c, s)));

/** Every place in the question's new fields: a text or a code changed, an entry removed, two entries swapped. */
function changes(): Array<[string, (q: Json) => void]> {
  const out: Array<[string, (q: Json) => void]> = [];
  const at = (q: Json, path: readonly (string | number)[]): Json => path.reduce((v, k) => v[k], q);
  const walk = (value: unknown, path: (string | number)[]): void => {
    const [last, parent] = [path[path.length - 1]!, path.slice(0, -1)];
    if (typeof value === 'string') out.push([`${path.join('.')} changed`, (q) => { at(q, parent)[last] = `${value}x`; }]);
    out.push([`${path.join('.')} removed`, (q) => { const p = at(q, parent); if (Array.isArray(p)) p.splice(Number(last), 1); else delete p[last]; }]);
    if (Array.isArray(value) && value.length > 1) out.push([`${path.join('.')} in another order`, (q) => { at(q, path).reverse(); }]);
    if (value !== null && typeof value === 'object') for (const [k, v] of Object.entries(value)) walk(v, [...path, Array.isArray(value) ? Number(k) : k]);
  };
  const q = EXAMINATION();
  for (const f of ['kind', 'source', 'answerParts', 'heldParts']) walk(q[f], [f]);
  out.push(['heldParts.0.none in place of its sentence', (x) => { x.heldParts[0] = { part: 'groups', none: true }; }]);
  out.push(['answerParts.0.besideForm added', (x) => { x.answerParts[0].besideForm = 'targetPopulation'; }]);
  return out;
}

describe('FR-CNT-02: a sign-off covers every word of the parts', () => {
  const signed = hashes(withParts());
  it('the walk reaches every field that a part, a choice and a held part can have', () => {
    const named = new Set(changes().flatMap(([w]) => w.split(' ')[0]!.split('.')).filter((k) => !/^\d+$/.test(k)));
    // From the types themselves (lib/content/answerParts.ts), so a field added later is missed here until the walk has it.
    expect([...named].sort()).toEqual([...new Set(['kind', 'source', 'answerParts', 'heldParts', ...PART_FIELDS, ...CHOICE_FIELDS, ...HELD_FIELDS])].sort());
  });
  it.each(changes())('%s: the sign-off of its stage breaks, and no other', (_what, edit) => {
    const now = hashes(withParts(edit));
    expect(now[1]).not.toBe(signed[1]);
    expect([now[0], now[2]]).toEqual([signed[0], signed[2]]);
  });
  it('a question without parts hashes as before', () => {
    const p = signOffPayload(load('5.3.0'), 'in-processing') as Json;
    for (const q of p.questions) for (const f of ['kind', 'source', 'answerParts', 'heldParts']) expect(q).not.toHaveProperty(f);
  });
  it('a value that is no part is refused, not signed as something else', () => {
    expect(() => signOffPayload(withParts((q) => { q.answerParts = 'result'; }), 'in-processing')).toThrow('question Q-IP-04 answerParts is not a list');
    expect(() => signOffPayload(withParts((q) => { q.heldParts = [null]; }), 'in-processing')).toThrow('question Q-IP-04 heldParts is not a list');
  });
});

describe("FR-CNT-02: the signer's sheet shows every word that is signed", () => {
  const sheet = (c: LoadedContent): string => renderTextTables(c, VERSION)['in-processing'];
  it('each text of the parts stands on the sheet', () => {
    const text = sheet(withParts());
    const words: string[] = [];
    const walk = (v: unknown): void => { if (typeof v === 'string') words.push(v); else if (v !== null && typeof v === 'object') Object.values(v).forEach(walk); };
    const q = EXAMINATION();
    walk([q.kind, q.source, q.heldParts.map((h: Json) => h.sentence)]);
    for (const p of q.answerParts as AnswerPart[]) walk([p.label, p.hint, p.readingLabel, p.choices]);
    for (const w of words) expect(text).toContain(w);
  });
  it.each(changes())('%s: the sheet changes too', (_what, edit) => {
    const line = (t: string): string => t.split('\n').filter((l) => !l.startsWith('Batch `')).join('\n');
    expect(line(sheet(withParts(edit)))).not.toBe(line(sheet(withParts())));
  });
});

it('a word that moves from one field of a choice to the next changes the sheet', () => {
  const sheet = (help: string, sentence: string): string => renderTextTables(withParts((q) => { Object.assign(part(q, 'result').choices[1], { help, sentence }); }), VERSION)['in-processing'];
  const body = (t: string): string => t.split('\n').filter((l) => !l.startsWith('Batch `')).join('\n');
  expect(body(sheet('H; a document prints: S1', 'S2'))).not.toBe(body(sheet('H', 'S1; a document prints: S2')));
});

describe('PARTS_OF_KIND', () => {
  it('names a list for each kind, and nothing twice', () => {
    expect(Object.keys(PARTS_OF_KIND).sort()).toEqual(['duty', 'examination', 'record', 'safeguard']);
    for (const l of Object.values(PARTS_OF_KIND)) expect(new Set(l).size).toBe(l.length);
  });
});

it('the loader keeps the fields as written', () => {
  const dir = `data/content/${VERSION}`;
  const c = buildLoadedContent(VERSION, (f) => {
    const b = readFileSync(join(dir, f));
    if (f !== 'questionBank.json') return b;
    const bank = JSON.parse(b.toString('utf8')) as Json;
    for (const s of Object.values(bank.stages) as Json[]) for (const m of s.modules) for (const q of m.questions) if (q.id === 'Q-IP-04') Object.assign(q, EXAMINATION());
    return Buffer.from(JSON.stringify(bank));
  });
  expect(c.questions.get('Q-IP-04')).toMatchObject(EXAMINATION());
});
