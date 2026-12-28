'use client';

import { useState } from 'react';
import { signOut } from 'next-auth/react';
import { announceDraftRemoved } from '@/lib/client/draftEvents';
import { openDraftStore } from '@/lib/client/drafts';
import { heldStorage } from '@/lib/client/heldStorage';
import { Button } from '@/components/ui/Button';
import { StatusRegion } from '@/components/ui/StatusRegion';
import { SIGN_OUT_EVERYWHERE_COPY } from '@/lib/account/copy';
import { clearLastProjects } from '@/lib/client/lastProject';

const NOT_DONE = SIGN_OUT_EVERYWHERE_COPY.notDone;

export type SignOutEverywhereState = { kind: 'idle' } | { kind: 'sending' } | { kind: 'done' } | { kind: 'error'; message: string };

/**
 * Ends every session of the account (`DELETE /api/users/me/sessions`, which raises its `sessionEpoch`), then signs this
 * browser out as well (FR-ACC-07). A 401 means only that this session had ended (its own 7-day limit, say) while the
 * other sessions may live, so it is not reported as done: this browser is signed out without leaving the page, and the
 * page says to sign in again and repeat. Any other failure leaves the other sessions open and says so, and signs
 * nothing out. Before each sign-out it makes, `purge` clears this account's drafts from this device (NFR-PRIV-06): the
 * other sessions end, and this browser's reason text must not outlive its session.
 */
const NOT_EVERYWHERE = SIGN_OUT_EVERYWHERE_COPY.signedOutHere;

export async function signOutEverywhere(
  fetchImpl: typeof fetch,
  signOutImpl: (o: { callbackUrl?: string; redirect?: boolean }) => Promise<unknown>,
  purge?: () => void,
): Promise<SignOutEverywhereState> {
  let res: Response;
  try {
    res = await fetchImpl('/api/users/me/sessions', { method: 'DELETE' });
  } catch {
    // fetch rejects only when no answer came back.
    return { kind: 'error', message: NOT_DONE };
  }
  if (res.status === 401) {
    purge?.();
    await signOutImpl({ redirect: false });
    return { kind: 'error', message: NOT_EVERYWHERE };
  }
  if (!res.ok) return { kind: 'error', message: NOT_DONE };
  purge?.();
  await signOutImpl({ callbackUrl: '/login' });
  return { kind: 'done' };
}

/** S-21's **Sign out everywhere** (W-12). */
export function SignOutEverywhere({ userId }: { userId: string }) {
  const [state, setState] = useState<SignOutEverywhereState>({ kind: 'idle' });
  async function onClick() {
    setState({ kind: 'sending' });
    setState(await signOutEverywhere(fetch, async (o) => {
      try {
        if (o.redirect === false) await signOut({ redirect: false });
        else await signOut({ callbackUrl: o.callbackUrl });
      } catch {
        // The sessions have already ended on the server; a plain navigation finishes this browser's sign-out.
        if (o.callbackUrl) window.location.assign(o.callbackUrl);
      }
    }, () => {
      openDraftStore(heldStorage())?.purgeAccount(userId);
      clearLastProjects(userId);
      announceDraftRemoved();
    }));
  }
  return (
    <>
      <Button variant="secondary" onClick={onClick} disabled={state.kind === 'sending'}>{SIGN_OUT_EVERYWHERE_COPY.button}</Button>
      <p style={{ margin: 'var(--space-2) 0 0' }}>{SIGN_OUT_EVERYWHERE_COPY.explains}</p>
      <StatusRegion message={state.kind === 'error' ? state.message : null} politeness="assertive" tone="error" />
    </>
  );
}
