import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { PART_MESSAGES } from '@/lib/decision/copy';
import { parseParts } from '@/lib/decision/parts';
import { panelQuestion } from '@/lib/question/panelQuestion';
import type { DecisionDraft } from '@/lib/question/draft';
import type { QuestionPanelData } from '@/lib/question/panel';
import type { DecisionVersionView } from '@/types/api';
import type { LoadedQuestion, QuestionBankFile } from '@/types/content';
import type { AnswerParts, FieldError } from '@/types/record';

/** The parts of an answer on the question page (FR-DEC-01): what the page is given, what shows, what is kept and what a save sends. */
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh() {} }), usePathname: () => '/x', useParams: () => ({ slug: 'acme' }) }));
const { DecisionFields, fieldTarget } = await import('@/components/decision/DecisionFields');
const { answerDiffers } = await import('@/components/decision/DecisionForm');
const { adoptDraft, draftErrors, draftFromCurrent, isDraftValue, patchDraft, restoreDraft, toSaveBody } = await import('@/lib/question/draft');

const bank = JSON.parse(readFileSync('__tests__/fixtures/content/0.0.5-fixture/questionBank.json', 'utf8')) as QuestionBankFile;
const loaded = (id: string): LoadedQuestion => {
  for (const [stage, s] of Object.entries(bank.stages)) for (const m of s.modules) {
    const q = m.questions.find((x) => x.id === id);
    if (q !== undefined) return { ...q, stage, moduleId: m.id, moduleTitle: m.title, order: 1 } as unknown as LoadedQuestion;
  }
  throw new Error(id);
};
const panel = (id: string, more: Partial<QuestionPanelData> = {}): QuestionPanelData => {
  const q = panelQuestion(loaded(id));
  return {
    orgSlug: 'acme', projectId: 'p1', projectArchived: false, stage: loaded(id).stage, question: q, runningQuestion: q,
    position: { index: 1, total: 24, previousId: null, nextId: null }, current: null, historyCount: 0, seals: [],
    reasonCodes: [{ code: 'ny_planned', status: 'not_yet', label: 'Planned', useWhen: '', reasonMustSay: '' }],
    members: [], viewer: { userId: 'u-me', name: 'Amina N.', role: 'assessor' }, canWrite: true, canRaiseFinding: true, lastOwnSaveDate: null,
    openFinding: null, consequence: { kind: 'none' }, gateAnswer: null, contentSemver: '0.0.5-fixture', orgId: 'o1', notApplicablePrints: 'model_card', ...more,
  };
};
const TODAY = { day: '29', month: '12', year: '2026' };
const saved = (parts: AnswerParts | null, more: Partial<DecisionVersionView> = {}): DecisionVersionView => ({
  id: 'v1', versionNumber: 1, status: 'done', scopeAnswer: null, optionsInPlace: [], reasonCode: null, reason: 'Compared by sex.', parts, partTextsErased: null, reasonErased: null,
  decidedBy: { kind: 'member', user: { userId: 'u-me', name: 'Amina N.', formerMember: false } }, declaredDate: '2026-12-29', evidence: [],
  content: { semver: '0.0.5-fixture' }, ...more,
} as unknown as DecisionVersionView);
const IP04 = panel('Q-IP-04');
const draft = (data: QuestionPanelData, more: Partial<DecisionDraft> = {}): DecisionDraft => ({ ...draftFromCurrent(data, TODAY), ...more });
const html = (data: QuestionPanelData, more: Partial<DecisionDraft> = {}, errors: FieldError[] = []) =>
  renderToStaticMarkup(<DecisionFields data={data} value={draft(data, more)} errors={errors} disabled={false} onChange={() => {}} whoWhenOpen={false} onOpenWhoWhen={() => {}} />);
