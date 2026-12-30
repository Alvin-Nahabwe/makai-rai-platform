import type { TenantTx } from '@/lib/data/tenant';
import { loadContent, questionApplies, runningContent } from '@/lib/content/loader';
import { ruleKindOf, usesTypedFindings } from '@/lib/content/typedFindings';
import { itemState, stateOfItems, type ItemState, type RuleAnswer, type RuleDecision, type RuleItem, type RuleKind, type StageFact } from '@/lib/findings/itemState';
import { FindingIntegrityError } from '@/lib/findings/lines';
import { gateQuestionId } from '@/lib/project/applicability';
import { endDay, type EndedAlone } from '@/lib/findings/decisionEnds';
import type { LoadedContent } from '@/types/content';
import type { CalendarDate, ItemFindingState, ScopeAnswer, Stage, StoredDecisionStatus } from '@/types/record';

/**
 * The open items of projects, with what became of each (FR-FND-01, FR-FND-06). Every screen, list, document and job gets them here, in
 * two parts, so that no two of them can disagree: `readItemInputs` reads the rows in a fixed number of statements, whatever the number of
 * projects, and `itemsWithStates` works the states out of them for a time, without the database (`lib/findings/itemState.mjs` is the rule).
 */

/** An item as it is stored: one question, in one type, from the answer that raised it. */
export type ItemRow = RuleItem & {
  findingId: string; projectId: string; stage: Stage; questionId: string; kind: RuleKind; ruleBehind: 'exception' | 'no_exception' | null; decisionVersionId: string;
  /** The content version of the answer that raised it, whose question it is about. */
  semver: string;
};
/** An answer to a question that has an item, or that was asked for by name. */
export type ItemAnswer = RuleAnswer & { id: string; projectId: string; questionId: string; semver: string };
/** A decision on an item, and the rows that ended one. Its typed texts are not among the inputs: no state reads them. */
export type ItemDecision = RuleDecision & { projectId: string; questionId: string; code: string | null; lastDay: string | null; enteredById: string };
/** What a project's form says today, and since when the project is archived. */
type ProjectNow = { dataCollectionStarted: boolean | null; usesPersonalData: boolean | null; archivedAt: string | null; scope: ScopeAnswer | null; stages: StageFact[] };

/** `readAt`: when the rows were read, in ISO 8601. */
export interface ItemInputs { readAt: string; items: readonly ItemRow[]; answers: readonly ItemAnswer[]; decisions: readonly ItemDecision[]; projects: ReadonlyMap<string, ProjectNow> }
export type ItemFilter = { projectIds?: readonly string[]; stage?: Stage; questionIds?: readonly string[]; findingIds?: readonly string[] };
/**
 * `until`: the last day of the decision that its state names, the exception beside an open one included; null where there is no decision or it
 * has none. `found`: when a check first and last recorded the problem; null for every other type. `endedAlone`: the last decision on it, where
 * that one ended without a person ending it and the question has been open or waiting since.
 */
export type ItemWithState = ItemRow & { state: ItemState; until: CalendarDate | null; found: { first: string; last: string } | null; endedAlone: EndedAlone | null; /** Over, because a person said that it was listed by mistake. */ mistake: boolean };

const iso = (d: Date): string => d.toISOString();
const isoOrNull = (d: Date | null): string | null => (d === null ? null : d.toISOString());
const key = (projectId: string, questionId: string): string => `${projectId}\u0000${questionId}`;

type AnswerRow = { id: string; projectId: string; questionId: string; number: number; status: StoredDecisionStatus | null; waived: boolean; result: string | null; at: Date; semver: string };

/**
 * The rows that the states of the items of `filter` depend on; without a filter, those of the whole organisation. A question's items come
 * together, on whatever finding and in whatever stage they stand, because one of them can make another history. The answers of a question
 * that has no item come only for one project and questions asked for by name (a save reads what stood before it).
 */
