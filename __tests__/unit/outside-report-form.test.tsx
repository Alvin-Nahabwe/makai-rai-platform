// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import { raiseFormErrors, raiseRequestBody, type RaiseFormValue } from '@/lib/findings/formRules';
import { REPORT_FIELDS_COPY as E, REPORT_FORM_COPY as C } from '@/lib/findings/report/copy';
import type { RaiseFormData } from '@/lib/findings/pageData';

/** A finding that somebody outside the team reported, in the form that raises one (FR-FND-02): offered, checked, and sent only while it is ticked. */
const mocks = vi.hoisted(() => ({ refresh: vi.fn(), send: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: mocks.refresh, push: vi.fn() }) }));
vi.mock('@/lib/client/retrySafeWrite', async (original) => ({ ...(await original<typeof import('@/lib/client/retrySafeWrite')>()), sendWrite: mocks.send }));
const { RaiseFindingForm } = await import('@/components/findings/RaiseFindingForm');
beforeEach(() => { mocks.refresh.mockReset(); mocks.send.mockReset(); mocks.send.mockResolvedValue({ kind: 'saved', status: 201, body: { id: 'f1' } }); });
afterEach(cleanup);

const NO_DAY = { day: '', month: '', year: '' };
const DAY = { day: '4', month: '12', year: '2026' };
const REPORT = { on: true, by: ' A nurse at the clinic ', how: ' By phone ', day: DAY };
const value = (over: Partial<RaiseFormValue> = {}): RaiseFormValue => ({ title: 'T', description: 'D', stage: 'post-processing', riskArea: '', ...over });

describe('what the form sends', () => {
  it('nothing about a report unless the box is ticked', () => {
    expect(raiseRequestBody(value(), null)).not.toHaveProperty('reported');
    expect(raiseRequestBody(value({ report: { ...REPORT, on: false } }), null)).not.toHaveProperty('reported');
  });
  it('who, how and the day, or only who', () => {
    expect(raiseRequestBody(value({ report: REPORT }), null).reported).toEqual({ by: 'A nurse at the clinic', how: 'By phone', on: '2026-12-04' });
    expect(raiseRequestBody(value({ report: { ...REPORT, how: '  ', day: NO_DAY } }), null).reported).toEqual({ by: 'A nurse at the clinic', how: null, on: null });
  });
});

it('says above the button that nothing typed is kept before the finding is raised', () => {
  const { container } = render(<RaiseFindingForm orgSlug="o" projectId="p" data={{ prefill: null, asksReport: false, areas: { 'pre-processing': [], 'in-processing': [], 'post-processing': [] } }} />);
  const text = container.textContent ?? '';
  expect(text).toContain('you lose what you typed.');
  expect(text.indexOf(FINDINGS_COPY.raise.notKept)).toBeLessThan(text.lastIndexOf(FINDINGS_COPY.raise.submit));
});

describe('what the form checks', () => {
  const faults = (report: Partial<typeof REPORT>, today = '2026-12-30') => raiseFormErrors(value({ report: { ...REPORT, ...report } }), today);
  it('asks for who, within the limits, and for a day that is a date and has come', () => {
    expect(faults({})).toEqual([]);
    expect(faults({ by: ' ' })).toEqual([{ field: 'reportedBy', message: E.reportedBy }]);
    expect(faults({ by: 'x'.repeat(201), how: 'y'.repeat(201) })).toEqual([{ field: 'reportedBy', message: FINDINGS_COPY.tooLong(201, 200) }, { field: 'reportedHow', message: FINDINGS_COPY.tooLong(201, 200) }]);
    expect(faults({ day: { ...DAY, month: '' } })).toEqual([{ field: 'reportedOn', message: E.reportedOn }]);
    expect(faults({}, '2026-12-03')).toEqual([{ field: 'reportedOn', message: E.reportedOnLater }]);
    expect(faults({}, '2026-12-04')).toEqual([]);
    expect(faults({ how: '', day: NO_DAY })).toEqual([]);
  });
  it('checks nothing while the box is off', () => { expect(faults({ on: false, by: '' })).toEqual([]); });
});

