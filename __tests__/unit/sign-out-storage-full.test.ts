import { afterEach, expect, it, vi } from 'vitest';

/**
 * When the draft store's chunk loads but refuses to open (its
 * probe write fails: storage full, or blocked writes), signOutClearingDrafts still removes this account's drafts, with
 * the same direct sweep it uses when the chunk cannot load. M-41 promised that deletion before the press.
 */
const signOut = vi.fn(async () => ({ url: 'http://localhost/login' }));

afterEach(() => {
  vi.doUnmock('@/lib/client/drafts');
  vi.unstubAllGlobals();
  vi.resetModules();
});

it('L5-24: a full storage (store null) still removes this account\'s drafts, and only this account\'s, before signOut', async () => {
  const keys = new Map<string, string>([
    ['makrai.draft.v1:u-1:o:p:q:Q-PP-01', '{}'], ['makrai.draft.v1:u-1:o:p:m:f:new', '{}'],
    ['makrai.draft.v1:u-2:o:p:q:Q-PP-01', '{}'], ['other', 'kept'],
  ]);
  let atSignOut: string[] = [];
  signOut.mockImplementationOnce(async () => { atSignOut = [...keys.keys()].sort(); return { url: 'http://localhost/login' }; });
  vi.stubGlobal('window', { location: { href: '', reload: () => {} } });
  vi.stubGlobal('localStorage', {
    get length() { return keys.size; },
    key: (i: number) => [...keys.keys()][i] ?? null,
    removeItem: (k: string) => { keys.delete(k); },
    setItem: () => { throw new Error('QuotaExceededError'); },
  });
  vi.resetModules();
  vi.doMock('next-auth/react', () => ({ signOut }));
  vi.doMock('@/lib/client/drafts', () => ({ openDraftStore: () => null }));
  const { signOutClearingDrafts } = await import('@/lib/client/signOutClearingDrafts');
  await signOutClearingDrafts('u-1', '/login');
  expect(atSignOut).toEqual(['makrai.draft.v1:u-2:o:p:q:Q-PP-01', 'other']);
  expect(signOut).toHaveBeenCalledWith({ callbackUrl: '/login', redirect: false });
});

it('one draft the browser refuses to remove does not keep the account\'s other drafts', async () => {
  const keys = new Map<string, string>([
    ['makrai.draft.v1:u-1:o:p:q:Q-PP-01', '{}'], ['makrai.draft.v1:u-1:o:p:q:Q-PP-02', '{}'], ['makrai.draft.v1:u-2:o:p:q:Q-PP-01', '{}'],
  ]);
  vi.stubGlobal('localStorage', {
    get length() { return keys.size; },
    key: (i: number) => [...keys.keys()][i] ?? null,
    removeItem: (k: string) => { if (k.endsWith('u-1:o:p:q:Q-PP-01')) throw new Error('refused'); keys.delete(k); },
  });
  vi.doMock('next-auth/react', () => ({ signOut }));
  const { sweepAccountDrafts } = await import('@/lib/client/signOutClearingDrafts');
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  sweepAccountDrafts('u-1');
  expect(warn.mock.calls).toEqual([['A draft or last-project key could not be removed at sign-out.']]);
  warn.mockRestore();
  expect([...keys.keys()]).toEqual(['makrai.draft.v1:u-1:o:p:q:Q-PP-01', 'makrai.draft.v1:u-2:o:p:q:Q-PP-01']);
});

it('an empty account id removes nothing', async () => {
  const removeItem = vi.fn();
  vi.stubGlobal('localStorage', { length: 1, key: () => 'makrai.draft.v1::o:p:q:Q-PP-01', removeItem });
  vi.doMock('next-auth/react', () => ({ signOut }));
  const { sweepAccountDrafts } = await import('@/lib/client/signOutClearingDrafts');
  sweepAccountDrafts('');
  expect(removeItem).not.toHaveBeenCalled();
});

it('a sign-out with an empty account id removes no draft and no last-project key', async () => {
  const keys = ['makrai.draft.v1::o:p:q:Q-PP-01', 'makrai:last-project::o'];
  const removeItem = vi.fn();
  vi.stubGlobal('window', { location: { href: '', reload: () => {} } });
  vi.stubGlobal('localStorage', { length: keys.length, key: (i: number) => keys[i] ?? null, removeItem });
  vi.doMock('next-auth/react', () => ({ signOut }));
  vi.doMock('@/lib/client/drafts', () => ({ openDraftStore: () => null }));
  const { signOutClearingDrafts } = await import('@/lib/client/signOutClearingDrafts');
  await signOutClearingDrafts('', '/login');
  expect(removeItem).not.toHaveBeenCalled();
});
