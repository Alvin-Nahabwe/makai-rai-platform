'use client';

import { useEffect, useReducer, useRef, useState, type FormEvent, type ReactElement, type Ref } from 'react';
import { DOCUMENT_TYPES, type DocumentType, type Stage } from '@/types/record';
import type { DocumentPreview, IssuedDocumentView, PreviewDocumentRequest } from '@/types/api';
import type { SealRef } from '@/types/seal';
import type { UtcInstant } from '@/types/record';
import { requestIdFor, sendWrite, type RetryState, type SendOutcome } from '@/lib/client/retrySafeWrite';
import { useRouter } from 'next/navigation';
import { generateReducer, isFailed, typedOf, typedToSend, type GenerateState } from '@/lib/documents/generate';
import { DOCUMENT_TERMS, DOCUMENTS_COPY, ETHICS_APPROVED, ETHICS_NOT_REQUIRED, ETHICS_STATES, STATEMENT, formatUtcDay } from '@/lib/documents/copy';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import { TERM_FINGERPRINT } from '@/lib/vocabulary/terms';
import { formatFingerprint } from '@/lib/seal/format';
import { formatSize } from '@/lib/format/size';
import { Button } from '@/components/ui/Button';
import { Definition, Term } from '@/components/ui/Definition';
import { Icon } from '@/components/ui/Icon';
import '@/components/ui/formStyles';
import '@/components/ui/selectStyles';
import './Documents.css';

/**
 * S-18's generate form (W-9; FR-DOC-01, FR-DOC-03, FR-DOC-05, FR-DOC-08; UX-20, UX-27, M-35). One radio group of the three documents in
 * their fixed order, each with its help line; the seal to generate from; the document-only fields the record cannot hold, each marked
 * (the mark and the "leave empty" line are read as part of every field's description); then "Generate", which shows the full
 * text before anything is stored, and "Issue this document" or "Back to edit". Nothing is kept in browser storage: the typed values
 * live in the page until the document is issued, and then in the project's draft on the server. Focus moves to the preview heading,
 * back to the Generate button, and to the "Issued" status (UX-42). Team text is only ever rendered as React text.
 */

const C = DOCUMENTS_COPY;
export const NEVER_SEALED_LINE = C.form.neverSealed;
export const NO_DOCUMENTS_LINE = C.list.empty;
export { generateReducer, type GenerateEvent, type GenerateState } from '@/lib/documents/generate';

/** The failure line in an assertive region, and [Retry] only after a lost connection. */
export function GenerateStatus({ state, onRetry }: { state: GenerateState; onRetry: () => void }): ReactElement | null {
  if (!isFailed(state) || state.message === null) return null;
  return (
    <p role="alert" className="documents-line">
      {state.message}
      {state.retry ? <> <Button variant="secondary" size="compact" onClick={onRetry}>{C.form.retry}</Button></> : null}
    </p>
  );
}

/**
 * Posts the issue with the request id `requestIdFor` gives: the same id when the body is unchanged since the last send (Retry
 * after a lost reply, UX-27) and a new one once a field was edited. The caller keeps the returned `retry` for the next press.
 */
export async function submitIssue(a: {
  retry: RetryState; url: string; body: PreviewDocumentRequest; onSlow: () => void; send?: typeof sendWrite;
}): Promise<{ outcome: SendOutcome<IssuedDocumentView>; retry: RetryState }> {
  const { requestId, state } = requestIdFor(a.retry, a.body as unknown as Record<string, unknown>);
  const outcome = await (a.send ?? sendWrite)<IssuedDocumentView>(a.url, 'POST', { ...a.body, requestId }, { onSlow: a.onSlow });
  return { outcome, retry: state };
}

/** W-9 note 1: choosing an older seal says which one the document will list. */
export function olderSealLine(chosen: number, latest: number): string | null {
  return chosen < latest ? C.form.olderSeal(chosen, latest) : null;
}

/** M-35's status text; the download link follows it. */
export function issuedMessage(d: { sha256: string; byteSize: number }): string {
  return C.issued.status(formatFingerprint(d.sha256, 'short'));
}

/**
 * The issued state (M-35): the status with the fingerprint, its definition right after it (shown once, and above the issued
 * list, so it holds the page's first "fingerprint"), the download and the way to create another.
 */
