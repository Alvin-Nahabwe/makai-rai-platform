/** What is recorded about a question beside its answer, as every reader of its page sees it (components/question/BesideAnswer.tsx). */
export const BESIDE_COPY = Object.freeze({
  heading: 'What was decided about the finding',
  finding: 'Open the finding',
  /** Under an answer whose reason is that the system will not be used beyond the study. */
  systemInUse: 'The project form says that the system is in use.',
  sayInReason: 'If that is only within the study, say so in the reason.',
  limitHeading: 'This cannot be found out',
  limit: (day: string): string => `Recorded on ${day}. Your documents say so.`,
});
