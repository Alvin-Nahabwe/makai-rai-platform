/**
 * `DRAFT_PREFIX` of lib/client/drafts.ts, written here so the store stays out of the pages that only need to know whether
 * an account has drafts on this device (a test pins the two equal, through lib/client/signOutClearingDrafts.ts). This module
 * imports nothing: the gate frame's Sign out reads it on S-05 and S-29, whose first visits are held to their budgets.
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

function isLive(key: string): boolean {
  try {
    return Date.now() - Date.parse((JSON.parse(localStorage.getItem(key) ?? '') as { savedAt: string }).savedAt) <= KEPT_MS;
  } catch {
    // Not a draft, or one entry the storage refuses: the others are still counted.
    return false;
  }
}
