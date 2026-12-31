/** The words of a mitigation that depends on somebody outside the team, and of a second person's confirmation that it was done (S-15). */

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
  notOffered: 'The questions in use now do not ask for this. Reload the page.',
} as const);

/** The boxes of the mitigation form. */
export const ACTION_FORM_COPY = Object.freeze({
  depends: 'This depends on somebody outside the team',
  heldBy: 'Who has to act (required)',
  heldByHint: "Give a role or the name of a body, for example the ethics committee. Never write a person's name.",
  askedOn: 'Day they were asked (optional)',
} as const);

/** What the card of a mitigation says. */
export const ACTION_CARD_COPY = Object.freeze({
  depends: 'Depends on:',
  dependsErased: 'somebody outside the team, whose role was erased',
  /** In a draft: the box is ticked and nothing is typed yet. */
  dependsUnnamed: 'somebody outside the team, not named yet',
  /** Of one of two versions, beside another that depends on somebody. */
  dependsOnNobody: 'Depends on nobody outside the team.',
  /** After either, of the person's own version where they had not touched it. */
  asNewer: 'This is taken from the newer version.',
  asked: (day: string): string => `, asked on ${day}`,
  notConfirmed: 'Not confirmed by a second person.',
  confirmedBy: 'Confirmed by',
  confirmedOn: (day: string): string => `, on ${day}.`,
  lookedAt: 'They looked at',
  anotherRecord: 'another record of this project',
} as const);

/** The form in which a second person confirms that a mitigation was done. */
export const ACTION_CONFIRM_COPY = Object.freeze({
  open: 'Confirm that this was done',
  lead: 'Confirm only what you have checked yourself. Your name, your role and the day appear with this mitigation. The finding stays as it is.',
  record: 'What you looked at (optional)', noRecord: 'No record',
  submit: 'Confirm', cancel: 'Cancel',
  saved: 'Saved. You confirmed this mitigation.',
  moved: 'Not saved. Somebody changed this mitigation meanwhile. The page now shows the new version. Read it, then confirm it or cancel.',
} as const);
