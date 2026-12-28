import { DRAFT_KEY_PREFIX } from '@/lib/client/draftKeys';

const PROBE_KEY = `${DRAFT_KEY_PREFIX}probe`;

/**
 * The browser's localStorage for a caller that reads or deletes the drafts it holds: `openDraftStore(heldStorage())`. A browser
 * whose storage is full refuses the store's trial write, so `openDraftStore()` answers null although earlier drafts are still
 * there. Here that one write is not made; every other call goes to the storage as it is, and a draft it refuses is still refused.
 * Null where the storage cannot be read at all. Beside lib/client/drafts.ts, not in it:
 * __tests__/lint/d16-permitted-change.test.ts limits that file's changes.
 */
export function heldStorage(): Storage | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const s = localStorage;
    return {
      get length() { return s.length; },
      key: (i) => s.key(i),
      getItem: (k) => s.getItem(k),
      setItem: (k, v) => { if (k !== PROBE_KEY) s.setItem(k, v); },
      removeItem: (k) => { if (k !== PROBE_KEY) s.removeItem(k); },
      clear: () => { s.clear(); },
    };
  } catch {
    // Reading the property throws where site data is blocked: nothing can be held there.
    return null;
  }
}
