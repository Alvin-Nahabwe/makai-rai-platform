import { acceptanceStands } from '@/lib/data/areaFindings';
import { askedAbout } from '@/lib/data/itemDecisions';
import { itemsWithStates, readItemInputs, type ItemAnswer, type ItemInputs, type ItemRow, type ItemWithState } from '@/lib/data/items';
import { statesBefore } from '@/lib/data/itemWrites';
import type { TenantTx } from '@/lib/data/tenant';
import { runningContent } from '@/lib/content/loader';
import { ruleKindOf } from '@/lib/content/typedFindings';
import { answerKey } from '@/lib/question/items';
import { isOver, itemRaisedBy, type ItemStateName, type ItemType } from '@/lib/findings/itemState';
import type { DecisionVersionView } from '@/types/api';
import type { CalendarDate } from '@/types/record';
import type { LoadedQuestion } from '@/types/content';

/**
 * What the save of an answer would do to the list of findings (FR-FND-01, FR-DEC-01), worked out before the person saves, with the functions
 * that the save itself uses.
 */
export interface AnswerEffect {
  /** The type of the question's item on the list, the problem before any other; for `settled` the type that leaves it. Null where there is none. */
  type: ItemType | null;
  /** How that item stands after the save; null where none is on the list then. For a waiver as it stands without its exception, whose boxes only the form knows. */
  state: ItemStateName | null;
  /**
   * `raised`: it is new; `stays`: it was on the list; `settled`: it leaves the list; `none`: there was none and there is none; `stands`: none,
   * because a risk that was accepted before findings had types still counts.
   */
  how: 'raised' | 'stays' | 'settled' | 'none' | 'stands';
  /** Of an item that stays: how it stood before the answer. */
  was?: ItemStateName;
  /** The item after the save. */
  item?: ItemWithState;
  /** An item that the save raises beside `item`: a question that became one of another kind keeps an accepted problem and opens as well. */
  also?: ItemWithState;
  /** Of `stands`: the last day of that acceptance; null where it has none. */
  until?: CalendarDate | null;
  /** The one question that the answer has to be asked about the decision `standing`. */
  asks?: 'worse' | 'covers';
  standing?: string;
}

type Given = Pick<ItemAnswer, 'status' | 'waived' | 'result'>;
/** Every answer that the form of the question offers, by its key. */
export function answersOf(q: LoadedQuestion): Array<[string, Given]> {
  const plain = (status: 'done' | 'partly' | 'not_yet' | 'not_applicable'): [string, Given] => [status, { status, waived: false, result: null }];
  const results = q.answerParts?.find((p) => p.id === 'result')?.choices?.flatMap((c) => c.meaning ?? []) ?? [];
  return [
    ...(['done', 'partly'] as const).flatMap((status): Array<[string, Given]> => [plain(status), ...results.map((result): [string, Given] => [answerKey(status, result), { status, waived: false, result }])]),
    plain('not_yet'), plain('not_applicable'),
    ...(q.waived === undefined ? [] : [['waived', { status: 'not_yet', waived: true, result: null }] satisfies [string, Given]]),
  ];
}

/** By answer, what its save would do now. `read`: the question's rows, where the caller has them already. */
export async function effectsOf(tx: TenantTx, projectId: string, q: LoadedQuestion, at: Date, read?: ItemInputs): Promise<Record<string, AnswerEffect>> {
  const inputs = read ?? await readItemInputs(tx, { projectIds: [projectId], questionIds: [q.id] });
  const number = (inputs.answers.at(-1)?.number ?? 0) + 1;
  // Read once for each of the two answers that an older acceptance can stand under.
  const stands = async (status: 'partly' | 'not_yet') => inputs.items.length > 0 ? null : acceptanceStands(tx, { projectId, questionId: q.id, versionNumber: number, status });
  const older = number === 1 ? { partly: null, not_yet: null } : { partly: await stands('partly'), not_yet: await stands('not_yet') };
  return Object.fromEntries(answersOf(q).map(([key, given]) => [key, effectOf(inputs, { projectId, q, number, given, at, older })]));
}

