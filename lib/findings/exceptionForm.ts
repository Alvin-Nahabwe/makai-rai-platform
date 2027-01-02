import { REASON_MAX, type DateParts } from '@/lib/decision/rules';
import { formatDay } from '@/lib/format/dates';
import { EXCEPTION_CHECKS as M, EXCEPTION_COPY as C } from '@/lib/findings/exception/copy';
import { exceptionDay, type ExceptionDraft } from '@/lib/findings/exceptionBody';
import type { CalendarDate, FieldError } from '@/types/record';

/**
 * What the boxes of an exception say before anything is sent, and what the list will say after (FR-FND-05). Both forms that record one use this.
 * The rules are the server's (lib/findings/itemDecisionRules.ts, lib/data/itemDecisions.ts); here they only save a round trip.
 */

/** The limit of a text that names a body or a reference. */
const SHORT_MAX = 200;
const untouched = (d: DateParts): boolean => `${d.day}${d.month}${d.year}`.trim() === '';

/** What is missing or wrong, in the order of the boxes and by their names. */
export function exceptionErrors(x: ExceptionDraft, today: CalendarDate): FieldError[] {
  const errors: FieldError[] = [];
  const say = (wrong: boolean, field: string, message: string) => { if (wrong) errors.push({ field, message }); };
  const text = (field: 'body' | 'coverage' | 'reference', missing: string | null, max: number) => {
    // As the server counts: in one form of each letter.
    const n = Array.from(x[field].trim().normalize('NFC')).length;
    say(missing !== null && n === 0, field, missing ?? '');
    say(n > max, field, M.tooLong(n, max));
  };
  text('body', M.body, SHORT_MAX);
  text('coverage', M.coverage, REASON_MAX);
  say(x.covers === '', 'covers', M.covers);
  text('reference', null, SHORT_MAX);
  const [granted, last] = [exceptionDay(x.decidedOn), exceptionDay(x.lastDay)];
  say(granted === null, 'decidedOn', M.grantedOn);
  say(granted !== null && granted > today, 'decidedOn', M.grantedOnLater);
  say(x.noLastDay ? !untouched(x.lastDay) : last === null, 'lastDay', M.lastDayOrNone);
  say(!x.noLastDay && last !== null && last < today, 'lastDay', M.lastDayPast);
  return errors;
}

/**
 * What the page will say once the exception is saved, and from which day the question is open again; null while the person has not said enough
 * or a day cannot be saved. `notDue`: the moment of the question has not come, so it is not open without the exception either.
 */
export function exceptionWill(x: Pick<ExceptionDraft, 'covers' | 'lastDay' | 'noLastDay'>, today: CalendarDate, notDue = false): string | null {
  if (x.covers === '') return null;
  if (x.covers !== 'all') return notDue ? C.willPartLater : C.willPart;
  const last = exceptionDay(x.lastDay);
  if (x.noLastDay) return untouched(x.lastDay) ? C.willAllNoDay : null;
  return last === null || last < today ? null : notDue ? C.willAllLater(formatDay(last)) : C.willAll(formatDay(last), formatDay(new Date(Date.parse(`${last}T00:00:00.000Z`) + 86_400_000).toISOString().slice(0, 10)));
}
