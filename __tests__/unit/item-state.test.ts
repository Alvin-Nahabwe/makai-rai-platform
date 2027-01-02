import { describe, expect, it } from 'vitest';
import cases from '@/__tests__/fixtures/findings/item-rule-cases.json';
import { duePassed, isOver, itemRaisedBy, itemState, settles, standingLimit, stateOfItems, unknownAfterEnding } from '@/lib/findings/itemState';
import type { ItemState, ItemStateInput, ItemStateName, ItemType, RuleAnswer, RuleDecision, RuleItem, RuleKind, StageFact } from '@/lib/findings/itemState';

/**
 * The state of an open item (FR-FND-01, FR-FND-06). `item-rule-cases.json` holds 102 outcomes that were written by hand from the
 * specification and not from this code: what is on the list after each history of one question.
 */
type Step = { answer: Partial<RuleAnswer>; kind: RuleKind } | { decide: RuleDecision['kind'] };
const AT = '2027-03-01T09:00:00.000Z';
const START = '2026-01-01T09:00:00.000Z';
const TARGET: Partial<Record<RuleDecision['kind'], ItemType[]>> = { accepted: ['concern', 'not_in_place', 'general'], not_examining: ['unknown'], exception: ['required'] };

class Question {
  items: RuleItem[] = []; answers: RuleAnswer[] = []; decisions: RuleDecision[] = []; stages: StageFact[] = [{ number: 1, value: 'development', at: START }];
  due: RuleItem['due'] = null; more: Partial<ItemStateInput> = {};
  state(item: RuleItem): ItemState {
    return itemState({ item, items: this.items, answers: this.answers, decisions: this.decisions, stages: this.stages, dataCollectionStarted: null, switchedOff: false, at: AT, archivedAt: null, ...this.more });
  }
  /** The latest item of a type. */
  latest(type: ItemType): RuleItem | undefined { return this.items.filter((i) => i.type === type).at(-1); }
  of(type: ItemType): ItemState { return this.state(this.latest(type)!); }
  onList(): Record<string, string> { return Object.fromEntries(this.items.map((i) => [i.type, this.state(i).state] as const).filter(([, s]) => !isOver(s))); }
  private raise(type: ItemType): void {
    const number = this.items.filter((i) => i.type === type).length + 1;
    this.items.push({ id: `${type}-${number}`, number, type, due: type === 'concern' || type === 'general' ? null : this.due, raisedBy: this.answers.length });
  }
  answer(kind: RuleKind, a: Partial<RuleAnswer>): this {
    const next: RuleAnswer = { number: this.answers.length + 1, at: START, status: 'done', waived: false, result: null, kind, ...a };
    const before = Object.fromEntries(this.items.map((i) => [i.type, this.of(i.type).state]));
    this.answers.push(next);
    const type = itemRaisedBy(next, before);
    if (type !== null) this.raise(type);
    if (next.waived) this.decide('exception');
    return this;
  }
  decide(kind: RuleDecision['kind'], more: Partial<RuleDecision> = {}): this {
    const item = this.items.find((i) => !isOver(this.state(i).state) && (kind === 'no_longer_applies' || TARGET[kind]!.includes(i.type)))!;
    this.decisions.push({
      id: `d${this.decisions.length + 1}`, number: this.decisions.length + 1, at: START, item: item.id, kind, answerSeen: this.answers.length, bearer: kind === 'accepted' ? 'other_people' : null,
      covers: kind === 'exception' ? 'all' : null, endsAt: null, stageFact: this.stages.length, endsDecision: null, ...more,
    });
    if (kind === 'no_longer_applies' && item.type === 'concern' && unknownAfterEnding(this.answers)) this.raise('unknown');
    return this;
  }
  end(id: string): this {
    this.decisions.push({ id: `e-${id}`, number: this.decisions.length + 1, at: START, item: null, kind: 'ended', answerSeen: this.answers.length, bearer: null, covers: null, endsAt: null, stageFact: 0, endsDecision: id });
    return this;
  }
  stage(value: string | null): this { this.stages.push({ number: this.stages.length + 1, value, at: START }); return this; }
}
const play = (steps: Step[]): Question => {
  const q = new Question();
  for (const s of steps) if ('decide' in s) q.decide(s.decide); else q.answer(s.kind, s.answer);
  return q;
};

describe('what is on the list after a history of answers and decisions', () => {
  it.each((cases as { history: string; steps: Step[]; counts: Record<string, string> }[]).map((c) => [c.history, c] as const))('%s', (_h, c) => {
    expect(play(c.steps).onList()).toEqual(c.counts);
  });

  it('does not depend on the order in which the rows are read', () => {
    for (const c of cases as { steps: Step[] }[]) {
      const q = play(c.steps);
      const before = q.items.map((i) => q.state(i));
      q.answers.reverse(); q.decisions.reverse(); q.stages.reverse();
      const again = q.items.map((i) => q.state(i));
      expect(again).toEqual(before);
    }
    const q = new Question().stage('testing'); q.due = 'before_use';
    q.answer('safeguard', { status: 'not_yet' });
    q.stages.reverse();
    expect(q.of('not_in_place').state).toBe('open');
  });
});

