import { describe, expect, it } from 'vitest';
import type { DecisionVersionRow, PartTexts, Stage, StoredDecisionStatus } from '@/types/record';
import { STAGES } from '@/types/record';
import type { UserRef } from '@/types/api';
import type { FieldMap, FieldMapEntry, FieldSource } from '@/types/documents';
import { loadContent } from '@/lib/content/loader';
import { allPartLines } from '@/lib/documents/answerParts';
import { parseFieldMap } from '@/lib/documents/fieldMaps';
import { partTextsJson } from '@/lib/decision/partTexts';
import { GATE_DERIVED_NA } from '@/lib/documents/copy';
import { NOT_RECORDED, holdsRun, resolveFields, type DocumentSnapshot, type SealedDecision, type SealedStage } from '@/lib/documents/resolve';

/** The parts of an answer as a document prints them (FR-DOC-02): beside the answer, and one by itself where the map asks for it. */

const BEFORE = '0.0.3-fixture';   // no question has parts
const NOW = '0.0.5-fixture';      // Q-IP-04: result, what was missing, threshold; Q-PP-16: five parts; Q-PO-01: in place, basis
const LATER = '0.0.6-fixture';    // Q-IP-04 also asks for the basis; its concern has the same code and other words
const user: UserRef = { userId: 'u', name: 'Amina N.', formerMember: false };

interface Answer {
  status?: StoredDecisionStatus; reason?: string | null; reasonCode?: string | null; codes?: Record<string, string> | null; texts?: PartTexts; erased?: string;
  /** The version the answer was saved under. */
  under?: string;
}
function snapshot(answers: Record<string, Answer>, seals: Partial<Record<Stage, string>> = {}, over: { chosen?: Stage; derived?: Record<string, string> } = {}): DocumentSnapshot {
  const versionOf = (s: Stage): string => seals[s] ?? NOW;
  const contents = new Map([BEFORE, NOW, LATER].map((v) => [v, loadContent(v)]));
  const stages = Object.fromEntries(STAGES.map((stage, i) => {
    const decisions = new Map<string, SealedDecision>();
    for (const [questionId, a] of Object.entries(answers)) {
      const under = a.under ?? versionOf(stage);
      if (loadContent(under).questions.get(questionId)?.stage !== stage) continue;
      const has = a.codes !== null && a.under !== BEFORE && (a.status ?? 'done') !== 'not_yet' && a.status !== 'not_applicable';
      const row = {
        id: `dv-${questionId}`, stage, questionId, contentVersionId: under, versionNumber: 1, status: a.status ?? 'done', scopeAnswer: null, optionsInPlace: [],
        reasonCode: a.reasonCode ?? null, reason: a.reason === undefined ? 'Why it is so.' : a.reason, partCodes: has ? a.codes ?? {} : null,
        partTexts: has && a.erased === undefined ? partTextsJson(a.texts ?? {}) : null, declaredOn: null, declaredPrecision: null, evidenceIds: [],
      } as unknown as DecisionVersionRow;
      decisions.set(questionId, {
        row, content: { contentVersionId: under, semver: under, contentHash: 'h' }, enteredBy: user, decidedBy: { kind: 'member', user }, evidence: [], reasonErased: null,
        partTextsErased: a.erased === undefined ? null : { erasedOn: a.erased },
      });
    }
    return [stage, {
      stage, preparedFor: null, manifest: { content: { semver: versionOf(stage) } } as never, decisions, lines: [], findings: [],
      derived: new Map(Object.entries(over.derived ?? {}).filter(([q]) => loadContent(versionOf(stage)).questions.get(q)?.stage === stage)),
      seal: { kind: 'sealed', sealId: `seal-${stage}`, sealNumber: i + 1, reviewId: `r-${stage}`, reviewName: 'Review', fingerprint: 'ab'.repeat(32), sealedAt: '2027-01-05T09:00:00.000Z', sealedBy: user, sealedByRole: 'owner', enteredByPeople: 1 },
    } satisfies SealedStage];
  })) as unknown as Record<Stage, SealedStage>;
  const reviewStage = over.chosen ?? 'in-processing';
  return {
    provenance: { kind: 'sealed' }, documentType: 'model_card', reviewStage, chosen: stages[reviewStage], stages, contents,
    project: { name: 'Cough', description: null, metadata: {} }, organisationName: 'Org', today: '2027-01-06',
    erasures: { evidence: new Map(), findings: new Map(), mitigation_versions: new Map(), accepted_risks: new Map(), stage_reviews: new Map() },
  };
}
const field = (fieldId: string, ...sources: FieldSource[]): FieldMapEntry => ({ fieldId, label: fieldId, section: 'S', sources, typedAddition: false });
const answer = (questionId: string): FieldSource => ({ kind: 'record', questionId, parts: ['status', 'evidence'] });
const one = (questionId: string, part: 'threshold' | 'basis' | 'result' | 'in_place'): FieldSource => ({ kind: 'record_part', questionId, part });
const mapOf = (...fields: FieldMapEntry[]): FieldMap => ({ documentType: 'model_card', homeStage: 'in-processing', templateVersion: 't', fields });
const print = (snap: DocumentSnapshot, ...fields: FieldMapEntry[]) => resolveFields(mapOf(...fields), snap, {});
const lines = (r: ReturnType<typeof resolveFields>, id = 'X-01'): string[] => (r.fields.find((f) => f.fieldId === id)?.text ?? '').split('\n');
/** The lines of the answer's parts: what stands between its status and its evidence. */
const partLines = (r: ReturnType<typeof resolveFields>, id = 'X-01'): string[] => lines(r, id).slice(2, -1);

