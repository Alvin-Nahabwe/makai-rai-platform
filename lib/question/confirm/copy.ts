/** The words for answers that the record does not back yet, and for unanswered questions that are due. Only server components, the PDF and tests import this module. */
export const CONFIRM_COPY = Object.freeze({
  heading: 'To confirm',
  lead: 'These answers have no result or no record behind them yet.',
  why: Object.freeze({
    result: 'No result is recorded.',
    record: 'No record is linked.',
    letter: 'No letter is linked for the exception or the waiver.',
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
  ahead: (n: number): string => (n === 1 ? 'One question here should be answered already:' : 'These questions should be answered already:'),
  /** After the number of questions with no decision (`all`), in a stage that the project has reached. */
  ofThem: (n: number, all: number): string => (n < all ? ` ${n} of them should be answered by now.` : all === 1 ? ' It should be answered by now.' : ' All of them should be answered by now.'),
  noStage: 'Your project form gives no development status, so no question can wait as not due yet.',
  chooseStage: 'Choose the development status in the project form',
});
