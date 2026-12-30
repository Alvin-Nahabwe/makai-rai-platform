import { describe, expect, it } from 'vitest';
import { loadContent } from '@/lib/content/loader';
import { heldBeyond, PARTS_NOT_HELD } from '@/lib/decision/heldBeyond';
import { statusForOutcome } from '@/lib/question/saveOutcome';
import { withdrawOutcome } from '@/lib/question/withdrawOutcome';

/** An answer that the running questions cannot hold whole must not be replaced, withdrawn or sealed (FR-DEC-01). */
const of = (v: string, q: string) => ({ semver: v, question: loadContent(v).questions.get(q) });
const EARLIER = '0.0.5-fixture';  // Q-IP-04 without a basis; Q-PO-02 asks what is in place
const LATER = '0.0.6-fixture';    // Q-IP-04 with a basis; Q-PO-02 holds back what is in place
const BEFORE = '0.0.3-fixture';   // no parts at all

describe('heldBeyond', () => {
  it('an answer of a later version is held whole only when every code and text of it is asked for', () => {
    const now = of(EARLIER, 'Q-IP-04');
    expect(heldBeyond({ codes: { result: 'concern' }, texts: { threshold: 'x' } }, false, LATER, now)).toBe(false);
    expect(heldBeyond({ codes: { result: 'concern', basis: 'record' }, texts: {} }, false, LATER, now)).toBe(true);
    expect(heldBeyond({ codes: { result: 'a_new_choice' }, texts: {} }, false, LATER, now)).toBe(true);
    expect(heldBeyond({ codes: {}, texts: { groups: 'Women\t9' } }, false, LATER, now)).toBe(true);
    expect(heldBeyond({ codes: {}, texts: {} }, false, LATER, now)).toBe(false);
    expect(heldBeyond(null, false, LATER, now)).toBe(false);
  });

  it('protects nothing going forward, or under the same version', () => {
    const beyond = { codes: {}, texts: { in_place: 'A weekly report.' } };
    expect(heldBeyond(beyond, false, EARLIER, of(LATER, 'Q-PO-02'))).toBe(false);
    expect(heldBeyond(beyond, false, LATER, of(LATER, 'Q-PO-02'))).toBe(false);
  });

  it('an erased text protects the answer only where the question asks for no text', () => {
    expect(heldBeyond({ codes: {}, texts: {} }, true, LATER, of(EARLIER, 'Q-IP-04'))).toBe(false);
    expect(heldBeyond({ codes: {}, texts: {} }, true, LATER, of(BEFORE, 'Q-IP-04'))).toBe(true);
    expect(heldBeyond({ codes: {}, texts: {} }, true, '0.0.7-fixture', of(LATER, 'Q-PO-02'))).toBe(true);
  });

  it('a question that the running version does not have protects every part', () => {
    expect(heldBeyond({ codes: { basis: 'record' }, texts: {} }, false, LATER, { semver: EARLIER, question: undefined })).toBe(true);
    expect(heldBeyond({ codes: {}, texts: {} }, false, LATER, { semver: EARLIER, question: undefined })).toBe(false);
  });

  it('compares versions by number', () => {
    const now = { semver: '5.5.0', question: undefined };
    expect(heldBeyond({ codes: { basis: 'record' }, texts: {} }, false, '5.10.0', now)).toBe(true);
    expect(heldBeyond({ codes: { basis: 'record' }, texts: {} }, false, '5.4.9', now)).toBe(false);
  });
});

it('the form and the withdrawal say the refusal in its own words, and offer no retry', () => {
  const error = PARTS_NOT_HELD.answer('What happens after a wrong result?');
  const refused = { kind: 'rejected', status: 409, body: { error, code: 'parts_not_held' } } as never;
  expect(statusForOutcome(refused, { viewerId: 'u', timeText: String })).toMatchObject({ text: error, live: 'assertive', next: 'none' });
  const kept = PARTS_NOT_HELD.withdrawal('What happens after a wrong result?');
  expect(kept).toMatch(/^Not withdrawn\./);
  expect(withdrawOutcome({ kind: 'rejected', status: 409, body: { error: kept, code: 'parts_not_held' } } as never)).toEqual({ kind: 'failed', text: kept, retry: false });
});