describe('an examination whose form does not ask what it showed', () => {
  const E: RuleKind = 'examination_without_result';
  it('is not known yet until "Yes", and never raises a problem', () => {
    expect(play([{ kind: E, answer: { status: 'not_yet' } }]).onList()).toEqual({ unknown: 'open' });
    expect(play([{ kind: E, answer: { status: 'partly' } }, { kind: E, answer: {} }]).onList()).toEqual({});
    expect(play([{ kind: E, answer: {} }]).items).toEqual([]);
  });
});

it('a record raises nothing, and an answer to it settles all but a problem', () => {
  for (const status of ['not_yet', 'partly', 'done'] as const) expect(play([{ kind: 'record', answer: { status } }]).items).toEqual([]);
  for (const t of ['unknown', 'not_in_place', 'required', 'general'] as const) expect(settles(t, { status: 'not_yet', result: null, kind: 'record' }), t).toBe(true);
  expect(settles('concern', { status: 'done', result: null, kind: 'record' })).toBe(false);
});

it('a problem that was found and fixed settles it, as finding none does', () => {
  const q = new Question().answer('examination', { status: 'partly', result: 'concern' }).answer('examination', { result: 'fixed' });
  expect(q.of('concern')).toEqual({ state: 'settled', by: { answer: 2 } });
});

it('a found problem that "Does not apply" settled is open again once that is taken back, whatever the kind of the question by then', () => {
  for (const kind of ['examination', 'examination_without_result', 'safeguard', 'rule', 'record', 'general'] as const) {
    const q = new Question().answer('examination', { result: 'concern' }).answer(kind, { status: 'not_applicable' });
    expect(q.of('concern').state, kind).toBe('settled');
    expect(q.answer(kind, { status: 'withdrawn' }).of('concern').state, kind).toBe('open');
  }
});

describe('due points', () => {
  it.each([
    // stage, data collection has started: which points have passed
    ['concept', null, []], ['concept', false, []], ['concept', true, ['before_data']], ['development', false, ['before_data']], ['testing', null, ['before_data', 'before_use']],
    ['deployed', null, ['before_data', 'before_use', 'in_use']], ['retired', null, ['before_data', 'before_use', 'in_use']], [null, false, ['before_data', 'before_use', 'in_use']],
  ] as const)('stage %s, data collection %s', (stage, dataCollectionStarted, passed) => {
    expect((['before_data', 'before_use', 'in_use'] as const).filter((d) => duePassed(d, { stage, dataCollectionStarted }))).toEqual(passed);
  });

  it('make an item wait and count again by the stage of the day, and never a problem', () => {
    const q = new Question(); q.due = 'before_use';
    q.answer('safeguard', { status: 'not_yet' });
    expect(q.of('not_in_place')).toEqual({ state: 'later' });
    expect(q.stage('testing').of('not_in_place').state).toBe('open');
    expect(q.stage('development').of('not_in_place').state).toBe('later');
    expect(q.stage(null).of('not_in_place').state).toBe('open');
    q.answer('safeguard', {});
    expect(q.of('not_in_place').state).toBe('settled');
    for (const [type, e] of [['concern', new Question().answer('examination', { result: 'concern' })], ['general', new Question().answer('general', { status: 'not_yet' })]] as const) {
      e.items[0].due = 'in_use';
      expect(e.of(type).state, type).toBe('open');
    }
  });

  it('are not asked while a decision stands', () => {
    const q = new Question(); q.due = 'before_use';
    q.answer('safeguard', { status: 'not_yet' }).decide('accepted');
    expect(q.of('not_in_place')).toEqual({ state: 'accepted', by: { decision: 'd1' } });
  });
});

