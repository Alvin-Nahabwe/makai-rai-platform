/**
 * The words of signing in and passwords. `AUTH_COPY` is read by server components (the pages); each client component
 * reads its own screen's constant below. The bundler ships this module whole to every page whose client code imports
 * it, separate constants included, so the constants are for reading, not for weight: every word here
 * reaches the browser. Words only the server prints do not belong here (the password route's answers are
 * `PASSWORD_ROUTE_COPY` in `lib/http/api/copy.ts`).
 */
import { IDLE_TEXTS } from '@/lib/auth/session/copy';

const SHOW_PASSWORD = 'Show password';
const PASSWORD_CHANGED = 'Password changed. Please sign in with your new password.';
const SOMETHING_WENT_WRONG = 'Something went wrong on our side. Try again.';
const PASSWORD_HINT = (min: number): string => `At least ${min} characters.`;
/**
 * The admission's 429 (the wait in words, beside the action), in whole minutes rounded up. It counts every
 * sign-in from a browser it does not know, across the platform (lib/auth/signInAdmission.ts, never per person or
 * address), so the words say that many people are signing in, not that this person tried too often. A
 * locked account answers M-20 instead.
 */
const TOO_MANY_SIGN_INS = (minutes: number): string =>
  minutes === 1
    ? 'Too many people are signing in right now. Wait 1 minute, then try again.'
    : `Too many people are signing in right now. Wait ${minutes} minutes, then try again.`;

export const AUTH_COPY = Object.freeze({
  /** The session's warning and notice words (UX-43), the same as IdleWarning's. */
  ...IDLE_TEXTS,
  titles: Object.freeze({
    signIn: 'Sign in',
    forgotPassword: 'Forgot password',
    resetPassword: 'Set a new password',
    changePassword: 'Change your password',
  }),
  /**
   * S-02 and S-03's route stops in the gate frame: ask for the link, set the new password, then GATE_COPY's
   * Sign in. Kept here, not in GATE_COPY: lib/shell/copy.ts is in every public page's first visit through PublicHeader,
   * S-04's included, whose weight may not grow; these two pages load this module already.
   */
  recoveryStops: Object.freeze({
    askForLink: 'Ask for a link',
    setNewPassword: 'Set a new password',
  }),
  /** S-01's route while the unsaved-text question is asked: Sign in is done, and the question is the current stop. */
  loginStops: Object.freeze({
    unsavedText: 'Unsaved text in this browser',
  }),
  logoAlt: 'MAK-AI',
  loading: 'Loading...',
  /** The heading of the forgot-password page: the action, not the problem. */
  resetHeading: 'Reset your password',
  backToSignIn: 'Back to sign in',
  /** S-03's heading when its link is used, expired or unknown, with M-22 under it. */
  linkUnusableHeading: 'This link cannot be used',
  showPassword: SHOW_PASSWORD,
  /** S-01's footer: accounts come only from an invitation; "Owner" is the role's name. */
  noAccount: 'No account? You need an invitation. Ask an Owner of your organisation to invite you.',
  /** S-01 after the idle sign-out, read from the hint IdleWarning leaves (lib/auth/idle.ts): the notice's sentence. */
  signedOutIdle: IDLE_TEXTS.endedIdle,
  /** S-01 after the 7-day limit: the in-page notice's sentence, one sentence per fact. */
  signedOutAbsolute: IDLE_TEXTS.endedAbsolute,
  /** Under either signed-out line. */
  signedOutKept: 'Sign in again to carry on. Any unsaved decisions and mitigations still kept in this browser come back when you open them again.',
  tooManyAttempts: TOO_MANY_SIGN_INS,
  /** S-02's lead. */
  forgotLead: 'Enter the email you use to sign in. If we can reset the account, we will send a link to set a new password.',
  /**
   * After a sign-in, text another account left in this browser.
   * Nothing here names the other person, says how much there is or where it was typed.
   */
  otherTextTitle: 'This browser has unsaved text from another account',
  otherTextBody: 'Someone who used this browser before you left unsaved text here. You cannot see it.',
  /** The same question when the session read failed twice, so whose text it is cannot be checked. */
  unknownTextTitle: 'This browser has unsaved text',
  unknownTextBody: 'We could not check whose it is, so it will be removed when you continue. It may be yours.',
  removeAndContinue: 'Remove it and continue',
  signOutAndLeave: 'Sign out and leave it',
  consequenceRemove: 'The text is removed from this browser. This cannot be undone.',
  consequenceLeave: 'The text stays in this browser for its owner, for up to 7 days after it was typed.',
  /** S-29's first line when gate 2 sent the person here. */
  forcedLead: 'You need to choose a new password before you continue.',
  /** The line under the change-password heading. */
  changeLead: 'When you change your password, you are signed out on every device, including this one. Then sign in with your new password.',
});

