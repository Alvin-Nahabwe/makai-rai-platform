import { approvedPracticeSameAs, PRACTICE_SAME_AS_FROM, proposalGivesPracticeSameAs } from '@/lib/content/validate';

import type { QuestionSetProposal } from './types';

const ACTIONS = ['keep', 'reword', 'merge', 'cut', 'replace'] as const;
const STATUSES = ['draft', 'checked', 'revised', 'approved'] as const;
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isText = (v: unknown): v is string => typeof v === 'string' && v !== '';

/**
 * A question-set proposal file's JSON, checked for every field the sign-off and the rendered tables read before either trusts
 * it (D-426: the proposal is the source of the signed `practiceSameAs` from 5.2.1). A failure names the field, prefixed with the
 * tool that read it (`tool`), never a TypeError deep in a build or a hash over a malformed value.
 */
export function parseProposal(raw: unknown, tool = 'sign-off'): QuestionSetProposal {
  const fail = (what: string): never => { throw new Error(`${tool}: proposal: ${what}`); };
  if (!isObject(raw)) return fail('not an object');
  if (!(STATUSES as readonly unknown[]).includes(raw.status)) fail(`status is not one of ${STATUSES.join(', ')}`);
  if (!Array.isArray(raw.actions)) fail('actions is not a list');
  if (!Array.isArray(raw.newQuestions)) fail('newQuestions is not a list');
  (raw.actions as unknown[]).forEach((a, i) => {
    if (!isObject(a) || !isText(a.id)) fail(`actions[${i}] is not an action with an id`);
    const kind = (a as Record<string, unknown>).action;
    if (!(ACTIONS as readonly unknown[]).includes(kind)) fail(`actions[${i}] (${String((a as Record<string, unknown>).id)}): ${JSON.stringify(kind)} is not a keep, reword, merge, cut or replace action`);
    const act = a as Record<string, unknown>;
    const at = `actions[${i}] (${String(act.id)})`;
    if (typeof act.originalText !== 'string') fail(`${at}: originalText is not text`);
    const extra = act.action === 'reword' ? 'text' : act.action === 'merge' ? 'into' : act.action === 'replace' ? 'newId' : null;
    if (extra !== null && !isText(act[extra])) fail(`${at}: a ${String(act.action)} action needs ${extra}`);
    if ('practiceSameAs' in act) {
      if (act.action === 'merge' || act.action === 'cut') fail(`${at}: a ${act.action} action carries no practiceSameAs`);
      if (!Array.isArray(act.practiceSameAs) || !act.practiceSameAs.every(isText)) fail(`${at}: practiceSameAs is not a list of content versions`);
    }
  });
  (raw.newQuestions as unknown[]).forEach((n, i) => {
    if (!isObject(n) || !isText(n.id)) fail(`newQuestions[${i}] is not a question with an id`);
    if (!isText((n as Record<string, unknown>).text)) fail(`newQuestions[${i}] (${String((n as Record<string, unknown>).id)}): text is not text`);
  });
  return raw as unknown as QuestionSetProposal;
}

/**
 * Ruling P90: for content version `semver`, the `practiceSameAs` the proposal approves, by the question's id in the bank (a
 * `replace` by its `newId`; a question whose action carries none is absent: none), or `null` for a version before 5.2.1, which
 * signs and renders as before D-426. From 5.2.1 a proposal that carries the field on no action is refused by name (`tool`).
 * The one reading of "approved" the sign-off and the rendered tables share; the content check reads the same rule
 * (`proposalGivesPracticeSameAs`, lib/content/validate.ts).
 */
export function practiceSameAsFor(proposal: QuestionSetProposal, semver: string, tool: string): ReadonlyMap<string, readonly string[]> | null {
  if (!proposalGivesPracticeSameAs(semver)) return null;
  const byId = approvedPracticeSameAs(proposal.actions);
  if (byId === null) throw new Error(`${tool}: the proposal carries no practiceSameAs; from ${PRACTICE_SAME_AS_FROM} it gives each question's (content ${semver})`);
  return byId;
}
