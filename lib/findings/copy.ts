import type { Stage } from '@/types/record';

/**
 * The words of the findings list (S-14) and of one finding (S-15), with their forms and the field messages the server and
 * the forms share (plan 1A Task 18, part 18a; copy audit C with CONSOLIDATED sections 2 and 8). One module for both
 * screens (ruling X-2): its client importers are the five client forms of these two screens. No public, email, admin or
 * legal file may import it (`__tests__/lint/findings-counts-visibility.test.ts`).
 *
 * The mitigation status words ("Planned", "In progress", "Done", "Cancelled") are not here: they stay in
 * `components/findings/MitigationForm.tsx`, where the claims allow-list names "In progress".
 */

/** "A", "A and B", "A, B and C". */
function joinAnd(items: readonly string[]): string {
  return items.length <= 1 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/** The sentences of a line joined by one space, leaving out an empty one (a form with nothing typed has no kept-text sentence). */
function sentences(...parts: readonly string[]): string {
  return parts.filter((p) => p !== '').join(' ');
}

/** How to try again: "Select Retry." where a Retry button exists, else "Select <the action's own button label> again." (L5-5). */
function selectAgain(again: string | undefined): string {
  return again === undefined ? 'Select Retry.' : `Select ${again} again.`;
}

/** "There is a problem with this <thing>." or "There are <n> problems with this <thing>.", then where the words are. */
function problems(thing: string, n: number, kept: string): string {
  return sentences(n === 1 ? `There is a problem with this ${thing}.` : `There are ${n} problems with this ${thing}.`, kept);
}

/** The words over an error summary that say the typed words are kept (the forms with no draft). */
const TYPED_IS_KEPT = 'What you typed is kept.';

/**
 * The field messages, one copy for the server (`FINDING_MESSAGES` in lib/findings/validate.ts, `TEAM_FINDING_MESSAGES`
 * in lib/data/teamFindings.ts), the forms' own checks (lib/findings/formRules.ts) and the allow-list `FIELD_TEXTS` that
 * `fieldText` shows a server message by. Every string here is a text a form may show.
 */
/**
 * The owner's refusals of a control a finding does not offer because of its lines (answers of 1 and 2 Dec 2026): S-15's line for
 * a `?control=` it will not use and the server's 422 on `followsControl` say the same words ("Own sentence, and match the server").
 */
const NONE_COVERED = 'This finding does not offer it. No control covers its open lines, so describe your own mitigation.';
const NO_OPEN_LINE = 'This finding does not offer it. None of its lines is still open.';

const FIELDS = Object.freeze({
  title: 'Write a title.',
  description: 'Write a description.',
  stage: 'Choose a stage.',
  riskArea: 'Choose a risk area of this stage, or none.',
  questionId: 'Choose a question of this stage, or none.',
  decisionVersionId: 'Choose a decision version of this question, or none.',
  what: 'Write what will be done.',
  ownerUserId: 'Choose who it is assigned to.',
  dueDate: 'Enter a due date.',
  status: 'Choose a status.',
  followsControl: 'Choose a control from the suggested controls, or none.',
  /** The 422 on `followsControl` when the finding offers no control because every open line is flagged (lost race, sfh M4). */
  followsControlNoneCovered: NONE_COVERED,
  /** The 422 on `followsControl` when the finding offers no control because none of its lines is open. */
  followsControlNoOpenLine: NO_OPEN_LINE,
  closureNote: 'Attach evidence that it is done, or say why there is none.',
  closureNoteNotDone: 'A closure note is only for a mitigation marked Done.',
  cancelReason: 'Say why it is cancelled.',
  cancelReasonNotCancelled: 'A reason for cancelling is only for a cancelled mitigation.',
  evidenceIds: 'Attach each file or link once, and at most 100.',
  changeNote: 'Say why the date changed.',
  acceptedBy: 'Choose who accepted the risk.',
  acceptReason: 'Write why the risk is accepted.',
  lookAgainOn: 'Enter a real date, or leave the date empty.',
  lookAgainNote: 'Write what you checked.',
  eventReason: 'Write a reason.',
  closingDecisionVersionId: 'Choose the decision version that closes this finding.',
  /** Route 11 on an area finding (design §6.5): the 422 on `lines` when a current line set still holds a line that falls short. */
  closingLines: 'Not closed. One of this finding\'s questions still has something missing.',
  /**
   * Route 11 sent the other finding kind's close (sfh M2): one decision version for an area finding, or a set of lines for a
   * per-question one. A finding's kind never changes, so the person can only reload; the two stay apart for the code.
   */
  closeShapeArea: 'This finding could not be closed this way. Reload the page and try again.',
  closeShapeShortfall: 'This finding could not be closed this way. Reload the page and try again.',
  /** Route 11's 422 `area_needs_new_save` (PR-2, sfh H2): reopened after a close by decision, it waits for a new save. */
  areaNeedsNewSave: 'Save a decision on one of this finding\'s questions again first.',
  cancelledFinal: 'A cancelled mitigation cannot be changed.',
  notStorable: 'This contains a character that cannot be stored. Remove it and save again.',
} as const);

/** The close box's sentences (B2): each cause once, and "You can close this finding now." once; the unblocked box joins them. */
const CLOSE_NOW = 'You can close this finding now.';
/** B2 (ruling R1, route decision R11): why a finding with a Planned or In progress mitigation cannot be closed yet. */
const CLOSE_BLOCKED = 'This finding stays open while it has a mitigation that is Planned or In progress. Mark the mitigation Done, or cancel it and say why.';
const CAUSE_WITHDRAWN = 'The decision on this question was withdrawn.';
const CAUSE_GATE = 'Your team answered No to the personal data question, so this question does not apply.';
/**
 * The label in ‘ ’ (owner, 27 Nov 2026, "Wrap them in ‘ ’"), then "(counts as {word})" where the label lacks the shared word (M-3,
 * "Add "(counts as Done)" where needed"; `countsAsWord` in lib/findings/labels.ts decides).
 */
const causeChanged = (status: string, countsAs: string | null = null): string =>
  `The decision on this question is now ‘${status}’${countsAs === null ? '' : ` (counts as ${countsAs})`}.`;

export const FINDINGS_COPY = Object.freeze({
  titles: Object.freeze({ findings: 'Findings' }),

  /** Between the parts of a line: a middle dot with a space each side. */
  separator: ' · ',

  /** The stage names (owner decision D1). */
  stages: Object.freeze({ 'pre-processing': 'Pre-processing', 'in-processing': 'In-processing', 'post-processing': 'Post-processing' } satisfies Record<Stage, string>),

  /** The field messages (see `FIELDS`), and the server's count text for a text over its limit. */
  fields: FIELDS,
  tooLong: (n: number, max: number): string => `This is ${n.toLocaleString('en-GB')} characters. The limit is ${max.toLocaleString('en-GB')}.`,
  /** The one sentence a field shows when the server's text for it is not one of ours. */
  genericField: 'This entry cannot be saved. Check it and try again.',
  /** The live count under a long text: "96 / 4,000 characters". */
  count: (n: number, max: number): string => `${n.toLocaleString('en-GB')} / ${max.toLocaleString('en-GB')} characters`,

  /** The sentence over an error summary of a form: how many problems, and where the person's words are. */
  summary: (thing: 'mitigation' | 'finding' | 'form' | 'reason', n: number, kept: string): string => problems(thing, n, kept),

  /** Labels a finding or a mitigation carries (lib/findings/labels.ts builds them). */
  labels: Object.freeze({
    open: 'Open',
    closedByMitigation: 'Closed by a mitigation',
    /** R2: a finding the "Close finding" button closed (its closing record, no done action since the latest reopen). */
    closed: 'Closed',
    withdrawn: 'Withdrawn',
    closedByAcceptedRisk: 'Closed by an accepted risk',
    closedByAcceptedRiskBy: (who: string): string => `Closed by an accepted risk (${who})`,
    noStatus: 'No status',
    raisedByTeam: 'Raised by the team',
    fromDecision: 'From a decision',
    fromDecisionWith: (status: string, countsAs: string | null = null): string => `From a decision: ${status}${countsAs === null ? '' : ` (counts as ${countsAs})`}`,
    /** Design §6.9: an area finding's source label is "Area finding" with its line count (the design's words). */
    areaFinding: (lines: number): string => `Area finding: ${lines} ${lines === 1 ? 'question' : 'questions'}`,
    overdue: 'Overdue',
    wasDue: (date: string): string => `: was due ${date}`,
    /** S-14's stage heading after the stage's name, which the heading marks as a defined term: ": 1 finding". */
    stageCountRest: (n: number): string => `: ${n} ${n === 1 ? 'finding' : 'findings'}`,
    stageCount: (stageName: string, n: number): string => `${stageName}: ${n} ${n === 1 ? 'finding' : 'findings'}`,
  }),

  /** M-26: "Only <roles> can <action>." The roles are read from the grants by lib/findings/messages.ts. */
  roles: Object.freeze({
    plural: Object.freeze({ owner: 'Owners', admin: 'Admins', assessor: 'Assessors', reviewer: 'Reviewers', viewer: 'Viewers' }),
    actions: Object.freeze({
      'risk:accept': 'accept a risk',
      'mitigation:write': 'add or update a mitigation',
      'finding:reopen': 'reopen a finding',
    }),
    onlyRolesCan: (roles: readonly string[], action: string): string => `Only ${joinAnd(roles)} can ${action}.`,
  }),

  /**
   * What a write that did not save says (M-05 to M-09, M-12, 7.4.4). `kept` says where the person's words are, or is empty.
   * `again` is the action's own button label where no Retry button exists (ruling L5-5): "Select <label> again.".
   */
  failures: Object.freeze({
    keptInBrowser: 'Your text is kept in this browser.',
    keptInForm: 'What you typed is still in the form.',
    noReply: (kept: string, again?: string): string => sentences('Not saved yet. We did not get a reply in time, so it may already be saved.', kept, `${selectAgain(again)} It will not save twice.`),
    connectionLost: (kept: string, again?: string): string => sentences('Not saved. Connection lost.', kept, selectAgain(again)),
    signedOut: (kept: string): string => sentences('Not saved. You have been signed out.', kept, 'Sign in again to save it.'),
    forbidden: (kept: string): string => sentences('Not saved. Your role in this organisation no longer allows this.', kept, 'Ask an Owner or Admin.'),
    archived: 'Not saved. This project is archived. Owners and Admins can unarchive it.',
    closedBy: (name: string, time: string): string => `This finding was closed by ${name} at ${time}.`,
    closed: 'This finding is closed.',
    newerFirst: 'Someone saved a newer version first.',
    alreadyOpen: 'This finding is already open.',
    withdrawn: 'This finding was withdrawn, so it cannot be changed.',
    cannotWithdrawShortfall: 'A finding raised from a decision cannot be withdrawn. Withdraw the decision instead.',
    /** 409 `earlier_finding_open` (design §6.5, re-review M-6): the server's message, the design's sentence. */
    earlierFindingOpen: 'Close or accept the earlier finding in this area first.',
    /** 409 `cannot_withdraw_area` (design §6.5): withdrawing means a mistake, so it names the decision path (task-8-review Minor 2). */
    cannotWithdrawArea: 'A finding for a risk area cannot be withdrawn. If a decision was wrong, change it, then close the finding.',
    /** 409 `area_lines_stale` (PR-7): only a close by decision sends lines. */
    areaLinesStale: 'Not closed. A decision in this risk area changed after the page loaded. Reload the page to see it.',
    /**
     * Route 11's 422 on `decisionVersionId` for a per-question finding (Task 13a item 3): the close button sends the version the page
     * offered, so a refusal means the decision changed after the page loaded. The owner's wording, 1 Dec 2026.
     */
    decisionStale: 'Not closed. The decision on this question changed after the page loaded. Reload the page to see it.',
    /** 409 `area_already_open` (design §6.5, AC 11): only a reopen meets it. */
    areaAlreadyOpen: 'Not reopened. This risk area already has an open finding. Use that one instead.',
    /** 422 `area_needs_new_save` (PR-2, sfh H2): the form's line; the field carries `fields.areaNeedsNewSave`. */
    areaNeedsNewSave: 'Not closed. This finding was reopened, so save a decision on one of its questions again, then close it.',
    /** Route 11's 409 `finding_has_open_work` (R11): the server's message and the page's failure line, the close box's sentence. */
    openWork: CLOSE_BLOCKED,
    entry: (n: number): string => problems('entry', n, TYPED_IS_KEPT),
    outOfDate: 'Not saved. This page is out of date, or you no longer have access to it. Reload the page.',
    tooMany: (kept: string, again?: string): string => sentences('Not saved. Too many requests.', kept, again === undefined ? 'Wait a minute, then select Retry.' : `Wait a minute, then select ${again} again.`),
    refused: (kept: string): string => sentences('Not saved.', kept, 'Reload the page and try again.'),
    server: (kept: string, again?: string): string => sentences('Not saved. The server had a problem.', kept, selectAgain(again)),
  }),

  /** S-14, the findings list. */
  list: Object.freeze({
    backTo: 'Back to',
    filter: 'Filter by stage',
    allStages: 'All stages',
    emptyProject: 'No findings yet. When your team saves a decision as Partly or Not yet, the platform adds its question to a finding. Members can also raise one.',
    emptyStage: 'No findings in this stage.',
    decisionDone: 'Ready to close: the decision has changed',
    decisionWithdrawn: 'Ready to close: the decision was withdrawn',
    gateNo: 'Ready to close: the question no longer applies',
    noMitigation: 'Open, no mitigation yet',
    overdue: 'Open, with overdue mitigations',
    open: 'Open',
    groupLabel: (stageName: string, group: string): string => `${stageName}: ${group}`,
    lookAgain: 'Accepted risks to check again',
    closed: 'Closed',
    withdrawn: 'Withdrawn',
    showMore: 'Show more',
  } as const),

  /** The raise form on S-14. */
  raise: Object.freeze({
    heading: 'Raise a finding',
    summary: (n: number): string => problems('finding', n, TYPED_IS_KEPT),
    aboutQuestion: 'About question:',
    title: 'Title',
    description: 'Description',
    descriptionHelp: 'Say what the problem is and who it may affect.',
    stage: 'Stage',
    chooseStage: 'Choose a stage',
    riskArea: 'Risk area (optional)',
    /** The label's two parts: the term, which the label marks with its definition beside the field, then "(optional)". */
    riskAreaWord: 'Risk area',
    optional: '(optional)',
    noRiskArea: 'No risk area',
    areaOption: (id: string, name: string): string => `${name} (${id})`,
    submit: 'Raise finding',
    raising: 'Raising...',
    slow: 'Still saving. The connection is slow. What you typed is still in the form.',
    raised: 'Finding raised.',
    viewFinding: 'View the finding',
  }),

  /**
   * S-14 and S-15 with area findings (design §7 sketches; Task 7). Worded in Task 8 (humanizer, content-humanizer, the 5.2.1
   * voice profile); the sketch's own words are kept where the design gives them.
   */
  areas: Object.freeze({
    tierWord: Object.freeze({ 'must-have': 'Must-have', 'good-practice': 'Good practice' } as const),
    /** The sketch's "Ways teams address this (3, checked by the product owner)"; design §7 Copy and F4: the owner checked, alone (T8-R4: the design's words). */
    ways: (n: number): string => `Ways teams address this (${n}, checked by the product owner)`,
    noControlCovers: 'No control covers this practice yet.',
    earlierFinding: 'Earlier finding:',
    raisedByTeam: 'Raised by the team',
    /** Round 2, N3 (ruling T7-R2): a team row's own state detail, now that team findings leave the stage's subgroups. */
    teamNoMitigation: 'No mitigation yet',
    earlierHistory: (n: number): string => `Closed earlier ${n === 1 ? 'finding' : 'findings'} (${n})`,
    stageNotApplying: (stage: string): string => `${stage} does not apply to this project as it is now described. These findings come from earlier decisions.`,
    addMitigation: 'Add a mitigation',
    acceptRisk: 'Accept the risk',
    openFinding: 'Open the finding',
    /** A repeated control's accessible name: its visible words, then the area it acts on (WCAG 2.5.3, 2.4.4). */
    namedAction: (action: string, area: string): string => `${action}: ${area}`,
    lines: 'What is missing',
    lineQuestion: 'Open the question',
    unticked: 'Not ticked yet:',
    earlier: 'Earlier findings in this risk area',
    useControl: 'Use this control',
    closeAreaNow: 'Nothing in this finding is missing now. Close it when your team agrees.',
    removedLine: 'This question is no longer in the framework.',
    /** Fix round 1, task M1: the S-14 lead line under the heading (the sketch's "Must-have first. Each area lists what is missing."). */
    lead: 'Must-have first. Each risk area lists what is missing.',
    /** Fix round 1, sfh C1: S-15's one line when the address asked for a form it will not open; the control id follows in <bdi>. */
    controlRefusedStart: 'The mitigation form did not open with control',
    addRefusedStart: 'The mitigation form did not open.',
    formRefused: Object.freeze({
      not_offered: 'This finding does not offer it. Choose one of its controls instead.',
      none_covered: NONE_COVERED,
      no_open_line: NO_OPEN_LINE,
      cannot_add: 'Your role cannot add a mitigation in this project.',
      not_open: 'You can add a mitigation only while the finding is open.',
      malformed: 'The link must name one control. Choose a control from this page.',
    } as const),
    /** Fix round 1, sfh H1 and react M2: what the add form says after a draft on this device was restored. The control id follows in <bdi>. */
    draftControlApplied: 'Your unsaved changes are back, now with the control you chose:',
    draftControlDropped: 'Your unsaved changes are back without their control, which this finding no longer offers:',
  }),

  /** S-15, one finding. */
  finding: Object.freeze({
    untitled: 'Untitled finding',
    /** Design §6.6: an area finding named from an older content version because running content no longer holds its area. */
    areaRetired: (name: string): string => `${name} (area retired)`,
    /** Design §6.6: the heading of earlier findings and lines whose question running content no longer holds (the design's words). */
    questionRemoved: 'Question removed',
    backToFindings: 'Back to findings',
    riskArea: 'Risk area:',
    namedId: (name: string, id: string): string => `${name} (${id})`,
    aboutQuestion: 'About question:',
    raisedByPlatformOn: 'Raised by the platform on',
    raisedByPlatformWhen: ', when',
    savedDecisionAs: (status: string): string => `saved the decision as ‘${status}’.`,
    raisedBy: 'Raised by',
    on: 'on',
    acceptedHeaderStart: 'Closed by an accepted risk (',
    acceptedHeaderOn: (date: string): string => `) on ${date}.`,
    checkAgainOn: (date: string): string => ` To be checked again on ${date}.`,
    closeSection: 'Can be closed now',
    /** The box's cause sentences alone (B2: a blocked box gives the cause without "You can close this finding now."). */
    closeWithdrawnCause: CAUSE_WITHDRAWN,
    closeGateCause: CAUSE_GATE,
    closeChangedCause: causeChanged,
    closeNow: CLOSE_NOW,
    closeWithdrawn: sentences(CAUSE_WITHDRAWN, CLOSE_NOW),
    closeGate: sentences(CAUSE_GATE, CLOSE_NOW),
    closeChanged: (status: string, countsAs: string | null = null): string => sentences(causeChanged(status, countsAs), CLOSE_NOW),
    /** B2 (ruling R1): shown in the close box, with no button, while a mitigation is Planned or In progress. */
    closeBlocked: CLOSE_BLOCKED,
    mitigations: 'Mitigations',
    noMitigations: 'No mitigations yet. A mitigation says what the team will do about this finding. An Owner or Admin can accept the risk instead.',
    addMitigation: 'Add a mitigation',
    updateMitigation: 'Update this mitigation',
    ways: 'Ways teams address this',
    otherWays: 'Accept the risk, withdraw or reopen',
    history: 'History',
    /** R2: the closure line under the status, "Closed by <name> on <date>." then the cause sentence, when there is one. */
    closedBy: 'Closed by',
    /** R4: the link from a finding to its question on S-12. */
    openQuestion: 'Open the question',
  } as const),

  /** A mitigation's card and its history on S-15. */
  mitigation: Object.freeze({
    assignedTo: 'Assigned to:',
    formerMember: ' (former member)',
    due: (date: string): string => `Due ${date}`,
    version: (n: number): string => `version ${n}`,
    cannotAct: 'The person this is assigned to can no longer update it. Assign it to someone else.',
    controlUsed: 'Suggested control used:',
    cancelReason: 'Why it is cancelled:',
    /**
     * F7 (LD-25): what the finding page shows for the reason an acceptance stores on each open mitigation. The stored
     * values are data (lib/findings/storedCancelReasons.ts, never reworded); `cancelReasonText` maps each to this sentence,
     * so rewording it here changes what is shown, never what is stored (B4 I3).
     */
    riskAcceptedCancel: 'The risk was accepted, so this work was cancelled.',
    historySummary: (n: number): string => `History: ${n} ${n === 1 ? 'version' : 'versions'}`,
    historyVersion: (n: number): string => `Version ${n}, saved`,
    by: 'by',
    assignedToClause: ': assigned to',
    dueClause: (date: string): string => `, due ${date}.`,
    changeNote: 'Why the date changed:',
    raisedFromDecision: (status: string): string => `Raised by the platform when the decision on this question was saved as ‘${status}’.`,
    raisedByTeam: 'Raised by the team.',
    /** S-15 history's first line for an area finding (Task 5 review sfh H1): no person raises it; a save opened it. */
    openedBySave: 'Raised by the platform when this person saved a decision on one of its questions.',
    reopened: 'Reopened',
    withdrawn: 'Withdrawn',
    added: 'Mitigation added',
    updated: (n: number): string => `Mitigation updated to version ${n}`,
    riskAcceptedBy: 'Risk accepted by',
    /**
     * Shown and printed in place of the text of a done mitigation the platform wrote when it closed a finding
     * because of a decision (kinds `decision_changed` and `decision_withdrawn`): such a row never had text.
     * The finding page shows them; the mitigation plan and the model card print them (register row D-408).
     */
    closedBecauseDecisionChanged: 'Closed because the decision changed.',
    closedBecauseDecisionWithdrawn: 'Closed because the decision was withdrawn.',
    /** A stored control outside the finding's list, shown selected on its update form (ruling T4-R7). */
    noLongerSuggested: (name: string | null): string => (name === null || name === '' ? 'No longer offered' : `${name}, no longer offered`),
    /** An area finding closed by decision (design §6.5): its closure row names no decision version. */
    closedByDecision: 'Closed because its decisions changed.',
    /** R3: a close by the personal data question answered No. */
    closedBecauseNoLongerApplies: 'Closed because this question no longer applies: the team answered No to the personal data question.',
    /** R2: a closing record's history line: it closed the finding ("Finding closed by <name>."), or it did not. */
    findingClosedBy: 'Finding closed by',
    pressedWhileOpen: 'Close finding was pressed while a mitigation was still open, so the finding stayed open.',
  }),

  /** "Accept the risk, withdraw or reopen": withdraw and reopen. */
  actions: Object.freeze({
    withdrawnDone: 'Withdrawn.',
    reopenedDone: 'Reopened.',
    reasonSummary: problems('reason', 1, TYPED_IS_KEPT),
    reason: 'Reason (required)',
    reopenTrigger: 'Reopen this finding',
    reopenHeading: 'Reopen this finding',
    reopenSubmit: 'Reopen finding',
    cancel: 'Cancel',
    objectName: (title: string): string => `Finding: ${title}`,
    consequence: 'The finding stays in the list, marked Withdrawn. It is no longer open. This cannot be undone.',
    withdrawAction: 'Withdraw finding',
    withdrawTrigger: 'Withdraw this finding',
    saving: 'Saving...',
    slow: 'Still saving. The connection is slow.',
  }),

  /** The accepted-risk form. */
  acceptRisk: Object.freeze({
    willShowStart: 'The finding will show as "Closed by an accepted risk (',
    willShowEnd: ')".',
    savedStart: 'Closed by an accepted risk (',
    savedEnd: ').',
    willShow: (who: string): string => `The finding will show as "Closed by an accepted risk (${who})".`,
    saved: (who: string): string => `Closed by an accepted risk (${who}).`,
    keepTrigger: 'Keep the risk accepted',
    keepHeading: 'Check this risk again',
    heading: 'Accept the risk',
    intro: 'Accepting a risk closes this finding without a mitigation. It records who accepted the risk and why. It can be reopened later.',
    summary: (n: number): string => problems('form', n, TYPED_IS_KEPT),
    acceptedBy: 'Accepted by (required)',
    choose: 'Choose who accepted the risk',
    you: (name: string): string => `You (${name})`,
    outsideGroup: 'Someone without a platform account',
    outsideWho: (role: string): string => `${role} (no platform account)`,
    aMember: 'a member',
    reason: 'Why the risk is accepted (required)',
    reasonKeep: 'Why the risk is still accepted (required)',
    reasonHelp: 'Say why, and where the acceptance is recorded (for example, committee minutes).',
    note: 'What you checked (required)',
    dateLegend: 'Date to check this risk again (optional)',
    submit: 'Accept the risk',
    submitKeep: 'Keep the risk accepted',
    cancel: 'Cancel',
    saving: 'Saving...',
    slow: 'Still saving. The connection is slow. What you typed is still in the form.',
  }),

  /** The one button that closes a finding by the decision that resolved it. */
  closeByDecision: Object.freeze({
    label: 'Close finding',
    ariaLabel: (title: string): string => `Close finding: ${title}`,
    closing: 'Closing...',
    slow: 'Still closing. The connection is slow.',
  }),

  /** The mitigation form and its conflict view. */
  mitigationForm: Object.freeze({
    doneNothingAttached: 'Done, nothing attached:',
    notAttached: 'Not attached:',
    conflictHeading: 'Someone saved a newer version of this mitigation',
    conflictYouSaved: (n: number): string => `You saved version ${n} at`,
    conflictOtherSaved: (n: number): string => `saved version ${n} at`,
    conflictYouRest: (next: number): string => `, perhaps from another tab or device. Compare it with yours below. Then save yours as version ${next}, or discard yours.`,
    conflictOtherRest: (next: number): string => `, after you started. Compare it with yours below. Then save yours as version ${next}, or discard yours.`,
    newerVersion: 'The newer version:',
    assignedTo: 'assigned to',
    dueClause: (date: string): string => `, due ${date}.`,
    yours: 'Yours:',
    yoursDue: (date: string): string => `, due ${date}`,
    saveMine: 'Save my version',
    editMine: 'Edit my version',
    discardMine: 'Discard my version',
    saving: 'Saving...',
    slow: (kept: string): string => sentences('Still saving. The connection is slow.', kept),
    savedAs: (n: number, time: string): string => `Saved as version ${n} of this mitigation at ${time}.`,
    newerFirst: 'Someone saved a newer version first. Reload this page.',
    replyNotShown: (kept: string): string => sentences('The reply could not be shown. Reload this page to see whether it saved.', kept),
    addHeading: 'Add a mitigation',
    updateHeading: 'Update this mitigation',
    status: 'Status (required)',
    assignedLabel: 'Assigned to (required)',
    assignedHelp: 'Only Owners, Admins and Assessors can be chosen.',
    chooseAssigned: 'Choose who it is assigned to',
    dueLegend: 'Due date (required)',
    changeNote: 'Why the due date moved later (required)',
    what: 'What will be done',
    follows: 'Suggested control this follows (optional)',
    noControl: 'None',
    evidenceLegend: 'Evidence that it is done (required)',
    noArtefact: 'We have no file or link to attach',
    noArtefactWhy: 'Why there is nothing to attach (required)',
    cancelReason: 'Why it is cancelled (required)',
    waitingFor: 'Waiting for',
    toFinishUploading: 'to finish uploading.',
    waiting: (names: readonly string[]): string => `Waiting for ${names.join(', ')} to finish uploading.`,
    /** Where the hold card was, once the link a Save mitigation waited for is added: the save is not sent by itself. */
    linkAddedSave: 'The link is added. Select Save mitigation.',
    saveWithout: 'Save without it',
    cancel: 'Cancel',
    save: 'Save mitigation',
    close: 'Close',
    unsaved: 'Not saved yet. Your text is kept in this browser for up to 7 days. Signing out here, or another person signing in on this browser, removes it.',
    cannotKeep: 'This browser cannot keep drafts. Save before leaving this page.',
    retry: 'Retry',
  }),
});
