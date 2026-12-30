/** The words about a decision that stands while the question is answered again: an accepted risk or an exception (components/decision/AnswerBoxes.tsx). */
export const STANDING_COPY = Object.freeze({
  accepted: (until: string): string => `This problem is accepted as a risk until ${until}.`,
  exception: (until: string | null): string => (until === null ? 'An exception is recorded for this question. It has no last day.' : `An exception is recorded for this question until ${until}.`),
  recorded: (by: string, on: string): string => `Recorded by ${by} on ${on}.`,
  why: 'Why it was accepted:', coverage: 'What it covers:', erased: 'The text was erased.',
  legend: Object.freeze({ worse: 'Is it worse than what was accepted? (required)', covers: 'Does the exception cover everything that is still missing? (required)' }),
  yes: 'Yes', no: 'No', notSure: 'Not sure',
  /** What the check says when no reply is chosen. */
  missing: Object.freeze({ worse: 'Choose whether the problem is worse than what was accepted.', covers: 'Choose whether the exception covers everything that is still missing.' }),
});
