import { accepterLine } from '@/lib/findings/labels';
import { eatDate } from '@/lib/followup/overdue';
import { formatDay } from '@/lib/format/dates';
import { PLATFORM_ZONE } from '@/lib/format/zone';
import { LIFECYCLE_STAGE_WORDS } from '@/lib/project/labels';
import type { AcceptedRiskView, EvidenceItemView, ItemDecisionView, MitigationVersionView } from '@/types/api';
import type { CalendarDate, UtcInstant } from '@/types/record';
import { allPartLines, onePartLine, type PrintedAnswer } from '../answerParts';
import { checkAgainLine, lastCheckNoteLine, PASSED_SINCE, TIER_WORD, type Lateness } from '../copy';
import { outsideRoleSentence } from '../outsideRole';
import type { RowRef } from '../resolve';
import { leftOut, type EndedOnPaper, type OpenQuestion, type PaperAnswer, type PaperFinding, type PaperProject } from '../stageView';
import type { UseValue } from '@/lib/question/needsUse';
import { OPEN_COPY as C } from './copy';

/**
 * The lines that a document prints about an open question, a decision, its end, a closed question and finished work, one writer for the plan,
 * the cards and the working report. The states and days are those of `stageView`; the sentences are `OPEN_COPY`. Days are written in the
 * platform's zone, as on the findings pages, so a last day and the day a decision ended agree with them.
 */

/** What a block needs to know of the document it stands in. */
export interface Paper {
  /** One evidence item as this document prints it. */
  evidence: (e: EvidenceItemView) => string;
  /** A typed text of a row: the text, the line that stands for an erased one, or null where none was typed. */
  text: (table: 'accepted_risks' | 'findings' | 'mitigation_versions', id: string, field: string, value: string | null) => string | null;
  /** The field that holds the block of a question's problem, or null where this document has none. */
  see: (questionId: string) => string | null;
  /** The field that lists what cannot be found out. */
  limitField: string | null;
  /** The day on which a document is made of a seal; null for a draft, whose states are of its own day. */
  madeOn: CalendarDate | null;
}
export interface Lines { lines: string[]; sources: RowRef[] }

export const day = (at: UtcInstant | CalendarDate): string => formatDay(at, PLATFORM_ZONE);
export const sentences = (...all: Array<string | null | false>): string => all.filter((s) => typeof s === 'string').join(' ');
export const joined = (all: readonly Lines[]): Lines => ({ lines: all.flatMap((l) => l.lines), sources: all.flatMap((l) => l.sources) });
const evidenceSources = (e: EvidenceItemView): RowRef[] => [null, ...(e.kind === 'file' ? ['fileName'] : ['url', 'label'])].map((field) => ({ sourceTable: 'evidence', sourceId: e.id, field }));

const printed = (q: OpenQuestion, a: PaperAnswer): PrintedAnswer => {
  if (a.question === undefined) throw new Error(`documents: question ${q.questionId} is not in its own content ${a.semver}`);
  return { row: a.row, own: a.question, asked: q.asked ?? a.question, textsErasedOn: a.partTextsErased?.erasedOn ?? null };
};
function partsOf(q: OpenQuestion, a: PaperAnswer): Lines {
  const { lines, texts } = allPartLines(printed(q, a));
  return { lines, sources: texts ? [{ sourceTable: 'decision_versions', sourceId: a.id, field: 'partTexts' }] : [] };
}
const wordOf = (a: PaperAnswer): string => {
  if (a.word === null) throw new Error(`documents: answer ${a.id} has no word`);
  return a.word;
};

const boxesOf = (q: OpenQuestion, a: PaperAnswer, brief: boolean): Lines => (brief ? { lines: resultOf(q, a), sources: [] } : partsOf(q, a));
/** The boxes of a check beside those of a problem: what the version does not ask is said once, whatever number of checks print. */
function boxesOnce(q: OpenQuestion, a: PaperAnswer, brief: boolean): Lines {
  const said = new Set(q.found === null ? [] : (q.asked ?? q.found.last.question)?.heldParts?.flatMap((h) => h.sentence ?? []));
  const { lines, sources } = boxesOf(q, a, brief);
  return { lines: lines.filter((l) => !said.has(l)), sources };
}
/** The last check that gave too little information, unless `printedId`, the answer that prints whole, is that check. */
function lastCheck(q: OpenQuestion, printedId: string | null, brief = false): Lines {
  return q.little === null || q.little.id === printedId ? { lines: [], sources: [] }
    : joined([{ lines: [C.lastCheck(day(q.little.at))], sources: [] }, boxesOnce(q, q.little, brief)]);
}
/** The question in its own words, for one that is closed: the sentence says what was open. */
export function wordsOf(q: OpenQuestion): string {
  const asked = q.asked ?? q.raised.question;
  if (asked === undefined) throw new Error(`documents: question ${q.questionId} of item ${q.id} is in none of the versions that asked it`);
  return asked.text;
}

