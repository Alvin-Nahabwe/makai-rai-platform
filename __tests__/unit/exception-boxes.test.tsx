// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { useLayoutEffect, useState, type ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { panelQuestion } from '@/lib/question/panelQuestion';
import { EXCEPTION_COPY } from '@/lib/findings/exception/copy';
import { exceptionErrors, exceptionWill } from '@/lib/findings/exceptionForm';
import type { ExceptionDraft } from '@/lib/findings/exceptionBody';
import type { QuestionItems } from '@/lib/question/items';
import type { DecisionDraft } from '@/lib/question/draft';
import type { QuestionPanelData } from '@/lib/question/panel';
import type { DecisionVersionView } from '@/types/api';
import type { LoadedQuestion, QuestionBankFile } from '@/types/content';
import type { FieldError } from '@/types/record';

/** The form of an answer under content whose findings have types (FR-DEC-01, FR-FND-05): the answer for a waiver, the boxes of an exception, the question about a decision that stands. */
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh() {} }), usePathname: () => '/x', useParams: () => ({ slug: 'acme' }) }));
const { DecisionFields, fieldTarget } = await import('@/components/decision/DecisionFields');
const OnDemand = await import('@/components/decision/AnswerPartsOnDemand');
await OnDemand.loadAnswerParts();
const { answerDiffers, consequenceOf } = await import('@/components/decision/DecisionForm');
const { answerSaved, draftErrors, draftFromCurrent, isDraftValue, patchDraft, toSaveBody } = await import('@/lib/question/draft');

const V = '0.0.8-fixture';
const bank = JSON.parse(readFileSync(`__tests__/fixtures/content/${V}/questionBank.json`, 'utf8')) as QuestionBankFile;
const loaded = (id: string): LoadedQuestion => {
  for (const [stage, s] of Object.entries(bank.stages)) for (const m of s.modules) {
    const q = m.questions.find((x) => x.id === id);
    if (q !== undefined) return { ...q, stage, moduleId: m.id, moduleTitle: m.title, order: 1 } as unknown as LoadedQuestion;
  }
  throw new Error(id);
};
const ITEMS: QuestionItems = { says: { '': 'Nothing chosen.', partly: 'It stays.', not_yet: 'It goes on the list.', done: 'Off the list.', not_applicable: 'Off too.' }, asks: {} };
const panel = (id: string, more: Partial<QuestionPanelData> = {}): QuestionPanelData => {
  const q = panelQuestion(loaded(id));
  return {
    orgSlug: 'acme', projectId: 'p1', projectArchived: false, stage: loaded(id).stage, question: q, runningQuestion: q,
    position: { index: 1, total: 24, previousId: null, nextId: null }, current: null, historyCount: 0, seals: [],
    reasonCodes: [{ code: 'ny_planned', status: 'not_yet', label: 'Planned', useWhen: '', reasonMustSay: '' }],
    members: [], viewer: { userId: 'u-me', name: 'Amina N.', role: 'owner' }, canWrite: true, canRaiseFinding: true, lastOwnSaveDate: null,
    openFinding: null, consequence: { kind: 'none' }, gateAnswer: null, contentSemver: V, orgId: 'o1', items: ITEMS, ...more,
  };
};
const TODAY_DATE = '2026-12-30';
const TODAY = { day: '30', month: '12', year: '2026' };
const NOW = new Date('2026-12-30T12:00:00Z');
const LETTER = { id: 'e1', kind: 'file', fileName: 'waiver.pdf', url: null, label: null } as unknown as DecisionVersionView['evidence'][number];
const X: ExceptionDraft = {
  body: ' The ethics committee ', coverage: 'The recordings of 2024.', covers: 'all', reference: '', decidedOn: { day: '1', month: '2', year: '2026' }, lastDay: { day: '31', month: '1', year: '2028' },
  noLastDay: false, evidenceId: 'e1',
};
const saved = (more: Partial<DecisionVersionView> = {}): DecisionVersionView => ({
  id: 'v1', versionNumber: 1, status: 'not_yet', scopeAnswer: null, optionsInPlace: [], reasonCode: null, reason: 'See the letter.', parts: null, partTextsErased: null, reasonErased: null,
  decidedBy: { kind: 'member', user: { userId: 'u-me', name: 'Amina N.', formerMember: false } }, declaredDate: '2026-12-30', evidence: [LETTER], content: { semver: V }, ...more,
} as unknown as DecisionVersionView);
const DUTY = panel('Q-PP-13'); const SAFEGUARD = panel('Q-PP-14'); const PLAIN = panel('Q-PP-15');
const draft = (data: QuestionPanelData, more: Partial<DecisionDraft> = {}): DecisionDraft => ({ ...draftFromCurrent(data, TODAY), ...more });
let latest: DecisionDraft;
function Host({ data, start, errors = [], letters }: { data: QuestionPanelData; start: DecisionDraft; errors?: FieldError[]; letters?: DecisionVersionView['evidence'] }): ReactElement {
  const [v, set] = useState(start);
  useLayoutEffect(() => { latest = v; });
  return <DecisionFields data={data} value={v} errors={errors} disabled={false} onChange={set} whoWhenOpen={false} onOpenWhoWhen={() => {}} records={letters} />;
}
const show = (data: QuestionPanelData, more: Partial<DecisionDraft> = {}, errors: FieldError[] = [], letters?: DecisionVersionView['evidence']) => render(<Host data={data} start={draft(data, more)} errors={errors} letters={letters} />);
const answers = () => [...document.querySelectorAll<HTMLInputElement>('input[name="status"]')].map((i) => [i.value, i.labels?.[0].textContent]);
const pick = (name: string | RegExp) => fireEvent.click(screen.getByRole('radio', { name }));
afterEach(cleanup);

