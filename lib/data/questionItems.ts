import type { OrgRole } from '@prisma/client';
import { effectsOf, type AnswerEffect } from '@/lib/data/answerEffects';
import { DECISION_SELECT, itemDecisionViews } from '@/lib/data/itemDecisions';
import { itemsOnPage } from '@/lib/data/itemPage';
import { itemsWithStates, readItemInputs } from '@/lib/data/items';
import { needsOwnerToSwitchOff } from '@/lib/data/itemWrites';
import type { TenantTx } from '@/lib/data/tenant';
import { can } from '@/lib/authz/policy';
import type { DateParts } from '@/lib/decision/rules';
import { formatDay } from '@/lib/format/dates';
import { FINDING_ITEMS_COPY, MOMENT } from '@/lib/findings/items/copy';
import type { ItemOnPage } from '@/lib/findings/itemPage';
import { duePassed, isOver, type DuePoint } from '@/lib/findings/itemState';
import { FindingIntegrityError } from '@/lib/findings/lines';
import { EFFECTS_COPY as E } from '@/lib/question/effects/copy';
import type { ExceptionDraft } from '@/lib/findings/exceptionBody';
import type { QuestionItems, StandingDecision } from '@/lib/question/items';
import type { ItemDecisionView } from '@/types/api';
import type { LoadedQuestion } from '@/types/content';
import type { CalendarDate } from '@/types/record';

/** A decision that stands on the question, or that ended, as every reader of the question page sees it, with the finding it is on. */
export type QuestionStanding = Pick<ItemOnPage, 'state' | 'due' | 'decision' | 'beside' | 'ended'> & { findingId: string };
export interface ItemsOfQuestion {
  /** For the form; null for a person who may not answer. */
  form: QuestionItems | null;
  standing: QuestionStanding | null;
  /** The record that the question cannot be found out, until somebody ends it. */
  limit: ItemDecisionView | null;
}

const NO_DAY: DateParts = { day: '', month: '', year: '' };
const parts = (d: CalendarDate | null): DateParts => {
  if (d === null) return NO_DAY;
  const [year, month, day] = d.split('-').map((x) => String(Number(x)));
  return { day, month, year };
};

function moment(due: DuePoint | null, questionId: string): string {
  if (due === null) throw new FindingIntegrityError(`question page: an item of ${questionId} waits for no moment`);
  return MOMENT[due];
}

/** What the save of an answer would do, in one or two sentences; null where the form asks about the decision that stands. */
function sentenceOf(e: AnswerEffect, q: LoadedQuestion, older: boolean): string | null {
  if (e.asks !== undefined) return null;
  if (e.how === 'stands') return E.stands;
  if (e.item === undefined) return older ? `${e.how === 'settled' ? E.settled : E.none} ${E.olderStays}` : e.how === 'settled' ? E.settled : E.none;
  const { type, due, until, state: { state } } = e.item;
  const later = state === 'later' ? moment(due, q.id) : null;
  if (e.how === 'raised') return type === 'concern' ? E.raisedConcern : later !== null ? E.raisedLater(later) : E.raised(FINDING_ITEMS_COPY.sections[type].name);
  const day = until === null ? null : formatDay(until);
  if (state === 'accepted' || state === 'not_examining' || state === 'exception') {
    return state === 'not_examining' ? E.keeps.not_examining : state === 'exception' ? E.keeps.exception(day) : E.keeps.accepted(day as string);
  }
  if (e.was === 'accepted' || e.was === 'exception' || e.was === 'not_examining') return `${E.ends[e.was]} ${later === null ? E.openAgain : E.laterAgain(later)}`;
  return type === 'concern' ? E.staysConcern : later !== null ? E.staysLater(later) : E.stays(FINDING_ITEMS_COPY.sections[type].name);
}

const texts = (d: ItemDecisionView, field: string): string | null => d.texts?.[field] ?? null;

function exceptionBoxes(d: ItemDecisionView): ExceptionDraft {
  return {
    body: texts(d, 'body') ?? '', coverage: texts(d, 'coverage') ?? '', covers: d.covers ?? '', reference: texts(d, 'reference') ?? '', decidedOn: parts(d.decidedOn), lastDay: parts(d.lastDay),
    noLastDay: d.lastDay === null, evidenceId: d.evidence?.id ?? null,
  };
}

/**
 * What the page of one question has to know about its findings, for content whose findings have types. `older`: a finding from before findings
 * had types is open for the question.
 */