/**
 * One open question, without its mitigations. `brief`: for a page that gives an overview. Of an answer it prints what the check showed and leaves
 * the other boxes out, of a decision until when it holds and why, and it does not say since when the question counts as open.
 */
export function questionLines(q: OpenQuestion, p: Paper, brief = false): Lines {
  const out: Lines[] = [];
  const say = (...lines: Array<string | null | false>) => out.push({ lines: lines.filter((l) => typeof l === 'string'), sources: [] });
  say(C.question(q.sentence, q.questionId, q.tier === null ? null : TIER_WORD[q.tier]));
  if (q.found !== null) {
    const [first, last] = [day(q.found.first.at), day(q.found.last.at)];
    say(C.reported(first, last === first ? null : last));
    out.push(boxesOf(q, q.found.last, brief));
    say(q.unchecked && C.notCheckedSince, q.unfinished && C.unfinished);
  }
  out.push(lastCheck(q, q.latest.id, brief));
  // Under a decision the question is off the list, so nothing says that it is open, or since when.
  if (q.latest.withdrawn) say((q.state === 'open' ? C.withdrawnOpen : C.withdrawn)(day(q.latest.at)));
  else if (q.latest.id !== q.found?.last.id) {
    say(C.answer(wordOf(q.latest), day(q.latest.at)), q.noResult && C.noResult);
    if (q.latest.result === 'too_little') out.push(boxesOnce(q, q.latest, brief));
  }
  if (!brief && q.state === 'open' && q.since !== null) say(C.since(day(q.since.at), q.since.because, q.since.stage === null ? null : stageWord(q.since.stage)));
  const stands = q.decision ?? q.part;
  out.push(brief && stands !== null ? briefDecision(stands, p, q.state) : decisionsOf(q, p));
  if (q.limit !== null) say(sentences(C.limit(day(q.limit.receivedAt)), p.limitField !== null && C.see(p.limitField)));
  return joined(out);
}

/** The decision that stands on a question, or how the last one ended. */
export function decisionsOf(q: OpenQuestion, p: Paper): Lines {
  const stands = q.decision ?? q.part;
  if (stands !== null) return decisionLines(stands, p, q.state);
  return { lines: endLines(q), sources: [] };
}

function decider(d: ItemDecisionView): string {
  if (d.decidedBy === null) throw new Error(`documents: decision ${d.id} names nobody who decided`);
  return accepterLine({ acceptedBy: d.decidedBy, accepterRole: d.deciderRole });
}
const enteredBy = (d: ItemDecisionView): string => accepterLine({ acceptedBy: { kind: 'member', user: d.enteredBy }, accepterRole: d.enteredByRole });

/** The first line of a decision that stands: that it does, and until when. */
function holds(d: ItemDecisionView, p: Paper, state?: OpenQuestion['state']): string {
  const last = d.lastDay === null ? null : day(d.lastDay);
  const passed = d.lastDay !== null && p.madeOn !== null && d.lastDay < p.madeOn && C.passed;
  switch (d.kind) {
    case 'accepted':
      if (last === null || d.bearer === null) throw new Error(`documents: acceptance ${d.id} has no last day or does not say who is affected`);
      return sentences(C.accepted(last), d.bearer === 'project' && C.endsInUseSooner, passed);
    case 'exception': return sentences(d.covers === 'all' || d.covers === null ? C.exception(last, d.waiver === true) : C.exceptionPart(last, d.waiver === true, d.covers, state !== 'later'), passed);
    case 'not_examining': return sentences(C.notExamining(last), C.endsInUse(last), passed);
    case 'cannot_establish': return C.limit(day(d.receivedAt));
    default: throw new Error(`documents: decision ${d.id} of the kind ${d.kind} does not stand for a time`);
  }
}
/** A decision that stands, in short: until when it holds, and why. An exception has no reason; it has the body that granted it. */
export function briefDecision(d: ItemDecisionView, p: Paper, state?: OpenQuestion['state']): Lines {
  const { reason, body, leavesOpen } = d.texts ?? {};
  return { lines: [
    holds(d, p, state), ...(leavesOpen === undefined ? [] : [C.unknown(leavesOpen)]), ...(body === undefined ? [] : [C.grantedBy(body, d.decidedOn === null ? null : day(d.decidedOn))]),
    ...(reason === undefined ? [] : [C.reason(reason)]), ...(d.textsErased === null ? [] : [C.textsErased(day(d.textsErased.erasedOn))]),
  ], sources: [] };
}

