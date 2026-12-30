/**
 * What a "Save all" line says before "This browser no longer keeps your answer." (STAGE_LIST_COPY.notKept) when its own words speak
 * of the kept answer or of a next step with it (`rowResult`, lib/question/saveAll.ts). Apart from lib/question/list/copy.ts,
 * which the question page loads too: only the stage page has "Save all".
 */
export const SAVE_ALL_NOT_KEPT_COPY = Object.freeze({
  unconfirmed: 'We could not confirm that this was saved.',
  // "This time": the answer may have been saved since, on its own page, which also takes it out of this browser.
  signedOut: 'Not saved this time. You have been signed out.',
  notSaved: 'Not saved this time.',
});

/**
 * On a row whose draft was typed before the questions changed, after "Save all". "This time": an earlier Save whose reply
 * was lost may have reached the server.
 */
export const SAVE_ALL_OPEN_FIRST = 'Not saved this time. The questions may have changed after you wrote this. Open the question, check your answer and save it there.';

/** On a row whose answer meets a decision about its question, or carries an exception, that needs a box this list does not have. */
export const SAVE_ALL_BOXES_FIRST = 'Not saved this time. This answer has another box to fill in, on its own page. Open the question, check your answer and save it there.';
