/**
 * The words of the error page, and nothing else: `app/error.tsx` is a client file that every page loads,
 * so a word that only one screen needs does not belong here. The not-found card's words are in
 * `lib/errors/not-found/copy.ts`, which only server components read; the fixed texts of API answers are in
 * `lib/http/api/copy.ts`.
 */

/** True of the draft store as built: `DraftTarget` in `lib/client/drafts.ts` has two kinds, a question's answer and a mitigation. */
const KEPT = 'If you were typing a decision or a mitigation, this browser keeps your text unless its storage is off or full.';

/** Read-only by its type and not frozen: every page's first load carries this object, and the question page has no bytes to spare. */
export const ERRORS_COPY = {
  titles: { error: 'This page could not be shown' },
  error: {
    heading: 'This page could not be shown',
    tryAgain: 'Try again',
  },
} as const;

/** A save may have gone through before the page failed, so the paragraph does not say that nothing changed. */
const CHECK_SAVED = 'If you just saved something, check that it was saved before you save it again.';

/**
 * The paragraph of the error page. `hasReference` is true for a failure on the server, whose support reference
 * the page shows below; without one the failure was in the browser. `footer` is false on the page that has no layout (global
 * error), where there is no footer to point at.
 */
export function errorBody(hasReference: boolean, footer: boolean): string {
  const [lead, retry, give] = hasReference
    ? ['Something went wrong on our side.', 'Wait a minute, then select', ' Give them the support reference below.']
    : ['This page did not load.', 'Select', ''];
  return `${lead} ${CHECK_SAVED} ${KEPT} ${retry} Try again. If this keeps happening, contact MAK-AI through Help and contact${footer ? ' at the bottom of the page' : ''}.${give}`;
}

/** The reference line. */
export function supportReferenceLine(reference: string): string {
  return `Support reference: ${reference}`;
}
