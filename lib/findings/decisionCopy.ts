/**
 * What the checks of a decision on an open item say (lib/findings/itemDecisionRules.ts, lib/data/itemDecisions.ts), keyed by the request's
 * field. The form of the boxes shows the same texts beside its own.
 */
export const DECISION_FIELDS_COPY = Object.freeze({
  items: 'Choose at least one open question of this finding.',
  ruleBehind: 'This finding holds a question with a rule behind it that is not settled yet. Such a question cannot be accepted as a risk. Settle it first, or record an exception when you answer it again.',
  ruleWithoutException: 'This finding holds a question with a rule behind it that is not settled yet. Such a question cannot be accepted as a risk. Settle it first.',
  itemsOutOfDate: 'Reload the page: the open questions of this finding have changed.',
  notAsked: 'Reload the page: this question is not asked any more.',
  kind: 'Choose what was decided.',
  reason: 'Write the reason.',
  decidedBy: 'Choose who decided.',
  bearer: 'Choose who bears the consequence: your own project or other people.',
  bearerInUse: 'Your project form says the system is in use, so a problem can no longer be accepted for your own project alone. Choose "other people" and name the person in charge who accepts it.',
  bearerNoStage: 'Your project form gives no development stage. Choose the stage in the project form first, or choose "other people".',
  lastDay: 'Enter the last day it holds.',
  lastDayOrNone: 'Enter the last day, or choose "It has no last day".',
  lastDayPast: 'The last day has passed. Enter a later day.',
  inCharge: 'Write the role of the person in charge who accepted it, never a name.',
  onBehalfOf: 'Write on whose behalf they accepted it.',
  decidedOn: 'Enter the day it was decided.',
  decidedOnLater: 'This day is in the future. Enter the day it was decided.',
  reference: 'A reference has at most 200 characters.',
  body: 'Write which body granted it.',
  coverage: 'Write what it covers.',
  covers: 'Choose whether it covers everything that is still missing.',
  goOnWithout: 'Write what the project goes on with while this is not examined.',
  bringBack: 'Write what would make you examine it after all.',
  notExaminingInUse: 'Your project form says the system is in use. So this can no longer be left unexamined by a decision. Examine it, or plan an action.',
  notExaminingNoStage: 'Your project form gives no development stage. Choose the stage in the project form first.',
  code: 'Choose why it no longer applies.',
  leavesOpen: 'Write what stays open because this cannot be found out.',
  lookAgainOn: 'Enter the day to look again.',
  lookAgainPast: 'This day has passed. Enter a later day.',
  goOn: 'People rely on this system. Choose what happens: go on with the gap stated, replace the system, or retire it.',
  evidenceId: 'The linked record is not part of this project. Choose another, or remove the link.',
  standingWorse: 'Choose whether the problem is worse than what was accepted.',
  standingCovers: 'Choose whether the exception covers everything that is still missing.',
  standingMoved: 'Reload the page: the decision about this question has changed since you opened it.',
  exception: 'An exception can be recorded only with "Partly" or "Not yet". Choose one of these, or remove the exception.',
  noException: 'No exception can be recorded on this question. Remove it, and save the answer alone.',
  waived: 'This question has no answer for a waiver. Choose another answer.',
});

/** The refusals of a decision as a whole. */
export const DECISION_REFUSALS = Object.freeze({
  itemOver: 'Not saved. This question is not open any more. Reload the page to see what became of it.',
  answerMoved: 'Not saved. This question was answered again after you opened the page. Reload the page to see the new answer.',
  notStanding: 'Not saved. This decision ended or was replaced after you opened the page. Reload the page to see how things stand.',
  kindNotForItem: 'This decision is not possible for this question. Choose one of the others beside it.',
});
