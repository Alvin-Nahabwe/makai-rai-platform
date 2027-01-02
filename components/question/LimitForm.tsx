'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, type FormEvent, type ReactElement } from 'react';
import { ErrorSummary, FailureText, StatusLine, useFindingWrite } from '@/components/findings/FindingActions';
import type { LimitRecordProps } from '@/components/question/LimitRecord';
import { Button } from '@/components/ui/Button';
import { DateField } from '@/components/ui/DateField';
import { RadioCards } from '@/components/ui/RadioCards';
import { Select } from '@/components/ui/Select';
import { TextArea } from '@/components/ui/TextArea';
import { reasonCount } from '@/lib/decision/copy';
import { REASON_MAX } from '@/lib/decision/rules';
import { DECISION_FIELDS_COPY as M } from '@/lib/findings/decisionCopy';
import { encodeDecider } from '@/lib/findings/decisionForm';
import { charCount, KEPT_IN_FORM, tooLongText } from '@/lib/findings/formRules';
import { DECIDE_COPY } from '@/lib/findings/items/form/copy';
import { OUTSIDE_ROLE_LABELS } from '@/lib/findings/labels';
import { eatDate } from '@/lib/followup/overdue';
import { LIMIT_FORM_COPY as C } from '@/lib/question/limit/form/copy';
import { limitBody, limitDraft, limitErrors, type LimitDraft } from '@/lib/question/limitForm';
import { FIELD_COPY } from '@/lib/ui/field/copy';
import { OUTSIDE_ROLES, type FieldError } from '@/types/record';
import '@/components/question/workspaceStyles';

/** What was typed and not saved, by person, question and record, so that Cancel does not lose it while the page is open. */
const typed = new Map<string, LimitDraft>();
const typedEnds = new Map<string, string>();
export const forgetLimitDrafts = (): void => { typed.clear(); typedEnds.clear(); };

const BOXES = ['leavesOpen', 'decidedBy', 'reason', 'lookAgainOn', 'goOn', 'endReason'];

/**
 * The record that nobody can answer a question any more (FR-FND-05): what stays open because of it, who decided, why, and when to look again.
 * It is a separate act from the answer, so it has its own request and its own button. A record that stands opens filled in; saving replaces it, and
 * a second button ends it. After a refusal because something changed, the page loads again beneath the form, which keeps its text.
 */
