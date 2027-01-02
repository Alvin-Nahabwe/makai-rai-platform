import { TOO_LONG } from '@/lib/findings/tooLong/copy';

/**
 * The words of an exception that a body with the authority granted: its boxes, what its checks say, and what the list will say. Both forms that
 * record one use them (the question page's and the finding page's), and the server's checks say the same. Apart from the other decisions, whose
 * words the question page does not need.
 */
export const EXCEPTION_COPY = Object.freeze({
  body: 'Which body granted it?', bodyHint: 'If two bodies had to agree, name both and give the earlier last day.',
  coverage: 'What does it cover?', coverageHint: 'Say which data, which use and which groups of people. Never write a person\'s name.',
  covers: 'Does it cover everything that is still missing?',
  coversAll: 'Yes', coversAllHint: 'While the exception holds, the question does not count as open.',
  coversPart: 'No, only a part', coversNotSure: 'Not sure', coversOpenHint: 'The question counts as before, with this exception beside it.',
  reference: 'Reference (optional)', referenceHint: 'For example, the number of a minute or a letter.',
  grantedOn: 'Day it was granted', lastDay: 'Last day it holds', noLastDay: 'It has no last day', noLastDayHint: 'Then it does not end by itself.',
  /** What will happen. `reopens`: the first day on which the exception does not hold. */
  willAll: (until: string, reopens: string): string => `This will read "Under an exception until ${until}". On ${reopens} the question is open again.`,
  willAllLater: (until: string): string => `This will read "Under an exception until ${until}". After that day the question counts as open once it is due.`,
  willAllNoDay: 'This will read "Under an exception, with no last day". An Owner or Admin can end it.',
  willPart: 'The question stays open, and the exception is shown beside it.',
  willPartLater: 'The question counts as open once it is due, and the exception is shown beside it.',
  /** On the question page: the line that opens the boxes, and the boxes' heading. */
  open: 'A body with the authority granted an exception', remove: 'Remove the exception',
  heading: 'The exception', headingWaiver: 'The waiver',
  letter: 'Letter or minute (optional)', noLetter: 'No letter linked',
  letterHint: 'Choose it from the evidence of this answer. Without it, the exception is listed as "To confirm".',
  noRecords: 'Without a letter or minute, the exception is listed as "To confirm". To link one, add it under "Evidence" below, then choose it here.',
});

/** What the checks of the boxes say, keyed by the box. */
export const EXCEPTION_CHECKS = Object.freeze({
  body: 'Write which body granted it.',
  coverage: 'Write what it covers.',
  covers: 'Choose whether it covers everything that is still missing.',
  grantedOn: 'Enter the day it was granted.',
  grantedOnLater: 'This day is in the future. Enter the day it was granted.',
  lastDayOrNone: 'Enter the last day, or choose "It has no last day".',
  lastDayPast: 'The last day has passed. Enter a later day.',
  tooLong: TOO_LONG,
});