describe('the answer that a body waived it', () => {
  it('stands before "Not applicable", in the question\'s own words, and is saved as "Not yet" without a main reason', () => {
    show(DUTY, { status: 'not_yet', reasonCode: 'ny_planned' });
    expect(answers().map(([v]) => v)).toEqual(['done', 'partly', 'not_yet', 'waived', 'not_applicable']);
    pick('No, a body waived it');
    expect(latest).toMatchObject({ status: 'not_yet', waived: true, reasonCode: null });
    expect(document.querySelector<HTMLInputElement>('input[name="status"]:checked')?.value).toBe('waived');
    expect(screen.queryByLabelText(/Main reason/)).toBeNull();
    expect(document.getElementById('decision-reason-hint')?.textContent).toBe('Say for which data the body waived it.');
    expect(screen.getByRole('group', { name: 'The waiver' })).toBeTruthy();
    pick(/^Not yet|not yet/);
    expect(latest.waived).toBeUndefined();
  });
  it('is not there on a question without it, nor where the page has nothing about findings', () => {
    show(SAFEGUARD);
    expect(answers()).toHaveLength(4);
    cleanup();
    show(panel('Q-PP-13', { items: undefined }));
    expect(answers()).toHaveLength(4);
  });
  it('has its help on screen like the other four', () => {
    const css = readFileSync('components/decision/DecisionFields.css', 'utf8');
    for (const state of [':focus', ':checked']) expect(css).toMatch(new RegExp(`:nth-child\\(5\\) ${state}\\)[^,{]*> :nth-child\\(5\\)`));
  });
  it('is opened from a saved waiver with its boxes as they were filled in, and leaving it leaves them behind', () => {
    const data = panel('Q-PP-13', { current: saved({ waived: true }), items: { ...ITEMS, exception: X } });
    const open = draftFromCurrent(data, TODAY);
    expect(open).toMatchObject({ status: 'not_yet', waived: true, exception: X });
    // The server keeps an exception with a version of its own, so saving the waiver again is a new version, changed or not.
    expect(answerDiffers(open, data)).toBe(true);
    expect(answerDiffers({ ...open, waived: undefined, reasonCode: null }, data)).toBe(true);
    show(data);
    pick('Partly');
    expect(latest.exception).toBeUndefined();
    pick('No, a body waived it');
    expect(latest.exception).toEqual(X);
  });
});

