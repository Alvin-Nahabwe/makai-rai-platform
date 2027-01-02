import { discardedLine } from '@/lib/decision/form/page/copy';

/** The words of the view of the two versions (components/decision/ConflictView.tsx), which load with it. */
export const CONFLICT_VIEW_COPY = Object.freeze({
  saved: (versionNumber: number): string => `Saved version (${versionNumber})`,
  mine: 'Your version (not saved)',
  status: 'Status',
  reason: 'Reason',
  decidedBy: 'Decided by',
  evidence: 'Evidence',
  also: 'Also attached',
  none: 'None',
  erased: 'Text erased',
  withdrawn: (label: string): string => `Withdrawn: ${label}`,
  /** "Your version" with no decider chosen yet (a first decision's draft): never "Decided by: , date". */
  notChosen: 'not chosen yet',
  saveMine: 'Save my version',
  discardMine: 'Discard my version',
  /** The in-place confirm of Discard; its consequence is `discardConsequence`. */
  discardObject: 'Discard your version?',
});

/** An exception as one row of the view: what the unsaved version holds, and what is known of the saved one's. */
export const CONFLICT_EXCEPTION_COPY = Object.freeze({
  waiver: 'The waiver', exception: 'The exception',
  body: 'Granted by', coverage: 'Covers', covers: 'Everything that is still missing', granted: (day: string): string => `Granted on ${day}`, noGranted: 'Granted on',
  lastDay: 'Last day', noLastDay: 'It has no last day', reference: 'Reference', letter: 'Letter or minute', linked: 'linked', notLinked: 'none linked',
  empty: 'not filled in',
  /** The saved version of an answer that a body waived always has one. */
  inHistory: 'Recorded with this version. The history shows it.',
  notKnown: 'This page does not show whether this version has one. The history does.',
});

/**
 * The Discard confirm's consequence: what goes, "from this page" where
 * the browser cannot keep drafts; the uploads that stop, when any run (Discard stops every one); then that it cannot be
 * undone and that the saved version stays.
 */
export function discardConsequence(s: { storageUnavailable: boolean; uploading: number }): string {
  return [
    discardedLine(s.storageUnavailable),
    ...(s.uploading === 0 ? [] : [s.uploading === 1 ? 'The file still uploading stops.' : 'The files still uploading stop.']),
    'This cannot be undone. The saved version stays as it is.',
  ].join(' ');
}