/** A decision that stands, whole: what holds until when, for whom, by whom, why, and the record behind it. `state`: of the question that an exception for a part leaves open. */
export function decisionLines(d: ItemDecisionView, p: Paper, state?: OpenQuestion['state']): Lines {
  const lines: string[] = [];
  const text = (field: string, line: (t: string) => string): void => { const t = d.texts?.[field]; if (t !== undefined) lines.push(line(t)); };
  const decidedOn = d.decidedOn === null ? null : day(d.decidedOn);
  const decided = (dated: boolean): void => {
    lines.push(C.decidedBy(`${decider(d)}${dated ? C.recordedOn(day(d.receivedAt)) : ''}`));
    if (d.decidedBy?.kind === 'outside_role') lines.push(outsideRoleSentence(d.enteredBy.name, d.decidedBy.role));
  };
  switch (d.kind) {
    case 'accepted': {
      lines.push(holds(d, p), C.bearer[d.bearer as NonNullable<typeof d.bearer>]);
      if (d.bearer === 'project' && decidedOn !== null) lines.push(C.decidedOn(decidedOn));
      const [who, whom] = [d.texts?.inCharge, d.texts?.onBehalfOf];
      if (d.bearer === 'other_people') lines.push(who === undefined || whom === undefined ? C.inChargeErased(decidedOn) : C.inCharge(who, whom, decidedOn));
      decided(true);
      text('reason', C.reason);
      text('reference', C.reference);
      break;
    }
    case 'exception':
      lines.push(holds(d, p, state));
      if (d.texts?.body !== undefined) lines.push(C.grantedBy(d.texts.body, decidedOn));
      else if (decidedOn !== null) lines.push(C.grantedErased(decidedOn));
      text('coverage', C.covers);
      text('reference', C.reference);
      break;
    case 'not_examining':
      lines.push(holds(d, p));
      text('goOnWithout', C.until);
      text('bringBack', C.bringBack);
      text('reason', C.reason);
      decided(true);
      break;
    case 'no_longer_applies':
      if (d.code === 'recorded_by_mistake') lines.push(C.byMistake(day(d.receivedAt), d.enteredBy.name));
      else lines.push(C.noLonger(day(d.receivedAt), enteredBy(d)), C.stopped);
      text('reason', C.reason);
      if (d.decidedBy !== null && (d.decidedBy.kind === 'outside_role' || d.decidedBy.user.userId !== d.enteredBy.userId)) decided(false);
      break;
    case 'cannot_establish':
      lines.push(holds(d, p));
      text('leavesOpen', C.unknown);
      text('reason', C.reason);
      if (d.goOn !== null) lines.push(goOn(d));
      if (d.lookAgainOn !== null) lines.push(C.checkOn(day(d.lookAgainOn)));
      decided(false);
      break;
    case 'ended': throw new Error(`documents: row ${d.id} ends a decision and is none itself`);
    default: { const never: never = d.kind; throw new Error(`documents: no words for a decision of the kind ${JSON.stringify(never)}`); }
  }
  if (d.evidence !== null) lines.push(C.record(p.evidence(d.evidence)));
  else if (d.kind === 'exception') lines.push(C.toConfirm(d.waiver === true));
  if (d.kind === 'exception') lines.push(C.recordedBy(enteredBy(d), day(d.receivedAt)));
  if (d.textsErased !== null) lines.push(C.textsErased(day(d.textsErased.erasedOn)));
  return { lines, sources: [{ sourceTable: 'item_decisions', sourceId: d.id, field: 'texts' }, ...(d.evidence === null ? [] : evidenceSources(d.evidence))] };
}
function goOn(d: ItemDecisionView): string {
  if (!Object.hasOwn(C.goOn, d.goOn as string)) throw new Error(`documents: no words for "${d.goOn}", what the team of ${d.id} does now`);
  return C.goOn[d.goOn as keyof typeof C.goOn];
}