export function IssuedNotice({ orgSlug, projectId, reviewId, issued, statusRef }: {
  orgSlug: string; projectId: string; reviewId: string; issued: IssuedDocumentView; statusRef?: Ref<HTMLParagraphElement>;
}): ReactElement {
  return (
    <div className="documents-done">
      <p role="status" className="documents-line" tabIndex={-1} ref={statusRef}><Term of={TERM_FINGERPRINT}>{issuedMessage(issued)}</Term></p>
      <Definition of={TERM_FINGERPRINT} as="p" />
      <p className="documents-line"><a href={`/api/v1/orgs/${encodeURIComponent(orgSlug)}/documents/${encodeURIComponent(issued.id)}/pdf`}>{C.issued.download(formatSize(issued.byteSize))}</a></p>
      <p className="documents-line"><a href={`/orgs/${encodeURIComponent(orgSlug)}/projects/${encodeURIComponent(projectId)}/reviews/${encodeURIComponent(reviewId)}/documents`}>{C.issued.another}</a></p>
    </div>
  );
}

/** The review has no seal: only this line and the way to make one. */
export function NeverSealed({ orgSlug, projectId, reviewId }: { orgSlug: string; projectId: string; reviewId: string }): ReactElement {
  return (
    <div className="documents-section">
      <p className="documents-note">{NEVER_SEALED_LINE}</p>
      <p><a className="documents-link" href={`/orgs/${encodeURIComponent(orgSlug)}/projects/${encodeURIComponent(projectId)}/reviews/${encodeURIComponent(reviewId)}/seal`}>{C.form.sealThisReview}</a></p>
    </div>
  );
}

/**
 * The preview's text, line by line, as text. The one line equal to the SRS statement (7.5.3 AL-1) is the only line marked as an
 * allowed sentence; the attribute is a literal because the release check reads its text. Team text is never exempt.
 */
export function PreviewPane({ text }: { text: string }): ReactElement {
  return (
    <div className="document-preview">
      {text.split('\n').map((line, i) => (
        line === STATEMENT
          ? <p key={i}><span data-claims-allowed="AL-1 document statement">{line}</span></p>
          : <p key={i}>{line === '' ? ' ' : line}</p>
      ))}
    </div>
  );
}

export type GenerateFormSeal = SealRef & { sealedAt: UtcInstant; latest: boolean; bytesMatch: boolean; contentSemver?: string };
/** What the form shows of a document by the questions its seal was made on: another version may have other fields. */
export type GenerateFormLayout = {
  neverSealedStages: Stage[];
  /** `groupsPrint` where an answer prints in the same field with the groups it compared. */
  typedFields: Array<{ fieldId: string; label: string; structured?: 'ethics_approval'; groupsPrint?: boolean }>;
  /** Null while the document has no generator yet. `sealNumber` where the figures are of another seal than the newest usable one. */
  fromRecord: { fields: number; questions: number; notRecorded: number; sealNumber?: number } | null;
};
/** Its own layout is that of the newest usable seal; `otherVersions` has one for each other version among the usable seals. */
export type GenerateFormDocument = GenerateFormLayout & {
  type: DocumentType; title: string; help: string;
  draft: Record<string, string>;
  otherVersions?: Record<string, GenerateFormLayout>;
};
const layoutFor = (d: GenerateFormDocument, seal: GenerateFormSeal | undefined): GenerateFormLayout => d.otherVersions?.[seal?.contentSemver ?? ''] ?? d;
export type GenerateDocumentFormProps = { orgSlug: string; projectId: string; reviewId: string; seals: GenerateFormSeal[]; documents: GenerateFormDocument[] };

