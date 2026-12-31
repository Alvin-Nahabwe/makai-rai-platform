import { describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { ValidationFailed } from '@/lib/http/errors';
import { parseSaveDecisionRequest } from '@/lib/decision/parse';
import { DECISION_FIELDS_COPY as M } from '@/lib/findings/decisionCopy';
import { parseEndDecision, parseException, parseItemDecision } from '@/lib/findings/itemDecisionRules';

/** The shape of the requests that decide on open items: every key is asked for, every fault is named, and nothing else comes through. */
const requestId = randomUUID();
const decided = { requestId, reason: 'A reason.', decidedBy: { kind: 'outside_role', role: 'supervisor' } };
const items = [{ itemId: 'item-1', answerNumber: 2 }];
const FULL = {
  accepted: { kind: 'accepted', ...decided, items, bearer: 'other_people', lastDay: '2027-06-30', inCharge: 'Head', onBehalfOf: 'Patients', decidedOn: '2026-12-01', reference: 'R 1', evidenceId: 'ev-1' },
  not_examining: { kind: 'not_examining', ...decided, items, goOnWithout: 'The pilot', bringBack: 'A second site', lastDay: null },
  no_longer_applies: { kind: 'no_longer_applies', ...decided, items, code: 'recorded_by_mistake' },
  cannot_establish: { kind: 'cannot_establish', ...decided, questionId: 'Q-1', answerNumber: null, replaces: null, leavesOpen: 'The labels', lookAgainOn: '2027-01-31', goOn: 'replace' },
} as const;
const BOXES = { body: 'Committee', coverage: 'The records', covers: 'part', reference: null, decidedOn: '2026-12-01', lastDay: '2027-12-01', noLastDay: false, evidenceId: null };
const EXCEPTION = { requestId, items, ...BOXES };

/** The faulty fields of a body, in order. */
function faults(parse: (b: unknown) => unknown, body: unknown): string[] {
  try { parse(body); } catch (e) { if (e instanceof ValidationFailed) return e.extra!.fields!.map((f) => f.field); throw e; }
  return [];
}

describe('a decision on an item', () => {
  it.each(Object.entries(FULL))('%s: gives back exactly its own keys, and an unknown one never', (_k, body) => {
    expect(parseItemDecision({ ...body, enteredById: 'someone', receivedAt: 'now' })).toEqual(body);
    // What the service is given is parsed again, so the parser accepts its own result.
    expect(parseItemDecision(parseItemDecision(body))).toEqual(body);
  });

  it.each(Object.entries(FULL))('%s: names each key that is missing', (_k, body) => {
    for (const key of Object.keys(body).filter((k) => k !== 'kind')) {
      const { [key as 'reason']: _gone, ...rest } = body;
      expect([key, faults(parseItemDecision, rest)]).toEqual([key, [key]]);
    }
  });

  it('trims a text, writes it in one form, and refuses one that is blank, too long or cannot be stored', () => {
    expect(parseItemDecision({ ...FULL.no_longer_applies, reason: '  Cafe\u0301  ' })).toMatchObject({ reason: 'Caf\u00e9' });
    for (const reason of ['', '   ', 'x'.repeat(4001), 'a\u0000b', '\ud800', 7, null]) expect(faults(parseItemDecision, { ...FULL.no_longer_applies, reason })).toEqual(['reason']);
    for (const inCharge of ['', 'x'.repeat(201)]) expect(faults(parseItemDecision, { ...FULL.accepted, inCharge })).toEqual(['inCharge']);
    expect(faults(parseItemDecision, { ...FULL.accepted, reference: 'x'.repeat(201) })).toEqual(['reference']);
    expect(parseItemDecision({ ...FULL.accepted, bearer: 'project', reference: '  ' })).toMatchObject({ reference: null });
  });

  it('asks for the person in charge only where other people bear the consequence, and drops one named for the project itself', () => {
    const own = { ...FULL.accepted, bearer: 'project', decidedOn: null };
    expect(parseItemDecision(own)).toMatchObject({ bearer: 'project', inCharge: null, onBehalfOf: null, decidedOn: null });
    expect(faults(parseItemDecision, { ...FULL.accepted, inCharge: null, onBehalfOf: null, decidedOn: null, reference: ' ' })).toEqual(['inCharge', 'onBehalfOf', 'decidedOn', 'reference']);
    expect(faults(parseItemDecision, { ...FULL.accepted, lastDay: null })).toEqual(['lastDay']);
  });

  it('refuses a day that does not exist, a code of another list, and a person of no known kind', () => {
    expect(faults(parseItemDecision, { ...FULL.accepted, lastDay: '2027-02-30' })).toEqual(['lastDay']);
    expect(faults(parseItemDecision, { ...FULL.no_longer_applies, code: 'by_hand' })).toEqual(['code']);
    for (const decidedBy of [null, {}, { kind: 'member' }, { kind: 'outside_role', role: 'boss' }]) expect(faults(parseItemDecision, { ...FULL.accepted, decidedBy })).toEqual(['decidedBy']);
    for (const kind of ['exception', 'ended', undefined, 3]) expect(faults(parseItemDecision, { ...FULL.accepted, kind })).toEqual(['kind']);
    expect(faults(parseItemDecision, 'text')).toEqual(['body']);
    expect(faults(parseItemDecision, { ...FULL.accepted, requestId: 'x' })).toEqual(['requestId']);
  });

  it('takes one to a hundred items, each once', () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => ({ itemId: `i${i}`, answerNumber: 1 }));
    expect(faults(parseItemDecision, { ...FULL.accepted, items: many(100) })).toEqual([]);
    for (const wrong of [[], many(101), [...items, ...items], [{ itemId: '', answerNumber: 1 }], [{ itemId: 'a', answerNumber: 0 }], [{ itemId: 'a' }], 'a']) expect(faults(parseItemDecision, { ...FULL.accepted, items: wrong })).toEqual(['items']);
  });
});

