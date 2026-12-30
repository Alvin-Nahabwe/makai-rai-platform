import { acceptanceStands, keptByOldFinding, lockAreasForDecisionSave } from '@/lib/data/areaFindings';
import { AreaLineRefusedError, classifyAreaWriteRefusal } from '@/lib/data/areaLineRefusal';
import { derivedRequestId } from '@/lib/data/idempotency';
import { isSwitchedOff, itemsWithStates, readItemInputs, type ItemAnswer, type ItemInputs, type ItemRow } from '@/lib/data/items';
import type { OrgContext, TenantTx } from '@/lib/data/tenant';
import { loadContent, runningContent } from '@/lib/content/loader';
import { ruleKindOf, usesTypedFindings } from '@/lib/content/typedFindings';
import { isOver, itemRaisedBy, unknownAfterEnding, type ItemStateName, type ItemType, type RuleKind } from '@/lib/findings/itemState';
import { gateQuestionId } from '@/lib/project/applicability';
import { logSecurityEvent } from '@/lib/security-logger';
import type { LoadedContent, LoadedQuestion } from '@/types/content';
import type { Actor, ScopeAnswer, Stage } from '@/types/record';

/** What a saved answer puts on the list of open items (FR-FND-01), under a content version whose findings have types. */
export type RaisedItem = { findingId: string; lineId: string; type: ItemType; createdFinding: boolean };
type Version = { id: string; projectId: string; stage: Stage; questionId: string; versionNumber: number; enteredById: string };
type Request = { requestId: string; digest: string };

/** The states that the question's latest item of each type had before the answer with this number was saved. */
export function statesBefore(inputs: ItemInputs, number: number, at: Date): Partial<Record<ItemType, ItemStateName>> {
  const then = { ...inputs, answers: inputs.answers.filter((a) => a.number < number) };
  // The rows come in the order of their numbers, so the last of a type is the latest one.
  return Object.fromEntries(itemsWithStates(then, at).map((i) => [i.type, i.state.state]));
}

/**
 * The item that the answer `version` raises, or null, in the save's own transaction and after its insert. It holds the key of the question's
 * area (`lockAreasForDecisionSave` took it, with those of the areas where the question already has items), so a decision on an item and a
 * second save wait for this one, and no two findings of one area and type can come about.
 */
export async function raiseItem(tx: TenantTx, ctx: OrgContext, version: Version, request: Request, content: LoadedContent, at: Date, withException = false): Promise<RaisedItem | null> {
  const q = content.questions.get(version.questionId);
  // The save checked the question against this content.
  if (q === undefined) throw new Error(`items: question ${version.questionId} is not in content ${content.semver}`);
  if (q.type === 'gate' || q.findingSentences === undefined) return null;
  if (q.primaryArea === undefined) throw new Error(`items: question ${q.id} has no primary area in content ${content.semver}`);
  const inputs = await readItemInputs(tx, { projectIds: [version.projectId], questionIds: [version.questionId] });
  const own = inputs.answers.find((a) => a.number === version.versionNumber);
  if (own === undefined) throw new Error(`items: answer ${version.id} was not read back`);
  const type = itemRaisedBy(own, statesBefore(inputs, own.number, at));
  if (type === null) return null;
  // Until the question has an item, an acceptance from before findings had types stands against an answer that is no worse. A problem that
  // was found, and a "Yes" that says too little, are news whatever was accepted; and an exception that comes with the answer needs an item to
  // stand on, which it then keeps from being open.
  if (inputs.items.length === 0 && !withException && type !== 'concern' && own.status !== 'done' && await acceptanceStands(tx, { ...version, status: own.status }) !== null) return null;
  return insertItem(tx, ctx, { ...version, type, area: q.primaryArea, kind: ruleKindOf(q), ruleBehind: q.ruleBehind ?? null, due: q.due ?? null }, inputs, own, request);
}

/**
 * After a person said that the problem `ended` no longer applies: the `unknown` item that its question's last answer still stands for, or
 * null. The examination was never finished, so the question goes on. The caller holds the keys of the problem's area and of the question's
 * area in running content, and has stored the decision that ended the problem.
 */
