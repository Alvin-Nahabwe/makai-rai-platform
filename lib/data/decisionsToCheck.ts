import { withOrg, type OrgContext } from '@/lib/data/tenant';
import { findingViewsOf } from '@/lib/data/findings';
import { CHECK_DAYS, decisionsAmong, type DecisionToCheck } from '@/lib/findings/decisionEnds';
import { findingName } from '@/lib/findings/findingName';
import { eatDate } from '@/lib/followup/overdue';
import type { CalendarDate } from '@/types/record';

const DAY_MS = 86_400_000;

/** From 30 days ago to the day in 30 days. */
export const checkWindow = (now: Date): { from: Date; lastDay: CalendarDate } => ({
  from: new Date(now.getTime() - CHECK_DAYS * DAY_MS), lastDay: eatDate(new Date(now.getTime() + CHECK_DAYS * DAY_MS)),
});

/**
 * The decisions of the organisation's active projects, or of one of them, that ended by themselves after `from` or whose last day is
 * `lastDay` or before (FR-FND-05). The first statement finds the findings that can have one, by their dates; the rule of states then says which
 * do, so a decision that was replaced, answered since or ended by a person is not among them. In an archived project time stands still.
 */
export async function decisionsToCheck(ctx: OrgContext, o: { projectId?: string; from: Date; lastDay: CalendarDate }): Promise<DecisionToCheck[]> {
  const projectId = o.projectId ?? null;
  return withOrg(ctx, async (tx) => {
    const rows = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT DISTINCT coalesce(d."findingId", l."areaFindingId") AS "id"
      FROM "item_decisions" d
        JOIN "projects" p ON p."orgId" = d."orgId" AND p."id" = d."projectId"
        LEFT JOIN "finding_lines" l ON l."orgId" = d."orgId" AND l."id" = d."itemId"
      WHERE p."archivedAt" IS NULL AND (${projectId}::text IS NULL OR d."projectId" = ${projectId}::text)
        AND d."kind" IN ('accepted', 'exception', 'not_examining')
        AND ((d."endsAt" > ${o.from.toISOString()}::timestamptz AND d."lastDay" <= ${o.lastDay}::date)
          OR ((d."bearer" = 'project' OR d."kind" = 'not_examining') AND EXISTS (
            SELECT 1 FROM "project_facts" f WHERE f."orgId" = d."orgId" AND f."projectId" = d."projectId"
              AND f."fact" = 'development_stage' AND f."value" IN ('deployed', 'retired') AND f."at" > ${o.from.toISOString()}::timestamptz)))`;
    if (rows.length === 0) return [];
    return decisionsAmong(await findingViewsOf(tx, rows.map((r) => r.id), eatDate(new Date())), o, findingName);
  });
}
