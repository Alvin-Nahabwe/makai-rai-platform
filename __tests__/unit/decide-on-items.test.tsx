// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DecideOnItemsProps, DecisionOffer } from '@/components/findings/DecideOnItems';
import type { FormQuestion } from '@/components/findings/DecisionOnItemsForm';
import { DECISION_FIELDS_COPY } from '@/lib/findings/decisionCopy';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import { EXCEPTION_COPY as X } from '@/lib/findings/exception/copy';
import { DECIDE_COPY as C } from '@/lib/findings/items/form/copy';

/** The buttons and forms of a decision about open questions (FR-FND-05): what each sends, what it refuses, and that no text is lost. */
const mocks = vi.hoisted(() => ({ reported: vi.fn(), refresh: vi.fn(), send: vi.fn() }));
vi.mock('@/lib/client/reportClientError', () => ({ reportClientError: mocks.reported }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: mocks.refresh, push: vi.fn() }) }));
vi.mock('@/lib/client/retrySafeWrite', async (original) => ({ ...(await original<typeof import('@/lib/client/retrySafeWrite')>()), sendWrite: mocks.send }));

const q = (n: number, over: Partial<FormQuestion> = {}): FormQuestion => ({ itemId: `i${n}`, answerNumber: n, sentence: `Sentence ${n}.`, standing: null, comesBack: false, notDue: false, href: `/q/${n}`, ...over });
const base: Omit<DecideOnItemsProps, 'offers'> = {
  orgSlug: 'org', projectId: 'p1', findingId: 'f1', members: [{ userId: 'u1', name: 'Grace A.' }, { userId: 'u2', name: 'Okello J.' }], viewer: { userId: 'u1', name: 'Grace A.' }, barred: null,
};
const offer = (kind: DecisionOffer['kind'], questions: FormQuestion[] | null, over: Partial<DecisionOffer> = {}): DecisionOffer => ({ kind, label: C.open[kind], questions, ...over });
let D: typeof import('@/components/findings/DecideOnItems');
// jsdom has no layout, so it has no scrolling.
Element.prototype.scrollIntoView = vi.fn();
beforeEach(async () => { vi.resetModules(); D = await import('@/components/findings/DecideOnItems'); mocks.reported.mockClear(); mocks.refresh.mockClear(); mocks.send.mockReset(); mocks.send.mockResolvedValue({ kind: 'saved', status: 201, body: [] }); });
afterEach(cleanup);

const show = (offers: DecisionOffer[], over: Partial<DecideOnItemsProps> = {}) => {
  const all = (o: DecisionOffer[], more: Partial<DecideOnItemsProps> = {}) => <D.DecideOnItems {...base} {...over} {...more} offers={o} />;
  const r = render(all(offers));
  return { again: (o: DecisionOffer[], more: Partial<DecideOnItemsProps> = {}) => r.rerender(all(o, more)) };
};
const press = async (name: string | RegExp) => { await act(async () => { fireEvent.click(screen.getByRole('button', { name })); }); };
const open = async (kind: DecisionOffer['kind']) => { await press(new RegExp(`^${C.open[kind]}`)); await screen.findByRole('form', { name: C.heading[kind] }); };
const type = (label: string, v: string) => fireEvent.change(screen.getByLabelText(label), { target: { value: v } });
const date = (legend: string, day: string, month: string, year: string) => {
  const g = within(screen.getByRole('group', { name: legend }));
  for (const [l, v] of [['Day', day], ['Month', month], ['Year', year]]) fireEvent.change(g.getByLabelText(l), { target: { value: v } });
};
const sent = () => mocks.send.mock.calls.at(-1) as [string, string, Record<string, unknown>];
/** Fills in everything an acceptance for the own project needs, but the questions. */
const fillAccept = () => { fireEvent.click(screen.getByRole('radio', { name: C.project })); fireEvent.change(screen.getByLabelText(C.decidedBy), { target: { value: 'member:u2' } }); type(C.why.accepted, 'We check by hand.'); date(C.lastDay, '30', '9', '2099'); };

