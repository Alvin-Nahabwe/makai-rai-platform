import type { TenantTx } from '@/lib/data/tenant';
import { runningContent } from '@/lib/content/loader';
import { usesTypedFindings } from '@/lib/content/typedFindings';
import { acceptanceEnd, type StageFact } from '@/lib/findings/itemState';
import { endDay, type EndedAlone } from '@/lib/findings/decisionEnds';
import { FindingIntegrityError, lineStatus } from '@/lib/findings/lines';
import { movedTo, questionsMoved } from '@/lib/findings/state';
import { unknownFindingSource } from '@/lib/findings/source';
import type { LoadedContent } from '@/types/content';
import type { FindingView } from '@/types/api';
import type { CalendarDate, FindingSource, StoredDecisionStatus } from '@/types/record';

/**
 * What the state of a finding from before findings had types, or of one raised by hand, depends on beside its events, actions and
 * accepted risks: the decisions to accept it, each with the moment it stopped counting, and whether its questions stand on newer
 * findings. Every reader of such a finding's state gets both from `readOldFacts`, so that no two of them can disagree.
 */

/**
 * A decision to accept the finding as a whole. `endedAt`: the moment from which it does not count, in ISO 8601, or null while it does.
 * `waits`: only the project's empty stage keeps it from counting, so it counts again when a stage is given.
 */
export type Acceptance = {
  id: string; findingSeq: number; at: string; enteredById: string; bearer: 'project' | 'other_people'; endedAt: string | null; waits: boolean;
  /** Its last day, where it has one, and how it ended, where no person ended it. */
  lastDay: CalendarDate | null; endedAlone: EndedAlone | null;
};
/** `acceptances` by `findingSeq`. `movedTo`: the newer finding each question stands on now, where it has moved. `allMoved`: every question has. */
export type OldFindingFacts = { acceptances: Acceptance[]; moved: boolean; allMoved: boolean; movedTo: Array<{ questionId: string; findingId: string }> };

const NONE: OldFindingFacts = Object.freeze({ acceptances: [], moved: false, allMoved: false, movedTo: [] }) as OldFindingFacts;

type OldLine = { findingId: string; questionId: string; moved: { finding: string; at: string } | null; reopenedAt: string | null };
/** The questions of older findings, each with the newer finding it stands on since it was answered again, and when it first moved (`movedTo`). */
async function oldLines(tx: TenantTx, findingIds: readonly string[]): Promise<OldLine[]> {
  const rows = await tx.$queryRaw<Array<{ findingId: string; questionId: string; n: number; reopenedAt: Date | null; items: Array<{ id: string; finding: string; raisedBy: number; at: string }> }>>`
    WITH line AS (
      SELECT f."id" AS "findingId", f."orgId", f."projectId", l."questionId", v."versionNumber" AS n
      FROM "findings" f JOIN "finding_lines" l ON l."orgId" = f."orgId" AND l."areaFindingId" = f."id"
        JOIN "decision_versions" v ON v."orgId" = l."orgId" AND v."id" = l."decisionVersionId"
      WHERE f."id" = ANY (${[...findingIds]}::text[]) AND f."source" = 'area'
      UNION ALL
      SELECT f."id", f."orgId", f."projectId", f."questionId", v."versionNumber"
      FROM "findings" f JOIN "decision_versions" v ON v."orgId" = f."orgId" AND v."id" = f."decisionVersionId"
      WHERE f."id" = ANY (${[...findingIds]}::text[]) AND f."source" = 'shortfall'
    )
    SELECT line."findingId", line."questionId", line.n,
      (SELECT max(e."at") FROM "finding_events" e WHERE e."findingId" = line."findingId" AND e."kind" = 'reopened') AS "reopenedAt",
      (SELECT coalesce(json_agg(json_build_object('id', i."id", 'finding', i."areaFindingId", 'raisedBy', iv."versionNumber", 'at', i."linkedAt")), '[]'::json)
        FROM "finding_lines" i JOIN "decision_versions" iv ON iv."orgId" = i."orgId" AND iv."id" = i."decisionVersionId"
        WHERE i."orgId" = line."orgId" AND i."projectId" = line."projectId" AND i."questionId" = line."questionId" AND i."type" IS NOT NULL) AS "items"
    FROM line ORDER BY line."findingId", line."questionId"`;
  return rows.map((r) => ({ findingId: r.findingId, questionId: r.questionId, moved: movedTo(r.n, r.items), reopenedAt: r.reopenedAt?.toISOString() ?? null }));
}

