import { verbatim } from '@/lib/vocabulary/verbatim';
import type { AcceptedKind } from '@/types/legal';

/**
 * The words of the acceptances form (S-05, and the second step of S-04) and of the sends that record them.
 * The page `/acceptances` loads this module whole (156 of 160 KB): it imports `verbatim` and types only, and
 * nothing else goes in it. Words only a server reads live in `lib/legal/copy.ts`.
 */

/** The sentence each box carries as its label (W-11 note 2). Signed with the legal texts by the owner: not one character changes. */
export const ACCEPT_LABEL: Record<AcceptedKind, string> = {
  terms: verbatim('legal-text', 'I accept the terms of service.'),
  privacy: verbatim('legal-text', 'I have read the privacy notice.'),
  'cross-border-consent': verbatim('legal-text', 'I agree that my data is stored in Finland and handled by Cloudflare, around the world, and Resend, in the United States, as the consent to storage abroad describes.'),
};

/** "a", "a and b", "a, b and c". */
function listOf(names: readonly string[]): string {
  return names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

export const ACCEPTANCES_COPY = Object.freeze({
  /** The page's heading in modes `required` and `invitation`. Offer mode's heading is `offerLegend`. */
  legend: 'Accept the following to continue',
  offerLegend: (names: readonly string[]): string => `A new version of the ${listOf(names)}`,
  lead: 'Read each text. Then tick each box.',
  version: (version: string, date: string): string => `Version ${version}, published ${date}.`,
  readLink: (name: string): string => `Read the ${name}`,
  opensInNewTab: '(opens in a new tab)',
  /** Under an unticked box. */
  tickThis: 'Tick this box to continue.',
  /**
   * In the summary at the top and in the answer of `POST /api/v1/invitations/[token]/register`; `acceptanceError` in
   * `lib/legal/kinds.ts` is its one reader.
   */
  tickBoxFor: (name: string): string => `Tick the box for the ${name}.`,
  /** The title of the error summary. */
  summaryTitle: 'Some answers need fixing.',
  submit: 'Accept and continue',
  /** While a send is in flight. */
  saving: 'Saving...',
  /** Mode `required`: the words around two links. */
  alternativesBefore: 'If you do not want to accept, you can ',
  deleteAccount: 'delete your account',
  alternativesOr: ' or ',
  signOut: 'sign out',
  alternativesAfter: '.',
  /**
   * Under a sign out (this form's, and the invitation page's for another account) whose press failed: its code did not
   * load, or the sign-out got no answer. One key for both
   * controls. The last sentence is for a page older than a new release: its code can no longer be loaded, and a reload
   * is what works.
   */
  stillSignedIn: 'We could not confirm that you were signed out. You may still be signed in. Check your internet connection and try again. If that does not work, reload the page.',
  /** Mode `invitation`. */
  closePage: 'If you do not want to accept, close this page before you send it. Your account will not be created.',
  notNow: 'Not now',
  tryAgain: 'Try again',
  /** The wait in a 429: two sentences, one for a single minute. */
  rateLimited: (minutes: number): string =>
    minutes === 1 ? 'Too many attempts. Wait 1 minute, then try again.' : `Too many attempts. Wait ${minutes} minutes, then try again.`,
  /** What a send that did not finish says, by what was being sent. */
  send: Object.freeze({
    account: Object.freeze({
      /** No reply: the account may have been created all the same. */
      lost: 'We did not get a reply, so your account may already be created. Select Try again. If the link no longer works, sign in with the password you chose.',
      refused: 'Something went wrong, so your account may not have been created. Try again. If that does not work, try signing in.',
    }),
    choice: Object.freeze({
      lost: 'We did not get a reply, so your choice may already be saved. Check your internet connection and try again.',
      refused: 'We could not confirm that your choice was saved. Try again.',
    }),
  }),
});