describe('the buttons', () => {
  it('open a form on its first field, and Cancel puts the focus back', async () => {
    show([offer('accepted', [q(1), q(2)])]);
    await open('accepted');
    await waitFor(() => expect(document.activeElement).toBe(screen.getAllByRole('checkbox')[0]));
    await press(C.cancel);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: C.open.accepted })));
  });
  it('say so when the form does not load, tell the server, and load it at the next press', async () => {
    const real = await import('@/components/findings/DecisionOnItemsForm');
    const load = vi.fn<() => Promise<typeof real>>().mockRejectedValueOnce(new Error('gone')).mockResolvedValue(real);
    render(<D.DecideOnItems {...base} offers={[offer('accepted', [q(1)])]} load={load} />);
    await press(C.open.accepted);
    expect(screen.getByRole('alert').textContent).toBe(C.notLoaded(C.open.accepted));
    expect(mocks.reported).toHaveBeenCalledTimes(1);
    await open('accepted');
    expect(screen.queryByText(C.notLoaded(C.open.accepted))).toBeNull();
  });
  it('leave the focus with somebody who has gone on to another box while the form was fetched', async () => {
    const real = await import('@/components/findings/DecisionOnItemsForm');
    let give: (m: typeof real) => void = () => undefined;
    const elsewhere = document.body.appendChild(document.createElement('input'));
    render(<D.DecideOnItems {...base} offers={[offer('accepted', [q(1)])]} load={() => new Promise<typeof real>((r) => { give = r; })} />);
    screen.getByRole('button', { name: C.open.accepted }).focus();
    await press(C.open.accepted);
    elsewhere.focus();
    await act(async () => { give(real); });
    await screen.findByRole('form', { name: C.heading.accepted });
    expect(document.activeElement).toBe(elsewhere);
    elsewhere.remove();
  });
  it('are heard with the question they act on where several read the same', () => {
    show([offer('end', null, { about: 'Sentence 1.', decisionId: 'd1' })]);
    expect(screen.getByRole('button', { name: `${C.open.end}: Sentence 1.` })).toBeTruthy();
  });
});

it('a decision not to examine says when the question counts again, or that it then waits for its moment', async () => {
  const { consequence } = await import('@/components/findings/DecisionOnItemsForm');
  const { emptyDecision } = await import('@/lib/findings/decisionForm');
  const d = { ...emptyDecision, lastDay: { year: '2099', month: '6', day: '30' } };
  expect(consequence('not_examining', d as never)).toBe(C.will.not_examiningUntil('30 Jun 2099', '1 Jul 2099'));
  expect(consequence('not_examining', d as never, true)).toBe(C.will.not_examiningUntilLater('30 Jun 2099', '1 Jul 2099'));
});

describe('a decision that is stored', () => {
  it('is not sent again by a second press, while the form still stands there', async () => {
    const { DecisionOnItemsForm } = await import('@/components/findings/DecisionOnItemsForm');
    render(<DecisionOnItemsForm {...base} kind="accepted" questions={[q(1)]} gone={false} onCancel={() => undefined} onSaved={() => undefined} />);
    fillAccept();
    const form = screen.getByRole('form', { name: C.heading.accepted });
    await act(async () => { fireEvent.submit(form); });
    await act(async () => { fireEvent.submit(form); });
    expect(mocks.send).toHaveBeenCalledTimes(1);
  });
});

