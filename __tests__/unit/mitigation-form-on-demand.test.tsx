// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openDraftStore } from '@/lib/client/drafts';
import { FORM_ON_DEMAND_COPY as C } from '@/lib/decision/copy';
import { emptyMitigationValue, mitigationDraftTarget } from '@/lib/findings/formRules';

/** The form of a mitigation is fetched when it is opened (NFR-PERF-01): by a press, by a draft in this browser, or by the address. */
const mocks = vi.hoisted(() => ({ report: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
vi.mock('@/lib/client/reportClientError', () => ({ reportClientError: mocks.report }));
const { MitigationFormToggle } = await import('@/components/findings/MitigationFormToggle');
const U = { userId: 'u1', name: 'Grace A.', formerMember: false };
const LABEL = 'Add a mitigation' as const;
type Load = NonNullable<Parameters<typeof MitigationFormToggle>[0]['load']>;
const real: Load = () => import('@/components/findings/MitigationForm');
const at = (over: object = {}) => <MitigationFormToggle label={LABEL} orgSlug="org" projectId="p1" findingId="f1" base={null} owners={[U]} controls={[]} userId="u1" orgId="o1" leaveFocusTo="h" load={real} {...over} />;
const button = () => screen.getByRole('button', { name: LABEL });
const press = async () => { await act(async () => { fireEvent.click(button()); }); };
const draft = () => openDraftStore()!.write(mitigationDraftTarget({ userId: 'u1', orgId: 'o1', projectId: 'p1', findingId: 'f1', mitigationId: null }),
  { baseVersionNumber: null, value: { ...emptyMitigationValue(null), what: 'Kept wording' }, savedAt: new Date().toISOString(), savePressedAt: null, retry: { requestId: null, sentBody: null } });
beforeEach(() => { window.localStorage.clear(); mocks.report.mockReset(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('while the code has never come', () => {
  // These run first: once the code has come, the page keeps it.
  it('a failed fetch leaves the button, says what to do, and reports it', async () => {
    render(at({ load: () => Promise.reject(new Error('offline')) }));
    await press();
    expect(screen.getByRole('alert').textContent).toBe(C.notLoaded(LABEL));
    expect(button()).toBeTruthy();
    expect(mocks.report).toHaveBeenCalledTimes(1);
  });
  it('one that never answers counts as failed after ten seconds, and a late answer opens nothing', async () => {
    vi.useFakeTimers();
    let give: (m: Awaited<ReturnType<Load>>) => void = () => undefined;
    render(at({ load: () => new Promise((r) => { give = r; }) }));
    await press();
    expect(screen.getByRole('status').textContent).toBe(C.loading);
    await act(async () => { await vi.advanceTimersByTimeAsync(10_000); });
    expect(screen.getByRole('alert').textContent).toBe(C.notLoaded(LABEL));
    await act(async () => { give({ MitigationForm: () => <form aria-label="late" /> } as unknown as Awaited<ReturnType<Load>>); });
    expect(screen.queryByRole('form')).toBeNull();
  });
  it('a kept draft whose form cannot be fetched is said too, and stays in the browser', async () => {
    draft();
    render(at({ load: () => Promise.reject(new Error('offline')) }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(C.notLoaded(LABEL)));
    expect(window.localStorage.length).toBe(1);
  });
});

describe('opening it', () => {
  // First here: afterwards the page keeps the code, and nothing is waited for.
  it('late: it opens, and leaves the focus with somebody who has gone on to another box', async () => {
    let give: (m: Awaited<ReturnType<Load>>) => void = () => undefined;
    const elsewhere = document.body.appendChild(document.createElement('input'));
    render(at({ load: () => new Promise((r) => { give = r; }) }));
    button().focus();
    await press();
    elsewhere.focus();
    const code = await real();
    await act(async () => { give(code); });
    expect(await screen.findByRole('radio', { name: 'Planned' })).toBeTruthy();
    expect(document.activeElement).toBe(elsewhere);
    elsewhere.remove();
  });
  it('by a press: the first field takes the focus', async () => {
    render(at());
    await press();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'Planned' })));
  });
  it('by a kept draft: with what was typed, and without taking the focus', async () => {
    draft();
    render(at());
    await waitFor(() => expect(document.querySelector<HTMLTextAreaElement>('textarea[name="what"]')?.value).toBe('Kept wording'));
    expect(document.activeElement).toBe(document.body);
  });
  it('by the address: with the focus in the form', async () => {
    render(at({ openOnArrival: true }));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'Planned' })));
  });
});
