/** The words of an answer's parts where a screen reads them back (the history, the reader's card, a conflict). */
export const PART_ROWS_COPY = Object.freeze({
  /** An empty part, in the words that a document prints for one (`NOT_RECORDED`, lib/documents/copy.ts, which a page does not load). */
  notRecorded: 'Not recorded',
  /** The one row for texts that were erased together. */
  texts: 'Texts in these parts',
  /** On a row of the conflict view whose two sides are not the same. */
  differs: 'Different',
});