describe('an exception under "Partly" and "Not yet"', () => {
  const OPEN = 'A body with the authority granted an exception';
  it('is offered on a question that allows one, opens its boxes with the focus in the first, and can be removed', () => {
    show(SAFEGUARD, { status: 'partly' });
    fireEvent.click(screen.getByRole('button', { name: OPEN }));
    expect(document.activeElement?.id).toBe('decision-exception-body');
    expect(latest.exception).toMatchObject({ body: '', covers: '', noLastDay: false, evidenceId: null });
    fireEvent.change(document.activeElement!, { target: { value: 'The committee' } });
    expect(latest.exception?.body).toBe('The committee');
    fireEvent.click(screen.getByRole('button', { name: 'Remove the exception' }));
    expect(latest.exception).toBeUndefined();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: OPEN }));
  });
  it.each([['done', SAFEGUARD], ['not_applicable', SAFEGUARD], ['partly', PLAIN], ['partly', panel('Q-PO-22')], ['partly', panel('Q-PP-14', { items: undefined })]] as const)('is not offered under %s elsewhere (%#)', (status, data) => {
    show(data, { status });
    expect(screen.queryByRole('button', { name: OPEN })).toBeNull();
  });
  it('says what each reply about its extent does before one is chosen, and what the list will say', () => {
    show(SAFEGUARD, { status: 'partly', exception: { ...X, covers: '' } });
    expect(screen.getAllByText('The question counts as before, with this exception beside it.')).toHaveLength(2);
    expect(document.querySelector('[data-exception-will]')).toBeNull();
    pick('Yes');
    expect(document.querySelector('[data-exception-will]')?.textContent).toBe('This will read "Under an exception until 31 Jan 2028". On 1 Feb 2028 the question is open again.');
  });
  it('takes its letter from the records of the answer', () => {
    show(SAFEGUARD, { status: 'partly', evidenceIds: ['e1'], exception: { ...X, evidenceId: null } }, [], [LETTER]);
    const select = screen.getByLabelText<HTMLSelectElement>(/letter or minute/i);
    fireEvent.change(select, { target: { value: 'e1' } });
    expect(latest.exception?.evidenceId).toBe('e1');
    cleanup();
    show(SAFEGUARD, { status: 'partly', exception: X }, [], []);
    expect(screen.queryByLabelText(/letter or minute/i)).toBeNull();
    expect(screen.getByText(/listed as "To confirm"/)).toBeTruthy();
  });
});

