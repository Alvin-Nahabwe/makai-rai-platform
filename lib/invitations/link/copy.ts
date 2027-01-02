/**
 * The copy-link box of the members and administrator screens (`components/invitations/CopyLinkFallback.tsx`). In a
 * module of its own so that the public invitation page, which does not show the box, does not carry its words (a copy
 * module ships whole). It imports nothing.
 */

/** The box's own button, whose name the email-failed sentence for a screen with no link reads. */
const RESEND = 'Send the email again and show the link';

export const COPY_LINK_COPY = Object.freeze({
  copied: 'Link copied.',
  copyFailed: 'The link could not be copied. Select it and copy it by hand.',
  /** The email failed, or the provider gave no answer and may still deliver it; the invitation link is on the screen. */
  emailFailed: 'The invitation email may not have been sent. Send this link another way.',
  /** The same with no link on the screen: the box offers its button instead. */
  emailFailedNoLink: `The invitation email may not have been sent. Select ${RESEND}.`,
  linkLabel: 'Invitation link',
  copy: 'Copy link',
  worksOnce: (date: string): string => `The link works once and expires on ${date}.`,
  resend: RESEND,
});
