/**
 * What a "Save all" line says before "This browser no longer keeps your answer." (STAGE_LIST_COPY.notKept) when its own words speak
 * of the kept answer or of a next step with it (`rowResult`, lib/question/saveAll.ts). Apart from lib/question/list/copy.ts,
 * which the question page loads too: only the stage page has "Save all".
 */
export const SAVE_ALL_NOT_KEPT_COPY = Object.freeze({
  unconfirmed: 'We could not confirm that this was saved.',
  signedOut: 'Not saved. You have been signed out.',
  notSaved: 'Not saved.',
});
