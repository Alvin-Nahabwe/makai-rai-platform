import { ValidationFailed } from '@/lib/http/errors';
import { HTTP_COPY } from '@/lib/http/copy';
import { isRequestId } from '@/lib/data/idempotency';
import { DECISION_FIELDS_COPY as M } from '@/lib/findings/decisionCopy';
import { FINDING_MESSAGES, NOT_STORABLE, TEXT_MAX, isCalendarDate, textLength } from '@/lib/findings/validate';
import { OUTSIDE_ROLES, type CalendarDate, type Decider, type FieldError } from '@/types/record';
import type { EndDecisionRequest, ExceptionBoxes, ExceptionRequest, ItemDecisionRequest, ItemSeen } from '@/types/api';

/**
 * The shape of the requests that decide on open items. Each parser returns a new object of exactly the request's keys, every text trimmed
 * and in NFC, and names every faulty field in one `ValidationFailed`. What needs the database (the item, its state, the project's stage, the
 * day today) is the service's (lib/data/itemDecisions.ts), which parses what it is given again, so a direct call is refused the same way.
 */
type Json = Record<string, unknown>;

/** The limit of a text that names a role, a body or a reference. */
export const SHORT_MAX = 200;
/** The most items one request decides on: every question of the running content fits. */
const ITEMS_MAX = 100;

const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const isId = (v: unknown): v is string => typeof v === 'string' && v !== '' && !NOT_STORABLE.test(v);
const isAnswerNumber = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 1;
const COVERS = ['all', 'part', 'not_sure'] as const;

/** Reads one body: each reader returns the checked value and notes a fault under the field's name, so the caller throws once with all of them. */
class Reader {
  readonly errors: FieldError[] = [];
  constructor(private readonly b: Json, private readonly prefix = '') {}
  private fault<T>(field: string, message: string, value: T): T { this.errors.push({ field: this.prefix + field, message }); return value; }
  text(field: string, missing: string, max = TEXT_MAX): string {
    const v = this.b[field];
    if (typeof v !== 'string' || textLength(v) === 0) return this.fault(field, missing, '');
    const n = textLength(v);
    if (n > max) return this.fault(field, FINDING_MESSAGES.tooLong(n, max), '');
    if (NOT_STORABLE.test(v)) return this.fault(field, FINDING_MESSAGES.notStorable, '');
    return v.trim().normalize('NFC');
  }
  /** A box that may stay empty: null, or a blank text, is none. */
  optionalText(field: string, max = SHORT_MAX): string | null {
    const v = this.b[field];
    if (v === null || (typeof v === 'string' && textLength(v) === 0)) return null;
    return this.text(field, FINDING_MESSAGES.notText(field), max);
  }
  date(field: string, missing: string): CalendarDate {
    const v = this.b[field];
    return isCalendarDate(v) ? v : this.fault(field, missing, '');
  }
  optionalDate(field: string, wrong: string): CalendarDate | null { return this.b[field] === null ? null : this.date(field, wrong); }
  choice<T extends string>(field: string, list: readonly T[], message: string): T {
    const v = this.b[field];
    return typeof v === 'string' && (list as readonly string[]).includes(v) ? v as T : this.fault(field, message, list[0]);
  }
  id(field: string, message: string): string { const v = this.b[field]; return isId(v) ? v : this.fault(field, message, ''); }
  optionalId(field: string, message: string): string | null { return this.b[field] === null ? null : this.id(field, message); }
  requestId(): string { const v = this.b.requestId; return isRequestId(v) ? v as string : this.fault('requestId', HTTP_COPY.outOfDate, ''); }
  decider(): Decider {
    const d = this.b.decidedBy;
    if (isObject(d) && d.kind === 'member' && isId(d.userId)) return { kind: 'member', userId: d.userId };
    if (isObject(d) && d.kind === 'outside_role' && (OUTSIDE_ROLES as readonly unknown[]).includes(d.role)) return { kind: 'outside_role', role: d.role as (typeof OUTSIDE_ROLES)[number] };
    return this.fault('decidedBy', M.decidedBy, { kind: 'member', userId: '' });
  }
  items(): ItemSeen[] {
    const v = this.b.items;
    if (!Array.isArray(v) || v.length === 0 || v.length > ITEMS_MAX || !v.every((i) => isObject(i) && isId(i.itemId) && isAnswerNumber(i.answerNumber))
      || new Set(v.map((i) => i.itemId)).size !== v.length) return this.fault('items', M.items, []);
    return v.map((i) => ({ itemId: i.itemId, answerNumber: i.answerNumber }));
  }
  /** What is accepted: items, or a whole finding, never both. */
  accepted(): { items: ItemSeen[] } | { findingId: string } {
    if (this.b.findingId === undefined) return { items: this.items() };
    return { findingId: this.b.items === undefined ? this.id('findingId', M.items) : this.fault('items', M.items, '') };
  }
  exception(): ExceptionBoxes {
    // The person says that it has no last day; an empty box says nothing, and a day beside that choice contradicts it.
    const noLastDay = this.b.noLastDay === true;
    return {
      body: this.text('body', M.body, SHORT_MAX), coverage: this.text('coverage', M.coverage), covers: this.choice('covers', COVERS, M.covers),
      reference: this.optionalText('reference'), decidedOn: this.date('decidedOn', M.grantedOn), lastDay: noLastDay ? this.b.lastDay === null ? null : this.fault('lastDay', M.lastDayOrNone, null) : this.date('lastDay', M.lastDayOrNone), noLastDay,
      evidenceId: this.optionalId('evidenceId', M.evidenceId),
    };
  }
  done<T>(value: T): T { if (this.errors.length > 0) throw new ValidationFailed(this.errors); return value; }
}

