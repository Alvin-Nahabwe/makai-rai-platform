import { parseFindingSource } from '@/lib/findings/source';
import { withOrg, type OrgContext, type TenantTx, type FollowUpSourceRows } from '@/lib/data/tenant';
import { runningContent } from '@/lib/content/loader';
import { usesTypedFindings } from '@/lib/content/typedFindings';
import { itemsWithStates, readItemInputs } from '@/lib/data/items';
import { linesOfProjects, readOldFacts, type LineState } from '@/lib/data/oldFindings';
import { identityDb } from '@/lib/data/identity';
import { userRefs } from '@/lib/data/views';
import { eatDate } from '@/lib/followup/overdue';
import { canAct, findingStates, selectOpenMitigations, type FollowUpCore } from '@/lib/followup/rules';
import { STAGES, type CalendarDate, type FindingEventKind, type Stage } from '@/types/record';
import type { FollowUpItem } from '@/types/api';

/** Follow-up lists (FR-FUP-01, 02, 05): the pages' view of what the reminder job also decides on. */

/**
 * The rows `selectOpenMitigations` reads, built in the caller's transaction in the same shape the
 * reminder lane returns, so the app lists and the job apply the rules to one input type.
 */
async function loadFollowUpSourceRows(tx: TenantTx, filter: { projectId?: string }): Promise<FollowUpSourceRows> {
  const findings = await tx.finding.findMany({
    where: filter.projectId === undefined ? {} : { projectId: filter.projectId },
    select: { id: true, projectId: true, stage: true, source: true },
    orderBy: { id: 'asc' },
  });
  const ids = findings.map((f) => f.id);
  const [events, acceptedRisks, currentMitigations, archived] = await Promise.all([
    tx.findingEvent.findMany({ where: { findingId: { in: ids } }, select: { findingId: true, kind: true, findingSeq: true }, orderBy: [{ findingId: 'asc' }, { findingSeq: 'asc' }] }),
    tx.acceptedRisk.findMany({ where: { findingId: { in: ids } }, select: { findingId: true, findingSeq: true }, orderBy: [{ findingId: 'asc' }, { findingSeq: 'asc' }] }),
    tx.$queryRaw<FollowUpSourceRows['currentMitigations']>`
      SELECT DISTINCT ON ("mitigationId") "id" AS "versionId", "mitigationId", "findingId", "ownerUserId",
        to_char("dueDate", 'YYYY-MM-DD') AS "dueDate", "status", "findingSeq",
        to_char("receivedAt" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "at"
      FROM "mitigation_versions"
      WHERE "findingId" = ANY (${ids}::text[])
      ORDER BY "mitigationId", "versionNumber" DESC`,
    tx.project.findMany({ where: { archivedAt: { not: null } }, select: { id: true }, orderBy: { id: 'asc' } }),
  ]);
  const typed = findings.map((f) => ({ id: f.id, projectId: f.projectId, stage: f.stage as Stage, source: parseFindingSource(f.source) }));
  return {
    ...(findings.some((f) => f.source === 'item') && { items: await readItemInputs(tx, filter.projectId === undefined ? {} : { projectIds: [filter.projectId] }) }),
    old: await readOldFacts(tx, typed), findings: typed,
    events: events.map((e) => ({ findingId: e.findingId, kind: e.kind as FindingEventKind, findingSeq: e.findingSeq })),
    acceptedRisks,
    currentMitigations,
    archivedProjectIds: archived.map((p) => p.id),
  };
}

/** Who can act now: an active membership with a role that may write mitigations, on an active account (FR-FUP-05). */
async function actableOwners(tx: TenantTx, ownerIds: readonly string[]): Promise<(userId: string) => boolean> {
  const ids = [...new Set(ownerIds)];
  const [members, users] = await Promise.all([
    tx.membership.findMany({ where: { userId: { in: ids }, status: 'active' }, select: { userId: true, role: true } }),
    identityDb.user.findMany({ where: { id: { in: ids } }, select: { id: true, isActive: true } }),
  ]);
  const roles = new Map(members.map((m) => [m.userId, m.role]));
  const active = new Map(users.map((u) => [u.id, u.isActive]));
  return (userId) => canAct(roles.get(userId), active.get(userId));
}

