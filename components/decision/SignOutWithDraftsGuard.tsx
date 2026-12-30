'use client';

import { useEffect, useRef, useState, type MouseEvent, type ReactElement, type ReactNode } from 'react';
import { loadSignOutClearingDrafts, type LoadSignOut, type SignOutPhase } from '@/lib/client/signOutPress';
import { Button } from '@/components/ui/Button';
import '@/components/ui/buttonStyles';
import { announceDraftRemoved } from '@/lib/client/draftEvents';
import { countAccountDrafts, sweepAccountDrafts } from '@/lib/client/draftKeys';
import { DRAFTS_COPY } from '@/lib/decision/drafts/copy';
import { clearLastProjects } from '@/lib/client/lastProject';

export type SignOutWithDraftsGuardProps = {
  userId: string;
  children: ReactNode;
  /** Hears `working` when Delete them and sign out starts and `stillSignedIn` when the sign-out is refused (the rail's status line speaks it). */
  onPhase: (phase: SignOutPhase) => void;
};

/**
 * Deletes this account's drafts and last-project keys, then signs out. True when the sign-out went on (the browser is
 * leaving); false when it was refused (its code did not load, or signOutClearingDrafts rejected: no navigation, still signed
 * in), reported to `onPhase` as `stillSignedIn`. The drafts are already gone by then (M-41), so they never wait on a load.
 */
export async function deleteDraftsAndSignOut(userId: string, onPhase: (phase: SignOutPhase) => void, load: LoadSignOut = loadSignOutClearingDrafts): Promise<boolean> {
  onPhase('working');
  sweepAccountDrafts(userId);
  // The sign-out can be refused, and the page then stays: nothing on it may go on saying that the text is kept.
  announceDraftRemoved();
  clearLastProjects(userId);
  try {
    await (await load()).signOutClearingDrafts(userId, '/login');
    return true;
  } catch (err: unknown) {
    console.warn('drafts guard: a sign-out press was rejected', err instanceof Error ? err.name : typeof err);
    // Again: text typed since, before the sign-out removed the drafts once more, went too.
    announceDraftRemoved();
    onPhase('stillSignedIn');
    return false;
  }
}

/** M-41 (SRS 7.5.7), without its two bracketed actions, which are the buttons below it. */
export const m41 = (n: number): string => DRAFTS_COPY.signOut.warning(n);

/**
 * The guard around the sidebar's Sign out button (M-41, UX-26, NFR-PRIV-06, FR-DEC-06). A press is caught before the
 * button's own handler runs: when this device holds drafts of this account, M-41 shows instead, with **Go to them**
 * (S-21's drafts list) and **Delete them and sign out**, which deletes this account's drafts and then signs out. With
 * no draft, or no storage to read, the press goes through to the button unchanged.
 *
 * The sign-outs a person starts purge this account's drafts: this guard, account deletion, sign out everywhere, the S-05
 * sign out and the S-04 sign outs (NFR-PRIV-06). Change password keeps them, as the session continues. An idle sign-out
 * runs no client code, so it keeps them, and another account's sign-in on this browser removes them.
 */
export function SignOutWithDraftsGuard({ userId, children, onPhase }: SignOutWithDraftsGuardProps): ReactElement {
  const [count, setCount] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  // An alert dialog takes focus when it opens, so a keyboard or screen-reader user is at the warning, not behind it.
  const warning = useRef<HTMLDivElement | null>(null);
  const guarded = useRef<HTMLSpanElement | null>(null);
  useEffect(() => { if (count !== null) warning.current?.focus(); }, [count]);

  /** The warning goes and the page stays. A focus that would be lost with it returns to the button that opened it; one that the person has moved elsewhere, as to a text they type, stays. */
  function close(): void {
    const at = document.activeElement;
    const lost = at === null || at === document.body || warning.current?.contains(at) === true;
    setCount(null);
    if (lost) guarded.current?.querySelector('button')?.focus();
  }

  function onClickCapture(e: MouseEvent<HTMLSpanElement>): void {
    const n = countAccountDrafts(userId);
    if (n === 0) return;
    e.preventDefault();
    e.stopPropagation();
    setCount(n);
  }

  async function deleteAndSignOut(): Promise<void> {
    setBusy(true);
    // Not signed out: no navigation. The drafts are already gone, so the warning closes
    // and the rail's status line says the person is still signed in.
    if (!(await deleteDraftsAndSignOut(userId, onPhase))) {
      setBusy(false);
      close();
    }
  }

  return (
    <>
      <span ref={guarded} onClickCapture={onClickCapture} style={{ display: 'contents' }}>{children}</span>
      {count !== null ? (
        // The guard sits in the sidebar's narrow footer; the warning is laid out over the page, beside the sidebar, so its
        // text and its three buttons have room (seen live: inside the footer they were clipped).
        <div
          role="alertdialog" aria-labelledby="sign-out-drafts-text" className="card" data-sign-out-drafts tabIndex={-1} ref={warning}
          style={{ position: 'fixed', insetInlineStart: '1rem', insetBlockEnd: '1rem', zIndex: 1000, width: 'min(32rem, calc(100vw - 2rem))', boxShadow: '0 4px 24px rgb(0 0 0 / 0.35)' }}
        >
          <p id="sign-out-drafts-text">{m41(count)}</p>
          <div className="form-actions">
            {/* A plain link to S-21: this is not a navigation to prefetch. */}
            <a className="ui-button ui-button--secondary" href="/account#drafts-on-this-device" onClick={() => setCount(null)}>{DRAFTS_COPY.signOut.goToThem}</a>
            {/* Busy, not disabled: the press keeps its focus while the drafts are purged and the sign-out runs (kit Button). */}
            <Button variant="primary" busy={busy} onClick={() => { void deleteAndSignOut(); }}>{DRAFTS_COPY.signOut.deleteAndSignOut}</Button>
            <Button variant="secondary" onClick={close}>{DRAFTS_COPY.signOut.cancel}</Button>
          </div>
        </div>
      ) : null}
    </>
  );
}
