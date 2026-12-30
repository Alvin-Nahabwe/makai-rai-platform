// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DECISION_FORM_COPY } from '@/lib/decision/form/copy';
import type { ConflictViewProps } from '@/components/decision/ConflictView';
import type { DecisionVersionView } from '@/types/api';

/** The conflict view's code is fetched when a conflict arises. The form is hidden meanwhile, so whatever happens to it the person needs a way on. */
const reported = vi.hoisted(() => vi.fn());
vi.mock('@/lib/client/reportClientError', () => ({ reportClientError: reported }));
const { ConflictOnDemand, CONFLICT_LOAD_MS } = await import('@/components/decision/ConflictOnDemand');
const C = DECISION_FORM_COPY.conflict;
const NOT_SHOWN = /could not be shown side by side/;

const props = (more: Partial<ConflictViewProps> = {}): ConflictViewProps & { historyHref: string } => ({
  current: { id: 'v2', versionNumber: 2, status: 'done', scopeAnswer: null, reason: 'Theirs', reasonErased: null, parts: null, partTextsErased: null, withdrawalCode: null, evidence: [], declaredDate: '2026-12-29',
    decidedBy: { kind: 'member', user: { userId: 'u2', name: 'Joseph K.', formerMember: false } }, enteredBy: { userId: 'u2', name: 'Joseph K.', formerMember: false }, receivedAt: '2026-12-29T09:00:00.000Z' } as unknown as DecisionVersionView,
  mine: { status: 'partly', scopeAnswer: null, reason: 'Mine', decidedBy: null, date: { day: '', month: '', year: '' } } as never,
  viewerId: 'u-me', question: {}, historyHref: '/history', onSaveMine: vi.fn(), onEditMine: vi.fn(), onDiscard: vi.fn(), ...more,
});
const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

describe('the conflict view, loaded when it is needed', () => {
  beforeEach(() => { vi.useFakeTimers(); reported.mockClear(); });
  afterEach(() => { cleanup(); vi.useRealTimers(); });

  it('shows both versions once its code is here, with the focus on its heading', async () => {
    const { ConflictView } = await import('@/components/decision/ConflictView');
    render(<ConflictOnDemand {...props()} load={async () => ({ ConflictView })} />);
    await wait(0);
    expect(screen.getByText('Theirs')).toBeTruthy();
    expect(screen.getByText('Mine')).toBeTruthy();
    expect(document.activeElement?.textContent).toBe(C.heading);
    expect(reported).not.toHaveBeenCalled();
  });

  it.each([
    ['fails', () => Promise.reject(new Error('gone')), 0],
    ['does not arrive', () => new Promise<never>(() => {}), CONFLICT_LOAD_MS],
  ] as const)('when it %s, says what happened and lets the person go on with their version', async (_name, load, ms) => {
    const p = props();
    render(<ConflictOnDemand {...p} load={load} />);
    await wait(ms);
    expect(document.activeElement?.textContent).toBe(C.heading);
    const said = document.getElementById(document.activeElement!.getAttribute('aria-describedby')!)!.textContent;
    expect(said).toMatch(/^Joseph K\. saved a newer version at \d\d:\d\d .*could not be shown side by side/);
    // The way to the saved version keeps this page, whose browser may keep no copy of the person's text.
    const link = screen.getByRole('link', { name: /opens in a new tab/ });
    expect([link.getAttribute('href'), link.getAttribute('target')]).toEqual(['/history', '_blank']);
    fireEvent.click(screen.getByRole('button', { name: C.editMine }));
    expect(p.onEditMine).toHaveBeenCalledTimes(1);
    expect(reported).toHaveBeenCalledTimes(1);
  });

  it('says that it is loading until then, and stays with what it said when the code comes after it', async () => {
    const { ConflictView } = await import('@/components/decision/ConflictView');
    let arrive: (m: { ConflictView: typeof ConflictView }) => void = () => {};
    render(<ConflictOnDemand {...props()} load={() => new Promise((r) => { arrive = r; })} />);
    await wait(CONFLICT_LOAD_MS - 1);
    expect(screen.queryByText(NOT_SHOWN)).toBeNull();
    // The pressed Save is gone: the focus is on the line that says why, which is read out by that.
    expect(document.activeElement).toBe(screen.getByText(C.loading));
    await wait(1);
    arrive({ ConflictView });
    await wait(0);
    expect(screen.getByText(NOT_SHOWN)).toBeTruthy();
    expect(screen.queryByText('Theirs')).toBeNull();
  });

  it('leaves no timer and reports nothing when it is taken away first', async () => {
    const { unmount } = render(<ConflictOnDemand {...props()} load={() => new Promise<never>(() => {})} />);
    unmount();
    await wait(0);   // what moving the focus left behind
    expect(vi.getTimerCount()).toBe(0);
    await wait(CONFLICT_LOAD_MS);
    expect(reported).not.toHaveBeenCalled();
  });
});
