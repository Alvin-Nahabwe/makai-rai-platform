'use client';

import { useEffect } from 'react';

/**
 * S-14's "Accept the risk" lands on S-15's `#f-close` section (findings release Task 7, fix round 3): on that arrival, focus
 * moves to the accept form's first field, so a keyboard or screen-reader user starts in the form and not at the top of the
 * page. Any other arrival leaves focus alone.
 */
export function FocusAcceptOnArrival(): null {
  useEffect(() => {
    if (window.location.hash !== '#f-close') return;
    document.querySelector<HTMLElement>('[aria-labelledby="f-close"] form select, [aria-labelledby="f-close"] form input, [aria-labelledby="f-close"] form textarea')?.focus();
  }, []);
  return null;
}