export function TypedGroup({ doc, values, set, hidden, refused }: { doc: Pick<GenerateFormDocument, 'type' | 'title' | 'typedFields'>; values: Record<string, string>; set: (id: string, v: string) => void; hidden: boolean; refused: Map<string, string> }): ReactElement {
  const markId = `typed-mark-${doc.type}`;
  const input = (id: string, label: string, hint?: string) => (
    <div className="ui-field" key={id}>
      <label className="ui-field__label" htmlFor={`typed-${id}`}>{label}</label>
      <input className={refused.has(id) ? 'ui-input ui-input--invalid' : 'ui-input'} id={`typed-${id}`} type="text" value={values[id] ?? ''} onChange={(e) => set(id, e.target.value)} autoComplete="off"
        aria-invalid={refused.has(id) ? true : undefined} aria-describedby={[markId, ...(hint === undefined ? [] : [`typed-hint-${id}`]), ...(refused.has(id) ? [`typed-error-${id}`] : [])].join(' ')} />
      {hint === undefined ? null : <p id={`typed-hint-${id}`} className="ui-field__hint">{hint}</p>}
      {refused.has(id) ? <p id={`typed-error-${id}`} className="field-error">{refused.get(id)}</p> : null}
    </div>
  );
  return (
    <div hidden={hidden} role="group" className="documents-typed" aria-labelledby={`typed-heading-${doc.type}`}>
      <h3 id={`typed-heading-${doc.type}`}>{C.form.typedHeading(doc.title)}</h3>
      <p id={markId}>{C.form.typedNote}</p>
      {doc.typedFields.map((f) => {
        if (f.structured !== 'ethics_approval') return input(f.fieldId, f.label, f.groupsPrint ? C.form.groupsPrint : undefined);
        const state = values[`${f.fieldId}:state`] ?? '';
        return (
          <div key={f.fieldId}>
            <div className="ui-field">
              <label className="ui-field__label" htmlFor={`typed-${f.fieldId}:state`}>{f.label}</label>
              <div className="ui-select__wrap">
              <select className={refused.has(`${f.fieldId}:state`) ? 'ui-select ui-select--invalid' : 'ui-select'} id={`typed-${f.fieldId}:state`} value={state} onChange={(e) => set(`${f.fieldId}:state`, e.target.value)}
                aria-invalid={refused.has(`${f.fieldId}:state`) ? true : undefined} aria-describedby={refused.has(`${f.fieldId}:state`) ? `${markId} typed-error-${f.fieldId}:state` : markId}>
                <option value="">{C.form.printNotRecorded}</option>
                {ETHICS_STATES.map(([v, word]) => <option key={v} value={v}>{word}</option>)}
              </select>
              <span className="ui-select__icon"><Icon name="chevron-down" size={20} /></span>
              </div>
              {refused.has(`${f.fieldId}:state`) ? <p id={`typed-error-${f.fieldId}:state`} className="field-error">{refused.get(`${f.fieldId}:state`)}</p> : null}
            </div>
            {state === ETHICS_APPROVED ? <>{input(`${f.fieldId}:committee`, C.form.committee)}{input(`${f.fieldId}:reference`, C.form.reference)}{input(`${f.fieldId}:date`, C.form.approvalDate)}</> : null}
            {state === ETHICS_NOT_REQUIRED ? <>{input(`${f.fieldId}:why`, C.form.whyNotRequired)}{input(`${f.fieldId}:decidedBy`, C.form.whoDecided)}</> : null}
          </div>
        );
      })}
    </div>
  );
}

