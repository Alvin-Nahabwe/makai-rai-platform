'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { EvidenceBlock } from '@/components/evidence/EvidenceBlock';
import { EVIDENCE_COPY } from '@/lib/evidence/copy';
import { DateBoxes, ErrorSummary, FailureText, Field, SelectBox, StatusLine } from '@/components/findings/FindingActions';
import { MitigationStatusWord } from '@/components/findings/MitigationStatusWord';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { LocalTime } from '@/components/ui/LocalTime';
import { Select } from '@/components/ui/Select';
import { FieldError as KitFieldError } from '@/components/ui/TextInput';
import { ACTION_CARD_COPY as AC, ACTION_FIELDS_COPY, ACTION_FORM_COPY as AF } from '@/lib/findings/action/copy';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import { onDraftsChanged } from '@/lib/client/draftEvents';
import { reportClientError } from '@/lib/client/reportClientError';
import { openDraftStore, type DraftKey, type DraftStore } from '@/lib/client/drafts';
import { heldStorage } from '@/lib/client/heldStorage';
import { requestIdFor, sendWrite, type RetryState } from '@/lib/client/retrySafeWrite';
import {
  characterCount, charCount, conflictAction, dueDateOf, emptyMitigationValue, isNewerVersion, NOBODY, KEPT_IN_FORM, KEPT_ON_DEVICE, mitigationDraftTarget,
  addFormControl, controlOptions, heldPatch, controlPickerKept, mitigationFormErrors, mitigationRequestBody, mitigationSavedText, activeUpload, formSummary, partyAfter, restoreMitigationDraft, saveGate, TEXT_MAX, valueOf, writeFailure, writeMitigationDraft,
  type AddFormNotice, type ConflictChoice, type HeldValue, type MitigationFormValue,
} from '@/lib/findings/formRules';
import { formatDay, formatTime } from '@/lib/format/dates';
import type { FieldError, MitigationStatus } from '@/types/record';
import type { MitigationVersionView, UserRef } from '@/types/api';
import './Findings.css';

const MF = FINDINGS_COPY.mitigationForm;

export { MitigationStatusWord };

export type MitigationFormProps = {
  orgSlug: string; projectId: string; findingId: string; base: MitigationVersionView | null;
  owners: UserRef[]; controls: ReadonlyArray<{ id: string; name: string }>; userId: string; orgId: string;
  /** Every control of the running content, to name an update form's stored control outside `controls` (`controlOptions`). */
  controlNames?: ReadonlyArray<{ id: string; name: string }>;
  /** "Use this control" (S-15): a new mitigation's form opens with this control chosen, over a restored draft's. */
  initialControl?: string | null;
  /** Whether the form asks who outside the team has to act first: where findings have types. */
  asksHeld?: boolean;
  /** Called after a save, so the toggle that holds the form can close it. */
  onSaved?: (text: ReactNode) => void;
  onClose?: () => void;
};

/** "Not attached: a.pdf, b.pdf." with each file name inside <bdi>, so a name with direction controls cannot reorder the sentence (UX-30). */
export function NotAttached({ names }: { names: readonly string[] }): ReactElement {
  return <>{MF.notAttached} {names.map((n, i) => <span key={i}>{i > 0 ? ', ' : ''}<bdi>{n}</bdi></span>)}.</>;
}

/** The saved line, with the files left out when the person chose "Save without it". */
function savedLine(text: string, left: readonly string[]): ReactNode {
  return left.length === 0 ? text : <>{text} <NotAttached names={left} /></>;
}

/** On whom one of two versions depends, after its sentence; nothing where neither depends on anybody. `unnamed`: said where the name is empty. */
function Party({ of, either, unnamed, followed = false }: { of: HeldValue; either: boolean; unnamed: string; followed?: boolean }): ReactElement | null {
  if (!either) return null;
  const after = followed ? ` ${AC.asNewer}` : '';
  if (!of.on) return <> {AC.dependsOnNobody}{after}</>;
  const asked = dueDateOf(of.askedOn);
  return <> {AC.depends} <bdi>{of.by.trim() === '' ? unnamed : of.by}</bdi>{asked === null ? '' : AC.asked(formatDay(asked))}.{after}</>;
}

