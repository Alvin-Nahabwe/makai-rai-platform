import { DRAFT_KEY_PREFIX } from '@/lib/client/draftKeys';

/** `DRAFT_TTL_DAYS` of lib/client/drafts.ts in milliseconds, written here so the store stays out of the sidebar (a test compares the counts). */
const KEPT_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * How many drafts of this account the browser holds that are not past their seven days: what M-41 warns about before a
 * sign-out removes them. The draft store's own `count` without the store, whose code would otherwise be part of the first
 * visit of every page with the sidebar, /help included (NFR-PERF-02). It only reads, so a browser whose storage is full,
 * where the store does not open, answers as well. An entry that cannot be read is not counted, as in the store; one with
 * a date but another part missing is, because the sign-out removes it. Storage that cannot be read at all counts as none.
 */
export function countLiveDrafts(userId: string, now: Date): number {
  if (userId === '') return 0;
  let n = 0;
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k?.startsWith(`${DRAFT_KEY_PREFIX}${userId}:`) && isLive(k, now)) n += 1;
    }
  } catch {
    // No storage, or storage that refuses access: nothing more can be counted, and nothing could be kept there.
  }
  return n;
}

function isLive(key: string, now: Date): boolean {
  try {
    const draft = JSON.parse(localStorage.getItem(key) ?? 'null') as { savedAt: string };
    return now.getTime() - Date.parse(draft.savedAt) <= KEPT_MS;
  } catch {
    // Not a draft, or one entry the storage refuses: the others are still counted.
    return false;
  }
}
