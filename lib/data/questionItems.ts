import type { OrgRole } from '@prisma/client';
import { answersOf, effectsOf, type AnswerEffect } from '@/lib/data/answerEffects';
import { itemDecisionViews, limitOf } from '@/lib/data/itemDecisions';
import { itemsOnPage } from '@/lib/data/itemPage';
import { itemsWithStates, readItemInputs } from '@/lib/data/items';
import { needsOwnerToSwitchOff } from '@/lib/data/itemWrites';
import type { TenantTx } from '@/lib/data/tenant';
import { can } from '@/lib/authz/policy';
import { ruleKindOf } from '@/lib/content/typedFindings';
import type { DateParts } from '@/lib/decision/rules';
import { formatDay } from '@/lib/format/dates';
import { FINDING_ITEMS_COPY, MOMENT } from '@/lib/findings/items/copy';
import type { ItemOnPage } from '@/lib/findings/itemPage';
import { duePassed, isOver, type DuePoint } from '@/lib/findings/itemState';
import { FindingIntegrityError } from '@/lib/findings/lines';
import { EFFECTS_COPY as E } from '@/lib/question/effects/copy';
import type { ExceptionDraft } from '@/lib/findings/exceptionBody';
import { answerKey, type QuestionItems, type StandingDecision } from '@/lib/question/items';
import type { ItemDecisionView } from '@/types/api';
import type { LoadedQuestion } from '@/types/content';
import type { CalendarDate } from '@/types/record';

/** A decision that stands on the question, or that ended, as every reader of the question page sees it, with the finding it is on. */
export type QuestionStanding = Pick<ItemOnPage, 'state' | 'due' | 'decision' | 'beside' | 'ended'> & { findingId: string };
export interface ItemsOfQuestion {
  /** For the form; null for a person who may not answer. */
  form: QuestionItems | null;
  standing: QuestionStanding | null;
  /** The record that the question cannot be found out, until somebody ends it or an answer says what could not be found out. */
  limit: ItemDecisionView | null;
  /** A problem that a check found is on the list, whatever the present answer says. */
  problem: boolean;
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
  if (e.how === 'stands') return E.stands(e.until == null ? null : formatDay(e.until));
  if (e.also !== undefined) {
    const { type, due, state: { state } } = e.also;
    return `${sentenceOf({ ...e, also: undefined }, q, older) ?? ''} ${state === 'later' ? E.alsoLater(moment(due, q.id)) : E.also(FINDING_ITEMS_COPY.sections[type].name)}`.trim();
  }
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
  if (q.type === 'gate') return { form: null, standing: null, limit: null, problem: false };
  const inputs = await readItemInputs(tx, { projectIds: [projectId], questionIds: [q.id] });
  const items = itemsWithStates(inputs, at);
  const open = items.filter((i) => !isOver(i.state.state));
  const item = open.find((i) => i.type === 'concern') ?? open[0];
  const [onPage, stands] = await Promise.all([
    item === undefined ? undefined : itemsOnPage(tx, projectId, item.findingId, at).then((all) => all.find((i) => i.id === item.id)),
    limitOf(tx, inputs, { projectId, questionId: q.id }),
  ]);
  // A decision that took the question off the list stands beside its answer until there is another answer.
  const left = item !== undefined ? undefined : items.findLast((i) => i.state.state === 'ended');
  const leftOnPage = left === undefined ? undefined : (await itemsOnPage(tx, projectId, left.findingId, at)).find((i) => i.id === left.id);
  const limit = stands === undefined ? null : (await itemDecisionViews(tx, [stands.row]))[0];
  const standing: QuestionStanding | null = leftOnPage !== undefined && leftOnPage.decision !== null && inputs.answers.every((x) => x.at <= (leftOnPage.decision as ItemDecisionView).receivedAt)
    ? { state: 'ended', due: null, decision: leftOnPage.decision, beside: null, ended: null, findingId: (left as (typeof items)[number]).findingId }
    : item === undefined || onPage === undefined || (onPage.decision ?? onPage.beside ?? onPage.ended) === null ? null
    : { state: onPage.state, due: onPage.due, decision: onPage.decision, beside: onPage.beside, ended: onPage.ended, findingId: item.findingId };
  return { form: a.canWrite ? await formOf() : null, standing, limit, problem: open.some((i) => i.type === 'concern') };

