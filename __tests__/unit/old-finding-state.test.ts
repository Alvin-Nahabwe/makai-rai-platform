import { describe, expect, it } from 'vitest';
import { deriveFindingState, movedTo, questionsMoved } from '@/lib/findings/state';
import { acceptanceEnd, type StageFact } from '@/lib/findings/itemState';

/** The state of a finding from before findings had types, or raised by hand, with an acceptance that ends (FR-FND-05, FR-FND-06). */
type Input = Parameters<typeof deriveFindingState>[0];
const state = (i: Partial<Input>) => deriveFindingState({ source: 'area', events: [], currentMitigations: [], acceptedRisks: [], ...i });
const done = (findingSeq: number, at?: string) => ({ status: 'done' as const, findingSeq, ...(at !== undefined && { at }) });
const T = (h: number) => `2026-12-30T${String(h).padStart(2, '0')}:00:00.000Z`;

describe('the state with a decision to accept', () => {
  it.each<[string, Partial<Input>, string]>([
    ['it stands', { acceptances: [{ findingSeq: 1, endedAt: null }] }, 'accepted'],
    ['it ended', { acceptances: [{ findingSeq: 1, endedAt: T(9) }] }, 'open'],
    ['the latest one governs, not an earlier one that would still stand', { acceptances: [{ findingSeq: 1, endedAt: null }, { findingSeq: 2, endedAt: T(9) }] }, 'open'],
    ['it took the place of an accepted risk, and ended', { acceptedRisks: [{ findingSeq: 1 }], acceptances: [{ findingSeq: 2, endedAt: T(9) }] }, 'open'],
    ['an accepted risk after it', { acceptedRisks: [{ findingSeq: 3 }], acceptances: [{ findingSeq: 2, endedAt: T(9) }] }, 'closed_accepted_risk'],
    ['a reopening after it', { events: [{ kind: 'reopened', findingSeq: 2 }], acceptances: [{ findingSeq: 1, endedAt: null }] }, 'open'],
    ['a withdrawal', { events: [{ kind: 'withdrawn', findingSeq: 2 }], acceptances: [{ findingSeq: 3, endedAt: null }] }, 'withdrawn'],
    ['an action done while it stands', { currentMitigations: [done(2, T(8))], acceptances: [{ findingSeq: 1, endedAt: null }] }, 'accepted'],
    ['an action done before its end', { currentMitigations: [done(2, T(8))], acceptances: [{ findingSeq: 1, endedAt: T(9) }] }, 'open'],
    ['an action done at the very moment of its end', { currentMitigations: [done(2, T(9))], acceptances: [{ findingSeq: 1, endedAt: T(9) }] }, 'open'],
    ['an action done after its end', { currentMitigations: [done(2, T(10))], acceptances: [{ findingSeq: 1, endedAt: T(9) }] }, 'closed_mitigation'],
    ['an action done at a time nobody gives', { currentMitigations: [done(2)], acceptances: [{ findingSeq: 1, endedAt: T(9) }] }, 'open'],
    ['an action done, with no acceptance and no time', { currentMitigations: [done(2)] }, 'closed_mitigation'],
    ['its questions moved', { moved: true }, 'moved'],
    ['its questions moved after an action closed it', { moved: true, currentMitigations: [done(1, T(9))] }, 'closed_mitigation'],
    ['its questions moved and it is accepted', { moved: true, acceptances: [{ findingSeq: 1, endedAt: null }] }, 'accepted'],
    ['its questions moved and work goes on', { moved: true, currentMitigations: [{ status: 'planned', findingSeq: 1 }] }, 'moved'],
  ])('%s', (_name, input, want) => { expect(state(input)).toBe(want); });
});

