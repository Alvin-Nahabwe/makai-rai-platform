import type { DuePoint, ItemType } from '@/lib/findings/itemState';
import type { DecisionBearer, ExceptionCovers } from '@/types/api';
import type { UseValue } from '@/lib/question/needsUse';
import type { Stage } from '@/types/record';

/**
 * What a document says about an open question, a decision, its end and finished work (FR-DOC-01). In the third person: a document is read by
 * people outside the team, and what it prints is the team's own statement. The findings pages say the same to the team in their own words
 * (lib/findings/items/copy.ts). "Settled" stands for a clean result, or a "Yes" where no result is asked, and for nothing else.
 */
const until = (day: string | null): string => (day === null ? ', with no last day' : ` until ${day}`);

/** What the project's form says on use, inside a sentence. */
const USE_SAID: Readonly<Record<UseValue, string>> = {
  yes: 'somebody has used the system or will', nobody: 'nobody has used the system and nobody will', undecided: 'the team has not decided yet whether anybody will use the system',
};

export const OPEN_COPY = Object.freeze({
  /** `tier`: null where it is said elsewhere, or where no version at hand asks the question. */
  question: (sentence: string, code: string, tier: string | null): string => `${sentence.replace(/\.$/, '')} (${code}).${tier === null ? '' : ` ${tier}.`}`,
  reported: (first: string, last: string | null): string => `The team reported this problem on ${first}${last === null ? '' : `, and again on ${last}`}.`,
  notCheckedSince: 'Not checked again since.',
  unfinished: 'The check is not finished.',
  answer: (word: string, day: string): string => `Answer: "${word}", on ${day}.`,
  noResult: 'Result: not recorded.',
  /** Over what a check with too little information said, where a later answer says nothing of a check. */
  lastCheck: (day: string): string => `The team last checked this on ${day}.`,
  withdrawnOpen: (day: string): string => `The answer was withdrawn on ${day}. This stays open until a new answer settles it.`,
  since: (day: string, because: 'stage' | 'no_stage' | 'data', stage: string | null): string => (because === 'no_stage'
    ? `Since ${day} the project form has given no development status, so this is not held back as not due yet.`
    : because === 'data' ? `Its moment came on ${day}, when the project form said that data collection has started.`
      : `Its moment came on ${day}, when the project form gave the development status "${stage}".`),
  see: (field: string): string => `See ${field}.`,

  // A decision that stands.
  recordedOn: (day: string): string => `, recorded on ${day}`,
  decidedOn: (day: string): string => `Decided on ${day}.`,
  accepted: (day: string): string => `Accepted as a risk until ${day}.`,
  endsInUseSooner: 'This decision ends sooner if people start to use the system.',
  bearer: Object.freeze({ project: 'Affected if it goes wrong: the project itself.', other_people: 'Affected if it goes wrong: other people.' } satisfies Record<DecisionBearer, string>),
  inCharge: (who: string, whom: string, day: string | null): string =>
    `Accepted by: ${who}, on behalf of ${whom}${day === null ? '' : `, on ${day}`}. This is the team's own entry. The platform does not record whether that person saw it.`,
  inChargeErased: (day: string | null): string => `Accepted for other people${day === null ? '' : `, on ${day}`}.`,
  exception: (day: string | null, waiver: boolean): string => `Under ${waiver ? 'a waiver' : 'an exception'}${until(day)}.`,
  exceptionPart: (day: string | null, waiver: boolean, covers: Exclude<ExceptionCovers, 'all'>, due: boolean): string => (covers === 'part'
    ? `${waiver ? 'A waiver' : 'An exception'} covers a part of this${until(day)}. ${due ? 'The rest is open.' : 'The rest is not due yet.'}`
    : `${waiver ? 'A waiver' : 'An exception'} was recorded${day === null ? until(day) : `. It holds until ${day}`}. The team is not sure that it covers everything.`),
  grantedBy: (body: string, day: string | null): string => `Granted by: ${body}${day === null ? '' : `, on ${day}`}`,
  grantedErased: (day: string): string => `Granted on ${day}`,
  covers: (what: string): string => `It covers: ${what}`,
  toConfirm: (waiver: boolean): string => `To confirm: no letter is linked. Only the team's word stands for this ${waiver ? 'waiver' : 'exception'}.`,
  notExamining: (day: string | null): string => `The team decided not to examine this${day === null ? ' for now' : ` until ${day}`}.`,
  /** A decision that has a last day too ends sooner. */
  endsInUse: (day: string | null): string => (day === null ? 'This decision ends when people start to use the system.' : 'This decision ends sooner if people start to use the system.'),
  until: (what: string): string => `Until then: ${what}`,
  bringBack: (what: string): string => `To be examined after all if: ${what}`,
  noLonger: (day: string, who: string): string => `No longer applies, recorded on ${day} by ${who}.`,
  stopped: 'The team says that the project stopped doing what this question is about.',
  byMistake: (day: string, who: string): string => `Listed by mistake, recorded on ${day} by ${who}.`,
  limit: (day: string): string => `The team recorded on ${day} that this cannot be found out any more.`,
  unknown: (what: string): string => `What stays unknown: ${what}`,
  goOn: Object.freeze({
    gap_stated: 'What the team will do: keep using the system, and say in its documents that this is not known.', replace: 'What the team will do: replace the system.', retire: 'What the team will do: stop using the system.',
  }),
  checkOn: (day: string): string => `The team will ask again on ${day} whether it can be found out.`,
  decidedBy: (who: string): string => `Decided by: ${who}`,
  recordedBy: (who: string, day: string): string => `Recorded by: ${who}, on ${day}`,
  reason: (text: string): string => `Reason: ${text}`,
  reference: (text: string): string => `Reference: ${text}`,
  record: (item: string): string => `Record: ${item}`,
  textsErased: (day: string): string => `The texts of this decision were erased on ${day} at the organisation's request.`,
  passed: 'Its last day passed before this document was made.',

  // A decision that does not count any more: what it was, then how it ended.
  was: Object.freeze({
    accepted: (day: string): string => `It was accepted as a risk on ${day}.`,
    exception: (day: string): string => `An exception was recorded on ${day}.`,
    waiver: (day: string): string => `A waiver was recorded on ${day}.`,
    not_examining: (day: string): string => `The team decided on ${day} not to examine it.`,
  }),
  ended: Object.freeze({
    last_day: (day: string): string => `That ended after ${day}, its last day.`,
    first_use: (day: string): string => `That ended on ${day}, when the project form said that the system is in use.`,
    no_stage: 'That does not count at the moment, because the project form gives no development status.',
    worse: (day: string): string => `That ended on ${day}, because the team said that the problem is, or may be, worse.`,
    not_all: (day: string): string => `That ended on ${day}, because the team said that it does not, or may not, cover everything still missing.`,
    person: (day: string): string => `The team ended that on ${day}.`,
  }),
  waiverEnded: (day: string): string => `It ended on ${day}.`,
  waiverLastDay: (day: string): string => `It ended after ${day}, its last day.`,
  notSettled: 'This question is not settled.',
  /** An acceptance of a whole finding that the finding outlived. */
  acceptanceOver: (how: 'reopened' | 'withdrawn', day: string): string => `This acceptance no longer holds. The finding was ${how === 'reopened' ? 'opened again' : 'withdrawn'} on ${day}.`,
  /** Of finished work, in a stage whose findings have no types. */
  workOver: (how: 'reopened' | 'withdrawn', day: string): string => `After this mitigation, the finding was ${how === 'reopened' ? 'opened again' : 'withdrawn'} on ${day}.`,
  movedOne: (code: string, day: string): string => `${code} (on a newer finding since ${day})`,
  coversNothing: (codes: string): string => `This acceptance no longer covers anything: ${codes}.`,
  coversLess: (codes: string): string => `This acceptance no longer covers ${codes}.`,
  stillCovers: (codes: string): string => `It still covers ${codes}.`,
  acceptedNoDay: (day: string): string => `Accepted on ${day} with no last day. The platform did not ask then who is affected if it goes wrong.`,
  dayPassed: 'That day has passed.',

  // A closed question.
  settled: (word: string, day: string): string => `Settled: the team answered "${word}" on ${day}.`,
  answered: (word: string, day: string): string => `The team answered "${word}" on ${day}.`,
  /** Under a decision that took the question off the list. */
  answeredAgain: (word: string, day: string): string => `After this decision, the team answered "${word}" on ${day}.`,
  answeredProblem: (word: string, day: string): string => `The team answered "${word}" on ${day} and reported a problem.`,
  problem: (day: string): string => `The team reported a problem on ${day}.`,
  noLongerApplies: 'No longer applies.',
  hadProblem: (day: string): string => `The team had reported a problem on ${day}.`,
  stillOpen: 'It is still open.',
  /** Beside an answer. */
  noRecord: 'The team reports this; no record is linked.',
  disputedNo: 'The team answered No to the personal data question, and the project form says that personal data is used. The two do not agree, so this question is still asked.',
  scope: 'Not asked any more: the team answered No to the personal data question.',
  otherForm: (day: string, version: string): string => `On ${day} it was answered when the question was of another kind (version ${version} of the questions).`,
  withdrawn: (day: string): string => `The answer was withdrawn on ${day}.`,

  /** Where a question of a finding stands after work on it was finished, after the question's code; with its words where they do not stand just above. */
  work: Object.freeze({
    line: (code: string, what: string): string => `${code}: ${what}`,
    named: (code: string, question: string): string => `${code}, "${question}"`,
    notAnswered: 'not answered again since, so still open.',
    notChecked: 'no new check since, so the problem is still open.',
    withdrawnOpen: (day: string): string => `the answer was withdrawn on ${day}, still open.`,
    stillOpen: (day: string): string => `answered again on ${day}, still open.`,
    accepted: (day: string): string => `accepted as a risk until ${day}.`,
    exception: (day: string | null, waiver: boolean): string => `under ${waiver ? 'a waiver' : 'an exception'}${until(day)}.`,
    notExamining: (day: string | null): string => (day === null ? 'not examined for now.' : `not examined, until ${day}.`),
    later: 'not due yet.',
    settled: (day: string): string => `settled on ${day}.`,
    found: 'a problem was found.',
    notApplicable: (word: string, day: string): string => `answered "${word}" on ${day}.`,
    scope: 'not asked any more.',
    otherForm: (day: string): string => `answered as another kind of question on ${day}.`,
    withdrawn: (day: string): string => `answer withdrawn on ${day}.`,
    noLonger: 'no longer applies.',
    byMistake: 'listed by mistake.',
    /** A finding with no question on the list: its own state stands there. */
    finding: (state: string): string => `The finding it was for: ${state}.`,
  }),
  mitigation: (what: string, name: string, day: string, status: string): string => `Mitigation: ${/[.?!]$/.test(what) ? what : `${what}.`} Assigned to ${name}, due ${day}, ${status}.`,
  overdue: 'overdue',
  dependsOn: (who: string, day: string | null): string => `Depends on: ${who}${day === null ? '' : `, asked on ${day}`}`,
  confirmed: (who: string, day: string): string => `Confirmed by ${who}, on ${day}, that this work was done.`,
  notConfirmed: 'Not confirmed by a second person.',

  // The facts of the project's form that the states rest on.
  stage: (word: string, day: string, name: string): string => `Development status: ${word}, stated on ${day} by ${name}.`,
  stageUnsigned: (word: string): string => `Development status: ${word}, from the project form. The platform did not keep since when.`,
  noStage: 'The project form gives no development status, so no question can wait as not due yet.',
  setBack: (word: string): string => `It was set back from ${word}.`,
  data: (started: boolean | null): string => `Data collected or received: ${started === null ? 'not stated' : started ? 'yes' : 'not yet'}.`,
  onUse: (value: UseValue, said: { name: string; day: string } | null): string => `Use: ${USE_SAID[value]}${said === null ? '' : `, stated on ${said.day} by ${said.name}`}.`,
  archived: (day: string): string => `Archived on ${day}. A last day counts as passed only if it came before that day.`,
});

