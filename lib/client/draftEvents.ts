import { DRAFT_KEY_PREFIX } from '@/lib/client/draftKeys';

/**
 * Dispatched on `window` when this page deletes drafts ("Discard my version", "Delete them and sign out"), so what else is on the
 * page reads this browser's drafts again and stops saying that they are kept. The storage event reaches other tabs only. Kept out
 * of lib/client/drafts.ts, whose changes __tests__/lint/d16-permitted-change.test.ts limits.
 */
export const DRAFT_REMOVED_EVENT = 'makrai:draft-removed';

export function announceDraftRemoved(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(DRAFT_REMOVED_EVENT));
}

/** The draft store's own probe key (lib/client/drafts.ts), written and removed each time a store is opened. */
export const PROBE_KEY = `${DRAFT_KEY_PREFIX}probe`;

/**
 * Whether a storage event can be about a draft: a draft key, or a cleared storage (key null). The probe key and every other key
 * are ignored, so another tab opening its draft store cannot make this tab read again.
 */
export function isDraftStorageEvent(key: string | null): boolean {
  return key === null || (key.startsWith(DRAFT_KEY_PREFIX) && key !== PROBE_KEY);
}

/** Calls `changed` when another tab writes or deletes a draft, and when this page says it deleted some. Returns the way to stop. */
export function onDraftsChanged(changed: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const stored = (e: StorageEvent): void => { if (isDraftStorageEvent(e.key)) changed(); };
  window.addEventListener('storage', stored);
  window.addEventListener(DRAFT_REMOVED_EVENT, changed);
  return () => {
    window.removeEventListener('storage', stored);
    window.removeEventListener(DRAFT_REMOVED_EVENT, changed);
  };
}
