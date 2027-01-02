import { ValidationFailed } from '@/lib/http/errors';
import { isRequestId } from '@/lib/data/idempotency';
import { REQUEST_MESSAGES, M11, WITHDRAWAL_CODES } from '@/lib/decision/copy';
import { reasonFieldError, SCOPES, STATUSES } from '@/lib/decision/rules';
import { DECISION_FIELDS_COPY } from '@/lib/findings/decisionCopy';
import { parseExceptionBoxes } from '@/lib/findings/itemDecisionRules';
import { STAGES, type AnswerParts, type Decider, type DecisionStatus, type FieldError, type ReasonCode, type ScopeAnswer, type Stage, type WithdrawalCode } from '@/types/record';
import type { SaveDecisionBody, WithdrawDecisionRequest } from '@/types/api';

/**
 * The shape check of the two decision request bodies, server only. A route
 * runs it on what `readJsonBody` (lib/http/jsonBody.ts) read, before anything else uses the body, and digests
 * what it returns, so a body that is not an object, a number that is not an integer (which `requestDigest` would throw on)
 * or a field of the wrong type answers 422 naming the field instead of 500.
 *
 * It checks types only; what the values mean (the question, the reason code, the decider) is checked by the
 * service against the running content and the organisation. It returns a new object holding exactly the
 * request's own keys, so an unknown key the client sends (`enteredById`, `receivedAt`) reaches neither the
 * digest nor the row (FR-DEC-09). Every faulty field is named in one `ValidationFailed`.
 */

type Json = Record<string, unknown>;

/** The most evidence items one decision attaches. */
const EVIDENCE_MAX = 100;

function asObject(json: unknown): Json {
  if (typeof json !== 'object' || json === null || Array.isArray(json)) {
    throw new ValidationFailed([{ field: 'body', message: REQUEST_MESSAGES.body }]);
  }
  return json as Json;
}

const isString = (v: unknown): v is string => typeof v === 'string';
const isStringArray = (v: unknown): v is string[] => Array.isArray(v) && v.every(isString);
const isPositiveInteger = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 1;
const oneOf = <T extends string>(list: readonly T[]) => (v: unknown): v is T => isString(v) && (list as readonly string[]).includes(v);

const isStage = oneOf<Stage>(STAGES);
const isStatus = oneOf<DecisionStatus>(STATUSES);
const isScope = oneOf<ScopeAnswer>(SCOPES);
const isWithdrawalCode = oneOf<WithdrawalCode>(WITHDRAWAL_CODES);

/** A part's name as the content writes one. Anything else is refused here: two names that NFC makes equal have no digest. */
const PART_NAME = /^[a-z][a-z0-9_]{0,39}$/;
const isTextMap = (v: unknown): v is Record<string, string> =>
  typeof v === 'object' && v !== null && !Array.isArray(v) && Object.entries(v).every(([k, t]) => PART_NAME.test(k) && isString(t));
/** The two lists of an answer's parts and no other key. Which parts and codes the question has is the service's check, by name. */
function isParts(v: unknown): v is AnswerParts {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false;
  const p = v as Json;
  return Object.keys(p).length === 2 && isTextMap(p.codes) && isTextMap(p.texts);
}

function isDecider(v: unknown): v is Decider {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false;
  const d = v as Json;
  return (d.kind === 'member' && isString(d.userId)) || (d.kind === 'outside_role' && isString(d.role));
}

/** Copies a decider holding only its own keys. */
function decider(d: Decider): Decider {
  return d.kind === 'member' ? { kind: 'member', userId: d.userId } : { kind: 'outside_role', role: d.role };
}

/** The reply to the question that an answer under a standing decision asks: the decision it is about, and one of three words. */
function isStanding(v: unknown): v is NonNullable<SaveDecisionBody['standing']> {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false;
  const s = v as Json;
  return isString(s.decisionId) && s.decisionId !== '' && (s.reply === 'yes' || s.reply === 'no' || s.reply === 'not_sure');
}