const partsOnPage = (h: string) => [...new Set([...h.matchAll(/ name="part-([a-z_]+)"/g)].map((m) => m[1]))];
const of = (codes: AnswerParts['codes'], texts: AnswerParts['texts'] = {}): AnswerParts => ({ codes, texts });
const body = (data: QuestionPanelData, more: Partial<DecisionDraft>) => toSaveBody(draft(data, more), data, null);

describe('what the page is given', () => {
  it('the parts the form asks for, without the texts no screen of it shows', () => {
    const q = panelQuestion(loaded('Q-IP-04'));
    expect(q.answerParts?.map((p) => p.id)).toEqual(['result', 'missing', 'threshold']);
    expect(q.answerParts?.[0]?.choices?.map((c) => c.meaning)).toEqual(['none', 'concern', 'too_little']);
    const text = JSON.stringify(q);
    for (const gone of ['Fixture source', '"kind"', '"heldParts"', '"sentence"', '"gapSentence"']) expect(text).not.toContain(gone);
  });

  it('a question without parts is given as before', () => {
    const q = loaded('Q-IP-05');
    const { gapSentence: _gap, ...rest } = q;
    expect(panelQuestion(q)).toEqual(rest);
  });
});

describe('what shows', () => {
  it('under "Yes" and "Partly" the parts of the question, after the reason; under the other answers none', () => {
    for (const status of ['done', 'partly'] as const) {
      const h = html(IP04, { status });
      expect(partsOnPage(h), status).toEqual(['result', 'threshold']);
      expect(h.indexOf('id="decision-reason"')).toBeLessThan(h.indexOf('name="part-result"'));
    }
    for (const status of ['not_yet', 'not_applicable', null] as const) expect(html(IP04, { status }), String(status)).not.toContain('answer-parts');
  });

  it('each kind asks for its own', () => {
    expect(partsOnPage(html(panel('Q-PO-01'), { status: 'done' }))).toEqual(['in_place', 'basis']);
    expect(partsOnPage(html(panel('Q-PP-21'), { status: 'done' }))).toEqual(['basis']);
    expect(partsOnPage(html(panel('Q-PP-16'), { status: 'done' }))).toEqual(['result', 'threshold', 'before', 'basis']);
    expect(html(panel('Q-IP-05'), { status: 'done' })).not.toContain('answer-parts');
  });

  it('what was missing shows only after the result that means too little, and its arrival is said in a region that was there', () => {
    const at = (code?: string) => html(IP04, { status: 'done', parts: of(code === undefined ? {} : { result: code }, { missing: 'only 3 recordings' }) });
    for (const code of [undefined, 'none', 'concern']) {
      expect(partsOnPage(at(code)), String(code)).not.toContain('missing');
      expect(at(code)).toContain('<p role="status" class="visually-hidden"></p>');
    }
    expect(partsOnPage(at('too_little'))).toEqual(['result', 'missing', 'threshold']);
    expect(at('too_little')).toMatch(/<textarea[^>]*id="decision-part-missing"[^>]*>only 3 recordings<\/textarea>/);
    expect(at('too_little')).toContain('<p role="status" class="visually-hidden">The box &quot;What was missing for a firm answer?&quot; is now below.</p>');
  });

  it('optional is said once, with the document that prints an empty part', () => {
    const exam = html(IP04, { status: 'done' });
    expect(exam).toContain('<h3 id="answer-parts-heading" class="answer-parts__heading">What you found (optional)</h3>');
    expect(exam).toContain('You can save at any point. A part left empty prints as “Not recorded” in the model card.');
    expect(exam.match(/optional/g), 'the reason says it too').toHaveLength(2);
    expect(html(panel('Q-PO-01'), { status: 'done' })).toContain('The next two parts are optional. A part left empty prints as “Not recorded” in the model card.');
    expect(html(panel('Q-PP-21', { notApplicablePrints: 'data_card' }), { status: 'done' })).toContain('The next part is optional. Left empty, it prints as “Not recorded” in the data card.');
    expect(html(panel('Q-PP-21', { notApplicablePrints: 'both' }), { status: 'done' })).toContain('in the data card and the model card.');
  });

  it('a choice can be cleared, by a button whose name says which', () => {
    const none = html(IP04, { status: 'done' });
    expect(none).not.toContain('Clear this choice');
    expect(html(IP04, { status: 'done', parts: of({ result: 'concern' }) })).toMatch(/<button type="button"[^>]*aria-label="Clear this choice: What did the comparison show\?"[^>]*>Clear this choice<\/button>/);
  });

  it('no part is chosen for the person, and nothing names the kind of question', () => {
    const h = html(panel('Q-PP-16'), { status: 'done' });
    expect(h.match(/<input[^>]*name="part-[^>]*>/g)?.filter((x) => x.includes('checked'))).toEqual([]);
    for (const word of ['examination', 'safeguard', 'Fixture source', 'duty']) expect(h).not.toContain(word);
  });

  it('an error stands at its part and the summary can lead there', () => {
    const errors = [{ field: 'parts.threshold', message: PART_MESSAGES.tooLong('X', 4001) }, { field: 'parts.result', message: PART_MESSAGES.notInList('Y') }];
    const h = html(IP04, { status: 'done' }, errors);
    expect(h).toMatch(/<textarea[^>]*id="decision-part-threshold"[^>]*aria-describedby="[^"]*decision-part-threshold-error"/);
    expect(h).toContain('id="part-result-error"');
    for (const e of errors) expect(h).toContain(`id="${fieldTarget(e.field, IP04.runningQuestion)}"`);
    expect(fieldTarget('reason', IP04.runningQuestion)).toBe('decision-reason');
    expect(fieldTarget('parts.groups', IP04.runningQuestion), 'a part the question does not ask for').toBeUndefined();
  });
});

describe('what a save sends', () => {
  it('the set, even empty, under "Yes" and "Partly"; trimmed of what is blank or not shown', () => {
    expect(body(IP04, { status: 'done' }).parts).toEqual({ codes: {}, texts: {} });
    expect(body(IP04, { status: 'partly', parts: of({ result: 'concern' }, { missing: 'only 3 recordings', threshold: '  ' }) }).parts).toEqual(of({ result: 'concern' }));
    expect(body(IP04, { status: 'done', parts: of({ result: 'too_little' }, { missing: 'only 3 recordings' }) }).parts).toEqual(of({ result: 'too_little' }, { missing: 'only 3 recordings' }));
  });

  it('no key under the other answers, on a question without parts, and for a draft whose page never showed them', () => {
    const typed = { parts: of({ result: 'concern' }, { threshold: '5 points' }) };
    expect(body(IP04, { status: 'not_yet', ...typed })).not.toHaveProperty('parts');
    expect(body(panel('Q-IP-05'), { status: 'done' })).not.toHaveProperty('parts');
    const old = draft(IP04, { status: 'done' });
    delete old.parts;
    expect(toSaveBody(old, IP04, null)).not.toHaveProperty('parts');
  });

  it('what the form sends is what the server takes, for every question of the test content that has parts', () => {
    const ids = Object.values(bank.stages).flatMap((s) => s.modules).flatMap((m) => m.questions).filter((q) => q.answerParts !== undefined).map((q) => q.id);
    expect(ids.length).toBeGreaterThan(10);
    for (const id of ids) {
      const data = panel(id);
      const parts = loaded(id).answerParts!;
      const texts = Object.fromEntries(parts.filter((p) => p.type === 'text').map((p) => [p.id, `Text of ${p.id}`]));
      const others = Object.fromEntries(parts.filter((p) => p.type === 'choice' && p.id !== 'result').map((p) => [p.id, p.choices![0]!.code]));
      for (const code of [undefined, ...(parts.find((p) => p.id === 'result')?.choices ?? []).map((c) => c.code)]) {
        const sent = body(data, { status: 'done', parts: { codes: { ...others, ...(code !== undefined && { result: code }) }, texts } }).parts;
        expect(parseParts(sent, loaded(id), 'done'), `${id} ${code}`).toEqual({ parts: sent });
      }
    }
  });

  it('the browser finds the same errors as the server before it sends', () => {
    const long = draft(IP04, { status: 'done', parts: of({}, { threshold: 'x'.repeat(4001) }) });
    expect(draftErrors(long, IP04, new Date())).toEqual([{ field: 'parts.threshold', message: PART_MESSAGES.tooLong('What size of difference would have concerned you?', 4001) }]);
    expect(draftErrors({ ...long, parts: of({}, { threshold: '😀'.repeat(4000) }) }, IP04, new Date())).toEqual([]);
    expect(draftErrors({ ...long, status: 'not_yet', reasonCode: 'ny_planned', reason: 'Later.' }, IP04, new Date()), 'not sent, so not an error').toEqual([]);
  });
});

describe('what the browser keeps', () => {
  it('a change of answer or of result keeps what was typed', () => {
    const typed = draft(IP04, { status: 'done', parts: of({ result: 'too_little' }, { missing: 'only 3 recordings' }) });
    const other = patchDraft(typed, { status: 'not_yet', reasonCode: null });
    expect(patchDraft(other, { status: 'done' }).parts).toEqual(typed.parts);
  });

  it('the form opens with the saved parts, and with empty ones on an answer from before', () => {
    const parts = of({ result: 'concern' }, { threshold: '5 points' });
    expect(draftFromCurrent({ ...IP04, current: saved(parts) }, TODAY).parts).toEqual(parts);
    expect(draftFromCurrent({ ...IP04, current: saved(null) }, TODAY).parts).toEqual(of({}));
    expect(draftFromCurrent(panel('Q-IP-05', { current: saved(null) }), TODAY)).not.toHaveProperty('parts');
  });

  it('a stored draft brings them back; one of a build before has empty ones and still opens', () => {
    const typed = draft(IP04, { status: 'done', parts: of({ result: 'concern' }, { threshold: '5 points' }) });
    expect(restoreDraft(JSON.parse(JSON.stringify(typed)), IP04, TODAY, true)?.parts).toEqual(typed.parts);
    const old = { ...draft(IP04, { status: 'done', reason: 'Compared by sex.' }), contentSemver: '0.0.3-fixture' };
    delete old.parts;
    const back = adoptDraft(restoreDraft(JSON.parse(JSON.stringify(old)), IP04, TODAY, true)!, IP04, true);
    expect(back).toMatchObject({ status: 'done', reason: 'Compared by sex.', parts: { codes: {}, texts: {} } });
    expect(toSaveBody(back, IP04, null).parts).toEqual({ codes: {}, texts: {} });
  });

  it('a stored value whose parts are not two lists of texts is no draft', () => {
    const d = draft(IP04, { status: 'done' });
    expect(isDraftValue(d)).toBe(true);
    for (const parts of [null, [], {}, { codes: {} }, { codes: { result: 1 }, texts: {} }, { codes: {}, texts: { threshold: null } }, { codes: [], texts: {} }]) expect(isDraftValue({ ...d, parts }), JSON.stringify(parts)).toBe(false);
  });

  it('one changed part is a different answer, and a part that is not sent is not', () => {
    const data = { ...IP04, current: saved(of({ result: 'concern' }, { threshold: '5 points' })) };
    const same = draftFromCurrent(data, TODAY);
    expect(answerDiffers(same, data)).toBe(false);
    expect(answerDiffers({ ...same, parts: of({ result: 'none' }, { threshold: '5 points' }) }, data)).toBe(true);
    expect(answerDiffers({ ...same, parts: of({ result: 'concern' }, { threshold: '6 points' }) }, data)).toBe(true);
    expect(answerDiffers({ ...same, parts: of({ result: 'concern' }, { threshold: '5 points', missing: 'x' }) }, data)).toBe(false);
  });
});