function reader(json: unknown): { r: Reader; b: Json } {
  if (!isObject(json)) throw new ValidationFailed([{ field: 'body', message: HTTP_COPY.unreadable }]);
  return { r: new Reader(json), b: json };
}

export function parseItemDecision(json: unknown): ItemDecisionRequest {
  const { r, b } = reader(json);
  const decided = () => ({ requestId: r.requestId(), reason: r.text('reason', M.reason), decidedBy: r.decider() });
  switch (b.kind) {
    case 'accepted': {
      const bearer = r.choice('bearer', ['project', 'other_people'] as const, M.bearer);
      const others = bearer === 'other_people';
      return r.done({
        kind: b.kind, ...decided(), ...r.accepted(), bearer, lastDay: r.date('lastDay', M.lastDay),
        // Named only where somebody else accepts the consequence for other people.
        inCharge: others ? r.text('inCharge', M.inCharge, SHORT_MAX) : null, onBehalfOf: others ? r.text('onBehalfOf', M.onBehalfOf, SHORT_MAX) : null,
        decidedOn: others ? r.date('decidedOn', M.decidedOn) : r.optionalDate('decidedOn', M.decidedOn),
        reference: others ? r.text('reference', M.reference, SHORT_MAX) : r.optionalText('reference'), evidenceId: r.optionalId('evidenceId', M.evidenceId),
      });
    }
    case 'not_examining':
      return r.done({
        kind: b.kind, ...decided(), items: r.items(), goOnWithout: r.text('goOnWithout', M.goOnWithout), bringBack: r.text('bringBack', M.bringBack),
        lastDay: r.optionalDate('lastDay', M.lastDay),
      });
    case 'no_longer_applies':
      return r.done({ kind: b.kind, ...decided(), items: r.items(), code: r.choice('code', ['not_done_any_more', 'recorded_by_mistake'] as const, M.code) });
    case 'cannot_establish': {
      const seen = b.answerNumber;
      if (seen !== null && !isAnswerNumber(seen)) r.errors.push({ field: 'answerNumber', message: M.itemsOutOfDate });
      return r.done({
        kind: b.kind, ...decided(), questionId: r.id('questionId', M.items), answerNumber: seen as number | null, leavesOpen: r.text('leavesOpen', M.leavesOpen),
        lookAgainOn: r.date('lookAgainOn', M.lookAgainOn), goOn: b.goOn === null ? null : r.choice('goOn', ['gap_stated', 'replace', 'retire'] as const, M.goOn),
        // The record of this question that the person saw standing, or none.
        replaces: r.optionalId('replaces', M.itemsOutOfDate),
      });
    }
    default: throw new ValidationFailed([{ field: 'kind', message: M.kind }]);
  }
}

export function parseException(json: unknown): ExceptionRequest {
  const { r } = reader(json);
  return r.done({ requestId: r.requestId(), items: r.items(), ...r.exception() });
}

/** The boxes of an exception inside the save of an answer. The field of a fault carries `exception.` before its name. */
export function parseExceptionBoxes(json: unknown): { value: ExceptionBoxes; errors: FieldError[] } {
  const r = new Reader(isObject(json) ? json : {}, 'exception.');
  return { value: r.exception(), errors: r.errors };
}

export function parseEndDecision(json: unknown): EndDecisionRequest {
  const { r } = reader(json);
  return r.done({ requestId: r.requestId(), reason: r.text('reason', M.reason) });
}