describe('accepting', () => {
  it('sends the ticked questions alone, each with the answer on screen, and leaves the saved line with the focus', async () => {
    const page = show([offer('accepted', [q(1), q(2), q(3)])]);
    await open('accepted');
    for (const box of screen.getAllByRole('checkbox')) expect((box as HTMLInputElement).checked).toBe(false);
    fireEvent.click(screen.getByLabelText('Sentence 1.')); fireEvent.click(screen.getByLabelText('Sentence 3.'));
    fillAccept();
    expect(screen.getByText(C.will.acceptedProject('30 Sep 2099', '1 Oct 2099'))).toBeTruthy();
    await press(C.submit.accepted);
    const [url, method, body] = sent();
    expect([url, method]).toEqual(['/api/v1/orgs/org/projects/p1/item-decisions', 'POST']);
    expect(body).toMatchObject({ kind: 'accepted', bearer: 'project', lastDay: '2099-09-30', reason: 'We check by hand.', decidedBy: { kind: 'member', userId: 'u2' }, items: [{ itemId: 'i1', answerNumber: 1 }, { itemId: 'i3', answerNumber: 3 }] });
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
    // The refresh can take the offer away: the line stays.
    page.again([]);
    expect(screen.getByRole('status').textContent).toBe(C.saved.accepted);
    expect(document.activeElement).toBe(screen.getByRole('status'));
  });
  it('sends nothing while something is missing, and says what', async () => {
    show([offer('accepted', [q(1), q(2)])]);
    await open('accepted');
    await press(C.submit.accepted);
    expect(mocks.send).not.toHaveBeenCalled();
    const summary = screen.getByRole('alert');
    expect(document.activeElement).toBe(summary);
    const links = within(summary).getAllByRole('link');
    expect(links.map((a) => a.textContent)).toEqual([DECISION_FIELDS_COPY.items, DECISION_FIELDS_COPY.bearer, DECISION_FIELDS_COPY.decidedBy, DECISION_FIELDS_COPY.reason, DECISION_FIELDS_COPY.lastDay]);
    for (const a of links) expect(document.getElementById(a.getAttribute('href')!.slice(1)), a.textContent!).not.toBeNull();
  });
  it('asks for the person in charge where the project cannot bear it, and says why there is no choice', async () => {
    show([offer('accepted', [q(1)])], { barred: 'in_use' });
    await open('accepted');
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.getByText(C.barredInUse, { exact: false })).toBeTruthy();
    expect(screen.getByLabelText(C.inCharge)).toBeTruthy();
  });
  it('says at the tick box which decision it replaces', async () => {
    show([offer('accepted', [q(1), q(2, { standing: 'Accepted as a risk until 30 Jun 2027' })])]);
    await open('accepted');
    expect(screen.getByText(C.alreadyDecided('Accepted as a risk until 30 Jun 2027'))).toBeTruthy();
  });
  it('with one question says that it replaces the decision, and speaks of no tick box', async () => {
    show([offer('accepted', [q(1, { standing: 'Accepted as a risk until 30 Jun 2027' })])]);
    await open('accepted');
    expect(screen.getByRole('form').textContent).toContain(C.replaces('Accepted as a risk until 30 Jun 2027'));
    expect(screen.getByRole('form').textContent).not.toContain('Ticking');
  });
  it('of a question that is not due says that it waits again afterwards', async () => {
    show([offer('accepted', [q(1, { notDue: true })])]);
    await open('accepted');
    fillAccept();
    expect(screen.getByText(C.will.acceptedProjectLater('30 Sep 2099', '1 Oct 2099'))).toBeTruthy();
    expect(screen.getByLabelText('Reference (optional)')).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: C.others }));
    expect(screen.getByLabelText('Where is this recorded? (required)')).toBeTruthy();
    expect(screen.queryByLabelText('Reference (optional)')).toBeNull();
    expect(screen.getByText(C.will.acceptedLater('30 Sep 2099', '1 Oct 2099'))).toBeTruthy();
  });
  it('of questions of which one is not due promises for none that it is open on that day', async () => {
    show([offer('accepted', [q(1), q(2, { notDue: true })])]);
    await open('accepted');
    for (const n of [1, 2]) if (!(screen.getByRole('checkbox', { name: new RegExp(`Sentence ${n}`) }) as HTMLInputElement).checked) fireEvent.click(screen.getByRole('checkbox', { name: new RegExp(`Sentence ${n}`) }));
    fillAccept();
    expect(screen.getByText(C.will.acceptedProjectLater('30 Sep 2099', '1 Oct 2099'))).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox', { name: /Sentence 2/ }));
    expect(screen.getByText(C.will.acceptedProject('30 Sep 2099', '1 Oct 2099'))).toBeTruthy();
  });
  it('keeps the box for a linked record open once it needed another look', async () => {
    mocks.send.mockResolvedValueOnce({ kind: 'rejected', status: 422, body: { error: 'x', code: 'validation_failed', fields: [{ field: 'evidenceId', message: DECISION_FIELDS_COPY.evidenceId }] } });
    show([offer('accepted', [q(1)])]);
    await open('accepted');
    fillAccept();
    await press(C.submit.accepted);
    const box = () => screen.getByText(C.record).closest('details') as HTMLDetailsElement;
    expect(box().open).toBe(true);
    type(C.why.accepted, 'We check by hand every day.');
    expect(box().open).toBe(true);
  });
  it('of a whole finding names the finding and no question', async () => {
    show([offer('accepted', null)]);
    await open('accepted');
    fillAccept();
    await press(C.submit.accepted);
    expect(sent()[2]).toMatchObject({ findingId: 'f1' });
    expect(sent()[2]).not.toHaveProperty('items');
  });
});