/** Selected core rows, then each one's text and owner reference, in the order the rules gave. */
async function toItems(tx: TenantTx, cores: FollowUpCore[]): Promise<FollowUpItem[]> {
  if (cores.length === 0) return [];
  const [versions, refs] = await Promise.all([
    tx.mitigationVersion.findMany({ where: { id: { in: cores.map((c) => c.versionId) } }, select: { id: true, what: true } }),
    userRefs(tx, cores.map((c) => c.ownerUserId)),
  ]);
  const what = new Map(versions.map((v) => [v.id, v.what]));
  return cores.map(({ ownerUserId, ...rest }) => {
    const owner = refs.get(ownerUserId);
    // Accounts are scrubbed, never deleted (FR-EXP-03), so an owner always has a reference.
    if (!owner) throw new Error(`followup: owner ${ownerUserId} of mitigation ${rest.mitigationId} has no account row`);
    return { ...rest, what: what.get(rest.versionId) ?? null, owner };
  });
}

/** An archived project is left out of every list unless the caller asks for it (S-10 does; reminders and S-08 never do, FR-PRJ-03). */
export type FollowUpOptions = { includeArchived?: boolean };

const withArchivedKept = (rows: FollowUpSourceRows, o: FollowUpOptions): FollowUpSourceRows =>
  o.includeArchived === true ? { ...rows, archivedProjectIds: [] } : rows;

/** The open items of `rows` that `keep` keeps, in the rules' order, with each one's text and owner. */
async function itemsOf(tx: TenantTx, rows: FollowUpSourceRows, today: CalendarDate, keep: (c: FollowUpCore) => boolean = () => true): Promise<FollowUpItem[]> {
  const actable = await actableOwners(tx, rows.currentMitigations.map((m) => m.ownerUserId));
  return toItems(tx, selectOpenMitigations(rows, actable, today).filter(keep));
}

/** Items by the stage of their finding, each stage's in the order given. */
function byStageOf(items: readonly FollowUpItem[]): Record<Stage, FollowUpItem[]> {
  const out = Object.fromEntries(STAGES.map((s) => [s, [] as FollowUpItem[]])) as Record<Stage, FollowUpItem[]>;
  for (const i of items) out[i.stage].push(i);
  return out;
}

async function loadItems(ctx: OrgContext, filter: { projectId?: string }, today: CalendarDate, keep: (c: FollowUpCore) => boolean = () => true, o: FollowUpOptions = {}): Promise<FollowUpItem[]> {
  return withOrg(ctx, async (tx) => itemsOf(tx, withArchivedKept(await loadFollowUpSourceRows(tx, filter), o), today, keep));
}

/** FR-FUP-01: every open item of the project by stage, cannot-act ones included with `ownerCanAct: false`. */
export async function openMitigationsByStage(
  ctx: OrgContext, projectId: string, today: CalendarDate, o: FollowUpOptions = {},
): Promise<Record<Stage, FollowUpItem[]>> {
  return byStageOf(await loadItems(ctx, { projectId }, today, () => true, o));
}

/** FR-FUP-01: the open items `userId` owns in the context organisation, in every active project. */
export async function myMitigations(ctx: OrgContext, userId: string, today: CalendarDate): Promise<FollowUpItem[]> {
  return loadItems(ctx, {}, today, (c) => c.ownerUserId === userId);
}

/** FR-FUP-05: the project's open items whose owner can no longer act (S-15's "reassign" mark). */
export async function ownerCannotAct(ctx: OrgContext, projectId: string, o: FollowUpOptions = {}): Promise<FollowUpItem[]> {
  return loadItems(ctx, { projectId }, eatDate(new Date()), (c) => !c.ownerCanAct, o);
}

