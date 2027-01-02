import { describe, expect, it } from 'vitest';
import { standingLimits, standsOtherwise } from '@/lib/seal/standing';
import type { ManifestItem, ManifestItemDecision, SealManifestV3 } from '@/types/seal';

/** Two manifests of one stage beside each other: what stood when it was sealed, and what stands now (FR-DOC-04). */
const manifest = (over: Partial<Record<'items' | 'findings' | 'itemDecisions' | 'answers' | 'facts' | 'decisions', unknown[]>>) => ({ content: { semver: '0.0.8-fixture' }, decisions: [], lines: [], items: [], findings: [], itemDecisions: [], answers: [], facts: [], ...over }) as unknown as SealManifestV3;
const item = (id: string, state: object): ManifestItem => ({ id, question: 'Q-1', state }) as unknown as ManifestItem;
const limit = (id: string, over: object = {}): ManifestItemDecision => ({ id, item: null, finding: null, question: 'Q-1', number: 1, kind: 'cannot_establish', answer: { id: 'a1', number: 1 }, ends: null, ...over }) as unknown as ManifestItemDecision;
const known = () => true;

describe('standsOtherwise', () => {
  it('compares the state of each question, and one that came since', () => {
    const then = manifest({ items: [item('i1', { state: 'open', by: null })] });
    expect(standsOtherwise(then, then, known)).toBe(false);
    expect(standsOtherwise(then, manifest({ items: [item('i1', { state: 'accepted', by: { decision: 'd1' } })] }), known)).toBe(true);
    expect(standsOtherwise(then, manifest({ items: [...then.items, item('i2', { state: 'open', by: null })] }), known)).toBe(true);
  });
  it('compares the state of a whole finding and the decisions about it, and one raised since', () => {
    const f = { id: 'f1', state: 'open', mitigations: [] };
    const then = manifest({ findings: [f] });
    expect(standsOtherwise(then, manifest({ findings: [{ ...f, mitigations: [{ id: 'm1' }] }] }), known)).toBe(false);
    expect(standsOtherwise(then, manifest({ findings: [{ ...f, state: 'accepted' }] }), known)).toBe(true);
    expect(standsOtherwise(then, manifest({ findings: [f], itemDecisions: [{ id: 'd1', finding: 'f1', item: null }] }), known)).toBe(true);
    expect(standsOtherwise(then, manifest({ findings: [f, { ...f, id: 'f2' }] }), known)).toBe(true);
  });
  it('compares where the project stands by the latest statement, whatever the order of the rows', () => {
    const said = (id: string, number: number, fact = 'development_stage') => ({ id, number, fact });
    const then = manifest({ facts: [said('f2', 2), said('f1', 1), said('d1', 1, 'data_collection_started')] });
    expect(standsOtherwise(then, manifest({ facts: [said('f1', 1), said('d1', 1, 'data_collection_started'), said('f2', 2)] }), known)).toBe(false);
    expect(standsOtherwise(then, manifest({ facts: [...then.facts, said('f3', 3)] }), known)).toBe(true);
    expect(standsOtherwise(then, manifest({ facts: [...then.facts, said('d2', 2, 'data_collection_started')] }), known)).toBe(true);
    expect(standsOtherwise(then, manifest({ facts: [...then.facts, said('a1', 1, 'archived')] }), known)).toBe(false);
  });
  it('compares what the project said on use, and which questions nobody has to answer because of it', () => {
    const none = (question: string) => ({ question, none: true, withdrawal: null });
    const at = (facts: Array<[fact: string, number: number, value: string | null]>, decisions = [none('Q-PO-21'), none('Q-PO-22')]) => manifest({ decisions, facts: facts.map(([fact, number, value]) => ({ id: `${fact}${number}`, number, fact, value, by: 'u1' })) });
    const [silent, nobody, yes] = [at([]), at([['use_of_system', 1, 'nobody']]), at([['use_of_system', 1, 'yes']])];
    const PRINTS = [undefined, new Set(['Q-PO-21']), new Set(['Q-PO-22'])];
    // A whole document prints the statement; one that prints some answers prints what the statement does to these.
    expect(PRINTS.map((x) => standsOtherwise(silent, nobody, known, x))).toEqual([true, true, false]);
    expect(PRINTS.map((x) => standsOtherwise(nobody, silent, known, x))).toEqual([true, true, false]);
    expect(PRINTS.map((x) => standsOtherwise(silent, yes, known, x))).toEqual([true, false, false]);
    // The same words said again are no change.
    expect(PRINTS.map((x) => standsOtherwise(nobody, at([['use_of_system', 1, 'nobody'], ['use_of_system', 2, 'yes'], ['use_of_system', 3, 'nobody']]), known, x))).toEqual([false, false, false]);
    // "Deployed" makes the statement count for nothing.
    expect(standsOtherwise(nobody, at([['use_of_system', 1, 'nobody'], ['development_stage', 1, 'deployed']]), known, new Set(['Q-PO-21']))).toBe(true);
    // A question that the questions in use have lost says nothing.
    expect(standsOtherwise(silent, nobody, (question) => question !== 'Q-PO-21', new Set(['Q-PO-21']))).toBe(false);
  });
  it('of a stage read for some answers, compares what stands beside these and the number of open problems', () => {
    const [mine, other] = [new Set(['Q-1']), new Set(['Q-2'])];
    const then = manifest({ items: [{ ...item('i1', { state: 'open' }), type: 'unknown' }] });
    const now = manifest({ items: [{ ...item('i1', { state: 'accepted' }), type: 'unknown' }] });
    expect([standsOtherwise(then, now, known, mine), standsOtherwise(then, now, known, other)]).toEqual([true, false]);
    expect(standsOtherwise(then, manifest({ items: [{ ...item('i1', { state: 'open' }), type: 'concern' }] }), known, other)).toBe(true);
    expect([mine, other].map((x) => standsOtherwise(manifest({}), manifest({ itemDecisions: [limit('d1')], answers: [{ id: 'a1', question: 'Q-1', number: 1, status: 'not_yet', result: null, kind: 'examination' }] }), known, x))).toEqual([true, false]);
  });
  it('says nothing of a question that the questions in use have lost', () => {
    const then = manifest({ items: [item('i1', { state: 'open', by: null })], itemDecisions: [limit('d1')], answers: [{ id: 'a1', question: 'Q-1', number: 1, status: 'not_yet', result: null, kind: 'examination' }] });
    expect([...standingLimits(then)]).toEqual([['Q-1', 'd1']]);
    expect(standsOtherwise(then, manifest({}), () => false)).toBe(false);
    expect(standsOtherwise(then, manifest({}), known)).toBe(true);
  });
  it('reads the record of a question in the order of its numbers, and leaves out one that ended', () => {
    const rows = [limit('d2', { number: 2 }), limit('d1')];
    expect([...standingLimits(manifest({ itemDecisions: rows }))]).toEqual([['Q-1', 'd2']]);
    expect([...standingLimits(manifest({ itemDecisions: [...rows, limit('d3', { number: 3, kind: 'ended', ends: 'd2' })] }))]).toEqual([]);
  });
});
