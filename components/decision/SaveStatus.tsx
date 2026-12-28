import type { ReactElement } from 'react';
import { DECISION_FORM_COPY } from '@/lib/decision/form/copy';
import { DECISION_OUTCOME_COPY } from '@/lib/decision/outcome/copy';
import type { SaveMessageId, SaveStatus as SaveStatusValue } from '@/lib/question/saveOutcome';
import type { UtcInstant } from '@/types/record';

/** UX-26's line for a browser that cannot keep drafts (private windows, blocked or full storage), and for one whose copy was deleted. */
const notKeptLine = (gone: boolean): string => (gone ? DECISION_FORM_COPY.draftGone : DECISION_FORM_COPY.noStorage);

/**
 * The lines that say the text is kept in this browser, as they read when it can keep nothing: M-02 without its sentence
 * about the copy; M-08 in the gate lines' shape, which says to copy the text first and so, like the gate, is not followed
 * by the no-storage line ("Save before you leave this page" cannot be done once signed out); a question that does not
 * apply takes no save either, so the server's own sentence is followed by the same advice. Every other line reads the same
 * with or without storage.
 */
const WITHOUT_STORAGE: Partial<Record<SaveMessageId, (text: string) => string>> = {
  'M-02': () => DECISION_OUTCOME_COPY.save.slowNoStorage,
  'M-08': () => DECISION_OUTCOME_COPY.save.signedOutNoStorage,
  DOES_NOT_APPLY: (text) => `${text} ${DECISION_OUTCOME_COPY.save.copyFirst}`,
};

/**
 * `draftGone`: with `storageUnavailable`, the copy was kept and has been deleted, in another tab or by a sign-out that was refused.
 * `outOfDate`: the summary says that this page takes no save and to copy the text first, so the line "Save before you leave" stays away.
 */
export type SaveStatusProps = { status: SaveStatusValue | null; draftSavedAt: UtcInstant | null; storageUnavailable: boolean; draftGone?: boolean; outOfDate?: boolean };

/**
 * The save status line beside Save (UX-25, NFR-A11Y-03): one `role="status"` element for M-01 to M-04 and one
 * `role="alert"` element for every failure, both in the first markup and empty until there is something to say,
 * so the first change is announced (a live region added with its text is often not read). Only the region of the
 * current message holds text, so each message is announced once. When the browser cannot keep drafts, a line that would
 * say the text is kept reads its no-storage form, and a failure's announcement carries the no-storage sentence too. The
 * no-storage line is plain text beside them. The unsaved line is announced once: it
 * sits in a polite, atomic live span that is always in the markup and holds only the sentence, so the span is there before
 * the line appears and its words, the same on every key, change once. No `role` on it: `role="status"` stays one element
 * (e2e/helpers/session.ts `saveStatus`). The sentence carries no time today, so there is no time span beside it.
 */
/** Whether the unsaved line shows: the field holds text not saved, kept in this browser (alone, or after "Saved" typed past). */
export function unsavedShown({ status, draftSavedAt, storageUnavailable }: SaveStatusProps): boolean {
  return !storageUnavailable && draftSavedAt !== null && (status === null || status.id === 'M-03' || status.id === 'M-04');
}

export function SaveStatus({ status, draftSavedAt, storageUnavailable, draftGone = false, outOfDate = false }: SaveStatusProps): ReactElement {
  const text = status === null ? '' : (storageUnavailable ? WITHOUT_STORAGE[status.id]?.(status.text) ?? status.text : status.text);
  const polite = status !== null && status.live === 'polite' ? text : '';
  // When the browser refused the draft, a failure's announcement says so too. Not on a gate (GATE) or a sign-out
  // (M-08): there the person cannot save until they pass it, so "Save before you leave this page" would be wrong, and
  // their line already says the browser cannot keep the text. The same holds on a question that does not apply.
  const noStorage = storageUnavailable && status?.id !== 'GATE' && status?.id !== 'M-08' && status?.id !== 'DOES_NOT_APPLY';
  const assertive = status !== null && status.live === 'assertive' ? `${text}${noStorage ? ` ${notKeptLine(draftGone)}` : ''}` : '';
  return (
    <div className="save-status">
      <p role="status" data-message-id={polite === '' ? undefined : status?.id}>{polite}</p>
      <p role="alert" data-message-id={assertive === '' ? undefined : status?.id}>{assertive}</p>
      {storageUnavailable && !outOfDate && assertive === '' ? <p className="text-muted">{notKeptLine(draftGone)}</p> : null}
      {/* The unsaved line also follows "Saved" when the person typed past the save: the field then holds newer text than
          the one saved, and it is in this browser only. */}
      {/* SC 2.4.11: on a wide screen the save bar can be pinned to the screen's foot, where the whole sentence
          (three lines) grew it over the focused field. There the live span is clipped, not removed, so a screen reader still
          reads the whole sentence once, and the eye sees its first sentence only, beside it; the rest follows the bar in
          the card (DecisionForm), seen when the bar is back in its place. On a phone the live span shows as before. */}
      <p className="text-muted save-status__unsaved">
        <span aria-live="polite" aria-atomic="true" className="save-status__unsaved-live">
          {unsavedShown({ status, draftSavedAt, storageUnavailable }) ? DECISION_FORM_COPY.unsaved : ''}
        </span>
        {unsavedShown({ status, draftSavedAt, storageUnavailable }) ? <span className="save-status__unsaved-short" aria-hidden="true">{DECISION_FORM_COPY.unsavedShort}</span> : null}
      </p>
    </div>
  );
}