const RESULT = 'What the comparison showed: The team saw a difference that concerns it.';
const THRESHOLD = 'What would have concerned the team: ';
const GROUPS_HELD = 'This version does not ask which groups were compared.';

describe('the parts beside the answer', () => {
  it('a result prints with the rest of its answer: each part on a line of its own, an empty one as not recorded, a held one by its sentence', () => {
    const r = print(snapshot({ 'Q-IP-04': { codes: { result: 'concern' } } }), field('X-01', answer('Q-IP-04')));
    expect(partLines(r)).toEqual([RESULT, `${THRESHOLD}${NOT_RECORDED}`, GROUPS_HELD]);
  });

  it('a field with an empty part is counted among those with something not recorded, and a held part is no gap', () => {
    const of = (a: Answer) => print(snapshot({ 'Q-IP-04': a }), field('X-01', answer('Q-IP-04'))).notRecordedFields;
    expect(of({ codes: {}, texts: { threshold: 'Five points.' } })).toEqual(['X-01']);
    expect(of({ codes: { result: 'concern' } })).toEqual(['X-01']);
    expect(of({ codes: { result: 'concern' }, texts: { threshold: 'Five points.' } })).toEqual([]);
  });

  it('the reason stays beside a result that says the opposite', () => {
    const r = print(snapshot({ 'Q-IP-04': { codes: { result: 'none' }, reason: 'Children were misheard twice as often.' } }), field('X-01', { kind: 'record', questionId: 'Q-IP-04', parts: ['status', 'reason'] }));
    expect(lines(r)).toContain('Reason: Children were misheard twice as often.');
    expect(lines(r)).toContain('What the comparison showed: The team saw no difference that concerns it.');
  });

  it('"what was missing" prints only after the result that asks for it, filled or not', () => {
    const missing = (codes: Record<string, string>, texts?: PartTexts) => partLines(print(snapshot({ 'Q-IP-04': { codes, texts } }), field('X-01', answer('Q-IP-04')))).filter((l) => l.startsWith('What was missing'));
    expect(missing({ result: 'too_little' }, { missing: 'Only 96 people over 60.' })).toEqual(['What was missing: Only 96 people over 60.']);
    expect(missing({ result: 'too_little' })).toEqual([`What was missing: ${NOT_RECORDED}`]);
    expect([missing({ result: 'concern' }), missing({})]).toEqual([[], []]);
  });

  it.each([
    [{ before: 'yes' }, { threshold: 'A gap of 5 points.' }, 'A gap of 5 points.', 'The team set this before it saw the results.'],
    [{ before: 'no' }, { threshold: 'A gap of 5 points.' }, 'A gap of 5 points.', 'The team set this after it saw the results.'],
    [{}, { threshold: 'A gap of 5 points.' }, 'A gap of 5 points.', NOT_RECORDED],
    [{ before: 'yes' }, {}, NOT_RECORDED, 'The team set this before it saw the results.'],
  ])('the threshold and when it was set print as two: %j %j', (codes, texts, threshold, before) => {
    const r = partLines(print(snapshot({ 'Q-PP-16': { codes: { result: 'concern', ...codes }, texts } }), field('X-01', answer('Q-PP-16'))));
    expect(r).toContain(`${THRESHOLD}${threshold}`);
    expect(r).toContain(`Set before the results were seen: ${before}`);
  });

  describe('of a version that has a choice for a team with no threshold, and a check that compares no groups', () => {
    const q = structuredClone(loadContent(NOW).questions.get('Q-PP-16')!);
    q.answerParts = q.answerParts!.filter((p) => p.id !== 'groups').map((p) => (p.id === 'before' ? { ...p, choices: [...p.choices!, { code: 'not_decided', label: 'We had not decided', sentence: 'It had not decided this.' }] } : p));
    q.heldParts = [{ part: 'groups', none: true }];
    const printed = (codes: Record<string, string>, texts: PartTexts = {}) => allPartLines({ row: { id: 'v', status: 'done', partCodes: { result: 'concern', basis: 'statement', ...codes }, partTexts: partTextsJson(texts) } as unknown as DecisionVersionRow, own: q, asked: q, textsErasedOn: null });
    it('an empty threshold is no gap where the team says that it had decided none', () => {
      const p = printed({ before: 'not_decided' });
      expect(p.lines.filter((l) => l.startsWith(THRESHOLD))).toEqual([]);
      expect([p.gap, p.lines.some((l) => l.endsWith('It had not decided this.'))]).toEqual([false, true]);
      expect(printed({ before: 'yes' })).toMatchObject({ gap: true, lines: expect.arrayContaining([`${THRESHOLD}${NOT_RECORDED}`]) });
      expect(printed({ before: 'not_decided' }, { threshold: 'Five points.' }).lines).toContain(`${THRESHOLD}Five points.`);
    });
    it('nothing is said of the groups', () => { expect(printed({ before: 'yes' }).lines.join('\n')).not.toMatch(/groups|undefined/i); });
  });

  it.each([['not_yet', 'ny_planned_later'], ['not_applicable', 'na_no_human_subjects']] as const)('an answer "%s" has no part and says nothing of one', (status, reasonCode) => {
    const code = loadContent(NOW).reasonCodes.find((c) => c.status === status)?.code ?? reasonCode;
    const text = lines(print(snapshot({ 'Q-IP-04': { status, reasonCode: code } }), field('X-01', answer('Q-IP-04')))).join('\n');
    for (const s of ['What the comparison showed', 'What would have concerned', GROUPS_HELD, NOT_RECORDED]) expect(text).not.toContain(s);
  });

  it('erased texts print as one line, and the choices stay', () => {
    const r = print(snapshot({ 'Q-IP-04': { codes: { result: 'too_little' }, erased: '2027-03-02' } }), field('X-01', answer('Q-IP-04')));
    expect(partLines(r)).toEqual([
      'What the comparison showed: The team had too little information to say.', "The texts of this answer were erased on 2 Mar 2027 at the organisation's request.", GROUPS_HELD,
    ]);
  });

  it('a printed text is a source of the document, so erasing it reaches the file; an answer with no text is none', () => {
    const of = (texts?: PartTexts) => print(snapshot({ 'Q-IP-04': { codes: { result: 'concern' }, texts } }), field('X-01', answer('Q-IP-04'))).sources.filter((s) => s.field === 'partTexts');
    expect(of({ threshold: 'Five points.' })).toEqual([{ sourceTable: 'decision_versions', sourceId: 'dv-Q-IP-04', field: 'partTexts' }]);
    expect(of()).toEqual([]);
  });
});

