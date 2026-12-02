'use client';

import { useEffect } from 'react';

/** The query key S-14's "Accept the risk" link opens S-15 with (`?accept=1#f-close`). */
const ACCEPT_OPENER = 'accept';

/**
 * S-14's "Accept the risk" opens S-15 at `?accept=1#f-close` (findings release Task 7, fix round 3; ruling T13-R2): on that
 * arrival, focus moves to the accept form's first field, so a keyboard or screen-reader user starts in the form and not at the
 * top of the page. The hash scrolls to the section; the query is what marks the arrival. Any other arrival leaves focus alone.
 *
 * Why a query and not the hash alone (T13-R2, reproduced on the production build): after a full page load at a hash, Next
 * 16.4.6 keeps that first address, hash included, as the cached address of the route it loaded, for the cache's stale time. With
 * the bare path's entry holding `#f-close`, a later client navigation to the bare S-15 path (back to S-14, then the finding's
 * title) pushed `#f-close` again, and the arrival fired a second time. The query is part of the cache's key, so a full load at
 * the opener leaves the bare path's entry clean, and only the opener's own address carries the hash.
 *
 * An arrival is acted on once (R3-1): a finding that turns open later, after a reopen, is not an arrival, and focus then
 * belongs to the "Reopened." status line. The component is always mounted, whatever the finding's state, so it keeps its place
 * through the page's refreshes and its effect runs once per page visit; it reads `acceptFormShown` on that run only. The opener
 * and the hash leave the address, whether or not there was a form to focus.
 *
 * They are taken out with `history.replaceState(null, ...)`, which Next's router follows (it patches the method and sets its
 * own copy of the address from the one passed in); `router.replace` cannot (see above). The state passed is `null` on purpose:
 * the entry's own state carries Next's marker, and with it the patched method skips the router. The call waits one task: on a
 * full page load this effect runs before the router's own effect has patched the method, and a call made then would change the
 * address bar but not the router's copy, which the next refresh writes back.
 */
export function FocusAcceptOnArrival({ acceptFormShown }: { acceptFormShown: boolean }): null {
  useEffect(() => {
    const search = new URLSearchParams(window.location.search);
    if (!search.has(ACCEPT_OPENER)) return;
    if (acceptFormShown) {
      document.querySelector<HTMLElement>('[aria-labelledby="f-close"] form select, [aria-labelledby="f-close"] form input, [aria-labelledby="f-close"] form textarea')?.focus();
    }
    search.delete(ACCEPT_OPENER);
    const rest = search.toString();
    const timer = window.setTimeout(() => {
      window.history.replaceState(null, '', `${window.location.pathname}${rest === '' ? '' : `?${rest}`}`);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps -- the arrival only: a form that shows later takes no focus
  return null;
}
