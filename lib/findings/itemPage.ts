import { duePassed, type DuePoint, type ItemStateName, type ItemType } from '@/lib/findings/itemState';
import type { ItemDecisionView, UserRef } from '@/types/api';
import type { FindingTier } from '@/types/content';

/**
 * An open question as the page of its finding shows it: how it stands, since when and why, the decision that holds, and why an earlier
 * one does not count any more. Types and one rule of time, without the database, so that a component can import it.
 */

/** An answer, in the question's own word for it. `result`: what a check showed, as the choice is worded there. `changed`: today's question asks something else of this answer. */
export interface AnswerOnPage { number: number; at: string; word: string; result: string | null; changed: boolean }
/** `on`: an instant, or the last day itself. `word`: of the answer that ended it; null where that answer was withdrawn. `row`: of the person who ended it by hand. */
export interface EndedDecision {
  decision: ItemDecisionView; how: 'answer' | 'ended' | 'first_use' | 'last_day' | 'no_stage'; on: string | null; word: string | null; row: ItemDecisionView | null;
}
export interface DueSince { at: string; because: 'stage' | 'no_stage' | 'data'; stage: string | null }
export interface ItemOnPage {
  id: string; questionId: string; state: ItemStateName; ruleBehind: 'exception' | 'no_exception' | null;
  raised: AnswerOnPage;
  /** The question's latest answer; null when it was withdrawn (`withdrawnAt`). */
  latest: AnswerOnPage | null; withdrawnAt: string | null;
  /** The number of the question's latest version, which a decision on the item names as the one the person saw. */
  answerNumber: number;
  /** Of a problem: when a check first and last recorded it. */
  found: { first: string; last: string } | null;
  /** Of a problem: the team answered since, and no check was made since. */
  unchecked: boolean;
  /** Of a problem: the latest answer says that the check is not finished. */
  unfinished: boolean;
  /** Of a problem: saying that it no longer applies lists the question again as not examined, because its last answer leaves the check open. */
  comesBack: boolean;
  /** `notDue`: its moment has not come, whatever was decided about it. `dueSince`: null too where the answer that raised it came after that moment. */
  due: DuePoint | null; notDue: boolean; dueSince: DueSince | null;
  /** The answer or the withdrawal that ended it; null also where the personal data answer did (`scope`). */
  settledBy: AnswerOnPage | null; scope: boolean;
  /** The decision that the state rests on. */
  decision: ItemDecisionView | null;
  /** An exception that covers a part, beside a question that is open. */
  beside: ItemDecisionView | null;
  /** The latest decision, where it does not count any more. */
  ended: EndedDecision | null;
  /** The decisions before the latest, newest first. */
  earlier: ItemDecisionView[];
}

/** A question on the page of its finding, with what the running questions say about it. */
/** `asksResult`: its answer says what a check showed, so "Yes" alone does not settle it. */
export interface PageItem extends ItemOnPage { asksResult: boolean; sentence: string; tier: FindingTier | null; href: string | null; noControlCovers: boolean }
/** One thing that happened to a question of the finding: an answer, an answer that was withdrawn, or a decision or its end. */
export type ItemLogEntry = { questionId: string; at: string; by: UserRef } & ({ kind: 'answer'; word: string; result: string | null } | { kind: 'withdrawal' } | { kind: 'decision'; decision: ItemDecisionView });
/** What the project's form makes impossible for a decision that rests on nobody using the system: it is in use, or no stage is given. */
export type Barred = 'in_use' | 'no_stage' | null;
/** `list`: open ones first. `canDecide`: accept, go on without, end. `canExcept`: answer, and record an exception. Both only in a project that is not archived. */
export interface ItemsOfPage { type: ItemType; list: PageItem[]; log: ItemLogEntry[]; barred: Barred; canDecide: boolean; canExcept: boolean }

/** Whether a problem that answer `reported` was the last to report has answers since and no check among them. One with too little information to say was a check. */
export function uncheckedSince(answers: ReadonlyArray<{ number: number; result: string | null }>, reported: number): boolean {
  const since = answers.filter((a) => a.number > reported);
  return since.length > 0 && since.every((a) => a.result === null);
}

export interface DueFact { fact: 'development_stage' | 'data_collection_started'; value: string | null; at: string }

/**
 * Since when the due point counts as passed, and the statement of the project's form that made it so. Null while it has not, and where the form never said
 * anything. A stage given after the form had none takes its place, because the page would go on saying that none is given. `facts` in the order of time.
 */
export function dueSince(due: DuePoint, facts: readonly DueFact[]): DueSince | null {
  let stage: string | null = null;
  let dataCollectionStarted: boolean | null = null;
  let since: DueSince | null = null;
  // Since when the form says that data collection has started.
  let started: string | null = null;
  // Before the form says anything every point has passed, on no day that could be named.
  let passed = false;
  for (const [i, f] of facts.entries()) {
    if (f.fact === 'development_stage') stage = f.value; else {
      if (f.value !== 'true') started = null; else if (dataCollectionStarted !== true) started = f.at;
      dataCollectionStarted = f.value === null ? null : f.value === 'true';
    }
    // One save of the form states several facts at one moment: what they say together counts.
    if (facts[i + 1]?.at === f.at) continue;
    const now = duePassed(due, { stage, dataCollectionStarted });
    const byData = due === 'before_data' && dataCollectionStarted === true && (stage === null || !duePassed(due, { stage, dataCollectionStarted: null }));
    if (now && (!passed || (since?.because === 'no_stage' && stage !== null))) since = { at: byData && started !== null ? started : f.at, because: byData ? 'data' : stage === null ? 'no_stage' : 'stage', stage };
    if (!now) since = null;
    passed = now;
  }
  return since;
}