describe('which version says what an answer should hold', () => {
  it('a stage sealed before the parts prints its answers as before, beside one sealed after', () => {
    const answers = { 'Q-PP-16': { under: BEFORE }, 'Q-IP-04': { under: BEFORE } };
    const r = print(snapshot(answers, { 'pre-processing': BEFORE }), field('X-01', answer('Q-PP-16')), field('X-02', answer('Q-IP-04')));
    expect(partLines(r, 'X-01')).toEqual([]);
    expect(partLines(r, 'X-02')).toEqual([`What the comparison showed: ${NOT_RECORDED}`, `${THRESHOLD}${NOT_RECORDED}`, GROUPS_HELD]);
  });

  it('a choice prints in the words it was answered in, and a part that the seal\'s version added is not recorded', () => {
    const r = print(snapshot({ 'Q-IP-04': { under: NOW, codes: { result: 'concern' } } }, { 'in-processing': LATER }), field('X-01', answer('Q-IP-04')));
    expect(partLines(r)).toEqual([RESULT, `${THRESHOLD}${NOT_RECORDED}`, `What this answer rests on: ${NOT_RECORDED}`, GROUPS_HELD]);
  });

  it('a part that the answer holds and the seal\'s version no longer asks for still prints, in its own words', () => {
    const r = print(snapshot({ 'Q-PO-02': { under: NOW, codes: { basis: 'record' }, texts: { in_place: 'A weekly report to the clinical lead.' } } }, { 'post-processing': LATER }, { chosen: 'post-processing' }), field('X-01', answer('Q-PO-02')));
    expect(partLines(r)).toEqual(['What this answer rests on: A record that someone else can check.', 'What is in place: A weekly report to the clinical lead.']);
  });

  it('an older seal chosen: a question of its map prints, with every part, though the answer is in a newer seal', () => {
    const r = print(snapshot({ 'Q-IP-04': { codes: { result: 'concern' }, texts: { threshold: 'Five points.' } } }, { 'pre-processing': BEFORE }, { chosen: 'pre-processing' }), field('X-01', answer('Q-IP-04')));
    expect(partLines(r)).toEqual([RESULT, `${THRESHOLD}Five points.`, GROUPS_HELD]);
  });
});

