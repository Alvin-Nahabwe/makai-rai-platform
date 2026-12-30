import { randomUUID } from 'node:crypto';
import type { OrgRole } from '@prisma/client';
import type { SaveDecisionRequest } from '@/types/api';
import type { AnswerKey } from '@/types/content';
import { runningContent } from '@/lib/content/loader';
import { partsFor } from '@/lib/decision/parts';
import { saveDecision, withdrawDecision } from '@/lib/data/decisions';
import { requestDigest } from '@/lib/data/idempotency';
import { itemsWithStates, readItemInputs, type ItemWithState } from '@/lib/data/items';
import { withOrg } from '@/lib/data/tenant';
import { testDb } from './db';
import { ctxFor, type OrgFixture } from './recordFixture';

/** Answers saved as the pages save them, for the tests of open items: the base is the question's version now, and the boxes are sent whole. */
export type Answer = { status: AnswerKey | 'withdrawn'; result?: string | null };
export type AnswerOptions = { by?: OrgRole; base?: number | null; reason?: string };

const actorOf = (fx: OrgFixture, role: OrgRole) => ({ userId: fx.members[role].userId, role });
export const versionsOf = (projectId: string, questionId: string): Promise<number> => testDb.decisionVersion.count({ where: { projectId, questionId } });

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
    reasonCode: a.status === 'not_yet' ? 'ny_planned_later' : a.status === 'not_applicable' ? 'na_not_this_kind_of_system' : null,
    // A save that repeats the current answer in every field is refused, so each has words of its own.
    reason: o.reason ?? `Answer ${count + 1}.`, decidedBy: { kind: 'member', userId: fx.members[role].userId }, declaredDate: '2026-12-20', evidenceIds: [],
    ...(asks && { parts: { codes: a.result == null ? {} : { result: a.result }, texts: {} } }),
  };
  return saveDecision(ctxFor(fx, role), actorOf(fx, role), { ...b, projectId }, requestDigest(b));
}

/** The answer to the personal data question. */
export async function gate(fx: OrgFixture, projectId: string, scopeAnswer: 'yes' | 'no') {
  const id = 'Q-PP-GATE-SENSITIVE';
  const count = await versionsOf(projectId, id);
  const b: SaveDecisionRequest = {
    requestId: randomUUID(), stage: 'pre-processing', questionId: id, baseVersionNumber: count === 0 ? null : count, status: null, scopeAnswer, optionsInPlace: [],
    reasonCode: null, reason: `Personal data: ${scopeAnswer}, ${count}.`, decidedBy: { kind: 'member', userId: fx.members.owner.userId }, declaredDate: '2026-12-20', evidenceIds: [],
  };
  return saveDecision(ctxFor(fx, 'owner'), actorOf(fx, 'owner'), { ...b, projectId }, requestDigest(b));
}

/** The project's open items with their states, through the application's one reader. */
export const itemsOf = (fx: OrgFixture, projectId: string, at = new Date()): Promise<ItemWithState[]> =>
  withOrg(ctxFor(fx, 'viewer'), async (tx) => itemsWithStates(await readItemInputs(tx, { projectIds: [projectId] }), at));

/** What a team has on its list: each type of the question's items that is not over, with its state. */
export async function onList(fx: OrgFixture, projectId: string): Promise<Record<string, string>> {
  const over = ['earlier', 'settled', 'ended', 'withdrawn'];
  return Object.fromEntries((await itemsOf(fx, projectId)).filter((i) => !over.includes(i.state.state)).map((i) => [i.type, i.state.state]));
}