export function parseSaveDecisionRequest(json: unknown): SaveDecisionBody {
  const b = asObject(json);
  const errors: FieldError[] = [];
  const check = (ok: boolean, field: string, message: string) => { if (!ok) errors.push({ field, message }); };
  check(isRequestId(b.requestId), 'requestId', REQUEST_MESSAGES.requestId);
  check(isStage(b.stage), 'stage', REQUEST_MESSAGES.stage);
  check(isString(b.questionId) && b.questionId !== '', 'questionId', REQUEST_MESSAGES.questionId);
  check(b.baseVersionNumber === null || isPositiveInteger(b.baseVersionNumber), 'baseVersionNumber', REQUEST_MESSAGES.baseVersionNumber);
  // Missing: a page of a build that did not send it, whose questions may be an earlier version's.
  check(isString(b.contentSemver), 'contentSemver', REQUEST_MESSAGES.contentSemver);
  check(b.status === null || isStatus(b.status), 'status', M11.status);
  check(b.scopeAnswer === null || isScope(b.scopeAnswer), 'scopeAnswer', M11.scopeAnswer);
  check(isStringArray(b.optionsInPlace), 'optionsInPlace', REQUEST_MESSAGES.optionsNotOfQuestion);
  check(b.reasonCode === null || isString(b.reasonCode), 'reasonCode', M11.reasonCodeNotAllowed);
  // A missing reason is read as '', so the request's type stays string. Whether one is required (only for not
  // applicable) is decided later, by `validateDecisionFields`.
  const reason = b.reason === undefined ? '' : b.reason;
  check(isString(reason), 'reason', M11.reasonMissing);
  check(b.parts === undefined || isParts(b.parts), 'parts', REQUEST_MESSAGES.parts);
  check(isDecider(b.decidedBy), 'decidedBy', M11.decidedBy);
  check(isString(b.declaredDate), 'declaredDate', M11.yearMissing);
  check(isStringArray(b.evidenceIds), 'evidenceIds', REQUEST_MESSAGES.evidenceIds);
  // Evidence only: a bound before the service builds a query over the ids. optionsInPlace needs none here: in
  // validateDecisionFields it must be distinct options of the question, so the question's list bounds it.
  if (isStringArray(b.evidenceIds) && b.evidenceIds.length > EVIDENCE_MAX) errors.push({ field: 'evidenceIds', message: REQUEST_MESSAGES.evidenceTooMany });
  check(b.waived === undefined || b.waived === true, 'status', M11.status);
  const exception = b.exception === undefined ? undefined : parseExceptionBoxes(b.exception);
  errors.push(...(exception?.errors ?? []));
  check(b.standing === undefined || isStanding(b.standing), 'standing', DECISION_FIELDS_COPY.standingMoved);
  if (errors.length > 0) throw new ValidationFailed(errors);
  return {
    requestId: b.requestId as string, stage: b.stage as Stage, questionId: b.questionId as string,
    baseVersionNumber: b.baseVersionNumber as number | null, status: b.status as DecisionStatus | null,
    scopeAnswer: b.scopeAnswer as ScopeAnswer | null, optionsInPlace: [...(b.optionsInPlace as string[])],
    // A code outside the content's list is refused by the service with the field's message (FR-DEC-02).
    reasonCode: b.reasonCode as ReasonCode | null, reason: reason as string, decidedBy: decider(b.decidedBy as Decider),
    declaredDate: b.declaredDate as string, evidenceIds: [...(b.evidenceIds as string[])], contentSemver: b.contentSemver as string,
    // Left out when it was not sent: a null in its place would change the digest, and a retry would read as another request.
    ...(b.parts !== undefined && { parts: { codes: { ...(b.parts as AnswerParts).codes }, texts: { ...(b.parts as AnswerParts).texts } } }),
    ...(b.waived === true && { waived: true as const }), ...(exception !== undefined && { exception: exception.value }),
    ...(isStanding(b.standing) && { standing: { decisionId: b.standing.decisionId, reply: b.standing.reply } }),
  };
}

/**
 * The field rules of a withdrawal (FR-DEC-08): a withdrawal code of the fixed list and a reason by the rule of
 * a decision's reason. `withdrawDecision` runs the same check, so a direct service call is refused the same way.
 */
export function withdrawalFieldErrors(a: { withdrawalCode?: unknown; reason?: unknown }): FieldError[] {
  const errors: FieldError[] = [];
  if (!isWithdrawalCode(a.withdrawalCode)) errors.push({ field: 'withdrawalCode', message: REQUEST_MESSAGES.withdrawalCode });
  const reason = isString(a.reason) ? reasonFieldError(a.reason) : { field: 'reason', message: M11.reasonMissing };
  if (reason) errors.push(reason);
  return errors;
}

export function parseWithdrawDecisionRequest(json: unknown): WithdrawDecisionRequest {
  const b = asObject(json);
  const errors: FieldError[] = [];
  if (!isRequestId(b.requestId)) errors.push({ field: 'requestId', message: REQUEST_MESSAGES.requestId });
  if (!isStage(b.stage)) errors.push({ field: 'stage', message: REQUEST_MESSAGES.stage });
  if (!isPositiveInteger(b.baseVersionNumber)) errors.push({ field: 'baseVersionNumber', message: REQUEST_MESSAGES.noCurrentDecision });
  errors.push(...withdrawalFieldErrors(b));
  if (errors.length > 0) throw new ValidationFailed(errors);
  return {
    requestId: b.requestId as string, stage: b.stage as Stage, baseVersionNumber: b.baseVersionNumber as number,
    withdrawalCode: b.withdrawalCode as WithdrawalCode, reason: b.reason as string,
  };
}