describe('a decision that stands', () => {
  const accepted: QuestionItems = {
    says: { '': '', 'done:none': 'Off.' }, asks: { 'done:concern': 'worse' },
    standing: { id: 'd1', kind: 'accepted', lastDay: '2027-06-30', by: 'Grace A.', at: '2026-03-04T08:00:00.000Z', text: 'We check by hand.', stays: 'The risk stays accepted until 30 Jun 2027.', ends: 'This ends the accepted risk. The question counts as open again.' },
  };
  const CONCERN = panel('Q-PP-18', { items: accepted });
  const found = { status: 'done' as const, parts: { codes: { result: 'concern' }, texts: {} } };
  it('is asked about under the answers that need it, with what was decided and what each reply does', () => {
    show(CONCERN, { status: 'done' });
    expect(screen.queryByRole('group', { name: 'Is it worse than what was accepted? (required)' })).toBeNull();
    cleanup();
    show(CONCERN, found);
    const group = screen.getByRole('group', { name: 'Is it worse than what was accepted? (required)' });
    expect(document.body.textContent).toContain('This problem is accepted as a risk until 30 Jun 2027.');
    expect(document.body.textContent).toContain('We check by hand.');
    expect([...group.querySelectorAll('.ui-radio-card__help')].map((p) => p.textContent)).toEqual([
      'This ends the accepted risk. The question counts as open again.', 'The risk stays accepted until 30 Jun 2027.', 'This ends the accepted risk. The question counts as open again.',
    ]);
    fireEvent.click(group.querySelectorAll('input')[1]);
    expect(latest.standing).toEqual({ decisionId: 'd1', reply: 'no' });
    expect(toSaveBody(latest, CONCERN, 1).standing).toEqual({ decisionId: 'd1', reply: 'no' });
  });
  it('gives way to an exception that is recorded with the answer', () => {
    const data = panel('Q-PP-14', { items: { says: {}, asks: { partly: 'covers' }, standing: { ...accepted.standing!, kind: 'exception', lastDay: null } } });
    show(data, { status: 'partly' });
    expect(screen.getByRole('group', { name: 'Does the exception cover everything that is still missing? (required)' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'A body with the authority granted an exception' }));
    expect(screen.queryByRole('group', { name: 'Does the exception cover everything that is still missing? (required)' })).toBeNull();
  });
  it('loses its reply when the answer or the result changes, and keeps it otherwise', () => {
    const d = draft(CONCERN, { ...found, standing: { decisionId: 'd1', reply: 'no' } });
    expect(patchDraft(d, { reason: 'x' }).standing).toBeDefined();
    expect(patchDraft(d, { parts: { codes: { result: 'concern' }, texts: { groups: 'x' } } }).standing).toBeDefined();
    expect(patchDraft(d, { status: 'partly' }).standing).toBeUndefined();
    expect(patchDraft(d, { parts: { codes: { result: 'none' }, texts: {} } }).standing).toBeUndefined();
  });
  it('that has no reply yet is said before anything is sent', () => {
    expect(OnDemand.boxErrors(draft(CONCERN, found), CONCERN, NOW)).toEqual([{ field: 'standing', message: 'Choose whether the problem is worse than what was accepted.' }]);
    expect(OnDemand.boxErrors(draft(CONCERN, { ...found, standing: { decisionId: 'd1', reply: 'yes' } }), CONCERN, NOW)).toEqual([]);
  });
});

