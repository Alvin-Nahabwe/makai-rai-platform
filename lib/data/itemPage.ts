import type { TenantTx } from '@/lib/data/tenant';
import { DECISION_SELECT, itemDecisionViews } from '@/lib/data/itemDecisions';
import { itemsWithStates, readItemInputs, type ItemAnswer } from '@/lib/data/items';
import { loadContent } from '@/lib/content/loader';
import { FindingIntegrityError } from '@/lib/findings/lines';
import { decisionStatusWord } from '@/lib/findings/labels';
import { dueSince, type AnswerOnPage, type DueFact, type EndedDecision, type ItemOnPage } from '@/lib/findings/itemPage';
import type { ItemDecisionView } from '@/types/api';

/** An answer in the words of the question as it was asked then; a waiver has a word of its own. */
function answerOnPage(a: ItemAnswer): AnswerOnPage {
  const q = loadContent(a.semver).questions.get(a.questionId);
  return { number: a.number, at: a.at, word: a.waived && q?.waived !== undefined ? q.waived.label : decisionStatusWord(a.status, q) };
}

/**
 * The questions of a finding of open items as its page shows them, in the order they were raised, without those whose question has a later
 * item of the same type. The states are the shared reader's (`lib/data/items.ts`); this adds what a person has to read beside them.
 */
export async function itemsOnPage(tx: TenantTx, projectId: string, findingId: string, at?: Date): Promise<ItemOnPage[]> {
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
  const stages = inputs.projects.get(projectId)?.stages ?? [];
  const view = (id: string): ItemDecisionView => {
    const d = views.get(id);
    if (d === undefined) throw new FindingIntegrityError(`item page: decision ${id} of finding ${findingId} was not read`);
    return d;
  };
  return items.map((i): ItemOnPage => {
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
      const answered = after.how === 'answer' ? answerOnPage(answerOf(after.number as number)) : null;
      const row = after.how === 'ended' ? view(after.row as string) : null;
      const on = answered?.at ?? row?.receivedAt ?? (after.how === 'last_day' ? decision.lastDay
        : after.how === 'first_use' ? stages.find((s) => s.number === after.fact)?.at : stages[stages.length - 1]?.at) ?? null;
      return { decision, how: after.how, on, word: answered?.word ?? null, row };
    };
    const settling = by?.answer === undefined ? null : answerOnPage(answerOf(by.answer));
    return {
      id: i.id, questionId: i.questionId, state, ruleBehind: i.ruleBehind, raised: answerOnPage(answerOf(i.raisedBy)), latest: last.status === 'withdrawn' ? null : answerOnPage(last), answerNumber: last.number,
      found: i.found,
      unfinished: i.type === 'concern' && last.status === 'partly' && last.result === 'concern',
      due: i.due, dueSince: i.due === null || state === 'later' ? null : dueSince(i.due, facts), settledBy: settling, scope: by?.scope === true,
      decision: by?.decision === undefined ? null : view(by.decision), beside: beside === undefined ? null : view(beside.decision), ended: endedDecision(),
      earlier: mine.filter((d) => d.id !== shown),
    };
  });
}
