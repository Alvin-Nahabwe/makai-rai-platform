/** The words of a finding that somebody outside the team reported (S-14's form and S-15). */

/** Beside a box, and the server's 422 for it. */
export const REPORT_FIELDS_COPY = Object.freeze({
  reportedBy: 'Enter who reported it, as a role.',
  reportedOn: 'Enter the day it reached you as a date, or leave the boxes empty.',
  reportedOnLater: 'This day is in the future. Enter the day it reached you.',
} as const);

/** The boxes of the form that raises a finding. */
export const REPORT_FORM_COPY = Object.freeze({
  outside: 'Somebody outside the team reported this',
  by: 'Who reported it (required)',
  byHint: "Give a role, for example a nurse at the clinic. Never write a person's name or a patient's details, here or in the description.",
  how: 'How it reached you (optional)',
  howHint: 'For example, by phone or at a meeting. Never a name.',
  on: 'Day it reached you (optional)',
} as const);

/** What the page of the finding says. */
export const REPORT_CARD_COPY = Object.freeze({
  /** On its row of the findings list. */
  onRow: 'Reported from outside the team',
  by: 'Reported from outside the team by:',
  byErased: 'somebody whose role was erased',
  how: 'How it reached the team:',
  howErased: 'text erased',
  on: (day: string): string => `Day it reached the team: ${day}`,
} as const);
