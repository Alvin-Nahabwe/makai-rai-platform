import { randomUUID } from 'node:crypto';
import type { DevelopmentStage, OrgRole } from '@prisma/client';
import type { ExceptionBoxes, ExceptionRequest, ItemDecisionRequest, SaveDecisionRequest } from '@/types/api';
import type { AnswerKey } from '@/types/content';
import { runningContent } from '@/lib/content/loader';
import { partsFor } from '@/lib/decision/parts';
import { saveDecision, withdrawDecision } from '@/lib/data/decisions';
import { endItemDecision, recordException, recordItemDecision } from '@/lib/data/itemDecisions';
import { requestDigest } from '@/lib/data/idempotency';
import { itemsWithStates, readItemInputs, type ItemWithState } from '@/lib/data/items';
import { withOrg } from '@/lib/data/tenant';
import { testDb } from './db';
import { ctxFor, type OrgFixture } from './recordFixture';

/** Answers saved as the pages save them, for the tests of open items: the base is the question's version now, and the boxes are sent whole. */
export type Answer = { status: AnswerKey | 'withdrawn'; result?: string | null; waived?: boolean };
/** `extra` goes into the request as it is: an exception, a reply about a standing decision. */
export type AnswerOptions = { by?: OrgRole; base?: number | null; reason?: string; extra?: Partial<SaveDecisionRequest> };

const actorOf = (fx: OrgFixture, role: OrgRole) => ({ userId: fx.members[role].userId, role });
export const versionsOf = (projectId: string, questionId: string): Promise<number> => testDb.decisionVersion.count({ where: { projectId, questionId } });

/** An exception that covers everything and has no last day. */
export const BOXES: ExceptionBoxes = { body: 'Research ethics committee', coverage: 'The clinic records of 2024', covers: 'all', reference: 'REC-114', decidedOn: '2026-12-01', lastDay: null, noLastDay: true, evidenceId: null };

type Kind = ItemDecisionRequest['kind'] | 'exception';
type DecideOptions = { by?: OrgRole; answerNumber?: number; items?: string[] } & Record<string, unknown>;
/** Records a decision on the question's item that is on the list (or on `items`), as the pages do: with the question's version now, each kind filled in fully. */
export async function decide(fx: OrgFixture, projectId: string, questionId: string, kind: Kind, o: DecideOptions = {}) {
  const { by, answerNumber, items: ids, ...more } = o;
  const role = by ?? 'owner';
  const number = answerNumber ?? await versionsOf(projectId, questionId);
  const over = ['earlier', 'settled', 'ended', 'withdrawn'];
  const items = (ids ?? (await itemsOf(fx, projectId)).filter((i) => i.questionId === questionId && !over.includes(i.state.state)).map((i) => i.id)).map((itemId) => ({ itemId, answerNumber: number }));
  const [ctx, actor] = [ctxFor(fx, role), actorOf(fx, role)];
  if (kind === 'exception') {
    const b: ExceptionRequest = { requestId: randomUUID(), items, ...BOXES, ...more };
    return recordException(ctx, actor, { ...b, projectId }, requestDigest(b));
  }
  const own = {
    accepted: { items, bearer: 'other_people', lastDay: '2099-06-30', inCharge: 'Head of the clinic', onBehalfOf: 'The patients of the clinic', decidedOn: '2026-12-01', reference: 'Minute 7', evidenceId: null },
    not_examining: { items, goOnWithout: 'The pilot in one clinic', bringBack: 'A second clinic joins', lastDay: null },
    no_longer_applies: { items, code: 'not_done_any_more' },
    cannot_establish: { questionId, answerNumber: number === 0 ? null : number, leavesOpen: 'How the data was labelled in 2019', lookAgainOn: '2099-01-31', goOn: null, replaces: null },
  }[kind];
  const b = { requestId: randomUUID(), kind, reason: 'The reason.', decidedBy: { kind: 'member', userId: fx.members[role].userId }, ...own, ...more } as ItemDecisionRequest;
  return recordItemDecision(ctx, actor, { ...b, projectId }, requestDigest(b));
}

/** Accepts a finding from before findings had types, or one raised by hand, as an owner. `more` replaces fields of the request. */
export async function decideOnFinding(fx: OrgFixture, projectId: string, findingId: string, o: { by?: OrgRole } & Record<string, unknown> = {}) {
  const { by, ...more } = o;
  const role = by ?? 'owner';
  const b = {
    requestId: randomUUID(), kind: 'accepted', findingId, reason: 'The reason.', decidedBy: { kind: 'member', userId: fx.members[role].userId }, bearer: 'other_people', lastDay: '2099-06-30',
    inCharge: 'Head of the clinic', onBehalfOf: 'The patients of the clinic', decidedOn: '2026-12-01', reference: 'Minute 7', evidenceId: null, ...more,
  } as unknown as ItemDecisionRequest;
  return recordItemDecision(ctxFor(fx, role), actorOf(fx, role), { ...b, projectId }, requestDigest(JSON.parse(JSON.stringify(b))));
}

