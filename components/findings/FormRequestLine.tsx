'use client';

import { useEffect, useRef, useState, type ReactElement } from 'react';
import { useRouter } from 'next/navigation';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import type { FormRefusal } from '@/lib/findings/formRequest';

const A = FINDINGS_COPY.areas;

/**
 * S-15's opener in the address, once acted on (findings release Task 7: fix round 1 sfh C1, fix round 2 N1). Always mounted in
 * the mitigations section, so it keeps its place across the page's own refreshes:
 * - a refused opener is said in one status line, the control it named as text in <bdi> (it is whatever the address held), and
 *   the line takes focus on arrival, so a keyboard or screen-reader user hears why nothing opened. The line is kept from the
 *   first render (`useState`), so it stays while the person works, and never appears later;
 * - any opener is then taken out of the address with `router.replace` (no scroll), so a later refresh (after a save that closes
 *   the finding) or a reload has no opener to refuse: Next's router keeps its own copy of the address, which
 *   `router.refresh()` writes back. `history.replaceState` changes that copy only when passed a state without Next's marker
 *   (FocusAcceptOnArrival passes `null` for that reason); this line keeps `router.replace`. After a full page load at a hash,
 *   Next can add the old hash back on this replace (FocusAcceptOnArrival's note; ruling T13-R1, a register row).
 */
export function FormRequestLine({ refusal, opener }: { refusal: { control: string | null; reason: FormRefusal } | null; opener: string | null }): ReactElement | null {
  const router = useRouter();
  const [shown, setShown] = useState(refusal);
  const [seen, setSeen] = useState(opener);
  // A new opener from a client navigation (another "Use this control"): its refusal, or none, replaces the line (React's
  // adjust-state-on-prop-change pattern, during render). The render without an opener (null) keeps the line.
  if (opener !== null && opener !== seen) { setSeen(opener); setShown(refusal); }
  const line = useRef<HTMLParagraphElement>(null);
  // Each new opener (`opener` names it; null once it is out of the address) is acted on once: its refusal line, if any, takes
  // focus, and the opener leaves the address.
  useEffect(() => {
    if (opener === null) return;
    if (refusal !== null) line.current?.focus();
    const url = new URL(window.location.href);
    url.searchParams.delete('add');
    url.searchParams.delete('control');
    router.replace(`${url.pathname}${url.search}${url.hash}`, { scroll: false });
    // `refusal` belongs to `opener`: both come from the same address, so the key alone says when to act.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opener]);
  if (shown === null) return null;
  return (
    <p id="f-form-request" role="status" tabIndex={-1} ref={line} className="finding-form-request">
      {shown.control === null ? A.addRefusedStart : <>{A.controlRefusedStart} <bdi>{shown.control}</bdi>.</>}{' '}{A.formRefused[shown.reason]}
    </p>
  );
}
