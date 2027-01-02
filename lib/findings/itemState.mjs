/**
 * What becomes of an item: one question on the list of open items, in one type, from the answer that raised it. The state is never
 * stored. It is worked out from the question's answers, the decisions recorded on the item, the project's facts and a time.
 *
 * Pure, `.mjs` and without imports, so that the seal check can run it outside Next.js and without TypeScript. `itemState.d.mts` types
 * it and `itemState.ts` re-exports it for the application. It reads no typed text: an erasure changes no state.
 *
 * An answer is a version of the question's decision, by its number. A withdrawal is one too, and takes back the answer before it. A
 * decision names the answer that the person saw, so it stands after that answer and before the next.
 */

/** The type that a question of a kind raises where it has one only. An examination has two. */
const ONE_TYPE = { examination_without_result: 'unknown', safeguard: 'not_in_place', rule: 'required', general: 'general' };
const isShort = (a) => a.status === 'not_yet' || a.status === 'partly';

/** The types that a question of this kind can raise. */
export function typesOf(kind) {
  if (kind === 'examination') return ['concern', 'unknown'];
  return Object.hasOwn(ONE_TYPE, kind) ? [ONE_TYPE[kind]] : [];
}

/** The type that an answer raises, or null. */
export function raisedType(a) {
  if (a.status === 'withdrawn' || a.status === 'not_applicable') return null;
  if (a.kind !== 'examination') return isShort(a) ? typesOf(a.kind)[0] ?? null : null;
  if (a.status === 'not_yet') return 'unknown';
  if (a.result === 'concern') return 'concern';
  if (a.result === 'too_little') return 'unknown';
  return a.status === 'partly' ? 'unknown' : null;
}

/** Whether an answer, given after the one that raised the item, settles an item of this type. */
export function settles(type, a) {
  if (a.status === 'withdrawn') return false;
  if (a.status === 'not_applicable') return true;
  // One item at a time for an examination: the problem that was found takes the place of "not known yet".
  if (type === 'unknown' && raisedType(a) === 'concern') return true;
  if (type === 'concern') return a.kind === 'examination' && a.status === 'done' && isClean(a);
  if (!typesOf(a.kind).includes(type)) return true;
  return a.status === 'done' && (a.kind !== 'examination' || isClean(a));
}
const isClean = (a) => a.result === 'none' || a.result === 'fixed';

/** The day a due point passes, from the stage and from whether data collection has started. No stage given: every point has passed. */
const PASSED = {
  before_data: (f) => f.dataCollectionStarted === true || ['development', 'testing', 'deployed', 'retired'].includes(f.stage),
  before_use: (f) => ['testing', 'deployed', 'retired'].includes(f.stage),
  in_use: (f) => ['deployed', 'retired'].includes(f.stage),
};
export function duePassed(due, facts) {
  return due === null || facts.stage === null || PASSED[due](facts);
}

/** `answers` in the order of their numbers, with the place of the withdrawal that takes each back. */
const inOrder = (rows) => [...rows].sort((a, b) => a.number - b.number);

/** Whether the answer at `i` was withdrawn: the next version is a withdrawal. */
const isTakenBackAt = (answers, i) => answers[i + 1]?.status === 'withdrawn';

/**
 * Whether the settling answer at `i` was taken back: a withdrawal follows it with only settling answers between, because "Yes", "Yes",
 * withdrawn is no "Yes". What a change of the question's kind settled stays settled, except for a problem that was found and where a
 * rule stands behind the item: neither goes away with a withdrawal.
 */
function settlingTakenBack(answers, i, type) {
  if (type !== 'required' && type !== 'concern' && !typesOf(answers[i].kind).includes(type)) return false;
  for (const a of answers.slice(i + 1)) {
    if (a.status === 'withdrawn') return true;
    if (!settles(type, a)) return false;
  }
  return false;
}

/** The answer that ended a decision, or undefined. */
function endingAnswer(d, item, answers) {
  const seen = answers.find((a) => a.number === d.answerSeen);
  return answers.filter((x) => x.number > d.answerSeen).find((a) => {
    // A waiver that was said with the answer goes with it.
    if (a.status === 'withdrawn') return seen?.waived === true;
    return settles(item.type, a)
      || ((d.kind === 'accepted' || d.kind === 'exception') && item.type !== 'concern' && a.status === 'not_yet' && seen?.status === 'partly')
      || (seen?.waived === true && a.waived !== true)
      || (d.kind === 'not_examining' && (a.status === 'partly' || a.status === 'done'));
  });
}