export async function readItemInputs(tx: TenantTx, filter: ItemFilter = {}): Promise<ItemInputs> {
  const { projectIds, stage, questionIds, findingIds } = filter;
  const wanted = {
    type: { not: null }, ...(projectIds && { projectId: { in: [...projectIds] } }), ...(stage && { stage }), ...(questionIds && { questionId: { in: [...questionIds] } }),
    ...(findingIds && { areaFindingId: { in: [...findingIds] } }),
  };
  const asked = await tx.findingLine.findMany({ where: wanted, select: { projectId: true, questionId: true }, distinct: ['projectId', 'questionId'] });
  const pairs = new Map(asked.map((a) => [key(a.projectId, a.questionId), a]));
  if (projectIds?.length === 1) for (const questionId of questionIds ?? []) pairs.set(key(projectIds[0], questionId), { projectId: projectIds[0], questionId });
  const readAt = iso(new Date());
  if (pairs.size === 0) return { readAt, items: [], answers: [], decisions: [], projects: new Map() };
  const [ps, qs] = [[...pairs.values()].map((p) => p.projectId), [...pairs.values()].map((p) => p.questionId)];
  const projectSet = [...new Set(ps)];
  const running = runningContent();
  const gateId = gateQuestionId(running);

  const [rows, answers, decisions, facts, projects, gates] = await Promise.all([
    tx.$queryRaw<Array<Omit<ItemRow, 'raisedBy'> & { raisedBy: number }>>`
      SELECT l."id", l."areaFindingId" AS "findingId", l."projectId", l."stage", l."questionId", l."type", l."kind", l."ruleBehind", l."due", l."number",
        l."decisionVersionId", v."versionNumber" AS "raisedBy", f."semver"
      FROM "finding_lines" l JOIN "decision_versions" v ON v."orgId" = l."orgId" AND v."id" = l."decisionVersionId"
        JOIN "framework_versions" f ON f."id" = v."contentVersionId"
      WHERE l."type" IS NOT NULL AND (l."projectId", l."questionId") IN (SELECT * FROM unnest(${ps}::text[], ${qs}::text[]))
      ORDER BY l."projectId", l."questionId", l."type", l."number"`,
    tx.$queryRaw<AnswerRow[]>`
      SELECT v."id", v."projectId", v."questionId", v."versionNumber" AS "number", v."status", (v."answerCode" IS NOT DISTINCT FROM 'waived') AS "waived",
        v."partCodes"->>'result' AS "result", v."receivedAt" AS "at", f."semver"
      FROM "decision_versions" v JOIN "framework_versions" f ON f."id" = v."contentVersionId"
      WHERE (v."projectId", v."questionId") IN (SELECT * FROM unnest(${ps}::text[], ${qs}::text[]))
      ORDER BY v."projectId", v."questionId", v."versionNumber"`,
    tx.itemDecision.findMany({
      where: { projectId: { in: projectSet }, itemId: { not: null }, ...(questionIds && { questionId: { in: [...questionIds] } }) },
      select: {
        id: true, projectId: true, questionId: true, itemId: true, number: true, kind: true, code: true, bearer: true, covers: true, endsAt: true, lastDay: true,
        stageFact: true, endsDecisionId: true, enteredById: true, receivedAt: true, answerVersion: { select: { versionNumber: true } },
      },
      orderBy: [{ itemId: 'asc' }, { number: 'asc' }],
    }),
    tx.projectFact.findMany({ where: { projectId: { in: projectSet }, fact: 'development_stage' }, select: { projectId: true, number: true, value: true, at: true }, orderBy: { number: 'asc' } }),
    tx.project.findMany({ where: { id: { in: projectSet } }, select: { id: true, archivedAt: true, metadata: { select: { dataCollectionStarted: true, processesPersonalData: true } } } }),
    gateId === null ? [] : tx.$queryRaw<{ projectId: string; scopeAnswer: ScopeAnswer | null }[]>`
      SELECT DISTINCT ON ("projectId") "projectId", "scopeAnswer" FROM "decision_versions"
      WHERE "projectId" = ANY (${projectSet}::text[]) AND "questionId" = ${gateId} ORDER BY "projectId", "versionNumber" DESC`,
  ]);

  const kindOfRaising = new Map(rows.map((i) => [i.decisionVersionId, i.kind]));
  const stagesOf = Map.groupBy(facts, (f) => f.projectId);
  const scopeOf = new Map(gates.map((g) => [g.projectId, g.scopeAnswer]));
  return {
    readAt, items: rows,
    answers: answers.map((a): ItemAnswer => {
      // The gate has no status and no item; it is never read here.
      if (a.status === null) throw new FindingIntegrityError(`items: answer ${a.id} of ${a.questionId} has no status`);
      return { ...a, status: a.status, result: a.result as RuleAnswer['result'], at: iso(a.at), kind: kindOfAnswer(a.questionId, a.semver, kindOfRaising.get(a.id), running) };
    }),
    decisions: decisions.map((d): ItemDecision => {
      if (d.itemId === null || d.questionId === null || d.answerVersion === null) throw new FindingIntegrityError(`items: decision ${d.id} names no answer`);
      return {
        id: d.id, projectId: d.projectId, questionId: d.questionId, item: d.itemId, number: d.number, at: iso(d.receivedAt), kind: d.kind as RuleDecision['kind'], code: d.code,
        answerSeen: d.answerVersion.versionNumber, bearer: d.bearer as RuleDecision['bearer'], covers: d.covers as RuleDecision['covers'], endsAt: isoOrNull(d.endsAt),
        lastDay: d.lastDay === null ? null : iso(d.lastDay).slice(0, 10), stageFact: d.stageFact, endsDecision: d.endsDecisionId, enteredById: d.enteredById,
      };
    }),
    projects: new Map(projects.map((p) => [p.id, {
      dataCollectionStarted: p.metadata?.dataCollectionStarted ?? null, usesPersonalData: p.metadata?.processesPersonalData ?? null, archivedAt: isoOrNull(p.archivedAt),
      scope: scopeOf.get(p.id) ?? null, stages: (stagesOf.get(p.id) ?? []).map((s) => ({ number: s.number, value: s.value, at: iso(s.at) })),
    }])),
  };
}

