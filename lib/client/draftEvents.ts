/**
 * Dispatched on `window` when this page deletes a question's draft ("Discard my version"), so the stage list beside the card reads
 * this browser's drafts again and stops saying the draft is kept (OOS-3). The storage event reaches other tabs only. Kept out of
 * lib/client/drafts.ts, whose changes D16 limits (__tests__/lint/d16-permitted-change.test.ts).
 */
export const DRAFT_REMOVED_EVENT = 'makrai:draft-removed';

export function announceDraftRemoved(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(DRAFT_REMOVED_EVENT));
}
