import type { StandingKind } from '@/lib/findings/decisionEnds';
import type { DuePoint } from '@/lib/findings/itemState';
import type { SectionKey } from '@/lib/findings/sections';

/** A count with its word. */
const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
/** The moment of the project's form at which a question counts as open. */
export const MOMENT: Readonly<Record<DuePoint, string>> = { before_data: 'data collection or development starts', before_use: 'testing starts', in_use: 'the system is in use' };

/** The findings pages once findings are sorted by what is the matter: the sections of the list and what stands beside each open question. */
export const FINDING_ITEMS_COPY = Object.freeze({
  list: Object.freeze({
    lead: 'What your team still has to deal with. Open a finding to see what to do. When the work is finished, answer its question again.',
    count: (findings: number, questions: number): string => `${count(findings, 'open finding', 'open findings')}${questions === 0 ? '' : `, ${count(questions, 'open question', 'open questions')}`}.`,
    stages: 'What the stages are',
    nothingOpen: 'Nothing is open now.',
    empty: 'No findings yet. One appears here when an answer shows that something is missing, when a check finds a problem, or when somebody raises one.',
    /** At the foot of the list: the number means something else than it did. */
    counting: 'Since version 5.4.0 of the questions, findings are sorted by what is the matter. Do not compare their number with an older one.',
    heading: (name: string, n: number): string => `${name} (${n})`,
    ready: 'Ready to close',
    others: 'Still open',
    elsewhere: (n: number): string => (n === 1 ? '1 more question decided like this is inside an open finding:' : `${n} more questions decided like this are inside open findings:`),
  }),
  /** Each section's heading, and the one sentence that says what it means. */
  sections: Object.freeze({
    concern: { name: 'Problems found', what: 'A check found each of these. Each stays here until a new check finds nothing that concerns your team, or until an Owner or Admin accepts the risk until a set day.' },
    required: { name: 'Not settled yet', what: 'You cannot accept these as a risk. Each stays until its answer is "Yes", or until an Owner or Admin rules it out for your project. An exception that covers everything takes a question off this list while it holds.' },
    not_in_place: { name: 'Not in place', what: 'These protections are missing or incomplete.' },
    unknown: { name: 'Not examined, or no clear result', what: 'This does not say that something is wrong. It says that your team does not know yet.' },
    general: { name: 'Not finished', what: 'Each of these questions asks about several things together, so a finding here can mean any of them.' },
    before: { name: 'Open findings from an earlier version', what: 'These were listed before findings were sorted by what is the matter. When you answer one of their questions again and something is still missing, the question moves to a new finding.' },
    team: { name: 'Raised by the team', what: 'Your team wrote these down itself. Some may follow a report from outside.' },
    again: { name: 'Decisions to check again', what: null },
    accepted: { name: 'Accepted as a risk', what: 'These are not solved. Your team decided to live with each risk until the day shown.' },
    exception: { name: 'Under an exception', what: 'A body with the authority decided that your project may go on without what is missing here. When an exception ends, its question is open again.' },
    not_examining: { name: 'Decided not to examine', what: 'Your team does not know these, and decided to go on without finding out for now.' },
    later: { name: 'Not due yet', what: 'These count as open once your project form says that their moment has come.' },
    closed: { name: 'Closed', what: null },
  } satisfies Record<SectionKey, { name: string; what: string | null }>),
  /** The two groups of "Decisions to check again", and how a decision ended that nobody ended. */
  check: Object.freeze({
    ending: { name: 'Ending soon, or just ended', what: 'Each of these ends within 30 days, or ended in the last 30. What it was about may then be open again.' },
    undated: { name: 'Accepted before every risk had a last day', what: 'These still count as closed. Each has no last day, or its day to check again has come. Accept it again with a last day, or reopen it.' },
    ended: (kind: StandingKind, how: 'last_day' | 'first_use', day: string): string => {
      const what = { accepted: 'The acceptance', exception: 'The exception', not_examining: 'The decision not to examine it' }[kind];
      return how === 'last_day' ? `${what} ended after ${day}, its last day.` : `${what} ended on ${day}, when your project form said that the system is in use.`;
    },
  }),
  /** How a question stands, said before or beside its sentence. */
  state: Object.freeze({
    open: 'Open',
    openPart: (until: string | null): string => `Still open. An exception covers a part of it${until === null ? '' : ` until ${until}`}`,
    accepted: (until: string): string => `Accepted as a risk until ${until}`,
    exception: (until: string | null): string => `Under an exception${until === null ? ', with no last day' : ` until ${until}`}`,
    not_examining: (until: string | null): string => `Decided not to examine${until === null ? '' : ` until ${until}`}`,
    later: (due: DuePoint | null): string => (due === null ? 'Not due yet' : `Counts as open once ${MOMENT[due]}`),
    settled: 'Answered since', ended: 'No longer applies', mistake: 'Listed by mistake', withdrawn: 'Answer withdrawn',
  }),
  /** Of a problem: the days of the checks that found it. */
  found: (first: string, last: string | null): string => (last === null ? `Found on ${first}` : `Found on ${first}, and again on ${last}`),
  mitigations: (open: number): string => (open === 0 ? 'No open mitigation' : count(open, 'open mitigation', 'open mitigations')),
  /** The work is recorded as done, and the answer still says that something is missing. */
  doneNotAnswered: 'A mitigation is done, but the question has not been answered again',
  movedTo: 'Moved to a newer finding:',
  /** The page of one finding: its questions, the decisions about them, and what happened to each. */
  page: Object.freeze({
    terms: 'What the words on this page mean',
    heading: 'What is in this finding',
    answerAgain: 'Answer again', openQuestion: 'Open the question',
    answered: (word: string, day: string): string => `Your team answered "${word}" on ${day}.`,
    /** Under a decision that took the question off the list. */
    answeredAgain: (word: string, day: string): string => `Your team answered "${word}" on ${day}, so the question counts again.`,
    notCheckedSince: 'Not checked again since.',
    unfinished: 'The check is not finished: your team answered "Partly".',
    /** Why a question counts as open now, by what the project's form said. */
    since: (day: string, because: 'stage' | 'no_stage' | 'data', stage: string | null): string => (because === 'no_stage'
      ? `It counts as open since ${day}, because your project form gives no development stage since then.`
      : because === 'data' ? `It counts as open since ${day}, when your project form said that data collection has started.`
        : `It counts as open since ${day}, when your project form gave the stage "${stage}".`),
    noStage: 'Your project form gives no development stage, so no question is kept back as not due yet. Choose the stage in the project form.',
    projectForm: 'Open the project form',
    /** What settles an open question, by the finding's type. `unknownNoResult`: the question does not ask what the check showed. */
    settles: Object.freeze({
      concern: 'This closes when a new check finds nothing that concerns your team, and you record that result. It also closes when an Owner or Admin answers "Not applicable".',
      required: 'This closes when the answer is "Yes", or "Not applicable" from an Owner or Admin.',
      not_in_place: 'This closes when the answer is "Yes" or "Not applicable".',
      unknown: 'This closes when the check is finished and you record its result, or when the answer is "Not applicable". "Yes" without a result leaves it open.',
      unknownNoResult: 'This closes when the check is finished and the answer is "Yes", or when the answer is "Not applicable".',
      general: 'This closes when the answer is "Yes" or "Not applicable".',
    }),
    withdrawnStays: 'The answer was withdrawn. The question stays here until it is answered again.',
    settledOn: (word: string, day: string): string => `Your team answered "${word}" on ${day}.`,
    withdrawnOn: (day: string): string => `The answer was withdrawn on ${day}.`,
    scope: 'It is not asked any more, because your team answered that the project uses no personal data.',
    /** The panel that shows a decision. */
    decision: Object.freeze({
      affected: 'Who is affected if it goes wrong', project: 'Our own project. This ends when people start to use the system.',
      others: 'Other people', inCharge: 'Accepted for them by', behalf: 'For whom', on: (what: string, day: string): string => `${what}, on ${day}`,
      decidedBy: 'Decided by', why: 'Why', lastDay: 'Last day', noLastDay: 'None', reference: 'Reference', record: 'Linked record',
      grantedBy: 'Granted by', covers: 'It covers', all: 'Covers everything still missing',
      coversWord: Object.freeze({ all: 'Yes', part: 'No, only a part', not_sure: 'Not sure' }),
      toConfirm: 'To confirm', noRecord: 'No letter is linked. Only your team\'s word stands for this.',
      goOnWithout: 'What your team does until then', bringBack: 'Look at it again if', ends: 'Ends', endsInUse: 'When people start to use the system',
      leavesOpen: 'What your team does not know because of this', lookAgain: 'Check again on', goOn: 'What your team does with the system',
      goOnWord: Object.freeze({ gap_stated: 'Your team goes on, and says that this is not known', replace: 'Your team replaces the system', retire: 'Your team stops using it' }),
      code: 'What happened', codes: Object.freeze({ not_done_any_more: 'The project stopped doing what this question is about', recorded_by_mistake: 'It was listed by mistake' }),
      erasedOn: (day: string): string => `Text erased, on ${day}`,
      erased: (day: string): string => `The texts of this decision were erased on ${day}.`,
    }),
    /** A decision that does not count any more: what it was, then how it ended. */
    was: Object.freeze({
      accepted: (day: string): string => `It was accepted as a risk on ${day}.`,
      exception: (day: string): string => `An exception was recorded on ${day}.`,
      waiver: (day: string): string => `A waiver was recorded on ${day}.`,
      not_examining: (day: string): string => `Your team decided on ${day} not to examine it.`,
    }),
    ended: Object.freeze({
      answer: (word: string, day: string): string => `That ended on ${day}, when your team answered "${word}".`,
      withdrawn: (day: string): string => `That ended on ${day}, when the answer was withdrawn.`,
      worse: (name: string, day: string): string => `That ended on ${day}, when ${name} answered that the problem is, or may be, worse than what was accepted.`,
      notAll: (name: string, day: string): string => `That ended on ${day}, when ${name} answered that the exception does not, or may not, cover everything still missing.`,
      byHand: (name: string, day: string): string => `${name} ended it on ${day}.`,
      lastDay: (day: string): string => `That ended after ${day}, its last day.`,
      firstUse: (day: string): string => `That ended on ${day}, when your project form said that the system is in use.`,
      noStage: 'It does not count at the moment, because your project form gives no development stage. When a stage is given it counts again, unless the system is in use.',
    }),
    earlier: (n: number): string => (n === 1 ? '1 earlier decision' : `${n} earlier decisions`),
    /** The section with the forms. */
    decide: Object.freeze({
      heading: 'Record a decision instead',
      intro: 'Do the work, then answer the question again.',
      why: 'If your team will not do it now, an Owner or Admin can record why.',
      rule: 'You cannot accept this as a risk.',
      ruleException: 'You cannot accept this as a risk. If a body with the authority granted an exception, record it here.',
      /** For a person who may not record an exception. */
      whoException: 'Owners, Admins and Assessors can record an exception here. Only Owners and Admins can record that a question no longer applies.',
      onlyOwners: 'Only Owners and Admins can record a decision here.',
      onlyException: 'You can record an exception. Only Owners and Admins can record that a question no longer applies.',
      notExaminingInUse: 'You cannot decide to go on without examining this: your project form says that the system is in use.',
      notExaminingNoStage: 'You cannot decide to go on without examining this: your project form gives no development stage.',
      archived: 'While the project is archived no decision can be recorded, and no last day is reached.',
    }),
    /** On a mitigation that is done while its question is still open. */
    done: (day: string): string => `Done on ${day}.`,
    doneNotAnswered: 'The question has not been answered again since.',
    doneAnswered: (word: string, day: string): string => `Your team answered "${word}" on ${day}, and the question is still open.`,
    doneSeveral: 'Some questions of this finding are still open.',
    /** A finding from before findings had types. */
    old: Object.freeze({
      closes: 'When you mark a mitigation as done and no other is open, this finding closes. A question that is still answered "Not yet" or "Partly" is then listed again in a new finding.',
      renewNoDay: (day: string): string => `This risk was accepted on ${day} with no last day. Nobody recorded who is affected if it goes wrong. It still counts as closed.`,
      renewDue: (day: string, again: string): string => `This risk was accepted on ${day}, to be checked again on ${again}. It still counts as closed.`,
      /** What the person who reads it can do about it: accept and reopen, reopen alone, neither. */
      renewBoth: 'Accept it again with a last day, or reopen it.',
      renewReopen: 'You can reopen it.',
      renewReopenAsk: 'You can reopen it. An Owner or Admin can also accept it again with a last day.',
      renewAsk: 'An Owner or Admin can accept it again with a last day, or reopen it.',
      before: 'From before findings were sorted by what is the matter',
      waits: 'This risk was accepted, but the acceptance does not count at the moment, because your project form gives no development stage.',
    }),
    /** In the history, after the day: what happened, and to which question. */
    log: Object.freeze({
      answer: (word: string): string => `answered "${word}":`, withdrawal: 'withdrew the answer:',
      accepted: (until: string): string => `accepted it as a risk until ${until}:`,
      exception: (until: string | null): string => (until === null ? 'recorded an exception with no last day:' : `recorded an exception until ${until}:`),
      not_examining: 'recorded the decision not to examine it:', no_longer_applies: 'recorded that it no longer applies:',
      confirmed: 'confirmed that a mitigation was done:',
      ended: 'ended the decision:', worse: 'answered that the problem is, or may be, worse than what was accepted:',
      not_all: 'answered that the exception does not, or may not, cover everything still missing:', wholeFinding: 'this finding',
    }),
  }),
});
