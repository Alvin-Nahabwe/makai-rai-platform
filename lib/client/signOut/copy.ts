/**
 * The words of the one sign-out press (lib/client/signOutPress.ts). Every page with a sign out control ships this module,
 * so it holds these words and nothing else. ACCEPTANCES_COPY.stillSignedIn is this sentence.
 */
export const SIGN_OUT_COPY = Object.freeze({
  /**
   * Under a sign out whose press failed: its code did not load, or the sign-out got no answer. The last sentence is for a
   * page older than a new release: its code can no longer be loaded, and a reload is what works.
   */
  stillSignedIn: 'We could not confirm that you were signed out. You may still be signed in. Check your internet connection and try again. If that does not work, reload the page.',
});
