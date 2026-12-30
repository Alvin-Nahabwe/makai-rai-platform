/** The words of the form that records that a question cannot be answered any more, and of the one that ends the record (components/question/LimitForm.tsx). */
export const LIMIT_FORM_COPY = Object.freeze({
  heading: 'Record that this cannot be found out', headingChange: 'Change this record', headingEnd: 'End this record',
  lead: 'Use this when nobody can find it out any more. Your documents print it as a limit beside the answer. It changes no answer and closes no finding.',
  leavesOpen: 'What stays open because of this?', leavesOpenHint: 'For example, nobody knows how the images were labelled.',
  reason: 'Why can it not be found out?', reasonHint: 'For example, the hospital that made the images has closed.',
  lookAgainOn: 'Day to check again', lookAgainHint: 'On this day your team checks whether this is still so.',
  goOn: 'People rely on this system. What happens now?',
  goOnChoices: Object.freeze({ gap_stated: 'We go on, and say that this is not known', replace: 'We replace the system', retire: 'We stop using it' }),
  endWhy: 'Why does it end?', endWhyHint: 'For example, the records were found.',
  endLead: 'The record stays in the history. Your documents stop printing this limit.',
  submit: 'Record this', submitChange: 'Save the change', end: 'End this record', cancel: 'Cancel',
  goOnMissing: 'Choose what happens now.',
  saved: 'Saved. It is recorded that this cannot be found out.', ended: 'Saved. The record has ended.',
  changed: 'Not saved. This question changed while you were writing. The page now shows how things stand, and your text is still here. Read it, then save again or cancel.',
  saving: 'Saving...', slow: 'Still saving. No reply yet. What you typed is still in the form.',
});