type OldFinding = { id: string; projectId: string; source: FindingSource };

/** The facts of each finding of `findings`; those of a finding of open items are none, because its items carry their own states. */
export async function readOldFacts(tx: TenantTx, findings: readonly OldFinding[]): Promise<Map<string, OldFindingFacts>> {
  const old = findings.filter((f) => f.source !== 'item');
  const out = new Map<string, OldFindingFacts>(findings.map((f) => [f.id, NONE]));
  if (old.length === 0) return out;
  const ids = old.map((f) => f.id);
  const [decisions, lines] = await Promise.all([
    tx.itemDecision.findMany({
      where: { findingId: { in: ids } }, orderBy: { findingSeq: 'asc' },
      select: { id: true, findingId: true, findingSeq: true, projectId: true, kind: true, bearer: true, endsAt: true, lastDay: true, stageFact: true, endsDecisionId: true, enteredById: true, receivedAt: true },
    }),
    oldLines(tx, ids),
  ]);
  const projectIds = [...new Set(decisions.map((d) => d.projectId))];
  const [facts, projects] = projectIds.length === 0 ? [[], []] : await Promise.all([
    tx.projectFact.findMany({ where: { projectId: { in: projectIds }, fact: 'development_stage' }, select: { projectId: true, number: true, value: true, at: true }, orderBy: { number: 'asc' } }),
    tx.project.findMany({ where: { id: { in: projectIds } }, select: { id: true, archivedAt: true } }),
  ]);
  const at = new Date().toISOString();
  const stagesOf = Map.groupBy(facts, (f) => f.projectId);
  const archived = new Map(projects.map((p) => [p.id, p.archivedAt?.toISOString() ?? null]));
  const decisionsOf = Map.groupBy(decisions, (d) => d.findingId);
  const linesOf = Map.groupBy(lines, (l) => l.findingId);

  // Where some questions have moved, the others decide: the finding is over when they are in place or withdrawn.
  const mixed = old.filter((f) => { const ls = linesOf.get(f.id) ?? []; return ls.some((l) => l.moved !== null) && ls.some((l) => l.moved === null); });
  const rest = new Map<string, LineState[]>();
  if (mixed.length > 0) {
    const rows = new Map((await tx.finding.findMany({ where: { id: { in: mixed.map((f) => f.id) } }, select: { id: true, questionId: true, decisionVersionId: true } })).map((r) => [r.id, r]));
    const asked = mixed.map((f) => { const r = rows.get(f.id); return { ...f, questionId: r?.questionId ?? null, decisionVersionId: r?.decisionVersionId ?? null }; });
    for (const [id, states] of await linesOfProjects(tx, asked)) rest.set(id, states);
  }

  for (const f of old) {
    const own = decisionsOf.get(f.id) ?? [];
    const ends = own.filter((d) => d.kind === 'ended').map((d) => ({ id: d.id, at: d.receivedAt.toISOString(), endsDecision: d.endsDecisionId }));
    const stages = (stagesOf.get(f.projectId) ?? []).map((s): StageFact => ({ number: s.number, value: s.value, at: s.at.toISOString() }));
    const ls = linesOf.get(f.id) ?? [];
    const status = new Map((rest.get(f.id) ?? []).map((l) => [l.questionId, l.status]));
    out.set(f.id, {
      acceptances: own.filter((d) => d.kind === 'accepted').map((d): Acceptance => {
        const end = (given: StageFact[]) => acceptanceEnd({
          decision: { id: d.id, at: d.receivedAt.toISOString(), kind: 'accepted', bearer: d.bearer as 'project' | 'other_people', endsAt: d.endsAt?.toISOString() ?? null, stageFact: d.stageFact },
          ends, stages: given, at, archivedAt: archived.get(f.projectId) ?? null,
        });
        const endedAt = end(stages);
        const waits = endedAt !== null && end(stages.filter((s) => s.value !== null)) === null;
        const how = d.endsAt?.toISOString() === endedAt ? 'last_day' as const : 'first_use' as const;
        const alone = endedAt !== null && !waits && !ends.some((e) => e.endsDecision === d.id && e.at === endedAt);
        return {
          id: d.id, findingSeq: d.findingSeq as number, at: d.receivedAt.toISOString(), enteredById: d.enteredById, bearer: d.bearer as Acceptance['bearer'], endedAt, waits,
          lastDay: d.lastDay === null ? null : d.lastDay.toISOString().slice(0, 10), endedAlone: alone ? { kind: 'accepted', how, at: endedAt, day: endDay(how, endedAt) } : null,
        };
      }),
      moved: questionsMoved({ lines: ls.map((l) => ({ status: status.get(l.questionId) ?? null, movedAt: l.moved?.at ?? null })), reopenedAt: ls[0]?.reopenedAt ?? null }),
      allMoved: ls.length > 0 && ls.every((l) => l.moved !== null),
      movedTo: ls.flatMap((l) => (l.moved === null ? [] : [{ questionId: l.questionId, findingId: l.moved.finding }])),
    });
  }
  return out;
}