/** Ends a decision by hand. */
export async function end(fx: OrgFixture, projectId: string, decisionId: string, by: OrgRole = 'owner') {
  const b = { requestId: randomUUID(), reason: 'It ends.' };
  return endItemDecision(ctxFor(fx, by), actorOf(fx, by), { ...b, projectId, decisionId }, requestDigest(b));
}

/** What the project's form says the stage is; the database keeps each change as a fact. */
export async function stageIs(fx: OrgFixture, projectId: string, developmentStage: DevelopmentStage | null): Promise<void> {
  const at = { orgId: fx.org.id, projectId };
  await testDb.projectMetadata.upsert({ where: { orgId_projectId: at }, create: { ...at, developmentStage }, update: { developmentStage } });
}

/** What the project's form says on use. */
export async function statesUse(fx: OrgFixture, projectId: string, useOfSystem: 'yes' | 'nobody' | 'undecided' | null): Promise<void> {
  const at = { orgId: fx.org.id, projectId };
  await testDb.projectMetadata.upsert({ where: { orgId_projectId: at }, create: { ...at, useOfSystem }, update: { useOfSystem } });
}

export async function answer(fx: OrgFixture, projectId: string, questionId: string, a: Answer, o: AnswerOptions = {}) {
  const role = o.by ?? 'owner';
  const count = await versionsOf(projectId, questionId);
  const base = o.base === undefined ? (count === 0 ? null : count) : o.base;
  const q = runningContent().questions.get(questionId)!;
  if (a.status === 'withdrawn') {
    const w = { requestId: randomUUID(), stage: q.stage, questionId, baseVersionNumber: base!, withdrawalCode: 'entered_in_error' as const, reason: 'Entered by mistake.' };
    return withdrawDecision(ctxFor(fx, role), actorOf(fx, role), { ...w, projectId }, requestDigest(w));
  }
  const asks = partsFor(q, a.status, {}).length > 0;
  const b: SaveDecisionRequest = {
    requestId: randomUUID(), stage: q.stage, questionId, baseVersionNumber: base, status: a.status, scopeAnswer: null, optionsInPlace: [],
    reasonCode: a.status === 'not_yet' && a.waived !== true ? 'ny_planned_later' : a.status === 'not_applicable' ? 'na_not_this_kind_of_system' : null,
    // A save that repeats the current answer in every field is refused, so each has words of its own.
    reason: o.reason ?? `Answer ${count + 1}.`, decidedBy: { kind: 'member', userId: fx.members[role].userId }, declaredDate: '2026-12-20', evidenceIds: [],
    ...(asks && { parts: { codes: a.result == null ? {} : { result: a.result }, texts: {} } }),
    ...(a.waived === true && { waived: true as const, exception: BOXES }), ...o.extra,
  };
  // As JSON carries it: a key that a test takes out is not sent.
  for (const k of Object.keys(b) as (keyof SaveDecisionRequest)[]) if (b[k] === undefined) delete b[k];
  return saveDecision(ctxFor(fx, role), actorOf(fx, role), { ...b, projectId }, requestDigest(b));
}

/** The answer to the personal data question. */
export async function gate(fx: OrgFixture, projectId: string, scopeAnswer: 'yes' | 'no', by: OrgRole = 'owner') {
  const id = 'Q-PP-GATE-SENSITIVE';
  const count = await versionsOf(projectId, id);
  const b: SaveDecisionRequest = {
    requestId: randomUUID(), stage: 'pre-processing', questionId: id, baseVersionNumber: count === 0 ? null : count, status: null, scopeAnswer, optionsInPlace: [],
    reasonCode: null, reason: `Personal data: ${scopeAnswer}, ${count}.`, decidedBy: { kind: 'member', userId: fx.members[by].userId }, declaredDate: '2026-12-20', evidenceIds: [],
  };
  return saveDecision(ctxFor(fx, by), actorOf(fx, by), { ...b, projectId }, requestDigest(b));
}

/** The project's open items with their states, through the application's one reader. */
export const itemsOf = (fx: OrgFixture, projectId: string, at = new Date()): Promise<ItemWithState[]> =>
  withOrg(ctxFor(fx, 'viewer'), async (tx) => itemsWithStates(await readItemInputs(tx, { projectIds: [projectId] }), at));

/** What a team has on its list: each type of the question's items that is not over, with its state. */
export async function onList(fx: OrgFixture, projectId: string): Promise<Record<string, string>> {
  const over = ['earlier', 'settled', 'ended', 'withdrawn'];
  return Object.fromEntries((await itemsOf(fx, projectId)).filter((i) => !over.includes(i.state.state)).map((i) => [i.type, i.state.state]));
}