const was = (d: ItemDecisionView): string => {
  if (d.kind !== 'accepted' && d.kind !== 'exception' && d.kind !== 'not_examining') throw new Error(`documents: decision ${d.id} of the kind ${d.kind} cannot have ended`);
  return C.was[d.waiver === true ? 'waiver' : d.kind](day(d.receivedAt));
};
const lastDayOf = (d: ItemDecisionView): string => {
  if (d.lastDay === null) throw new Error(`documents: decision ${d.id} ended by a last day that it does not have`);
  return day(d.lastDay);
};
function endedSentence({ decision: d, how, on }: { decision: ItemDecisionView; how: Exclude<EndedOnPaper['how'], 'answer'>; on: UtcInstant }): string {
  const end = how === 'last_day' ? C.ended.last_day(lastDayOf(d)) : how === 'no_stage' ? C.ended.no_stage : C.ended[how](day(on));
  return sentences(was(d), end);
}
/**
 * How a question's last decision ended. The end of a waiver prints in every state of the question, however it came about, because the answer
 * beside it can still say that a body waived what was missing. Of the others, an end by a person or by a later answer is left out: the state
 * says what holds now.
 */
function endLines(q: OpenQuestion): string[] {
  if (q.waiver !== null) {
    const { decision: d, how, on } = q.waiver;
    return [sentences(was(d), how === 'last_day' ? C.waiverLastDay(lastDayOf(d)) : C.waiverEnded(day(on)), q.over === null && C.notSettled)];
  }
  if (q.ended === null) return [];
  const { decision, how, on } = q.ended;
  return how === 'answer' || how === 'person' ? [] : [endedSentence({ decision, how, on })];
}

/** Why a question is closed. */
export function closedLines(q: OpenQuestion, p: Paper): Lines {
  if (q.over === null) throw new Error(`documents: question ${q.questionId} of item ${q.id} is not closed`);
  const o = q.over;
  const see = (): string | null => { const f = p.see(q.questionId); return f === null ? null : C.see(f); };
  // The question's own words say nothing of the problem.
  const had = q.found === null ? null : C.hadProblem(day(q.found.last.at));
  let own: Lines;
  switch (o.why) {
    case 'settled': own = { lines: [sentences(C.settled(wordOf(o.answer), day(o.answer.at)), had), ...resultOf(q, o.answer)], sources: [] }; break;
    case 'found': own = { lines: [sentences(C.problem(day(o.answer.at)), see())], sources: [] }; break;
    case 'not_applicable': own = { lines: [sentences(C.answered(wordOf(o.answer), day(o.answer.at)), had)], sources: [] }; break;
    case 'personal_data': own = { lines: [C.scope], sources: [] }; break;
    case 'other_form': own = { lines: [C.otherForm(day(o.answer.at), o.answer.semver)], sources: [] }; break;
    case 'withdrawn': {
      const again = o.since === null ? [] : o.since.result === 'concern' ? [C.answeredProblem(wordOf(o.since), day(o.since.at)), see()] : [C.answered(wordOf(o.since), day(o.since.at))];
      own = { lines: [sentences(C.withdrawn(day(o.answer.at)), ...again)], sources: [] };
      break;
    }
    case 'no_longer': case 'by_mistake': own = joined([decisionLines(o.decision, p), { lines: had === null ? [] : [had], sources: [] }, { lines: leftOut(q) ? [] : [q.latest.withdrawn ? C.withdrawn(day(q.latest.at)) : C.answeredAgain(wordOf(q.latest), day(q.latest.at))], sources: [] }]); break;
    default: { const never: never = o; throw new Error(`documents: no words for a question closed by ${JSON.stringify(never)}`); }
  }
  return joined([own, { lines: endLines(q), sources: [] }]);
}
const resultOf = (q: OpenQuestion, a: PaperAnswer): string[] => (a.result === null ? [] : [onePartLine(printed(q, a), 'result').text]);

