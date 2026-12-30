import { itemsWithStates } from '@/lib/data/items';
import type { FollowUpSourceRows } from '@/lib/data/tenant';
import { CHECK_DAYS, standingKind } from '@/lib/findings/decisionEnds';
import { FindingIntegrityError } from '@/lib/findings/lines';
import { eatDate } from '@/lib/followup/overdue';
import { findingStates } from '@/lib/followup/rules';
import type { CalendarDate, UtcInstant } from '@/types/record';

/**
 * Which decisions about findings end soon enough for a mail to the owners and admins (FR-FND-05). Pure: the reminder run reads the rows and
 * sends. A decision counts by the rule of states that "Decisions to check again" on the findings page follows, so the mail and the page give
 * one number.
 */

export type DecisionWithLastDay = { projectId: string; lastDay: CalendarDate; madeAt: UtcInstant };
export type EndNotice = { projectId: string; lastDay: CalendarDate; count: number };

const DAY_MS = 86_400_000;
/** A day's mails start at 06:00 in East Africa, as the reminders of a mitigation do. */
const MORNING_MS = 6 * 3_600_000;

/** The decisions that stand now and have a last day, in the projects that are not archived. */
export function decisionsWithLastDay(rows: FollowUpSourceRows): DecisionWithLastDay[] {
  const archived = new Set(rows.archivedProjectIds);
  const { items, old } = rows;
  const madeAt = new Map((items?.decisions ?? []).map((d) => [d.id, d.at]));
  const onItems = items === undefined ? [] : itemsWithStates(items, new Date(items.readAt)).flatMap((i): DecisionWithLastDay[] => {
    if (standingKind(i.state) === null || i.until === null) return [];
    const at = madeAt.get(i.state.by?.decision ?? i.state.beside?.decision ?? '');
    if (at === undefined) throw new FindingIntegrityError(`end notices: the decision that item ${i.id} rests on was not read`);
    return [{ projectId: i.projectId, lastDay: i.until, madeAt: at }];
  });
  const states = findingStates(rows);
  const onFindings = rows.findings.flatMap((f): DecisionWithLastDay[] => {
    const last = states.get(f.id) === 'accepted' ? old?.get(f.id)?.acceptances.at(-1) : undefined;
    return last === undefined || last.lastDay === null ? [] : [{ projectId: f.projectId, lastDay: last.lastDay, madeAt: last.at }];
  });
  return [...onItems, ...onFindings].filter((d) => !archived.has(d.projectId));
}

/**
 * One notice for each project and last day, from 30 days before it to its end, so that a night without a run is made up. None where every
 * decision of that day was made with fewer than 30 days to go: whoever made it had just read the day.
 */
export function noticesDue(decisions: readonly DecisionWithLastDay[], now: Date): EndNotice[] {
  const today = eatDate(now);
  const reached = eatDate(new Date(now.getTime() - MORNING_MS));
  const out: EndNotice[] = [];
  for (const mine of Map.groupBy(decisions, (d) => `${d.lastDay} ${d.projectId}`).values()) {
    const { projectId, lastDay } = mine[0];
    const from = new Date(Date.parse(`${lastDay}T00:00:00Z`) - CHECK_DAYS * DAY_MS).toISOString().slice(0, 10);
    if (lastDay < today || from > reached || !mine.some((d) => eatDate(new Date(d.madeAt)) <= from)) continue;
    out.push({ projectId, lastDay, count: mine.length });
  }
  return out.sort((a, b) => a.lastDay.localeCompare(b.lastDay) || a.projectId.localeCompare(b.projectId));
}
