/** The words of the buttons that open the forms of a decision, and of what is said when one is loading or saved. The page loads these; the forms' own words come with the forms. */
export const DECIDE_OPEN_COPY = Object.freeze({
  /** The buttons, by the form they open. */
  open: Object.freeze({
    accepted: 'Accept as a risk', again: 'Accept it again', not_examining: 'Go on without examining it', no_longer_applies: 'Record that it no longer applies, or was listed by mistake',
    exception: 'Record an exception', end: 'End this decision',
  }),
  /** What a button acts on, after its words, for a screen reader. */
  about: (what: string): string => `: ${what}`,
  loading: 'The form is loading.',
  notLoaded: (button: string): string => `The form did not load. Check your connection, then select ${button} again.`,
  saved: Object.freeze({
    accepted: 'Saved. The risk is accepted.', not_examining: 'Saved. The decision not to examine is recorded.', no_longer_applies: 'Saved. This is off your list of open findings.',
    exception: 'Saved. The exception is recorded.', end: 'Saved. The decision has ended.',
  }),
  /** After a problem was taken off whose last check is not finished. */
  savedComesBack: 'Saved. The problem is off your list. The question itself stays on it, because its check is not finished or gave no clear result.',
});
