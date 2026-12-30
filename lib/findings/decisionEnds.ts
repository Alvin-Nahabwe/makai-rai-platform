import { eatDate } from '@/lib/followup/overdue';
import type { ItemState } from '@/lib/findings/itemState';
import type { FindingView } from '@/types/api';
import type { CalendarDate, Stage, UtcInstant } from '@/types/record';

/**
 * Which decisions on findings end soon, and which have just ended without a person ending them. Pure: the findings page, Home and the
 * notice by e-mail read this one rule.
 */

/** The decisions that hold for a time. */
export type StandingKind = 'accepted' | 'exception' | 'not_examining';
/** `at`: the first moment without it. `day`: its last day, or the day on which people started to use the system. */
export type EndedAlone = { kind: StandingKind; how: 'last_day' | 'first_use'; at: UtcInstant; day: CalendarDate };

/** The kind of the decision that an open question's state rests on, an exception beside it included; null where none does. */
export function standingKind({ state, beside }: Pick<ItemState, 'state' | 'beside'>): StandingKind | null {
  return state === 'accepted' || state === 'exception' || state === 'not_examining' ? state : beside === undefined ? null : 'exception';
}

/** The day that an end is called by. A last day still belongs to the decision, so it is the day before the end. */
export const endDay = (how: EndedAlone['how'], at: UtcInstant): CalendarDate => eatDate(new Date(Date.parse(at) - (how === 'last_day' ? 1 : 0)));

/** How long before its last day a decision is announced, and how long after its end it stays listed. */
export const CHECK_DAYS = 30;

/** `until` of one that ends soon; `ended` of one that has. `itemId` is null for a decision on a whole finding, and `words` is its name then. */
export type DecisionToCheck = {
  findingId: string; projectId: string; stage: Stage; itemId: string | null; kind: StandingKind; words: string; finding: string; until: CalendarDate | null; ended: EndedAlone | null;
};

/** What ended after `from`, the latest first; then what ends on `lastDay` or before, the nearest first. `wordsOf` calls a finding by name. */
export function decisionsAmong(
  findings: readonly FindingView[], { from, lastDay }: { from: Date; lastDay: CalendarDate }, wordsOf: (f: FindingView) => string,
): DecisionToCheck[] {
  const rows = findings.flatMap((f): DecisionToCheck[] => {
    const at = { findingId: f.id, projectId: f.projectId, stage: f.stage, finding: wordsOf(f) };
    if (f.items === undefined) return f.acceptance === undefined ? [] : [{ ...at, itemId: null, kind: 'accepted', words: at.finding, until: f.acceptance.until, ended: f.acceptance.endedAlone }];
    return f.items.list.flatMap((i): DecisionToCheck[] => {
      const row = { ...at, itemId: i.id, words: i.sentence };
      if (i.endedAlone !== null) return [{ ...row, kind: i.endedAlone.kind, until: null, ended: i.endedAlone }];
      const kind = standingKind(i.state);
      return kind === null ? [] : [{ ...row, kind, until: i.until, ended: null }];
    });
  });
  const ended = rows.filter((r) => r.ended !== null && Date.parse(r.ended.at) > from.getTime());
  const soon = rows.filter((r) => r.until !== null && r.until <= lastDay);
  const byId = (a: DecisionToCheck, b: DecisionToCheck) => a.findingId.localeCompare(b.findingId) || (a.itemId ?? '').localeCompare(b.itemId ?? '');
  return [
    ...ended.sort((a, b) => (b.ended?.at ?? '').localeCompare(a.ended?.at ?? '') || byId(a, b)),
    ...soon.sort((a, b) => (a.until ?? '').localeCompare(b.until ?? '') || byId(a, b)),
  ];
}
