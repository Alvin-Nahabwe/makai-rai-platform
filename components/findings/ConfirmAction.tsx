'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, type FormEvent, type ReactElement } from 'react';
import { FailureText, StatusLine, useFindingWrite } from '@/components/findings/FindingActions';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { ACTION_CONFIRM_COPY as C } from '@/lib/findings/action/copy';
import { KEPT_IN_FORM } from '@/lib/findings/formRules';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import './Findings.css';

/**
 * The button with which a second person confirms that a mitigation was done (FR-FND-04), and its form. The card renders it for whoever may
 * confirm at all, with `offered` false where there is nothing for them to confirm, so that the saved line and a refusal survive the refresh
 * that follows. An open form stays with the version it was opened on, and moves to the page's only after a refusal said that it changed.
 */
export function ConfirmAction({ url, about, versionNumber, offered, records }: {
  url: string; about: string; versionNumber: number; offered: boolean; records: ReadonlyArray<{ id: string; name: string }>;
}): ReactElement {
  const router = useRouter();
  const id = `confirm-${useId().replace(/:/g, '')}`;
  const [open, setOpen] = useState(false);
  const [read, setRead] = useState<number | null>(null);
  const [record, setRecord] = useState('');
  /** The version that the person confirmed on this page. A newer one is another matter: its button comes back and the line goes. */
  const [confirmed, setConfirmed] = useState<number | null>(null);
  const saved = confirmed === null || confirmed < versionNumber ? '' : C.saved;
  const button = useRef<HTMLButtonElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const line = useRef<HTMLDivElement>(null);
  const alert = useRef<HTMLParagraphElement>(null);
  const wasOpen = useRef(false);
  const w = useFindingWrite(url, KEPT_IN_FORM, C.submit);
  const failure = w.failure;
  const moved = failure?.conflict?.code === 'base_version_moved';
  useEffect(() => {
    if (open) (form.current?.querySelector('select') ?? form.current)?.focus();
    else if (wasOpen.current) (saved === '' ? button : line).current?.focus();
    wasOpen.current = open;
  }, [open, saved]);
  // A refusal because something changed: the page loads again beneath the form, which may lose its button, so the line takes the focus.
  useEffect(() => { if (failure !== null) alert.current?.focus(); if (moved || failure?.stale === true) router.refresh(); }, [failure, moved, router]);

  const send = async (event: FormEvent) => {
    event.preventDefault();
    const evidenceId = records.some((r) => r.id === record) ? record : null;
    if (await w.send({ versionNumber: read ?? versionNumber, evidenceId }) === null) { setRead(null); return; }
    setConfirmed(read ?? versionNumber); setOpen(false);
    router.refresh();
  };

  if (!open) {
    return (
      <div>
        {!offered || saved !== '' ? null : (
          <Button variant="secondary" ref={button} onClick={() => { w.clearFailure(); setRead(versionNumber); setRecord(''); setOpen(true); }}>
            {C.open}<span className="visually-hidden">: {about}</span>
          </Button>
        )}
        <StatusLine ref={line}>{saved}</StatusLine>
      </div>
    );
  }
  return (
    <form method="post" ref={form} tabIndex={-1} className="finding-form" onSubmit={(e) => { void send(e); }} noValidate aria-labelledby={`${id}-h`}>
      <h3 id={`${id}-h`}>{C.open}</h3>
      <p>{C.lead}</p>
      {records.length === 0 ? null : (
        <Select id={`${id}-record`} name="evidenceId" label={C.record} value={record} placeholder={C.noRecord} options={records.map((r) => ({ value: r.id, label: r.name }))}
          onChange={(e) => setRecord(e.target.value)} />
      )}
      <div className="finding-actions">
        {offered ? <Button variant="primary" type="submit" busy={w.phase !== 'idle'}>{C.submit}</Button> : null}
        <Button variant="secondary" onClick={() => setOpen(false)}>{C.cancel}</Button>
      </div>
      {failure === null ? null : <p role="alert" tabIndex={-1} ref={alert} className="finding-alert">{moved ? C.moved : failure.fields.length > 0 ? failure.fields.map((f) => f.message).join(' ') : <FailureText text={failure.text} name={failure.nameInText} />}</p>}
      <StatusLine>{w.phase === 'saving' ? FINDINGS_COPY.mitigationForm.saving : w.phase === 'slow' ? FINDINGS_COPY.mitigationForm.slow(KEPT_IN_FORM) : ''}</StatusLine>
    </form>
  );
}