/**
 * The conflict view of 7.4.4 (W-4): the newer version beside the draft, who saved it and when, and the three actions. Nothing is merged.
 * Dates are written "10 Nov 2026" (7.5.8); a newer version with no wording leaves its clause out.
 */
export function MitigationConflictView(p: {
  /** The heading that takes the focus when this view closes into the form. */
  returnTo?: string;
  newer: MitigationVersionView; mine: MitigationFormValue; userId: string; busy: boolean; alert: { text: string; name?: string } | null; status: ReactNode; notKept?: ReactNode;
  onSaveMine: () => void; onEditFirst: () => void; onDiscard: () => void;
}): ReactElement {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const headingId = `mit-conflict-${useId().replace(/:/g, '')}`;
  useEffect(() => { headingRef.current?.focus(); }, [p.newer.versionNumber]);
  // Its buttons go away with it. After a save the form is gone too, and an error summary takes the focus after this.
  const { returnTo } = p;
  useEffect(() => () => { if (returnTo !== undefined) document.getElementById(returnTo)?.focus(); }, [returnTo]);
  const same = p.newer.enteredBy.userId === p.userId;
  const mineDue = dueDateOf(p.mine.due);
  const [theirs, mine] = [valueOf(p.newer).held ?? NOBODY, partyAfter(p.newer, p.mine)];
  const either = theirs.on || mine.on || p.mine.held?.on === true;
  const own = p.mine.heldTouched === true;
  return (
    <section aria-labelledby={headingId} className="finding-form">
      <h3 id={headingId} tabIndex={-1} ref={headingRef}>{MF.conflictHeading}</h3>
      <p role="alert">
        {same
          ? <>{`${MF.conflictYouSaved(p.newer.versionNumber)} `}<LocalTime at={p.newer.receivedAt} />{MF.conflictYouRest(p.newer.versionNumber + 1)}</>
          : <><bdi>{p.newer.enteredBy.name}</bdi>{` ${MF.conflictOtherSaved(p.newer.versionNumber)} `}<LocalTime at={p.newer.receivedAt} />{MF.conflictOtherRest(p.newer.versionNumber + 1)}</>}
      </p>
      <p>{MF.newerVersion} {p.newer.what === null ? null : <><bdi>{p.newer.what}</bdi>, </>}{MF.assignedTo} <bdi>{p.newer.owner.name}</bdi>{MF.dueClause(formatDay(p.newer.dueDate))}<Party of={theirs} either={either} unnamed={AC.dependsErased} /></p>
      <p>{MF.yours} <bdi>{p.mine.what}</bdi>{mineDue === null ? '' : MF.yoursDue(formatDay(mineDue))}.<Party of={mine} either={either} unnamed={own ? AC.dependsUnnamed : AC.dependsErased} followed={!own} /></p>
      <div className="finding-actions">
        <Button variant="primary" busy={p.busy} onClick={p.onSaveMine}>{MF.saveMine}</Button>
        <Button variant="secondary" onClick={p.onEditFirst}>{MF.editMine}</Button>
        <Button variant="secondary" onClick={p.onDiscard}>{MF.discardMine}</Button>
      </div>
      {p.notKept}
      {p.alert === null ? null : <p role="alert" className="finding-alert"><FailureText text={p.alert.text} name={p.alert.name} /></p>}
      <StatusLine>{p.status}</StatusLine>
    </section>
  );
}

const STATUSES: readonly MitigationStatus[] = ['planned', 'in_progress', 'done', 'cancelled'];
/** A textarea in the kit's class, with the kit's invalid border while its field has an error. */
const textareaClass = (error: string | null): string => (error ? 'ui-textarea ui-textarea--invalid' : 'ui-textarea');
const NO_RETRY: RetryState = { requestId: null, sentBody: null };

