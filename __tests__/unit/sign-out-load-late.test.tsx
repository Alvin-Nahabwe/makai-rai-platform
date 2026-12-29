import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** A sign-out whose code neither arrives nor fails, as on a stalled connection: the press ends and says so. */
vi.mock('next/navigation', () => ({ usePathname: () => '/orgs/a/dashboard' }));
vi.mock('@/lib/client/lastProject', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/client/lastProject')>()), clearLastProjects: vi.fn() }));
vi.mock('@/lib/client/signOutClearingDrafts', () => new Promise(() => {}));
const { SIGN_OUT_LOAD_MS, loadSignOutClearingDrafts } = await import('@/lib/client/signOutPress');
const { signOutFromRail } = await import('@/components/layout/Rail');

describe('the sign-out code does not arrive', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.spyOn(console, 'warn').mockImplementation(() => {}); vi.stubGlobal('window', { dispatchEvent() {} }); });
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

  it('the load is given up after ten seconds, and the next press tries again', async () => {
    const pending = { current: false };
    const phases: string[] = [];
    const press = signOutFromRail('u1', (p) => phases.push(p), pending);
    await vi.advanceTimersByTimeAsync(SIGN_OUT_LOAD_MS - 1);
    expect(phases).toEqual(['working']);
    await vi.advanceTimersByTimeAsync(1);
    await press;
    expect(phases).toEqual(['working', 'stillSignedIn']);
    expect(pending.current).toBe(false);
    expect(SIGN_OUT_LOAD_MS).toBe(10_000);
  });

  it('no timer is left behind', async () => {
    const load = loadSignOutClearingDrafts().catch(() => 'late');
    await vi.advanceTimersByTimeAsync(SIGN_OUT_LOAD_MS);
    expect(await load).toBe('late');
    expect(vi.getTimerCount()).toBe(0);
  });
});