/**
 * When and why a decision stopped counting, or null while it stands: of several causes the first in time. `ends`: a row that ended it.
 * `item` null: a decision about a whole finding, which no answer ends.
 */
function endOf(d, item, answers, ends, facts, at) {
  const causes = [];
  const answer = item === null ? undefined : endingAnswer(d, item, answers);
  if (answer !== undefined) causes.push([answer.at, { how: 'answer', number: answer.number }]);
  const row = ends.find((e) => e.endsDecision === d.id);
  if (row !== undefined) causes.push([row.at, { how: 'ended', row: row.id }]);
  // For a system that nobody relies on: the first use ends it for good.
  const used = d.kind === 'not_examining' || d.bearer === 'project' ? facts.stages.find((s) => s.number > d.stageFact && s.value === 'deployed') : undefined;
  if (used !== undefined) causes.push([used.at, { how: 'first_use', fact: used.number }]);
  if (d.endsAt !== null && Date.parse(d.endsAt) <= Date.parse(at)) causes.push([d.endsAt, { how: 'last_day' }]);
  return causes.length === 0 ? null : causes.reduce((first, x) => (Date.parse(x[0]) < Date.parse(first[0]) ? x : first));
}

/**
 * From when and why the acceptance of a whole finding (one from before findings had types, or one raised by hand) does not count, or null
 * while it does: `at` in ISO 8601, and `how` as the end of any decision, or `no_stage`. While the project's stage is empty, one that the project bears itself does not count, from the day the
 * stage was emptied; it counts again when a stage is given.
 */
export function acceptanceEnd(input) {
  const { decision } = input;
  const stages = inOrder(input.stages);
  const end = endOf(decision, null, [], input.ends, { stages }, input.archivedAt ?? input.at);
  if (end !== null) return { at: end[0], how: end[1].how };
  const now = stages.at(-1);
  return decision.bearer === 'project' && (now?.value ?? null) === null ? { at: now?.at ?? decision.at, how: 'no_stage' } : null;
}

/**
 * The last decision on `input.item` that can stand, with when and why it does not count any more (`end`; null while it stands), or null where
 * there is none. One stands for each item: a new decision takes the place of the one before, which does not come back.
 */
export function lastDecision(input) {
  const [answers, stages] = [inOrder(input.answers), inOrder(input.stages)];
  const last = inOrder(input.decisions.filter((d) => d.item === input.item.id && ['accepted', 'exception', 'not_examining'].includes(d.kind))).at(-1);
  if (last === undefined) return null;
  const end = endOf(last, input.item, answers, input.decisions.filter((d) => d.kind === 'ended'), { stages }, input.archivedAt ?? input.at);
  if (end !== null) return { decision: last, end: { at: end[0], ...end[1] } };
  // While the stage is empty nobody has said that the system is not in use.
  const now = stages.at(-1);
  const unsaid = (last.kind === 'not_examining' || last.bearer === 'project') && (now?.value ?? null) === null;
  return { decision: last, end: unsaid ? { at: now?.at ?? last.at, how: 'no_stage' } : null };
}

/** Whether an answer says all that its question asks: what was to be found out is known, or there is nothing to find out. */
const saysAll = (a) => a.status === 'not_applicable' || (a.status === 'done' && (a.kind !== 'examination' || isClean(a)));

/**
 * The record that a question cannot be found out that stands, or undefined: the last one, unless somebody ended it, or a later answer says
 * all the same. That end is for good, as it is for every decision. Beside an answer that said all already, the same answer saved again ends
 * nothing; once another one came between, or it says something else, it does.
 * `rows`: the decisions about the question itself in the order of their numbers; `answers`: its versions, at least from the one the person saw.
 */
export function standingLimit(rows, answers) {
  const last = rows.filter((d) => d.kind === 'cannot_establish').at(-1);
  if (last === undefined || rows.some((d) => d.endsDecision === last.id)) return undefined;
  const seen = answers.find((a) => a.number === last.answerSeen);
  let again = seen !== undefined && saysAll(seen);
  for (const a of inOrder(answers.filter((x) => x.number > last.answerSeen))) {
    again &&= saysAll(a) && a.status === seen.status && a.kind === seen.kind;
    if (!again && saysAll(a)) return undefined;
  }
  return last;
}

