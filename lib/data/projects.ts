import type { ProjectMetadata } from '@prisma/client';
import type { OrgContext, TenantTx } from '@/lib/data/tenant';
import { STAGES, type Actor, type CalendarDate, type DecisionStatus, type ScopeAnswer, type Stage, type StoredDecisionStatus } from '@/types/record';
import type { FollowUpItem, StageCounts, StageReviewView } from '@/types/api';
import { descriptiveLine } from '@/lib/projects/metadataValues';
import { projectActions, projectCanRecord, type ProjectActions } from '@/lib/projects/can';
import { listStageReviews } from '@/lib/data/reviews';
import { ConflictError } from '@/lib/http/errors';
import { NotFoundError, setActor, withOrg } from '@/lib/data/tenant';
import { scopeThatCounts } from '@/lib/question/scopeThatCounts';
import { formUsesPersonalData } from '@/lib/data/personalData';
import { questionApplies, questionsInStage, runningContent } from '@/lib/content/loader';
import { gateQuestionId, stagesThatApply } from '@/lib/project/applicability';
import { unansweredDue } from '@/lib/question/unansweredMustHaves';
import { usesTypedFindings } from '@/lib/content/typedFindings';
import { personalDataMismatch } from '@/lib/project/personalDataMismatch';
import type { LoadedContent } from '@/types/content';
import { currentDecisionRows } from '@/lib/data/decisions';
import { notAskedIn } from '@/lib/data/needsUse';
import { listFindings } from '@/lib/data/findings';
import { projectFollowUp, type StageFollowUpCounts } from '@/lib/data/followup';

/** Projects, archive and stage view (FR-PRJ). Home's data is lib/home/load.ts. */

const DECISION_STATUSES: readonly DecisionStatus[] = ['done', 'partly', 'not_yet', 'not_applicable'];

/** Issued documents of the project, by the stage of the review each belongs to, that have no `withdrawn` event. */
async function documentsIssuedByStage(tx: TenantTx, projectId: string): Promise<Record<Stage, number>> {
  const rows = await tx.$queryRaw<{ stage: Stage; n: number }[]>`
    SELECT r."stage" AS "stage", count(*)::int AS "n"
    FROM "issued_documents" d JOIN "stage_reviews" r ON r."orgId" = d."orgId" AND r."id" = d."stageReviewId"
    WHERE d."projectId" = ${projectId}
      AND NOT EXISTS (SELECT 1 FROM "document_events" e WHERE e."orgId" = d."orgId" AND e."documentId" = d."id" AND e."kind" = 'withdrawn')
    GROUP BY r."stage"`;
  const out = { 'pre-processing': 0, 'in-processing': 0, 'post-processing': 0 } as Record<Stage, number>;
  for (const r of rows) out[r.stage] = r.n;
  return out;
}

type OpenRuleInput = {
  questions: ReadonlyArray<{ id: string; condition?: { questionId: string } }>;
  current: ReadonlyMap<string, { status: StoredDecisionStatus | null; scopeAnswer: ScopeAnswer | null }>;
  applies: (questionId: string, gate: ScopeAnswer | null) => boolean;
  /** The questions that nobody has to answer because nobody uses the system (`notAskedIn`). */
  noUse?: ReadonlySet<string>;
};

/** The questions whose gate, as currently answered, makes them not apply (FR-CNT-04). */
function gatedQuestionIds({ questions, current, applies }: OpenRuleInput): Set<string> {
  const gated = new Set<string>();
  for (const q of questions) {
    if (q.condition === undefined) continue;
    if (!applies(q.id, current.get(q.condition.questionId)?.scopeAnswer ?? null)) gated.add(q.id);
  }
  return gated;
}

/**
 * The questions of a stage with no decision: they apply under the gate, somebody has to answer them (`noUse`), and their current version is missing, a
 * withdrawal, or carries neither a status nor a scope answer (an answered gate is decided). The one rule stageView
 * counts as `noDecision` and Home's next step chooses from.
 */
