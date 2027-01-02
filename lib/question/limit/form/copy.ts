/** The words of the form that records that a question cannot be answered any more, and of the one that ends the record (components/question/LimitForm.tsx). */
export const LIMIT_FORM_COPY = Object.freeze({
  heading: 'Record that this cannot be found out', headingChange: 'Change this record', headingEnd: 'End this record',
  lead: 'Use this when nobody can find it out any more. Your documents will say so. Your answer stays as it is, and open findings stay open.',
  leavesOpen: 'What does your team not know because of this?', leavesOpenHint: 'For example, how the images were labelled.',
  reason: 'Why can nobody find it out?', reasonHint: 'For example, the hospital that made them has closed.',
  lookAgainOn: 'Day to check again', lookAgainHint: 'On this day your team checks whether this is still so.',
  goOn: 'People rely on this system. What will you do with it?',
  goOnChoices: Object.freeze({ gap_stated: 'Keep using it, and say in the documents that this is not known', replace: 'Replace it', retire: 'Stop using it' }),
  endWhy: 'Why does it end?', endWhyHint: 'For example, the records were found.',
  endLead: 'The record stays in the history. Your documents no longer say that this cannot be found out.',
  submit: 'Record this', submitChange: 'Save the change', end: 'End this record', cancel: 'Cancel',
  goOnMissing: 'Choose what you will do with the system.',
  saved: 'Saved. It is recorded that this cannot be found out.', ended: 'Saved. The record has ended.',
  changed: 'Not saved. This question changed while you were writing. The page now shows how things stand, and your text is still here. Check the page, then save again or cancel.',
  saving: 'Saving...', slow: 'Still saving. No reply yet. What you typed is still in the form.',
});
