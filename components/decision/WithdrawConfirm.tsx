'use client';

import { useEffect, useRef, useState, type ReactElement } from 'react';
import { useRouter } from 'next/navigation';
import type { WithdrawDecisionProps } from '@/components/decision/WithdrawDecision';
import { Button } from '@/components/ui/Button';
import { InlineConfirm } from '@/components/ui/InlineConfirm';
import { Select } from '@/components/ui/Select';
import { FieldError as FieldErrorText, FieldLabel } from '@/components/ui/TextInput';
import { requestIdFor, sendWrite, type RetryState } from '@/lib/client/retrySafeWrite';
import { REQUEST_MESSAGES, WITHDRAW_COPY, WITHDRAWAL_CODE_LABELS, WITHDRAWAL_CODES } from '@/lib/decision/copy';
import { reasonFieldError } from '@/lib/decision/rules';
import { WITHDRAW_TEXT, withdrawOutcome } from '@/lib/question/withdrawOutcome';
import type { DecisionVersionView } from '@/types/api';
import type { FieldError, WithdrawalCode } from '@/types/record';
import '@/components/question/workspaceStyles';
import '@/components/ui/textAreaStyles';
import '@/components/ui/buttonStyles';

/** The ids of the confirmation's two fields: the kit's Select takes no ref, so it is focused by its id. */
const CODE_ID = 'withdraw-code';
const REASON_ID = 'withdraw-reason';
const FIELD_ID: Readonly<Record<string, string>> = { withdrawalCode: CODE_ID, reason: REASON_ID };

/** What the confirmation holds when it is closed: Cancel loses nothing, and a request that may have arrived is sent again as the same one. */
export interface KeptWithdrawal { code: WithdrawalCode | ''; reason: string; retry: RetryState }

export type WithdrawConfirmProps = Pick<WithdrawDecisionProps, 'orgSlug' | 'projectId' | 'stage' | 'questionId' | 'current'> & {
  kept: KeptWithdrawal; onKeep: (kept: KeptWithdrawal) => void;
  /** The line of the control that says how far it is (WithdrawDecision.tsx). */
  onStatus: (text: string, withdrawn?: boolean) => void;
  /** Cancelled, or withdrawn: the button takes this form's place again. */
  close: () => void;
};

/**
 * The confirmation of a withdrawal, in the place of its button (FR-DEC-08, UX-29, UX-42). It names the question and the consequence, its button
 * repeats the action, and it holds what kind of mistake it was and the explanation, both required. Focus moves to its first field when it opens. A
 * pressed Retry stays, busy and focused, while its own request is out; after a failure that can be retried focus is on Retry, after one that cannot
 * it is on the control. Failures are said in `role="alert"`.
 */
