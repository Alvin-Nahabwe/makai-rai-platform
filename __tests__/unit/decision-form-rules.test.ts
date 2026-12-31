import { describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { decisionBody, decisionFormErrors, emptyDecision, type DecisionDraft, type DecisionFormKind } from '@/lib/findings/decisionForm';
import { DECISION_FIELDS_COPY as M } from '@/lib/findings/decisionCopy';
import { parseEndDecision, parseException, parseItemDecision } from '@/lib/findings/itemDecisionRules';
import { ValidationFailed } from '@/lib/http/errors';

/**
 * The form in which a person records a decision about open questions (FR-FND-05). What it sends has to pass the server's own reader, and what
 * it says is missing has to be what the server would say.
 */
const TODAY = '2027-06-20';
const day = (iso: string) => { const [year, month, d] = iso.split('-'); return { day: String(Number(d)), month: String(Number(month)), year }; };
const FULL: DecisionDraft = {
  ...emptyDecision, items: ['item-1'], decidedBy: 'member:user-1', reason: 'Checked by hand.', bearer: 'other_people', inCharge: 'Head of the office', onBehalfOf: 'The patients',
  decidedOn: day('2027-06-01'), lastDay: day('2027-09-30'), reference: 'Minute 4', goOnWithout: 'A smaller model', bringBack: 'Training from scratch', code: 'not_done_any_more',
  body: 'The ethics committee', coverage: 'The recordings of 2024', covers: 'all',
};
const KINDS: DecisionFormKind[] = ['accepted', 'not_examining', 'no_longer_applies', 'exception', 'end'];
const TARGET = { items: [{ itemId: 'item-1', answerNumber: 2 }, { itemId: 'item-2', answerNumber: 1 }] };
const parse = { accepted: parseItemDecision, not_examining: parseItemDecision, no_longer_applies: parseItemDecision, exception: parseException, end: parseEndDecision };
/** What the server says about what this draft sends, by field. */
function server(kind: DecisionFormKind, d: DecisionDraft, target: Parameters<typeof decisionBody>[2] = TARGET): Record<string, string> {
  try { parse[kind]({ requestId: randomUUID(), ...decisionBody(kind, d, target) }); return {}; } catch (e) {
    if (e instanceof ValidationFailed) return Object.fromEntries((e.extra?.fields ?? []).map((f) => [f.field, f.message]));
    throw e;
  }
}
const form = (kind: DecisionFormKind, d: DecisionDraft, whole = false) => Object.fromEntries(decisionFormErrors(kind, d, { today: TODAY, whole }).map((e) => [e.field, e.message]));

describe('a form that is filled in', () => {
  it.each(KINDS)('%s: nothing is missing, and the server reads it', (kind) => { expect([form(kind, FULL), server(kind, FULL)]).toEqual([{}, {}]); });
  it('accepts a finding as a whole without choosing questions', () => {
    expect([form('accepted', { ...FULL, items: [] }, true), server('accepted', { ...FULL, items: [] }, { findingId: 'finding-1' })]).toEqual([{}, {}]);
    expect(decisionBody('accepted', FULL, { findingId: 'finding-1' })).toMatchObject({ findingId: 'finding-1' });
    expect(decisionBody('accepted', FULL, { findingId: 'finding-1' })).not.toHaveProperty('items');
  });
  it('sends only the questions that are ticked, each with the answer that the person saw', () => {
    expect(decisionBody('accepted', { ...FULL, items: ['item-2'] }, TARGET)).toMatchObject({ items: [{ itemId: 'item-2', answerNumber: 1 }] });
  });
  it('sends nothing of what was typed for other people once the project bears it itself', () => {
    expect(decisionBody('accepted', { ...FULL, bearer: 'project' }, TARGET)).toMatchObject({ bearer: 'project', inCharge: null, onBehalfOf: null, decidedOn: null });
  });
  it('an exception without a last day says so', () => {
    const d = { ...FULL, lastDay: emptyDecision.lastDay, noLastDay: true };
    expect([form('exception', d), server('exception', d)]).toEqual([{}, {}]);
    expect(decisionBody('exception', d, TARGET)).toMatchObject({ lastDay: null, noLastDay: true });
  });
  it('leaves an optional box out when it is empty', () => {
    const d = { ...FULL, reference: ' ', lastDay: emptyDecision.lastDay };
    expect([form('not_examining', d), server('not_examining', d)]).toEqual([{}, {}]);
    expect(decisionBody('not_examining', d, TARGET)).toMatchObject({ lastDay: null });
    const own: DecisionDraft = { ...FULL, bearer: 'project', reference: ' ' };
    expect([form('accepted', own), server('accepted', own)]).toEqual([{}, {}]);
    expect(decisionBody('accepted', own, TARGET)).toMatchObject({ reference: null });
  });
});

describe('an empty form', () => {
  it.each(KINDS)('%s: says of each box what the server would say', (kind) => {
    const mine = form(kind, emptyDecision);
    expect(Object.keys(mine).length).toBeGreaterThan(0);
    expect(mine).toEqual(server(kind, emptyDecision));
  });
  it('asks for the person in charge only where other people bear the consequence', () => {
    expect(Object.keys(form('accepted', { ...emptyDecision, bearer: 'other_people' }))).toEqual(expect.arrayContaining(['inCharge', 'onBehalfOf', 'decidedOn', 'reference']));
    expect(form('accepted', { ...emptyDecision, bearer: 'other_people' })).toEqual(server('accepted', { ...emptyDecision, bearer: 'other_people' }));
    expect(form('accepted', { ...FULL, bearer: 'project', inCharge: '', onBehalfOf: '', decidedOn: emptyDecision.decidedOn })).toEqual({});
  });
});

describe('a box that is wrong', () => {
  const NOT_A_DAY = { day: '31', month: '2', year: '2027' };
  it.each<[string, DecisionFormKind, Partial<DecisionDraft>, Record<string, string>]>([
    ['a day that does not exist', 'accepted', { lastDay: NOT_A_DAY }, { lastDay: M.lastDay }],
    ['a half-typed day in an optional box', 'not_examining', { lastDay: { day: '3', month: '', year: '' } }, { lastDay: M.lastDay }],
    ['a last day that has passed', 'accepted', { lastDay: day('2027-06-19') }, { lastDay: M.lastDayPast }],
    ['a day of decision in the future', 'exception', { decidedOn: day('2027-06-21') }, { decidedOn: M.grantedOnLater }],
    ['a last day and "It has no last day"', 'exception', { noLastDay: true }, { lastDay: M.lastDayOrNone }],
  ])('%s', (_name, kind, over, want) => { expect(form(kind, { ...FULL, ...over })).toEqual(want); });
  it('allows today as the last day and as the day of the decision', () => { expect(form('exception', { ...FULL, lastDay: day(TODAY), decidedOn: day(TODAY) })).toEqual({}); });
  it('says how long a text is that is too long, as the server does', () => {
    const d = { ...FULL, body: 'x'.repeat(201), reference: 'y'.repeat(201), coverage: 'z'.repeat(4001) };
    expect(Object.keys(form('exception', d)).sort()).toEqual(['body', 'coverage', 'reference']);
    expect(form('exception', d)).toEqual(server('exception', d));
  });
});