describe('when something changed meanwhile', () => {
  const moved = { kind: 'refused', status: 409, body: { error: 'x', code: 'answer_moved' } };
  it('keeps the form and its text, loads the page again, and sends the new answer at the next press', async () => {
    mocks.send.mockResolvedValueOnce(moved);
    const page = show([offer('accepted', [q(1)])]);
    await open('accepted');
    fillAccept();
    await press(C.submit.accepted);
    expect(screen.getByRole('alert').textContent).toBe(FINDINGS_COPY.failures.changedMeanwhile);
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
    page.again([offer('accepted', [q(1, { answerNumber: 2 })])]);
    expect((screen.getByLabelText(C.why.accepted) as HTMLTextAreaElement).value).toBe('We check by hand.');
    await press(C.submit.accepted);
    expect(sent()[2]).toMatchObject({ items: [{ itemId: 'i1', answerNumber: 2 }], reason: 'We check by hand.' });
  });
  it('of several questions never chooses the one that is left', async () => {
    const page = show([offer('accepted', [q(1), q(2)])]);
    await open('accepted');
    fireEvent.click(screen.getByLabelText('Sentence 1.')); fillAccept();
    page.again([offer('accepted', [q(2)])]);
    expect((screen.getByLabelText('Sentence 2.') as HTMLInputElement).checked).toBe(false);
    await press(C.submit.accepted);
    expect(mocks.send).not.toHaveBeenCalled();
    expect(within(screen.getByRole('alert')).getByText(DECISION_FIELDS_COPY.items)).toBeTruthy();
  });
  it.each([
    ['not_examining', 'kind', DECISION_FIELDS_COPY.notExaminingInUse], ['accepted', 'findingId', DECISION_FIELDS_COPY.ruleBehind], ['accepted', 'items', DECISION_FIELDS_COPY.itemsOutOfDate],
  ] as const)('a refusal without a box on the form (%s, %s) is said in full, leads nowhere, takes the focus, and loads the page again', async (kind, field, message) => {
    mocks.send.mockResolvedValueOnce({ kind: 'rejected', status: 422, body: { error: 'x', code: 'validation_failed', fields: [{ field, message }] } });
    show([offer(kind, [q(1)])]);
    await open(kind);
    if (kind === 'accepted') fillAccept();
    else { type(C.goOnWithout, 'One clinic only'); type(C.bringBack, 'A second clinic joins'); type(C.why.not_examining, 'No budget.'); fireEvent.change(screen.getByLabelText(C.decidedBy), { target: { value: 'member:u1' } }); }
    await press(C.submit[kind]);
    const summary = screen.getByRole('alert');
    expect(summary.textContent).toContain(message);
    expect(within(summary).queryByRole('link')).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(summary));
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
  });
  it('that nothing is left is not said of a question that only this decision is barred for', async () => {
    const page = show([offer('not_examining', [q(1)])]);
    await open('not_examining');
    page.again([], { barred: 'in_use' });
    expect(screen.getByRole('alert').textContent).toBe(C.barredNow);
  });
  it('says that nothing is left when the question is over, keeps the text, and offers no save', async () => {
    mocks.send.mockResolvedValueOnce({ ...moved, body: { error: 'x', code: 'item_over' } });
    const page = show([offer('accepted', [q(1)])]);
    await open('accepted');
    fillAccept();
    await press(C.submit.accepted);
    page.again([]);
    expect(screen.getByRole('alert').textContent).toBe(C.nothingLeft);
    expect((screen.getByLabelText(C.why.accepted) as HTMLTextAreaElement).value).toBe('We check by hand.');
    expect(screen.queryByRole('button', { name: C.submit.accepted })).toBeNull();
  });
});