describe('the end of an acceptance of a whole finding', () => {
  const whole = (d: { bearer?: 'project' | 'other_people'; endsAt?: string | null; stageFact?: number }, o: { ends?: { id: string; at: string; endsDecision: string | null }[]; stages?: StageFact[]; at?: string; archivedAt?: string | null } = {}) =>
    acceptanceEnd({ decision: { id: 'd', at: T(1), kind: 'accepted', bearer: 'other_people', endsAt: T(20), stageFact: 1, ...d }, ends: [], stages: [{ number: 1, value: 'testing', at: T(0) }], at: T(12), archivedAt: null, ...o })
  const end = (...a: Parameters<typeof whole>) =>
    whole(...a)?.at ?? null;

  const deployed = [{ number: 1, value: 'testing', at: T(0) }, { number: 2, value: 'deployed', at: T(5) }, { number: 3, value: 'testing', at: T(6) }];
  it('is none before its last day has passed, and that moment from then on', () => { expect([end({}), end({}, { at: T(20) }), end({ endsAt: T(12) })]).toEqual([null, T(20), T(12)]); });
  it('is the row that ended it, and no row that ends another', () => { expect([end({}, { ends: [{ id: 'e', at: T(7), endsDecision: 'd' }] }), end({}, { ends: [{ id: 'e', at: T(7), endsDecision: 'x' }] })]).toEqual([T(7), null]); });
  it('is the first of several causes', () => { expect(end({ bearer: 'project', endsAt: T(3) }, { stages: deployed, ends: [{ id: 'e', at: T(7), endsDecision: 'd' }] })).toBe(T(3)); });
  it('is the first use where the project bears the consequence, for good, and only a use after the decision', () => {
    expect([end({ bearer: 'project' }, { stages: deployed }), end({}, { stages: deployed }), end({ bearer: 'project', stageFact: 2 }, { stages: deployed })]).toEqual([T(5), null, null]);
  });
  it('is the day the stage was emptied while it is empty, for the project’s own alone', () => {
    const stages = [{ number: 1, value: 'testing', at: T(0) }, { number: 2, value: null, at: T(4) }];
    expect([end({ bearer: 'project' }, { stages }), end({}, { stages }), end({ bearer: 'project' }, { stages: [...stages, { number: 3, value: 'development', at: T(5) }] }), end({ bearer: 'project' }, { stages: [] })]).toEqual([T(4), null, null, T(1)]);
  });
  it('names its cause', () => {
    const emptied = [{ number: 1, value: 'testing', at: T(0) }, { number: 2, value: null, at: T(4) }];
    expect([
      whole({}, { at: T(20) }), whole({}, { ends: [{ id: 'e', at: T(7), endsDecision: 'd' }] }), whole({ bearer: 'project' }, { stages: deployed }), whole({ bearer: 'project' }, { stages: emptied }), whole({}),
    ].map((e) => e?.how ?? null)).toEqual(['last_day', 'ended', 'first_use', 'no_stage', null]);
  });
  it('does not pass in an archived project', () => { expect(end({}, { at: T(23), archivedAt: T(19) })).toBeNull(); });
});

describe('where a question of an older finding stands now', () => {
  const of = (id: string, raisedBy: number, d: number, finding = `f-${id}`) => ({ id, finding, raisedBy, at: T(d) });
  it('is nowhere else without an item from its own answer or a later one', () => {
    expect(movedTo(2, [])).toBeNull();
    expect(movedTo(2, [of('a', 1, 1)])).toBeNull();
    expect(movedTo(2, [of('a', 2, 3)])).toEqual({ finding: 'f-a', at: T(3) });
  });
  it('is the finding of its latest item, since the day of its first', () => {
    expect(movedTo(1, [of('b', 3, 5), of('a', 2, 4), of('c', 4, 6)])).toEqual({ finding: 'f-c', at: T(4) });
    // Two items of one answer: the later one, and of one moment the last by name, so that every reader takes the same.
    expect(movedTo(1, [of('b', 2, 5), of('a', 2, 4)])!.finding).toBe('f-b');
    expect([movedTo(1, [of('b', 2, 4), of('a', 2, 4)])!.finding, movedTo(1, [of('a', 2, 4), of('b', 2, 4)])!.finding]).toEqual(['f-b', 'f-b']);
  });
  it('makes the finding a moved one when all questions have moved, or the rest is in place and nobody opened it again since', () => {
    const line = (status: string | null, moved: number | null) => ({ status, movedAt: moved === null ? null : T(moved) });
    expect(questionsMoved({ lines: [line('short', null)], reopenedAt: null })).toBe(false);
    expect(questionsMoved({ lines: [line(null, 3), line(null, 4)], reopenedAt: T(9) })).toBe(true);
    expect(questionsMoved({ lines: [line(null, 3), line('short', null)], reopenedAt: null })).toBe(false);
    for (const status of ['in_place', 'withdrawn']) expect(questionsMoved({ lines: [line(null, 3), line(status, null)], reopenedAt: null })).toBe(true);
    expect([2, 3, 4].map((d) => questionsMoved({ lines: [line(null, 3), line('in_place', null)], reopenedAt: T(d) }))).toEqual([true, false, false]);
  });
});
