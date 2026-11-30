import type { OrgContext, TenantTx } from '@/lib/data/tenant';
import { AreaLineRefusedError, classifyAreaWriteRefusal } from '@/lib/data/areaLineRefusal';
import { FindingIntegrityError } from '@/lib/findings/lines';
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
 * close or add to an area finding of (project, stage, area) holds it, so at most one is open. Order in every writer: what
 * the write waits on before it (a receipt-mode write's request key; on the decision save, which runs `idempotentWrite` in
 * record mode and takes no request key, the `decision_versions` unique-index entry of its insert), then this key, then
 * `finding:<id>` locks in id order; a writer takes one area key. So that no wait cycle can form, a writer holding this key
 * never inserts a decision version and never takes `projects ... FOR UPDATE`.
 *
 * The one-open rule also relies on READ COMMITTED: a read after this lock sees an area finding the previous holder
 * committed, which a REPEATABLE READ snapshot taken before the wait would not. `raiseAreaLine` refuses to run otherwise.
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
  const [{ isolation }] = await tx.$queryRaw<{ isolation: string }[]>`SELECT current_setting('transaction_isolation') AS isolation`;
  if (isolation !== 'read committed') throw new Error(`areaFindings: raiseAreaLine needs READ COMMITTED, not ${isolation}`);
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
    const refusal = classifyAreaWriteRefusal(e);
    if (refusal !== null) throw new AreaLineRefusedError(refusal, e);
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
  // An earlier finding names its decision version (findings_shortfall_check); an area finding loaded here holds a line of the question.
  const raising = [...earlier, ...holding].map((record) => {
    const id = record.finding.source === 'area' ? lineVersion.get(record.finding.id) : record.finding.decisionVersionId;
    if (id === undefined || id === null) throw new FindingIntegrityError(`areaFindings: finding ${record.finding.id} of ${questionId} has no raising version`);
    return { record, id };
  });
  const numbers = new Map((await tx.decisionVersion.findMany({ where: { id: { in: raising.map((r) => r.id) } }, select: { id: true, versionNumber: true } }))
    .map((v) => [v.id, v.versionNumber]));
  const ranked = raising.map(({ record, id }) => {
    const n = numbers.get(id);
    if (n === undefined) throw new FindingIntegrityError(`areaFindings: raising version ${id} of finding ${record.finding.id} is not readable`);
    return { record, n };
  });
  return ranked.reduce((a, b) => (b.n > a.n ? b : a)).record;
}
