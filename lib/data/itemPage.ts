import type { TenantTx } from '@/lib/data/tenant';
import { DECISION_SELECT, itemDecisionViews } from '@/lib/data/itemDecisions';
import { itemsWithStates, readItemInputs, type ItemAnswer, type ItemInputs } from '@/lib/data/items';
import { duePassed, unknownAfterEnding } from '@/lib/findings/itemState';
import { loadContent, runningContent } from '@/lib/content/loader';
import { askedOtherwise } from '@/lib/question/changedSince';
import { userRefs } from '@/lib/data/views';
import { FindingIntegrityError } from '@/lib/findings/lines';
import { decisionStatusWord } from '@/lib/findings/labels';
import { dueSince, uncheckedSince, type AnswerOnPage, type DueFact, type EndedDecision, type ItemLogEntry, type ItemOnPage } from '@/lib/findings/itemPage';
import type { ItemDecisionView } from '@/types/api';

/** An answer in the words of the question as it was asked then; a waiver has a word of its own. */
function answerOnPage(a: ItemAnswer): AnswerOnPage {
  const q = loadContent(a.semver).questions.get(a.questionId);
  const result = a.result === null ? null : q?.answerParts?.find((p) => p.id === 'result')?.choices?.find((c) => c.code === a.result)?.label ?? null;
  const now = runningContent().questions.get(a.questionId);
  return { number: a.number, at: a.at, word: decisionStatusWord(a.status, q, a.waived), result, changed: now !== undefined && askedOtherwise(now, a.semver, a.status).length > 0 };
}

/**
 * The questions of a finding of open items as its page shows them, in the order they were raised, without those whose question has a later
 * item of the same type. The states are the shared reader's (`lib/data/items.ts`); this adds what a person has to read beside them.
 */
export const itemsOnPage = async (tx: TenantTx, projectId: string, findingId: string, at?: Date): Promise<ItemOnPage[]> => (await itemsAndLog(tx, projectId, findingId, at)).items;

/** The same with what happened to each of these questions since it was raised here, and the stage that the project's form gives. */
export async function itemsAndLog(tx: TenantTx, projectId: string, findingId: string, at?: Date): Promise<{ items: ItemOnPage[]; log: ItemLogEntry[]; stage: string | null }> {
  const inputs = await readItemInputs(tx, { findingIds: [findingId] });
  const items = itemsWithStates(inputs, at ?? new Date(inputs.readAt)).filter((i) => i.findingId === findingId && i.state.state !== 'earlier');
  const [rows, factRows] = await Promise.all([
    tx.itemDecision.findMany({ where: { projectId, itemId: { in: items.map((i) => i.id) } }, select: DECISION_SELECT, orderBy: { number: 'asc' } }),
    tx.projectFact.findMany({
      where: { projectId, fact: { in: ['development_stage', 'data_collection_started'] } }, select: { fact: true, value: true, at: true, number: true }, orderBy: [{ at: 'asc' }, { fact: 'asc' }, { number: 'asc' }],
    }),
  ]);
  const views = new Map((await itemDecisionViews(tx, rows)).map((d) => [d.id, d]));
  const facts = factRows.map((f): DueFact => ({ fact: f.fact as DueFact['fact'], value: f.value, at: f.at.toISOString() }));
  const project = inputs.projects.get(projectId);
  const stages = project?.stages ?? [];
  const now = { stage: stages.at(-1)?.value ?? null, dataCollectionStarted: project?.dataCollectionStarted ?? null };
  const view = (id: string): ItemDecisionView => {
    const d = views.get(id);
    if (d === undefined) throw new FindingIntegrityError(`item page: decision ${id} of finding ${findingId} was not read`);
    return d;
  };
  const shownItems = items.map((i): ItemOnPage => {
    const answers = inputs.answers.filter((a) => a.questionId === i.questionId);
    const answerOf = (number: number): ItemAnswer => {
      const a = answers.find((x) => x.number === number);
      if (a === undefined) throw new FindingIntegrityError(`item page: answer ${number} of ${i.questionId} was not read`);
      return a;
    };
    const last = answers[answers.length - 1];
    const { state, by, after, beside } = i.state;
    const mine = [...views.values()].filter((d) => d.itemId === i.id && d.kind !== 'ended').reverse();
    const shown = by?.decision ?? after?.decision ?? beside?.decision;
    const endedDecision = (): EndedDecision | null => {
      if (after === undefined) return null;
      const decision = view(after.decision);
      const ending = after.how === 'answer' ? answerOf(after.number as number) : null;
      const row = after.how === 'ended' ? view(after.row as string) : null;
      const on = ending?.at ?? row?.receivedAt ?? (after.how === 'last_day' ? decision.lastDay
        : after.how === 'first_use' ? stages.find((s) => s.number === after.fact)?.at : stages[stages.length - 1]?.at) ?? null;
      return { decision, how: after.how, on, word: ending === null || ending.status === 'withdrawn' ? null : answerOnPage(ending).word, row };
    };
    const raised = answerOnPage(answerOf(i.raisedBy));
    const due = i.due === null || state === 'later' ? null : dueSince(i.due, facts);
    const settling = by?.answer === undefined ? null : answerOnPage(answerOf(by.answer));
    return {
      id: i.id, questionId: i.questionId, state, ruleBehind: i.ruleBehind, raised, latest: last.status === 'withdrawn' ? null : answerOnPage(last), withdrawnAt: last.status === 'withdrawn' ? last.at : null, answerNumber: last.number,
      found: i.found,
      unchecked: i.type === 'concern' && uncheckedSince(answers, Math.max(...answers.filter((a) => a.result === 'concern').map((a) => a.number))),
      unfinished: i.type === 'concern' && last.status === 'partly' && last.result === 'concern',
      comesBack: i.type === 'concern' && unknownAfterEnding(answers),
      due: i.due, notDue: !duePassed(i.due, now), dueSince: due === null || Date.parse(raised.at) > Date.parse(due.at) ? null : due, settledBy: settling, scope: by?.scope === true,
      decision: by?.decision === undefined ? null : view(by.decision), beside: beside === undefined ? null : view(beside.decision), ended: endedDecision(),
      earlier: mine.filter((d) => d.id !== shown),
    };
  });
  return { items: shownItems, log: await logOf(tx, inputs, items, views), stage: now.stage };
}