export async function raiseAfterEnding(tx: TenantTx, ctx: OrgContext, ended: Pick<ItemRow, 'projectId' | 'stage' | 'questionId' | 'type' | 'findingId'>, enteredById: string, request: Request, at: Date): Promise<RaisedItem | null> {
  if (ended.type !== 'concern') return null;
  const { projectId, stage, questionId } = ended;
  const inputs = await readItemInputs(tx, { projectIds: [projectId], questionIds: [questionId] });
  const last = inputs.answers.at(-1);
  if (last === undefined || !unknownAfterEnding(inputs.answers)) return null;
  if (itemsWithStates(inputs, at).some((i) => i.type === 'unknown' && !isOver(i.state.state))) return null;
  // The question as it stood when it was answered, and the area where a save would put it now.
  const answered = loadContent(last.semver);
  const running = runningContent();
  const q = (usesTypedFindings(answered) ? answered : running).questions.get(questionId);
  const area = running.questions.get(questionId)?.primaryArea ?? (await tx.finding.findUniqueOrThrow({ where: { id: ended.findingId }, select: { riskArea: true } })).riskArea;
  if (area === null) throw new Error(`items: finding ${ended.findingId} has no area`);
  return insertItem(tx, ctx, { id: last.id, projectId, stage, questionId, versionNumber: last.number, enteredById, type: 'unknown', area, kind: 'examination', ruleBehind: null, due: q?.due ?? null }, inputs, last, request);
}

/**
 * The items that the current answers to `questionIds` raise, for questions of a finding from before findings had types that no longer keeps
 * them on the list: a done action closed it while an answer still says that something is missing, or it was closed or accepted while the
 * question was switched off (`raiseSwitchedOn`). The kind, the rule and the due point are those of the question as it runs, unless the answer was
 * given under content with types. The caller holds the keys of `lockAreasOfOldFinding`. Nothing under running content without types.
 */
export async function raiseFromOldFinding(tx: TenantTx, ctx: OrgContext, finding: { projectId: string; stage: Stage }, questionIds: readonly string[], enteredById: string, request: Request, at: Date): Promise<RaisedItem[]> {
  const running = runningContent();
  if (!usesTypedFindings(running) || questionIds.length === 0) return [];
  const { projectId, stage } = finding;
  const all = await readItemInputs(tx, { projectIds: [projectId], questionIds });
  const raised: RaisedItem[] = [];
  for (const questionId of questionIds) {
    const of = <T extends { questionId: string }>(rows: readonly T[]) => rows.filter((r) => r.questionId === questionId);
    const inputs = { ...all, items: of(all.items), answers: of(all.answers), decisions: of(all.decisions) };
    const last = inputs.answers.at(-1);
    if (last === undefined) throw new Error(`items: question ${questionId} of a finding has no answer`);
    const type = itemRaisedBy(last, statesBefore(inputs, last.number + 1, at));
    if (type === null) continue;
    const answered = loadContent(last.semver);
    const now = running.questions.get(questionId);
    // A line of a question that running content does not have reads as withdrawn, and one without an area is the gate, which has none.
    if (now?.primaryArea === undefined) throw new Error(`items: question ${questionId} has no primary area in content ${running.semver}`);
    const q = (usesTypedFindings(answered) ? answered.questions.get(questionId) : undefined) ?? now;
    raised.push(await insertItem(tx, ctx, {
      id: last.id, projectId, stage, questionId, versionNumber: last.number, enteredById, type, area: now.primaryArea, kind: ruleKindOf(q), ruleBehind: q.ruleBehind ?? null, due: q.due ?? null,
    }, inputs, last, request));
  }
  return raised;
}

/**
 * After a save that can switch questions on again, the personal data answer or the project's form: the items of the questions that did not
 * apply `before` and do now (`isSwitchedOff`), and of all of them when a "No" becomes a "Yes": while content without types ran that "No"
 * counted whatever the project's form said, so a finding may have been closed on it. An item that a question already has follows by itself. A question without one is still on its
 * finding from before findings had types, unless that was closed or accepted meanwhile, and then no list would name what its answer says is
 * missing. `before` names what the save changed. The caller holds the keys that `lockAreasForDecisionSave` takes for the personal data question.
 */
export async function raiseSwitchedOn(
  tx: TenantTx, ctx: OrgContext, by: { projectId: string; userId: string }, before: { scope?: ScopeAnswer | null; usesPersonalData?: boolean | null },
  request: Request, content: LoadedContent, at: Date,
): Promise<RaisedItem[]> {
  const { projectId } = by;
  const conditional = [...content.questions.values()].filter((q) => q.condition !== undefined).sort((a, b) => (a.id < b.id ? -1 : 1));
  if (!usesTypedFindings(content) || conditional.length === 0) return [];
  const inputs = await readItemInputs(tx, { projectIds: [projectId], questionIds: conditional.map((q) => q.id) });
  const now = inputs.projects.get(projectId);
  if (now === undefined) throw new Error(`items: project ${projectId} was not read`);
  const raised: RaisedItem[] = [];
  for (const q of conditional) {
    if (isSwitchedOff(content, q.id, now) || (before.scope !== 'no' && !isSwitchedOff(content, q.id, { ...now, ...before }))) continue;
    const last = inputs.answers.findLast((a) => a.questionId === q.id);
    if ((last?.status !== 'partly' && last?.status !== 'not_yet') || inputs.items.some((i) => i.questionId === q.id)) continue;
    if (await keptByOldFinding(tx, projectId, q.id, q.ruleBehind !== undefined)) continue;
    raised.push(...await raiseFromOldFinding(tx, ctx, { projectId, stage: q.stage }, [q.id], by.userId, request, at));
  }
  return raised;
}

