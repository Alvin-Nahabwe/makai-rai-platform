import type { SendOutcome } from '@/lib/client/retrySafeWrite';
import { DECISION_OUTCOME_COPY } from '@/lib/decision/outcome/copy';
import { WITHDRAWAL_OUTCOME_COPY } from '@/lib/decision/withdrawal/copy';
import { isVersionView, navigationForOutcome } from '@/lib/question/saveOutcome';
import type { DecisionVersionView } from '@/types/api';
import type { FieldError } from '@/types/record';

/**
 * The withdrawal's lines (7.4.2 S-13 row: "Withdrawing..." then "Withdrawn. The question has no current decision.";
 * failures follow the 7.4.1 pattern). `maybeArrived` is the line for every outcome where the withdrawal may have
 * been recorded (no reply, a lost reply, a 2xx that is not a version):
 * `POST /api/v1/orgs/[slug]/projects/[id]/questions/[questionId]/withdrawal` replays a repeated request id
 * (FR-DEC-07), so Retry cannot withdraw twice. The words are WITHDRAWAL_OUTCOME_COPY's.
 */
export const WITHDRAW_TEXT = WITHDRAWAL_OUTCOME_COPY;

export type WithdrawResult =
  | { kind: 'withdrawn' } | { kind: 'fix'; fields: FieldError[] }
  | { kind: 'failed'; text: string; retry: boolean; action?: { label: string; href: string } };

/**
 * What one outcome of `POST /api/v1/orgs/[slug]/projects/[id]/questions/[questionId]/withdrawal` means for the
 * withdrawal control (FR-DEC-08). A 403 that is the identity gate
 * (`acceptances_required`, `must_change_password`, the codes the save path branches on) says what to do first, with the
 * save path's own link for that case (`navigationForOutcome`, back to `here`); a 403 about the role keeps its line.
 */
export function withdrawOutcome(o: SendOutcome<DecisionVersionView>, here = ''): WithdrawResult {
  if (o.kind === 'saved') return isVersionView(o.body) ? { kind: 'withdrawn' } : { kind: 'failed', text: WITHDRAW_TEXT.maybeArrived, retry: true };
  if (o.kind === 'not_saved') return { kind: 'failed', text: WITHDRAW_TEXT.maybeArrived, retry: true };
  const { status, body } = o;
  if (status === 422) return { kind: 'fix', fields: body.fields !== undefined && body.fields.length > 0 ? body.fields : [{ field: 'reason', message: body.error }] };
  if (status === 401) return { kind: 'failed', text: WITHDRAW_TEXT.signedOut, retry: false };
  if (status === 403) {
    const gate = navigationForOutcome(o, here);
    if (gate !== null && gate.kind === 'go') {
      const terms = body.code === 'acceptances_required';
      const G = DECISION_OUTCOME_COPY.gate;
      return { kind: 'failed', text: terms ? WITHDRAW_TEXT.terms : WITHDRAW_TEXT.password, retry: false, action: { label: terms ? G.termsLink : G.passwordLink, href: gate.href } };
    }
    return { kind: 'failed', text: WITHDRAW_TEXT.forbidden, retry: false };
  }
  if (status === 409 && body.code === 'base_version_moved') return { kind: 'failed', text: WITHDRAW_TEXT.moved, retry: false };
  if (status === 409 && body.code === 'project_archived') return { kind: 'failed', text: WITHDRAW_TEXT.archived, retry: false };
  if (status === 409 && body.code === 'parts_not_held') return { kind: 'failed', text: body.error, retry: false };
  return { kind: 'failed', text: WITHDRAW_TEXT.server, retry: true };
}