/**
 * The decision that still stands under the answer `version`, which the reply to its save names so that nobody takes the question to be open
 * again; undefined where there is none, where the question is open beside it, or where another answer came since. Nobody has to be told of a decision that the save asked about.
 */
export async function standsUnder(tx: TenantTx, version: Pick<DecisionVersionView, 'id' | 'projectId' | 'questionId' | 'versionNumber' | 'status'>, at: Date): Promise<DecisionVersionView['stands']> {
  const { projectId, questionId, versionNumber, status } = version;
  if (status !== 'partly' && status !== 'not_yet' && status !== 'done') return undefined;
  const inputs = await readItemInputs(tx, { projectIds: [projectId], questionIds: [questionId] });
  if (inputs.answers.at(-1)?.number !== versionNumber) return undefined;
  if (inputs.items.length === 0) {
    const older = status === 'done' || versionNumber === 1 ? null : await acceptanceStands(tx, { id: version.id, projectId, questionId, status });
    return older === null ? undefined : { kind: 'accepted', lastDay: older.lastDay };
  }
  const items = itemsWithStates(inputs, at);
  if (items.some((i) => i.state.state === 'open' || i.state.state === 'later')) return undefined;
  const item = items.find((i) => i.state.state === 'accepted' || i.state.state === 'not_examining');
  return item === undefined ? undefined : { kind: item.state.state as 'accepted' | 'not_examining', lastDay: item.until };
}

type Asked = { projectId: string; q: LoadedQuestion; number: number; given: Given; at: Date; older: Record<'partly' | 'not_yet', { lastDay: CalendarDate | null } | null> };
function effectOf(inputs: ItemInputs, { projectId, q, number, given, at, older }: Asked): AnswerEffect {
  const answer: ItemAnswer = { id: '', projectId, questionId: q.id, semver: runningContent().semver, number, at: at.toISOString(), kind: ruleKindOf(q), ...given };
  const before = itemsWithStates(inputs, at).filter((i) => !isOver(i.state.state));
  const type = q.findingSentences === undefined || q.type === 'gate' ? null : itemRaisedBy(answer, statesBefore(inputs, number, at));
  // The rule of `raiseItem`: until the question has an item, an older acceptance stands against an answer that is no worse.
  const kept = type !== null && type !== 'concern' && !given.waived && (given.status === 'partly' || given.status === 'not_yet') ? older[given.status] : null;
  if (kept !== null) return { type: null, state: null, how: 'stands', until: kept.lastDay };
  const raised: ItemRow | null = type === null ? null : {
    id: 'raised', findingId: '', projectId, stage: q.stage, questionId: q.id, kind: answer.kind, type, ruleBehind: type === 'required' ? q.ruleBehind ?? null : null,
    due: type === 'concern' || type === 'general' ? null : q.due ?? null, number: 1 + Math.max(0, ...inputs.items.filter((i) => i.type === type).map((i) => i.number)),
    raisedBy: number, decisionVersionId: '', semver: answer.semver,
  };
  const after = itemsWithStates({ ...inputs, answers: [...inputs.answers, answer], items: raised === null ? inputs.items : [...inputs.items, raised] }, at).filter((i) => !isOver(i.state.state));
  const item = after.find((i) => i.type === 'concern') ?? after[0];
  if (item === undefined) return { type: before[0]?.type ?? null, state: null, how: before.length > 0 ? 'settled' : 'none' };
  const also = raised === null || item.id === raised.id ? undefined : after.find((i) => i.id === raised.id);
  // With a waiver comes its exception, which the save records and does not ask about.
  const asked = given.waived || raised !== null ? null : askedAbout(answer, after);
  return {
    type: item.type, state: item.state.state, how: item.id === raised?.id ? 'raised' : 'stays', item, ...(also !== undefined && { also }), ...(item.id !== raised?.id && { was: before.find((i) => i.id === item.id)?.state.state }),
    ...(asked !== null && { asks: asked.asks, standing: asked.decisionId }),
  };
}
