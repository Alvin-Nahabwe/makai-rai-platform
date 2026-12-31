import { ROLE_WORDS } from '@/lib/review/roles/copy';

/**
 * The words of stage reviews and seals: the open form, the review, the seal page, the seal check, and the review
 * components other pages mount.
 * Imported by the client components of these screens, so it holds these screens' words and nothing else.
 */
export const REVIEW_COPY = Object.freeze({
  titles: Object.freeze({
    openReview: 'Open a stage review',
    /** The seal page's heading and title: the review's name. The seal number is no longer part of it. */
    seal: (reviewName: string, _sealNumber?: number): string => `Seal "${reviewName}"`,
  }),

  /** The stage as the pages write it (the content's names). */
  stageNames: Object.freeze({ 'pre-processing': 'Pre-processing', 'in-processing': 'In-processing', 'post-processing': 'Post-processing' }),
  /** A member's role as a sentence writes it (capitalised); the words are in `lib/review/roles/copy.ts`. */
  roleWords: ROLE_WORDS,
  /** The answer to the personal data question. */
  gateWords: Object.freeze({ yes: 'Yes', no: 'No', not_sure: 'Not sure' }),

  open: Object.freeze({
    refusal: 'Only Owners, Admins and Assessors can open a stage review.',
    nameLabel: 'Name:',
    stageLabel: 'Stage',
    fixedStage: (stageName: string): string => `Stage: ${stageName}`,
    noteLabel: 'Prepared for (optional)',
    help: "What is this review for? For example: an ethics committee submission, a data-sharing agreement with a partner, or a yearly report to a funder. Write roles, not people's names.",
    count: (n: number, max: number): string => `${n} of ${max} characters`,
    submit: 'Open a stage review',
    sending: 'Opening...',
    slow: 'Still opening. No reply yet.',
    /** The field texts the server sends (`POST /api/v1/orgs/[slug]/projects/[id]/reviews` and lib/data/reviews.ts). */
    stageInvalid: 'Choose a stage.',
    noteInvalid: 'This note cannot be saved. Check it and try again.',
    numberTaken: 'Not opened. Another review of this stage was opened at the same moment. Look at it first. The name above will update. Select Open a stage review again if you still need another.',
    signedOut: 'This request was refused: you have been signed out. Sign in again, then look for the review on the project page.',
    rateLimited: (wait: string): string => `This request was refused: too many requests. ${wait}`,
    archived: 'Not opened. This project is archived. Owners and Admins can unarchive it.',
    roleChanged: 'This request was refused: your role changed. Ask an Owner or Admin.',
    server: 'We could not confirm that a review was opened. The project page lists the reviews of every stage. Select Open a stage review again if it is not there.',
    lost: 'We did not get a clear reply, so the review may already be open. Select Open a stage review again. If you have not changed the form, it will not open twice.',
  }),

  /** A rate limit's wait, for the open form and the seal page (no Retry button follows it). */
  waitOne: 'Wait 1 minute, then try again.',
  waitMany: (n: number): string => `Wait ${n} minutes, then try again.`,

  state: Object.freeze({
    notSealed: 'Not sealed yet.',
    /** A seal whose stored copy no longer holds together: the state line and the line under that seal. */
    damaged: 'Something in this seal has changed since it was sealed. Contact MAK-AI through Help and contact.',
    /** The first sentence of `damaged`, for the project page's one-line review. */
    damagedShort: 'Something in this seal has changed since it was sealed.',
    changed: (sealNumber: number, count: number): string => `Changed since seal ${sealNumber} (${count}).`,
    sealed: (sealNumber: number, day: string): string => `Sealed as seal ${sealNumber} on ${day}.`,
    contentChanged: (sealNumber: number): string => `MAK-AI updated the questions, or material that goes with them, after seal ${sealNumber}. Changes are compared with the current questions.`,
  }),

  review: Object.freeze({
    /** The review's facts as a description list, one term each; an erased note reads `mounted.noteErased`. */
    facts: Object.freeze({ stage: 'Stage', preparedFor: 'Prepared for', openedBy: 'Opened by', on: 'on' }),
    statusHeading: 'Status',
    /** After "Not sealed yet." while the review has no seal: who may seal it (lib/authz/policy.ts, `review:seal`). */
    whoSeals: 'Only Owners, Admins and Reviewers can seal a stage review.',
    questionsChanged: (n: number): string => `Questions whose record changed since the last seal (${n}): `,
    noLongerInContent: ' (no longer in the current questions)',
    findingsChanged: (n: number): string => `Findings raised or changed since the last seal (${n}): `,
    finding: 'Finding',
    sealThis: 'Seal this review',
    sealAgain: (n: number): string => `Seal again as seal ${n}`,
    sealsHeading: 'Seals',
    sealLead: (n: number): string => `Seal ${n}\u00a0· `,
    sealedBy: (name: string, role: string): string => `\u00a0· sealed by ${name} (${role})`,
    documentsHeading: 'Documents from this review',
    createDocument: 'Create a document',
  }),

  sealPage: Object.freeze({
    refusal: 'Only Owners, Admins and Reviewers can seal a stage review.',
    includesHeading: 'What this seal will include',
    statement: "Sealing saves a fixed copy of this stage's record, taken when you select Seal now. The copy includes questions with no decision and open findings. You can keep working after you seal. Later changes to findings, and to decisions on questions that apply, will show as changes since this seal, until the review is sealed again. Documents you issue are made from a seal.",
    byStatus: (done: number, partly: number, notYet: number, notApplicable: number): string =>
      `Decisions by status: Done ${done}\u00a0· Partly ${partly}\u00a0· Not yet ${notYet}\u00a0· Not applicable ${notApplicable}`,
    byReason: (parts: string): string => `Not applicable and Not yet by reason: ${parts}`,
    /** The decisions by status as a table, each status beside its definition. */
    statusTable: Object.freeze({ caption: 'Decisions by status', status: 'Status', count: 'Decisions' }),
    /** Not applicable and Not yet by reason as a small table. */
    reasonTable: Object.freeze({ caption: 'Not applicable and Not yet by reason', reason: 'Reason', count: 'Decisions' }),
    gateAnswer: (answer: string): string => `Answer to the personal data question: ${answer}`,
    doneNoEvidence: (n: number): string => `Done, no evidence attached: ${n}`,
    concerns: (n: number): string => `Answers that report a problem: ${n}`,
    resultsMissing: (n: number): string => `Results not recorded: ${n}`,
    notAsked: (n: number): string => `Questions that do not apply because the project form says that nobody has used the system and nobody will: ${n}`,
    openFindings: (n: number): string => `Open findings: ${n}`,
    openMitigations: (n: number): string => `Open mitigations: ${n}`,
    evidence: (files: string, links: string): string => `Evidence: ${files} and ${links}. For a link, the platform keeps the web address, not the page it opens.`,
    enteredBy: (people: string): string => `Decisions entered by ${people}`,
    reworded: (n: number): string => `Question or good practice changed since the decision: ${n}`,
    sealingAs: (name: string, role: string): string => `You are sealing as ${name} (${role})`,
    noDecision: (n: number): string => `Questions with no decision (${n})`,
  }),

  confirm: Object.freeze({
    unsavedOne: 'You have 1 unsaved decision in this stage in this browser. It will not be in the seal.',
    unsavedMany: (n: number): string => `You have ${n} unsaved decisions in this stage in this browser. They will not be in the seal.`,
    unsavedLink: 'Open the unsaved decisions',
    sealNow: 'Seal now',
    cancel: 'Cancel',
    retry: 'Retry',
    back: 'Back to the review',
    sealed: (sealNumber: number, day: string, time: string, shortFingerprint: string): string =>
      `Sealed as seal ${sealNumber} on ${day} at ${time}. Fingerprint ${shortFingerprint}.`,
    sending: 'Sealing...',
    slow: 'Still sealing. No reply yet.',
    lost: 'We did not get a clear reply, so this review may already be sealed. Select Retry. It will not seal twice.',
    numberTaken: 'Not sealed. Another seal of this review was made at the same moment. Look at that seal first. Then seal again if you still need to.',
    signedOut: 'This request to seal was refused: you have been signed out. Sign in again and look at the seals of this review before you seal.',
    rateLimited: (wait: string): string => `This request to seal was refused: too many requests. ${wait}`,
    archived: 'Not sealed. This project is archived. Owners and Admins can unarchive it.',
    roleChanged: 'This request to seal was refused: your role changed. Ask an Owner or Admin. The review page lists every seal of this review.',
    server: 'We could not confirm that a new seal was made. The review page lists every seal of this review.',
  }),

  fingerprint: Object.freeze({
    label: 'Fingerprint',
    showFull: 'Show full fingerprint',
    hideFull: 'Hide full fingerprint',
    copy: 'Copy fingerprint',
    copied: 'Copied.',
    notCopied: 'Not copied. To copy it yourself, select the full fingerprint.',
  }),

  check: Object.freeze({
    button: 'Check this seal',
    help: 'Checks this seal against its fingerprint and against the records it was made from. It does not open evidence files or links.',
    valid: 'Checked: this seal matches its fingerprint and the records it was made from.',
    validErasedOne: (day: string): string => `Checked: this seal matches its fingerprint and the records it was made from, except 1 field erased on or before ${day} at your organisation's request.`,
    validErasedMany: (n: number, day: string): string => `Checked: this seal matches its fingerprint and the records it was made from, except ${n} fields erased on or before ${day} at your organisation's request.`,
    mismatch: "Checked: something does not match. This seal may not agree with its fingerprint, or with the records it was made from. Contact MAK-AI through Help and contact, and give them this seal's fingerprint.",
    technicalDetails: 'Technical details',
    firstDifference: (path: string): string => `First difference: ${path}.`,
    didNotRun: 'The check gave no result. Try again. If you have been signed out, sign in first.',
    tooMany: (wait: string): string => `Too many checks. Try again in ${wait}.`,
  }),

  /**
   * The seal step under a stage page's heading (SRS FR-DOC-09 clause 10). `ask`, `waiting`, `seal` and
   * `openAndSeal` are the step's own words. The refusals that name no button are the open form's (`open`).
   */
  sealStep: Object.freeze({
    ask: 'Open a stage review',
    waiting: 'This stage has a stage review to seal. The platform does not tell anyone, so ask an Owner, an Admin or a Reviewer to seal it.',
    seal: 'Seal this stage',
    openAndSeal: 'Open a review to seal this stage',
    sealed: 'This stage is sealed.',
    /** The request is idempotent per stage (clause 10), so pressing again returns the review it may already have opened. */
    lost: (button: string): string => `We did not get a clear reply, so the review may already be open. Select ${button} again. It will not open twice.`,
    server: (button: string): string => `We could not confirm that a review was opened. Select ${button} again. It will not open twice.`,
    /** A number another open took on both of the service's tries: pressing again returns the review that open made. */
    numberTaken: (button: string): string => `Not opened. Another review of this stage was opened at the same moment. Select ${button} again.`,
    /** The name of the (i) button beside the step's first use of "seal", as the project page's (lib/project/copy.ts whatMeans). */
    whatMeans: (term: string): string => `What does "${term}" mean?`,
  }),

  /** The components other pages mount (names and props frozen). */
  mounted: Object.freeze({
    sealMarker: (sealNumber: number, reviewName: string): string => `In seal ${sealNumber} of ${reviewName}`,
    sealNote: (sealNumber: number): string =>
      `This decision is in seal ${sealNumber}. If you save, seal ${sealNumber} keeps the earlier version of this decision. The review will then no longer match its last seal.`,
    reviewsHeading: 'Stage reviews',
    noReviews: 'No stage review yet.',
    noteErased: (day: string): string => `(note erased on ${day})`,
    viewReview: 'View review',
    openReview: 'Open a stage review',
    banner: (sealNumber: number, where: string): string => `changed since seal ${sealNumber}${where}.`,
  }),
});
