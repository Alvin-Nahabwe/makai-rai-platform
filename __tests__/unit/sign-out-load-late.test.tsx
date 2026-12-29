// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** A sign-out whose code neither arrives nor fails, as on a stalled connection: each way to sign out ends and says so, and can be pressed again. */
vi.mock('next/navigation', () => ({ usePathname: () => '/orgs/a/dashboard', useRouter: () => ({ refresh() {}, push() {} }) }));
const code = vi.hoisted(() => {
  let arrive: (module: unknown) => void = () => {};
  const loaded = new Promise((resolve) => { arrive = resolve; });
  return { loaded, arrive: (m: unknown) => arrive(m) };
});
vi.mock('@/lib/client/signOutClearingDrafts', () => code.loaded);
const { SIGN_OUT_LOAD_MS, loadSignOutClearingDrafts, signOutMessage } = await import('@/lib/client/signOutPress');
const { signOutFromRail } = await import('@/components/layout/Rail');
const { SignOutWithDraftsGuard } = await import('@/components/decision/SignOutWithDraftsGuard');
const { GateSignOut } = await import('@/components/layout/GateSignOut');
const { openDraftStore } = await import('@/lib/client/drafts');

const STILL_SIGNED_IN = signOutMessage('stillSignedIn')!;
const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

describe('the sign-out code does not arrive', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.spyOn(console, 'warn').mockImplementation(() => {}); });
  afterEach(() => { cleanup(); localStorage.clear(); vi.useRealTimers(); vi.restoreAllMocks(); });

  it('the sidebar gives up after ten seconds and can be pressed again', async () => {
    const pending = { current: false };
    const phases: string[] = [];
    const press = signOutFromRail('u1', (p) => phases.push(p), pending);
    await pass(SIGN_OUT_LOAD_MS - 1);
    expect(phases).toEqual(['working']);
    await pass(1);
    await press;
    expect(phases).toEqual(['working', 'stillSignedIn']);
    expect(pending.current).toBe(false);
    expect(SIGN_OUT_LOAD_MS).toBe(10_000);
  });

  it('so does the button of the pages before the sidebar, which keeps the focus', async () => {
    render(<GateSignOut userId="u1" accountReachable />);
    const button = screen.getByRole('button');
    fireEvent.click(button);
    await pass(SIGN_OUT_LOAD_MS);
    expect(screen.getByRole('alert').textContent).toContain(STILL_SIGNED_IN);
    expect(button.getAttribute('aria-busy')).not.toBe('true');
    expect(document.activeElement).toBe(button);
  });

  it('so does the warning about drafts: it closes and the focus is on Sign out again, also after Cancel', async () => {
    const write = () => openDraftStore()!.write({ userId: 'u1', orgId: 'o', projectId: 'p', target: { kind: 'question', questionId: 'Q' } },
      { baseVersionNumber: null, value: {}, savedAt: new Date().toISOString(), savePressedAt: null, retry: { requestId: null, sentBody: null } } as never);
    const phases: string[] = [];
    render(<SignOutWithDraftsGuard userId="u1" onPhase={(p) => phases.push(p)}><button type="button">Leave</button></SignOutWithDraftsGuard>);
    const leave = screen.getByText('Leave');
    write();
    fireEvent.click(leave);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(document.activeElement).toBe(leave);
    fireEvent.click(leave);
    fireEvent.click(screen.getByRole('button', { name: /sign out$/ }));
    await pass(SIGN_OUT_LOAD_MS);
    expect(phases).toEqual(['working', 'stillSignedIn']);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(document.activeElement).toBe(leave);
  });

  // The last case: the code stays there once it has arrived.
  it('code that arrives late signs nobody out by itself; the next press does, and leaves no timer', async () => {
    const signOut = vi.fn(async () => {});
    code.arrive({ signOutClearingDrafts: signOut });
    await pass(SIGN_OUT_LOAD_MS);
    expect(signOut).not.toHaveBeenCalled();
    await loadSignOutClearingDrafts();
    expect(vi.getTimerCount()).toBe(0);
    await signOutFromRail('u1', () => {}, { current: false });
    expect(signOut).toHaveBeenCalledTimes(1);
  });
});