describe('the end of a decision', () => {
  const missing = () => new Question().answer('safeguard', { status: 'not_yet' });
  it('comes with the moment after its last day, and in an archived project not', () => {
    const q = missing().decide('accepted', { endsAt: AT });
    expect(q.of('not_in_place')).toEqual({ state: 'open', after: { decision: 'd1', how: 'last_day' } });
    q.more = { at: '2027-03-01T08:59:59.999Z' };
    expect(q.of('not_in_place').state).toBe('accepted');
    // The same moment written another way, as a stored value can be.
    for (const end of ['2027-03-01T09:00:00Z', '2027-03-01T12:00:00+03:00']) expect(missing().decide('accepted', { endsAt: end }).of('not_in_place').state).toBe('open');
    q.more = { at: '2030-01-01T00:00:00.000Z', archivedAt: '2027-02-01T00:00:00.000Z' };
    expect(q.of('not_in_place').state).toBe('accepted');
  });

  it('comes for good with the first use where the project itself bears the consequence', () => {
    const own = missing().decide('accepted', { bearer: 'project' });
    expect(own.stage('testing').of('not_in_place').state).toBe('accepted');
    // An emptied stage: not counted now, counted again when another stage is given.
    expect(own.stage(null).of('not_in_place')).toEqual({ state: 'open', after: { decision: 'd1', how: 'no_stage' } });
    expect(own.stage('testing').of('not_in_place').state).toBe('accepted');
    expect(own.stage('deployed').of('not_in_place')).toEqual({ state: 'open', after: { decision: 'd1', how: 'first_use', fact: 5 } });
    expect(own.stage('development').of('not_in_place').state).toBe('open');
    expect(missing().decide('accepted').stage('deployed').of('not_in_place').state).toBe('accepted');
    // Given up without having been used is no first use.
    expect(missing().decide('accepted', { bearer: 'project' }).stage('retired').of('not_in_place').state).toBe('accepted');
    const unexamined = new Question().answer('examination', { status: 'not_yet' }).decide('not_examining').stage('deployed');
    expect(unexamined.of('unknown')).toEqual({ state: 'open', after: { decision: 'd1', how: 'first_use', fact: 2 } });
    // A use before the decision ends nothing.
    const back = new Question().stage('deployed').stage('development').answer('examination', { status: 'not_yet' }).decide('not_examining');
    expect(back.of('unknown').state).toBe('not_examining');
  });

  it('has the cause that came first, where there were several', () => {
    const on = (day: string) => `${day}T09:00:00.000Z`;
    const q = new Question();
    q.answer('safeguard', { status: 'partly', at: on('2026-01-10') }).decide('accepted', { bearer: 'project', endsAt: on('2026-06-30'), at: on('2026-01-11') });
    q.answer('safeguard', { status: 'not_yet', at: on('2026-09-01') });
    q.stages.push({ number: 2, value: 'deployed', at: on('2026-10-01') });
    expect(q.of('not_in_place').after).toEqual({ decision: 'd1', how: 'last_day' });
    q.decisions[0].endsAt = on('2026-12-31');
    expect(q.of('not_in_place').after).toEqual({ decision: 'd1', how: 'answer', number: 2 });
    q.stages[1].at = on('2026-08-01');
    expect(q.of('not_in_place').after).toEqual({ decision: 'd1', how: 'first_use', fact: 2 });
    q.end('d1'); q.decisions.at(-1)!.at = on('2026-07-01');
    expect(q.of('not_in_place').after).toEqual({ decision: 'd1', how: 'ended', row: 'e-d1' });
  });

  it('is said of an item that waits for its due point too, and so is an exception for part of it', () => {
    const q = new Question(); q.due = 'before_use';
    q.answer('safeguard', { status: 'not_yet' }).decide('accepted', { endsAt: AT });
    expect(q.of('not_in_place')).toEqual({ state: 'later', after: { decision: 'd1', how: 'last_day' } });
    const e = new Question(); e.due = 'before_use';
    expect(e.answer('rule', { status: 'partly' }).decide('exception', { covers: 'part' }).of('required')).toEqual({ state: 'later', beside: { decision: 'd1' } });
  });

  it('comes with the row that ends it, and the one before does not come back', () => {
    const q = missing().decide('accepted').decide('accepted');
    expect(q.of('not_in_place')).toEqual({ state: 'accepted', by: { decision: 'd2' } });
    expect(q.end('d2').of('not_in_place')).toEqual({ state: 'open', after: { decision: 'd2', how: 'ended', row: 'e-d2' } });
  });
});

describe('an exception', () => {
  const partly = () => new Question().answer('rule', { status: 'partly' });
  it('for part of what is missing, or for not sure, stands beside an open item', () => {
    for (const covers of ['part', 'not_sure'] as const) expect(partly().decide('exception', { covers }).of('required')).toEqual({ state: 'open', beside: { decision: 'd1' } });
    expect(partly().decide('exception').of('required').state).toBe('exception');
  });
  it('for part of it still ends on its last day', () => {
    expect(partly().decide('exception', { covers: 'part', endsAt: AT }).of('required')).toEqual({ state: 'open', after: { decision: 'd1', how: 'last_day' } });
  });
});

it('the personal data answer settles an item while it switches the question off, as it stands today', () => {
  const q = new Question().answer('rule', { status: 'not_yet' });
  q.more = { switchedOff: true };
  expect(q.of('required')).toEqual({ state: 'settled', by: { scope: true } });
  q.more = {};
  expect(q.of('required').state).toBe('open');
});

