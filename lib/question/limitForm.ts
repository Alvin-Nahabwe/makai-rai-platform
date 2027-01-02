import { declaredDateFromParts, REASON_MAX, type DateParts } from '@/lib/decision/rules';
import { DECISION_FIELDS_COPY as M } from '@/lib/findings/decisionCopy';
import { decodeDecider, encodeDecider } from '@/lib/findings/decisionForm';
import { charCount, tooLongText } from '@/lib/findings/formRules';
import { LIMIT_FORM_COPY as C } from '@/lib/question/limit/form/copy';
import type { ItemDecisionView } from '@/types/api';
import type { CalendarDate, FieldError } from '@/types/record';

/** What the form holds that records that a question cannot be answered any more. Every rule is the server's (`parseItemDecision`, lib/data/itemDecisions.ts); here it saves a round trip. */
export interface LimitDraft { leavesOpen: string; decidedBy: string; reason: string; lookAgainOn: DateParts; goOn: string }

/** The form's start: empty, or what the record holds that stands. */
export function limitDraft(d: ItemDecisionView | null): LimitDraft {
  if (d === null) return { leavesOpen: '', decidedBy: '', reason: '', lookAgainOn: { day: '', month: '', year: '' }, goOn: '' };
  const [year = '', month = '', day = ''] = (d.lookAgainOn ?? '').split('-').filter((x) => x !== '').map((x) => String(Number(x)));
  const by = d.decidedBy;
  return {
    leavesOpen: d.texts?.leavesOpen ?? '', reason: d.texts?.reason ?? '', lookAgainOn: { day, month, year }, goOn: d.goOn ?? '',
    decidedBy: by === null ? '' : encodeDecider(by.kind === 'member' ? { kind: 'member', userId: by.user.userId } : by),
  };
}

function dayOf(p: DateParts): CalendarDate | null {
  const d = declaredDateFromParts(p);
  return 'date' in d && d.precision === 'day' ? d.date : null;
}

export const limitBody = (d: LimitDraft, at: { questionId: string; answerNumber: number | null; inUse: boolean; replaces: string | null }): Record<string, unknown> => ({
  kind: 'cannot_establish', questionId: at.questionId, answerNumber: at.answerNumber, leavesOpen: d.leavesOpen.trim(), reason: d.reason.trim(), decidedBy: decodeDecider(d.decidedBy),
  lookAgainOn: dayOf(d.lookAgainOn), goOn: at.inUse ? d.goOn : null, replaces: at.replaces,
});

/** What is missing or wrong, in the order of the boxes. `people`: who can be chosen. */
export function limitErrors(d: LimitDraft, o: { today: CalendarDate; inUse: boolean; people: readonly string[] }): FieldError[] {
  const errors: FieldError[] = [];
  const say = (wrong: boolean, field: string, message: string) => { if (wrong) errors.push({ field, message }); };
  const text = (field: 'leavesOpen' | 'reason', missing: string) => { const n = charCount(d[field]); say(n === 0, field, missing); say(n > REASON_MAX, field, tooLongText(n, REASON_MAX)); };
  const day = dayOf(d.lookAgainOn);
  text('leavesOpen', M.leavesOpen);
  say(decodeDecider(d.decidedBy) === null || (d.decidedBy.startsWith('member:') && !o.people.includes(d.decidedBy.slice(7))), 'decidedBy', M.decidedBy);
  text('reason', M.reason);
  say(day === null, 'lookAgainOn', M.lookAgainOn);
  say(day !== null && day < o.today, 'lookAgainOn', M.lookAgainPast);
  say(o.inUse && d.goOn === '', 'goOn', C.goOnMissing);
  return errors;
}
