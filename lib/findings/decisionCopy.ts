import { EXCEPTION_CHECKS } from '@/lib/findings/exception/copy';
import { STANDING_COPY } from '@/lib/question/standing/copy';

/**
 * What the checks of a decision on an open item say (lib/findings/itemDecisionRules.ts, lib/data/itemDecisions.ts), keyed by the request's
 * field. The form of the boxes shows the same texts beside its own.
 */
const { tooLong: _tooLong, ...exception } = EXCEPTION_CHECKS;
export const DECISION_FIELDS_COPY = Object.freeze({
  ...exception,
  decidedOn: 'Enter the day it was decided.', decidedOnLater: 'This day is in the future. Enter the day it was decided.',
  items: 'Choose at least one open question of this finding.',
  ruleBehind: 'One of the questions of this finding cannot be accepted as a risk while it is not settled, so the finding cannot be accepted. Answer that question again. If a body with the authority granted an exception, record it with that answer.',
  ruleWithoutException: 'One of the questions of this finding cannot be accepted as a risk while it is not settled, so the finding cannot be accepted. Answer that question again.',
  itemsOutOfDate: 'Reload the page: what this decision is about has changed since you opened it.',
  notAsked: 'Reload the page: this question is not asked any more.',
  kind: 'Choose what was decided.',
  reason: 'Write the reason.',
  decidedBy: 'Choose who decided.',
  bearer: 'Choose who is affected if it goes wrong: your own project or other people.',
  bearerInUse: 'Your project form says that the system is in use, so a risk can no longer be accepted for your own project alone. Choose "Other people" and give the role of the person in charge who accepted it.',
  bearerNoStage: 'Your project form gives no development status. Choose it in the project form first, or choose "Other people".',
  lastDay: 'Enter the last day it holds.',
  inCharge: 'Write the role of the person in charge who accepted it, never a name.',
  onBehalfOf: 'Write on whose behalf they accepted it.',
  reference: 'Write where this is recorded, for example the number of a minute or the date of a letter.',
  letterNotLinked: 'This letter is not one of the records linked to this answer. Link it to the answer first, or choose none.',
  goOnWithout: 'Write what your team will do while this is not examined.',
  bringBack: 'Write what would make you examine it after all.',
  notExaminingInUse: 'Your project form says that the system is in use, so you cannot decide to go on without examining this. Examine it, or add a mitigation.',
  notExaminingNoStage: 'You can decide this only while your project form gives a development status. Choose it in the project form first.',
  code: 'Choose what happened.',
  leavesOpen: 'Write what your team does not know because of this.',
  lookAgainOn: 'Enter the day to check again.',
  lookAgainPast: 'This day has passed. Enter a later day.',
  goOn: 'People rely on this system. Choose what you will do with it: keep using it and say in the documents that this is not known, replace it, or stop using it.',
  evidenceId: 'The linked record is not part of this project. Choose another, or remove the link.',
  standingWorse: STANDING_COPY.missing.worse, standingCovers: STANDING_COPY.missing.covers,
  standingMoved: 'Reload the page: the decision about this question has changed since you opened it.',
  exception: 'An exception can be recorded only with "Partly" or "Not yet". Choose one of these, or remove the exception.',
  noException: 'No exception can be recorded on this question. Remove it, and save the answer alone.',
  waived: 'This question has no answer for a waiver. Choose another answer.',
});

/** The refusals of a decision as a whole. */
export const DECISION_REFUSALS = Object.freeze({
  itemOver: 'Not saved. This question is not open any more. Reload the page to see what became of it.',
  answerMoved: 'Not saved. This question was answered again after you opened the page. Reload the page to see the new answer.',
  notStanding: 'Not saved. What is recorded about this question or finding has changed since you opened the page. Reload the page to see how things stand.',
  kindNotForItem: 'This decision is not possible for this question. The page of its finding shows what can be recorded.',
});
