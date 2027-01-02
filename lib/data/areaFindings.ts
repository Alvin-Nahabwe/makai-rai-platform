import type { OrgContext, TenantTx } from '@/lib/data/tenant';
import { AreaLineRefusedError, classifyAreaWriteRefusal } from '@/lib/data/areaLineRefusal';
import { FindingIntegrityError, placeEarlierFinding } from '@/lib/findings/lines';
import { derivedRequestId } from '@/lib/data/idempotency';
import { loadRecords, lockFinding, raisesAfterAcceptance, type AnswerGiven, type FindingRecord } from '@/lib/data/findingRecords';
import { runningContent } from '@/lib/content/loader';
import { usesAreaFindings } from '@/lib/content/findingFields';
import { usesTypedFindings } from '@/lib/content/typedFindings';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import { AppError } from '@/lib/http/errors';
import type { LoadedContent } from '@/types/content';
import type { CalendarDate, DecisionStatus, Stage } from '@/types/record';

/**
 * Area findings: one open finding per (project, stage, risk area), holding one line per
 * question whose Partly or Not yet save put it there. This module raises lines from a save and holds the area key and the
 * area checks the area-finding actions in lib/data/findings.ts take.
 */

/**
 * The area key was asked for outside READ COMMITTED, on which the one-open-area-finding rule relies (below). A bug, never a
 * person's mistake: it answers the unmapped 500, whose log line names this class (lib/http/toResponse.ts), so the cause is
 * readable from the log without the message.
 */
export class AreaIsolationError extends Error {
  constructor(isolation: string) {
    super(`areaFindings: the area key needs READ COMMITTED, not ${isolation}`);
    this.name = 'AreaIsolationError';
  }
}

/**
 * The area's advisory lock, held to the end of the transaction:
 * `pg_advisory_xact_lock(hashtextextended('area:'||projectId||':'||stage||':'||areaId, 0))`. Every writer that could open,
 * close or add to an area finding of (project, stage, area) holds it, so at most one is open. Order in every writer: what
 * the write waits on before it (a receipt-mode write's request key; on the decision save, which runs `idempotentWrite` in
 * record mode and takes no request key, the `decision_versions` unique-index entry of its insert), then this key, then
 * `finding:<id>` locks in id order. A writer that takes several area keys takes them sorted by area id, in one place for each kind of
 * write: the decision save and withdrawal in `lockAreasForDecisionSave`, work on an older finding as a whole in `lockAreasOfOldFinding`,
 * decisions on items in `lockItems` (lib/data/itemDecisions.ts); a
 * later take of a key the transaction holds does not wait. So that no wait cycle can form, a writer holding this key
 * never inserts a decision version and never takes `projects ... FOR UPDATE`. The save of the personal data question holds
 * that row `FOR UPDATE` too, so every writer takes the project row, shared or alone, before its first area or finding key:
 * a writer that held a key and then waited for the row would wait for a save that waits for the key.
 *
 * The one-open rule also relies on READ COMMITTED: a read after this lock sees an area finding the previous holder
 * committed, which a REPEATABLE READ snapshot taken before the wait would not, so the key is refused otherwise
 * (`AreaIsolationError`), for every holder.
 */