describe('an exception', () => {
  it('has a last day, or the person says that it has none; an empty day alone says nothing', () => {
    expect(parseException(EXCEPTION)).toEqual(EXCEPTION);
    expect(parseException({ ...EXCEPTION, lastDay: null, noLastDay: true })).toMatchObject({ lastDay: null, noLastDay: true });
    expect(faults(parseException, { ...EXCEPTION, lastDay: null })).toEqual(['lastDay']);
    // A day and "no last day" together say two things.
    expect(faults(parseException, { ...EXCEPTION, noLastDay: true })).toEqual(['lastDay']);
  });

  it('names each box that is empty', () => {
    expect(faults(parseException, { requestId, items })).toEqual(['body', 'coverage', 'covers', 'reference', 'decidedOn', 'lastDay', 'evidenceId']);
  });

  it('ends with a reason', () => {
    expect(parseEndDecision({ requestId, reason: ' Over. ' })).toEqual({ requestId, reason: 'Over.' });
    expect(faults(parseEndDecision, {})).toEqual(['requestId', 'reason']);
  });
});

describe('the save of an answer with a decision', () => {
  const answer = {
    requestId, stage: 'pre-processing', questionId: 'Q-PP-13', baseVersionNumber: null, contentSemver: '5.4.0', status: 'not_yet', scopeAnswer: null, optionsInPlace: [], reasonCode: null, reason: '',
    decidedBy: { kind: 'outside_role', role: 'supervisor' }, declaredDate: '2026-12-01', evidenceIds: [],
  };
  it('leaves the new keys out of a request that has none, so its digest is what it was', () => {
    expect(Object.keys(parseSaveDecisionRequest(answer))).toEqual(expect.not.arrayContaining(['waived', 'exception', 'standing']));
  });
  it('takes the waiver, its boxes and the reply, and nothing beside them', () => {
    const more = { waived: true, exception: BOXES, standing: { decisionId: 'd', reply: 'not_sure' } };
    expect(parseSaveDecisionRequest({ ...answer, waived: true, exception: { ...BOXES, extra: 1 }, standing: { ...more.standing, extra: 1 } })).toEqual({ ...answer, ...more });
  });
  it('names a box of the exception with its place, and refuses a waiver or a reply that is no such thing', () => {
    expect(faults(parseSaveDecisionRequest, { ...answer, exception: { ...BOXES, body: '', covers: 'most' } })).toEqual(['exception.body', 'exception.covers']);
    expect(faults(parseSaveDecisionRequest, { ...answer, exception: null })).toContain('exception.body');
    expect(faults(parseSaveDecisionRequest, { ...answer, waived: false })).toEqual(['status']);
    for (const standing of [null, 'yes', {}, { decisionId: '', reply: 'yes' }, { decisionId: 'd', reply: 'maybe' }]) expect(faults(parseSaveDecisionRequest, { ...answer, standing })).toEqual(['standing']);
  });
});

it('has a message for each box, that says what to do', () => {
  for (const [k, text] of Object.entries(M)) expect([k, /[.?]$/.test(text), text.includes('undefined')]).toEqual([k, true, false]);
});