/** The headings of the open findings, in the order of the findings page, each with the sentence under it. */
export const OPEN_HEADINGS = Object.freeze({
  concern: { name: 'Problems found', what: 'The team reported each of these after a check, and no later check has cleared it. Where the platform suggests a control for a problem, it is listed with that problem.' },
  required: { name: 'Not settled yet', what: 'The team cannot accept these as a risk. An exception, where one is possible, has to come from a body with the authority.' },
  not_in_place: { name: 'Not in place', what: 'These protections are missing or incomplete.' },
  unknown: { name: 'Not examined, or no clear result', what: 'The team does not know yet whether there is a problem here.' },
  general: { name: 'Not finished', what: 'Each question asks about several things together, and at least one is missing.' },
  before: { name: 'Older open findings', what: 'Listed before version 5.4.0 of the questions, when findings were not grouped by kind.' },
  team: { name: 'Raised by the team', what: 'The team wrote these down itself.' },
} satisfies Record<ItemType | 'before' | 'team', { name: string; what: string }>);

/** The moment at which a question that is not due yet counts as open. */
export const MOMENT_COPY: Readonly<Record<DuePoint, string>> = { before_data: 'When data collection or development starts', before_use: 'When testing starts', in_use: 'When the system is in use' };

const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
/** The lists of the mitigation plan and what each says when it is empty. */
export const PLAN_COPY = Object.freeze({
  open: (findings: number, questions: number): string => `${count(findings, 'open finding', 'open findings')}, ${count(questions, 'open question', 'open questions')}.`,
  dueNoAnswer: (n: number): string => (n === 0 ? 'No other question that should be answered by now is without an answer.' : `Besides these, ${n === 1 ? '1 question that should be answered by now has no answer' : `${n} questions that should be answered by now have no answer`}.`),
  notDue: (n: number): string => `${n === 1 ? '1 question is' : `${n} questions are`} not due yet.`,
  toConfirm: (n: number): string => `${n === 1 ? '1 answer still needs' : `${n} answers still need`} a result or a record.`,
  results: (n: number, of: number): string => `Of the ${count(of, 'question', 'questions')} in this stage that ${of === 1 ? 'asks' : 'ask'} what a check showed, ${n} ${n === 1 ? 'has' : 'have'} a result recorded.`,
  accepted: (n: number): string => `Accepted as a risk: ${n}.`,
  exception: (n: number): string => `Under an exception or a waiver: ${n}.`,
  notExamining: (n: number): string => `Decided not to examine: ${n}.`,
  /** Beside the numbers: they count something else than they did. */
  counting: 'From version 5.4.0 of the questions on, findings are grouped by kind, so their number cannot be compared with that of an older plan.',

  noFinding: 'No open finding is recorded.',
  noProblem: 'No problem that a check found is open.',
  problemsAccepted: (n: number, field: string | null): string => `${n === 1 ? '1 problem is' : `${n} problems are`} accepted as a risk${field === null ? '' : `: see ${field}`}.`,
  mustHaves: 'Must-have questions',
  others: 'Other questions',
  question: (code: string, text: string): string => `${code}: ${text}`,
  noneToConfirm: 'No answer is waiting for a result or a record.',
  nobody: Object.freeze({
    exception: 'an exception or a waiver', not_examining: 'a check that the team decided not to make', limit: 'something that cannot be found out',
    line: (what: readonly string[]): string => `In this stage nobody recorded ${what.length < 3 ? what.join(', or ') : `${what.slice(0, -1).join(', ')}, or ${what.at(-1)}`}.`,
  }),
  laterHeading: 'Not due yet',
  noMoment: 'No set time',
  raisedAgain: (day: string, finding: string): string => `Raised again on ${day}. See "${finding}".`,
  movedSince: (codes: string): string => `On newer findings now: ${codes}.`,
  reported: (who: string, how: string | null, day: string | null): string =>
    `Reported from outside the team, by ${who}.${how === null ? '' : ` How it reached the team: ${how}.`}${day === null ? '' : ` Day it reached the team: ${day}.`}`,

  // What changed after the seal that the document is made of.
  sealedAs: (sealed: string, since: string, stage: string | null): string =>
    `This document shows the record as it was sealed on ${sealed}. Since ${since} the project form ${stage === null ? 'gives no development status' : `gives the development status "${stage}"`}.`,
  inUseSince: (day: string): string => `On ${day}, after the seal, the project form said that the system is in use. Decisions that held only until people use the system have ended.`,
  newerSeal: (day: string): string => `A newer seal of this stage exists, made on ${day}.`,
});

/** The field of a card that holds everything open and decided in its own stage, beside the fields that print the answers. */
export const CARD_COPY = Object.freeze({
  open: 'Still open.',
  accepted: 'Accepted as a risk', exception: 'Under an exception or a waiver', notExamining: 'Decided not to examine', limits: 'Cannot be found out any more',
  acceptedWhole: (day: string | null): string => (day === null ? 'Accepted as a risk.' : `Accepted as a risk until ${day}.`),
  dueNoAnswer: (n: number): string => `${n === 1 ? '1 question that should be answered by now has no answer' : `${n} questions that should be answered by now have no answer`}.`,
  mustHavesAmong: 'Must-have:',
  noMoment: (n: number): string => (n === 1 ? '1 other question has no answer. The platform sets no time for it.' : `${n} other questions have no answer. The platform sets no time for them.`),
  otherStageOlder: (stage: Stage): string => `This document cannot say whether a check found a problem in the ${stage} stage. That stage was last sealed when the platform did not yet list problems separately.`,
  otherStage: (n: number, stage: Stage): string => `${n === 1 ? '1 open problem is' : `${n} open problems are`} recorded for the ${stage} stage. See the mitigation plan of that stage, if one was made.`,
});