/** A problem that nobody cleared, in one line; null where the question holds none. */
export function problemLine(q: OpenQuestion): string | null {
  if (q.over !== null || q.found === null) return null;
  const open = q.state === 'open';
  return sentences(C.problem(day(q.found.last.at)), open && C.stillOpen, open && q.unchecked && C.notCheckedSince);
}

/**
 * What stands beside an answer that a card prints: a problem that nobody cleared, whatever was answered after it; the decision or its
 * end, that it no longer applies among them; and that something cannot be found out. `questions`: of this one question. `printedId`: the answer above, whose parts are printed already; null where there is none.
 */
export function besideLines(questions: readonly OpenQuestion[], printedId: string | null, limit: ItemDecisionView | null, p: Paper): Lines {
  const out = questions.map((q): Lines => {
    if (leftOut(q)) return closedLines(q, p);
    if (q.over !== null) return { lines: endLines(q), sources: [] };
    const problem = problemLine(q);
    if (problem === null || q.found === null) return joined([lastCheck(q, printedId), decisionsOf(q, p)]);
    const { last } = q.found;
    return joined([{ lines: [problem], sources: [] }, last.id === printedId ? { lines: [], sources: [] } : partsOf(q, last), lastCheck(q, printedId), decisionsOf(q, p)]);
  });
  return joined([...out, ...(limit === null ? [] : [decisionLines(limit, p)])]);
}

/** The last acceptance of a whole finding: whole while it stands, or `brief`, and what undid it once it does not. `at`: the moment whose day a last day is compared with (`daysAsOf`). */
export function acceptanceLines(f: PaperFinding, at: UtcInstant, p: Paper, brief = false): Lines {
  const a = f.acceptance;
  if (a === null) throw new Error(`documents: finding ${f.id} was never accepted`);
  const over = a.end !== null && (a.end.how === 'reopened' || a.end.how === 'withdrawn') ? C.acceptanceOver(a.end.how, day(a.end.at)) : null;
  if (over !== null) return { lines: [over], sources: [] };
  if (a.kind === 'decision') return a.end === null ? withMoved(f, (brief ? briefDecision : decisionLines)(a.decision, p)) : { lines: [endedSentence({ decision: a.decision, how: a.end.how as Exclude<EndedOnPaper['how'], 'answer'>, on: a.end.at })], sources: [] };
  return withMoved(f, olderLines(a.risk, at, p));
}
/** Some of the questions of a finding from before findings had types can stand on newer findings, which the acceptance does not reach. */
function withMoved(f: PaperFinding, own: Lines): Lines {
  if (f.moved.length === 0) return own;
  const moved = f.moved.map((m) => C.movedOne(m.question, day(m.at))).join(', ');
  if (f.short.length === 0) return { lines: [C.coversNothing(moved)], sources: [] };
  return { lines: [sentences(C.coversLess(moved), C.stillCovers(f.short.join(', '))), ...own.lines], sources: own.sources };
}
function olderLines(r: AcceptedRiskView, at: UtcInstant, p: Paper): Lines {
  const reason = p.text('accepted_risks', r.id, 'reason', r.reason);
  if (reason === null) throw new Error(`documents: accepted risk ${r.id} has no reason and no tombstone for it`);
  const note = p.text('accepted_risks', r.id, 'lookAgainNote', r.lookAgainNote);
  const source = (field: string): RowRef => ({ sourceTable: 'accepted_risks', sourceId: r.id, field });
  const again = r.lookAgainOn;
  return {
    lines: [
      ...(again === null ? [C.acceptedNoDay(day(r.receivedAt))] : []),
      `Accepted by: ${accepterLine(r)}`,
      ...(r.acceptedBy.kind === 'outside_role' ? [outsideRoleSentence(r.enteredBy.name, r.acceptedBy.role)] : []),
      C.reason(reason),
      ...(again === null ? [] : [again < eatDate(new Date(at)) ? `${checkAgainLine(day(again))}. ${C.dayPassed}` : checkAgainLine(day(again))]),
      ...(note === null ? [] : [lastCheckNoteLine(note)]),
    ],
    sources: [source('reason'), ...(note === null ? [] : [source('lookAgainNote')])],
  };
}