/**
 * The current version of each question named: the decision service's rule (lib/data/decisions.ts `currentDecisionRows`: the highest
 * version per question, a withdrawal included, picked over all the project's versions), restated here because importing
 * it would make lib/data/decisions.ts and the findings modules import each other. Keep the two in step.
 */
export async function currentVersions(tx: TenantTx, projectId: string, questionIds: readonly string[]): Promise<Map<string, CurrentVersion>> {
  return (await currentVersionsOf(tx, [projectId], questionIds)).get(projectId) ?? new Map();
}
type CurrentVersion = { id: string; status: string | null; scopeAnswer: string | null; baseVersionNumber: number | null; semver: string };

/** The same for several projects, by project. */
async function currentVersionsOf(tx: TenantTx, projectIds: readonly string[], questionIds: readonly string[]): Promise<Map<string, Map<string, CurrentVersion>>> {
  const ids = [...new Set(questionIds)];
  const out = new Map(projectIds.map((p) => [p, new Map<string, CurrentVersion>()]));
  if (ids.length === 0) return out;
  const rows = await tx.decisionVersion.findMany({
    where: { projectId: { in: [...out.keys()] }, questionId: { in: ids } }, distinct: ['projectId', 'questionId'], orderBy: [{ projectId: 'asc' }, { questionId: 'asc' }, { versionNumber: 'desc' }],
    select: { id: true, projectId: true, questionId: true, status: true, scopeAnswer: true, baseVersionNumber: true, contentVersion: { select: { semver: true } } },
  });
  for (const { contentVersion, projectId, ...r } of rows) out.get(projectId)?.set(r.questionId, { ...r, semver: contentVersion.semver });
  return out;
}

/** The gate question a question carries a condition on in `content` (FR-CNT-04), or null. */
export function gateOf(content: LoadedContent, questionId: string): string | null {
  return content.questions.get(questionId)?.condition?.questionId ?? null;
}

/**
 * Whether a "No" to the personal data question counts for the lines of older findings: not when the project's form says that personal data is
 * used, as for open items (`isSwitchedOff`, lib/data/items.ts). Before findings had types the answer alone counted.
 */
export async function gateNoCounts(tx: TenantTx, projectId: string): Promise<boolean> {
  return (await gateNoContradicted(tx, [projectId])).size === 0;
}
/** The projects of `projectIds` where it does not count. */
async function gateNoContradicted(tx: TenantTx, projectIds: readonly string[]): Promise<Set<string>> {
  if (!usesTypedFindings(runningContent())) return new Set();
  return new Set((await tx.projectMetadata.findMany({ where: { projectId: { in: [...projectIds] }, processesPersonalData: true }, select: { projectId: true } })).map((m) => m.projectId));
}

/**
 * One line's live status: an area finding's line, or the one question an earlier (shortfall) finding stands for,
 * with the question's current version. `removed` when running content no longer holds the question; such a line counts as
 * withdrawn and shows under "Question removed". `currentSemver` is the content version the current answer was given under, whose
 * labels and options word it.
 */
export interface LineState {
  questionId: string; currentVersionId: string; currentStatus: StoredDecisionStatus | null; currentSemver: string;
  /** `moved`: the question was answered again since findings have types, and stands on the newer finding `movedTo`. */
  status: 'short' | 'in_place' | 'withdrawn' | 'moved'; removed: boolean; movedTo?: string;
}

type LineSource = Pick<FindingView, 'id' | 'source' | 'questionId' | 'decisionVersionId'>;

/**
 * The live lines of each finding of `findings`, in question id order: an area finding's lines from `finding_lines`,
 * an earlier (shortfall) finding's one question with the version that raised it; a team finding has none (an empty list). Each
 * status is `lineStatus` of the raising version, the question's current version (`currentVersions`, the decision service's rule) and whether the
 * question's gate, in running content (read once per call), now answers "no" and that counts (`gateNoCounts`). A line's question always has a
 * current version and its raising version is readable, both rows of this project (finding_lines_check_refs; a shortfall finding
 * names its raising version): either missing is `FindingIntegrityError`. A `source` this function does not know is
 * `UnknownFindingSourceError` (the same named error as every other reader). A finding of open items has none here. A line whose question stands on a newer finding is
 * `moved`, whatever its answer says now.
 */
