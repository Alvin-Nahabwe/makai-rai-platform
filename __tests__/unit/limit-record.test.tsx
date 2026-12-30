// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LIMIT_COPY as B } from '@/lib/question/limit/copy';
import { LIMIT_FORM_COPY as C } from '@/lib/question/limit/form/copy';
import { DECISION_FIELDS_COPY as M, DECISION_REFUSALS } from '@/lib/findings/decisionCopy';
import type { ItemDecisionView } from '@/types/api';

/** The record that a question cannot be answered any more (FR-FND-05): what the form asks, what it sends, and that no text is lost. */
const mocks = vi.hoisted(() => ({ refresh: vi.fn(), send: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: mocks.refresh, push: vi.fn() }) }));
vi.mock('@/lib/client/retrySafeWrite', async (original) => ({ ...(await original<typeof import('@/lib/client/retrySafeWrite')>()), sendWrite: mocks.send }));
const { LimitRecord } = await import('@/components/question/LimitRecord');
Element.prototype.scrollIntoView = vi.fn();
beforeEach(() => { mocks.refresh.mockReset(); mocks.send.mockReset(); mocks.send.mockResolvedValue({ kind: 'saved', status: 201, body: [] }); });
afterEach(cleanup);

const RECORD = {
  id: 'd9', kind: 'cannot_establish', goOn: 'replace', lookAgainOn: '2098-05-04', texts: { leavesOpen: 'Who labelled it', reason: 'The hospital closed' }, textsErased: null,
  decidedBy: { kind: 'outside_role', role: 'supervisor' }, receivedAt: '2026-12-01T08:00:00.000Z',
} as unknown as ItemDecisionView;
const at = (over: object = {}) => (
  <LimitRecord orgSlug="org" projectId="p1" questionId="Q-PP-02" answerNumber={3} inUse={false} record={null} viewer={{ userId: 'u1', name: 'Grace A.' }} members={[{ userId: 'u1', name: 'Grace A.' }, { userId: 'u2', name: 'Okello J.' }]} {...over} />
);
const press = async (name: string) => { await act(async () => { fireEvent.click(screen.getByRole('button', { name })); }); };
const box = (label: string) => screen.getByLabelText(new RegExp(`^${label.replace(/[?]/g, '\\?')}`)) as HTMLInputElement;
const type = (label: string, value: string) => fireEvent.change(box(label), { target: { value } });
const date = (d: string, m: string, y: string) => {
  const g = within(screen.getByRole('group', { name: new RegExp(`^${C.lookAgainOn}`) }));
  for (const [l, v] of [['Day', d], ['Month', m], ['Year', y]]) fireEvent.change(g.getByLabelText(l), { target: { value: v } });
};
const fill = () => { type(C.leavesOpen, ' Who labelled it '); type('Who decided', 'member:u2'); type(C.reason, 'The hospital closed'); date('4', '5', '2098'); };
const sent = () => mocks.send.mock.calls.at(-1) as [string, string, Record<string, unknown>];
const open = async (button: string, heading: string) => { await press(button); await screen.findByRole('form', { name: heading }); };

