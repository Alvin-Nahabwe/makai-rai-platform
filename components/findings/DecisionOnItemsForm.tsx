'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { EvidenceBlock } from '@/components/evidence/EvidenceBlock';
import { ExceptionFields } from '@/components/findings/ExceptionFields';
import { DateBoxes, ErrorSummary, FailureText, Field, StatusLine, useFindingWrite } from '@/components/findings/FindingActions';
import { Button } from '@/components/ui/Button';
import { CheckboxGroup } from '@/components/ui/Checkbox';
import { InlineConfirm } from '@/components/ui/InlineConfirm';
import { RadioCards } from '@/components/ui/RadioCards';
import { Select } from '@/components/ui/Select';
import { FieldError as KitFieldError } from '@/components/ui/TextInput';
import { DECISION_FIELDS_COPY } from '@/lib/findings/decisionCopy';
import { eatDate } from '@/lib/followup/overdue';
import { formatDay } from '@/lib/format/dates';
import { decisionBody, decisionFormErrors, emptyDecision, encodeDecider, type DecisionDraft, type DecisionFormKind } from '@/lib/findings/decisionForm';
import { exceptionWill } from '@/lib/findings/exceptionForm';
import { characterCount, charCount, dueDateOf, KEPT_IN_FORM, TEXT_MAX } from '@/lib/findings/formRules';
import type { Barred } from '@/lib/findings/itemPage';
import { DECIDE_COPY as C } from '@/lib/findings/items/form/copy';
import { OUTSIDE_ROLE_LABELS } from '@/lib/findings/labels';
import { OUTSIDE_ROLES, type FieldError } from '@/types/record';
import type { DecisionBearer, EvidenceItemView } from '@/types/api';
import './Findings.css';

/**
 * A question that a decision can be about. `standing`: the decision that this one would replace, in the page's words. `comesBack`: once it no longer
 * applies, the question is listed as not examined. `notDue`: its moment has not come; the sentence for one such question is true of the others chosen with it.
 */
export interface FormQuestion { itemId: string; answerNumber: number; sentence: string; standing: string | null; comesBack: boolean; notDue: boolean; href: string | null }
export interface DecisionFormProps {
  orgSlug: string; projectId: string; findingId: string; kind: DecisionFormKind;
  /** The decision that ends, for `kind: 'end'`, and what it is about. */
  decisionId?: string; about?: string;
  /** What the decision can be about; null where it is about the whole finding or about a decision. */
  questions: FormQuestion[] | null;
  /** The page does not offer this any more: what it was about has changed meanwhile. */
  gone: boolean;
  members: Array<{ userId: string; name: string }>; viewer: { userId: string; name: string };
  barred: Barred;
  /** False where the person has gone on to another box while the form was fetched: it then opens without taking the focus. */
  takesFocus?: boolean;
  /** `comesBack`: the question of a problem taken off is listed again at once, as not examined. */
  onSaved: (comesBack: boolean) => void; onCancel: () => void;
}

const dayAfter = (day: string): string => formatDay(new Date(Date.parse(`${day}T00:00:00.000Z`) + 86_400_000).toISOString().slice(0, 10));

/** What the page will say once this is saved, and from which day it is open again; null while the person has not said enough. */
export function consequence(kind: DecisionFormKind, d: DecisionDraft, notDue = false): string | null {
  const last = dueDateOf(d.lastDay);
  switch (kind) {
    case 'end': return C.will.end;
    case 'no_longer_applies': return C.will.no_longer_applies;
    case 'not_examining': return last === null ? C.will.not_examining : C.will[notDue ? 'not_examiningUntilLater' : 'not_examiningUntil'](formatDay(last), dayAfter(last));
    case 'accepted': return last === null ? null : C.will[d.bearer === 'project' ? (notDue ? 'acceptedProjectLater' : 'acceptedProject') : notDue ? 'acceptedLater' : 'accepted'](formatDay(last), dayAfter(last));
    case 'exception': return exceptionWill(d, eatDate(new Date()), notDue);
  }
}

/**
 * The form of one decision about open questions, or about a finding as a whole (FR-FND-05): accept as a risk, go on without examining, say that
 * it no longer applies, record an exception, end a decision. Every rule is the server's; `decisionFormErrors` says the same before a round trip.
 *
 * What was typed is kept until it is saved or cancelled. When something changed meanwhile the page is loaded again beneath the form, which then
 * holds the new answers' numbers, so a second press decides on what the person can see. A question that is over leaves the form, and the one that is
 * left then is not chosen for the person.
 */
