import { formatDay } from '@/lib/format/dates';
import type { DecisionToCheck } from '@/lib/findings/decisionEnds';
import type { ItemStateName } from '@/lib/findings/itemState';
import { FINDING_ITEMS_COPY } from '@/lib/findings/items/copy';
import type { FindingItems, FindingItemView } from '@/types/api';
import type { FindingState } from '@/types/record';

/** What the findings pages say about an open question from its state. Pure, so that components and tests import it. */
const S = FINDING_ITEMS_COPY.state;

type Standing = { id: string; state: ItemStateName; partly: boolean; until: string | null; due: FindingItemView['due']; mistake?: boolean };

export function standingWords({ id, state, partly, until, due, mistake }: Standing): string {
  const day = until === null ? null : formatDay(until);
  switch (state) {
    case 'open': return partly ? S.openPart(day) : S.open;
    case 'accepted':
      if (day === null) throw new Error(`findings pages: item ${id} is accepted without a last day`);
      return S.accepted(day);
    case 'exception': return S.exception(day);
    case 'not_examining': return S.not_examining(day);
    case 'later': return S.later(due);
    case 'ended': return mistake === true ? S.mistake : S.ended;
    case 'settled': case 'withdrawn': return S[state];
    // The question's later item is listed in its place.
    case 'earlier': throw new Error(`findings pages: item ${id} is an earlier one, which no page lists`);
    default: { const never: never = state; throw new Error(`findings pages: item ${id} has the unknown state ${JSON.stringify(never)}`); }
  }
}
export const stateWords = (i: FindingItemView): string => standingWords({ id: i.id, state: i.state.state, partly: i.state.beside !== undefined, until: i.until, due: i.due, mistake: i.mistake });

/** Whether the decision that took a question off the list says that it stood there by mistake. */
export const byMistake = (d: { code: string | null } | null): boolean => d?.code === 'recorded_by_mistake';

/** Of a decision to check again: until when it holds, or how it ended. */
export function checkWords({ kind, until, ended }: Pick<DecisionToCheck, 'kind' | 'until' | 'ended'>): string {
  if (ended !== null) return FINDING_ITEMS_COPY.check.ended(ended.kind, ended.how, formatDay(ended.day));
  if (until === null) throw new Error('decisions to check again: one neither ends nor has ended');
  return S[kind](formatDay(until));
}

const PLACE: Readonly<Record<Exclude<ItemStateName, 'earlier'>, number>> = { open: 0, accepted: 1, exception: 1, not_examining: 1, later: 2, settled: 3, ended: 3, withdrawn: 3 };
/** The items a page lists, open ones first; an item whose question has a later one of the same type is not among them. */
export const lineOrder = <T extends { state: ItemStateName | { state: ItemStateName } }>(items: readonly T[]): T[] => {
  const nameOf = (i: T): ItemStateName => (typeof i.state === 'string' ? i.state : i.state.state);
  return items.filter((i) => nameOf(i) !== 'earlier').sort((a, b) => PLACE[nameOf(a) as keyof typeof PLACE] - PLACE[nameOf(b) as keyof typeof PLACE]);
};

/** The questions decided in this way that stand on a finding which is still open for another question, with those findings. */
export function decidedElsewhere(
  findings: ReadonlyArray<{ id: string; title: string; state: FindingState; items: FindingItems | null }>, state: 'accepted' | 'exception' | 'not_examining',
): { questions: number; findings: Array<{ id: string; title: string }> } {
  const held = findings.flatMap((f) => {
    const n = f.items === null || f.state === state ? 0 : f.items.list.filter((i) => i.state.state === state).length;
    return n === 0 ? [] : [{ id: f.id, title: f.title, n }];
  });
  return { questions: held.reduce((sum, f) => sum + f.n, 0), findings: held.map(({ id, title }) => ({ id, title })) };
}
