/** What a question's answers can put on the list. */
export type ItemType = 'unknown' | 'concern' | 'not_in_place' | 'required' | 'general';
/**
 * The kind of a question as the rule reads it: `rule` where a rule stands behind it, whatever else it is; `examination_without_result`
 * where the form does not ask what an examination showed; `general` where its kind is not settled.
 */
export type RuleKind = 'examination' | 'examination_without_result' | 'safeguard' | 'rule' | 'record' | 'general';
export type DuePoint = 'before_data' | 'before_use' | 'in_use';
export type ItemStateName = 'earlier' | 'withdrawn' | 'settled' | 'ended' | 'accepted' | 'exception' | 'not_examining' | 'later' | 'open';

/** One version of an answer. `kind`: of the question in the content version that it was given under. `at`: when it was saved, in ISO 8601. */
export type RuleAnswer = {
  number: number; at: string; status: 'done' | 'partly' | 'not_yet' | 'not_applicable' | 'withdrawn';
  waived: boolean; result: 'none' | 'fixed' | 'concern' | 'too_little' | null; kind: RuleKind;
};
/** `number`: within the question and type. `raisedBy`: the number of the answer. */
export type RuleItem = { id: string; number: number; type: ItemType; due: DuePoint | null; raisedBy: number };
/**
 * One decision, recorded `at`. `answerSeen`: the number of the answer that the person saw. `stageFact`: the number of the latest development stage
 * then, 0 for none. `endsAt`: the moment after its last day, in ISO 8601, or null. `endsDecision`: of an `ended` row.
 */
export type RuleDecision = {
  id: string; number: number; at: string; item: string | null; kind: 'accepted' | 'exception' | 'not_examining' | 'no_longer_applies' | 'cannot_establish' | 'ended';
  answerSeen: number; bearer: 'project' | 'other_people' | null; covers: 'all' | 'part' | 'not_sure' | null; endsAt: string | null; stageFact: number; endsDecision: string | null;
};
export type StageFact = { number: number; value: string | null; at: string };

export type ItemStateInput = {
  item: RuleItem;
  /** Every item of the question, this one included. */
  items: readonly RuleItem[];
  /** Every answer of the question. */
  answers: readonly RuleAnswer[];
  /** Every decision of the question's items. */
  decisions: readonly RuleDecision[];
  /** The development stages that the project's form has held. */
  stages: readonly StageFact[];
  dataCollectionStarted: boolean | null;
  /** Whether the personal data answer switches the question off today, and the project's form does not contradict it. */
  switchedOff: boolean;
  /** ISO 8601. In an archived project time stands still. */
  at: string; archivedAt: string | null;
};
export type ItemState = {
  state: ItemStateName;
  by?: { answer?: number; decision?: string; scope?: true };
  after?: { decision: string; how: 'answer' | 'ended' | 'first_use' | 'last_day' | 'no_stage'; number?: number; row?: string; fact?: number };
  beside?: { decision: string };
};

export function typesOf(kind: RuleKind): readonly ItemType[];
export function raisedType(a: Pick<RuleAnswer, 'status' | 'result' | 'kind'>): ItemType | null;
export function settles(type: ItemType, a: Pick<RuleAnswer, 'status' | 'result' | 'kind'>): boolean;
export function duePassed(due: DuePoint | null, facts: { stage: string | null; dataCollectionStarted: boolean | null }): boolean;
/** The last decision on the item that can stand, and its end: `at` in ISO 8601, or null while it stands. */
export function lastDecision(input: ItemStateInput): { decision: RuleDecision; end: ({ at: string } & Omit<NonNullable<ItemState['after']>, 'decision'>) | null } | null;
export function itemState(input: ItemStateInput): ItemState;
export function acceptanceEnd(input: {
  decision: Pick<RuleDecision, 'id' | 'at' | 'kind' | 'bearer' | 'endsAt' | 'stageFact'>; ends: readonly Pick<RuleDecision, 'id' | 'at' | 'endsDecision'>[];
  stages: readonly StageFact[]; at: string; archivedAt: string | null;
}): { at: string; how: 'ended' | 'first_use' | 'last_day' | 'no_stage' } | null;
export function standingLimit<R extends Pick<RuleDecision, 'id' | 'kind' | 'answerSeen' | 'endsDecision'>>(rows: readonly R[], answers: readonly Pick<RuleAnswer, 'number' | 'status' | 'result' | 'kind'>[]): R | undefined;
export function isOver(state: ItemStateName): boolean;
export function stateOfItems(states: readonly ItemStateName[]): 'open' | 'accepted' | 'exception' | 'not_examining' | 'later' | 'settled' | 'ended' | 'answer_withdrawn';
export function itemRaisedBy(answer: Pick<RuleAnswer, 'status' | 'result' | 'kind'>, before: Partial<Record<ItemType, ItemStateName>>): ItemType | null;
export function unknownAfterEnding(answers: readonly RuleAnswer[]): boolean;
