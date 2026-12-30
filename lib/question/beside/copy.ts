/** What is recorded about a question beside its answer, as every reader of its page sees it (components/question/BesideAnswer.tsx). */
export const BESIDE_COPY = Object.freeze({
  heading: 'Decided about the open finding',
  finding: 'Open the finding',
  limitHeading: 'This cannot be found out',
  limit: (day: string): string => `Recorded on ${day}. Documents print it as a limit beside the answer.`,
});
