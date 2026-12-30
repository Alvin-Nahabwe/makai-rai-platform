'use client';

import { useEffect, useRef, useState, type ReactElement } from 'react';
import { FormOnDemand } from '@/components/decision/FormOnDemand';
import type { KeptWithdrawal, WithdrawConfirmProps } from '@/components/decision/WithdrawConfirm';
import { WITHDRAW_COPY } from '@/lib/decision/copy';
import type { DecisionVersionView } from '@/types/api';
import type { Stage } from '@/types/record';
import '@/components/question/workspaceStyles';

export type WithdrawDecisionProps = {
  orgSlug: string; projectId: string; stage: Stage; questionId: string; current: DecisionVersionView; canWithdraw: boolean;
  /** S-12 holds the control in its "More" menu; S-13 shows it as it is. */
  inMoreMenu?: boolean;
  load?: () => Promise<{ WithdrawConfirm: (p: WithdrawConfirmProps) => ReactElement }>;
};

const fetchConfirm: NonNullable<WithdrawDecisionProps['load']> = () => import('@/components/decision/WithdrawConfirm');

/**
 * Withdraw this decision (FR-DEC-08, UX-29, UX-42), on S-12 and S-13: a new version with status "withdrawn", through
 * `POST /api/v1/orgs/[slug]/projects/[id]/questions/[questionId]/withdrawal`. The button, the confirmation it opens (WithdrawConfirm.tsx, fetched at
 * the press) and the result line, which has the focus after a withdrawal. Nothing is shown when the person may not withdraw this version (an
 * assessor may withdraw only a version they entered; owners and admins any): the server refuses anyway. The status is said in this component's own
 * `role="status"`.
 */
export function WithdrawDecision({ load = fetchConfirm, ...p }: WithdrawDecisionProps): ReactElement | null {
  // `done`: the line says that the decision was withdrawn.
  const [{ text: status, done }, setLine] = useState({ text: '', done: false });
  const setStatus = (text: string, withdrawn = false): void => setLine({ text, done: withdrawn });
  const [kept, setKept] = useState<KeptWithdrawal>({ code: '', reason: '', retry: { requestId: null, sentBody: null } });
  const [seenCurrentId, setSeenCurrentId] = useState(p.current.id);
  const result = useRef<HTMLParagraphElement | null>(null);

  // After a withdrawal the control is gone (the question has no decision left to withdraw), so focus, which was in the
  // confirmation, moves to the result line instead of falling to the page: once when the reply comes (after the
  // confirmation has given focus back to its button), and again when the refresh brings the withdrawn version and the
  // line is the only thing left. A child's effects run before these, so the line is last.
  // The refresh shortens the page above the line (by 370 px at 320 by 568, measured 14 Nov 2026), and focus's own scroll
  // follows html's smooth scrolling, so the focused line sat above the viewport until that animation ended. It is
  // focused without a scroll and brought into view at once (instant), above the save bar by the page's scroll padding,
  // and again on the next frame in case layout moved after this commit.
  useEffect(() => {
    if (!done) return;
    const line = result.current;
    if (line === null) return;
    line.focus({ preventScroll: true });
    const show = () => { if (document.activeElement === line) line.scrollIntoView({ block: 'nearest', behavior: 'instant' }); };
    show();
    requestAnimationFrame(show);
  }, [done, p.current.id]);

  // A later version that is not a withdrawal (a new decision saved after one) makes the last result stale.
  if (p.current.id !== seenCurrentId) {
    setSeenCurrentId(p.current.id);
    if (p.current.status !== 'withdrawn') setStatus('');
  }

  if (!p.canWithdraw || p.current.status === 'withdrawn') {
    return status === '' ? null : <p role="status" data-withdraw-status tabIndex={-1} ref={result}>{status}</p>;
  }
  const control = (
    <div>
      <FormOnDemand label={WITHDRAW_COPY.trigger} load={load} onOpen={() => setStatus('')}>
        {({ WithdrawConfirm }, close) => <WithdrawConfirm orgSlug={p.orgSlug} projectId={p.projectId} stage={p.stage} questionId={p.questionId} current={p.current} kept={kept} onKeep={setKept} onStatus={setStatus} close={close} />}
      </FormOnDemand>
      <p role="status" data-withdraw-status tabIndex={-1} ref={result}>{status}</p>
    </div>
  );
  return p.inMoreMenu ? <details className="more-menu"><summary>{WITHDRAW_COPY.more}</summary>{control}</details> : control;
}
