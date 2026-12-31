import { TOO_LONG } from '@/lib/findings/tooLong/copy';
import type { ItemType } from '@/lib/findings/itemState';
import type { ItemFindingState } from '@/types/record';
import type { Stage } from '@/types/record';

/**
 * The words of the findings list (S-14) and of one finding (S-15), with their forms and the field messages the server and
 * the forms share. One module for both
 * screens: its client importers are the five client forms of these two screens. No public, email, admin or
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

/** How to try again: "Select Retry." where a Retry button exists, else "Select <the action's own button label> again." */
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
 * The refusals of a control a finding does not offer because of its lines: S-15's line for
 * a `?control=` it will not use and the server's 422 on `followsControl` say the same words.
 */
const NONE_COVERED = 'This finding does not offer it. No control covers what is still open in this finding, so describe your own mitigation.';
const NO_OPEN_LINE = 'This finding does not offer it. None of its questions still keeps it open.';

const FIELDS = Object.freeze({
  title: 'Write a title.',
  description: 'Write a description.',
  stage: 'Choose a stage.',
  riskArea: 'Choose a risk area of this stage, or none.',
  questionId: 'The question this form was opened from is not in this stage now. Copy anything you typed, then reload the page and raise the finding there.',
  decisionVersionId: 'Choose a decision version of this question, or none.',
  what: 'Write what will be done.',
  ownerUserId: 'Choose who it is assigned to. If someone is already chosen, they can no longer be assigned: choose another person.',
  dueDate: 'Enter a real due date, with a day, a month and a four-digit year.',
  status: 'Choose a status.',
  followsControl: 'Choose a control from the suggested controls, or none.',
  /** The 422 on `followsControl` when the finding offers no control because every open line is flagged (lost race). */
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
  /** The `close-by-decision` route on an area finding: the 422 on `lines` when a current line set still holds a line that falls short. */
  closingLines: 'Not closed. At least one question in this finding still keeps it open.',
  /**
   * The `close-by-decision` route sent the other finding kind's close: one decision version for an area finding, or a set of lines for a
   * per-question one. A finding's kind never changes, so the person can only reload; the two stay apart for the code.
   */
  closeShapeArea: 'This finding could not be closed this way. Reload the page and try again.',
  closeShapeShortfall: 'This finding could not be closed this way. Reload the page and try again.',
  /** The `close-by-decision` route's 422 `area_needs_new_save`: reopened after a close by decision, it waits for a new save. */
  areaNeedsNewSave: 'This finding waits until a decision on one of its questions is saved again or withdrawn.',
  cancelledFinal: 'A cancelled mitigation cannot be changed.',
  nothingOpen: 'No question of this finding is open any more. Mark the mitigation done, or cancel it.',
  allMoved: 'The questions that were still open are on newer findings now. Mark the mitigation done here, or cancel it, and add new ones there.',
  notStorable: 'This contains a character that cannot be stored. Remove it and try again.',
} as const);

/** The close box's sentences: each cause once, and "You can close this finding now." once; the unblocked box joins them. */
const CLOSE_NOW = 'You can close this finding now.';
/** Why a finding with a Planned or In progress mitigation cannot be closed yet. */
const CLOSE_BLOCKED = 'This finding cannot be closed by a decision while a mitigation is Planned or In progress. Mark each one Done, or cancel it and say why.';
const CAUSE_WITHDRAWN = 'The decision on this question was withdrawn.';
const CAUSE_GATE = 'Your team answered No to the personal data question, so this question does not apply.';
/**
 * The label in ‘ ’, then "(counts as {word})" where the label lacks the shared word (`countsAsWord` in lib/findings/labels.ts
 * decides).
 */
const causeChanged = (status: string, countsAs: string | null = null): string =>
  `The decision on this question is now ‘${status}’${countsAs === null ? '' : ` (counts as ${countsAs})`}.`;

