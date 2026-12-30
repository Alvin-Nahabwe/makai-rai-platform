import { Prisma } from '@prisma/client';
import { assertCan, NotFoundError, withOrg, type OrgContext, type TenantTx } from '@/lib/data/tenant';
import { assertNoEarlierFindingOpen, lockArea, lockAreasOfOldFinding } from '@/lib/data/areaFindings';
import { assertEvidenceLinkable } from '@/lib/data/evidenceGuard';
import { closedConflict, refuseOnItems } from '@/lib/data/findingConflicts';
import { loadRecords, lockFinding, nextFindingSeq, reopenedAt, type FindingRecord } from '@/lib/data/findingRecords';
import { derivedRequestId, idempotentWrite } from '@/lib/data/idempotency';
import { itemsWithStates, readItemInputs, type ItemAnswer, type ItemInputs, type ItemWithState } from '@/lib/data/items';
import { logRaised, raiseAfterEnding, type RaisedItem } from '@/lib/data/itemWrites';
import { lineStates } from '@/lib/data/oldFindings';
import { assertProjectWritable } from '@/lib/data/projectGuard';
import { erasedMark, erasureDates, evidenceViews, userRefs } from '@/lib/data/views';
import { questionApplies, runningContent } from '@/lib/content/loader';
import { QUESTION_DOES_NOT_APPLY } from '@/lib/decision/copy';
import { DECISION_FIELDS_COPY as M, DECISION_REFUSALS } from '@/lib/findings/decisionCopy';
import { parseEndDecision, parseException, parseItemDecision } from '@/lib/findings/itemDecisionRules';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import { assertTypedFindings } from '@/lib/data/typedOnly';
import { isOver, raisedType, standingLimit, type ItemType, type RuleAnswer } from '@/lib/findings/itemState';
import { parseFindingSource } from '@/lib/findings/source';
import { eatDate } from '@/lib/followup/overdue';
import { AppError, ConflictError, ValidationFailed } from '@/lib/http/errors';
import { canonicalJson } from '@/lib/integrity/canonical.mjs';
import { logSecurityEvent } from '@/lib/security-logger';
import type {
  AnswerMovedConflict, DeciderView, EndDecisionRequest, EvidenceItemView, ExceptionBoxes, ExceptionRequest, FindingMovedConflict, ItemDecisionKind, ItemDecisionRequest, ItemDecisionView, ItemOverConflict, ItemSeen,
} from '@/types/api';
import type { Actor, CalendarDate, Decider, OutsideRole, Stage, WriteOutcome } from '@/types/record';

/**
 * Decisions on open items (FR-FND-05, FR-FND-06): a risk that is accepted, an exception that a body granted, something that is left
 * unexamined, a question that no longer applies, one that cannot be established, and the end of a decision by hand. Rows are only ever
 * inserted; whether one still stands is worked out by the rule of states (lib/findings/itemState.mjs), never stored.
 *
 * The order of locks is the save's: the project's row, the keys of the areas, then the finding. So a decision waits for a save of the
 * same question and reads its answer, and the save waits for the decision.
 */

export const DECISION_SELECT = {
  id: true, projectId: true, stage: true, questionId: true, itemId: true, findingId: true, number: true, kind: true, code: true, endsDecisionId: true, bearer: true, covers: true,
  goOn: true, decidedByUserId: true, decidedByRole: true, deciderRole: true, decidedOn: true, lastDay: true, lookAgainOn: true, texts: true, evidenceId: true,
  enteredById: true, enteredByRole: true, receivedAt: true, answerVersion: { select: { answerCode: true, versionNumber: true } },
} satisfies Prisma.ItemDecisionSelect;
type DecisionRow = Prisma.ItemDecisionGetPayload<{ select: typeof DECISION_SELECT }>;

const dayOf = (d: Date | null): CalendarDate | null => (d === null ? null : d.toISOString().slice(0, 10));

