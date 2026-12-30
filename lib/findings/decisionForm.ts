import { DECISION_FIELDS_COPY as M } from '@/lib/findings/decisionCopy';
import { charCount, dueDateOf, TEXT_MAX, tooLongText } from '@/lib/findings/formRules';
import { OUTSIDE_ROLES, type CalendarDate, type Decider, type FieldError, type OutsideRole } from '@/types/record';
import type { DecisionBearer, ExceptionCovers, ItemSeen } from '@/types/api';

/**
 * What the forms hold in which a person decides about open questions (FR-FND-05), what they send, and what they say is missing before they
 * send it. Every rule is the server's (`lib/findings/itemDecisionRules.ts`, `lib/data/itemDecisions.ts`); here it only saves a round trip.
 * No import from the server, so the forms and their tests import it.
 */
export type DecisionFormKind = 'accepted' | 'not_examining' | 'no_longer_applies' | 'exception' | 'end';
export interface DayBoxes { day: string; month: string; year: string }
export interface DecisionDraft {
  /** The ids of the questions that are ticked. */
  items: string[];
  /** `member:<id>` or `outside:<role>`, as the list of people holds it. */
  decidedBy: string; reason: string; bearer: '' | DecisionBearer; inCharge: string; onBehalfOf: string; decidedOn: DayBoxes; lastDay: DayBoxes; noLastDay: boolean; reference: string;
  evidenceId: string | null; goOnWithout: string; bringBack: string; code: '' | 'not_done_any_more' | 'recorded_by_mistake'; body: string; coverage: string; covers: '' | ExceptionCovers;
}
const NO_DAY: DayBoxes = Object.freeze({ day: '', month: '', year: '' });
export const emptyDecision: Readonly<DecisionDraft> = Object.freeze({
  items: [], decidedBy: '', reason: '', bearer: '', inCharge: '', onBehalfOf: '', decidedOn: NO_DAY, lastDay: NO_DAY, noLastDay: false, reference: '',
  evidenceId: null, goOnWithout: '', bringBack: '', code: '', body: '', coverage: '', covers: '',
});
/** What the decision is about: questions of the finding, each with the answer on screen, or a finding as a whole. */
export type DecisionTarget = { items: readonly ItemSeen[] } | { findingId: string };

/** The limit of a text that names a role, a body or a reference. */
const SHORT_MAX = 200;

export const encodeDecider = (d: Decider): string => (d.kind === 'member' ? `member:${d.userId}` : `outside:${d.role}`);
export function decodeDecider(v: string): Decider | null {
  if (v.startsWith('member:') && v.length > 7) return { kind: 'member', userId: v.slice(7) };
  const role = v.startsWith('outside:') ? v.slice(8) : '';
  return (OUTSIDE_ROLES as readonly string[]).includes(role) ? { kind: 'outside_role', role: role as OutsideRole } : null;
}

const untouched = (d: DayBoxes): boolean => d.day === '' && d.month === '' && d.year === '';
const orNull = (s: string): string | null => (charCount(s) === 0 ? null : s.trim());

/** The request's body, without its id. What the kind does not ask is not sent, whatever was typed before the person chose another way. */
export function decisionBody(kind: DecisionFormKind, d: DecisionDraft, target: DecisionTarget): Record<string, unknown> {
  const about = 'findingId' in target ? { findingId: target.findingId } : { items: target.items.filter((i) => d.items.includes(i.itemId)) };
  const decided = { reason: d.reason.trim(), decidedBy: decodeDecider(d.decidedBy) };
  const [lastDay, decidedOn] = [dueDateOf(d.lastDay), dueDateOf(d.decidedOn)];
  switch (kind) {
    case 'end': return { reason: d.reason.trim() };
    case 'no_longer_applies': return { kind, ...decided, ...about, code: d.code };
    case 'not_examining': return { kind, ...decided, ...about, goOnWithout: d.goOnWithout.trim(), bringBack: d.bringBack.trim(), lastDay };
    case 'exception':
      return { ...about, body: d.body.trim(), coverage: d.coverage.trim(), covers: d.covers, reference: orNull(d.reference), decidedOn, lastDay, noLastDay: d.noLastDay, evidenceId: d.evidenceId };
    case 'accepted': {
      const others = d.bearer === 'other_people';
      return {
        kind, ...decided, ...about, bearer: d.bearer, lastDay, inCharge: others ? d.inCharge.trim() : null, onBehalfOf: others ? d.onBehalfOf.trim() : null,
        decidedOn: others ? decidedOn : null, reference: orNull(d.reference), evidenceId: d.evidenceId,
      };
    }
  }
}

/** What is missing or wrong, in the order of the boxes. `whole`: the decision is about the finding, so no question has to be ticked. */
export function decisionFormErrors(kind: DecisionFormKind, d: DecisionDraft, o: { today: CalendarDate; whole: boolean }): FieldError[] {
  const errors: FieldError[] = [];
  const say = (wrong: boolean, field: string, message: string) => { if (wrong) errors.push({ field, message }); };
  const text = (field: keyof DecisionDraft, missing: string | null, max = TEXT_MAX) => {
    const n = charCount(d[field] as string);
    say(missing !== null && n === 0, field, missing ?? '');
    say(n > max, field, tooLongText(n, max));
  };
  /** `past`: the day has to be today or later. `future`: today or earlier. */
  const day = (field: 'lastDay' | 'decidedOn', missing: string, optional = false) => {
    const v = dueDateOf(d[field]);
    if (v === null) return say(!(optional && untouched(d[field])), field, missing);
    say(field === 'lastDay' && v < o.today, field, M.lastDayPast);
    say(field === 'decidedOn' && v > o.today, field, M.decidedOnLater);
  };
  if (kind === 'end') { text('reason', M.reason); return errors; }
  say(!o.whole && d.items.length === 0, 'items', M.items);
  if (kind === 'exception') {
    text('body', M.body, SHORT_MAX); text('coverage', M.coverage); say(d.covers === '', 'covers', M.covers); text('reference', null, SHORT_MAX); day('decidedOn', M.decidedOn);
    if (d.noLastDay) say(!untouched(d.lastDay), 'lastDay', M.lastDayOrNone); else day('lastDay', M.lastDayOrNone);
    return errors;
  }
  if (kind === 'accepted') {
    say(d.bearer === '', 'bearer', M.bearer);
    if (d.bearer === 'other_people') { text('inCharge', M.inCharge, SHORT_MAX); text('onBehalfOf', M.onBehalfOf, SHORT_MAX); day('decidedOn', M.decidedOn); }
  }
  if (kind === 'not_examining') { text('goOnWithout', M.goOnWithout); text('bringBack', M.bringBack); }
  if (kind === 'no_longer_applies') say(d.code === '', 'code', M.code);
  say(decodeDecider(d.decidedBy) === null, 'decidedBy', M.decidedBy);
  text('reason', M.reason);
  if (kind === 'accepted') { day('lastDay', M.lastDay); text('reference', null, SHORT_MAX); }
  if (kind === 'not_examining') day('lastDay', M.lastDay, true);
  return errors;
}