/** What a mitigation adds to its own lines: whom outside the team it depends on, and once it is done, whether a second person said so. */
export function mitigationNotes(m: MitigationVersionView, p: Pick<Paper, 'text'>): Lines {
  const who = p.text('mitigation_versions', m.id, 'heldBy', m.heldBy);
  const lines = who === null ? [] : [C.dependsOn(who, m.askedOn === null ? null : day(m.askedOn))];
  if (m.status === 'done') {
    const c = m.confirmation;
    lines.push(c === null ? C.notConfirmed : C.confirmed(accepterLine({ acceptedBy: { kind: 'member', user: c.by }, accepterRole: c.byRole }), day(c.receivedAt)));
  }
  return { lines, sources: who === null ? [] : [{ sourceTable: 'mitigation_versions', sourceId: m.id, field: 'heldBy' }] };
}
/** A mitigation in one line, under a finding that is not open. `what`: its text as the document prints it. `status`: its word. */
export const mitigationLine = (m: MitigationVersionView, what: string, status: string, late: Lateness): string =>
  `${C.mitigation(what, m.owner.name, day(m.dueDate), late === 'overdue' ? `${status}, ${C.overdue}` : status)}${late === 'passed_since' ? ` ${PASSED_SINCE}` : ''}`;

/** Where a question of a finding stands after work on it was recorded as done, at `doneAt`. `named`: with the question's words, for a list that does not print them. */
export function workLine(q: OpenQuestion, doneAt: UtcInstant, named = false): string {
  const W = C.work;
  const line = (what: string): string => W.line(named ? W.named(q.questionId, wordsOf(q)) : q.questionId, what);
  const o = q.over;
  if (o !== null) {
    switch (o.why) {
      case 'settled': return line(W.settled(day(o.answer.at)));
      case 'found': return line(W.found);
      case 'not_applicable': return line(W.notApplicable(wordOf(o.answer), day(o.answer.at)));
      case 'personal_data': return line(W.scope);
      case 'other_form': return line(W.otherForm(day(o.answer.at)));
      case 'withdrawn': return line(W.withdrawn(day(o.answer.at)));
      case 'no_longer': return line(W.noLonger);
      case 'by_mistake': return line(W.byMistake);
      default: { const never: never = o; throw new Error(`documents: no words for a question closed by ${JSON.stringify(never)}`); }
    }
  }
  const d = q.decision;
  if (d !== null) {
    const last = d.lastDay === null ? null : day(d.lastDay);
    if (d.kind === 'accepted') return line(W.accepted(lastDayOf(d)));
    return line(d.kind === 'exception' ? W.exception(last, d.waiver === true) : W.notExamining(last));
  }
  if (q.state === 'later') return line(W.later);
  const since = (a: PaperAnswer): boolean => Date.parse(a.at) > Date.parse(doneAt);
  // Of a problem, only a check counts: an answer that says nothing of one leaves the problem as it was reported.
  if (q.found !== null && (q.unchecked || !since(q.latest))) return line(W.notChecked);
  if (q.latest.withdrawn) return line(W.withdrawnOpen(day(q.latest.at)));
  return line(since(q.latest) ? W.stillOpen(day(q.latest.at)) : W.notAnswered);
}

/** The facts of the project's form that the states of a stage rest on. */
export function factLines({ stage, setBackFrom, dataCollectionStarted, archivedAt, use }: PaperProject): string[] {
  const word = stage?.value ?? null;
  const at = word === null || stage === null ? C.noStage
    : stage.by === null ? C.stageUnsigned(stageWord(word)) : C.stage(stageWord(word), day(stage.at), stage.by.name);
  return [sentences(at, setBackFrom !== null && C.setBack(stageWord(setBackFrom))), C.data(dataCollectionStarted),
    ...(use === null || use.value === null ? [] : [C.onUse(use.value as UseValue, use.by === null ? null : { name: use.by.name, day: day(use.at) })]), ...(archivedAt === null ? [] : [C.archived(day(archivedAt))])];
}
export function stageWord(stage: string): string {
  if (!Object.hasOwn(LIFECYCLE_STAGE_WORDS, stage)) throw new Error(`documents: no word for the development stage "${stage}"`);
  return LIFECYCLE_STAGE_WORDS[stage];
}
