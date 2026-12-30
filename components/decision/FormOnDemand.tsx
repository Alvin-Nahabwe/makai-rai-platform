'use client';

import { useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { reportClientError } from '@/lib/client/reportClientError';
import { FORM_ON_DEMAND_COPY as C } from '@/lib/decision/copy';

const LOAD_MS = 10_000;

/** Fetches a form's code; fails when it does not come in time. */
async function fetched<M>(load: () => Promise<M>): Promise<M> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(Object.assign(new Error('a form did not load in time'), { name: 'FormLate' })), LOAD_MS); });
  try { return await Promise.race([load(), late]); } finally { clearTimeout(timer); }
}

/**
 * A button and the form it opens in its place. The form's code is fetched at the first press: few visits need it, and the question page is
 * close to its first-load limit (NFR-PERF-01). When the code does not come the button stays, with a line that says so and what to do.
 *
 * The form puts the focus in its first field when it opens; `close` gives it back to the button.
 */
export function FormOnDemand<M>({ label, load, onOpen, children }: {
  label: string; load: () => Promise<M>; onOpen?: () => void; children: (form: M, close: () => void) => ReactNode;
}): ReactElement {
  const [form, setForm] = useState<{ code: M } | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'not_loaded'>('idle');
  const button = useRef<HTMLButtonElement | null>(null);
  const wasOpen = useRef(false);
  const gone = useRef(false);
  useEffect(() => { gone.current = false; return () => { gone.current = true; }; }, []);
  useEffect(() => {
    if (form === null && wasOpen.current) {
      button.current?.focus();
      // At narrow widths closing the form fixes the save bar again and the page above shrinks, which can leave the button that took focus
      // above the viewport (measured at 320 by 568): after that layout, bring it into view (instant: html has smooth scrolling), above the
      // bar by the page's scroll padding.
      const back = button.current;
      requestAnimationFrame(() => { if (document.activeElement === back) back?.scrollIntoView({ block: 'nearest', behavior: 'instant' }); });
    }
    wasOpen.current = form !== null;
  }, [form]);

  const open = async () => {
    setState('loading');
    onOpen?.();
    try {
      const code = await fetched(load);
      if (gone.current) return;
      setState('idle');
      setForm({ code });
    } catch (error) {
      reportClientError({ kind: 'error', error });
      if (!gone.current) setState('not_loaded');
    }
  };
  if (form !== null) return <>{children(form.code, () => setForm(null))}</>;
  return (
    <>
      <Button variant="secondary" ref={button} busy={state === 'loading'} onClick={() => { void open(); }}>{label}</Button>
      <p role="status" className="visually-hidden">{state === 'loading' ? C.loading : ''}</p>
      <p role="alert">{state === 'not_loaded' ? C.notLoaded(label) : null}</p>
    </>
  );
}