/**
 * The state of `item`, the first of these that holds:
 *  1. earlier: the question has a later item of the same type;
 *  2. withdrawn: the answer that raised it, or a later one that did not settle it, was withdrawn. Never `concern` and `required`;
 *  3. settled: an answer given after it settles its type and was not taken back, or the personal data answer switches the question off;
 *  4. ended: a decision says that it no longer applies;
 *  5. accepted, exception or not_examining: that decision stands;
 *  6. later: its due point has not passed. Never `concern` and `general`;
 *  7. open.
 * `by` names the answer or the decision that the state rests on. An item that is open or waits carries `after` where a decision on it
 * has ended, and `beside` where an exception covers only part of what is missing.
 */
export function itemState(input) {
  const { item, items, switchedOff } = input;
  const answers = inOrder(input.answers);
  const facts = { stage: inOrder(input.stages).at(-1)?.value ?? null, dataCollectionStarted: input.dataCollectionStarted };

  if (items.some((o) => o.type === item.type && o.number > item.number)) return { state: 'earlier' };

  const own = answers.map((a, i) => ({ a, i })).filter(({ a }) => a.number >= item.raisedBy && a.status !== 'withdrawn');
  const settling = own.filter(({ a }) => a.number > item.raisedBy && settles(item.type, a));
  if (item.type !== 'concern' && item.type !== 'required') {
    const gone = own.find((x) => isTakenBackAt(answers, x.i) && !settling.includes(x));
    if (gone !== undefined) return { state: 'withdrawn', by: { answer: answers[gone.i + 1].number } };
  }
  const settled = settling.find(({ i }) => !settlingTakenBack(answers, i, item.type));
  if (settled !== undefined) return { state: 'settled', by: { answer: settled.a.number } };
  if (item.type === 'unknown') {
    const found = items.find((o) => o.type === 'concern' && o.raisedBy > item.raisedBy);
    if (found !== undefined) return { state: 'settled', by: { answer: found.raisedBy } };
  }
  if (switchedOff) return { state: 'settled', by: { scope: true } };

  const mine = inOrder(input.decisions.filter((d) => d.item === item.id));
  const ending = mine.find((d) => d.kind === 'no_longer_applies');
  if (ending !== undefined) return { state: 'ended', by: { decision: ending.id } };
  const found = lastDecision(input);
  let after, beside;
  if (found !== null) {
    const { decision: last, end } = found;
    if (end !== null) { const { at: _at, ...why } = end; after = { decision: last.id, ...why }; }
    else if (last.kind === 'exception' && last.covers !== 'all') beside = { decision: last.id };
    else return { state: last.kind, by: { decision: last.id } };
  }
  const waits = item.type !== 'concern' && item.type !== 'general' && !duePassed(item.due, facts);
  return { state: waits ? 'later' : 'open', ...(after !== undefined && { after }), ...(beside !== undefined && { beside }) };
}

const OVER = ['earlier', 'withdrawn', 'settled', 'ended'];
/** Whether an item in this state is history. Every other one is on the list, open or not. */
export const isOver = (state) => OVER.includes(state);

const CALLED_BY = ['open', 'accepted', 'exception', 'not_examining', 'later', 'settled', 'ended', 'withdrawn'];
/** What a finding of items is called by: open while one of them is, and else the first of these that one of them has. */
export function stateOfItems(states) {
  const found = CALLED_BY.find((s) => states.includes(s));
  // Only earlier items: the question's later one stands on another finding, and an item is raised again only after the one before was over.
  if (found === undefined) return 'settled';
  return found === 'withdrawn' ? 'answer_withdrawn' : found;
}

/**
 * The type of the item that a new answer raises, or null. `before` gives the state of the question's latest item of each type as it was
 * before the answer: an item that is still on the list is not raised twice, and while a problem is, nothing else is raised.
 */
export function itemRaisedBy(answer, before) {
  const type = raisedType(answer);
  const over = (t) => before[t] === undefined || isOver(before[t]);
  if (type === null || !over(type)) return null;
  return type === 'unknown' && !over('concern') ? null : type;
}

/** Whether ending a problem as no longer applying raises `unknown`: the examination is still not finished. */
export function unknownAfterEnding(answers) {
  const last = inOrder(answers).at(-1);
  if (last === undefined || last.kind !== 'examination' || last.status === 'withdrawn') return false;
  return isShort(last) || (last.status === 'done' && last.result === 'too_little');
}