/** The view of each row, in the rows' order. */
export async function itemDecisionViews(tx: TenantTx, rows: readonly DecisionRow[]): Promise<ItemDecisionView[]> {
  if (rows.length === 0) return [];
  const [people, erased, evidence] = await Promise.all([
    userRefs(tx, rows.flatMap((r) => (r.decidedByUserId === null ? [r.enteredById] : [r.enteredById, r.decidedByUserId]))),
    erasureDates(tx, 'item_decisions', rows.map((r) => r.id)),
    evidenceViews(tx, rows.flatMap((r) => (r.evidenceId === null ? [] : [r.evidenceId]))),
  ]);
  const person = (row: string, id: string) => {
    const ref = people.get(id);
    if (ref === undefined) throw new Error(`item decisions: decision ${row} names user ${id}, which has no account row`);
    return ref;
  };
  return rows.map((r): ItemDecisionView => {
    const decidedBy: DeciderView | null = r.decidedByUserId !== null ? { kind: 'member', user: person(r.id, r.decidedByUserId) }
      : r.decidedByRole !== null ? { kind: 'outside_role', role: r.decidedByRole as OutsideRole } : null;
    const { decidedByUserId: _user, decidedByRole: _role, evidenceId, enteredById, receivedAt, texts, answerVersion, ...same } = r;
    const linked: EvidenceItemView | null | undefined = evidenceId === null ? null : evidence.get(evidenceId);
    if (linked === undefined) throw new Error(`item decisions: decision ${r.id} links evidence ${evidenceId}, which has no evidence row`);
    return {
      ...same, stage: r.stage as Stage, kind: r.kind as ItemDecisionKind, bearer: r.bearer as ItemDecisionView['bearer'], covers: r.covers as ItemDecisionView['covers'],
      decidedBy, decidedOn: dayOf(r.decidedOn), lastDay: dayOf(r.lastDay), lookAgainOn: dayOf(r.lookAgainOn),
      texts: texts === null ? null : JSON.parse(texts) as Record<string, string>, textsErased: erasedMark(erased.get(r.id), 'texts'),
      evidence: linked, enteredBy: person(r.id, enteredById), receivedAt: receivedAt.toISOString(),
      ...(r.kind === 'exception' && answerVersion?.answerCode === 'waived' && { waiver: true as const }),
    };
  });
}

/** The exceptions recorded with each of these versions of an answer, or for it on its finding's page, oldest first. A version without one has no entry. */
export async function exceptionsOfVersions(ctx: OrgContext, versionIds: readonly string[]): Promise<Map<string, ItemDecisionView[]>> {
  const out = new Map<string, ItemDecisionView[]>();
  if (versionIds.length === 0) return out;
  await withOrg(ctx, async (tx) => {
    const rows = await tx.itemDecision.findMany({ where: { kind: 'exception', answerVersionId: { in: [...versionIds] } }, select: { ...DECISION_SELECT, answerVersionId: true }, orderBy: { number: 'asc' } });
    const views = await itemDecisionViews(tx, rows.map(({ answerVersionId: _version, ...r }) => r));
    rows.forEach((r, i) => { const of = r.answerVersionId as string; out.set(of, [...(out.get(of) ?? []), views[i]]); });
  });
  return out;
}

/** The moment after a last day: the start of the next day in East Africa Time (UTC+3, no daylight saving). */
export const endOfDay = (lastDay: CalendarDate): Date => new Date(`${lastDay}T21:00:00.000Z`);

/** What a row stores beyond its target and the person who entered it. */
type Details = Partial<Pick<Prisma.ItemDecisionUncheckedCreateInput, 'code' | 'bearer' | 'covers' | 'goOn' | 'endsDecisionId' | 'evidenceId'>> & {
  kind: ItemDecisionKind; decidedOn?: CalendarDate | null; lastDay?: CalendarDate | null; lookAgainOn?: CalendarDate | null; decidedBy?: Decider; texts: Record<string, string | null>;
};
type Target = { projectId: string; stage: string; questionId: string | null; itemId: string | null; answerVersionId: string | null; finding?: { id: string; seq: number } };
type Request = { requestId: string; digest: string };

const date = (d: CalendarDate | null | undefined): Date | null => (d == null ? null : new Date(`${d}T00:00:00.000Z`));

async function insertDecision(tx: TenantTx, ctx: OrgContext, actor: Actor, at: Target, d: Details, request: Request, deciderRole: Prisma.ItemDecisionUncheckedCreateInput['deciderRole'] = null): Promise<DecisionRow> {
  const texts = Object.fromEntries(Object.entries(d.texts).filter((e): e is [string, string] => e[1] !== null));
  const none = Object.keys(texts).length === 0;
  return tx.itemDecision.create({
    data: {
      orgId: ctx.orgId, projectId: at.projectId, stage: at.stage, questionId: at.questionId, itemId: at.itemId, answerVersionId: at.answerVersionId,
      findingId: at.finding?.id ?? null, findingSeq: at.finding?.seq ?? null,
      // The trigger gives the number and the stage fact.
      number: 1, kind: d.kind, code: d.code ?? null, bearer: d.bearer ?? null, covers: d.covers ?? null, goOn: d.goOn ?? null, endsDecisionId: d.endsDecisionId ?? null,
      decidedByUserId: d.decidedBy?.kind === 'member' ? d.decidedBy.userId : null, decidedByRole: d.decidedBy?.kind === 'outside_role' ? d.decidedBy.role : null, deciderRole,
      decidedOn: date(d.decidedOn), lastDay: date(d.lastDay), endsAt: d.lastDay == null ? null : endOfDay(d.lastDay), lookAgainOn: date(d.lookAgainOn),
      texts: none ? null : canonicalJson(texts), ...(none && { textsSalt: null }), evidenceId: d.evidenceId ?? null,
      enteredById: actor.userId, enteredByRole: actor.role, requestId: request.requestId, requestDigest: request.digest,
    },
    select: DECISION_SELECT,
  });
}

