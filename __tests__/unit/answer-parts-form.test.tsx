import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { PART_MESSAGES } from '@/lib/decision/copy';
import { DECISION_FORM_COPY } from '@/lib/decision/form/copy';
import { parseParts } from '@/lib/decision/parts';
import { panelQuestion } from '@/lib/question/panelQuestion';
import { buildStageRows } from '@/lib/question/stageList';
import type { LostPart } from '@/lib/question/changedSince';
import type { DecisionDraft } from '@/lib/question/draft';
import type { QuestionPanelData } from '@/lib/question/panel';
import type { DecisionVersionView } from '@/types/api';
import type { LoadedQuestion, QuestionBankFile } from '@/types/content';
import type { AnswerParts, FieldError } from '@/types/record';

/** The parts of an answer on the question page (FR-DEC-01): what the page is given, what shows, what is kept and what a save sends. */
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh() {} }), usePathname: () => '/x', useParams: () => ({ slug: 'acme' }) }));
const { DecisionFields, fieldTarget } = await import('@/components/decision/DecisionFields');
const { AnswerBoxes: AnswerPartFields } = await import('@/components/decision/AnswerPartsWithGroups');
// The form fetches the boxes when they are asked for; here they are on the page from the start.
await (await import('@/components/decision/AnswerPartsOnDemand')).loadAnswerParts();
const { answerDiffers } = await import('@/components/decision/DecisionForm');
const { ChangedSince } = await import('@/components/decision/ChangedSince');
const { adoptDraft, draftErrors, draftFromCurrent, isDraftValue, patchDraft, restoreDraft, toSaveBody } = await import('@/lib/question/draft');

