/** The words of an answer's parts where a screen reads them back (the history, the reader's card, a conflict). */
export const PART_ROWS_COPY = Object.freeze({
  /** An empty part, in the words that a document prints for one (`NOT_RECORDED`, lib/documents/copy.ts, which a page does not load). */
  notRecorded: 'Not recorded',
  /** The one row for texts that were erased together. */
  texts: 'Texts in these parts',
  /** The ticks of a list and the main reason, which are no parts of the answer but stand beside them. */
  ticked: 'Ticked',
  noTicks: 'Nothing',
  mainReason: 'Main reason',
  /** What the words at hand do not name: a choice, or parts whose question here does not have them. */
  others: 'Other parts of this answer',
  unreadable: 'Cannot be shown here',
  /** On a row of the conflict view whose two sides are not the same. */
  differs: 'Different',
});
