// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WithdrawConfirm } from '@/components/decision/WithdrawConfirm';
import { WithdrawDecision, type WithdrawDecisionProps } from '@/components/decision/WithdrawDecision';
import { FORM_ON_DEMAND_COPY as D, WITHDRAW_COPY as C } from '@/lib/decision/copy';
import { WITHDRAW_TEXT } from '@/lib/question/withdrawOutcome';
import type { DecisionVersionView } from '@/types/api';

/** The withdrawal's confirmation is fetched when somebody asks for it (FR-DEC-08, NFR-PERF-01): the button, what it says while it waits, and where the focus goes. */
const mocks = vi.hoisted(() => ({ send: vi.fn(), refresh: vi.fn(), report: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: mocks.refresh }) }));
vi.mock('@/lib/client/retrySafeWrite', async (original) => ({ ...await original<typeof import('@/lib/client/retrySafeWrite')>(), sendWrite: mocks.send }));
vi.mock('@/lib/client/reportClientError', () => ({ reportClientError: mocks.report }));

const version = (more: Partial<DecisionVersionView> = {}) => ({
  id: 'v1', projectId: 'p1', questionId: 'Q-PP-02', versionNumber: 1, status: 'done', receivedAt: '2026-12-29T09:00:00.000Z', enteredBy: { userId: 'u1', name: 'Amina', formerMember: false }, ...more,
}) as unknown as DecisionVersionView;
type Load = NonNullable<WithdrawDecisionProps['load']>;
const here: Load = async () => ({ WithdrawConfirm });
const control = (load: Load, current = version()) => <WithdrawDecision orgSlug="acme" projectId="p1" stage="pre-processing" questionId="Q-PP-02" current={current} canWithdraw load={load} />;
const press = async (name: string) => { await act(async () => { fireEvent.click(screen.getByRole('button', { name })); }); };
const fill = () => {
  fireEvent.change(screen.getByLabelText(new RegExp(C.codeLabel.slice(0, 20))), { target: { value: 'duplicate' } });
  fireEvent.change(screen.getByLabelText(new RegExp(C.reasonLabel)), { target: { value: 'Entered twice.' } });
};
const active = () => document.activeElement;

beforeEach(() => { Element.prototype.scrollIntoView = () => {}; for (const m of Object.values(mocks)) m.mockReset(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('the withdrawal, loaded when it is asked for', () => {
  it('opens with the focus in its first field, and Cancel gives it back to the button', async () => {
    const load = vi.fn(here);
    render(control(load));
    expect(load).not.toHaveBeenCalled();
    await press(C.trigger);
    expect(active()?.id).toBe('withdraw-code');
    await press('Cancel');
    expect(active()).toBe(screen.getByRole('button', { name: C.trigger }));
  });

  it.each([
    ['fails', () => Promise.reject(new Error('gone')), 0], ['does not arrive', () => new Promise<never>(() => {}), 10_000],
  ] as const)('when its code %s, says so beside the button, tells the server, and opens at the next press', async (_name, bad, ms) => {
    vi.useFakeTimers();
    const load = vi.fn<Load>().mockImplementationOnce(bad).mockImplementation(here);
    render(control(load));
    const button = screen.getByRole('button', { name: C.trigger });
    button.focus();
    fireEvent.click(button);
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    if (ms > 0) expect(button.getAttribute('aria-busy')).toBe('true');
    await act(async () => { await vi.advanceTimersByTimeAsync(ms); });
    expect(screen.getByText(D.notLoaded(C.trigger))).toBeTruthy();
    expect(mocks.report).toHaveBeenCalledTimes(1);
    expect(active()).toBe(button);
    fireEvent.click(button);
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(screen.queryByText(D.notLoaded(C.trigger))).toBeNull();
    expect(active()?.id).toBe('withdraw-code');
  });

  it('a refused press puts the focus on the first field in error and sends nothing', async () => {
    render(control(here));
    await press(C.trigger);
    await press(C.action);
    expect(mocks.send).not.toHaveBeenCalled();
    expect(active()?.id).toBe('withdraw-code');
    expect(document.getElementById('withdraw-reason-error')).toBeTruthy();
  });

  it('after the withdrawal the result line has the focus, and stays when the withdrawn version arrives', async () => {
    mocks.send.mockResolvedValue({ kind: 'saved', status: 201, body: version({ id: 'v2', versionNumber: 2, status: 'withdrawn' as never }) });
    const r = render(control(here));
    await press(C.trigger); fill(); await press(C.action);
    const line = document.querySelector('[data-withdraw-status]');
    expect(line?.textContent).toBe(WITHDRAW_TEXT.withdrawn);
    expect(active()).toBe(line);
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
    r.rerender(control(here, version({ id: 'v2', versionNumber: 2, status: 'withdrawn' as never })));
    expect(document.querySelector('[data-withdraw-status]')?.textContent).toBe(WITHDRAW_TEXT.withdrawn);
    expect(screen.queryByRole('button', { name: C.trigger })).toBeNull();
    r.rerender(control(here, version({ id: 'v3', versionNumber: 3 })));
    expect(document.querySelector('[data-withdraw-status]')?.textContent).toBe('');
  });

  it('a withdrawal that may not have arrived says so and leaves the focus on Retry, which sends the same request again', async () => {
    mocks.send.mockResolvedValueOnce({ kind: 'not_saved', reason: 'network' }).mockResolvedValueOnce({ kind: 'saved', status: 200, body: version({ versionNumber: 2 }) });
    render(control(here));
    await press(C.trigger); fill();
    screen.getByRole('button', { name: C.action }).focus();
    await press(C.action);
    expect(document.querySelector('[data-withdraw-alert]')?.textContent).toBe(WITHDRAW_TEXT.maybeArrived);
    expect(active()).toBe(screen.getByRole('button', { name: C.retry }));
    await press(C.retry);
    expect(mocks.send.mock.calls[1][2]).toEqual(mocks.send.mock.calls[0][2]);
    expect(document.querySelector('[data-withdraw-status]')?.textContent).toBe(WITHDRAW_TEXT.withdrawn);
  });

  it('Cancel keeps what was typed, and the request that may have arrived, for the next time it is opened', async () => {
    mocks.send.mockResolvedValueOnce({ kind: 'not_saved', reason: 'timeout' }).mockResolvedValueOnce({ kind: 'saved', status: 200, body: version({ versionNumber: 2 }) });
    render(control(here));
    await press(C.trigger); fill(); await press(C.action); await press('Cancel');
    await press(C.trigger);
    expect(screen.getByLabelText<HTMLTextAreaElement>(new RegExp(C.reasonLabel)).value).toBe('Entered twice.');
    await press(C.action);
    expect(mocks.send.mock.calls[1][2]).toEqual(mocks.send.mock.calls[0][2]);
  });

  it('a failure that comes after Cancel is still said', async () => {
    let answer: (v: unknown) => void = () => {};
    mocks.send.mockImplementationOnce(() => new Promise((r) => { answer = r; }));
    render(control(here));
    await press(C.trigger); fill(); await press(C.action); await press('Cancel');
    expect(document.querySelector('[data-withdraw-status]')?.textContent).toBe(WITHDRAW_TEXT.withdrawing);
    await act(async () => { answer({ kind: 'not_saved', reason: 'network' }); });
    expect(document.querySelector('[data-withdraw-status]')?.textContent).toBe(WITHDRAW_TEXT.maybeArrived);
  });
});