export async function lineStates(tx: TenantTx, projectId: string, findings: readonly LineSource[]): Promise<Map<string, LineState[]>> {
  return linesOfProjects(tx, findings.map((f) => ({ ...f, projectId })));
}

/** `lineStates` for findings of several projects, in the same number of statements as for one. */
export async function linesOfProjects(tx: TenantTx, findings: ReadonlyArray<LineSource & { projectId: string }>): Promise<Map<string, LineState[]>> {
  const out = new Map<string, LineState[]>();
  const pairs: Array<{ findingId: string; questionId: string; raisingId: string }> = [];
  const areaIds: string[] = [];
  const projectOf = new Map(findings.map((f) => [f.id, f.projectId]));
  for (const f of findings) {
    out.set(f.id, []);
    switch (f.source) {
      case 'area': areaIds.push(f.id); break;
      case 'shortfall':
        if (f.questionId === null || f.decisionVersionId === null) throw new FindingIntegrityError(`findings: shortfall finding ${f.id} names no question or version`);
        pairs.push({ findingId: f.id, questionId: f.questionId, raisingId: f.decisionVersionId });
        break;
      case 'team': break;
      // Its open items carry their own states (`FindingRecord.items`).
      case 'item': break;
      default: unknownFindingSource(f.source, 'lineStates');
    }
  }
  if (areaIds.length > 0) {
    const rows = await tx.findingLine.findMany({
      where: { projectId: { in: [...new Set(projectOf.values())] }, areaFindingId: { in: areaIds } }, select: { areaFindingId: true, questionId: true, decisionVersionId: true },
      orderBy: [{ areaFindingId: 'asc' }, { questionId: 'asc' }],
    });
    for (const l of rows) pairs.push({ findingId: l.areaFindingId, questionId: l.questionId, raisingId: l.decisionVersionId });
  }
  if (pairs.length === 0) return out;
  const movedOf = Map.groupBy(await oldLines(tx, [...new Set(pairs.map((l) => l.findingId))]), (l) => l.findingId);
  const running = runningContent();
  const questions = [...new Set(pairs.map((l) => l.questionId))];
  const projectIds = [...new Set(projectOf.values())];
  const currentOf = await currentVersionsOf(tx, projectIds, [...questions, ...questions.map((q) => gateOf(running, q)).filter((g): g is string => g !== null)]);
  const contradicted = await gateNoContradicted(tx, projectIds);
  const raising = new Map((await tx.decisionVersion.findMany({
    where: { id: { in: [...new Set(pairs.map((l) => l.raisingId))] } }, select: { id: true, versionNumber: true },
  })).map((v) => [v.id, v.versionNumber]));
  for (const l of pairs) {
    const projectId = projectOf.get(l.findingId) as string;
    const current = currentOf.get(projectId) as Map<string, CurrentVersion>;
    const cur = current.get(l.questionId);
    const raisedBy = raising.get(l.raisingId);
    if (cur === undefined || raisedBy === undefined) {
      throw new FindingIntegrityError(`findings: line of ${l.questionId} on finding ${l.findingId} has no current or raising version`);
    }
    const currentStatus = cur.status as StoredDecisionStatus | null;
    const removed = !running.questions.has(l.questionId);
    const movedTo = movedOf.get(l.findingId)?.find((m) => m.questionId === l.questionId)?.moved?.finding ?? null;
    let status: LineState['status'] = 'withdrawn';
    // A line whose question running content no longer holds counts as withdrawn; it does not block a close.
    if (movedTo !== null) status = 'moved';
    else if (!removed) {
      const gate = gateOf(running, l.questionId);
      const gateNo = gate !== null && current.get(gate)?.scopeAnswer === 'no' && !contradicted.has(projectId);
      status = lineStatus({ versionNumber: raisedBy }, { status: currentStatus, baseVersionNumber: cur.baseVersionNumber }, gateNo);
    }
    (out.get(l.findingId) as LineState[]).push({
      questionId: l.questionId, currentVersionId: cur.id, currentStatus, currentSemver: cur.semver, status, removed,
      ...(movedTo !== null && { movedTo }),
    });
  }
  for (const list of out.values()) list.sort((x, y) => x.questionId.localeCompare(y.questionId));
  return out;
}
