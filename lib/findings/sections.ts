import type { FindingTier } from '@/types/content';
import type { ItemType } from '@/lib/findings/itemState';
import type { FindingState } from '@/types/record';

/**
 * The sections of the findings page once findings have types: what is open first, by what is the matter, then what somebody decided or what is
 * not due yet, then what is closed. An open finding from before findings had types, or raised by hand, stands with the open ones, so that no
 * open work is below something that is not. Pure.
 */
export const SECTION_ORDER = ['concern', 'required', 'not_in_place', 'unknown', 'general', 'before', 'team', 'again', 'accepted', 'exception', 'not_examining', 'later', 'closed'] as const;
export type SectionKey = (typeof SECTION_ORDER)[number];

export interface Sectioned {
  id: string; kind: 'item' | 'area' | 'earlier' | 'team'; state: FindingState; raisedAt: string; tier: FindingTier | null; openQuestions: number; areaOrder: number;
  /** A mitigation of it is past its day. */
  overdue: boolean;
  /** Of a finding of open items. */
  type: ItemType | null;
  /** An acceptance from before every acceptance had a last day, which has to be renewed. */
  again: boolean;
}

function sectionOf(f: Sectioned): SectionKey {
  switch (f.state) {
    case 'open':
      if (f.kind !== 'item') return f.kind === 'team' ? 'team' : 'before';
      if (f.type === null) throw new Error(`findings page: finding ${f.id} of open items has no type`);
      return f.type;
    case 'accepted': case 'closed_accepted_risk': return f.again ? 'again' : 'accepted';
    case 'exception': case 'not_examining': case 'later': return f.state;
    case 'settled': case 'ended': case 'answer_withdrawn': case 'moved': case 'closed_mitigation': case 'withdrawn': return 'closed';
    default: { const never: never = f.state; throw new Error(`findings page: finding ${f.id} has the unknown state ${JSON.stringify(never)}`); }
  }
}

const tierPlace = (t: FindingTier | null): number => (t === 'must-have' ? 0 : t === 'good-practice' ? 1 : 2);
const order = (x: Sectioned, y: Sectioned): number => Number(y.overdue) - Number(x.overdue) || tierPlace(x.tier) - tierPlace(y.tier) || y.openQuestions - x.openQuestions || x.areaOrder - y.areaOrder
  || x.raisedAt.localeCompare(y.raisedAt) || x.id.localeCompare(y.id);

/** The sections that hold a finding, in the page's order, with their findings: overdue ones first, then must-have, then those with more open questions, then the risk area's place, then the oldest. */
export function sectionsOf(findings: readonly Sectioned[]): Array<{ key: SectionKey; ids: string[] }> {
  const by = Map.groupBy(findings, sectionOf);
  return SECTION_ORDER.flatMap((key) => { const list = by.get(key); return list === undefined ? [] : [{ key, ids: [...list].sort(order).map((f) => f.id) }]; });
}