describe('a question that a layout prints only by one option of its list', () => {
  const OPTION = 'Labeling bias';
  const option = (status?: true): FieldSource => ({ kind: 'record_option', questionId: 'Q-PP-17', option: OPTION, ...(status && { status }) });
  const after = (options: string[]): string[] => {
    const s = snapshot({ 'Q-PP-17': { codes: { result: 'concern' } } }, { 'in-processing': BEFORE });
    s.stages['pre-processing']!.decisions.get('Q-PP-17')!.row.optionsInPlace.push(...options);
    return lines(print(s, field('X-01', option())));
  };

  it('prints the result after the option, ticked or not', () => {
    for (const [ticked, word] of [[[OPTION], 'Ticked'], [[], 'Not ticked']] as const) {
      const found = after([...ticked]);
      const at = found.indexOf(`${OPTION}: ${word}`);
      expect(at).toBeGreaterThan(0);
      expect(found[at + 1]).toMatch(/^What .+: .+concern/);
      expect(found.filter((l) => /concerns it/.test(l))).toHaveLength(1);
    }
  });

  it('counts the texts it prints as a source, and prints nothing more for an answer without parts', () => {
    const r = print(snapshot({ 'Q-IP-04': {}, 'Q-PP-17': { codes: { result: 'too_little' }, texts: { missing: 'The labels of one clinic.' } } }), field('X-01', option()));
    expect(r.sources).toContainEqual({ sourceTable: 'decision_versions', sourceId: 'dv-Q-PP-17', field: 'partTexts' });
    const before = lines(print(snapshot({ 'Q-PP-17': { under: BEFORE } }, { 'pre-processing': BEFORE }), field('X-01', option(true))));
    expect(before.at(-2)).toBe(`${OPTION}: Not ticked`);
  });
});

