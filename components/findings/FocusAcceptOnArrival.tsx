'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/**
 * S-14's "Accept the risk" lands on S-15's `#f-close` section (findings release Task 7, fix round 3): on that arrival, focus
 * moves to the accept form's first field, so a keyboard or screen-reader user starts in the form and not at the top of the
 * page. Any other arrival leaves focus alone.
 *
 * Once honoured, the hash leaves the address (Task 13a, R3-1), as FormRequestLine takes its opener out: this component
 * mounts again whenever the finding turns open (after a reopen), and with `#f-close` still in the address it would take
 * focus from the "Reopened." status line. `router.replace` (no scroll), because Next's router keeps its own copy of the
 * address and puts it back on `router.refresh()`, which `history.replaceState` alone does not change.
 */
export function FocusAcceptOnArrival(): null {
  const router = useRouter();
  useEffect(() => {
    if (window.location.hash !== '#f-close') return;
    document.querySelector<HTMLElement>('[aria-labelledby="f-close"] form select, [aria-labelledby="f-close"] form input, [aria-labelledby="f-close"] form textarea')?.focus();
    router.replace(`${window.location.pathname}${window.location.search}`, { scroll: false });
  }, [router]);   // Next's router is one instance for the page, so this runs once per mount
  return null;
}