/** The role of a member who decided, now; an account that is no current member decided nothing here. */
async function roleOfDecider(tx: TenantTx, d: Decider) {
  if (d.kind !== 'member') return null;
  const m = await tx.membership.findFirst({ where: { userId: d.userId, status: 'active' }, select: { role: true } });
  if (m === null) throw new ValidationFailed([{ field: 'decidedBy', message: M.decidedBy }]);
  return m.role;
}

/** The days of a decision: it was made, or an exception granted, by today, and holds today at least. `later`: what is said of a day after today. */
function checkDays(d: { decidedOn: CalendarDate | null; lastDay: CalendarDate | null }, today: CalendarDate, later: string = M.decidedOnLater, prefix = ''): void {
  const errors = [
    ...(d.decidedOn !== null && d.decidedOn > today ? [{ field: `${prefix}decidedOn`, message: later }] : []),
    ...(d.lastDay !== null && d.lastDay < today ? [{ field: `${prefix}lastDay`, message: M.lastDayPast }] : []),
  ];
  if (errors.length > 0) throw new ValidationFailed(errors);
}

const lastAnswerOf = (inputs: ItemInputs, questionId: string): ItemAnswer | undefined => inputs.answers.filter((a) => a.questionId === questionId).at(-1);
const stageNow = (inputs: ItemInputs, projectId: string): string | null => inputs.projects.get(projectId)?.stages.at(-1)?.value ?? null;
/** Whether nobody can be said to rely on the system: a stage is given, and it is not "deployed". Else the refusal's cause. */
const relied = (stage: string | null): 'in_use' | 'no_stage' | null => (stage === 'deployed' ? 'in_use' : stage === null ? 'no_stage' : null);

type Chosen = { item: ItemWithState; answer: ItemAnswer };

/**
 * The items a request names, under the locks: all on one finding of the project, none over, and each with the answer the person saw still
 * the latest. An item that is not there is not found, whichever organisation or project it belongs to.
 */
async function lockItems(tx: TenantTx, projectId: string, seen: readonly ItemSeen[], alsoAreas: (questionIds: readonly string[]) => readonly string[]): Promise<{ inputs: ItemInputs; chosen: Chosen[]; findingId: string }> {
  const rows = await tx.findingLine.findMany({
    where: { id: { in: seen.map((s) => s.itemId) }, projectId, type: { not: null } }, select: { questionId: true, stage: true, areaFindingId: true, areaFinding: { select: { riskArea: true } } },
  });
  if (rows.length !== seen.length) throw new NotFoundError();
  const [{ areaFindingId: findingId, stage }] = rows;
  if (rows.some((r) => r.areaFindingId !== findingId)) throw new ValidationFailed([{ field: 'items', message: M.items }]);
  const areas = new Set([...rows.map((r) => r.areaFinding.riskArea as string), ...alsoAreas(rows.map((r) => r.questionId))]);
  for (const a of [...areas].sort()) await lockArea(tx, projectId, stage as Stage, a);
  await lockFinding(tx, findingId);
  const inputs = await readItemInputs(tx, { findingIds: [findingId] });
  const byId = new Map(itemsWithStates(inputs, new Date()).map((i) => [i.id, i]));
  const chosen = seen.map((s): Chosen => {
    const item = byId.get(s.itemId);
    if (item === undefined) throw new NotFoundError();
    const answer = lastAnswerOf(inputs, item.questionId);
    if (answer === undefined) throw new Error(`item decisions: item ${item.id} has no answer`);
    // The answer first: a person who has not seen it cannot know what became of the item either.
    if (answer.number !== s.answerNumber) {
      throw new AppError(409, 'answer_moved', DECISION_REFUSALS.answerMoved, { current: { questionId: item.questionId, answerNumber: answer.number } satisfies AnswerMovedConflict });
    }
    if (isOver(item.state.state)) {
      throw new AppError(409, 'item_over', DECISION_REFUSALS.itemOver, { current: { itemId: item.id, state: item.state.state } satisfies ItemOverConflict });
    }
    return { item, answer };
  });
  return { inputs, chosen, findingId };
}

const targetOf = ({ item, answer }: Chosen): Target => ({ projectId: item.projectId, stage: item.stage, questionId: item.questionId, itemId: item.id, answerVersionId: answer.id });