/**
 * The mitigation form of S-15 (W-5 note 3; FR-FND-03, FR-FND-04; UX-16, UX-24 to UX-27, UX-30): "Add a mitigation" and
 * "Update this mitigation" are the same form. Nothing is sent until Save is pressed (UX-24). What is typed is kept in the
 * browser under the account's mitigation key, with the version it started from inside the value and the request id of
 * the last send inside `retry`; it is restored on the next visit and deleted when the server confirms the save (UX-26).
 * Save checks the fields first (the summary takes focus and nothing is sent), then holds for a file still uploading
 * (UX-30), then sends the create or update request. A 409 `base_version_moved` shows the newer version beside the draft with "Save mine as
 * version N", "Edit mine first" and "Discard mine" (7.4.4); nothing is merged.
 */
export function MitigationForm(p: MitigationFormProps): ReactElement | null {
  const router = useRouter();
  const idBase = `mit-${useId().replace(/:/g, '')}`;
  const [base, setBase] = useState<MitigationVersionView | null>(p.base);   // moves to the newer version when "Edit mine first" is chosen
  const [value, setValue] = useState<MitigationFormValue>(() => {
    const v = emptyMitigationValue(p.base);
    return p.base === null && p.initialControl != null ? { ...v, followsControl: p.initialControl } : v;
  });
  // Once drawn, the control picker stays (`controlPickerKept`); set during render below, from the list it shows.
  const [pickerShown, setPickerShown] = useState(false);
  const [errors, setErrors] = useState<FieldError[]>([]);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<ReactNode>('');
  const [alert, setAlert] = useState<{ text: string; inView?: string; retry: boolean; name?: string; maybeSaved?: true } | null>(null);
  const [conflict, setConflict] = useState<MitigationVersionView | null>(null);
  const [rawUpload, setUpload] = useState<{ uploading: string[]; failed: string[]; linkAdding?: boolean; linkNotAdded?: boolean; linkTyped?: boolean }>({ uploading: [], failed: [] });
  const [held, setHeld] = useState(false);
  // The press that is held was held for a link: once the link is added, the card says what to do next.
  const [heldForLink, setHeldForLink] = useState(false);
  // How many saves were refused for an address typed and never added: the evidence block opens its link form and says so at the box.
  const [linkRefusals, setLinkRefusals] = useState(0);
  const [notUploaded, setNotUploaded] = useState<string[]>([]);
  const [refused, setRefused] = useState(false);
  // The kept draft was deleted, in another tab or on this page. Only the person's next edit or press keeps one again, not an upload that ends.
  const [gone, setGone] = useState(false);
  const cannotKeep = refused || gone;
  const [controlNotice, setControlNotice] = useState<AddFormNotice | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [evidenceKey, setEvidenceKey] = useState(0);
  // Each answer's text is a new node, so a Retry that fails the same way is announced again.
  const [answers, setAnswers] = useState(0);
  // A Retry answered by a refusal Retry cannot fix removes the focused Retry: focus goes to the alert.
  const [focusAlert, setFocusAlert] = useState(0);
  const alertBox = useRef<HTMLParagraphElement>(null);
  const upload = useMemo(() => activeUpload(value.status, rawUpload), [value.status, rawUpload]);   // the evidence block is gone, with its uploads, unless the status is Done
  // A link whose request is out is not in `value.evidence` yet, and a save remounts the block and loses it: the save is held for it, as for a file.
  const linkOut = value.status === 'done' && rawUpload.linkAdding === true;
  // An address typed in the link box (open or folded) and never added is not in `value.evidence` either: the save does not go, and does not add it.
  const linkUnadded = value.status === 'done' && rawUpload.linkTyped === true && !linkOut;
  const store = useRef<DraftStore | null>(null);
  const retry = useRef<RetryState>(NO_RETRY);
  const savePressedAt = useRef<string | null>(null);
  const restored = useRef(false);
  const mounted = useRef(false);
  const inFlight = useRef(false);
  const key: DraftKey = useMemo(
    () => mitigationDraftTarget({ userId: p.userId, orgId: p.orgId, projectId: p.projectId, findingId: p.findingId, mitigationId: p.base?.mitigationId ?? null }),
    [p.userId, p.orgId, p.projectId, p.findingId, p.base?.mitigationId]);

  // On mount only: open the browser's draft store and restore this form's draft, if any (UX-26). A draft that started from
  // another version than the current one shows the conflict at once.
  useEffect(() => {
    if (mounted.current) return;   // a refresh gives `base` a new identity; the draft is read once
    mounted.current = true;
    // A full browser takes no new draft but still holds the earlier ones, so it is read all the same.
    const free = openDraftStore();
    store.current = free ?? openDraftStore(heldStorage());
    const r = store.current === null ? null : restoreMitigationDraft(store.current, key, new Date(), p.base);
    if (r?.kind === 'restored') {
      // The add form offers only the finding's controls, and "Use this control" wins over the draft's; both are said.
      const added = p.base === null ? addFormControl(r.value, p.initialControl ?? null, p.controls) : { value: r.value, notice: null };
      setValue(added.value); setControlNotice(added.notice); setDirty(true); setNotUploaded(r.value.uploading);
      setEvidenceKey((n) => n + 1);   // the evidence block takes its list when it opens, so it opens again with the draft's
      retry.current = r.retry; savePressedAt.current = r.savePressedAt;
      if (r.conflict !== null) setConflict(r.conflict);
    } else if (free === null) setRefused(true);
    restored.current = true;
  }, [key, p.base, p.initialControl, p.controls]);

  // Every change is written (UX-26). A refused write is said in words.
  useEffect(() => {
    if (gone) return;
    const kept = writeMitigationDraft(store.current, key, {
      restored: restored.current, dirty, conflict, base, value, upload, savePressedAt: savePressedAt.current, retry: retry.current, now: new Date(),
    });
    if (kept !== null) setRefused(!kept);
  }, [value, dirty, key, base, upload, conflict, gone]);

  useEffect(() => {
    if (!dirty || refused) return;
    return onDraftsChanged(() => { if (!store.current?.read(key, new Date())) setGone(true); });
  }, [dirty, refused, key]);

  useEffect(() => {
    if (focusAlert > 0) alertBox.current?.focus();
  }, [focusAlert]);

  const change = useCallback((patch: Partial<MitigationFormValue>) => {
    setValue((v) => ({ ...v, ...patch })); setDirty(true); setGone(false); setErrors([]); setHeld(false);
  }, []);

  // A draft is written only of a changed form.
  const kept = cannotKeep || !dirty ? KEPT_IN_FORM : KEPT_ON_DEVICE;
  /** A failure's or a slow save's line, once the draft it says is kept has been deleted or refused. */
  const said = (text: string): string => (cannotKeep ? text.replace(KEPT_ON_DEVICE, KEPT_IN_FORM) : text);
  const shownStatus = typeof status === 'string' ? said(status) : status;
  const notKept = cannotKeep ? <p>{gone ? MF.draftGone : MF.cannotKeep}</p> : null;
  /**
   * Sends the create or update request. A Retry keeps the alert, and so the Retry button itself, mounted while its own request is in
   * flight (busy, with its focus), until the answer replaces the alert or, on a save, removes it. While a
   * Retry is in flight the alert says "Saving..." in place of the failure it answers, so no stale "Not saved" line sits
   * on the page; the answer is a new text node, so the same failure again is announced again.
   */
  const post = async (body: Record<string, unknown>, usingBase: MitigationVersionView | null, left: string[], retrying = false, sent = value) => {
    if (inFlight.current) return;
    inFlight.current = true; setBusy(true);
    if (retrying) { setAlert({ text: MF.saving, retry: true }); setAnswers((n) => n + 1); } else { setAlert(null); setStatus(MF.saving); }
    try {
      const next = requestIdFor(retry.current, body);
      retry.current = next.state;
      // The id is written to the draft before the send, so a reload after a timeout retries under the same id (UX-27).
      if (store.current !== null && dirty) {
        setGone(false);
        setRefused(!store.current.write(key, { baseVersionNumber: usingBase?.versionNumber ?? null, value: { ...sent, uploading: [...upload.uploading, ...upload.failed] },
          savedAt: new Date().toISOString(), savePressedAt: savePressedAt.current, retry: retry.current }));
      }
      const url = `/api/v1/orgs/${encodeURIComponent(p.orgSlug)}/projects/${encodeURIComponent(p.projectId)}/findings/${encodeURIComponent(p.findingId)}/mitigations${usingBase === null ? '' : `/${encodeURIComponent(usingBase.mitigationId)}`}`;
      const outcome = await sendWrite<MitigationVersionView>(url, 'POST', { requestId: next.requestId, ...body }, {
        onSlow: () => (retrying ? setAlert({ text: MF.slow(kept), retry: true }) : setStatus(MF.slow(kept))),
      });
      const failed = writeFailure(outcome, kept, undefined, undefined, ACTION_FIELDS_COPY);
      if (failed === null && outcome.kind === 'saved') {
        store.current?.remove(key); retry.current = NO_RETRY; savePressedAt.current = null;
        const line = savedLine(mitigationSavedText(outcome.body, formatTime(outcome.body.receivedAt)), left);
        setDirty(false); setGone(false); setConflict(null); setHeld(false); setAlert(null); setValue(emptyMitigationValue(null)); setEvidenceKey((n) => n + 1);
        setStatus(line);
        p.onSaved?.(line);
        router.refresh();
        return;
      }
      setStatus('');
      if (retrying) setAlert(null);   // the answer to a Retry replaces the alert it was pressed in
      if (failed?.conflict?.code === 'base_version_moved' && isNewerVersion(failed.conflict.current)) {
        setConflict(failed.conflict.current);
      } else if (failed?.conflict?.code === 'base_version_moved') {
        setAlert({ text: MF.newerFirst, retry: false }); setAnswers((n) => n + 1);
        if (retrying) setFocusAlert((n) => n + 1);
      } else if (failed !== null && failed.fields.length > 0) {
        setConflict(null); setErrors(failed.fields); setAttempt((n) => n + 1);
      } else if (failed !== null) {
        // The view of two versions has no Retry button, so there the line names its own button. Both wordings are kept:
        // the view can be closed with the line still showing, and the form has Retry.
        setAlert({ text: failed.text, inView: writeFailure(outcome, kept, undefined, MF.saveMine)?.text, retry: failed.retry, name: failed.nameInText }); setAnswers((n) => n + 1);
        if (retrying && !failed.retry) setFocusAlert((n) => n + 1);
      }
    } catch (e) {
      // A fault in this page's own code after a reply: the person must not be left on "Saving...".
      setStatus('');
      // The draft may be removed by now, so the line says only that the words are in the form.
      setAlert({ text: MF.replyNotShown(KEPT_IN_FORM), retry: false, maybeSaved: true }); setAnswers((n) => n + 1);
      if (retrying) setFocusAlert((n) => n + 1);
      // Reported, not rethrown: every caller is a floating promise.
      console.error('MitigationForm: the reply to a save could not be shown', e);
      reportClientError({ kind: 'error', error: e });
    } finally {
      inFlight.current = false; setBusy(false);
    }
  };

  /**
   * The three actions of 7.4.4 (`conflictAction` decides what each does). "Save mine" checks the fields against the newer version first.
   * Discard also takes away a failure's line: its Retry would send the newer version's own text as another version.
   */
  const choose = (choice: ConflictChoice, newer: MitigationVersionView) => {
    const act = conflictAction(choice, newer, value);
    setBase(act.base); setValue(act.value); setGone(false);
    if (!act.keepDraft) { store.current?.remove(key); retry.current = NO_RETRY; setDirty(false); setEvidenceKey((n) => n + 1); setConflict(null); setAlert(null); return; }
    setDirty(true);
    if (!act.send) { setConflict(null); return; }
    const problems = mitigationFormErrors(act.value, act.base, undefined, p.asksHeld === true);
    if (problems.length > 0) { setErrors(problems); setAttempt((n) => n + 1); setConflict(null); return; }
    void post(mitigationRequestBody(act.value, act.base, p.asksHeld === true), act.base, [...upload.uploading, ...upload.failed], false, act.value);
  };

  const save = (opts: { skipGate?: boolean; retrying?: boolean } = {}) => {
    if (inFlight.current) return;   // a press while a send is in flight changes nothing
    savePressedAt.current = new Date().toISOString();
    // Before the field rules: a link on its way is evidence that is not in `value` yet, and "Attach evidence" would be false.
    // "Save without it" leaves out a file, never a link on its way.
    if (linkOut) { setHeld(true); setHeldForLink(true); return; }
    const found = mitigationFormErrors(value, base, undefined, p.asksHeld === true);
    // One line for the evidence group: the unadded address, in place of "nothing attached" when both hold (adding the link answers both).
    const problems = linkUnadded ? [...found.filter((e) => e.field !== 'closureNote'), { field: 'closureNote', message: EVIDENCE_COPY.link.typedNotAdded }] : found;
    setErrors(problems); setAttempt((n) => n + 1);
    if (linkUnadded) setLinkRefusals((n) => n + 1);
    if (problems.length > 0) return;
    const gate = saveGate(upload);
    setHeldForLink(false);
    if (!gate.send && opts.skipGate !== true) { setHeld(true); return; }
    setHeld(false);
    void post(mitigationRequestBody(value, base, p.asksHeld === true), base, opts.skipGate === true ? [...upload.uploading, ...upload.failed] : [], opts.retrying === true);
  };

  if (p.base?.status === 'cancelled') return null;   // a cancelled mitigation cannot be changed again (5.3 item 11)
  // The line about an unadded address is true only while the box holds it: once the link is sent or the box is cleared, it is not shown.
  const shown = linkUnadded ? errors : errors.filter((e) => e.message !== EVIDENCE_COPY.link.typedNotAdded);
  const err = (f: string) => shown.find((e) => e.field === f)?.message ?? null;
  // The control picker's list (`controlOptions`): the finding's controls, plus the form's own chosen control when it is outside
  // them, on an add form too, so a choice the finding stopped offering while the form was open stays visible and
  // can be set back to none instead of being sent unseen.
  const controlChoices = controlOptions(p.controls, value.followsControl, p.controlNames ?? []);
  const picker = controlPickerKept(pickerShown, controlChoices.length);
  if (picker !== pickerShown) setPickerShown(picker);
  // The unadded address is said at its box, inside the evidence group, by the evidence block: not a second time under the group.
  const closureError = err('closureNote') === EVIDENCE_COPY.link.typedNotAdded ? null : err('closureNote');
  const party = value.held ?? NOBODY;
  const due = dueDateOf(value.due);
  const later = base !== null && due !== null && due > base.dueDate;
  const gate = saveGate(upload);
  const wait = [...upload.uploading, ...upload.failed];
  // The link a held press waited for is in, and nothing else is waited for: the press was not sent by itself.
  const linkAdded = held && heldForLink && !linkOut && gate.send && rawUpload.linkNotAdded !== true;
  const id = (n: string) => `${idBase}-${n}`;

  if (conflict !== null) {
    return (
      <MitigationConflictView
        returnTo={id('h')} newer={conflict} mine={value} userId={p.userId} busy={busy} alert={alert === null ? null : { text: said(alert.inView ?? alert.text), name: alert.name }} status={shownStatus} notKept={notKept}
        onSaveMine={() => choose('save_mine', conflict)} onEditFirst={() => choose('edit_first', conflict)} onDiscard={() => choose('discard', conflict)}
      />
    );
  }

  return (
    <form method="post" className="finding-form" onSubmit={(e) => { e.preventDefault(); save(); }} noValidate aria-labelledby={id('h')}>
      <h3 id={id('h')} tabIndex={-1}>{base === null ? MF.addHeading : MF.updateHeading}</h3>
      <ErrorSummary summary={formSummary('mitigation', shown.length, kept)} errors={shown} focusKey={attempt} prefix={`${idBase}-`} />
      <fieldset className="finding-radios">
        <legend>{MF.status}</legend>
        {STATUSES.map((s) => (
          <label key={s} className="finding-radio">
            <input type="radio" name={id('status')} value={s} checked={value.status === s} onChange={() => change({ status: s })} />
            <MitigationStatusWord status={s} plain />
          </label>
        ))}
      </fieldset>
      <Field id={id('ownerUserId')} label={MF.assignedLabel} error={err('ownerUserId')} help={MF.assignedHelp}
        render={(a) => (
          <SelectBox>
            <select {...a} className={err('ownerUserId') ? 'ui-select ui-select--invalid' : 'ui-select'} name="ownerUserId" value={value.ownerUserId} onChange={(e) => change({ ownerUserId: e.target.value })}>
              <option value="">{MF.chooseAssigned}</option>
              {p.owners.map((o) => <option key={o.userId} value={o.userId}>{o.name}</option>)}
            </select>
          </SelectBox>
        )} />
      <DateBoxes id={id('dueDate')} boxId={(part) => id(part)} legend={MF.dueLegend} value={value.due}
        onChange={(part, v) => change({ due: { ...value.due, [part]: v } })} error={err('dueDate')} errorId={id('due-error')} />
      {later ? (
        <Field id={id('changeNote')} label={MF.changeNote} error={err('changeNote')}
          render={(a) => <textarea {...a} className={textareaClass(err('changeNote'))} name="changeNote" rows={2} value={value.changeNote} onChange={(e) => change({ changeNote: e.target.value })} />} />
      ) : null}
      <Field id={id('what')} label={MF.what} error={err('what')}
        render={(a) => <textarea {...a} className={textareaClass(err('what'))} name="what" rows={3} value={value.what} onChange={(e) => change({ what: e.target.value })} />}
        after={<p className="ui-count">{characterCount(charCount(value.what), TEXT_MAX)}</p>} />
      {/* No picker when there is no control to pick and none chosen: an area finding whose open lines no control covers offers
          none, and the team writes its own mitigation. Once drawn it stays. */}
      {!picker ? null : (
        <Select id={id('followsControl')} name="followsControl" label={MF.follows} error={err('followsControl') ?? undefined} value={value.followsControl ?? ''}
          placeholder={MF.noControl}
          options={controlChoices.map((c) => ({ value: c.id, label: FINDINGS_COPY.finding.namedId(c.name, c.id) }))}
          onChange={(e) => { setControlNotice(null); change({ followsControl: e.target.value === '' ? null : e.target.value }); }} />
      )}
      {controlNotice === null ? null : (
        <p role="status" className="finding-control-notice">
          {controlNotice.kind === 'applied' ? FINDINGS_COPY.areas.draftControlApplied : FINDINGS_COPY.areas.draftControlDropped} <bdi>{controlNotice.control}</bdi>
        </p>
      )}
      {p.asksHeld !== true ? null : (
        <div className="finding-held-by">
          <Checkbox id={id('depends')} name="depends" label={AF.depends} checked={party.on} onChange={(e) => change(heldPatch(value, base, { ...party, on: e.target.checked }))} />
          {!party.on ? null : (
            <>
              <Field id={id('heldBy')} label={AF.heldBy} help={AF.heldByHint} error={err('heldBy')}
                render={(a) => <input {...a} type="text" className={err('heldBy') ? 'ui-input ui-input--invalid' : 'ui-input'} name="heldBy" value={party.by} onChange={(e) => change(heldPatch(value, base, { ...party, by: e.target.value }))} />} />
              <DateBoxes id={id('askedOn')} boxId={(part) => id(`asked-${part}`)} legend={AF.askedOn} value={party.askedOn}
                onChange={(part, v) => change(heldPatch(value, base, { ...party, askedOn: { ...party.askedOn, [part]: v } }))} error={err('askedOn')} errorId={id('asked-error')} />
            </>
          )}
        </div>
      )}
      {value.status === 'done' ? (
        <fieldset id={id('closureNote')} aria-describedby={closureError ? id('closure-error') : undefined}>
          <legend>{MF.evidenceLegend}</legend>
          <EvidenceBlock
            key={evidenceKey} orgSlug={p.orgSlug} projectId={p.projectId} initial={value.evidence} disabled={busy} notUploaded={notUploaded}
            onChange={() => {}} onItemsChange={(items) => {
              // The block reports its list when it opens too: only a list that differs is a change to keep.
              if (items.map((e) => e.id).join() === value.evidence.map((e) => e.id).join()) return;
              setDirty(true); setValue((v) => ({ ...v, evidence: items }));
            }}
            onUploadState={(s) => { setUpload(s); }} unaddedLinkRefusals={linkRefusals}
          />
          <Checkbox id={id('noArtefact')} name="noArtefact" label={MF.noArtefact} checked={value.noArtefact} onChange={(e) => change({ noArtefact: e.target.checked })} />
          {value.noArtefact ? (
            <Field id={id('closureNoteText')} label={MF.noArtefactWhy} error={null}
              render={(a) => <textarea {...a} className="ui-textarea" name="closureNote" rows={2} value={value.closureNote} onChange={(e) => change({ closureNote: e.target.value })} />} />
          ) : null}
          {closureError ? <KitFieldError id={id('closure-error')} message={closureError} /> : null}
        </fieldset>
      ) : null}
      {value.status === 'cancelled' ? (
        <Field id={id('cancelReason')} label={MF.cancelReason} error={err('cancelReason')}
          render={(a) => <textarea {...a} className={textareaClass(err('cancelReason'))} name="cancelReason" rows={2} value={value.cancelReason} onChange={(e) => change({ cancelReason: e.target.value })} />} />
      ) : null}
      {held && (!gate.send || linkOut || linkAdded) ? (
        <div role="alert" className="finding-held">
          {wait.length > 0 ? <p>{MF.waitingFor} {wait.map((n, i) => <span key={n + i}>{i > 0 ? ', ' : ''}<bdi>{n}</bdi></span>)} {MF.toFinishUploading}</p> : null}
          {linkOut ? <p>{EVIDENCE_COPY.link.waiting}</p> : null}
          {linkAdded ? <p>{MF.linkAddedSave}</p> : (
            <div className="finding-actions">
              {wait.length > 0 ? <Button variant="secondary" onClick={() => save({ skipGate: true })}>{MF.saveWithout}</Button> : null}
              <Button variant="secondary" onClick={() => setHeld(false)}>{MF.cancel}</Button>
            </div>
          )}
        </div>
      ) : null}
      <div className="finding-actions">
        <Button variant="primary" type="submit" busy={busy}>{MF.save}</Button>
        {p.onClose ? <Button variant="secondary" disabled={busy} onClick={p.onClose}>{MF.close}</Button> : null}
        {/* Not beside a line that says the change may be saved, nor while a save is out or a Retry shows: that line says what is known. */}
        {dirty && !busy && !alert?.retry && !alert?.maybeSaved ? <span className="finding-unsaved">{MF.unsaved(cannotKeep)}</span> : null}
      </div>
      {notKept}
      {alert === null ? null : (
        <p role="alert" className="finding-alert" ref={alertBox} tabIndex={-1}>
          <span key={answers}><FailureText text={said(alert.text)} name={alert.name} /></span>
          {alert.retry ? <>{' '}<Button variant="secondary" size="compact" busy={busy} onClick={() => save({ skipGate: upload.uploading.length + upload.failed.length > 0, retrying: true })}>{MF.retry}</Button></> : null}
        </p>
      )}
      <StatusLine>{shownStatus}</StatusLine>
    </form>
  );
}
