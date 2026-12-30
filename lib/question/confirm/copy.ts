/** The words for answers that the record does not back yet, and for unanswered questions that are due. Only server components, the PDF and tests import this module. */
export const CONFIRM_COPY = Object.freeze({
  heading: 'To confirm',
  lead: 'The record does not back these answers yet.',
  why: Object.freeze({
    result: 'No result is recorded.',
    record: 'No record is linked.',
    letter: 'No letter is linked to the exception.',
  }),
  /** The same on a question's row. The other two reasons have their own words there. */
  letterOnRow: 'no letter linked',
} as const);

export const DUE_COPY = Object.freeze({
  mustHaves: 'Must-have questions that should be answered by now',
  /** The heading in the working report, for each stage. */
  mustHavesOf: (stageName: string): string => `Must-have questions that should be answered by now: ${stageName}`,
  /** The fold after them; `after`: whether a list of must-haves stands above it. */
  others: (n: number, after: boolean): string => `${n} ${after ? 'more ' : ''}${n === 1 ? 'question' : 'questions'} should be answered by now`,
  othersOf: (n: number, after: boolean, stageName: string): string => `${DUE_COPY.others(n, after)}: ${stageName}`,
  /** On the project page, in the line of a stage that the project has not reached. */
  ahead: 'Should be answered by now, although the project has not reached this stage:',
  noStage: 'Your project form gives no development stage, so every question counts as due.',
  chooseStage: 'Choose the stage in the project form',
});