export function WithdrawConfirm({ kept, onKeep, onStatus, close, ...p }: WithdrawConfirmProps): ReactElement {
  const router = useRouter();
  const { code, reason, retry } = kept;
  const [errors, setErrors] = useState<FieldError[]>([]);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  // A refusal by the identity gate (new terms, a password to change) links to where it is passed, as the save path does.
  const [action, setAction] = useState<{ label: string; href: string } | null>(null);
  const [canRetry, setCanRetry] = useState(false);
  // True from a press of Retry until its answer: the Retry stays mounted, busy, so focus stays on it.
  const [retrying, setRetrying] = useState(false);
  const retryButton = useRef<HTMLButtonElement | null>(null);
  const container = useRef<HTMLDivElement | null>(null);
  // Set when an answer arrives that leaves a failure: focus then goes to Retry, or to the control when there is none.
  const afterFailure = useRef(false);
  // Set when a press is refused with field errors (the browser's own check or a 422): the first field in error takes focus.
  const focusError = useRef(false);
  const closed = useRef(false);
  useEffect(() => { closed.current = false; return () => { closed.current = true; }; }, []);

  // The kit's Select takes no ref: the first field is found by its id.
  // Its code can come late, when the person is writing elsewhere: the focus then stays there.
  useEffect(() => { const a = document.activeElement; if (a === null || a === document.body) document.getElementById(CODE_ID)?.focus(); }, []);

  // Focus is moved only from inside this control or from the page body: a person who went back to the decision form while
  // the withdrawal was out keeps their place (a Retry that takes focus from a field would re-send on the next Space).
  useEffect(() => {
    if (!afterFailure.current) return;
    afterFailure.current = false;
    const active = document.activeElement;
    const onBody = active === null || active === document.body;
    if (!onBody && !(container.current?.contains(active) ?? false)) return;
    if (retryButton.current !== null) retryButton.current.focus();
    else if (onBody) container.current?.focus();
  });

  // A refused press says so where the person is: the first field in error takes focus (WCAG 3.3.1, 4.1.3), from inside
  // this control or from the body only. An error on a field the confirmation does not show leaves focus to the effect above.
  useEffect(() => {
    if (!focusError.current) return;
    focusError.current = false;
    const id = errors.length === 0 ? undefined : FIELD_ID[errors[0].field];
    const active = document.activeElement;
    const fromHere = active === null || active === document.body || (container.current?.contains(active) ?? false);
    if (id !== undefined && fromHere) document.getElementById(id)?.focus();
  });

  const err = (f: string) => errors.find((e) => e.field === f);

  async function confirm(): Promise<void> {
    const fields: FieldError[] = [];
    if (code === '' || !WITHDRAWAL_CODES.includes(code)) fields.push({ field: 'withdrawalCode', message: REQUEST_MESSAGES.withdrawalCode });
    const r = reasonFieldError(reason);
    if (r !== null) fields.push(r);
    setErrors(fields);
    if (fields.length > 0) { setRetrying(false); focusError.current = true; return; }
    const body = { stage: p.stage, baseVersionNumber: p.current.versionNumber, withdrawalCode: code, reason };
    const id = requestIdFor(retry, body);
    onKeep({ ...kept, retry: id.state });
    setBusy(true);
    setFailure('');
    setAction(null);
    onStatus(WITHDRAW_TEXT.withdrawing);
    const outcome = await sendWrite<DecisionVersionView>(
      `/api/v1/orgs/${p.orgSlug}/projects/${p.projectId}/questions/${p.questionId}/withdrawal`, 'POST', { ...body, requestId: id.requestId },
      { onSlow: () => {} },
    );
    setBusy(false);
    setRetrying(false);
    const res = withdrawOutcome(outcome, window.location.pathname);
    if (res.kind === 'withdrawn') {
      onStatus(WITHDRAW_TEXT.withdrawn, true);
      onKeep({ code: '', reason: '', retry: { requestId: null, sentBody: null } });
      close();
      router.refresh();
      return;
    }
    // Cancelled while the request was out: the answer is said on the line that is left.
    if (closed.current) { onStatus(res.kind === 'fix' ? res.fields[0].message : res.text); return; }
    onStatus('');
    afterFailure.current = true;   // a pressed Retry may be gone: focus goes to Retry, or to the control from the body
    if (res.kind === 'fix') { setErrors(res.fields); focusError.current = true; return; }
    setFailure(res.text);
    setAction(res.action ?? null);
    setCanRetry(res.retry);
  }

  return (
    // tabIndex -1: after a failure that cannot be retried, focus comes to the control rather than falling to the page.
    <div className="withdraw-decision" ref={container} tabIndex={-1}>
      <div data-inline-confirm>
        <InlineConfirm
          objectName={WITHDRAW_COPY.objectName(p.current.versionNumber, p.questionId)}
          consequence={WITHDRAW_COPY.consequence}
          actionLabel={WITHDRAW_COPY.action}
          busy={busy}
          destructive
          onConfirm={confirm}
          onCancel={close}
        >
          <Select
            id={CODE_ID} name="withdrawalCode" label={WITHDRAW_COPY.codeLabel} required placeholder={WITHDRAW_COPY.chooseOne}
            value={code} error={err('withdrawalCode')?.message}
            options={WITHDRAWAL_CODES.map((c) => ({ value: c, label: WITHDRAWAL_CODE_LABELS[c] }))}
            onChange={(e) => onKeep({ ...kept, code: e.target.value as WithdrawalCode | '' })}
          />
          {/* The reason has no count line, so the kit's TextArea (which draws one) is not used: its parts are. */}
          <div className="ui-field">
            <FieldLabel htmlFor={REASON_ID} label={WITHDRAW_COPY.reasonLabel} required />
            <textarea
              id={REASON_ID} name="reason" rows={3} value={reason}
              className={err('reason') !== undefined ? 'ui-textarea ui-textarea--invalid' : 'ui-textarea'}
              aria-invalid={err('reason') !== undefined || undefined}
              aria-describedby={err('reason') !== undefined ? 'withdraw-reason-error' : undefined}
              onChange={(e) => onKeep({ ...kept, reason: e.target.value })}
            />
            {err('reason') !== undefined ? <FieldErrorText id="withdraw-reason-error" message={err('reason')!.message} /> : null}
          </div>
        </InlineConfirm>
      </div>
      <p role="alert" data-withdraw-alert>{failure}</p>
      {/* A native link in the kit's button classes, as the save path's gate link (DecisionForm): ButtonLink is next/link. */}
      {action !== null && failure !== '' ? <a className="ui-button ui-button--secondary" href={action.href}>{action.label}</a> : null}
      {canRetry && (failure !== '' || retrying)
        ? <Button variant="secondary" ref={retryButton} busy={busy} onClick={() => { setRetrying(true); void confirm(); }}>{WITHDRAW_COPY.retry}</Button>
        : null}
    </div>
  );
}