describe('what is saved, checked and kept', () => {
  it('sends the exception with "Partly", "Not yet" and the waiver, and with no other answer', () => {
    const sent = { body: 'The ethics committee', coverage: 'The recordings of 2024.', covers: 'all', reference: null, decidedOn: '2026-02-01', lastDay: '2028-01-31', noLastDay: false };
    const with_ = (more: Partial<DecisionDraft>) => toSaveBody(draft(DUTY, { exception: X, evidenceIds: ['e1'], ...more }), DUTY, 1);
    expect(with_({ status: 'partly' }).exception).toEqual({ ...sent, evidenceId: 'e1' });
    expect(with_({ status: 'not_yet', waived: true, reasonCode: 'ny_planned' })).toMatchObject({ status: 'not_yet', waived: true, reasonCode: null, exception: { ...sent, evidenceId: 'e1' } });
    expect(with_({ status: 'not_yet', evidenceIds: [] }).exception).toEqual({ ...sent, evidenceId: null });
    expect(with_({ status: 'done' })).not.toHaveProperty('exception');
    expect(toSaveBody(draft(DUTY, { status: 'not_yet', waived: true }), DUTY, 1).exception).toMatchObject({ body: '', covers: '' });
    expect(toSaveBody(draft(PLAIN, { status: 'partly' }), PLAIN, 1)).not.toHaveProperty('exception');
  });
  it('checks the boxes with the server\'s sentences, and asks for no main reason under the waiver', () => {
    const d = draft(DUTY, { status: 'not_yet', waived: true });
    expect(draftErrors(d, DUTY, NOW)).toEqual([]);
    expect(OnDemand.boxErrors(d, DUTY, NOW).map((e) => e.field)).toEqual(['exception.body', 'exception.coverage', 'exception.covers', 'exception.decidedOn', 'exception.lastDay']);
    expect(OnDemand.boxErrors({ ...d, exception: { ...X, noLastDay: true, lastDay: { day: '', month: '', year: '' } } }, DUTY, NOW)).toEqual([]);
    expect(OnDemand.boxErrors({ ...d, waived: undefined }, DUTY, NOW)).toEqual([]);
  });
  it('every box that can be refused is one that a link can reach', () => {
    show(SAFEGUARD, { status: 'partly', evidenceIds: ['e1'], exception: X }, [], [LETTER]);
    for (const f of ['body', 'coverage', 'covers', 'reference', 'decidedOn', 'lastDay', 'evidenceId']) {
      const id = fieldTarget(`exception.${f}`, SAFEGUARD.runningQuestion);
      const el = document.getElementById(id!);
      expect([f, el === null]).toEqual([f, false]);
      el!.focus();
      expect([f, document.activeElement === el]).toEqual([f, true]);
    }
    cleanup();
    show(SAFEGUARD, { status: 'partly' });
    expect(document.getElementById(fieldTarget('exception', SAFEGUARD.runningQuestion)!)).toBeTruthy();
  });
  it('a kept draft with other shapes in these places is no draft', () => {
    const d = draft(DUTY, { status: 'not_yet', waived: true, exception: X, standing: { decisionId: 'd1', reply: 'no' } });
    expect(isDraftValue(JSON.parse(JSON.stringify(d)))).toBe(true);
    for (const bad of [{ waived: 'yes' }, { exception: { ...X, body: 3 } }, { exception: { ...X, lastDay: null } }, { exception: { ...X, covers: 'some' } }, { standing: { decisionId: 'd1', reply: 'maybe' } }]) {
      expect([bad, isDraftValue({ ...d, ...bad })]).toEqual([bad, false]);
    }
  });
});

describe('what the save will do', () => {
  it('is the sentence the server gave for the answer, none while an exception is typed', () => {
    const say = (more: Partial<DecisionDraft>, data = DUTY) => consequenceOf(draft(data, more), data, null).text;
    expect(say({})).toContain('Nothing chosen.');
    expect(say({ status: 'partly' })).toContain('It stays.');
    expect(say({ status: 'partly', exception: X })).toBe('This save becomes version 1.');
    expect(say({ status: 'not_yet', waived: true })).toBe('This save becomes version 1.');
  });
});

describe('who may say that a question does not apply', () => {
  const NOTE = 'Does this question not apply to your project? Ask an Owner or Admin to record that.';
  it('an Owner or Admin where the server says so; the others are told, after the choices', () => {
    const data = panel('Q-PP-14', { items: { ...ITEMS, notForYou: true } });
    show(data);
    expect(answers().map(([v]) => v)).toEqual(['done', 'partly', 'not_yet']);
    const note = screen.getByText(NOTE);
    expect(document.querySelector('input[value="not_yet"]')!.compareDocumentPosition(note) & 4).toBe(4);
    cleanup();
    show(data, { status: 'not_applicable' });
    expect(answers()).toHaveLength(4);
  });
});

it('content whose findings have no types draws the form without any of this', () => {
  const data = panel('Q-PP-13', { items: undefined });
  const html = renderToStaticMarkup(<DecisionFields data={data} value={draft(data, { status: 'partly' })} errors={[]} disabled={false} onChange={() => {}} whoWhenOpen={false} onOpenWhoWhen={() => {}} />);
  for (const no of ['waived', 'exception', 'standing', 'Owner or Admin']) expect(html).not.toContain(no);
});