describe('one part in a field of its own', () => {
  const both = [field('X-01', answer('Q-IP-04')), field('X-02', one('Q-IP-04', 'threshold')), field('X-03', answer('Q-IP-04'))];

  it('prints the part again, and is never the first use that sends a later field to another', () => {
    const r = print(snapshot({ 'Q-IP-04': { codes: { result: 'concern' }, texts: { threshold: 'Five points.' } } }), field('X-00', one('Q-IP-04', 'threshold')), ...both);
    expect(lines(r, 'X-00')).toEqual([`${THRESHOLD}Five points.`]);
    expect(lines(r, 'X-02')).toEqual([`${THRESHOLD}Five points.`]);
    expect(partLines(r, 'X-01')).toContain(`${THRESHOLD}Five points.`);
    expect(lines(r, 'X-03')).toEqual(['See X-01']);
  });

  it('names its question where the field has another one too, so a line is never read as that one\'s', () => {
    const stem = loadContent(NOW).questions.get('Q-IP-04')!.text;
    const threshold = { 'Q-IP-04': { codes: { result: 'concern' }, texts: { threshold: 'Five points.' } } };
    const of = (answers: Record<string, Answer>) => lines(print(snapshot(answers), field('X-01', answer('Q-IP-08'), one('Q-IP-04', 'threshold'))));
    expect(of(threshold)).toEqual(['No decision is recorded for question Q-IP-08.', stem, `${THRESHOLD}Five points.`]);
    expect(of({ 'Q-IP-08': {}, ...threshold }).slice(-2)).toEqual([stem, `${THRESHOLD}Five points.`]);
    const notYet = of({ 'Q-IP-04': { status: 'not_yet', reasonCode: loadContent(NOW).reasonCodes.find((c) => c.status === 'not_yet')!.code } });
    expect(notYet[1]).toBe(stem);
    expect(notYet[2]).toMatch(/^Status: /);
    // Beside its own answer the question already stands above.
    expect(lines(print(snapshot(threshold), field('X-01', answer('Q-IP-04'), one('Q-IP-04', 'threshold')))).filter((l) => l === stem)).toHaveLength(1);
    // Two of its parts in a row have it once; a part that comes after another question has it again.
    const parts = (...sources: FieldSource[]) => lines(print(snapshot({ 'Q-IP-08': {}, ...threshold }), field('X-01', ...sources))).filter((l) => l === stem).length;
    expect(parts(answer('Q-IP-08'), one('Q-IP-04', 'result'), one('Q-IP-04', 'threshold'))).toBe(1);
    expect(parts(one('Q-IP-04', 'result'), answer('Q-IP-08'), one('Q-IP-04', 'threshold'))).toBe(2);
  });

  it('names its question by what stands directly above it, not by what the field prints elsewhere', () => {
    const text = (id: string) => loadContent(NOW).questions.get(id)!.text;
    const [own, other] = [text('Q-IP-04'), text('Q-IP-08')];
    const snap = snapshot({ 'Q-IP-08': {}, 'Q-IP-04': { codes: { result: 'concern' }, texts: { threshold: 'Five points.' } } });
    /** The question that a reader finds above the part's line. */
    const above = (...sources: FieldSource[]): string | undefined => {
      const all = lines(print(snap, field('X-00', ...sources)), 'X-00');
      return all.slice(0, all.lastIndexOf(`${THRESHOLD}Five points.`)).filter((l) => l === own || l === other).at(-1);
    };
    const part = one('Q-IP-04', 'threshold');
    expect(above(answer('Q-IP-04'), answer('Q-IP-08'), part)).toBe(own);
    const first = lines(print(snap, field('X-01', part, answer('Q-IP-04'), answer('Q-IP-08'))));
    expect(first.slice(0, 2)).toEqual([own, `${THRESHOLD}Five points.`]);
    // Its answer is only pointed to here: the question stands above the pointer, and once.
    const pointed = lines(print(snap, field('X-01', answer('Q-IP-04')), field('X-02', answer('Q-IP-08'), answer('Q-IP-04'), part)), 'X-02');
    expect(pointed.slice(-3)).toEqual([own, 'See X-01', `${THRESHOLD}Five points.`]);
  });

  it('names a question that the scope answer closed, and says each line of an answer without parts once', () => {
    const personal = loadContent(NOW).questions.get('Q-PP-16')!.text;
    const closed = { ...snapshot({ 'Q-PP-GATE-SENSITIVE': { codes: null }, 'Q-IP-04': {} }, {}, { derived: { 'Q-PP-16': 'dv-Q-PP-GATE-SENSITIVE' } }) };
    const two = [one('Q-PP-16', 'result'), one('Q-PP-16', 'threshold')];
    expect(lines(print(closed, field('X-01', answer('Q-IP-04'), ...two))).slice(-2)).toEqual([personal, GATE_DERIVED_NA]);
    const parts = [one('Q-IP-04', 'result'), one('Q-IP-04', 'threshold')];
    expect(lines(print(snapshot({ 'Q-IP-08': {} }), field('X-01', answer('Q-IP-08'), ...parts))).filter((l) => l.startsWith('No decision'))).toHaveLength(1);
    const code = loadContent(NOW).reasonCodes.find((c) => c.status === 'not_yet')!.code;
    const notYet = lines(print(snapshot({ 'Q-IP-08': {}, 'Q-IP-04': { status: 'not_yet', reasonCode: code } }), field('X-01', answer('Q-IP-08'), ...parts)));
    expect(notYet.slice(-2)).toEqual([loadContent(NOW).questions.get('Q-IP-04')!.text, notYet.at(-1)]);
    expect(notYet.filter((l) => l === notYet.at(-1))).toHaveLength(1);
  });

  it('a line that says why there is nothing belongs to its question too, and ends what stood above it', () => {
    const text = (id: string) => loadContent(NOW).questions.get(id)!.text;
    const [own, personal] = [text('Q-IP-04'), text('Q-PP-16')];
    const all = snapshot({ 'Q-IP-04': { codes: { result: 'concern' }, texts: { threshold: 'Five points.' } } });
    const snap = { ...all, stages: { ...all.stages, 'pre-processing': null } } as typeof all;
    const of = (...sources: FieldSource[]) => lines(print(snap, field('X-01', ...sources)));
    const part = one('Q-IP-04', 'threshold');
    const never = of(one('Q-PP-16', 'result'))[0];
    expect(of(answer('Q-IP-04'), one('Q-PP-16', 'result')).slice(-2)).toEqual([personal, never]);
    expect(of(part, one('Q-PP-16', 'result'), one('Q-PP-16', 'threshold'), part)).toEqual([own, `${THRESHOLD}Five points.`, personal, never, own, `${THRESHOLD}Five points.`]);
    expect(of(part, answer('Q-PP-16'), part)).toEqual([own, `${THRESHOLD}Five points.`, personal, never, own, `${THRESHOLD}Five points.`]);
    // Two questions of a stage that was never sealed: each has its line.
    expect(of(part, one('Q-PP-16', 'result'), one('Q-PP-13', 'result')).slice(-4)).toEqual([personal, never, text('Q-PP-13'), never]);
    // A text typed for the document comes between.
    const typed = resolveFields({ documentType: 'model_card', fields: [field('X-01', part, { kind: 'typed' }, part)] } as never, snap, { 'X-01': 'Typed.' });
    const after = typed.fields[0].text!.split('\n');
    expect(after.slice(after.indexOf('Typed.') + 2)).toEqual([own, `${THRESHOLD}Five points.`]);
  });

  it('the answer of a question that the scope answer closed and a part of it say so once', () => {
    const closed = { ...snapshot({ 'Q-PP-GATE-SENSITIVE': { codes: null }, 'Q-IP-04': {} }, {}, { derived: { 'Q-PP-16': 'dv-Q-PP-GATE-SENSITIVE' } }) };
    expect(lines(print(closed, field('X-01', answer('Q-IP-04'), answer('Q-PP-16'), one('Q-PP-16', 'threshold')))).filter((l) => l === GATE_DERIVED_NA)).toHaveLength(1);
  });

  it('"See" another field stands under the question it is about, and is said once', () => {
    const snap = snapshot({ 'Q-IP-04': { codes: { result: 'concern' }, texts: { threshold: '5 points' } }, 'Q-IP-08': {}, 'Q-IP-05': {} });
    const text = (id: string) => loadContent(NOW).questions.get(id)!.text;
    const earlier = field('X-00', answer('Q-IP-08'), answer('Q-IP-05'));
    expect(lines(print(snap, earlier, field('X-01', one('Q-IP-04', 'threshold'), answer('Q-IP-08'), answer('Q-IP-05'))))).toEqual([
      text('Q-IP-04'), `${THRESHOLD}5 points`, text('Q-IP-08'), 'See X-00', text('Q-IP-05'), 'See X-00',
    ]);
    // A field without a part says it as it did.
    expect(lines(print(snap, earlier, field('X-01', answer('Q-IP-08'), answer('Q-IP-05'))))).toEqual(['See X-00', 'See X-00']);
  });

  it('a text of several lines is said once, as a text of one line is', () => {
    const texts = { threshold: '5 points\nor 3 for children' };
    const snap = snapshot({ 'Q-IP-04': { codes: { result: 'concern' }, texts }, 'Q-IP-08': {} });
    const printed = lines(print(snap, field('X-01', answer('Q-IP-04'), one('Q-IP-04', 'threshold'), answer('Q-IP-08'))));
    expect(printed.filter((l) => l === 'or 3 for children')).toHaveLength(1);
    // Two texts that share a line are two texts; so are the same lines in another order, or with another line between.
    expect(holdsRun(['a', 'b', 'c'], ['b', 'c'])).toBe(true);
    for (const run of [['x', 'c'], ['b', 'x'], ['c', 'b'], ['a', 'c'], ['c', 'd']]) expect(holdsRun(['a', 'b', 'c'], run), run.join()).toBe(false);
    // A text that only begins like one that stands there is another text.
    const longer = snapshot({ 'Q-IP-04': { codes: { result: 'concern' }, texts: { threshold: '5 points' } } }, {}, {});
    longer.stages['in-processing']!.decisions.get('Q-IP-04')!.row.reason = `x\n${THRESHOLD}5 points or more`;
    expect(lines(print(longer, field('X-01', { kind: 'record', questionId: 'Q-IP-04', parts: ['reason'] }, one('Q-IP-04', 'threshold')))).filter((l) => l === `${THRESHOLD}5 points`)).toHaveLength(1);
  });

  it('in every field of up to four sources, each line stands under its own question and none is said twice running', () => {
    const text = (id: string) => loadContent(NOW).questions.get(id)!.text;
    const [A, B, C, D, E] = ['Q-IP-04', 'Q-PP-16', 'Q-PP-13', 'Q-PO-01', 'Q-IP-08'];
    const answers: Record<string, Answer> = {
      [A]: { codes: { result: 'concern' }, texts: { threshold: 'Five points.' } }, [E]: {}, [D]: { codes: {}, texts: { in_place: 'Placed.' } }, 'Q-PP-GATE-SENSITIVE': { codes: null },
    };
    const closed = snapshot(answers, {}, { derived: { [B]: 'dv-Q-PP-GATE-SENSITIVE', [C]: 'dv-Q-PP-GATE-SENSITIVE' } });
    const never = { ...closed, stages: { ...closed.stages, 'pre-processing': null } } as typeof closed;
    const pool: FieldSource[] = [answer(A), answer(B), answer(E), answer(C), one(A, 'threshold'), one(B, 'result'), one(B, 'threshold'), one(C, 'result'), one(D, 'in_place'), { kind: 'typed' }];
    const stems = new Map([A, B, C, D, E].map((q) => [text(q), q]));
    const gap = lines(print(never, field('X-01', one(B, 'result'))))[0];
    const faults: string[] = [];
    let fields = 0;
    const walk = (sources: FieldSource[]) => {
      if (sources.some((s) => s.kind === 'record_part')) {
        for (const [snap, before] of [[closed, []], [never, []], [closed, [field('X-00', answer(E), answer(B))]]] as const) {
          fields += 1;
          const said = resolveFields(mapOf(...before, field('X-01', ...sources)), snap, { 'X-01': 'Typed.' }).fields.at(-1)!.text!.split('\n');
          const asked = new Set(sources.flatMap((s) => ('questionId' in s ? [s.questionId] : [])));
          const name = sources.map((s) => ('questionId' in s ? `${s.questionId}${s.kind === 'record_part' ? `.${s.part}` : ''}` : s.kind)).join(' + ');
          const fault = (what: string) => faults.push(`${snap === never ? 'never sealed' : before.length > 0 ? 'printed before' : 'closed'}: ${name}: ${what}`);
          said.forEach((l, i) => { if (i > 0 && said[i - 1] === l) fault(`"${l.slice(0, 40)}" twice running`); });
          if (asked.size + (sources.some((s) => s.kind === 'typed') ? 1 : 0) < 2) continue;   // a field about one question alone needs no name for it
          if (said.length === 1) continue;   // nothing at all is recorded: the field says so once, for all of it
          let under: string | undefined;
          for (const l of said) {
            if (stems.has(l)) under = stems.get(l);
            else if (l === 'Typed.') under = undefined;
            else if (l.startsWith(THRESHOLD) && under !== A) fault('a text of A elsewhere');
            else if (l === 'See X-00' && under !== E && under !== B) fault(`"See" said of ${under}`);
            else if (l.endsWith('Placed.') && under !== D) fault('a text of D elsewhere');
            else if ((l === GATE_DERIVED_NA || l === gap) && under !== B && under !== C) fault(`"${l.slice(0, 40)}" said of ${under}`);
          }
          for (const q of asked) if (!said.some((l) => stems.get(l) === q)) fault(`${q} is not named`);
        }
      }
      if (sources.length < 4) for (const s of pool) if (!sources.includes(s)) walk([...sources, s]);
    };
    walk([]);
    expect(fields).toBeGreaterThan(14_000);
    expect([...new Set(faults)].slice(0, 12)).toEqual([]);
  }, 60_000);

  it('a printed text is a source of the document though no other field prints the answer', () => {
    const of = (texts?: PartTexts) => print(snapshot({ 'Q-IP-04': { codes: { result: 'concern' }, texts } }), field('X-01', one('Q-IP-04', 'threshold'))).sources.filter((s) => s.field === 'partTexts');
    expect(of({ threshold: 'Five points.' })).toEqual([{ sourceTable: 'decision_versions', sourceId: 'dv-Q-IP-04', field: 'partTexts' }]);
    expect(of()).toEqual([]);
  });

  it('says why there is none: empty, held back, erased, or asked before the platform had it', () => {
    const of = (a: Answer, source: FieldSource, seals?: Partial<Record<Stage, string>>) => {
      const r = print(snapshot({ 'Q-IP-04': a, 'Q-PO-02': a }, seals), field('X-01', source));
      return { text: lines(r).join('\n'), gap: r.notRecordedFields };
    };
    const t = one('Q-IP-04', 'threshold');
    expect(of({ codes: {} }, t)).toEqual({ text: `${THRESHOLD}${NOT_RECORDED}`, gap: ['X-01'] });
    expect(of({ codes: {}, erased: '2027-03-02' }, t).text).toBe("The texts of this answer were erased on 2 Mar 2027 at the organisation's request.");
    expect(of({ codes: {} }, one('Q-PO-02', 'in_place'), { 'post-processing': LATER }).text).toBe('This version does not ask what is in place or who runs it.');
    expect(of({ under: BEFORE }, t, { 'in-processing': BEFORE }).text).toBe('The platform did not ask for this yet when the question was answered.');
  });

  it('gives the answer where the answer has no parts, and never "Not recorded" for the part', () => {
    const code = (s: string) => loadContent(NOW).reasonCodes.find((c) => c.status === s)!;
    for (const status of ['not_yet', 'not_applicable'] as const) {
      const r = print(snapshot({ 'Q-IP-04': { status, reasonCode: code(status).code, reason: 'Private words.' } }), field('X-01', one('Q-IP-04', 'threshold')));
      const label = loadContent(NOW).questions.get('Q-IP-04')!.answerLabels![status];
      expect(lines(r)).toEqual([`Status: ${label} (${code(status).label})`]);
      expect(r.notRecordedFields).toEqual([]);
    }
  });

  it('follows the rules of any other question: no answer, and one that the scope answer leaves out', () => {
    expect(print(snapshot({}), field('X-01', one('Q-IP-04', 'threshold')))).toMatchObject({ fields: [{ text: null }], notRecordedFields: ['X-01'] });
    const gate = { ...snapshot({ 'Q-PP-GATE-SENSITIVE': { codes: null }, 'Q-IP-04': {} }, {}, { derived: { 'Q-PP-16': 'dv-Q-PP-GATE-SENSITIVE' } }) };
    expect(lines(print(gate, field('X-01', one('Q-PP-16', 'threshold'))))).toEqual([GATE_DERIVED_NA]);
  });
});

describe('the map check', () => {
  const parse = (source: object, v = NOW) => () => parseFieldMap({ documentType: 'model_card', fields: [field('X-01', source as FieldSource)] }, loadContent(v));
  it('takes a part that the question asks for or holds back', () => {
    expect(parse(one('Q-IP-04', 'threshold'))).not.toThrow();
    expect(parse(one('Q-PO-02', 'in_place'), LATER)).not.toThrow();
  });
  it.each([
    ['a part of no kind of its question', one('Q-IP-04', 'basis'), /question Q-IP-04 has no part "basis"/],
    ['a question without parts', one('Q-IP-08' as never, 'result'), /question Q-IP-08 has no part "result"/],
    // It stands beside its result only: under any other result there is nothing it could say.
    ['what was missing', { kind: 'record_part', questionId: 'Q-IP-04', part: 'missing' }, /part missing/],
    ['another key', { ...one('Q-IP-04', 'threshold'), parts: [] }, /no key "parts"/],
  ])('refuses %s', (_n, source, message) => {
    expect(parse(source)).toThrow(message);
  });
});