/** One row for each item. The first carries the request's id, the others ids derived from it, so a repeat finds all of them. */
async function insertForEach(tx: TenantTx, ctx: OrgContext, actor: Actor, chosen: readonly Chosen[], d: Details, request: Request): Promise<ItemDecisionView[]> {
  const role = d.decidedBy === undefined ? null : await roleOfDecider(tx, d.decidedBy);
  const rows: DecisionRow[] = [];
  for (const [i, c] of chosen.entries()) rows.push(await insertDecision(tx, ctx, actor, targetOf(c), d, { ...request, requestId: idOfRow(request.requestId, c.item.id, i) }, role));
  return itemDecisionViews(tx, rows);
}
const idOfRow = (requestId: string, itemId: string, i: number): string => (i === 0 ? requestId : derivedRequestId(requestId, `item_decisions:${itemId}`));

/** The rows a repeat of the request answers with, in the order the request named the items. */
async function replayed(tx: TenantTx, requestId: string, items: readonly ItemSeen[]): Promise<ItemDecisionView[]> {
  const ids = items.map((s, i) => idOfRow(requestId, s.itemId, i));
  const rows = new Map((await tx.itemDecision.findMany({ where: { requestId: { in: ids } }, select: { ...DECISION_SELECT, requestId: true } })).map(({ requestId: id, ...r }) => [id, r]));
  return itemDecisionViews(tx, ids.map((id) => {
    const r = rows.get(id);
    if (r === undefined) throw new Error(`item decisions: request ${requestId} is stored without all of its rows`);
    return r;
  }));
}

export function logDecisions(ctx: OrgContext, actor: Actor, decisions: readonly ItemDecisionView[]): void {
  for (const d of decisions) logSecurityEvent('ITEM_DECIDED', 'info', { userId: actor.userId, details: { orgId: ctx.orgId, projectId: d.projectId, decisionId: d.id, itemId: d.itemId, findingId: d.findingId, kind: d.kind } });
}

const TYPES: Readonly<Record<'accepted' | 'not_examining', readonly ItemType[]>> = { accepted: ['concern', 'not_in_place', 'general'], not_examining: ['unknown'] };

/** `POST .../item-decisions`: what an owner or admin decides about open items of one finding, or about a question that cannot be established. */
export async function recordItemDecision(ctx: OrgContext, actor: Actor, a: ItemDecisionRequest & { projectId: string }, digest: string): Promise<WriteOutcome<ItemDecisionView[]>> {
  assertCan(ctx, 'risk:accept');
  const { projectId } = a;
  const req = parseItemDecision(a);
  const request = { requestId: req.requestId, digest };
  // Read only when the outcome is a write, not a repeat.
  let raised: RaisedItem[] = [];
  const out = await idempotentWrite<ItemDecisionView[]>(ctx, {
    table: 'item_decisions', requestId: req.requestId, digest, actorUserId: actor.userId,
    replay: (tx) => replayed(tx, req.requestId, req.kind === 'cannot_establish' || req.items === undefined ? [{ itemId: '', answerNumber: 0 }] : req.items),
    write: async (tx) => {
      raised = [];
      await assertProjectWritable(tx, projectId);
      const views = await decided(tx);
      // Last, so that what is not this project's was refused as such; the transaction takes the rows back.
      assertTypedFindings();
      return views;
    },
  });
  if (!out.replayed) logDecisions(ctx, actor, out.value);
  if (!out.replayed) logRaised(ctx, actor, projectId, raised);
  return out;

  async function decided(tx: TenantTx): Promise<ItemDecisionView[]> {
    const today = eatDate(new Date());
    if (req.kind === 'cannot_establish') return [await recordLimit(tx, ctx, actor, projectId, req, today, request)];
    if (req.items === undefined) return [await acceptFinding(tx, ctx, actor, projectId, req, today, request)];
    const areaOf = (ids: readonly string[]) => (req.kind === 'no_longer_applies' ? ids.flatMap((id) => runningContent().questions.get(id)?.primaryArea ?? []) : []);
    const { inputs, chosen } = await lockItems(tx, projectId, req.items, areaOf);
    if (req.kind !== 'no_longer_applies' && chosen.some((c) => !TYPES[req.kind].includes(c.item.type))) throw new ValidationFailed([{ field: 'kind', message: DECISION_REFUSALS.kindNotForItem }]);
    const reliedOn = relied(stageNow(inputs, projectId));
    const { decidedBy } = req;
    switch (req.kind) {
      case 'accepted': {
        await checkAcceptance(tx, projectId, req, reliedOn, today);
        return insertForEach(tx, ctx, actor, chosen, acceptanceDetails(req), request);
      }
      case 'not_examining': {
        if (reliedOn !== null) throw new ValidationFailed([{ field: 'kind', message: reliedOn === 'in_use' ? M.notExaminingInUse : M.notExaminingNoStage }]);
        checkDays({ decidedOn: null, lastDay: req.lastDay }, today);
        const { reason, goOnWithout, bringBack } = req;
        return insertForEach(tx, ctx, actor, chosen, { kind: 'not_examining', lastDay: req.lastDay, decidedBy, texts: { reason, goOnWithout, bringBack } }, request);
      }
      case 'no_longer_applies': {
        const views = await insertForEach(tx, ctx, actor, chosen, { kind: 'no_longer_applies', code: req.code, decidedBy, texts: { reason: req.reason } }, request);
        // The problem is gone, and the question was still never examined to the end.
        for (const c of chosen) {
          const r = await raiseAfterEnding(tx, ctx, c.item, actor.userId, request, new Date());
          if (r !== null) raised.push(r);
        }
        return views;
      }
    }
  }
}