/**
 * The three answers that more than one place says (SRS 7.5.7 M-20, M-21, M-22). `lib/http/messages.ts` re-exports them
 * as `M20`, `M21` and `M22`, the names the screens and the routes import.
 */
export const AUTH_MESSAGE_COPY = Object.freeze({
  /** M-20: one text for a wrong password, a locked account and an unknown email. */
  wrongCredentials: 'We could not sign you in with this email and password. Check them and try again. After five wrong tries an account is locked for 15 minutes. You can also reset your password.',
  /** M-21: one answer whatever the address. */
  resetLinkSent: 'If we can reset an account with this email, we will send a link. It works once and expires in 30 minutes.',
  /** M-22: a reset link that is used, expired, voided or unknown. */
  resetLinkUnusable: 'The link may have expired, been used already, or been replaced by a newer one. Ask for a new one.',
});

/** Sign in (S-01), read by LoginClient. */
export const SIGN_IN_COPY = Object.freeze({
  heading: 'Sign in',
  email: 'Email',
  password: 'Password',
  showPassword: SHOW_PASSWORD,
  submit: 'Sign in',
  submitting: 'Signing in...',
  forgotLink: 'Forgot your password?',
  passwordChanged: PASSWORD_CHANGED,
  signedOut: 'You are signed out. Sign in, then start the download again.',
  busy: 'Too many people are signing in right now. Wait a minute, then try again.',
  serverProblem: 'We could not sign you in. Check that your browser accepts cookies from this site, wait a few minutes, then try again.',
  connectionLost: 'We could not sign you in. Check your internet connection and try again.',
  /** The admission's 429, with the wait in whole minutes rounded up (one sentence for 1, one for more). */
  rateLimited: TOO_MANY_SIGN_INS,
});

/** Forgot password (S-02), read by ForgotPasswordClient. */
export const FORGOT_COPY = Object.freeze({
  email: 'Email',
  submit: 'Send reset link',
  notReached: 'We did not get a reply, so we do not know if the link was sent. Check your internet connection and your email, then try again.',
  serverProblem: 'We could not confirm that the link was sent. Wait a few minutes, check your email, then try again.',
});

/** Set a new password (S-03), read by ResetPasswordClient. */
export const RESET_COPY = Object.freeze({
  newPassword: 'New password',
  showPassword: SHOW_PASSWORD,
  hint: PASSWORD_HINT,
  submit: 'Set password',
  askNewLink: 'Ask for a new link',
  loading: 'Loading...',
  passwordChanged: PASSWORD_CHANGED,
  notReached: 'We did not get a reply, so your password may already be changed. Check your internet connection and try again. If the link no longer works, try signing in with the new password, or ask for a new link.',
  serverProblem: 'We could not confirm that your password was changed. Try again. If the link no longer works, try signing in with the new password, or ask for a new link.',
});

/** Change password (S-29 and S-21's link), read by ChangePasswordForm. */
export const CHANGE_PASSWORD_COPY = Object.freeze({
  currentPassword: 'Current password',
  newPassword: 'New password',
  showPasswords: 'Show passwords',
  hint: PASSWORD_HINT,
  submit: 'Change password',
  submitting: 'Saving...',
  /** S-21's change only: the way back to My account (never on S-29, which gate 2 holds the account on). */
  backToAccount: 'Back to My account',
  notChanged: 'We did not get a reply, so your password may already be changed. Check your internet connection and try again. If that fails, sign in with the new password.',
  /** A failure on our side; with the support reference when the answer carried one, without it when not. */
  serverProblem: (reference: string | null): string =>
    reference === null
      ? SOMETHING_WENT_WRONG
      : `Something went wrong on our side. Try again. If this keeps happening, contact MAK-AI and give this reference: ${reference}.`,
});
