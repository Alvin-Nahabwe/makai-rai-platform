import { describe, expect, it } from 'vitest';
import { noticesDue, type DecisionWithLastDay } from '@/lib/reminders/endNotices';

/** Which notices are due at a moment, from the decisions that have a last day (FR-FND-05). Pure. */
const d = (lastDay: string, madeAt = '2026-10-01T08:00:00.000Z', projectId = 'p1'): DecisionWithLastDay => ({ projectId, lastDay, madeAt });
const at = (eat: string) => new Date(`${eat}:00.000+03:00`);
const due = (decisions: DecisionWithLastDay[], eat: string) => noticesDue(decisions, at(eat)).map((n) => [n.projectId, n.lastDay, n.count]);

describe('noticesDue', () => {
  it.each([
    ['30 days before, from 06:00 in East Africa', '2026-12-31T06:00', true],
    ['a minute earlier', '2026-12-31T05:59', false],
    ['the evening before', '2026-12-30T23:59', false],
    ['a day later, at any hour, for a night that was missed', '2027-01-01T00:10', true],
    ['on the last day, to its end', '2027-01-30T23:59', true],
    ['once the last day has passed', '2027-01-31T00:00', false],
  ])('%s: %s, %s', (_name, now, want) => { expect(due([d('2027-01-30')], now)).toEqual(want ? [['p1', '2027-01-30', 1]] : []); });

  it.each([
    ['30 days before by the day in East Africa', '2026-12-30T21:00:00.000Z', true],
    ['the last moment of that day', '2026-12-31T20:59:59.999Z', true],
    ['the next day', '2026-12-31T21:00:00.000Z', false],
  ])('a decision made %s', (_name, madeAt, want) => { expect(due([d('2027-01-30', madeAt)], '2027-01-10T12:00')).toHaveLength(want ? 1 : 0); });

  it('counts every decision of the day where one of them was made in time', () => {
    expect(due([d('2027-01-30'), d('2027-01-30', '2027-01-05T08:00:00.000Z')], '2027-01-10T12:00')).toEqual([['p1', '2027-01-30', 2]]);
  });
  it('keeps projects and days apart, the nearest day first', () => {
    expect(due([d('2027-01-30'), d('2027-01-20'), d('2027-01-20', undefined, 'p0'), d('2027-03-01')], '2027-01-10T12:00')).toEqual([['p0', '2027-01-20', 1], ['p1', '2027-01-20', 1], ['p1', '2027-01-30', 1]]);
  });
});