type AcceptRequest = Extract<ItemDecisionRequest, { kind: 'accepted' }>;
/** What an acceptance needs of the project, whether it is of items or of a whole finding. */
async function checkAcceptance(tx: TenantTx, projectId: string, req: AcceptRequest, reliedOn: ReturnType<typeof relied>, today: CalendarDate): Promise<void> {
  if (req.bearer === 'project' && reliedOn !== null) throw new ValidationFailed([{ field: 'bearer', message: reliedOn === 'in_use' ? M.bearerInUse : M.bearerNoStage }]);
  checkDays(req, today);
  await assertEvidenceLinkable(tx, projectId, req.evidenceId);
}
const acceptanceDetails = ({ bearer, lastDay, decidedOn, evidenceId, decidedBy, reason, inCharge, onBehalfOf, reference }: AcceptRequest): Details =>
  ({ kind: 'accepted', bearer, lastDay, decidedOn, evidenceId, decidedBy, texts: { reason, inCharge, onBehalfOf, reference } });

/** The finding of the project with what its state rests on, under its locks; the area it names where it is an area finding. */
async function lockWholeFinding(tx: TenantTx, projectId: string, findingId: string): Promise<{ record: FindingRecord; areaId: string | null }> {
  const areaId = await lockAreasOfOldFinding(tx, projectId, findingId);
  await lockFinding(tx, findingId);
  const [record] = await loadRecords(tx, { id: findingId, projectId });
  if (record === undefined) throw new NotFoundError();
  return { record, areaId };
}
const wholeTarget = async (tx: TenantTx, { finding: f }: FindingRecord): Promise<Target> =>
  ({ projectId: f.projectId, stage: f.stage, questionId: null, itemId: null, answerVersionId: null, finding: { id: f.id, seq: await nextFindingSeq(tx, f.id) } });

/**
 * Accepts a finding from before findings had types, or one raised by hand, as a whole and until a last day: one that is open, and one that is
 * accepted already, whose acceptance this one replaces. Its actions go on, because the acceptance ends. Not while it holds a question with a rule
 * behind it that is not settled, however old the finding is. Where the personal data answer only switches such a question off, the acceptance
 * does not cover it: it gets an item of its own when that answer changes (`raiseSwitchedOn`).
 */
async function acceptFinding(tx: TenantTx, ctx: OrgContext, actor: Actor, projectId: string, req: AcceptRequest & { findingId: string }, today: CalendarDate, request: Request): Promise<ItemDecisionView> {
  const { record, areaId } = await lockWholeFinding(tx, projectId, req.findingId);
  const { finding } = record;
  refuseOnItems(finding);
  if (record.old.allMoved) throw new AppError(409, 'finding_moved', FINDINGS_COPY.failures.moved, { current: { to: record.old.movedTo } satisfies FindingMovedConflict });
  if (record.state !== 'open' && record.state !== 'accepted' && record.state !== 'closed_accepted_risk') throw new ConflictError('finding_not_open', await closedConflict(tx, record));
  if (areaId !== null && record.state === 'open') await assertNoEarlierFindingOpen(tx, projectId, finding.stage as Stage, areaId);
  const running = runningContent();
  const lines = (await lineStates(tx, projectId, [{ ...finding, source: parseFindingSource(finding.source) }])).get(finding.id) ?? [];
  const rules = lines.flatMap((l) => (l.status === 'short' ? running.questions.get(l.questionId)?.ruleBehind ?? [] : []));
  if (rules.length > 0) throw new ValidationFailed([{ field: 'findingId', message: rules.includes('no_exception') ? M.ruleWithoutException : M.ruleBehind }]);
  const stage = await tx.projectFact.findFirst({ where: { projectId, fact: 'development_stage' }, select: { value: true }, orderBy: { number: 'desc' } });
  await checkAcceptance(tx, projectId, req, relied(stage?.value ?? null), today);
  const row = await insertDecision(tx, ctx, actor, await wholeTarget(tx, record), acceptanceDetails(req), request, await roleOfDecider(tx, req.decidedBy));
  return (await itemDecisionViews(tx, [row]))[0];
}

