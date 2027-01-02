import { declaredDateFromParts, type DateParts } from '@/lib/decision/rules';
import type { ExceptionCovers } from '@/types/api';
import type { CalendarDate } from '@/types/record';

/** The boxes of an exception as they are typed. */
export interface ExceptionDraft {
  body: string; coverage: string; covers: '' | ExceptionCovers; reference: string; decidedOn: DateParts; lastDay: DateParts; noLastDay: boolean;
  /** The letter: a record of the project. */
  evidenceId: string | null;
}
const NO_DAY: DateParts = Object.freeze({ day: '', month: '', year: '' });
export const EMPTY_EXCEPTION: Readonly<ExceptionDraft> = Object.freeze({ body: '', coverage: '', covers: '', reference: '', decidedOn: NO_DAY, lastDay: NO_DAY, noLastDay: false, evidenceId: null });

/** The day that three boxes form; null when they form none, or only a month or a year. */
export function exceptionDay(p: DateParts): CalendarDate | null {
  const d = declaredDateFromParts(p);
  return 'date' in d && d.precision === 'day' ? d.date : null;
}

/** The exception as a request carries it. What is missing goes as it is, and the server names it. */
export const exceptionBody = (x: ExceptionDraft) => ({
  body: x.body.trim(), coverage: x.coverage.trim(), covers: x.covers, reference: x.reference.trim() || null,
  decidedOn: exceptionDay(x.decidedOn), lastDay: exceptionDay(x.lastDay), noLastDay: x.noLastDay, evidenceId: x.evidenceId,
});