it('each state names what it rests on', () => {
  expect(new Question().answer('safeguard', { status: 'not_yet' }).answer('safeguard', {}).of('not_in_place')).toEqual({ state: 'settled', by: { answer: 2 } });
  expect(new Question().answer('safeguard', { status: 'not_yet' }).answer('safeguard', { status: 'withdrawn' }).of('not_in_place')).toEqual({ state: 'withdrawn', by: { answer: 2 } });
  expect(new Question().answer('safeguard', { status: 'not_yet' }).decide('no_longer_applies').of('not_in_place')).toEqual({ state: 'ended', by: { decision: 'd1' } });
  const worse = new Question().answer('safeguard', { status: 'partly' }).decide('accepted').answer('safeguard', { status: 'not_yet' });
  expect(worse.of('not_in_place')).toEqual({ state: 'open', after: { decision: 'd1', how: 'answer', number: 2 } });
});

describe('the record that a question cannot be found out', () => {
  const said = (...answers: Array<Partial<RuleAnswer> & { kind?: RuleKind }>): RuleAnswer[] => answers.map((a, i) => ({ number: i + 1, at: START, status: 'done', waived: false, result: null, kind: 'examination', ...a }));
  const limit = (id: string, answerSeen: number) => ({ id, kind: 'cannot_establish' as const, answerSeen, endsDecision: null });
  const ended = (id: string) => ({ id: `end-${id}`, kind: 'ended' as const, answerSeen: 0, endsDecision: id });
  const [short, clean] = [{ status: 'not_yet' as const }, { result: 'none' as const }];

  it('stands until somebody ends it, and the later of two stands', () => {
    expect(standingLimit([], said(short))).toBeUndefined();
    expect(standingLimit([limit('a', 1)], said(short))?.id).toBe('a');
    expect(standingLimit([limit('a', 1), limit('b', 1)], said(short))?.id).toBe('b');
    expect(standingLimit([limit('a', 1), ended('a')], said(short))).toBeUndefined();
    // The one before does not come back.
    expect(standingLimit([limit('a', 1), limit('b', 1), ended('b')], said(short))).toBeUndefined();
  });
  it.each<[string, Partial<RuleAnswer>]>([
    ['a clean check', clean], ['a problem that was dealt with', { result: 'fixed' }], ['"Not applicable"', { status: 'not_applicable' }], ['"Yes" where no result is asked', { kind: 'record' }],
    ['"Yes" to a check whose form asks for no result', { kind: 'examination_without_result' }],
  ])('ends with %s given after it, for good', (_what, a) => {
    expect(standingLimit([limit('a', 1)], said(short, a))).toBeUndefined();
    expect(standingLimit([limit('a', 0)], said(a))).toBeUndefined();
    expect(standingLimit([limit('a', 1)], said(short, a, { status: 'withdrawn' }))).toBeUndefined();
  });
  it.each<[string, Partial<RuleAnswer>]>([
    ['"Yes" without a result', {}], ['a problem found', { result: 'concern' }], ['too little information', { result: 'too_little' }], ['"Partly"', { status: 'partly', kind: 'record' }], ['a withdrawal', { status: 'withdrawn' }],
  ])('stands after %s', (_what, a) => { expect(standingLimit([limit('a', 1)], said(short, a))?.id).toBe('a'); });
  it('stands when the same "Yes" is saved again: it was recorded beside that answer', () => {
    expect(standingLimit([limit('a', 1)], said(clean, { result: 'none' }))?.id).toBe('a');
    expect(standingLimit([limit('a', 1)], said(clean, { result: 'fixed' }, clean))?.id).toBe('a');
  });
  it.each<[string, Array<Partial<RuleAnswer>>]>([
    ['"Not yet" between the two', [clean, short, clean]], ['a withdrawal between them', [clean, { status: 'withdrawn' }, clean]],
    ['another answer than the one it stood beside', [{ status: 'not_applicable' }, clean]], ['a check where no result was asked before', [{ kind: 'record' }, clean]],
  ])('ends with a full answer that is not the same one again: %s', (_what, given) => {
    expect(standingLimit([limit('a', 1)], said(...given))).toBeUndefined();
    expect(standingLimit([limit('a', 1)], said(...given.slice(0, -1)))?.id).toBe('a');
  });
});

describe('what a finding of items is called by', () => {
  it.each<[string, ItemStateName[]]>([
    ['open', ['settled', 'accepted', 'open', 'later']], ['accepted', ['later', 'exception', 'accepted']], ['exception', ['not_examining', 'exception']], ['not_examining', ['later', 'not_examining']],
    ['later', ['settled', 'later']], ['settled', ['ended', 'withdrawn', 'settled']], ['ended', ['withdrawn', 'ended']], ['answer_withdrawn', ['withdrawn', 'earlier']], ['settled', ['earlier']],
  ])('%s', (want, states) => { expect(stateOfItems(states)).toBe(want); });
});