/**
 * The record that the question cannot be found out, while it stands (`standingLimit`), and whether an answer given now would end it. `inputs`
 * holds the question's answers.
 */
export async function limitOf(tx: TenantTx, inputs: ItemInputs, at: { projectId: string; questionId: string }): Promise<{ row: DecisionRow; endsWith: (a: Pick<RuleAnswer, 'status' | 'result' | 'kind'>) => boolean } | undefined> {
  const rows = await tx.itemDecision.findMany({ where: { ...at, itemId: null }, select: DECISION_SELECT, orderBy: { number: 'asc' } });
  const own = inputs.answers.filter((a) => a.projectId === at.projectId && a.questionId === at.questionId);
  const records = rows.map((r) => ({ id: r.id, kind: r.kind as ItemDecisionKind, answerSeen: r.answerVersion?.versionNumber ?? 0, endsDecision: r.endsDecisionId }));
  const id = standingLimit(records, own)?.id;
  const row = rows.find((r) => r.id === id);
  return row === undefined ? undefined : { row, endsWith: (a) => standingLimit(records, [...own, { ...a, number: (own.at(-1)?.number ?? 0) + 1 }]) === undefined };
}

/** A question whose answer cannot be found out: it changes no state and is printed as a limit. */
async function recordLimit(tx: TenantTx, ctx: OrgContext, actor: Actor, projectId: string, req: Extract<ItemDecisionRequest, { kind: 'cannot_establish' }>, today: CalendarDate, request: Request): Promise<ItemDecisionView> {
  const content = runningContent();
  const q = content.questions.get(req.questionId);
  if (q === undefined || q.type === 'gate') throw new ValidationFailed([{ field: 'questionId', message: M.notAsked }]);
  if (q.primaryArea !== undefined) await lockArea(tx, projectId, q.stage, q.primaryArea);
  const inputs = await readItemInputs(tx, { projectIds: [projectId], questionIds: [q.id] });
  const project = inputs.projects.get(projectId);
  if (project === undefined) throw new NotFoundError();
  if (!questionApplies(content, q.id, project.scope)) throw new ValidationFailed([{ field: 'questionId', message: QUESTION_DOES_NOT_APPLY }]);
  const answer = lastAnswerOf(inputs, q.id);
  if ((answer?.number ?? null) !== req.answerNumber) {
    throw new AppError(409, 'answer_moved', DECISION_REFUSALS.answerMoved, { current: { questionId: q.id, answerNumber: answer?.number ?? 0 } satisfies AnswerMovedConflict });
  }
  if (((await limitOf(tx, inputs, { projectId, questionId: q.id }))?.row.id ?? null) !== req.replaces) throw new AppError(409, 'decision_not_standing', DECISION_REFUSALS.notStanding);
  if (req.lookAgainOn < today) throw new ValidationFailed([{ field: 'lookAgainOn', message: M.lookAgainPast }]);
  if (req.goOn === null && stageNow(inputs, projectId) === 'deployed') throw new ValidationFailed([{ field: 'goOn', message: M.goOn }]);
  const role = await roleOfDecider(tx, req.decidedBy);
  const row = await insertDecision(tx, ctx, actor, { projectId, stage: q.stage, questionId: q.id, itemId: null, answerVersionId: answer?.id ?? null },
    { kind: 'cannot_establish', lookAgainOn: req.lookAgainOn, goOn: req.goOn, decidedBy: req.decidedBy, texts: { reason: req.reason, leavesOpen: req.leavesOpen } }, request, role);
  return (await itemDecisionViews(tx, [row]))[0];
}

const exceptionDetails = (x: ExceptionBoxes): Details => ({
  kind: 'exception', covers: x.covers, decidedOn: x.decidedOn, lastDay: x.lastDay, evidenceId: x.evidenceId, texts: { body: x.body, coverage: x.coverage, reference: x.reference },
});

/** `POST .../exceptions`: an exception that a body with the authority granted, recorded by whoever may answer the question. */
export async function recordException(ctx: OrgContext, actor: Actor, a: ExceptionRequest & { projectId: string }, digest: string): Promise<WriteOutcome<ItemDecisionView[]>> {
  assertCan(ctx, 'decision:write');
  const { projectId } = a;
  const req = parseException(a);
  const out = await idempotentWrite<ItemDecisionView[]>(ctx, {
    table: 'item_decisions', requestId: req.requestId, digest, actorUserId: actor.userId, replay: (tx) => replayed(tx, req.requestId, req.items),
    write: async (tx) => {
      await assertProjectWritable(tx, projectId);
      const { chosen } = await lockItems(tx, projectId, req.items, () => []);
      if (chosen.some((c) => c.item.ruleBehind !== 'exception')) throw new ValidationFailed([{ field: 'kind', message: DECISION_REFUSALS.kindNotForItem }]);
      checkDays(req, eatDate(new Date()), M.grantedOnLater);
      await assertEvidenceLinkable(tx, projectId, req.evidenceId);
      assertTypedFindings();
      return insertForEach(tx, ctx, actor, chosen, exceptionDetails(req), { requestId: req.requestId, digest });
    },
  });
  if (!out.replayed) logDecisions(ctx, actor, out.value);
  return out;
}