export function GenerateDocumentForm(props: GenerateDocumentFormProps): ReactElement {
  const router = useRouter();
  const base = `/api/v1/orgs/${encodeURIComponent(props.orgSlug)}/projects/${encodeURIComponent(props.projectId)}/reviews/${encodeURIComponent(props.reviewId)}/documents`;
  const latest = props.seals.find((s) => s.latest) ?? props.seals[0];
  const firstUsable = props.seals.find((s) => s.latest && s.bytesMatch) ?? props.seals.find((s) => s.bytesMatch);
  const [selected, setSelected] = useState<DocumentType>(props.documents[0]?.type ?? DOCUMENT_TYPES[0]);
  const [sealId, setSealId] = useState<string>((firstUsable ?? latest)?.sealId ?? '');
  const [values, setValues] = useState<Record<DocumentType, Record<string, string>>>(() => ({
    data_card: {}, model_card: {}, mitigation_plan: {}, ...Object.fromEntries(props.documents.map((d) => [d.type, { ...d.draft }])),
  }));
  const [state, dispatch] = useReducer(generateReducer, { phase: 'editing', typed: {}, message: null, retry: false } as GenerateState);
  const [preview, setPreview] = useState<DocumentPreview | null>(null);
  const [issued, setIssued] = useState<IssuedDocumentView | null>(null);
  const retry = useRef<RetryState>({ requestId: null, sentBody: null });
  const headingRef = useRef<HTMLHeadingElement>(null);
  const generateRef = useRef<HTMLButtonElement>(null);
  const issuedRef = useRef<HTMLParagraphElement>(null);
  const issueRef = useRef<HTMLButtonElement>(null);
  const doc = props.documents.find((d) => d.type === selected) as GenerateFormDocument;
  const chosen = props.seals.find((s) => s.sealId === sealId);
  const { typedFields, fromRecord } = layoutFor(doc, chosen);

  useEffect(() => { if (state.phase === 'preview') headingRef.current?.focus(); }, [state.phase]);
  useEffect(() => { if (state.phase === 'issued') issuedRef.current?.focus(); }, [state.phase]);
  // A refused typed field takes focus: the first one, in the form's order (UX-42).
  useEffect(() => {
    if (state.phase !== 'failed' || state.refused === undefined) return;
    const first = typedFields.flatMap((f) => (f.structured === 'ethics_approval' ? [f.fieldId, `${f.fieldId}:state`, ...['committee', 'reference', 'date', 'why', 'decidedBy'].map((x) => `${f.fieldId}:${x}`)] : [f.fieldId]))
      .find((id) => state.refused?.some((r) => r.fieldId === id));
    if (first !== undefined) document.getElementById(`typed-${first}`)?.focus();
  }, [state.phase, state.refused, typedFields]);

  const body = (): PreviewDocumentRequest => ({
    documentType: selected, sealId,
    typedFields: typedToSend(typedOf(values[selected], typedFields)),
  });
  const busy = state.phase === 'generating' || state.phase === 'issuing' || state.phase === 'slow';
  const onSlow = () => dispatch({ kind: 'slow' });

  async function generate(): Promise<void> {
    if (busy || chosen === undefined || !chosen.bytesMatch) return;
    dispatch({ kind: 'send', typed: values[selected] });
    const out = await sendWrite<DocumentPreview>(`${base}/preview`, 'POST', { ...body() }, { onSlow });
    const ok = out.kind === 'saved' && typeof (out.body as DocumentPreview | undefined)?.text === 'string';
    // A 2xx that is not a preview says nothing sure about what the server did; for a preview nothing was stored, so the person may try again.
    dispatch({ kind: 'outcome', outcome: out.kind === 'saved' && !ok ? { kind: 'not_saved', reason: 'network' } : out });
    if (out.kind === 'saved' && ok) setPreview(out.body);
  }

  async function issue(): Promise<void> {
    if (busy) return;
    dispatch({ kind: 'send', typed: values[selected], to: 'issuing' });
    const sent = await submitIssue({ retry: retry.current, url: base, body: body(), onSlow });
    retry.current = sent.retry;
    const out = sent.outcome;
    const ok = out.kind === 'saved' && typeof (out.body as IssuedDocumentView | undefined)?.sha256 === 'string';
    // A 2xx that is not a document keeps the same request id, so Retry returns whatever was written.
    dispatch({ kind: 'outcome', outcome: out.kind === 'saved' && !ok ? { kind: 'not_saved', reason: 'network' } : out });
    if (out.kind === 'saved' && ok) {
      setIssued(out.body);
      retry.current = { requestId: null, sentBody: null };
      router.refresh();   // the issued list below is the server's: it reads the new document
    }
  }

  function backToEdit(): void {
    dispatch({ kind: 'back' });
    setPreview(null);
    requestAnimationFrame(() => generateRef.current?.focus());
  }

  function onRetry(): void {
    // The Retry leaves with the failure line: focus moves first to the button that sends, which stays, busy (UX-42).
    (state.failedIn === 'issuing' ? issueRef : generateRef).current?.focus();
    dispatch({ kind: 'retry' });
    if (state.failedIn === 'issuing') void issue(); else void generate();
  }

  const damaged = props.seals.filter((s) => !s.bytesMatch).map((s) => s.sealNumber).sort((a, b) => a - b);
  const older = chosen === undefined || latest === undefined ? null : olderSealLine(chosen.sealNumber, latest.sealNumber);
  // Once a preview exists the person stays on it, through an Issue that is slow or fails, until they go back to edit.
  const inPreview = preview !== null && state.phase !== 'editing';

  if (issued !== null && state.phase === 'issued') {
    return <IssuedNotice orgSlug={props.orgSlug} projectId={props.projectId} reviewId={props.reviewId} issued={issued} statusRef={issuedRef} />;
  }

  if (inPreview && preview !== null) {
    return (
      <div>
        <h2 tabIndex={-1} ref={headingRef}>{C.preview.heading(doc.title)}</h2>
        <p className="documents-note">{C.preview.nothingSaved}</p>
        <PreviewPane text={preview.text} />
        {preview.notRecordedFields.length > 0 ? <p className="documents-summary">{C.preview.notRecordedCount(preview.notRecordedFields.length)}</p> : null}
        <div className="documents-actions">
          <Button variant="primary" ref={issueRef} busy={busy} onClick={() => { void issue(); }}>{C.preview.issue}</Button>
          <Button variant="secondary" disabled={busy} onClick={() => { if (!busy) backToEdit(); }}>{C.preview.back}</Button>
        </div>
        <p role="status" className="documents-line">{busy ? state.message : ''}</p>
        <GenerateStatus state={state} onRetry={onRetry} />
      </div>
    );
  }

  return (
    <form className="documents-form" method="post" onSubmit={(e: FormEvent<HTMLFormElement>) => { e.preventDefault(); void generate(); }} noValidate>
      <fieldset className="documents-choice">
        <legend>{C.form.legend}</legend>
        {props.documents.map((d) => (
          <div key={d.type} className="documents-choice__option">
            <input type="radio" name="document-type" id={`doc-${d.type}`} value={d.type} checked={selected === d.type} onChange={() => setSelected(d.type)} aria-describedby={`define-${d.type} help-${d.type}`} />
            <label htmlFor={`doc-${d.type}`}><Term of={DOCUMENT_TERMS[d.type]}>{d.title}</Term></label>
            {/* The document's name is first used here: its definition, then the content's help, both describe the choice. */}
            <Definition of={DOCUMENT_TERMS[d.type]} as="p" id={`define-${d.type}`} />
            <p id={`help-${d.type}`}>{d.help}</p>
            {layoutFor(d, chosen).neverSealedStages.length > 0 ? (
              <p>{C.form.neverSealedStages(layoutFor(d, chosen).neverSealedStages.map((st) => FINDINGS_COPY.stages[st]))}</p>
            ) : null}
          </div>
        ))}
      </fieldset>

      <div className="ui-field">
        <label className="ui-field__label" htmlFor="document-seal">{C.form.sealLabel}</label>
        <div className="ui-select__wrap">
        <select className="ui-select" id="document-seal" value={sealId} onChange={(e) => setSealId(e.target.value)} aria-describedby={[...(older === null ? [] : ['document-seal-note']), ...(damaged.length > 0 ? ['document-seal-damaged'] : [])].join(' ') || undefined}>
          {props.seals.map((s) => (
            <option key={s.sealId} value={s.sealId} disabled={!s.bytesMatch}>
              {s.bytesMatch ? C.form.sealOption(s.sealNumber, formatUtcDay(s.sealedAt), s.latest) : C.form.sealOptionUnusable(s.sealNumber, formatUtcDay(s.sealedAt))}
            </option>
          ))}
        </select>
        <span className="ui-select__icon"><Icon name="chevron-down" size={20} /></span>
        </div>
        {older === null ? null : <p className="ui-field__hint" id="document-seal-note">{older}</p>}
        {damaged.length > 0 ? <p className="ui-field__error" id="document-seal-damaged"><Icon name="triangle-alert" size={20} /><span>{C.form.sealsUnusable(damaged)}</span></p> : null}
      </div>

      {props.documents.map((d) => (
        <TypedGroup key={d.type} doc={{ ...d, typedFields: layoutFor(d, chosen).typedFields }} hidden={selected !== d.type} values={values[d.type]}
          refused={new Map(selected === d.type && state.phase === 'failed' ? (state.refused ?? []).map((r) => [r.fieldId, r.message]) : [])}
          set={(id, v) => setValues((all) => ({ ...all, [d.type]: { ...all[d.type], [id]: v } }))} />
      ))}

      {fromRecord === null ? null : (
        <p className="documents-summary">{fromRecordLine(fromRecord)}</p>
      )}
      <Button variant="primary" type="submit" ref={generateRef} busy={busy}>{C.form.previewButton}</Button>
      <p role="status" className="documents-line">{busy ? state.message : ''}</p>
      <GenerateStatus state={state} onRetry={onRetry} />
    </form>
  );
}

/**
 * The summary line under the form: how many fields, how many questions they come from, and how many have something not recorded. A document
 * whose fields take no question (the mitigation plan reads findings and mitigations) says "<n> fields" and leaves the questions out.
 */
export function fromRecordLine(r: { fields: number; questions: number; notRecorded: number; sealNumber?: number }): string {
  return C.form.fromRecord(r);
}