  async function formOf(): Promise<QuestionItems> {
    const effects = Object.entries(await effectsOf(tx, projectId, q, at, inputs));
    const checked = q.answerParts?.some((p) => p.id === 'result') === true;
    const ending = new Set(stands === undefined ? [] : answersOf(q).filter(([, a]) => stands.endsWith({ ...a, kind: ruleKindOf(q) })).map(([key]) => key));
    const said = Object.fromEntries(effects.flatMap(([key, e]): Array<[string, string]> => {
      // The boxes of a waiver say what becomes of it, from what is typed in them.
      if (key === 'waived') return [];
      const s = key === 'done' && checked && e.how === 'none' ? E.chooseResult : sentenceOf(e, q, a.older);
      return s === null ? [] : [[key, ending.has(key) ? `${s} ${E.endsLimit}` : s]];
    }));
    // The result of a check stays chosen in the form under an answer that does not ask for it, and changes nothing there.
    const results = effects.flatMap(([key]) => (key.startsWith('done:') ? [key.slice(5)] : []));
    const says = { ...said, ...Object.fromEntries(['not_yet', 'not_applicable'].flatMap((status) => (said[status] === undefined ? [] : results.map((r) => [answerKey(status, r), said[status]])))) };
    const never = effects.every(([, e]) => e.how === 'none');
    const asks = Object.fromEntries(effects.flatMap(([key, e]) => (e.asks === undefined ? [] : [[key, e.asks]])));
    const asked = effects.find(([, e]) => e.standing !== undefined)?.[1].standing;
    const standing = asked === undefined ? null : await decisionNamed(asked);
    const waived = inputs.answers.at(-1)?.waived === true;
    // One that somebody ended is not filled in: the next save would record it again.
    const waiver = onPage?.decision ?? onPage?.beside ?? (onPage?.ended?.how === 'ended' ? null : onPage?.ended?.decision) ?? null;
    return {
      says: { '': never ? E.neverListed : E.notChosen, ...says }, asks,
      ...(q.ruleBehind !== undefined && waits(q.due) && { notDue: true as const }),
      ...(standing !== null && { standing: standingOf(standing.decision, standing.of) }),
      ...(waived && waiver?.kind === 'exception' && { exception: exceptionBoxes(waiver) }),
      ...(a.role !== 'owner' && a.role !== 'admin' && await needsOwnerToSwitchOff(tx, projectId, q, at) && { notForYou: true as const }),
      ...(can(a.role, 'risk:accept') && { limit: { inUse: inputs.projects.get(projectId)?.stages.at(-1)?.value === 'deployed' } }),
    };
  }

  /** The decision that an answer asks about, with its item: the first one's, or another's where a later version made a check into a rule. */
  async function decisionNamed(id: string): Promise<{ decision: ItemDecisionView; of: (typeof items)[number] }> {
    if (item !== undefined && onPage?.decision?.id === id) return { decision: onPage.decision, of: item };
    for (const of of open) {
      const decision = (await itemsOnPage(tx, projectId, of.findingId, at)).find((i) => i.id === of.id)?.decision;
      if (decision?.id === id) return { decision, of };
    }
    throw new FindingIntegrityError(`question page: the decision ${id} that an answer to ${q.id} asks about is on none of its open items`);
  }

  /** Whether the moment `due` has still to come for this project. */
  function waits(due: DuePoint | null | undefined): boolean {
    const project = inputs.projects.get(projectId);
    return due != null && !duePassed(due, { stage: project?.stages.at(-1)?.value ?? null, dataCollectionStarted: project?.dataCollectionStarted ?? null });
  }

  function standingOf(d: ItemDecisionView, of: (typeof items)[number]): StandingDecision {
    const kind = d.kind as StandingDecision['kind'];
    const day = d.lastDay === null ? null : formatDay(d.lastDay);
    // Without the decision the question is open, or waits for its moment, as the rule of its state has it.
    const later = of.type !== 'concern' && of.type !== 'general' && waits(of.due);
    return {
      id: d.id, kind, lastDay: d.lastDay, by: d.enteredBy.name, at: d.receivedAt, text: texts(d, kind === 'accepted' ? 'reason' : 'coverage'),
      stays: kind === 'accepted' ? E.keeps.accepted(day as string) : E.keeps.exception(day), ends: `${E.ends[kind]} ${later ? E.laterAgain(moment(of.due, q.id)) : E.openAgain}`,
    };
  }
}
