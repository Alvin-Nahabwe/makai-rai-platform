/**
 * The outcome lines of a withdrawal (lib/question/withdrawOutcome.ts). A module of its own, because the question page fetches them with the
 * confirmation and not when it opens.
 */
export const WITHDRAWAL_OUTCOME_COPY = Object.freeze({
  withdrawing: 'Withdrawing...',
  withdrawn: 'Withdrawn. The question has no current decision.',
  // True: the question withdrawal route (app/api/v1/orgs/[slug]/projects/[id]/questions/[questionId]/withdrawal/route.ts)
  // replays a repeated request id (lib/data/decisions.ts idempotentWrite), so Retry cannot withdraw twice.
  maybeArrived: 'We did not get a clear reply, so we do not know whether the decision was withdrawn. Select Retry. It will not withdraw twice.',
  moved: 'Not withdrawn. This question has a newer version. Reload the page to see it.',
  forbidden: 'Not withdrawn. Your role no longer allows this. Ask an Owner or Admin.',
  /** A 403 that is the identity gate, not the role: the save's gate lines (DECISION_OUTCOME_COPY.gate) with the outcome changed. */
  terms: 'Not withdrawn. You have terms or privacy texts to read and accept first.',
  password: 'Not withdrawn. Change your password first.',
  archived: 'Not withdrawn. This project is archived. Owners and Admins can unarchive it.',
  signedOut: 'Not withdrawn. You have been signed out. Sign in again to withdraw it.',
  server: 'We could not confirm that the decision was withdrawn. Select Retry. It will not withdraw twice.',
});