describe('an exception that belongs to another answer or was saved already', () => {
  const data = panel('Q-PP-13', { current: saved({ waived: true }), items: { ...ITEMS, exception: X } });
  it('the saved waiver\'s boxes stay behind also after the page loaded again, or a kept draft came back', () => {
    const again = JSON.parse(JSON.stringify(data)) as QuestionPanelData;
    render(<Host data={again} start={draft(data)} />);
    fireEvent.click(document.getElementById('decision-status-partly')!);
    expect(latest.exception).toBeUndefined();
  });
  it('boxes that the person changed go with them', () => {
    render(<Host data={data} start={{ ...draft(data), exception: { ...X, body: 'Another body' } }} />);
    fireEvent.click(document.getElementById('decision-status-partly')!);
    expect(latest.exception?.body).toBe('Another body');
  });
  it('is not sent for a question that takes none any more', () => {
    expect(toSaveBody(draft(PLAIN, { status: 'partly', exception: X }), PLAIN, 1).exception).toBeUndefined();
    expect(toSaveBody(draft(SAFEGUARD, { status: 'partly', exception: X }), SAFEGUARD, 1).exception).toBeDefined();
  });
  it('is not recorded a second time by what was typed while it was saved', () => {
    const sent = draft(SAFEGUARD, { status: 'partly', exception: X });
    expect(answerSaved({ ...sent, reason: 'More.' }, sent).exception).toBeUndefined();
    expect(answerSaved({ ...sent, exception: { ...X, body: 'Another' } }, sent).exception?.body).toBe('Another');
    // The answer that a body waived it always comes with its waiver.
    expect(answerSaved({ ...sent, status: 'not_yet', waived: true, reason: 'More.' }, sent).exception).toEqual(X);
  });
});

describe('what the boxes say will happen', () => {
  const will = (x: Partial<ExceptionDraft>, notDue = false) => exceptionWill({ ...X, ...x }, TODAY_DATE, notDue);
  it('for a question that is due', () => {
    expect(will({})).toBe(EXCEPTION_COPY.willAll('31 Jan 2028', '1 Feb 2028'));
    expect(will({ covers: 'part' })).toBe(EXCEPTION_COPY.willPart);
    // Today itself can still be its last day.
    const [year, month, day] = TODAY_DATE.split('-');
    expect(will({ lastDay: { day, month, year } })).toMatch(/until /);
  });
  it('for one whose moment has not come: it does not call it open', () => {
    expect(will({}, true)).toBe(EXCEPTION_COPY.willAllLater('31 Jan 2028'));
    expect(will({ covers: 'part' }, true)).toBe(EXCEPTION_COPY.willPartLater);
    expect(will({ noLastDay: true, lastDay: { day: '', month: '', year: '' } }, true)).toBe(EXCEPTION_COPY.willAllNoDay);
  });
  it('nothing while the days cannot be saved', () => {
    expect(will({ lastDay: { day: '1', month: '3', year: '2024' } })).toBeNull();
    expect(will({ noLastDay: true })).toBeNull();
  });
  it('a last day that has passed is refused in the form', () => {
    expect(exceptionErrors({ ...X, lastDay: { day: '1', month: '3', year: '2026' } }, TODAY_DATE).map((e) => e.field)).toEqual(['lastDay']);
  });
  it('is said on the question page by what the server knows of the moment', () => {
    render(<Host data={panel('Q-PP-14', { items: { ...ITEMS, notDue: true } })} start={draft(SAFEGUARD, { status: 'partly', exception: { ...X, covers: 'part' } })} />);
    expect(screen.getByText(EXCEPTION_COPY.willPartLater)).toBeTruthy();
  });
});

it('sends a reply only about the decision that stands now', () => {
  const data = panel('Q-PP-18', { items: { says: {}, asks: { partly: 'worse' }, standing: { id: 'new' } as never } });
  const d = draft(data, { status: 'partly' });
  expect(toSaveBody({ ...d, standing: { decisionId: 'old', reply: 'no' } }, data, 1).standing).toBeUndefined();
  expect(toSaveBody({ ...d, standing: { decisionId: 'new', reply: 'no' } }, data, 1).standing).toEqual({ decisionId: 'new', reply: 'no' });
});
