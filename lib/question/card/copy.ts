/**
 * The words of the question page's decision card that the browser draws: components/decision/DecisionForm.tsx (the way on
 * and the name of who entered the current version) and SaveHeld.tsx with components/findings/QuestionFindingLink.tsx (the
 * finding link). They ship with the question page, so this module holds these words and nothing else.
 * QUESTION_COPY (lib/question/copy.ts), which stays on the server, takes them from here, so each is written once.
 */
export const QUESTION_CARD_COPY = Object.freeze({
  /** The link to the stage page: at the last question, and in the top strip. */
  allQuestions: 'All questions',
  last: 'This is the last question in this stage.',
  /**
   * The link to a stage's end screen (path to outputs), on the stage page, the last question and the reading view. The
   * screen's own words are in lib/question/end/copy.ts (STAGE_END_COPY), which the question page does not ship.
   */
  endLink: 'Where your project stands',
  decidedBy: (who: string, date: string | null): string => (date === null ? `Decided by: ${who}.` : `Decided by: ${who}, ${date}.`),
  // "Deleted user" takes no suffix; the same rule as lib/decision/copy.ts formerMemberName, which a unit test pins.
  formerMember: (name: string): string => (name === 'Deleted user' ? name : `${name} (former member)`),
  /** components/findings/QuestionFindingLink.tsx. */
  findingLink: Object.freeze({
    open: 'This question has an open finding.',
    /** The open finding has a decision closure available and no mitigation open. */
    closable: 'This question has a finding that can now be closed.',
    view: 'View the finding',
    raise: 'Raise a finding about this question',
  }),
});