/** What happened to each of these questions since it was raised: every answer, and every decision about it. In the order of time. */
async function logOf(tx: TenantTx, inputs: ItemInputs, items: ReadonlyArray<{ questionId: string; raisedBy: number }>, views: ReadonlyMap<string, ItemDecisionView>): Promise<ItemLogEntry[]> {
  const first = new Map<string, number>();
  for (const i of items) first.set(i.questionId, Math.min(i.raisedBy, first.get(i.questionId) ?? Infinity));
  const answered = inputs.answers.filter((a) => a.number >= (first.get(a.questionId) ?? Infinity));
  const authors = new Map((await tx.decisionVersion.findMany({ where: { id: { in: answered.map((a) => a.id) } }, select: { id: true, enteredById: true } })).map((v) => [v.id, v.enteredById]));
  const people = await userRefs(tx, [...authors.values()]);
  const log = answered.map((a): ItemLogEntry => {
    const by = people.get(authors.get(a.id) ?? '');
    if (by === undefined) throw new FindingIntegrityError(`item page: nobody is named for answer ${a.number} of ${a.questionId}`);
    const same = { questionId: a.questionId, at: a.at, by };
    if (a.status === 'withdrawn') return { ...same, kind: 'withdrawal' };
    const { word, result } = answerOnPage(a);
    return { ...same, kind: 'answer', word, result };
  });
  for (const d of views.values()) {
    if (d.questionId === null) throw new FindingIntegrityError(`item page: decision ${d.id} of an item names no question`);
    log.push({ questionId: d.questionId, at: d.receivedAt, by: d.enteredBy, kind: 'decision', decision: d });
  }
  return log.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

/** Every stage that the project's form has given, with its moment, the first one first. `value`: null where the form gave none. */
export const statedStages = async (tx: TenantTx, projectId: string): Promise<Array<{ value: string | null; at: string }>> =>
  (await tx.projectFact.findMany({ where: { projectId, fact: 'development_stage' }, select: { value: true, at: true }, orderBy: { number: 'asc' } })).map((f) => ({ value: f.value, at: f.at.toISOString() }));
