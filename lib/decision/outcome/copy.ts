/**
 * The outcome lines of a decision save and of a withdrawal (SRS 7.5.7 M-01 to M-12, reworded), and the line for evidence
 * a restored draft holds. They show on the question page, the stage page and the history page, through
 * lib/question/saveOutcome.ts and lib/question/draft.ts, which keep their exported names and read this module (a client
 * file imports a module of its own screens' words). "Your text" is what the person typed; "your decision" the record.
 */
export const DECISION_OUTCOME_COPY = Object.freeze({
  save: Object.freeze({
    saving: 'Saving...',
    slow: 'Still saving. No reply yet. A copy of your text is kept in this browser.',
    /** M-02 when this browser can keep nothing (`storageUnavailable`): the sentence about the kept copy is dropped. */
    slowNoStorage: 'Still saving. No reply yet.',
    connection: 'We could not confirm that this was saved. Your text is still here. Select Retry. It will not save twice.',
    // True: a repeated request id is answered with the version it saved, never saved again (lib/data/decisions.ts idempotentWrite).
    noReply: 'We did not get a reply in time, so we do not know whether your decision was saved. Select Retry. It will not save twice.',
    server: 'We could not confirm that this was saved. Your text is still here. Select Retry. It will not save twice.',
    signedOut: 'Not saved. You have been signed out. Your text is kept in this browser. Sign in again to save it.',
    /** M-08 when this browser can keep nothing: the gate lines' shape, never "kept". */
    signedOutNoStorage: 'Not saved. You have been signed out. Copy your text before you sign in again: this browser cannot keep it.',
    /** After the server's sentence on a question that does not apply, when this browser can keep nothing. */
    copyFirst: 'Copy your text before you leave this page: this browser cannot keep it.',
    forbidden: 'Not saved. Your role no longer allows this. Ask an Owner or Admin to change your role.',
    archived: 'Not saved. This project is archived. Owners and Admins can unarchive it.',
  }),
  /** The refusal of a page of an earlier version of the questions, when this browser can keep nothing. */
  outOfDateCopyFirst: 'This page is out of date. Copy your text before you reload it: this browser cannot keep it.',
  /** M-04: the request id was seen before, and the version it made is replayed. */
  alreadySaved: (time: string, versionNumber: number): string => `This was already saved at ${time} (version ${versionNumber}).`,
  /** After M-03 and M-04: a decision made earlier still stands under the saved answer, until `day` where it has a last one. */
  stands: Object.freeze({
    accepted: (day: string | null): string => `This was accepted as a risk before${day === null ? '' : `, until ${day}`}. That still stands.`,
    not_examining: (day: string | null): string => `Your team decided before not to examine this${day === null ? '' : `, until ${day}`}. That still stands.`,
  }),
  gate: Object.freeze({
    terms: 'Not saved. You have terms or privacy texts to read and accept first. Copy what you typed before you go: this browser cannot keep it.',
    password: 'Not saved. Change your password first. Copy your text before you go: this browser cannot keep it.',
    termsLink: 'Read and accept',
    passwordLink: 'Change password',
  }),
  /** M-10: someone, or this same account, saved a newer version after the person started. */
  conflict: Object.freeze({
    // The newer version stays in the history whatever is chosen.
    other: (name: string, time: string): string => `${name} saved a newer version at ${time}. It stays in the history whichever button you select. Compare the two, then choose what happens to your version.`,
    own: (time: string): string => `You saved a newer version at ${time}. It stays in the history whichever button you select. Compare the two, then choose what happens to your version.`,
  }),
  withdraw: Object.freeze({
    withdrawing: 'Withdrawing...',
    withdrawn: 'Withdrawn. The question has no current decision.',
    // True: the question withdrawal route (app/api/v1/orgs/[slug]/projects/[id]/questions/[questionId]/withdrawal/route.ts)
    // replays a repeated request id (lib/data/decisions.ts idempotentWrite), so Retry cannot withdraw twice.
    maybeArrived: 'We did not get a clear reply, so we do not know whether the decision was withdrawn. Select Retry. It will not withdraw twice.',
    moved: 'Not withdrawn. This question has a newer version. Reload the page to see it.',
    forbidden: 'Not withdrawn. Your role no longer allows this. Ask an Owner or Admin.',
    /** A 403 that is the identity gate, not the role: the save path's gate lines (gate.terms, gate.password) with the outcome changed. */
    terms: 'Not withdrawn. You have terms or privacy texts to read and accept first.',
    password: 'Not withdrawn. Change your password first.',
    archived: 'Not withdrawn. This project is archived. Owners and Admins can unarchive it.',
    signedOut: 'Not withdrawn. You have been signed out. Sign in again to withdraw it.',
    server: 'We could not confirm that the decision was withdrawn. Select Retry. It will not withdraw twice.',
  }),
  /** Evidence a restored draft holds that the evidence block cannot name: kept, and attached when the person saves. */
  keptEvidence: (n: number): string => (n === 1
    ? '1 file or link you added earlier is still in your unsaved answer. It will be attached when you save.'
    : `${n} files or links you added earlier are still in your unsaved answer. They will be attached when you save.`),
});