export function LimitForm({ close, ...p }: LimitRecordProps & { close: (said?: string) => void }): ReactElement {
  const router = useRouter();
  const id = `limit-${useId().replace(/:/g, '')}`;
  const [draftKey] = useState(() => [p.viewer.userId, p.projectId, p.questionId, p.record?.id ?? ''].join());
  const [draft, setDraft] = useState<LimitDraft>(() => typed.get(draftKey) ?? limitDraft(p.record));
  const [ending, setEnding] = useState(false);
  const [endReason, setEndReason] = useState(() => typedEnds.get(draftKey) ?? '');
  const [errors, setErrors] = useState<FieldError[]>([]);
  const [attempt, setAttempt] = useState(0);
  const form = useRef<HTMLFormElement | null>(null);
  const url = `/api/v1/orgs/${encodeURIComponent(p.orgSlug)}/projects/${encodeURIComponent(p.projectId)}/item-decisions`;
  const save = useFindingWrite(url, KEPT_IN_FORM, p.record === null ? C.submit : C.submitChange, M);
  const end = useFindingWrite(`${url}/${encodeURIComponent(p.record?.id ?? '')}/end`, KEPT_IN_FORM, C.end, M);
  const w = ending ? end : save;
  const at = { questionId: p.questionId, answerNumber: p.answerNumber, inUse: p.inUse, replaces: p.record?.id ?? null };
  const members = p.members.some((m) => m.userId === p.viewer.userId) ? p.members : [p.viewer, ...p.members];
  const refused = (w.failure?.fields ?? []).map((e) => (ending && e.field === 'reason' ? { ...e, field: 'endReason' } : e));
  const onPage = (field: string) => BOXES.includes(field) && (field !== 'goOn' || p.inUse);
  const all = [...errors, ...refused];
  const err = (f: string) => all.find((e) => e.field === f)?.message;
  // Something changed that the form cannot know: the page loads again beneath it.
  const stale = w.failure !== null && (w.failure.stale === true || refused.some((e) => !onPage(e.field)));
  useEffect(() => { if (stale) router.refresh(); }, [stale, router]);
  const opened = useRef(false);
  useEffect(() => {
    // The code can come late, when the person is writing elsewhere: the form then leaves the focus there.
    const here = opened.current || document.activeElement === null || document.activeElement === document.body;
    opened.current = true;
    if (here) form.current?.querySelector<HTMLElement>('textarea')?.focus();
  }, [ending]);

  const change = (to: Partial<LimitDraft>) => { const next = { ...draft, ...to }; typed.set(draftKey, next); setDraft(next); setErrors([]); w.clearFailure(); };
  const send = async (event: FormEvent) => {
    event.preventDefault();
    const n = charCount(endReason);
    const found = !ending ? limitErrors(draft, { today: eatDate(new Date()), inUse: p.inUse, people: members.map((m) => m.userId) })
      : n === 0 ? [{ field: 'endReason', message: M.reason }] : n > REASON_MAX ? [{ field: 'endReason', message: tooLongText(n, REASON_MAX) }] : [];
    w.clearFailure(); setErrors(found); setAttempt((a) => a + 1);
    if (found.length > 0) return;
    if (await w.send(ending ? { reason: endReason.trim() } : limitBody(draft, at)) === null) { setAttempt((a) => a + 1); return; }
    typed.delete(draftKey);
    typedEnds.delete(draftKey);
    close(ending ? C.ended : C.saved);
    router.refresh();
  };
  const target = (field: string): string | null => (!onPage(field) ? null : `${id}-${field}${field === 'lookAgainOn' ? '-day' : ''}`);
  const area = (f: 'leavesOpen' | 'reason', label: string, hint: string) => (
    <TextArea id={`${id}-${f}`} name={f} label={label} hint={hint} required rows={3} maxLength={REASON_MAX} count={(k) => reasonCount(k)} error={err(f)} value={draft[f]} onChange={(e) => change({ [f]: e.target.value })} />
  );
  const [heading, submit] = ending ? [C.headingEnd, C.end] : p.record === null ? [C.heading, C.submit] : [C.headingChange, C.submitChange];
  const choices = Object.entries(C.goOnChoices).map(([value, label], i) => ({ value, label, id: i === 0 ? `${id}-goOn` : undefined }));

  return (
    <form method="post" ref={form} className="limit-form" onSubmit={(e) => { void send(e); }} noValidate aria-labelledby={`${id}-h`}>
      <h3 id={`${id}-h`}>{heading}</h3>
      <p className="answer-parts__lead">{ending ? C.endLead : C.lead}</p>
      <ErrorSummary summary={DECIDE_COPY.summary(all.length)} errors={all} focusKey={attempt} target={target} />
      {ending ? (
        <TextArea id={`${id}-endReason`} name="endReason" label={C.endWhy} hint={C.endWhyHint} required rows={2} maxLength={REASON_MAX} count={(k) => reasonCount(k)} error={err('endReason')} value={endReason}
          onChange={(e) => { typedEnds.set(draftKey, e.target.value); setEndReason(e.target.value); setErrors([]); w.clearFailure(); }} />
      ) : (
        <>
          {area('leavesOpen', C.leavesOpen, C.leavesOpenHint)}
          <Select id={`${id}-decidedBy`} name="decidedBy" label={DECIDE_COPY.decidedBy} error={err('decidedBy')} value={draft.decidedBy} placeholder={DECIDE_COPY.choose} onChange={(e) => change({ decidedBy: e.target.value })}
            options={members.map((m) => ({ value: encodeDecider({ kind: 'member', userId: m.userId }), label: m.userId === p.viewer.userId ? DECIDE_COPY.you(m.name) : m.name }))}
            groups={[{ label: DECIDE_COPY.outsideGroup, options: OUTSIDE_ROLES.map((role) => ({ value: encodeDecider({ kind: 'outside_role', role }), label: DECIDE_COPY.outside(OUTSIDE_ROLE_LABELS[role]) })) }]} />
          {area('reason', C.reason, C.reasonHint)}
          <DateField idPrefix={`${id}-lookAgainOn`} legend={C.lookAgainOn} hint={C.lookAgainHint} required error={err('lookAgainOn')} value={draft.lookAgainOn} onChange={(lookAgainOn) => change({ lookAgainOn })} />
          {!p.inUse ? null : <RadioCards name={`${id}-goOn`} legend={`${C.goOn} ${FIELD_COPY.required}`} required error={err('goOn')} value={draft.goOn} options={choices} onChange={(goOn) => change({ goOn })} />}
        </>
      )}
      <div className="limit-form__actions">
        <Button variant="primary" type="submit" busy={w.phase !== 'idle'}>{submit}</Button>
        <Button variant="secondary" onClick={() => (ending ? (setEnding(false), setErrors([])) : close())}>{C.cancel}</Button>
        {ending || p.record === null ? null : <Button variant="quiet" onClick={() => { setErrors([]); save.clearFailure(); setEnding(true); }}>{C.end}</Button>}
      </div>
      {w.failure !== null && refused.length === 0 ? <p role="alert">{w.failure.stale === true ? C.changed : <FailureText text={w.failure.text} name={w.failure.nameInText} />}</p> : null}
      <StatusLine>{w.phase === 'saving' ? C.saving : w.phase === 'slow' ? C.slow : ''}</StatusLine>
    </form>
  );
}
