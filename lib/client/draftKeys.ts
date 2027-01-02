/**
 * `DRAFT_PREFIX` of lib/client/drafts.ts, written here so the store stays out of the pages that only count or remove drafts
 * (a test pins the two equal, through lib/client/signOutClearingDrafts.ts). This module imports nothing: S-04, S-05 and
 * S-29 load it, and their first visits are held to their budgets.
 */
export const DRAFT_KEY_PREFIX = 'makrai.draft.v1:';

/** `DRAFT_TTL_DAYS` of lib/client/drafts.ts in milliseconds, written here for the same reason (a test compares the counts). */
const KEPT_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * How many drafts of this account (`makrai.draft.v1:<userId>:…`) this device holds that are not past their seven days: what
 * M-41 warns about before a sign-out removes them, in the sidebar (SignOutWithDraftsGuard) and on the gate pages
 * (GateSignOut, NFR-PRIV-06). The store's own `count` without the store, whose code would otherwise be part of the first
 * visit of every page with one of them, /help included (NFR-PERF-02). It only reads, so a browser whose storage is full, where
 * the store does not open, answers as well. An entry that cannot be read is not counted, as in the store; one with a date but
 * another part missing is, because the sign-out removes it.
 */
export function countAccountDrafts(userId: string): number {
  return userId === '' ? 0 : storageKeys(`${DRAFT_KEY_PREFIX}${userId}:`).filter(isLive).length;
}

/**
 * The localStorage keys that start with `prefix`, collected first: removing while iterating shifts indexes. None where there is
 * no storage or it refuses access (a privacy mode): this code could have kept nothing there.
 */
export function storageKeys(prefix: string): string[] {
  const keys: string[] = [];
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k?.startsWith(prefix)) keys.push(k);
    }
  } catch {
    // Refused only now, after some keys were listed, reads as none too: the two cases cannot be told apart, and a warning
    // would fire at every sign-out of a browser that refuses storage.
    return [];
  }
  return keys;
}

/**
 * Removes every localStorage key that starts with `prefix`, each on its own: one that the browser lists but refuses to remove
 * stays on this device and does not keep the others. That is said once per key, in fixed words, because a leftover key keeps
 * ids of a person's work, and a draft's text, on this device.
 *
 * Where the keys cannot be listed nothing is removed. If they can be listed later, another account's sign-in removes the
 * drafts (S-01's purgeOtherAccounts, S-04's signInAfterCreated), and that person's first project page the last-project keys
 * (rememberLastProject).
 */
export function removeKeys(prefix: string): void {
  for (const k of storageKeys(prefix)) {
    try {
      localStorage.removeItem(k);
    } catch {
      console.warn('A draft or last-project key could not be removed.');
    }
  }
}

/**
 * Removes this account's draft keys directly: the store's own `purgeAccount` without the store. Used by a sign-out when the
 * store's chunk cannot load, or loads and cannot open (its probe write refused), and by the sidebar's warning
 * (SignOutWithDraftsGuard), whose pages do not load the store.
 */
export function sweepAccountDrafts(userId: string): void {
  if (userId !== '') removeKeys(`${DRAFT_KEY_PREFIX}${userId}:`);
}

function isLive(key: string): boolean {
  try {
    return Date.now() - Date.parse((JSON.parse(localStorage.getItem(key) ?? '') as { savedAt: string }).savedAt) <= KEPT_MS;
  } catch {
    // Not a draft, or one entry the storage refuses: the others are still counted.
    return false;
  }
}