describe('saying that it no longer applies', () => {
  const fill = () => { fireEvent.click(screen.getByRole('radio', { name: C.stopped })); fireEvent.change(screen.getByLabelText(C.decidedBy), { target: { value: 'member:u1' } }); type(C.why.no_longer_applies, 'We dropped the feature.'); };
  it('begins with the way back for somebody who has fixed it, chooses nothing beforehand, and asks once more', async () => {
    show([offer('no_longer_applies', [q(1)])]);
    await open('no_longer_applies');
    expect(screen.getByRole('form').textContent).toMatch(new RegExp(`^${C.heading.no_longer_applies}Have you fixed it\\?`));
    expect(screen.getByRole('link', { name: C.fixedLink }).getAttribute('href')).toBe('/q/1');
    // Not on the link, which leaves the form.
    expect(document.activeElement).toBe(screen.getAllByRole('radio')[0]);
    for (const r of screen.getAllByRole('radio')) expect((r as HTMLInputElement).checked).toBe(false);
    fill();
    await press(C.submit.no_longer_applies);
    expect(mocks.send).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(within(screen.getByRole('group', { name: C.confirm.title })).getByRole('button', { name: C.cancel }));
    await press(C.confirm.action);
    expect(sent()[2]).toMatchObject({ kind: 'no_longer_applies', code: 'not_done_any_more', items: [{ itemId: 'i1', answerNumber: 1 }] });
  });
  it('shows the last button as busy while the decision is on its way', async () => {
    mocks.send.mockReturnValue(new Promise(() => undefined));
    show([offer('no_longer_applies', [q(1)])]);
    await open('no_longer_applies'); fill();
    await press(C.submit.no_longer_applies);
    const last = () => within(screen.getByRole('group', { name: C.confirm.title })).getByRole('button', { name: new RegExp(C.confirm.action) });
    expect(last().getAttribute('aria-busy') ?? 'false').toBe('false');
    await press(C.confirm.action);
    expect(last().getAttribute('aria-busy')).toBe('true');
  });
  it('says that a check which is not finished comes back as not examined', async () => {
    show([offer('no_longer_applies', [q(1, { comesBack: true }), q(2)])]);
    await open('no_longer_applies');
    expect(screen.queryByText(C.will.comesBack)).toBeNull();
    expect(screen.getByText(C.will.no_longer_applies)).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Sentence 1.'));
    expect(screen.getByText(C.will.comesBack)).toBeTruthy();
    expect(screen.queryByText(C.will.no_longer_applies)).toBeNull();
    fill();
    await press(C.submit.no_longer_applies); await press(C.confirm.action);
    expect(screen.getByText(C.savedComesBack)).toBeTruthy();
    expect(screen.queryByText(C.saved.no_longer_applies)).toBeNull();
  });
});

describe('the other forms', () => {
  it('an exception goes to its own address with its boxes, and a day beside "no last day" is refused', async () => {
    show([offer('exception', [q(1)])]);
    await open('exception');
    type(`${X.body} (required)`, 'Research ethics committee'); type(`${X.coverage} (required)`, 'The recordings of 2024'); fireEvent.click(screen.getByRole('radio', { name: X.coversPart }));
    expect(screen.getByText(X.willPart)).toBeTruthy();
    date(`${X.grantedOn} (required)`, '1', '2', '2026'); date(X.lastDay, '31', '12', '2099');
    fireEvent.click(screen.getByLabelText(X.noLastDay));
    await press(C.submit.exception);
    expect(mocks.send).not.toHaveBeenCalled();
    fireEvent.click(screen.getByLabelText(X.noLastDay));
    await press(C.submit.exception);
    expect(sent()[0]).toBe('/api/v1/orgs/org/projects/p1/exceptions');
    expect(sent()[2]).toMatchObject({ body: 'Research ethics committee', covers: 'part', decidedOn: '2026-02-01', lastDay: '2099-12-31', noLastDay: false, items: [{ itemId: 'i1', answerNumber: 1 }] });
  });
  it('going on without examining may leave the last day out', async () => {
    show([offer('not_examining', [q(1)])]);
    await open('not_examining');
    type(C.goOnWithout, 'One clinic only'); type(C.bringBack, 'A second clinic joins'); type(C.why.not_examining, 'No budget.');
    fireEvent.change(screen.getByLabelText(C.decidedBy), { target: { value: 'outside:funder' } });
    await press(C.submit.not_examining);
    expect(mocks.send.mock.calls.length === 0 ? screen.getByRole('alert').textContent : sent()[2]).toMatchObject({ kind: 'not_examining', goOnWithout: 'One clinic only', bringBack: 'A second clinic joins', lastDay: null });
  });
  it('ending a decision names what it is about and sends the reason', async () => {
    show([offer('end', null, { about: 'Sentence 1.', decisionId: 'd1' })]);
    await open('end');
    expect(screen.getByText('Sentence 1.')).toBeTruthy();
    type(C.why.end, 'We examine it now.');
    await press(C.submit.end);
    expect(sent()[0]).toBe('/api/v1/orgs/org/projects/p1/item-decisions/d1/end');
    expect(sent()[2]).toMatchObject({ reason: 'We examine it now.' });
  });
  it('the link of a list row opens the form of the whole finding', async () => {
    window.history.replaceState(null, '', '/x?accept=1');
    show([offer('accepted', null)]);
    expect(await screen.findByRole('form', { name: C.heading.accepted })).toBeTruthy();
    window.history.replaceState(null, '', '/x');
  });
});
