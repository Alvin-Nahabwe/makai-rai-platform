'use client';

import { useEffect } from 'react';

/**
 * S-14's "Accept the risk" lands on S-15's `#f-close` section (findings release Task 7, fix round 3): on that arrival, focus
 * moves to the accept form's first field, so a keyboard or screen-reader user starts in the form and not at the top of the
 * page. Any other arrival leaves focus alone.
 *
 * An arrival is acted on once (R3-1): a finding that turns open later, after a reopen, is not an arrival, and focus then
 * belongs to the "Reopened." status line. Two things keep it to once. The component is always mounted, whatever the
 * finding's state, so it keeps its place through the page's refreshes and its effect runs once per page visit; it reads
 * `acceptFormShown` on that run only. And the hash leaves the address, whether or not there was a form to focus, so a
 * component mounted later would have nothing to act on.
 *
 * The hash is taken out with `history.replaceState(null, ...)`, which Next's router follows (it patches the method and sets
 * its own copy of the address from the one passed in). `router.replace` cannot do it after a full page load at the hash:
 * Next 16.4.6 keeps that first address, hash included, as the route's cached address and adds the new hash to it on any
 * later navigation to the same path, so a replace to the bare path wrote `#f-close` back (production builds only; the dev
 * server does not reuse that entry). The state passed is `null` on purpose: the entry's own state carries Next's marker,
 * and with it the patched method skips the router.
 *
 * The call waits one task. On a full page load this effect runs before the router's own effect has patched the method, and
 * a call made then would change the address bar but not the router's copy, which the next refresh writes back.
 */
export function FocusAcceptOnArrival({ acceptFormShown }: { acceptFormShown: boolean }): null {
  useEffect(() => {
    if (window.location.hash !== '#f-close') return;
    if (acceptFormShown) {
      document.querySelector<HTMLElement>('[aria-labelledby="f-close"] form select, [aria-labelledby="f-close"] form input, [aria-labelledby="f-close"] form textarea')?.focus();
    }
    const timer = window.setTimeout(() => {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps -- the arrival only: a form that shows later takes no focus
  return null;
}