/** S-08 and S-11: findings of the stage whose state is open, and the stage's overdue mitigations. */
export async function stageFollowUpCounts(
  ctx: OrgContext, projectId: string, stage: Stage, today: CalendarDate, o: FollowUpOptions = {},
): Promise<StageFollowUpCounts[Stage]> {
  const all = await projectFollowUpCounts(ctx, projectId, today, o);
  // A stage outside STAGES has no entry (an own property only, so 'constructor' is not one); every caller passes a
  // checked Stage, so one that does not is a defect.
  if (!Object.hasOwn(all, stage)) throw new Error(`stageFollowUpCounts: unknown stage ${String(stage)}`);
  return all[stage];
}

/** Findings whose state is open, the questions they are about (once findings have types), and overdue mitigations, of each stage. */
export type StageFollowUpCounts = Record<Stage, { openFindings: number; openQuestions?: number; overdueMitigations: number }>;

/**
 * The questions that are still open on each of the findings `ids`: of open items those whose item is open, of an older finding those that
 * are short and have not moved to a newer one. A finding raised by hand is about none.
 */
async function openQuestionsOf(tx: TenantTx, rows: FollowUpSourceRows, ids: readonly string[]): Promise<Map<string, string[]>> {
  const items = rows.items === undefined ? [] : itemsWithStates(rows.items, new Date(rows.items.readAt)).filter((i) => i.state.state === 'open');
  const older = rows.findings.filter((f) => ids.includes(f.id) && (f.source === 'area' || f.source === 'shortfall')).map((f) => f.id);
  const named = older.length === 0 ? [] : await tx.finding.findMany({ where: { id: { in: older } }, select: { id: true, projectId: true, source: true, questionId: true, decisionVersionId: true } });
  const lines = named.length === 0 ? new Map() : await linesOfProjects(tx, named.map((f) => ({ ...f, source: parseFindingSource(f.source) })));
  const out = new Map([...Map.groupBy(items, (i) => i.findingId)].map(([id, xs]) => [id, xs.map((i) => i.questionId)]));
  for (const id of older) out.set(id, (lines.get(id) as LineState[]).filter((l) => l.status === 'short').map((l) => l.questionId));
  return out;
}

/** The counts of `StageFollowUpCounts` by stage, from the project's follow-up rows. */
async function countsOf(tx: TenantTx, rows: FollowUpSourceRows, today: CalendarDate): Promise<StageFollowUpCounts> {
  const states = findingStates(rows);
  const open = rows.findings.filter((f) => states.get(f.id) === 'open');
  const questions = usesTypedFindings(runningContent()) ? await openQuestionsOf(tx, rows, open.map((f) => f.id)) : null;
  const overdue = selectOpenMitigations(rows, () => true, today).filter((m) => m.overdue);
  return Object.fromEntries(STAGES.map((stage) => [stage, {
    openFindings: open.filter((f) => f.stage === stage).length,
    ...(questions !== null && { openQuestions: new Set(open.filter((f) => f.stage === stage).flatMap((f) => questions.get(f.id) ?? [])).size }),
    overdueMitigations: overdue.filter((m) => m.stage === stage).length,
  }])) as StageFollowUpCounts;
}

/** `stageFollowUpCounts` of every stage of the project from one read of its follow-up rows. */
export async function projectFollowUpCounts(
  ctx: OrgContext, projectId: string, today: CalendarDate, o: FollowUpOptions = {},
): Promise<StageFollowUpCounts> {
  return withOrg(ctx, async (tx) => countsOf(tx, withArchivedKept(await loadFollowUpSourceRows(tx, { projectId }), o), today));
}

/**
 * S-10's follow-up (FR-FUP-01, FR-FUP-05, FR-PRJ-02) from one read of the project's follow-up rows (NFR-PERF-04):
 * `openMitigationsByStage`'s lists and `projectFollowUpCounts`' counts, each as those functions give it.
 */
export async function projectFollowUp(
  ctx: OrgContext, projectId: string, today: CalendarDate, o: FollowUpOptions = {},
): Promise<{ open: Record<Stage, FollowUpItem[]>; counts: StageFollowUpCounts }> {
  return withOrg(ctx, async (tx) => {
    const rows = withArchivedKept(await loadFollowUpSourceRows(tx, { projectId }), o);
    return { open: byStageOf(await itemsOf(tx, rows, today)), counts: await countsOf(tx, rows, today) };
  });
}
