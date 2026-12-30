/** The words of a mitigation that waits on somebody outside the team, and of a second person's confirmation that it was done (S-15). */

/** Beside a box, and the server's 422 for it. */
export const ACTION_FIELDS_COPY = Object.freeze({
  heldBy: 'Enter who has to act, as a role or the name of a body.',
  askedOn: 'Enter the day they were asked as a date, or leave the boxes empty.',
  askedOnLater: 'This day is in the future. Enter the day they were asked.',
} as const);

/** What a refused confirmation says. */
export const ACTION_REFUSALS = Object.freeze({
  own: 'This mitigation was assigned to you, or you marked it as done. Somebody else has to confirm it.',
  notDone: 'Only a mitigation that is marked as done can be confirmed.',
  already: 'Somebody has confirmed this mitigation already.',
} as const);