/** `POST .../item-decisions/[decisionId]/end`: an owner or admin ends a decision that still stands, an exception included. */
export async function endItemDecision(ctx: OrgContext, actor: Actor, a: EndDecisionRequest & { projectId: string; decisionId: string }, digest: string): Promise<WriteOutcome<ItemDecisionView>> {
  assertCan(ctx, 'risk:accept');
  const { projectId, decisionId } = a;
  const req = parseEndDecision(a);
  const viewById = async (tx: TenantTx, id: string) => (await itemDecisionViews(tx, [await tx.itemDecision.findUniqueOrThrow({ where: { id }, select: DECISION_SELECT })]))[0];
  const out = await idempotentWrite<ItemDecisionView>(ctx, {
    table: 'item_decisions', requestId: req.requestId, digest, actorUserId: actor.userId, replay: viewById,
    write: async (tx) => {
      await assertProjectWritable(tx, projectId);
      const d = await tx.itemDecision.findFirst({
        where: { id: decisionId, projectId, kind: { notIn: ['ended', 'no_longer_applies'] } },
        select: { itemId: true, findingId: true, stage: true, questionId: true, item: { select: { areaFindingId: true, areaFinding: { select: { riskArea: true } } } } },
      });
      if (d === null) throw new NotFoundError();
      const details: Details = { kind: 'ended', code: 'by_hand', endsDecisionId: decisionId, texts: { reason: req.reason } };
      const request = { requestId: req.requestId, digest };
      if (d.findingId !== null) {
        const { record } = await lockWholeFinding(tx, projectId, d.findingId);
        const last = record.old.acceptances.at(-1);
        const stands = record.state === 'accepted' || (record.state !== 'withdrawn' && last?.waits === true && last.findingSeq > reopenedAt(record));
        if (!stands || last?.id !== decisionId) throw new AppError(409, 'decision_not_standing', DECISION_REFUSALS.notStanding);
        return viewById(tx, (await insertDecision(tx, ctx, actor, await wholeTarget(tx, record), details, request)).id);
      }
      // item_decisions_target_check: what is about neither a finding nor an item names its question, and so does what is about an item.
      if (d.questionId === null) throw new Error(`item decisions: decision ${decisionId} names no question`);
      if (d.item === null) {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`decisions:${projectId}:${d.questionId}`}, 0))`;
        const at = { projectId, questionId: d.questionId };
        const inputs = await readItemInputs(tx, { projectIds: [projectId], questionIds: [d.questionId] });
        if ((await limitOf(tx, inputs, at))?.row.id !== decisionId) throw new AppError(409, 'decision_not_standing', DECISION_REFUSALS.notStanding);
        return viewById(tx, (await insertDecision(tx, ctx, actor, { projectId, stage: d.stage, questionId: d.questionId, itemId: null, answerVersionId: null }, details, request)).id);
      }
      await lockArea(tx, projectId, d.stage as Stage, d.item.areaFinding.riskArea as string);
      await lockFinding(tx, d.item.areaFindingId);
      const inputs = await readItemInputs(tx, { findingIds: [d.item.areaFindingId] });
      const item = itemsWithStates(inputs, new Date()).find((i) => i.id === d.itemId);
      if (item === undefined) throw new NotFoundError();
      // Only what still counts can be ended: one that was replaced, or that an answer, a day or first use ended, has ended.
      // One that only waits for the project's stage would count again, so it can be ended too.
      const waits = item.state.after?.how === 'no_stage' ? item.state.after.decision : undefined;
      if (![item.state.by?.decision, item.state.beside?.decision, waits].includes(decisionId)) throw new AppError(409, 'decision_not_standing', DECISION_REFUSALS.notStanding);
      const answer = lastAnswerOf(inputs, d.questionId);
      if (answer === undefined) throw new Error(`item decisions: item ${item.id} has no answer`);
      const row = await insertDecision(tx, ctx, actor, targetOf({ item, answer }), details, request);
      return viewById(tx, row.id);
    },
  });
  if (!out.replayed) logDecisions(ctx, actor, [out.value]);
  return out;
}

/** What the save of an answer says about decisions: an exception given with it, and the reply about one that still stands. */
export type WithAnswer = { exception?: ExceptionBoxes; standing?: { decisionId: string; reply: 'yes' | 'no' | 'not_sure' } };

/** The checks of an exception that comes with an answer, before anything is stored. */
export async function checkExceptionOfAnswer(tx: TenantTx, projectId: string, x: ExceptionBoxes, evidenceIds: readonly string[]): Promise<void> {
  // The letter stands among the records of the answer, where a reader of the answer looks for it.
  if (x.evidenceId !== null && !evidenceIds.includes(x.evidenceId)) throw new ValidationFailed([{ field: 'exception.evidenceId', message: M.letterNotLinked }]);
  checkDays(x, eatDate(new Date()), M.grantedOnLater, 'exception.');
  await assertEvidenceLinkable(tx, projectId, x.evidenceId, 'exception.evidenceId');
}

/**
 * What an answer has to say about a decision that still stands under it, or null: whether a problem that was accepted has grown, or whether an
 * exception covers everything that is still missing. `onList`: the question's items that are not over, as they stand with that answer.
 */
export function askedAbout(answer: RuleAnswer, onList: readonly ItemWithState[]): { item: ItemWithState; asks: 'worse' | 'covers'; decisionId: string } | null {
  const worse = raisedType(answer) === 'concern' ? onList.find((i) => i.type === 'concern' && i.state.state === 'accepted') : undefined;
  const item = worse ?? (answer.status === 'partly' || answer.status === 'not_yet' ? onList.find((i) => i.state.state === 'exception') : undefined);
  if (item === undefined) return null;
  const decisionId = item.state.by?.decision;
  if (decisionId === undefined) throw new Error(`item decisions: the state of item ${item.id} rests on no decision`);
  return { item, asks: worse !== undefined ? 'worse' : 'covers', decisionId };
}

/** Whether the question's latest answer has to say something about a decision that stands under it now. */
export async function asksAboutDecision(tx: TenantTx, projectId: string, questionId: string): Promise<boolean> {
  const inputs = await readItemInputs(tx, { projectIds: [projectId], questionIds: [questionId] });
  const latest = inputs.answers.at(-1);
  return latest !== undefined && askedAbout(latest, itemsWithStates(inputs, new Date()).filter((i) => !isOver(i.state.state))) !== null;
}

/**
 * After an answer and its item are stored: records the exception that came with the answer, or asks about the decision that still stands
 * under it. An accepted problem that the answer found again may have grown, and what is missing may be more than an exception covers; the
 * answer alone cannot say. The person's reply ends the decision, or leaves it. In the save's transaction, which holds the area's key.
 */
export async function decideWithAnswer(tx: TenantTx, ctx: OrgContext, actor: Actor, version: { id: string; projectId: string; questionId: string; versionNumber: number }, w: WithAnswer, request: Request): Promise<ItemDecisionView[]> {
  const inputs = await readItemInputs(tx, { projectIds: [version.projectId], questionIds: [version.questionId] });
  const answer = inputs.answers.find((a) => a.id === version.id);
  if (answer === undefined) throw new Error(`item decisions: answer ${version.id} was not read back`);
  const onList = itemsWithStates(inputs, new Date()).filter((i) => !isOver(i.state.state));
  const derived = (scope: string) => ({ digest: request.digest, requestId: derivedRequestId(request.requestId, `item_decisions:${scope}`) });
  if (w.exception !== undefined) {
    const item = onList.find((i) => i.type === 'required' && i.ruleBehind === 'exception');
    // The rule that stood behind the question when its item was raised allowed no exception. The item keeps that rule, whatever a later version says.
    if (item === undefined && onList.some((i) => i.type === 'required')) throw new ValidationFailed([{ field: 'exception', message: DECISION_REFUSALS.kindNotForItem }]);
    // `raiseItem` raises one for every other answer with an exception, whatever was accepted before.
    if (item === undefined) throw new Error(`item decisions: answer ${version.id} has an exception and no open item`);
    return itemDecisionViews(tx, [await insertDecision(tx, ctx, actor, targetOf({ item, answer }), exceptionDetails(w.exception), derived('exception'))]);
  }
  const asked = askedAbout(answer, onList);
  if (asked === null) return [];
  const { item, asks, decisionId } = asked;
  if (w.standing === undefined) throw new ValidationFailed([{ field: 'standing', message: asks === 'worse' ? M.standingWorse : M.standingCovers }]);
  if (w.standing.decisionId !== decisionId) throw new ValidationFailed([{ field: 'standing', message: M.standingMoved }]);
  if (w.standing.reply === (asks === 'worse' ? 'no' : 'yes')) return [];
  return itemDecisionViews(tx, [await insertDecision(tx, ctx, actor, targetOf({ item, answer }),
    { kind: 'ended', code: asks === 'worse' ? 'worse' : 'not_all', endsDecisionId: decisionId, texts: {} }, derived('standing'))]);
}