/**
 * The kind of the question that an answer was given to. An answer from before findings had types was given to a question without a kind: it
 * takes the kind stored on the item that was raised from it, and else the one that the question has now.
 */
export function kindOfAnswer(questionId: string, semver: string, raised: RuleKind | undefined, running: LoadedContent): RuleKind {
  if (raised !== undefined) return raised;
  const own = loadContent(semver);
  const q = (usesTypedFindings(own) ? own : running).questions.get(questionId);
  // A withdrawal stands under the version that ran then, which may no longer have the question. No rule reads its kind.
  return q === undefined ? 'general' : ruleKindOf(q);
}

/**
 * Whether the project's answers switch the question off: it depends on the personal data question, that one was answered "No", and the
 * project's form does not say otherwise. A "No" that the form contradicts settles nothing; an empty form contradicts nothing.
 */
export const isSwitchedOff = (content: LoadedContent, questionId: string, project: Pick<ProjectNow, 'scope' | 'usesPersonalData'>): boolean =>
  content.questions.has(questionId) && project.usesPersonalData !== true && !questionApplies(content, questionId, project.scope);

/** The state of each item at `at`, in the order of `inputs.items`. Pure. */
export function itemsWithStates(inputs: ItemInputs, at: Date): ItemWithState[] {
  const content = runningContent();
  const ofQuestion = <T extends { projectId: string; questionId: string }>(rows: readonly T[]) => Map.groupBy(rows, (r) => key(r.projectId, r.questionId));
  const [items, answers, decisions] = [ofQuestion(inputs.items), ofQuestion(inputs.answers), ofQuestion(inputs.decisions)];
  return inputs.items.map((item) => {
    const k = key(item.projectId, item.questionId);
    const p = inputs.projects.get(item.projectId);
    if (p === undefined) throw new FindingIntegrityError(`items: item ${item.id} is of a project that was not read`);
    const state = itemState({
      item, items: items.get(k) ?? [], answers: answers.get(k) ?? [], decisions: decisions.get(k) ?? [], stages: p.stages, dataCollectionStarted: p.dataCollectionStarted,
      switchedOff: isSwitchedOff(content, item.questionId, p),
      at: iso(at), archivedAt: p.archivedAt,
    });
    const named = state.by?.decision ?? state.beside?.decision;
    const by = named === undefined ? undefined : decisions.get(k)?.find((d) => d.id === named);
    const found = item.type !== 'concern' ? [] : (answers.get(k) ?? []).filter((a) => a.number >= item.raisedBy && a.result === 'concern').map((a) => a.at);
    return {
      ...item, state, endedAlone: endedAloneOf(state, decisions.get(k) ?? [], p.stages), until: by?.lastDay ?? null,
      mistake: state.state === 'ended' && by?.code === 'recorded_by_mistake',
      found: found.length === 0 ? null : { first: found[0], last: found[found.length - 1] },
    };
  });
}

function endedAloneOf(state: ItemState, decisions: readonly ItemDecision[], stages: readonly StageFact[]): EndedAlone | null {
  const { after } = state;
  if (after === undefined || (after.how !== 'last_day' && after.how !== 'first_use')) return null;
  const d = decisions.find((x) => x.id === after.decision);
  const ended = after.how === 'last_day' ? d?.endsAt : stages.find((s) => s.number === after.fact)?.at;
  if (d === undefined || ended == null || (d.kind !== 'accepted' && d.kind !== 'exception' && d.kind !== 'not_examining')) {
    throw new FindingIntegrityError(`items: decision ${after.decision} ended by ${after.how}, which its rows do not show`);
  }
  return { kind: d.kind, how: after.how, at: ended, day: endDay(after.how, ended) };
}

/** What a finding of items is called by (`stateOfItems`, the rule that the seal and its check share). */
export const stateOfFinding = (items: readonly Pick<ItemWithState, 'state'>[]): ItemFindingState => stateOfItems(items.map((i) => i.state.state));