const areas = { 'pre-processing': [], 'in-processing': [], 'post-processing': [] } as RaiseFormData['areas'];
const show = (asksReport: boolean) => render(<RaiseFindingForm orgSlug="org" projectId="p" data={{ areas, prefill: null, asksReport }} />);
const type = (label: string, v: string) => fireEvent.change(screen.getByLabelText(label), { target: { value: v } });
const press = async () => { await act(async () => { fireEvent.click(screen.getByRole('button', { name: FINDINGS_COPY.raise.submit })); }); };
const fill = () => { type(FINDINGS_COPY.raise.title, 'Wrong advice'); type(FINDINGS_COPY.raise.description, 'It names the wrong dose.'); type(FINDINGS_COPY.raise.stage, 'post-processing'); };

describe('the form', () => {
  it('offers the box only where the findings have types', () => {
    show(false);
    expect(screen.queryByLabelText(C.outside)).toBeNull();
  });
  it('opens the boxes with the tick, warns against names, and empties them after the finding was raised', async () => {
    show(true);
    fill();
    expect(screen.queryByLabelText(C.by)).toBeNull();
    fireEvent.click(screen.getByLabelText(C.outside));
    expect(document.getElementById(screen.getByLabelText(C.by).getAttribute('aria-describedby')!.split(' ')[0])?.textContent).toBe(C.byHint);
    type(C.by, 'A nurse'); type(C.how, 'By phone');
    const day = within(screen.getByRole('group', { name: C.on }));
    for (const [l, v] of [['Day', '4'], ['Month', '12'], ['Year', '2026']]) fireEvent.change(day.getByLabelText(l), { target: { value: v } });
    await press();
    expect(mocks.send.mock.calls[0][2]).toMatchObject({ title: 'Wrong advice', reported: { by: 'A nurse', how: 'By phone', on: '2026-12-04' } });
    expect((screen.getByLabelText(C.outside) as HTMLInputElement).checked).toBe(false);
  });
  it('leads from the summary to a box that is wrong, and shows what the server refused beside it', async () => {
    show(true);
    fill();
    fireEvent.click(screen.getByLabelText(C.outside));
    await press();
    expect(mocks.send).not.toHaveBeenCalled();
    const link = screen.getByRole('link', { name: E.reportedBy });
    expect(document.querySelector(link.getAttribute('href')!)).toBe(screen.getByLabelText(C.by));
    type(C.by, 'A nurse');
    mocks.send.mockResolvedValue({ kind: 'rejected', status: 422, body: { error: 'x', code: 'validation', fields: [{ field: 'reportedOn', message: E.reportedOnLater }] } });
    await press();
    const day = screen.getByRole('link', { name: E.reportedOnLater });
    expect(document.querySelector(day.getAttribute('href')!)).toBe(screen.getByRole('group', { name: C.on }));
  });
  it('keeps what is typed while the finding is being saved', async () => {
    let answer: (v: unknown) => void = () => {};
    mocks.send.mockImplementationOnce(() => new Promise((r) => { answer = r; }));
    show(true);
    fill();
    await press();
    type(FINDINGS_COPY.raise.title, 'A second one');
    await act(async () => { answer({ kind: 'saved', status: 201, body: { id: 'f1' } }); });
    expect((screen.getByLabelText(FINDINGS_COPY.raise.title) as HTMLInputElement).value).toBe('A second one');
    expect(screen.getByRole('link', { name: FINDINGS_COPY.raise.viewFinding })).toBeTruthy();
    // The button would raise it again.
    expect(screen.getByText(FINDINGS_COPY.raise.leftOver, { exact: false })).toBeTruthy();
    fill();
    await press();
    expect(screen.queryByText(FINDINGS_COPY.raise.leftOver, { exact: false })).toBeNull();
    expect((screen.getByLabelText(FINDINGS_COPY.raise.title) as HTMLInputElement).value).toBe('');
  });
});