export async function itemsOfQuestion(tx: TenantTx, a: { projectId: string; question: LoadedQuestion; role: OrgRole; canWrite: boolean; older: boolean; at: Date }): Promise<ItemsOfQuestion> {
  const { projectId, question: q, at } = a;
  if (q.type === 'gate') return { form: null, standing: null, limit: null };
  const inputs = await readItemInputs(tx, { projectIds: [projectId], questionIds: [q.id] });
  const items = itemsWithStates(inputs, at);
  const open = items.filter((i) => !isOver(i.state.state));
  const item = open.find((i) => i.type === 'concern') ?? open[0];
  const [onPage, limits] = await Promise.all([
    item === undefined ? undefined : itemsOnPage(tx, projectId, item.findingId, at).then((all) => all.find((i) => i.id === item.id)),
    tx.itemDecision.findMany({ where: { projectId, questionId: q.id, itemId: null }, select: DECISION_SELECT, orderBy: [{ receivedAt: 'asc' }, { number: 'asc' }] }),
  ]);
  const last = limits.filter((l) => l.kind === 'cannot_establish').at(-1);
  const limit = last === undefined || limits.some((l) => l.endsDecisionId === last.id) ? null : (await itemDecisionViews(tx, [last]))[0];
  const standing: QuestionStanding | null = item === undefined || onPage === undefined || (onPage.decision ?? onPage.beside ?? onPage.ended) === null ? null
    : { state: onPage.state, due: onPage.due, decision: onPage.decision, beside: onPage.beside, ended: onPage.ended, findingId: item.findingId };
  return { form: a.canWrite ? await formOf() : null, standing, limit };

  async function formOf(): Promise<QuestionItems> {
    const effects = Object.entries(await effectsOf(tx, projectId, q, at, inputs));
    const checked = q.answerParts?.some((p) => p.id === 'result') === true;
    const says = Object.fromEntries(effects.flatMap(([key, e]): Array<[string, string]> => {
      // The boxes of a waiver say what becomes of it, from what is typed in them.
      if (key === 'waived') return [];
      const s = key === 'done' && checked && e.how === 'none' ? E.chooseResult : sentenceOf(e, q, a.older);
      return s === null ? [] : [[key, s]];
    }));
    const asks = Object.fromEntries(effects.flatMap(([key, e]) => (e.asks === undefined ? [] : [[key, e.asks]])));
    const asked = effects.find(([, e]) => e.standing !== undefined)?.[1].standing;
    const d = onPage?.decision ?? null;
    if (asked !== undefined && d?.id !== asked) throw new FindingIntegrityError(`question page: the decision ${asked} that an answer to ${q.id} asks about is not the one that stands`);
    const waived = inputs.answers.at(-1)?.waived === true;
    const waiver = onPage?.decision ?? onPage?.beside ?? onPage?.ended?.decision ?? null;
    return {
      says: { '': E.notChosen, ...says }, asks,
      ...(asked !== undefined && d !== null && { standing: standingOf(d) }),
      ...(waived && waiver?.kind === 'exception' && { exception: exceptionBoxes(waiver) }),
      ...(a.role !== 'owner' && a.role !== 'admin' && await needsOwnerToSwitchOff(tx, projectId, q, at) && { notForYou: true as const }),
      ...(can(a.role, 'risk:accept') && { limit: { inUse: inputs.projects.get(projectId)?.stages.at(-1)?.value === 'deployed' } }),
    };
  }

  function standingOf(d: ItemDecisionView): StandingDecision {
    const kind = d.kind as StandingDecision['kind'];
    const day = d.lastDay === null ? null : formatDay(d.lastDay);
    const project = inputs.projects.get(projectId);
    // Without the decision the question is open, or waits for its moment, as the rule of its state has it.
    const waits = item !== undefined && item.type !== 'concern' && item.type !== 'general' && !duePassed(item.due, { stage: project?.stages.at(-1)?.value ?? null, dataCollectionStarted: project?.dataCollectionStarted ?? null });
    return {
      id: d.id, kind, lastDay: d.lastDay, by: d.enteredBy.name, at: d.receivedAt, text: texts(d, kind === 'accepted' ? 'reason' : 'coverage'),
      stays: kind === 'accepted' ? E.keeps.accepted(day as string) : E.keeps.exception(day), ends: `${E.ends[kind]} ${waits ? E.laterAgain(moment(item.due, q.id)) : E.openAgain}`,
    };
  }
}