export async function lockArea(tx: TenantTx, projectId: string, stage: Stage, areaId: string): Promise<void> {
  const [{ isolation }] = await tx.$queryRaw<{ isolation: string }[]>`SELECT current_setting('transaction_isolation') AS isolation`;
  if (isolation !== 'read committed') throw new AreaIsolationError(isolation);
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('area:' || ${projectId}::text || ':' || ${stage}::text || ':' || ${areaId}::text, 0))`;
}

/**
 * Inside the decision save's transaction after the version insert, for content that uses area findings. Only a
 * Partly or Not yet save takes the area key; any other status raises nothing and takes no lock. Holding the key
 * of the question's `primaryArea` in `content`, then the `finding:<id>` lock of each finding the steps read, in id order:
 *  1. the question has an open earlier (shortfall) finding: nothing;
 *  2. L, the latest by raising version number of the question's earlier findings and of the area findings holding a line of
 *     the question (an area finding's raising version is that line's), is closed by an accepted risk, and this save neither
 *     follows a Done or Doesn't apply since nor is worse than the accepted answer (`raisesAfterAcceptance`):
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

  // 2. The acceptance stands.
  const latest = await latestByRaisingVersion(tx, projectId, questionId, earlier, await loadRecords(tx, holdingWhere));
  if (latest !== null && latest.state === 'closed_accepted_risk' && !(await raisesAfterAcceptance(tx, version, latest))) return null;

  // 3. Already a line on the open area finding.
  const open = (await loadRecords(tx, areaWhere)).filter((r) => r.state === 'open');
  // Every writer that opens one holds this area's key (at most one open area finding).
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
 * Of the question's earlier findings (raised by their own decision version) and the area findings holding a line of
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

// ─── Area-finding actions ────────────────────────────────────────────────────────────────────────

/**
 * The area key an action on an existing finding takes, before any `finding:<id>` lock, and the area it names:
 *  - an area finding or a finding of open items: the key of its own `riskArea`;
 *  - an earlier (shortfall) finding, only when `earlier` (its reopen): the key of the area its question's `primaryArea`
 *    in running content names (`placeEarlierFinding`), the key a save of that question takes; none when running content
 *    does not use area findings (no save then raises a line under any key) or no longer holds the question;
 *  - anything else (a team finding, a finding not found, which the caller then answers 404): none.
 * The finding's source, stage, risk area and question never change after insert, so reading them before the lock is safe.
 * Called after `assertProjectWritable` (once it holds this key, a writer never waits for the project row, see `lockArea`).
 */
export async function lockAreaOfFinding(
  tx: TenantTx, projectId: string, findingId: string, opts: { earlier: boolean },
): Promise<string | null> {
  const f = await tx.finding.findFirst({ where: { id: findingId, projectId }, select: { source: true, stage: true, riskArea: true, questionId: true } });
  if (f === null) return null;
  const stage = f.stage as Stage;
  if (f.source === 'area' || f.source === 'item') {
    // findings_area_check: a finding of an area always names it.
    if (f.riskArea === null) throw new FindingIntegrityError(`areaFindings: area finding ${findingId} has no risk area`);
    await lockArea(tx, projectId, stage, f.riskArea);
    return f.riskArea;
  }
  if (f.source !== 'shortfall' || !opts.earlier || f.questionId === null) return null;
  const content = runningContent();
  if (!usesAreaFindings(content)) return null;
  const place = placeEarlierFinding(f.questionId, content);
  if (place.kind !== 'area') return null;
  await lockArea(tx, projectId, stage, place.areaId);
  return place.areaId;
}

/**
 * The keys an action takes that may close a finding from before findings had types, or accept it: what its answers still say is short is
 * then put on newer findings, each in the area where its question stands today. So beside the finding's own area these are the areas of its
 * questions in running content, and those where the questions already have items: the same keys, in the same order, as the save of an answer
 * takes. Returns the area of an area finding, null for any other. Under content without types it is `lockAreaOfFinding` alone.
 */
export async function lockAreasOfOldFinding(tx: TenantTx, projectId: string, findingId: string): Promise<string | null> {
  const content = runningContent();
  const f = await tx.finding.findFirst({ where: { id: findingId, projectId }, select: { source: true, stage: true, riskArea: true, questionId: true, lines: { select: { questionId: true } } } });
  if (f === null || !usesTypedFindings(content) || (f.source !== 'area' && f.source !== 'shortfall')) return lockAreaOfFinding(tx, projectId, findingId, { earlier: false });
  const questions = f.source === 'area' ? f.lines.map((l) => l.questionId) : f.questionId === null ? [] : [f.questionId];
  const holding = await tx.finding.findMany({ where: { projectId, source: 'item', lines: { some: { questionId: { in: questions } } } }, select: { riskArea: true }, distinct: ['riskArea'] });
  const areas = new Set([f.source === 'area' ? f.riskArea : null, ...questions.map((q) => content.questions.get(q)?.primaryArea ?? null), ...holding.map((h) => h.riskArea)]);
  for (const areaId of [...areas].filter((a): a is string => a !== null).sort()) await lockArea(tx, projectId, f.stage as Stage, areaId);
  return f.source === 'area' ? f.riskArea : null;
}

/**
 * The acceptance of the question's latest finding from before findings had types, where the answer `version` is no reason to raise it again
 * (`raisesAfterAcceptance`); null where there is none. The save holds the key of the question's area and of every area whose finding holds it.
 */
export async function acceptanceStands(tx: TenantTx, version: AnswerGiven): Promise<{ lastDay: CalendarDate | null } | null> {
  const { projectId, questionId } = version;
  const latest = await latestByRaisingVersion(tx, projectId, questionId, await loadRecords(tx, { projectId, questionId, source: 'shortfall' }),
    await loadRecords(tx, { projectId, source: 'area', lines: { some: { questionId } } }));
  if (latest === null || (latest.state !== 'closed_accepted_risk' && latest.state !== 'accepted') || await raisesAfterAcceptance(tx, version, latest)) return null;
  const until = latest.state === 'accepted' ? latest.old.acceptances.at(-1) : undefined;
  if (until === undefined) return { lastDay: null };
  const { lastDay } = await tx.itemDecision.findUniqueOrThrow({ where: { id: until.id }, select: { lastDay: true } });
  return { lastDay: lastDay === null ? null : lastDay.toISOString().slice(0, 10) };
}

/**
 * Whether the question's latest finding from before findings had types still answers for it: it is open, or a risk was accepted on it before
 * findings had types. An acceptance until a day covers every question but one with a rule behind it (`ruleBehind`).
 */
export async function keptByOldFinding(tx: TenantTx, projectId: string, questionId: string, ruleBehind: boolean): Promise<boolean> {
  const latest = await latestByRaisingVersion(tx, projectId, questionId, await loadRecords(tx, { projectId, questionId, source: 'shortfall' }),
    await loadRecords(tx, { projectId, source: 'area', lines: { some: { questionId } } }));
  return latest !== null && (latest.state === 'open' || latest.state === 'closed_accepted_risk' || (latest.state === 'accepted' && !ruleBehind));
}

/**
 * Whether an earlier finding shown in the area of (project, stage, `areaId`) is open: an earlier finding
 * is shown in the area its question's `primaryArea` in running content names. When running content does not use area
 * findings, no earlier finding is placed in any area: false. Read under the area key by the writers, because an earlier
 * finding becomes open again only by its reopen, which takes the same key (`lockAreaOfFinding`).
 */
export async function earlierFindingOpenInArea(tx: TenantTx, projectId: string, stage: Stage, areaId: string): Promise<boolean> {
  const content = runningContent();
  if (!usesAreaFindings(content)) return false;
  const candidates = await tx.finding.findMany({ where: { projectId, stage, source: 'shortfall' }, select: { questionId: true } });
  const inArea = [...new Set(candidates.map((c) => c.questionId).filter((q): q is string => q !== null))]
    .filter((q) => { const place = placeEarlierFinding(q, content); return place.kind === 'area' && place.areaId === areaId; });
  if (inArea.length === 0) return false;
  const earlier = await loadRecords(tx, { projectId, stage, source: 'shortfall', questionId: { in: inArea } });
  return earlier.some((r) => r.state === 'open');
}

/**
 * Of `records` (findings of one project; only its shortfall records are read), every (stage, area) in which an earlier finding
 * shown there is open, as a test: placed as `earlierFindingOpenInArea` places them; none without area findings. Pure, so a caller
 * that already loaded every shortfall record of the project answers from them without a second read.
 */
export function earlierAreasOf(records: readonly FindingRecord[]): (stage: string, areaId: string) => boolean {
  const content = runningContent();
  const open = new Set<string>();
  if (usesAreaFindings(content)) {
    for (const r of records) {
      if (r.finding.source !== 'shortfall' || r.state !== 'open' || r.finding.questionId === null) continue;
      const place = placeEarlierFinding(r.finding.questionId, content);
      if (place.kind === 'area') open.add(`${r.finding.stage}\u0000${place.areaId}`);
    }
  }
  return (stage, areaId) => open.has(`${stage}\u0000${areaId}`);
}

/** `earlierAreasOf` over every shortfall record of the project, read once (two statements) for a list of area findings. */
export async function openEarlierAreas(tx: TenantTx, projectId: string): Promise<(stage: string, areaId: string) => boolean> {
  if (!usesAreaFindings(runningContent())) return () => false;
  return earlierAreasOf(await loadRecords(tx, { projectId, source: 'shortfall' }));
}

/**
 * An area action that would leave the area finding of (project, stage, `areaId`) closed is
 * refused while an earlier finding shown in that area is open: 409 `earlier_finding_open` with `FINDINGS_COPY.failures.earlierFindingOpen`.
 */
export async function assertNoEarlierFindingOpen(tx: TenantTx, projectId: string, stage: Stage, areaId: string): Promise<void> {
  if (await earlierFindingOpenInArea(tx, projectId, stage, areaId)) {
    throw new AppError(409, 'earlier_finding_open', FINDINGS_COPY.failures.earlierFindingOpen);
  }
}

// ─── Decision saves ──────────────────────────────────────────────────────────────────────────────

/**
 * The area keys a decision save or withdrawal takes after its insert, so that `closeByDecision`'s
 * staleness check, which reads each line's current version under the area key, is serialised against every write that can
 * change a line's status:
 *  - a save or withdrawal of a question holding a line in an area finding, or an item in a finding of open items, of its stage: that
 *    finding's area, which is another than the question's where a later content version has moved it;
 *  - a gate save: the keys of the areas whose findings hold lines of the questions conditioned on that gate (Q-PP-13, Q-PP-14), and, where
 *    findings have types, of those questions' own areas, because it can put them on the list again;
 *  - a Partly or Not yet save: also its question's `primaryArea` key, the one `raiseAreaLine` then takes again (a transaction
 *    may take an advisory key it holds; the second take does not wait), so every key is taken here, in one order. Under
 *    content whose findings have types, any save or withdrawal takes it.
 * Order: what the write waited on before (its insert's unique-index entry), then these keys sorted by area id, then finding
 * locks. Only content that uses area findings takes any (no statement otherwise, so a save under earlier content sends what it
 * sent before). An area finding holding such a line is keyed whatever its state. The key is per (project, stage, area), not per
 * finding: a closed holder's key is the same key the area's open finding, every Partly save in the area and every reopen take,
 * so it can serialise this save behind unrelated work in that area; that is accepted as a superset.
 */
export async function lockAreasForDecisionSave(
  tx: TenantTx, projectId: string, stage: Stage, questionId: string, status: string | null, content: LoadedContent,
): Promise<void> {
  if (!usesAreaFindings(content)) return;
  const q = content.questions.get(questionId);
  const asked = q?.type === 'gate'
    ? [...content.questions.values()].filter((x) => x.condition?.questionId === questionId).map((x) => x.id)
    : [questionId];
  const keys = new Set<string>();
  // Where findings have types, a "Yes" can raise an item too, and any answer can settle one.
  if ((status === 'partly' || status === 'not_yet' || usesTypedFindings(content)) && q?.primaryArea !== undefined) keys.add(q.primaryArea);
  if (q?.type === 'gate' && usesTypedFindings(content)) for (const id of asked) { const a = content.questions.get(id)?.primaryArea; if (a !== undefined) keys.add(a); }
  if (asked.length > 0) {
    const holding = await tx.finding.findMany({
      where: { projectId, stage, source: { in: ['area', 'item'] }, lines: { some: { questionId: { in: asked } } } }, select: { riskArea: true }, distinct: ['riskArea'],
    });
    for (const h of holding) if (h.riskArea !== null) keys.add(h.riskArea);
  }
  for (const areaId of [...keys].sort()) await lockArea(tx, projectId, stage, areaId);
}