describe('recording it', () => {
  it('sends the answer that was on screen, and says that it is saved', async () => {
    render(at());
    await open(B.record, C.heading);
    // The first press waits for the form's code, which arrives outside of it: the focus follows a moment later.
    await waitFor(() => expect(document.activeElement).toBe(box(C.leavesOpen)));
    fill();
    await press(C.submit);
    expect(sent().slice(0, 2)).toEqual(['/api/v1/orgs/org/projects/p1/item-decisions', 'POST']);
    expect(sent()[2]).toMatchObject({ kind: 'cannot_establish', questionId: 'Q-PP-02', answerNumber: 3, leavesOpen: 'Who labelled it', reason: 'The hospital closed', decidedBy: { kind: 'member', userId: 'u2' }, lookAgainOn: '2098-05-04', goOn: null });
    expect(screen.getAllByRole('status').map((x) => x.textContent)).toContain(C.saved);
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: B.record }));
  });
  it('sends nothing while a box is missing, and leads to each', async () => {
    render(at({ inUse: true }));
    await open(B.record, C.heading);
    await press(C.submit);
    expect(mocks.send).not.toHaveBeenCalled();
    const links = screen.getAllByRole('link');
    expect(links.map((a) => a.textContent)).toEqual([M.leavesOpen, M.decidedBy, M.reason, M.lookAgainOn, C.goOnMissing]);
    for (const a of links) { const to = document.getElementById(a.getAttribute('href')!.slice(1)); expect(to?.matches('input, textarea, select'), a.textContent ?? '').toBe(true); }
  });
  it('refuses a day that has passed', async () => {
    render(at());
    await open(B.record, C.heading);
    fill(); date('4', '5', '2020');
    await press(C.submit);
    expect(screen.getByRole('link').textContent).toBe(M.lookAgainPast);
  });
  it('asks what happens now only where people rely on the system', async () => {
    render(at({ inUse: true }));
    await open(B.record, C.heading);
    fill(); fireEvent.click(screen.getByRole('radio', { name: C.goOnChoices.gap_stated }));
    await press(C.submit);
    expect(sent()[2]).toMatchObject({ goOn: 'gap_stated' });
  });
  it('keeps the text and loads the page again when the question was answered meanwhile, then sends the new answer\'s number', async () => {
    mocks.send.mockResolvedValueOnce({ kind: 'rejected', status: 409, body: { error: DECISION_REFUSALS.answerMoved, code: 'answer_moved', current: { questionId: 'Q-PP-02', answerNumber: 4 } } });
    const page = render(at());
    await open(B.record, C.heading);
    fill();
    await press(C.submit);
    await waitFor(() => expect(mocks.refresh).toHaveBeenCalledTimes(1));
    expect(screen.getByRole('alert').textContent).not.toBe('');
    expect(box(C.leavesOpen).value).toBe(' Who labelled it ');
    page.rerender(at({ answerNumber: 4 }));
    await press(C.submit);
    expect(sent()[2]).toMatchObject({ answerNumber: 4 });
  });
  it('says a refusal that has no box as a sentence, with no link', async () => {
    mocks.send.mockResolvedValueOnce({ kind: 'rejected', status: 422, body: { error: 'x', code: 'validation', fields: [{ field: 'questionId', message: M.notAsked }] } });
    render(at());
    await open(B.record, C.heading);
    fill();
    await press(C.submit);
    expect(screen.getByRole('alert').textContent).toContain(M.notAsked);
    expect(screen.queryByRole('link')).toBeNull();
  });
});

describe('a record that stands', () => {
  it('opens with what it holds, and a change replaces it', async () => {
    render(at({ record: RECORD, inUse: true }));
    await open(B.change, C.headingChange);
    expect([box(C.leavesOpen).value, box(C.reason).value, box('Who decided').value]).toEqual(['Who labelled it', 'The hospital closed', 'outside:supervisor']);
    await press(C.submitChange);
    expect(sent()[2]).toMatchObject({ kind: 'cannot_establish', lookAgainOn: '2098-05-04', goOn: 'replace', decidedBy: { kind: 'outside_role', role: 'supervisor' } });
  });
  it('is ended with a reason', async () => {
    render(at({ record: RECORD }));
    await open(B.change, C.headingChange);
    await press(C.end);
    await screen.findByRole('form', { name: C.headingEnd });
    await press(C.end);
    expect(screen.getByRole('link').textContent).toBe(M.reason);
    type(C.endWhy, 'We found the list');
    await press(C.end);
    expect(sent()[0]).toBe('/api/v1/orgs/org/projects/p1/item-decisions/d9/end');
    expect(sent()[2]).toMatchObject({ reason: 'We found the list' });
    expect(screen.getAllByRole('status').map((x) => x.textContent)).toContain(C.ended);
  });
});
