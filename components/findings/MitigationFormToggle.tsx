'use client';

import { useCallback, useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { StatusLine } from '@/components/findings/FindingActions';
import { MitigationForm, type MitigationFormProps } from '@/components/findings/MitigationForm';
import { Button } from '@/components/ui/Button';
import { openDraftStore } from '@/lib/client/drafts';
import { mitigationDraftTarget } from '@/lib/findings/formRules';

/* Split from MitigationForm.tsx so that file keeps its size (design §10; findings release Task 7). Unchanged but for "Use this control". */

/**
 * The button that opens the form ("Add a mitigation" or "Update this mitigation") and keeps the saved line after the form
 * closes. A draft in this browser opens the form at once, so nothing typed is lost. Used by `FindingPageView`.
 * The form replaces the button, so a press puts focus on the form's first field, the chosen status (ruling X-4: focus
 * is never left on the page body); Close, and a save, put it back on the button (B1, ruling L5-4). A save can also remove
 * the button: Done closes the finding and Cancelled ends the card, and the refresh then renders no toggle. When the button
 * leaves the page while it holds focus (and not because it was pressed to open the form), focus goes to the element whose
 * id is `leaveFocusTo`, the page's mitigations heading, so it never falls to the page body.
 */
export function MitigationFormToggle(p: MitigationFormProps & { label: 'Add a mitigation' | 'Update this mitigation'; leaveFocusTo?: string; openOnArrival?: boolean }): ReactElement | null {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState<ReactNode>('');
  const [formKey, setFormKey] = useState(0);
  const trigger = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const pressed = useRef(false);
  const leaveFocusTo = p.leaveFocusTo;
  // The ref's cleanup runs while the button is still in the document, so `document.activeElement` still says whether it
  // held focus. The move waits for the end of that commit (a microtask, not a timer): only a button that really left the
  // document, with focus fallen to the body, moves it. Strict Mode's extra cleanup in development leaves the button in
  // place, and a person who has already moved on keeps their focus.
  const triggerRef = useCallback((el: HTMLButtonElement | null) => {
    trigger.current = el;
    if (el === null) return undefined;
    return () => {
      if (trigger.current === el) trigger.current = null;
      if (pressed.current || leaveFocusTo === undefined || document.activeElement !== el) return;
      queueMicrotask(() => {
        const now = document.activeElement;
        if (!el.isConnected && (now === null || now === document.body)) document.getElementById(leaveFocusTo)?.focus();
      });
    };
  }, [leaveFocusTo]);
  // A save answers outside any event, so React may render the button after the next frame: focus goes to it in an
  // effect, once it is there (B1, ruling L5-4). A frame callback found no button on a production build, two runs in three.
  const [savedCount, setSavedCount] = useState(0);
  useEffect(() => {
    if (savedCount > 0) trigger.current?.focus();
  }, [savedCount]);
  // Round 3 (R2-1): also on a new form for a later opener while the form is open (`formKey`), so focus moves into the new form
  // and `pressed` is reset; left set, it kept a later closing save from moving focus to the mitigations heading (ruling X-4).
  useEffect(() => {
    if (!open || !pressed.current) return;
    pressed.current = false;
    const form = box.current;
    (form?.querySelector<HTMLElement>('input[type="radio"]:checked') ?? form?.querySelector<HTMLElement>('input, select, textarea'))?.focus();
  }, [open, formKey]);
  useEffect(() => {
    const draft = openDraftStore()?.read(
      mitigationDraftTarget({ userId: p.userId, orgId: p.orgId, projectId: p.projectId, findingId: p.findingId, mitigationId: p.base?.mitigationId ?? null }),
      new Date(),
    );
    // After the first paint, so server and client markup agree; a draft on this device opens the form (UX-26), and so does an
    // opener in the address ("Use this control", S-14's "Add a mitigation"; design §7 S-15), which also moves focus into the
    // form, whether or not a draft was restored (fix round 1, sfh H1).
    // A new opener (another "Use this control") mounts a fresh form, so its control is the one asked for (round 2: the toggle
    // keeps its place across a refresh, so its saved line stays).
    if (p.openOnArrival === true) queueMicrotask(() => { pressed.current = true; setFormKey((k) => k + 1); setOpen(true); });
    else if (draft) queueMicrotask(() => setOpen(true));
  }, [p.userId, p.orgId, p.projectId, p.findingId, p.base?.mitigationId, p.openOnArrival, p.initialControl]);
  if (p.base?.status === 'cancelled') return null;
  return (
    <div ref={box}>
      {open ? (
        <MitigationForm key={formKey} {...p} onSaved={(t) => { setSaved(t); setOpen(false); setSavedCount((n) => n + 1); }} onClose={() => { setOpen(false); requestAnimationFrame(() => trigger.current?.focus()); }} />
      ) : (
        <Button variant="secondary" ref={triggerRef} onClick={() => { pressed.current = true; setOpen(true); }}>{p.label}</Button>
      )}
      <StatusLine>{saved}</StatusLine>
    </div>
  );
}