export function openQuestionIds(input: OpenRuleInput): Set<string> {
  const gated = gatedQuestionIds(input);
  const open = new Set<string>();
  for (const q of input.questions) {
    if (gated.has(q.id)) continue;
    const row = input.current.get(q.id);
    if (row === undefined && input.noUse?.has(q.id) === true) continue;
    if (row !== undefined && row.scopeAnswer !== null) continue;   // an answered gate is decided
    if (row === undefined || row.status === 'withdrawn' || row.status === null) open.add(q.id);
  }
  return open;
}

/**
 * The counts S-10 shows for each stage (FR-PRJ-02, FR-PRJ-04). The stage of a decision is the stage it was recorded in,
 * so a decision recorded in post-processing first counts there only. A question whose gate carries a
 * scope answer that makes it not apply, or that needs a user where nobody uses the system, counts in `notApplicableByGate`, not in `noDecision`; a gate that carries a scope
 * answer is itself decided. `openFindings` and `overdueMitigations` come from the follow-up service, the one source
 * S-08, S-10 and S-11 share.
 *
 * `opts.followUp` lets S-10 pass the follow-up it has already read, so the rows are read once (NFR-PERF-04). It
 * must be `projectFollowUp` of this project read with `{ includeArchived: true }` and the same `today`, as stageView reads
 * it itself when none is given: rows read without it leave an archived project's mitigations out of these counts.
 */
export async function stageView(
  ctx: OrgContext, projectId: string, today: CalendarDate,
  opts: { followUp?: { open: Record<Stage, FollowUpItem[]>; counts: StageFollowUpCounts } } = {},
): Promise<Record<Stage, StageCounts>> {
  const content = runningContent();
  const { form, noUse, decisions, documents } = await withOrg(ctx, async (tx) => {
    // A project the caller cannot see (another organisation's, or none) is not found, not an empty stage.
    const found = await tx.project.findUnique({ where: { id: projectId }, select: { id: true } });
    if (found === null) throw new NotFoundError();
    return {
      form: await formUsesPersonalData(tx, projectId), noUse: await notAskedIn(tx, projectId),
      decisions: Object.fromEntries(await Promise.all(STAGES.map(async (s) => [s, await currentDecisionRows(tx, projectId, s)] as const))),
      documents: await documentsIssuedByStage(tx, projectId),
    };
  }) as { form: boolean | null; noUse: ReadonlySet<string>; decisions: Record<Stage, Awaited<ReturnType<typeof currentDecisionRows>>>; documents: Record<Stage, number> };
  // S-10 shows the open and overdue mitigations of an archived project too; reminders and S-08 do not (FR-PRJ-03).
  const kept = { includeArchived: true };
  // One read each for the three stages, not one per stage (NFR-PERF-04): the follow-up rows, and the findings.
  const [{ open, counts: followUp }, allFindings] = await Promise.all([
    opts.followUp ?? projectFollowUp(ctx, projectId, today, kept), listFindings(ctx, projectId, undefined, today),
  ]);
  const findingsByStage = Map.groupBy(allFindings, (f) => f.stage);

  const out = {} as Record<Stage, StageCounts>;
  for (const stage of STAGES) {
    const rows = decisions[stage];
    const current = new Map(rows.map((r) => [r.questionId, r]));
    const questions = questionsInStage(content, stage);
    const inContent = new Set(questions.map((q) => q.id));

    // Which questions the gate makes not apply: they count only in notApplicableByGate (FR-CNT-04).
    const rule = { questions, current, applies: (id: string, gate: ScopeAnswer | null) => questionApplies(content, id, scopeThatCounts(content, gate, form)), noUse };
    const gated = gatedQuestionIds(rule);
    // The decisions that count: a question of the running content that applies. A decision on a question the content
    // dropped, or on one the gate now excludes, counts nowhere.
    const counted = rows.filter((r) => inContent.has(r.questionId) && !gated.has(r.questionId));
    const byStatus = Object.fromEntries(DECISION_STATUSES.map((st) => [st, 0])) as Record<DecisionStatus, number>;
    for (const r of counted) if (r.status !== null && r.status !== 'withdrawn') byStatus[r.status] += 1;

    const noDecision = openQuestionIds(rule).size;

    const counts = followUp[stage];
    const findings = findingsByStage.get(stage) ?? [];
    out[stage] = {
      questions: questions.length, noDecision, byStatus,
      doneWithoutEvidence: counted.filter((r) => r.status === 'done' && r.evidenceIds.length === 0).length,
      openFindings: counts.openFindings, ...(counts.openQuestions !== undefined && { openQuestions: counts.openQuestions }),
      openFindingsWithoutMitigation: findings.filter((f) => f.state === 'open' && f.hasNoMitigation).length,
      openMitigations: open[stage].length, overdueMitigations: counts.overdueMitigations,
      acceptedRisks: findings.filter((f) => f.state === 'closed_accepted_risk' || f.state === 'accepted').length,
      documentsIssued: documents[stage], notApplicableByGate: gated.size + questions.filter((q) => noUse.has(q.id) && !current.has(q.id)).length,
    };
  }
  return out;
}