export const FINDINGS_COPY = Object.freeze({
  titles: Object.freeze({ findings: 'Findings' }),

  /** Between the parts of a line: a middle dot with a space each side. */
  separator: ' · ',

  /** The stage names. */
  stages: Object.freeze({ 'pre-processing': 'Pre-processing', 'in-processing': 'In-processing', 'post-processing': 'Post-processing' } satisfies Record<Stage, string>),

  /** The field messages (see `FIELDS`), and the server's count text for a text over its limit. */
  fields: FIELDS,
  tooLong: TOO_LONG,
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
    /** A finding the "Close finding" button closed (its closing record, no done action since the latest reopen). */
    closed: 'Closed',
    withdrawn: 'Withdrawn',
    closedByAcceptedRisk: 'Closed by an accepted risk',
    /** After an accepter's name: the organisation role stored with the acceptance, said to be the role at the time. */
    accepterRoleThen: (roleWord: string): string => `, ${roleWord} in the organisation at the time`,
    closedByAcceptedRiskBy: (who: string): string => `Closed by an accepted risk (${who})`,
    noStatus: 'No status',
    raisedByTeam: 'Raised by the team',
    fromDecision: 'From a decision',
    fromDecisionWith: (status: string, countsAs: string | null = null): string => `From a decision: ${status}${countsAs === null ? '' : ` (counts as ${countsAs})`}`,
    /** An area finding's source label is "Area finding" with its line count. */
    areaFinding: (lines: number): string => `Area finding: ${lines} ${lines === 1 ? 'question' : 'questions'}`,
    overdue: 'Overdue',
    wasDue: (date: string): string => `: was due ${date}`,
    /** S-14's stage heading after the stage's name, which the heading marks as a defined term: ": 1 finding". */
    stageCountRest: (n: number): string => `: ${n} ${n === 1 ? 'finding' : 'findings'}`,
  }),

  /** A finding from before findings had types whose questions were answered again since. */
  moved: Object.freeze({ state: 'Moved to newer findings' }),

  /** Findings of open items, by the type of the items and by what became of them. */
  items: Object.freeze({
    type: Object.freeze({
      concern: 'Problem found', required: 'Not settled yet', not_in_place: 'Not in place', unknown: 'Not examined, or no clear result', general: 'Not finished',
    } satisfies Record<ItemType, string>),
    title: (area: string, type: Exclude<ItemType, 'concern'>): string => `${area}: ${({
      required: 'not settled yet', not_in_place: 'not in place', unknown: 'not examined, or no clear result', general: 'not finished',
    } satisfies Record<Exclude<ItemType, 'concern'>, string>)[type]}`,
    state: Object.freeze({
      accepted: 'Accepted as a risk', exception: 'Under an exception', not_examining: 'Decided not to examine', later: 'Not due yet',
      settled: 'Closed by an answer', ended: 'No longer applies, or listed by mistake', answer_withdrawn: 'Answer withdrawn',
    } satisfies Record<Exclude<ItemFindingState, 'open'>, string>),
    source: (n: number): string => (n === 1 ? 'From the answer to 1 question' : `From the answers to ${n} questions`),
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
   * `again` is the action's own button label where no Retry button exists: "Select <label> again.".
   */
  failures: Object.freeze({
    keptInBrowser: 'Your text is kept in this browser.',
    keptInForm: 'What you typed is still in the form.',
    noReply: (kept: string, again?: string): string => sentences('We did not get a reply in time, so this may or may not be saved.', kept, `${selectAgain(again)} If you have not changed anything, it will not save twice.`),
    connectionLost: (kept: string, again?: string): string => sentences('We did not get a clear reply, so this may or may not be saved.', kept, `${selectAgain(again)} If you have not changed anything, it will not save twice.`),
    signedOut: (kept: string): string => sentences('Not saved. You have been signed out.', kept, 'Sign in again to save it.'),
    forbidden: (kept: string): string => sentences('Not saved. Your account cannot do this now.', kept, 'Your role may have changed, or you may have a new password to set, or terms or privacy texts to read and accept. Ask an Owner or Admin if you are not sure.'),
    archived: 'Not saved. This project is archived. Owners and Admins can unarchive it.',
    closedBy: (name: string, time: string): string => `This finding is no longer open: ${name} closed or withdrew it at ${time}.`,
    closed: 'This finding is no longer open.',
    newerFirst: 'A newer version was saved first.',
    alreadyOpen: 'This finding is already open, or another open finding covers its question.',
    withdrawn: 'This finding was withdrawn, so it cannot be changed.',
    cannotWithdrawShortfall: 'A finding raised from a decision cannot be withdrawn. If the decision was wrong, change it, then close the finding.',
    /** 409 `earlier_finding_open`: the server's message. */
    earlierFindingOpen: 'First close every open earlier finding in this risk area, or accept its risk.',
    /** 409 `cannot_withdraw_area`: withdrawing means a mistake, so it names the decision path. */
    cannotWithdrawArea: 'A finding for a risk area cannot be withdrawn. If a decision was wrong, change it, then close the finding.',
    /** 409 `area_lines_stale`: only a close by decision sends lines. */
    areaLinesStale: 'Not closed. A decision in this risk area changed after the page loaded. Reload the page to see it.',
    /**
     * The `close-by-decision` route's 422 on `decisionVersionId` for a per-question finding: the close button sends the version the page
     * offered, so a refusal means the decision changed after the page loaded.
     */
    decisionStale: 'Not closed. This finding, or a decision it depends on, changed after the page loaded. Reload the page to see the change.',
    /** 409 `area_already_open`: only a reopen meets it. */
    /** 409 `finding_moved`: every question of a finding from before findings had types stands on a newer finding. */
    moved: 'Not saved. All questions of this finding have been answered again and are on newer findings now. Go on there.',
    /** 409 `accept_form_changed`: the form was opened before findings had types. */
    acceptFormChanged: 'Not saved. Accepting a risk now also asks who is affected if it goes wrong, and for a last day. Copy your text, then reload this page and fill in the new form.',
    /** After 409 `item_over`, `answer_moved` or `decision_not_standing`: the page has loaded the new state, and the form keeps its text. */
    changedMeanwhile: 'Not saved. Something about this finding changed while you were writing. The page now shows how things stand, and your text is still here. Check the page, then save again or cancel.',
    /** 409 `finding_follows_items`: a finding of open items is closed and opened by its answers and decisions alone. */
    followsItems: 'Not saved. This finding is open while one of its questions is. Answer the question again, or record a decision on it.',
    areaAlreadyOpen: 'Not reopened. This risk area already has an open finding. Use that one instead.',
    /** 422 `area_needs_new_save`: the form's line; the field carries `fields.areaNeedsNewSave`. */
    areaNeedsNewSave: 'Not closed. This finding was reopened, so it waits until a decision on one of its questions is saved again or withdrawn.',
    /** The `close-by-decision` route's 409 `finding_has_open_work`: the server's message and the page's failure line, the close box's sentence. */
    openWork: CLOSE_BLOCKED,
    entry: (n: number): string => problems('entry', n, TYPED_IS_KEPT),
    outOfDate: 'Not saved. This page is out of date, or you no longer have access to it. Copy anything you typed, then reload the page.',
    tooMany: (kept: string, again?: string): string => sentences('Not saved. Too many requests.', kept, again === undefined ? 'Wait a minute, then select Retry.' : `Wait a minute, then select ${again} again.`),
    refused: (kept: string): string => sentences('Not saved.', kept, 'Copy anything you typed, then reload the page and try again.'),
    server: (kept: string, again?: string): string => sentences('We could not confirm that this was saved.', kept, `${selectAgain(again)} If you have not changed anything, it will not save twice.`),
  }),

  /** S-14, the findings list. */
  list: Object.freeze({
    backTo: 'Back to',
    filter: 'Filter by stage',
    allStages: 'All stages',
    emptyProject: 'No findings yet. When your team saves a decision as Partly or Not yet, the platform adds its question to a finding. Members other than Viewers can also raise one.',
    emptyStage: 'No findings in this stage.',
    decisionDone: 'Ready to close: no question keeps the finding open',
    decisionWithdrawn: 'Ready to close: the decision was withdrawn',
    gateNo: 'Ready to close: the question no longer applies',
    noMitigation: 'Open, with no open mitigation',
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
    /** The label's two parts: the term, which the label marks with its definition beside the field, then "(optional)". */
    riskAreaWord: 'Risk area',
    optional: '(optional)',
    noRiskArea: 'No risk area',
    areaOption: (id: string, name: string): string => `${name} (${id})`,
    /** Before the first box: this form keeps no copy in the browser, as the answer's and the mitigation's do. */
    notKept: 'This form keeps no copy of your text. If you leave the page before you raise the finding, you lose what you typed.',
    submit: 'Raise finding',
    raising: 'Raising...',
    slow: 'Still saving. No reply yet. What you typed is still in the form.',
    raised: 'Finding raised.',
    viewFinding: 'View the finding',
    /** After that link, where the form was changed while the finding was being saved. */
    leftOver: 'The finding does not hold what you typed while it was being saved. The form still has the whole text.',
  }),

  /**
   * S-14 and S-15 with area findings.
   */
  areas: Object.freeze({
    tierWord: Object.freeze({ 'must-have': 'Must-have', 'good-practice': 'Good practice' } as const),
    /** "Suggested controls (3, checked by the product owner)": the product owner checked, alone. */
    ways: (n: number): string => `Suggested controls (${n}, checked by the product owner)`,
    noControlCovers: 'No control covers this practice yet.',
    earlierFinding: 'Earlier finding:',
    raisedByTeam: 'Raised by the team',
    /** A team row's own state detail, now that team findings leave the stage's subgroups. */
    teamNoMitigation: 'No open mitigation',
    earlierHistory: (n: number): string => `Closed earlier ${n === 1 ? 'finding' : 'findings'} (${n})`,
    stageNotApplying: (stage: string): string => `${stage} does not apply to this project as it is now described. Findings already raised for it are still listed.`,
    addMitigation: 'Add a mitigation',
    acceptRisk: 'Accept the risk',
    openFinding: 'Open the finding',
    /** A repeated control's accessible name: its visible words, then the area it acts on (WCAG 2.5.3, 2.4.4). */
    namedAction: (action: string, area: string): string => `${action}: ${area}`,
    lines: 'Questions in this finding, with your team\'s answers',
    lineQuestion: 'Open the question',
    unticked: 'Not ticked yet:',
    earlier: 'Earlier findings in this risk area',
    useControl: 'Use this control',
    closeAreaNow: 'Nothing keeps this finding open now: each of its questions is Done, does not apply, has a withdrawn decision or is no longer in the framework. You can close it when your team agrees.',
    removedLine: 'This question is no longer in the framework.',
    /** The S-14 lead line under the heading. */
    lead: 'In each list, Must-have risk areas come first. A risk area\'s finding lists questions your team answered Partly or Not yet, and how each one stands now.',
    /** S-15's one line when the address asked for a form it will not open; the control id follows in <bdi>. */
    controlRefusedStart: 'The mitigation form did not open with control',
    addRefusedStart: 'The mitigation form did not open.',
    formRefused: Object.freeze({
      not_offered: 'This finding does not offer it. Choose one of its controls instead.',
      none_covered: NONE_COVERED,
      no_open_line: NO_OPEN_LINE,
      cannot_add: 'You cannot add a mitigation here: your role does not allow it, or the project is archived.',
      not_open: 'You can add a mitigation only while the finding is open.',
      malformed: 'The link must name one control. Choose a control from this page.',
    } as const),
    /** What the add form says after a draft on this device was restored. The control id follows in <bdi>. */
    draftControlApplied: 'Your unsaved changes are back, now with the control you chose:',
    draftControlDropped: 'Your unsaved changes are back without their control, which this finding no longer offers:',
  }),

  /** S-15, one finding. */
  finding: Object.freeze({
    untitled: 'Untitled finding',
    /** An area finding named from an older content version because running content no longer holds its area. */
    areaRetired: (name: string): string => `${name} (area retired)`,
    /** The heading of earlier findings and lines whose question running content no longer holds. */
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
    acceptedHeaderOn: (date: string): string => `), last recorded on ${date}.`,
    checkAgainOn: (date: string): string => ` Date set to check this risk again: ${date}.`,
    closeSection: 'Can be closed now',
    /** The box's cause sentences alone (a blocked box gives the cause without "You can close this finding now."). */
    closeWithdrawnCause: CAUSE_WITHDRAWN,
    closeGateCause: CAUSE_GATE,
    closeChangedCause: causeChanged,
    closeNow: CLOSE_NOW,
    closeWithdrawn: sentences(CAUSE_WITHDRAWN, CLOSE_NOW),
    closeGate: sentences(CAUSE_GATE, CLOSE_NOW),
    closeChanged: (status: string, countsAs: string | null = null): string => sentences(causeChanged(status, countsAs), CLOSE_NOW),
    /** Shown in the close box, with no button, while a mitigation is Planned or In progress. */
    closeBlocked: CLOSE_BLOCKED,
    mitigations: 'Mitigations',
    noMitigations: 'No mitigations recorded. A mitigation says what the team will do about a finding.',
    addMitigation: 'Add a mitigation',
    updateMitigation: 'Update this mitigation',
    ways: 'Suggested controls',
    otherWays: 'Other ways to change this finding',
    history: 'History',
    /** The closure line under the status, "Closed by <name> on <date>." then the cause sentence, when there is one. */
    closedBy: 'Closed by',
    /** The link from a finding to its question on S-12. */
    openQuestion: 'Open the question',
  } as const),

  /** A mitigation's card and its history on S-15. */
  mitigation: Object.freeze({
    assignedTo: 'Assigned to:',
    formerMember: ' (former member)',
    due: (date: string): string => `Due ${date}`,
    version: (n: number): string => `version ${n}`,
    cannotAct: 'The person this is assigned to can no longer update it. Assign it to someone else.',
    controlUsed: 'Control this mitigation follows:',
    cancelReason: 'Why it is cancelled:',
    /**
     * What the finding page shows for the reason an acceptance stores on each open mitigation. The stored
     * values are data (lib/findings/storedCancelReasons.ts, never reworded); `cancelReasonText` maps each to this sentence,
     * so rewording it here changes what is shown, never what is stored.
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
    /** S-15 history's first line for an area finding: no person raises it; a save opened it. */
    openedBySave: 'Raised by the platform when this person saved a decision on one of its questions.',
    reopened: 'Reopened',
    withdrawn: 'Withdrawn',
    added: 'Mitigation added',
    updated: (n: number): string => `Mitigation updated to version ${n}`,
    riskAcceptedBy: 'Risk accepted by',
    /**
     * Shown and printed in place of the text of a done mitigation the platform wrote when it closed a finding
     * because of a decision (kinds `decision_changed` and `decision_withdrawn`): such a row never had text.
     * The finding page shows them; the mitigation plan and the model card print them.
     */
    closedBecauseDecisionChanged: 'Closed because the decision changed.',
    closedBecauseDecisionWithdrawn: 'Closed because the decision was withdrawn.',
    /** A stored control outside the finding's list, shown selected on its update form. */
    noLongerSuggested: (name: string | null): string => (name === null || name === '' ? 'No longer offered' : `${name}, no longer offered`),
    /** An area finding closed by decision: its closure row names no decision version. */
    closedByDecision: 'Closed when none of its questions kept it open.',
    /** A close by the personal data question answered No. */
    closedBecauseNoLongerApplies: 'Closed because this question no longer applies: the team answered No to the personal data question.',
    /** A closing record's history line: it closed the finding ("Finding closed by <name>."), or it did not. */
    findingClosedBy: 'Finding closed by',
    pressedWhileOpen: 'Close finding was pressed while a mitigation was still open, so the finding stayed open.',
  }),

  /** "Other ways to change this finding": withdraw and reopen. */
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
    slow: 'Still saving. No reply yet.',
  }),

  /** The accepted-risk form. */
  acceptRisk: Object.freeze({
    willShowStart: 'The finding will show as "Closed by an accepted risk (',
    willShowEnd: ')".',
    savedStart: 'Closed by an accepted risk (',
    savedEnd: ').',
    keepTrigger: 'Keep the risk accepted',
    keepHeading: 'Check this risk again',
    heading: 'Accept the risk',
    intro: 'Accepting the risk closes this finding, or keeps it closed, and cancels any mitigation that is Planned or In progress. It records who accepted the risk, or their role if they have no platform account, and why. The finding can be reopened later, though another open finding on the same question or risk area may prevent that.',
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
    slow: 'Still saving. No reply yet. What you typed is still in the form.',
  }),

  /** The one button that closes a finding by the decision that resolved it. */
  closeByDecision: Object.freeze({
    label: 'Close finding',
    ariaLabel: (title: string): string => `Close finding: ${title}`,
    closing: 'Closing...',
    slow: 'Still closing. No reply yet.',
  }),

  /** The mitigation form and its conflict view. */
  mitigationForm: Object.freeze({
    doneNothingAttached: 'Done, nothing attached:',
    notAttached: 'Not attached:',
    conflictHeading: 'There is a newer version of this mitigation',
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
    slow: (kept: string): string => sentences('Still saving. No reply yet.', kept),
    savedAs: (n: number, time: string): string => `Mitigation saved as version ${n} at ${time}.`,
    newerFirst: 'A newer version was saved first. Reload this page.',
    replyNotShown: (kept: string): string => sentences('The reply could not be shown, so this may or may not be saved.', kept, 'Copy anything you typed, then reload the page to see.'),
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
    evidenceLegend: 'Evidence that it is done, or why there is none (required)',
    noArtefact: 'We have no file or link to attach',
    noArtefactWhy: 'Why there is nothing to attach (required)',
    cancelReason: 'Why it is cancelled (required)',
    waitingFor: 'Waiting for',
    toFinishUploading: 'to finish uploading.',
    /** Where the hold card was, once the link a Save mitigation waited for is added: the save is not sent by itself. */
    linkAddedSave: 'The link is added. Select Save mitigation.',
    saveWithout: 'Save without it',
    cancel: 'Cancel',
    save: 'Save mitigation',
    close: 'Close',
    /** `cannotKeep`: this browser keeps no draft of the form, so the line may not say that the text is kept. */
    unsaved: (cannotKeep: boolean): string => (cannotKeep
      ? 'Not saved yet.'
      : 'Not saved yet. Your text is kept in this browser for up to 7 days. Signing out here, or another person signing in on this browser, removes it.'),
    cannotKeep: 'This browser cannot keep drafts. Save before leaving this page.',
    /** The kept draft was deleted while the form was open. */
    draftGone: 'This browser no longer keeps a copy of your text. Save before you leave this page.',
    retry: 'Retry',
  }),
});
