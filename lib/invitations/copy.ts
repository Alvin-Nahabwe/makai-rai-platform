/**
 * The words the invitation page's client half shows. This module imports nothing: the public
 * invitation page loads it in the browser, and a copy module ships whole, so it holds `INVITATION_COPY`
 * only. The page's own server-rendered words and M-23 are `INVITATION_PAGE_COPY` in `lib/org/copy.ts`; the copy-link
 * box of the members screens is `lib/invitations/link/copy.ts`; the answer of `POST /api/v1/invitations/[token]` is in
 * `lib/http/api/copy.ts`.
 */

/** What the invitation page's client half shows: the three branches of S-04. */
export const INVITATION_COPY = Object.freeze({
  accountCreated: 'Your account was created. Sign in to continue.',
  signIn: 'Sign in',
  /** `POST /api/v1/invitations/[token]/register`'s 409 `account_exists`; the screen puts the sign-in link after it. */
  accountExists: 'You already have an account with this email. Sign in to accept the invitation.',
  nameRequired: 'Enter your name.',
  /** `POST /api/v1/invitations/[token]/register` refuses a name that reads as a link (FR-MEM-01). */
  nameHasWebAddress: 'A name cannot contain a web address.',
  wrongAccount: (viewerEmail: string, invitedEmail: string): string =>
    `You are signed in as ${viewerEmail}, but this invitation is for ${invitedEmail}. Sign out, then open the link again.`,
  signOut: 'Sign out',
  accept: 'Accept invitation',
  acceptAndContinue: 'Accept and continue',
  saving: 'Saving...',
  createHeading: 'Create your account',
  email: 'Email',
  emailHint: 'This is the email the invitation is for. You cannot change it.',
  name: 'Your name',
  nameHint: 'Your colleagues will see this name. You cannot change it yourself later. To correct it, write to privacy@makrai.org.',
  password: 'Password',
  showPassword: 'Show password',
  passwordHint: (min: number): string => `At least ${min} characters.`,
  continue: 'Continue',
  /** Step 2's first line and the way back to step 1: step 1 says the name cannot be changed later. */
  creatingFor: (name: string): string => `Creating an account for ${name}.`,
  changeDetails: 'Change your details',
  createAccount: 'Create account',
  creating: 'Creating your account...',
  alreadyHave: 'Already have an account with this email?',
  signInToAccept: 'Sign in to accept',
  /** The steps of joining in the gate frame's route, drawn in the browser as the step
   * changes; "Accept the terms" is GATE_COPY's. */
  stops: Object.freeze({ details: 'Your details', join: 'Join' }),
});