/**
 * Sets `archivedAt` inside the caller's transaction (FR-PRJ-03). The row is locked first (`FOR UPDATE`), which waits for
 * every write already in flight (each locks the row in lib/data/projectGuard.ts and holds it to its commit),
 * and the time is read after that wait with `clock_timestamp()`. `now()` would be the time the transaction began, which can
 * be earlier than a save that committed before this archive and so would date the archive before a version it follows.
 * A project not visible under row-level security is not found; an archived one answers 409 `already_archived`.
 */
export async function archiveProjectIn(tx: TenantTx, projectId: string): Promise<void> {
  const rows = await tx.$queryRaw<{ archivedAt: Date | null }[]>`SELECT "archivedAt" FROM "projects" WHERE "id" = ${projectId} FOR UPDATE`;
  if (rows.length === 0) throw new NotFoundError();
  if (rows[0].archivedAt !== null) throw new ConflictError('already_archived');
  await tx.$executeRaw`UPDATE "projects" SET "archivedAt" = clock_timestamp() WHERE "id" = ${projectId}`;
}

/** Clears `archivedAt` inside the caller's transaction; 409 `not_archived` when it is not set. */
export async function unarchiveProjectIn(tx: TenantTx, projectId: string): Promise<void> {
  const changed = await tx.$executeRaw`UPDATE "projects" SET "archivedAt" = NULL WHERE "id" = ${projectId} AND "archivedAt" IS NOT NULL`;
  if (changed === 1) return;
  // The UPDATE changed no row: the project is not visible (404) or is not archived (409).
  const found = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "projects" WHERE "id" = ${projectId}`;
  if (found.length === 0) throw new NotFoundError();
  throw new ConflictError('not_archived');
}

export async function archiveProject(ctx: OrgContext, actor: Actor, projectId: string): Promise<void> {
  await withOrg(ctx, async (tx) => { await setActor(tx, actor.userId); await archiveProjectIn(tx, projectId); });
}

export async function unarchiveProject(ctx: OrgContext, actor: Actor, projectId: string): Promise<void> {
  await withOrg(ctx, async (tx) => { await setActor(tx, actor.userId); await unarchiveProjectIn(tx, projectId); });
}

/**
 * Every table with a foreign key to `projects`, other than `project_metadata` and `project_facts` (what its form says and has said, which
 * go with it). A row in any of them makes the project a container of records, and DELETE answers 409
 * `project_has_records` (FR-PRJ-03). The list is pinned to the catalogue by `__tests__/integration/prj-archive.test.ts`.
 */
const TABLES_WITH_RECORDS = [
  'assessments', 'decision_versions', 'document_draft_fields', 'end_notice_log', 'evidence', 'finding_lines', 'findings', 'issued_documents',
  'item_decisions', 'stage_reviews',
] as const;

/**
 * True when any record table holds a row of the project. The frozen `assessments` table is
 * read here on purpose. Refusing to delete a project that still holds legacy rows protects data (the foreign key would
 * otherwise cascade them away), and that outweighs SRS 11.2's "no code reads it".
 * Asks inside the caller's `tx`; an error is thrown, never read as "empty".
 */
export async function projectHasRecords(tx: TenantTx, projectId: string): Promise<boolean> {
  for (const table of TABLES_WITH_RECORDS) {
    // The table name comes from the closed list above, never from input.
    const rows = await tx.$queryRawUnsafe<{ present: boolean }[]>(
      `SELECT EXISTS (SELECT 1 FROM "${table}" WHERE "projectId" = $1) AS "present"`, projectId);
    if (rows[0].present) return true;
  }
  return false;
}

// ─── Reads for the project screens (S-08, S-10, S-32) ────────────────────────────────────────────────────────────

/** A project as a list shows it: its name and the one descriptive line. */
export type ProjectRow = { id: string; name: string; descriptiveLine: string };

type StageFollowUps = Record<Stage, { items: FollowUpItem[]; cannotAct: FollowUpItem[] }>;
export type ProjectOverviewData = {
  orgSlug: string; orgName: string;
  project: { id: string; name: string; descriptiveLine: string; archived: boolean };
  counts: Record<Stage, StageCounts>;
  /** Which stages apply at the project's development stage. Absent means every stage applies; answers in a stage that does not apply still count. */
  applies?: Record<Stage, boolean>;
  /** Whether the person may record decisions here (decision:write, project not archived): the next link in each stage reads Continue, or View. Absent means they may. */
  canRecord?: boolean;
  followUp: StageFollowUps;
  reviews: Record<Stage, StageReviewView[]>;
  can: ProjectActions;
  /** Whether the project form and the personal data question's current answer contradict each other (step 0, R7). */
  personalDataDiffers: boolean;
  /** They do, and the questions that depend on that answer are asked all the same (`scopeThatCounts`). */
  stillAsked?: true;
  /** The unanswered questions of each stage that are due; absent before questions have due points. */
  due?: Record<Stage, string[]>;
  /** The form gives no development stage, so that every due point counts as passed; absent before questions have due points. */
  noStage?: true;
};
/** Active and archived projects of the organisation, most recently updated first (row-level security scopes them). */
export async function listProjectRows(ctx: OrgContext): Promise<{ active: ProjectRow[]; archived: ProjectRow[] }> {
  const rows = await withOrg(ctx, (tx) => tx.project.findMany({ include: { metadata: true }, orderBy: { updatedAt: 'desc' } }));
  const active: ProjectRow[] = [];
  const archived: ProjectRow[] = [];
  for (const p of rows) (p.archivedAt === null ? active : archived).push({ id: p.id, name: p.name, descriptiveLine: descriptiveLine(p.metadata) });
  return { active, archived };
}

/** The unanswered questions of each stage that are due, in a stage that the project has not reached too; null before questions have due points. */
async function dueByStage(
  ctx: OrgContext, content: LoadedContent, projectId: string, reach: ReadonlySet<Stage>,
  form: Pick<ProjectMetadata, 'developmentStage' | 'dataCollectionStarted'> | null, gate: ScopeAnswer | null,
): Promise<Record<Stage, string[]> | null> {
  if (!usesTypedFindings(content)) return null;
  const dueIn = async (stage: Stage): Promise<string[]> => {
    const facts = { applies: reach.has(stage), developmentStage: form?.developmentStage ?? null, dataCollectionStarted: form?.dataCollectionStarted ?? null };
    const read = (current: Parameters<typeof unansweredDue>[2], noUse?: ReadonlySet<string>) => { const d = unansweredDue(content, stage, current, gate, facts, noUse); return [...d.mustHaves, ...(d.others ?? [])].map((q) => q.questionId); };
    // The answers are read only where a question of the stage could be due.
    if (read(new Map()).length === 0) return [];
    const [rows, noUse] = await withOrg(ctx, async (tx) => [await currentDecisionRows(tx, projectId, stage), await notAskedIn(tx, projectId)] as const);
    return read(new Map(rows.map((r) => [r.questionId, r])), noUse);
  };
  return Object.fromEntries(await Promise.all(STAGES.map(async (s) => [s, await dueIn(s)] as const))) as Record<Stage, string[]>;
}

/**
 * S-10 (FR-PRJ-02): the project, read first inside `withOrg` so a project the caller cannot see (another organisation's,
 * or none) is `null` before any other read. The follow-up slot gets the items whose owner can act and, apart,
 * those whose owner cannot (FR-FUP-05).
 */
export async function loadProjectOverview(
  ctx: OrgContext, opts: { orgSlug: string; projectId: string; today: CalendarDate; content?: LoadedContent },
): Promise<ProjectOverviewData | null> {
  const content = opts.content ?? runningContent();
  const gateId = gateQuestionId(content);
  const found = await withOrg(ctx, async (tx) => ({
    project: await tx.project.findUnique({ where: { id: opts.projectId }, include: { metadata: true } }),
    org: await tx.organization.findUniqueOrThrow({ where: { id: ctx.orgId }, select: { name: true } }),
    // R7: the current version of the personal data question, for its scope answer alone.
    gate: gateId === null ? null : await tx.decisionVersion.findFirst({
      where: { projectId: opts.projectId, questionId: gateId }, select: { scopeAnswer: true }, orderBy: { versionNumber: 'desc' },
    }),
  }));
  if (found.project === null) return null;
  const kept = { includeArchived: true };   // S-10 follows up an archived project's open mitigations too (FR-PRJ-03)
  const projectFollowUps = await projectFollowUp(ctx, opts.projectId, opts.today, kept);
  const byStage = projectFollowUps.open;
  const [counts, reviews] = await Promise.all([
    stageView(ctx, opts.projectId, opts.today, { followUp: projectFollowUps }),
    listStageReviews(ctx, opts.projectId),
  ]);
  // `openMitigationsByStage` holds the cannot-act items too, with `ownerCanAct: false`, in the same order, so they are
  // `ownerCannotAct`'s list without a second read of the same rows (NFR-PERF-04).
  const followUp = Object.fromEntries(STAGES.map((s) => [s, {
    items: byStage[s].filter((i) => i.ownerCanAct), cannotAct: byStage[s].filter((i) => !i.ownerCanAct),
  }])) as StageFollowUps;
  const reviewsByStage = Object.fromEntries(STAGES.map((s) => [s, reviews.filter((r) => r.stage === s)])) as Record<Stage, StageReviewView[]>;
  const archived = found.project.archivedAt !== null;
  const reach = stagesThatApply(content, found.project.metadata?.developmentStage ?? null);
  const applies = Object.fromEntries(STAGES.map((s) => [s, reach.has(s)])) as Record<Stage, boolean>;
  // R7: the form's answer is the stored boolean, or null with no form details. The question's answer is the current
  // version's scope answer, null with no version; a withdrawal is a version that holds none (the database allows one of
  // status and scope answer, never both).
  const personalDataDiffers = personalDataMismatch(found.project.metadata?.processesPersonalData ?? null,
    (found.gate?.scopeAnswer ?? null) as ScopeAnswer | null);
  const answered = (found.gate?.scopeAnswer ?? null) as ScopeAnswer | null;
  const scope = scopeThatCounts(content, answered, found.project.metadata?.processesPersonalData ?? null);
  const due = await dueByStage(ctx, content, opts.projectId, reach, found.project.metadata, scope);
  return {
    personalDataDiffers, ...(scope !== answered && { stillAsked: true as const }), ...(due !== null && { due, ...((found.project.metadata?.developmentStage ?? null) === null && { noStage: true as const }) }),
    orgSlug: opts.orgSlug, orgName: found.org.name, applies, canRecord: projectCanRecord(ctx.role, archived),
    project: { id: found.project.id, name: found.project.name, descriptiveLine: descriptiveLine(found.project.metadata), archived },
    counts, followUp, reviews: reviewsByStage, can: projectActions(ctx.role, archived),
  };
}
