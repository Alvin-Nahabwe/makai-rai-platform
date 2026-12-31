'use client';

import { useCallback, useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { StatusLine } from '@/components/findings/FindingActions';
import { useKeptLine } from '@/components/findings/KeptLine';
import type { MitigationFormProps } from '@/components/findings/MitigationForm';
import { Button } from '@/components/ui/Button';
import { openDraftStore } from '@/lib/client/drafts';
import { heldStorage } from '@/lib/client/heldStorage';
import { inTime } from '@/lib/client/inTime';
import { stayedAt } from '@/lib/client/stayedAt';
import { reportClientError } from '@/lib/client/reportClientError';
import { FORM_ON_DEMAND_COPY as C } from '@/lib/decision/copy';
import { mitigationDraftTarget } from '@/lib/findings/formRules';

/* Split from MitigationForm.tsx, whose code is fetched when a form is opened: few visits need it, and it is the heaviest part of the page. */
type Code = typeof import('@/components/findings/MitigationForm')['MitigationForm'];
type Load = () => Promise<{ MitigationForm: Code }>;
const fetchForm: Load = () => import('@/components/findings/MitigationForm');
/** Kept for the page once it is here, so that the next form opens at once. */
let loaded: Code | null = null;

/**
 * The button that opens the form ("Add a mitigation" or "Update this mitigation") and keeps the saved line after the form
 * closes. A draft in this browser opens the form at once, so nothing typed is lost. When the form's code does not come, the
 * button stays with a line that says so; a draft stays where it is. Used by `FindingPageView`.
 * The form replaces the button, so a press puts focus on the form's first field, the chosen status (focus
 * is never left on the page body); Close, and a save, put it back on the button. A save can also remove
 * the button: Done closes the finding and Cancelled ends the card, and the refresh then renders no toggle. When the button
 * leaves the page while it holds focus (and not because it was pressed to open the form), focus goes to the element whose
 * id is `leaveFocusTo`, the page's mitigations heading, so it never falls to the page body.
 */
export function MitigationFormToggle(p: MitigationFormProps & { label: 'Add a mitigation' | 'Update this mitigation'; leaveFocusTo?: string; openOnArrival?: boolean; load?: Load }): ReactElement | null {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState<ReactNode>('');
  const [formKey, setFormKey] = useState(0);
  const [code, setCode] = useState<'here' | 'loading' | 'not_loaded'>('here');
  const pressed = useRef(false);
  const load = useRef(p.load ?? fetchForm);
  /** `focus`: the form takes the focus, unless the person has gone on to another box while its code was fetched. */
  const show = useCallback(async (focus: boolean, then?: () => void) => {
    const from = document.activeElement;
    if (loaded === null) {
      setCode('loading');
      try { loaded = (await inTime(load.current, 'MitigationFormLate')).MitigationForm; } catch (error) { reportClientError({ kind: 'error', error }); setCode('not_loaded'); return; }
    }
    setCode('here'); if (focus && stayedAt(from)) pressed.current = true; then?.(); setOpen(true);
  }, []);
  const trigger = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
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
  // effect, once it is there. A frame callback found no button on a production build, two runs in three.
  const [savedCount, setSavedCount] = useState(0);
  // When this button leaves the page, what its last save said stays there without it.
  const keep = useKeptLine();
  const last = useRef<{ save: number; line: ReactNode } | null>(null);
  useEffect(() => () => { if (last.current !== null) keep.leave(last.current.save, last.current.line); }, [keep]);
  useEffect(() => {
    if (savedCount > 0) trigger.current?.focus();
  }, [savedCount]);
  // Also on a new form for a later opener while the form is open (`formKey`), so focus moves into the new form
  // and `pressed` is reset; left set, it kept a later closing save from moving focus to the mitigations heading.
  useEffect(() => {
    if (!open || !pressed.current) return;
    pressed.current = false;
    const form = box.current;
    (form?.querySelector<HTMLElement>('input[type="radio"]:checked') ?? form?.querySelector<HTMLElement>('input, select, textarea'))?.focus();
  }, [open, formKey]);
  useEffect(() => {
    const draft = openDraftStore(heldStorage())?.read(
      mitigationDraftTarget({ userId: p.userId, orgId: p.orgId, projectId: p.projectId, findingId: p.findingId, mitigationId: p.base?.mitigationId ?? null }),
      new Date(),
    );
    // After the first paint, so server and client markup agree; a draft on this device opens the form (UX-26), and so does an
    // opener in the address ("Use this control", S-14's "Add a mitigation"; S-15), which also moves focus into the
    // form, whether or not a draft was restored.
    // A new opener (another "Use this control") mounts a fresh form, so its control is the one asked for (the toggle
    // keeps its place across a refresh, so its saved line stays).
    if (p.openOnArrival === true) queueMicrotask(() => { void show(true, () => setFormKey((k) => k + 1)); });
    else if (draft) queueMicrotask(() => { void show(false); });
  }, [p.userId, p.orgId, p.projectId, p.findingId, p.base?.mitigationId, p.openOnArrival, p.initialControl, show]);
  if (p.base?.status === 'cancelled') return null;
  const Fetched = loaded;
  return (
    <div ref={box}>
      {open && Fetched !== null ? (
        <Fetched key={formKey} {...p} onSaved={(t) => { last.current = { save: keep.saved(), line: t }; setSaved(t); setOpen(false); setSavedCount((n) => n + 1); }} onClose={() => { setOpen(false); requestAnimationFrame(() => trigger.current?.focus()); }} />
      ) : (
        <Button variant="secondary" ref={triggerRef} busy={code === 'loading'} onClick={() => { void show(true); }}>{p.label}</Button>
      )}
      {code === 'not_loaded' ? <p role="alert" className="finding-alert">{C.notLoaded(p.label)}</p> : null}
      <StatusLine>{code === 'loading' ? C.loading : saved}</StatusLine>
    </div>
  );
}
