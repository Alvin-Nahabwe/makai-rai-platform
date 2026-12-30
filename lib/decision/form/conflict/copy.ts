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
