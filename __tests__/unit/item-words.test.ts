import { describe, expect, it } from 'vitest';
import { can, GRANTS } from '@/lib/authz/policy';
import { decidedElsewhere, lineOrder, stateWords } from '@/lib/findings/itemWords';
import { FINDING_ITEMS_COPY } from '@/lib/findings/items/copy';
import type { FindingItemView } from '@/types/api';

/** What the findings pages say about how an open question stands (FR-FND-01), from the state that the rule gave it. */
const item = (over: Partial<FindingItemView> & { state: FindingItemView['state'] }): FindingItemView =>
  ({ id: 'i', questionId: 'Q', sentence: 'S.', raisedBy: 1, due: null, until: null, found: null, endedAlone: null, ...over });

describe('how a question stands, in words', () => {
  it.each([
    ['open', item({ state: { state: 'open' } }), 'Open'],
    ['open beside an exception for a part', item({ state: { state: 'open', beside: { decision: 'd' } }, until: '2027-12-31' }), 'Still open. An exception, which ends after 31 Dec 2027, does not, or may not, cover everything'],
    ['open beside an exception for a part, without a last day', item({ state: { state: 'open', beside: { decision: 'd' } } }), 'Still open. An exception does not, or may not, cover everything'],
    ['accepted', item({ state: { state: 'accepted' }, until: '2027-06-30' }), 'Accepted as a risk until 30 Jun 2027'],
    ['under an exception', item({ state: { state: 'exception' }, until: '2027-06-30' }), 'Under an exception until 30 Jun 2027'],
    ['under an exception without a last day', item({ state: { state: 'exception' } }), 'Under an exception, with no last day'],
    ['not to be examined', item({ state: { state: 'not_examining' } }), 'Decided not to examine'],
    ['not to be examined until a day', item({ state: { state: 'not_examining' }, until: '2027-06-30' }), 'Decided not to examine until 30 Jun 2027'],
    ['not due before data', item({ state: { state: 'later' }, due: 'before_data' }), 'Counts as open once data collection or development starts'],
    ['not due before use', item({ state: { state: 'later' }, due: 'before_use' }), 'Counts as open once testing starts'],
    ['not due before the system is in use', item({ state: { state: 'later' }, due: 'in_use' }), 'Counts as open once the system is in use'],
    ['settled', item({ state: { state: 'settled' } }), 'Closed by an answer'],
    ['ended', item({ state: { state: 'ended' } }), 'No longer applies'],
    ['listed by mistake', item({ state: { state: 'ended' }, mistake: true }), 'Listed by mistake'],
    ['withdrawn', item({ state: { state: 'withdrawn' } }), 'Answer withdrawn'],
  ])('%s', (_n, i, want) => { expect(stateWords(i)).toBe(want); });
  it('refuses an earlier item, which no page lists', () => { expect(() => stateWords(item({ state: { state: 'earlier' } }))).toThrow(/earlier/); });
  it('refuses an acceptance without a last day', () => { expect(() => stateWords(item({ state: { state: 'accepted' } }))).toThrow(/last day/); });
});

describe('the lines of a finding', () => {
  it('open ones first, then those that somebody decided, then those not due, then what is over; else as they were raised; earlier ones left out', () => {
    const list = (['settled', 'later', 'accepted', 'open', 'earlier', 'exception', 'open'] as const).map((state, n) => item({ id: `${n}`, state: { state } }));
    expect(lineOrder(list).map((i) => i.id)).toEqual(['3', '6', '2', '5', '1', '0']);
  });
  it('a decided question inside an open finding is named under its decision, and one in a finding of its own is not', () => {
    const f = (id: string, state: 'open' | 'accepted', items: FindingItemView[]) => ({ id, title: id, state, items: { type: 'not_in_place' as const, list: items } });
    const a = item({ id: 'a', state: { state: 'accepted' }, until: '2027-06-30' });
    const o = item({ id: 'o', state: { state: 'open' } });
    expect(decidedElsewhere([f('mixed', 'open', [a, o, { ...a, id: 'a2' }]), f('own', 'accepted', [a]), { id: 'team', title: 'team', state: 'open' as const, items: null }], 'accepted'))
      .toEqual({ questions: 2, findings: [{ id: 'mixed', title: 'mixed' }] });
    expect(decidedElsewhere([f('mixed', 'open', [a, o])], 'exception')).toEqual({ questions: 0, findings: [] });
  });
});

describe('who the pages name for a decision that has to be made again', () => {
  const named = (words: string, verb: RegExp) => { const sentence = words.split(/(?<=\.) /).find((x) => verb.test(x))!; return (['Owner', 'Admin', 'Assessor', 'Reviewer', 'Viewer'] as const).filter((r) => sentence.includes(r)).map((r) => r.toLowerCase()); };
  const may = (action: Parameters<typeof can>[1]) => (Object.keys(GRANTS) as (keyof typeof GRANTS)[]).filter((r) => can(r, action)).sort();
  it('those who may reopen a finding, and those who may accept a risk again, are the ones that the rules allow', () => {
    for (const words of [FINDING_ITEMS_COPY.check.undated.what, FINDING_ITEMS_COPY.page.old.renewAsk]) {
      expect(named(words, /reopen/).sort()).toEqual(may('finding:reopen'));
      expect(named(words, /accept it again/).sort()).toEqual(may('risk:accept'));
    }
  });
});
