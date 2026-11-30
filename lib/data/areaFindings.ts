import type { OrgContext, TenantTx } from '@/lib/data/tenant';
import { AppError } from '@/lib/http/errors';
import { derivedRequestId } from '@/lib/data/idempotency';
import { loadRecords, lockFinding, raisesAfterAcceptance, type FindingRecord } from '@/lib/data/findingRecords';
import type { LoadedContent } from '@/types/content';
import type { DecisionStatus, Stage } from '@/types/record';

/**
 * Area findings (findings release design §6.1 to §6.3): one open finding per (project, stage, risk area), holding one line per
 * question whose Partly or Not yet save put it there. This module raises lines from a save; the area-finding actions come
 * with later tasks and take the same lock.
 */

/**
 * The area's advisory lock (design §6.2), held to the end of the transaction:
 * `pg_advisory_xact_lock(hashtextextended('area:'||projectId||':'||stage||':'||areaId, 0))`. Every writer that could open,
 * close or add to an area finding of (project, stage, area) holds it, so at most one is open. Order in every writer:
 * `idempotentWrite`'s request key, then this key, then `finding:<id>` locks in id order; a writer takes one area key.
 */
export async function lockArea(tx: TenantTx, projectId: string, stage: Stage, areaId: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('area:' || ${projectId}::text || ':' || ${stage}::text || ':' || ${areaId}::text, 0))`;
}

/**
 * Design §6.3, inside the decision save's transaction after the version insert, for content that uses area findings. Only a
 * Partly or Not yet save takes the area key (ruling PR-6); any other status raises nothing and takes no lock. Holding the key
 * of the question's `primaryArea` in `content`, then the `finding:<id>` lock of each finding the steps read, in id order:
 *  1. the question has an open earlier (shortfall) finding: nothing;
 *  2. L, the latest by raising version number of the question's earlier findings and of the area findings holding a line of
 *     the question (an area finding's raising version is that line's), is closed by an accepted risk, and this save neither
 *     follows a Done or Doesn't apply since nor is worse than the accepted answer (`raisesAfterAcceptance`, ruling PR-4):
 *     nothing;
 *  3. the open area finding of (project, stage, area) already holds a line for the question: nothing;
 *  4. otherwise a line, on the open area finding, inserted first when none is open (request id derived
 *     `area-findings:<version id>`, raised by the version's enterer).
 * Returns null when nothing is added. Nothing is logged here: the decision service logs after its commit.
 */
export async function raiseAreaLine(
  tx: TenantTx, ctx: OrgContext,
  version: { id: string; projectId: string; stage: Stage; questionId: string; status: DecisionStatus; versionNumber: number; enteredById: string },
  request: { requestId: string; digest: string }, content: LoadedContent,
): Promise<{ areaFindingId: string; lineId: string; createdArea: boolean } | null> {
  if (version.status !== 'partly' && version.status !== 'not_yet') return null;
  const areaId = content.questions.get(version.questionId)?.primaryArea;
  // The content check requires a primary area on every non-gate question of such content, and the save validated the question.
  if (areaId === undefined) throw new Error(`areaFindings: question ${version.questionId} has no primary area in content ${content.semver}`);
  const { projectId, stage, questionId } = version;
  await lockArea(tx, projectId, stage, areaId);

  const earlierWhere = { projectId, questionId, source: 'shortfall' };
  const holdingWhere = { projectId, source: 'area', lines: { some: { questionId } } };
  const areaWhere = { projectId, stage, source: 'area', riskArea: areaId };
  const toLock = await tx.finding.findMany({ where: { OR: [earlierWhere, holdingWhere, areaWhere] }, select: { id: true }, orderBy: { id: 'asc' } });
  for (const { id } of toLock) await lockFinding(tx, id);

  // 1. An open earlier finding represents the question.
  const earlier = await loadRecords(tx, earlierWhere);
  if (earlier.some((r) => r.state === 'open')) return null;

  // 2. The acceptance stands (PR-4).
  const latest = await latestByRaisingVersion(tx, projectId, questionId, earlier, await loadRecords(tx, holdingWhere));
  if (latest !== null && latest.state === 'closed_accepted_risk' && !(await raisesAfterAcceptance(tx, version, latest))) return null;

  // 3. Already a line on the open area finding.
  const open = (await loadRecords(tx, areaWhere)).filter((r) => r.state === 'open');
  // Every writer that opens one holds this area's key (design §6.3, "at most one open area finding").
  if (open.length > 1) throw new Error(`areaFindings: ${open.length} open area findings for ${projectId} ${stage} ${areaId}`);
  const current = open.at(0)?.finding.id ?? null;
  if (current !== null && (await tx.findingLine.count({ where: { areaFindingId: current, questionId } })) > 0) return null;

  // 4. A line, on a new area finding when none is open.
  try {
    const areaFindingId = current ?? (await tx.finding.create({
      data: {
        orgId: ctx.orgId, projectId, stage, source: 'area', questionId: null, decisionVersionId: null, riskArea: areaId, title: null,
        description: null, raisedById: version.enteredById,
        requestId: derivedRequestId(request.requestId, 'area-findings:' + version.id), requestDigest: request.digest,
      },
      select: { id: true },
    })).id;
    const line = await tx.findingLine.create({
      data: { orgId: ctx.orgId, projectId, stage, areaFindingId, questionId, decisionVersionId: version.id },
      select: { id: true },
    });
    return { areaFindingId, lineId: line.id, createdArea: current === null };
  } catch (e) {
    if (refusedByDatabase(e)) throw new AppError(500, 'area_line_refused');
    throw e;
  }
}

/**
 * PR-4's L: of the question's earlier findings (raised by their own decision version) and the area findings holding a line of
 * the question (raised, for this purpose, by that line's decision version), the one with the highest raising version number.
 */
async function latestByRaisingVersion(
  tx: TenantTx, projectId: string, questionId: string, earlier: readonly FindingRecord[], holding: readonly FindingRecord[],
): Promise<FindingRecord | null> {
  if (earlier.length === 0 && holding.length === 0) return null;
  const lines = await tx.findingLine.findMany({ where: { projectId, questionId }, select: { areaFindingId: true, decisionVersionId: true } });
  const lineVersion = new Map(lines.map((l) => [l.areaFindingId, l.decisionVersionId]));
  const raisingId = (r: FindingRecord) => (r.finding.source === 'area' ? lineVersion.get(r.finding.id) : r.finding.decisionVersionId) ?? null;
  const candidates = [...earlier, ...holding];
  const ids = candidates.map(raisingId);
  // An earlier finding names its decision version (findings_shortfall_check); an area finding loaded here holds a line of the question.
  if (ids.some((id) => id === null)) throw new Error(`areaFindings: a finding of ${questionId} has no raising version`);
  const numbers = new Map((await tx.decisionVersion.findMany({ where: { id: { in: ids as string[] } }, select: { id: true, versionNumber: true } }))
    .map((v) => [v.id, v.versionNumber]));
  const rank = (r: FindingRecord) => numbers.get(raisingId(r) as string) as number;
  return candidates.reduce((a, b) => (rank(b) > rank(a) ? b : a));
}

/**
 * A refusal by the database of the area finding or its line: `finding_lines_check_refs` (SQLSTATE 23503 or 23514), a foreign
 * key (23503, Prisma P2003), the findings CHECKs (23514) or a unique index (23505). None can happen on the save's path, which
 * holds the area key and writes only what the trigger checks; one that does is a bug, answered as a named 500.
 */
function refusedByDatabase(e: unknown): boolean {
  const err = e as { code?: unknown; meta?: { driverAdapterError?: { cause?: { originalCode?: unknown } } } } | null;
  const state = err?.meta?.driverAdapterError?.cause?.originalCode;
  return err?.code === 'P2003' || state === '23503' || state === '23514' || state === '23505';
}
