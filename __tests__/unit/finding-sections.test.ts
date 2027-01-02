import { describe, expect, it } from 'vitest';
import { SECTION_ORDER, sectionsOf, type Sectioned } from '@/lib/findings/sections';

/** Where the findings page puts a finding once findings have types (FR-FND-01): what is open first, by what is the matter. */
const f = (id: string, over: Partial<Sectioned>): Sectioned => ({ id, kind: 'item', type: 'unknown', state: 'open', tier: null, openQuestions: 1, areaOrder: 0, raisedAt: '2027-01-01T00:00:00Z', overdue: false, again: false, ...over });
const place = (over: Partial<Sectioned>) => sectionsOf([f('x', over)])[0].key;

describe('the section of a finding', () => {
  it.each(['concern', 'required', 'not_in_place', 'unknown', 'general'] as const)('an open one of the type %s stands under its type', (type) => { expect(place({ type })).toBe(type); });
  it.each([
    ['accepted', 'accepted'], ['exception', 'exception'], ['not_examining', 'not_examining'], ['later', 'later'], ['settled', 'closed'], ['ended', 'closed'], ['answer_withdrawn', 'closed'],
  ] as const)('one whose questions are at best %s stands under %s', (state, key) => { expect(place({ state })).toBe(key); });
  it.each([
    ['area', 'open', 'before'], ['earlier', 'open', 'before'], ['team', 'open', 'team'], ['area', 'accepted', 'accepted'], ['team', 'closed_accepted_risk', 'accepted'],
    ['earlier', 'closed_mitigation', 'closed'], ['area', 'moved', 'closed'], ['team', 'withdrawn', 'closed'],
  ] as const)('one of the kind %s that is %s stands under %s', (kind, state, key) => { expect(place({ kind, type: null, state })).toBe(key); });
  it('an acceptance that has to be renewed stands apart from the others', () => { expect(place({ kind: 'area', type: null, state: 'closed_accepted_risk', again: true })).toBe('again'); });
});

describe('the page', () => {
  it('puts open work first, leaves empty sections out and names every finding once', () => {
    const all = [f('a', { state: 'settled' }), f('b', { kind: 'team', type: null }), f('c', { type: 'concern' }), f('d', { state: 'later' }), f('e', { kind: 'area', type: null }), f('g', { state: 'accepted' })];
    expect(sectionsOf(all).map((s) => [s.key, s.ids])).toEqual([['concern', ['c']], ['before', ['e']], ['team', ['b']], ['accepted', ['g']], ['later', ['d']], ['closed', ['a']]]);
  });
  it('orders a section by overdue, then must-have, then more open questions, then the area\'s place, then the oldest', () => {
    const all = [f('last', { tier: null, openQuestions: 9 }), f('late', { tier: null, overdue: true }), f('good', { tier: 'good-practice', openQuestions: 9 }), f('second-area', { tier: 'must-have', areaOrder: 1 }), f('newer', { tier: 'must-have', raisedAt: '2027-02-01T00:00:00Z' }),
      f('older', { tier: 'must-have' }), f('more', { tier: 'must-have', openQuestions: 2, areaOrder: 5 })];
    expect(sectionsOf(all)[0].ids).toEqual(['late', 'more', 'older', 'newer', 'second-area', 'good', 'last']);
  });
  it('has a place for each section', () => { expect(new Set(SECTION_ORDER).size).toBe(13); });
});