export function DecisionOnItemsForm(p: DecisionFormProps): ReactElement {
  const router = useRouter();
  const id = `decide-${useId().replace(/:/g, '')}`;
  const { kind } = p;
  const whole = p.questions === null;
  const questions = p.questions ?? [];
  // Needs no tick: the one question that the form was opened for.
  const [openedFor] = useState(questions.length === 1 ? questions[0].itemId : null);
  const only = questions.length === 1 && questions[0].itemId === openedFor ? questions[0] : null;
  const [draft, setDraft] = useState<DecisionDraft>(emptyDecision);
  const [records, setRecords] = useState<EvidenceItemView[]>([]);
  const [upload, setUpload] = useState({ uploading: [] as string[], failed: [] as string[], linkAdding: false, linkNotAdded: false, linkTyped: false });
  const [linkRefusals, setLinkRefusals] = useState(0);
  const [errors, setErrors] = useState<FieldError[]>([]);
  const [attempt, setAttempt] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const stored = useRef(false);
  const [isStored, setIsStored] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const base = `/api/v1/orgs/${encodeURIComponent(p.orgSlug)}/projects/${encodeURIComponent(p.projectId)}`;
  const url = kind === 'exception' ? `${base}/exceptions` : kind === 'end' ? `${base}/item-decisions/${encodeURIComponent(p.decisionId ?? '')}/end` : `${base}/item-decisions`;
  const w = useFindingWrite(url, KEPT_IN_FORM, C.submit[kind], DECISION_FIELDS_COPY);

  // The project's form can leave one choice only: it follows the page, not what was chosen before it changed.
  const value: DecisionDraft = {
    ...draft, items: only !== null ? [only.itemId] : draft.items.filter((i) => questions.some((q) => q.itemId === i)),
    bearer: kind === 'accepted' && p.barred !== null ? 'other_people' : draft.bearer, evidenceId: records[0]?.id ?? null,
  };
  const change = (to: Partial<DecisionDraft>) => { setDraft((d) => ({ ...d, ...to })); setErrors([]); setConfirming(false); w.clearFailure(); };
  const all = [...errors, ...(w.failure?.fields ?? [])];
  const err = (f: string): string | null => all.find((e) => e.field === f)?.message ?? null;
  /** The boxes this form shows now. A refusal of anything else is said without a link. */
  const boxes: readonly string[] = [
    ...(whole || only !== null ? [] : ['items']), 'reason', ...(kind === 'end' ? [] : ['decidedBy', 'code', 'goOnWithout', 'bringBack', 'lastDay', 'reference', 'evidenceId', 'body', 'coverage', 'covers']),
    ...(p.barred === null ? ['bearer'] : []), ...(kind === 'exception' || value.bearer === 'other_people' ? ['inCharge', 'onBehalfOf', 'decidedOn'] : []),
  ];
  const nothingLeft = p.gone || (!whole && questions.length === 0);

  useEffect(() => { if (p.takesFocus !== false) form.current?.querySelector<HTMLElement>('input, select, textarea')?.focus(); }, []);   // eslint-disable-line react-hooks/exhaustive-deps -- the opening only
  useEffect(() => { if (confirming) form.current?.querySelector<HTMLElement>('.ui-confirm__actions button')?.focus(); }, [confirming]);

  const send = async () => {
    if (stored.current) return;
    const sent = await w.send(decisionBody(kind, value, whole ? { findingId: p.findingId } : { items: questions.map((q) => ({ itemId: q.itemId, answerNumber: q.answerNumber })) }));
    // A refusal that names a box takes the focus to the summary.
    if (sent === null) { setConfirming(false); setAttempt((n) => n + 1); return; }
    stored.current = true; setIsStored(true);
    p.onSaved(comesBack);
  };
  const submit = () => {
    const found = decisionFormErrors(kind, value, { today: eatDate(new Date()), whole });
    const record = upload.uploading.length > 0 || upload.linkAdding ? C.uploading : upload.failed.length > 0 ? C.recordFailed : upload.linkTyped ? C.linkNotAdded : records.length > 1 ? C.oneRecord : null;
    const problems = record === null ? found : [...found, { field: 'evidenceId', message: record }];
    if (upload.linkTyped) setLinkRefusals((n) => n + 1);
    w.clearFailure(); setErrors(problems); setAttempt((n) => n + 1);
    if (problems.length > 0) return;
    if (kind === 'no_longer_applies') setConfirming(true); else void send();
  };
  // A refusal because something changed, or one that the form did not foresee: the page beneath it is loaded again, and the form stays with its text.
  const stale = w.failure !== null && (w.failure.stale === true || w.failure.fields.length > 0);
  useEffect(() => { if (stale) router.refresh(); }, [stale, router]);

  const area = (f: 'reason' | 'goOnWithout' | 'bringBack', label: string, hint?: string, rows = 3) => (
    <Field id={`${id}-${f}`} label={label} help={hint} error={err(f)}
      render={(a) => <textarea {...a} className={err(f) ? 'ui-textarea ui-textarea--invalid' : 'ui-textarea'} name={f} rows={rows} value={draft[f]} onChange={(e) => change({ [f]: e.target.value })} />}
      after={<p className="ui-count">{characterCount(charCount(draft[f]), TEXT_MAX)}</p>} />
  );
  const line = (f: 'inCharge' | 'onBehalfOf' | 'reference', label: string, hint?: string) => (
    <Field id={`${id}-${f}`} label={label} help={hint} error={err(f)}
      render={(a) => <input {...a} type="text" className={err(f) ? 'ui-input ui-input--invalid' : 'ui-input'} name={f} value={draft[f]} onChange={(e) => change({ [f]: e.target.value })} />} />
  );
  const day = (f: 'lastDay' | 'decidedOn', legend: string) => (
    <DateBoxes id={`${id}-${f}`} boxId={(part) => `${id}-${f}-${part}`} legend={legend} value={draft[f]} error={err(f)} errorId={`${id}-${f}-error`}
      onChange={(part, v) => change({ [f]: { ...draft[f], [part]: v } })} />
  );
  /** A choice of one. The wrapper takes the focus that a line of the error summary sends to it. */
  const choice = (f: 'bearer' | 'code', legend: string, options: Array<{ value: string; label: string; help?: string }>, chosen: string, hint?: ReactNode) => (
    <div id={`${id}-${f}`} tabIndex={-1}>
      <RadioCards name={`${id}-${f}`} legend={legend} legendHint={hint} options={options} value={chosen} error={err(f) ?? undefined} onChange={(v) => change({ [f]: v } as Partial<DecisionDraft>)} />
    </div>
  );
  const decider = (
    <Select id={`${id}-decidedBy`} name="decidedBy" label={C.decidedBy} error={err('decidedBy') ?? undefined} value={draft.decidedBy} placeholder={C.choose} onChange={(e) => change({ decidedBy: e.target.value })}
      options={[
        { value: encodeDecider({ kind: 'member', userId: p.viewer.userId }), label: C.you(p.viewer.name) },
        ...p.members.filter((m) => m.userId !== p.viewer.userId).map((m) => ({ value: encodeDecider({ kind: 'member', userId: m.userId }), label: m.name })),
      ]}
      groups={[{ label: C.outsideGroup, options: OUTSIDE_ROLES.map((r) => ({ value: encodeDecider({ kind: 'outside_role', role: r }), label: C.outside(OUTSIDE_ROLE_LABELS[r]) })) }]} />
  );
  // Opened for its error, it stays open when the error is gone.
  const recordBox = useRef<HTMLDetailsElement>(null);
  const recordError = err('evidenceId') !== null;
  useEffect(() => { if (recordError && recordBox.current !== null) recordBox.current.open = true; }, [recordError]);
  const record = (
    <details className="finding-history" ref={recordBox}>
      <summary>{kind === 'exception' ? C.recordException : C.record}</summary>
      <fieldset id={`${id}-evidenceId`} tabIndex={-1} aria-label={kind === 'exception' ? C.recordException : C.record}>
        {kind === 'exception' ? <p className="finding-note">{C.recordExceptionHint}</p> : null}
        {err('evidenceId') === null ? null : <KitFieldError id={`${id}-evidenceId-error`} message={err('evidenceId') as string} />}
        <EvidenceBlock orgSlug={p.orgSlug} projectId={p.projectId} initial={[]} disabled={w.phase !== 'idle'} onChange={() => {}} unaddedLinkRefusals={linkRefusals}
          onItemsChange={(items) => { setRecords(items); setErrors((now) => now.filter((e) => e.field !== 'evidenceId')); }} onUploadState={setUpload} />
      </fieldset>
    </details>
  );
  const projectForm = <a href={`/orgs/${p.orgSlug}/projects/${p.projectId}/edit`}>{C.projectForm}</a>;
  const chosen = questions.filter((q) => value.items.includes(q.itemId));
  const will = consequence(kind, value, chosen.some((q) => q.notDue));
  const comesBack = kind === 'no_longer_applies' && chosen.some((q) => q.comesBack);

  return (
    <form method="post" ref={form} className="finding-form" onSubmit={(e) => { e.preventDefault(); submit(); }} noValidate aria-labelledby={`${id}-h`}>
      <h3 id={`${id}-h`}>{C.heading[kind]}</h3>
      {kind !== 'no_longer_applies' ? null : <p>{C.fixed}{only?.href ? <>{' '}<a href={only.href}>{C.fixedLink}</a></> : null}</p>}
      <ErrorSummary summary={C.summary(all.length)} errors={all} focusKey={attempt} target={(field) => (boxes.includes(field) ? `${id}-${field}${field === 'lastDay' || field === 'decidedOn' ? '-day' : ''}` : null)} />
      {kind === 'end' ? (p.about === undefined ? null : <p>{C.one} <strong>{p.about}</strong></p>)
        : only !== null ? <p>{C.one} <strong>{only.sentence}</strong>{only.standing === null ? null : <> {C.replaces(only.standing)}</>}</p>
          : questions.length === 0 ? null : (
            <div id={`${id}-items`} tabIndex={-1}>
              <CheckboxGroup name={`${id}-items`} legend={C.questions[kind]} legendHint={C.onlyTicked} values={value.items} onChange={(items) => change({ items })} error={err('items') ?? undefined}
                options={questions.map((q) => ({ value: q.itemId, label: q.sentence, hint: q.standing === null ? undefined : C.alreadyDecided(q.standing) }))} />
            </div>
          )}
      {kind !== 'accepted' ? null : (
        <>
          {p.barred !== null ? <p>{p.barred === 'in_use' ? C.barredInUse : C.barredNoStage} {projectForm}</p> : choice('bearer', C.affected, [
            { value: 'project' satisfies DecisionBearer, label: C.project, help: C.projectHint }, { value: 'other_people' satisfies DecisionBearer, label: C.others, help: C.othersHint },
          ], value.bearer)}
          {value.bearer !== 'other_people' ? null : <>{line('inCharge', C.inCharge, C.inChargeHint)}{line('onBehalfOf', C.onBehalfOf, C.onBehalfOfHint)}{day('decidedOn', C.acceptedOn)}</>}
        </>
      )}
      {kind !== 'not_examining' ? null : <>{area('goOnWithout', C.goOnWithout, C.goOnWithoutHint, 2)}{area('bringBack', C.bringBack, undefined, 2)}</>}
      {kind !== 'no_longer_applies' ? null : choice('code', C.code, [{ value: 'not_done_any_more', label: C.stopped }, { value: 'recorded_by_mistake', label: C.mistake, help: C.mistakeHint }], draft.code)}
      {kind !== 'exception' ? null : (
        <ExceptionFields prefix={`${id}-`} value={draft} error={(f) => err(f) ?? undefined} onChange={change} letter={record} />
      )}
      {kind === 'accepted' || kind === 'not_examining' || kind === 'no_longer_applies' ? <>{decider}{area('reason', C.why[kind])}</> : null}
      {kind === 'end' ? area('reason', C.why.end, undefined, 2) : null}
      {kind !== 'accepted' ? null : <>{day('lastDay', C.lastDay)}{line('reference', value.bearer === 'other_people' ? C.referenceOthers : C.reference, C.referenceHint)}{record}</>}
      {kind !== 'not_examining' ? null : <>{day('lastDay', C.lastDayOptional)}<p className="finding-note">{C.lastDayOptionalHint}</p></>}
      {will === null ? null : <p id={`${id}-will`} className="finding-will">{comesBack ? C.will.comesBack : will}</p>}
      {confirming ? (
        <InlineConfirm objectName={C.confirm.title} consequence={C.confirm.consequence} actionLabel={C.confirm.action} destructive busy={w.phase !== 'idle' || isStored}
          onConfirm={send} onCancel={() => { setConfirming(false); requestAnimationFrame(() => form.current?.querySelector<HTMLElement>('button[type="submit"]')?.focus()); }} />
      ) : (
        <div className="finding-actions">
          {/* With nothing left to decide on there is only the text to take along. */}
          {nothingLeft ? null : <Button variant="primary" type="submit" busy={w.phase !== 'idle' || isStored} aria-describedby={will === null ? undefined : `${id}-will`}>{C.submit[kind]}</Button>}
          <Button variant="secondary" onClick={p.onCancel}>{C.cancel}</Button>
        </div>
      )}
      {nothingLeft && !isStored ? <p role="alert" className="finding-alert">{kind === 'not_examining' && p.barred !== null ? C.barredNow : C.nothingLeft}</p>
        : w.failure !== null && w.failure.fields.length === 0 ? <p role="alert" className="finding-alert"><FailureText text={w.failure.text} name={w.failure.nameInText} /></p> : null}
      <StatusLine>{w.phase === 'saving' ? C.saving : w.phase === 'slow' ? C.slow : ''}</StatusLine>
    </form>
  );
}