/**
 * After a save of the project's form, which holds the project's row alone: the items of the questions that apply again because the form now
 * says that personal data is used, against a "No" to the question about it. `was`: what the form said before.
 */
export async function raiseAfterForm(tx: TenantTx, ctx: OrgContext, by: { projectId: string; userId: string }, was: boolean | null, now: boolean | null, request: Request): Promise<RaisedItem[]> {
  const content = runningContent();
  const gate = gateQuestionId(content);
  if (now !== true || was === true || gate === null || !usesTypedFindings(content)) return [];
  await lockAreasForDecisionSave(tx, by.projectId, (content.questions.get(gate) as LoadedQuestion).stage, gate, null, content);
  return raiseSwitchedOn(tx, ctx, by, { usesPersonalData: was }, request, content, new Date());
}

/** NFR-OBS-01: what a write put on the list, after its transaction committed, never for a repeat; ids only. */
export function logRaised(ctx: OrgContext, actor: Actor, projectId: string, raised: readonly RaisedItem[]): void {
  for (const r of raised) {
    if (r.createdFinding) logSecurityEvent('FINDING_RAISED', 'info', { userId: actor.userId, details: { orgId: ctx.orgId, projectId, findingId: r.findingId, source: 'item' } });
    logSecurityEvent('FINDING_LINE_ADDED', 'info', { userId: actor.userId, details: { orgId: ctx.orgId, projectId, findingId: r.findingId, lineId: r.lineId } });
  }
}

/** The item of type `a.type` on the finding of its area and type, which it brings about when there is none. The caller holds the area's key. */
async function insertItem(
  tx: TenantTx, ctx: OrgContext,
  a: Version & { type: ItemType; area: string; kind: RuleKind; ruleBehind: string | null; due: string | null }, inputs: ItemInputs, raising: ItemAnswer, request: Request,
): Promise<RaisedItem> {
  // A problem has a finding of its own; every other type has one for its area.
  const questionId = a.type === 'concern' ? a.questionId : null;
  const at = { projectId: a.projectId, stage: a.stage, source: 'item', riskArea: a.area, type: a.type, questionId };
  try {
    const existing = await tx.finding.findFirst({ where: at, select: { id: true } });
    const findingId = existing?.id ?? (await tx.finding.create({
      data: { ...at, orgId: ctx.orgId, decisionVersionId: null, title: null, description: null, raisedById: a.enteredById,
        requestId: derivedRequestId(request.requestId, `items:${raising.id}:${a.type}`), requestDigest: request.digest },
      select: { id: true },
    })).id;
    const line = await tx.findingLine.create({
      data: {
        orgId: ctx.orgId, projectId: a.projectId, stage: a.stage, areaFindingId: findingId, questionId: a.questionId, decisionVersionId: raising.id, type: a.type, kind: a.kind,
        ruleBehind: a.type === 'required' ? a.ruleBehind : null, due: a.type === 'concern' || a.type === 'general' ? null : a.due,
        number: 1 + Math.max(0, ...inputs.items.filter((i) => i.type === a.type).map((i) => i.number)),
      },
      select: { id: true },
    });
    return { findingId, lineId: line.id, type: a.type, createdFinding: existing === null };
  } catch (e) {
    const refusal = classifyAreaWriteRefusal(e);
    if (refusal !== null) throw new AreaLineRefusedError(refusal, e);
    throw e;
  }
}

/**
 * Whether "Does not apply" to this question is for an owner or admin to say: a rule stands behind it, or an answer found a problem that is
 * neither settled nor ended. Such an answer takes the item off the list, so nobody may save it without that authority.
 */
export async function needsOwnerToSwitchOff(tx: TenantTx, projectId: string, question: Pick<LoadedQuestion, 'id' | 'ruleBehind'>, at: Date): Promise<boolean> {
  if (question.ruleBehind !== undefined) return true;
  const items = itemsWithStates(await readItemInputs(tx, { projectIds: [projectId], questionIds: [question.id] }), at);
  return items.some((i) => i.type === 'concern' && !isOver(i.state.state));
}