const bankOf = (semver: string) => JSON.parse(readFileSync(`__tests__/fixtures/content/${semver}/questionBank.json`, 'utf8')) as QuestionBankFile;
const loaded = (id: string, semver = '0.0.5-fixture'): LoadedQuestion => {
  for (const [stage, s] of Object.entries(bankOf(semver).stages)) for (const m of s.modules) {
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

  it('a question without parts is given whole, without what nothing on the page reads', () => {
    const q = loaded('Q-IP-05');
    const gone = ['gapSentence', 'optionGapMap', 'principle', 'gaps', 'controlsNotSuggested', 'controlsForProblem', 'primaryArea', 'moduleId', 'needsUse'];
    expect(panelQuestion(q)).toEqual(Object.fromEntries(Object.entries(q).filter(([k]) => !gone.includes(k))));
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
    // The region is on the page before any part shows, so a change of answer that brings the box back is read out too.
    expect(html(IP04, { status: 'not_yet' })).toContain('<p role="status" class="visually-hidden"></p>');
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
    expect(exam).toContain('You can save at any point. A part left empty prints as &quot;Not recorded&quot; in the model card.');
    expect(exam.match(/optional/g), 'the reason says it too').toHaveLength(2);
    expect(html(panel('Q-PO-01'), { status: 'done' })).toContain('The next parts are optional. A part left empty prints as &quot;Not recorded&quot; in the model card.');
    expect(html(panel('Q-PP-21', { notApplicablePrints: 'data_card' }), { status: 'done' })).toContain('The next part is optional. Left empty, it prints as &quot;Not recorded&quot; in the data card.');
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

  it('"Save all" on the stage list sends the same as the question page, with only the list\'s row to go by', () => {
    const row = buildStageRows({ questions: [loaded('Q-IP-04')], current: new Map(), gate: null, openFindingsByQuestion: new Map(), changed: [], reworded: [] })[0];
    expect(row.missingAfter).toBe('too_little');
    for (const result of ['concern', 'too_little']) {
      const d = draft(IP04, { status: 'done', parts: of({ result }, { missing: 'only 3 recordings', threshold: '5 points' }) });
      const listed = toSaveBody(d, { stage: IP04.stage, question: { id: 'Q-IP-04', type: row.questionType }, missingAfter: row.missingAfter }, null);
      expect(listed, result).toEqual(toSaveBody(d, IP04, null));
      expect('missing' in (listed.parts?.texts ?? {}), result).toBe(result === 'too_little');
    }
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
    const ids = Object.values(bankOf('0.0.5-fixture').stages).flatMap((s) => s.modules).flatMap((m) => m.questions).filter((q) => q.answerParts !== undefined).map((q) => q.id);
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

describe('erasing', () => {
  const E = DECISION_FORM_COPY.parts;
  it('a form that opens from an answer whose texts were erased says so once, above the empty boxes', () => {
    const data = panel('Q-IP-04', { current: { ...saved(of({ result: 'concern' })), partTextsErased: { erasedOn: '2027-03-02' } } as unknown as DecisionVersionView });
    const h = html(data);
    const line = `${E.erased} Text erased on 2 Mar 2027 at your organisation&#x27;s request.`;
    expect(h.split(line)).toHaveLength(2);
    expect(h.indexOf(line)).toBeLessThan(h.indexOf('name="part-result"'));
    expect(html(IP04, { status: 'done' })).not.toContain(E.erased);
    // With the person's own text in a box they are not empty, and the text is not the erased one.
    const typed = html(data, { status: 'done', parts: of({ result: 'concern' }, { threshold: 'Typed since.' }) });
    expect(typed).not.toContain(E.erased);
    expect(typed).toContain('The saved texts of this answer were erased on 2 Mar 2027 at your organisation&#x27;s request. The text in the boxes is not saved yet.');
  });
  it('the boxes say what erasing takes and what it leaves, where there is a box', () => {
    expect(html(IP04, { status: 'done' })).toContain(E.erasing.replaceAll("'", '&#x27;'));
    const basisOnly = { ...IP04, runningQuestion: { ...IP04.runningQuestion, answerParts: IP04.runningQuestion.answerParts!.filter((p) => p.type === 'choice') } };
    expect(html(basisOnly, { status: 'done' })).not.toContain(E.erasing.slice(0, 30));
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

  describe('when the question changed', () => {
    /** The page of a question that now runs in another version; its saved answer, if any, is of 0.0.5. */
    const later = (id: string, semver: string, current: DecisionVersionView | null = null): QuestionPanelData =>
      panel(id, { runningQuestion: panelQuestion(loaded(id, semver)), contentSemver: semver, current, ...(current === null && { question: panelQuestion(loaded(id, semver)) }) });
    const reopened = (d: DecisionDraft, data: QuestionPanelData) => adoptDraft(restoreDraft(JSON.parse(JSON.stringify(d)), data, TODAY, true)!, data, true);
    const form = (data: QuestionPanelData, d: DecisionDraft) => renderToStaticMarkup(<ChangedSince value={d} outdated="" />);
    const labelOf = (id: string, part: string, semver = '0.0.5-fixture') => loaded(id, semver).answerParts!.find((p) => p.id === part)!.label;
    const concern = (semver = '0.0.5-fixture') => loaded('Q-IP-04', semver).answerParts!.find((p) => p.id === 'result')!.choices!.find((c) => c.code === 'concern')!.label;
    const group = (data: QuestionPanelData, d: DecisionDraft) => renderToStaticMarkup(<AnswerPartFields parts={data.runningQuestion.answerParts!} value={d.parts!} lost={d.sinceTyped?.lostParts} errors={[]} disabled={false} prints={undefined} onChange={() => {}} />);
    const IN_PLACE = 'A weekly report to the clinical lead.';

    it('a typed text of a part that is no longer asked is taken out and shown, and the answer can be saved', () => {
      const data = later('Q-PO-02', '0.0.6-fixture');
      const back = reopened(draft(panel('Q-PO-02'), { status: 'done', reason: 'We check it.', parts: of({ basis: 'record' }, { in_place: IN_PLACE }) }), data);
      expect(back.parts).toEqual(of({ basis: 'record' }));
      expect(draftErrors(back, data, new Date('2026-12-29T12:00:00Z')).filter((e) => e.field.startsWith('parts'))).toEqual([]);
      expect(form(data, back)).toContain(IN_PLACE);
      // A second opening finds the same: neither the answer nor what was taken out is lost.
      expect(reopened(back, data)).toEqual(back);
    });

    it('a saved result whose choice is gone is said, in the words it was chosen in', () => {
      const data = later('Q-IP-04', '0.0.7-fixture', saved(of({ result: 'concern' }, { threshold: '5 points' })));
      const opened = draftFromCurrent(data, TODAY);
      expect(opened.parts).toEqual(of({}, { threshold: '5 points' }));
      const chosen = loaded('Q-IP-04').answerParts!.find((p) => p.id === 'result')!.choices!.find((c) => c.code === 'concern')!.label;
      expect(form(data, opened)).toContain(chosen);
    });

    it('so is a typed one, whose words this page does not have', () => {
      const data = later('Q-IP-04', '0.0.7-fixture');
      const back = reopened(draft(IP04, { status: 'done', parts: of({ result: 'concern' }, { threshold: '5 points' }) }), data);
      expect(back.parts).toEqual(of({}, { threshold: '5 points' }));
      expect(form(data, back)).toContain(`The choice under &quot;${labelOf('Q-IP-04', 'result', '0.0.7-fixture')}&quot; was taken out when the question changed.`);
    });

    it('the group with the emptied choice says so until one is made, and the notice then drops it', () => {
      const data = later('Q-IP-04', '0.0.7-fixture', saved(of({ result: 'concern' })));
      const opened = draftFromCurrent(data, TODAY);
      expect(group(data, opened)).toContain(`&quot;${concern()}&quot; was taken out when the question changed. Choose the one that fits now.`);
      const chosen = patchDraft(opened, { parts: of({ result: data.runningQuestion.answerParts!.find((p) => p.id === 'result')!.choices![0].code }) });
      expect(group(data, chosen)).not.toContain('taken out');
      expect(form(data, chosen)).toBe('');
    });

    it('nobody is told that they chose what someone else saved, nor to choose where the answer has no parts', () => {
      const data = later('Q-IP-04', '0.0.7-fixture', saved(of({ result: 'concern' })));
      const said = form(data, patchDraft(draftFromCurrent(data, TODAY), { status: 'not_yet', reasonCode: null }));
      // An answer without parts has no choice to say anything about.
      expect(said).toBe('');
    });

    it('a later version that has the box again puts its text back; a choice is left for the person to make', () => {
      const chosen = reopened(draft(IP04, { status: 'done', parts: of({ result: 'concern' }) }), later('Q-IP-04', '0.0.7-fixture'));
      expect(chosen.sinceTyped?.lostParts).toHaveLength(1);
      const six = later('Q-IP-04', '0.0.6-fixture');
      const again = reopened(chosen, six);
      expect(again.parts?.codes).toEqual({});
      expect(form(six, again)).toContain('was taken out');
      expect(group(six, again)).toContain('Choose the one that fits now.');
      const typed = reopened(draft(panel('Q-PO-02'), { status: 'done', parts: of({}, { in_place: IN_PLACE }) }), later('Q-PO-02', '0.0.6-fixture'));
      const back = reopened(typed, later('Q-PO-02', '0.0.5-fixture'));
      expect(back.parts?.texts).toEqual({ in_place: IN_PLACE });
      expect(back.sinceTyped?.lostParts).toBeUndefined();
    });

    it('a choice made since ends the old one for good, even when it is cleared again', () => {
      const seven = later('Q-IP-04', '0.0.7-fixture');
      const opened = reopened(draft(IP04, { status: 'done', parts: of({ result: 'concern' }) }), seven);
      const made = patchDraft(opened, { parts: of({ result: seven.runningQuestion.answerParts!.find((p) => p.id === 'result')!.choices![0].code }) });
      const cleared = patchDraft(made, { parts: of({}) });
      const back = reopened(cleared, later('Q-IP-04', '0.0.6-fixture'));
      expect(back.parts?.codes).toEqual({});
      expect(back.sinceTyped?.lostParts).toBeUndefined();
    });

    it('a choice ends only the lost choice of its own part: a lost text and the choice of another part stay to be read', () => {
      const lostParts: LostPart[] = [{ id: 'result', code: 'concern', asked: true }, { id: 'before', code: 'yes', asked: true }, { id: 'threshold', text: 'Old words.' }];
      const made = patchDraft({ ...draft(IP04, { status: 'done' }), sinceTyped: { outdated: false, lost: [], lostParts } }, { parts: of({ result: 'too_little' }) });
      expect(made.sinceTyped?.lostParts).toEqual(lostParts.slice(1));
    });

    it('a lost text is shown for an answer without parts too, and says that its box is there again', () => {
      const d = { ...draft(IP04, { status: 'not_yet' }), sinceTyped: { outdated: false, lost: [], lostParts: [{ id: 'threshold', part: labelOf('Q-IP-04', 'threshold'), text: 'Old words.', asked: true as const }, { id: 'result', code: 'concern', asked: true as const }] } };
      expect(form(IP04, d)).toContain(`An earlier text of the box &quot;${labelOf('Q-IP-04', 'threshold')}&quot; is not part of this answer.`);
      expect(form(IP04, d)).toContain('Old words.');
      expect(form(IP04, d)).not.toContain('The choice under');
    });

    it('a choice whose part goes too says so: what is said of it is worked out at every version', () => {
      const first = reopened(draft(IP04, { status: 'done', parts: of({ result: 'concern' }) }), later('Q-IP-04', '0.0.7-fixture'));
      const without = later('Q-IP-04', '0.0.6-fixture');
      const none = { ...without, runningQuestion: { ...without.runningQuestion, answerParts: without.runningQuestion.answerParts!.filter((p) => p.id !== 'result') } };
      expect(form(none, reopened(first, none))).toContain('because the question no longer asks for it.');
    });

    it('what was put in its place since stays: a new choice ends the old one, a new text leaves the old one to copy', () => {
      const lost = (typed: AnswerParts, lostParts: LostPart[]) => reopened({ ...draft(IP04, { status: 'done', parts: typed }), contentSemver: '0.0.7-fixture', sinceTyped: { outdated: false, lost: [], lostParts } }, IP04);
      expect(lost(of({ result: 'too_little' }), [{ id: 'result', code: 'concern', asked: true }])).toMatchObject({ parts: { codes: { result: 'too_little' } } });
      expect(lost(of({ result: 'too_little' }), [{ id: 'result', code: 'concern', asked: true }]).sinceTyped?.lostParts).toBeUndefined();
      const text = lost(of({}, { threshold: 'New.' }), [{ id: 'threshold', text: 'Old.' }]);
      expect(text.parts?.texts).toEqual({ threshold: 'New.' });
      expect(form(IP04, text)).toContain('Old.');
    });

    it('a text taken out at one change of version is still there to copy after the next', () => {
      const first = reopened(draft(panel('Q-PO-02'), { status: 'done', parts: of({}, { in_place: IN_PLACE }) }), later('Q-PO-02', '0.0.6-fixture'));
      const data = later('Q-PO-02', '0.0.7-fixture');
      expect(form(data, reopened(first, data))).toContain(IN_PLACE);
    });

    it('a typed choice is never quoted in the words of another version than its own', () => {
      const under = { ...saved(of({ result: 'nothing' })), content: { ...saved(null).content, semver: '0.0.6-fixture' } };
      const data = panel('Q-IP-04', { question: panelQuestion(loaded('Q-IP-04', '0.0.6-fixture')), runningQuestion: panelQuestion(loaded('Q-IP-04', '0.0.7-fixture')), contentSemver: '0.0.7-fixture', current: under });
      expect(concern('0.0.6-fixture')).not.toBe(concern());
      const said = form(data, reopened(draft(IP04, { status: 'done', parts: of({ result: 'concern' }) }), data));
      expect(said).toContain('was taken out when the question changed.');
      expect(said).not.toContain(concern('0.0.6-fixture'));
    });

    it('the same sentence for several choices is said once', () => {
      const d = { ...draft(IP04, { status: 'done' }), sinceTyped: { outdated: false, lost: [], lostParts: [{ id: 'a', code: 'x' }, { id: 'b', code: 'y' }, { id: 'c', code: 'z' }] } };
      expect(form(IP04, d).match(/answer-parts__lost/g)).toHaveLength(1);
    });

    it('a typed one under the saved answer\'s own version is said in the words of that version', () => {
      const data = later('Q-IP-04', '0.0.7-fixture', saved(of({})));
      const back = reopened(draft(IP04, { status: 'done', parts: of({ result: 'concern' }) }), data);
      const chosen = loaded('Q-IP-04').answerParts!.find((p) => p.id === 'result')!.choices!.find((c) => c.code === 'concern')!.label;
      expect(form(data, back)).toContain(`&quot;${chosen}&quot;`);
    });

    it('parts that the question still asks for come through as typed, and nothing is said', () => {
      const parts = of({ result: 'concern' }, { threshold: '5 points', missing: 'x' });
      const back = reopened(draft(IP04, { status: 'done', parts }), later('Q-IP-04', '0.0.6-fixture'));
      expect(back.parts).toEqual(parts);
      expect(back.sinceTyped?.lostParts).toBeUndefined();
    });

    it('a stored note that is not a list of what was lost makes the value no draft', () => {
      const d = draft(IP04, { status: 'done' });
      for (const lostParts of [null, {}, [1], [{ id: 'a', part: 1 }], [{ id: 'a', part: 'x', text: 3 }], [{ part: 'x', text: 'y' }]]) expect(isDraftValue({ ...d, sinceTyped: { outdated: false, lost: [], lostParts } }), JSON.stringify(lostParts)).toBe(false);
      expect(isDraftValue({ ...d, sinceTyped: { outdated: false, lost: [], lostParts: [{ id: 'a', part: 'x', text: 'y' }] } })).toBe(true);
    });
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
