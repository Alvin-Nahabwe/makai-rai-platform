import type { StandingKind } from '@/lib/findings/decisionEnds';
import type { DuePoint } from '@/lib/findings/itemState';
import type { SectionKey } from '@/lib/findings/sections';

/** A count with its word. */
const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
/** The moment of the project's form at which a question counts as open. */
export const MOMENT: Readonly<Record<DuePoint, string>> = { before_data: 'data collection or development starts', before_use: 'testing starts', in_use: 'the system is in use' };

/** The findings pages once findings are grouped by kind: the sections of the list and what stands beside each open question. */
export const FINDING_ITEMS_COPY = Object.freeze({
  list: Object.freeze({
    /** While something is open. */
    lead: (questions: number): string => `Open a finding to see what closes it.${questions === 0 ? '' : ' Where it holds a question, the usual way is to do the work and then answer the question again.'}`,
    count: (findings: number, questions: number): string => `${count(findings, 'open finding', 'open findings')}${questions === 0 ? '' : `, ${count(questions, 'open question', 'open questions')}`}.`,
    stages: 'What the stages are',
    nothingOpen: 'Nothing is open now.',
    empty: 'No findings yet. One can appear here when an answer leaves something open, when a check finds a problem, or when somebody raises one.',
    /** At the foot of a list that holds older findings: the number means something else than it did. */
    counting: 'From version 5.4.0 of the questions on, findings are grouped by kind, so their number cannot be compared with an older one.',
    heading: (name: string, n: number): string => `${name} (${n})`,
    ready: 'Ready to close',
    others: 'Not ready yet',
    elsewhere: (n: number): string => (n === 1 ? '1 more question decided like this is inside an open finding:' : `${n} more questions decided like this are inside open findings:`),
  }),
  /** Each section's heading, and the one sentence that says what it means. */
  sections: Object.freeze({
    concern: { name: 'Problems found', what: 'A check found each of these. Each stays here until a new check finds nothing that concerns your team or the problem is dealt with, or until an Owner or Admin accepts the risk or takes the problem off the list.' },
    required: { name: 'Not settled yet', what: 'You cannot accept these as a risk. Each stays until its answer is "Yes", or "Not applicable" from an Owner or Admin. For some, an exception that covers everything takes the question off this list while it holds.' },
    not_in_place: { name: 'Not in place', what: 'These protections are missing or incomplete.' },
    unknown: { name: 'Not examined, or no clear result', what: 'This does not say that something is wrong. It says that your team does not fully know yet.' },
    general: { name: 'Not finished', what: 'Each of these questions asks about several things together. A finding here means that at least one of them is not finished.' },
    before: { name: 'Older open findings', what: 'These were listed before version 5.4.0 of the questions, when findings were not grouped by kind. When you answer one of their questions again and something is still missing, the question moves to a new finding.' },
    team: { name: 'Raised by the team', what: 'Your team wrote these down itself.' },
    again: { name: 'Decisions to check again', what: null },
    accepted: { name: 'Accepted as a risk', what: 'These are not solved. Each risk was accepted, by your team or by a person in charge. After its last day, what it is about can be open again.' },
    exception: { name: 'Under an exception', what: 'Your team recorded that a body with the authority let the project go on without what is missing here. When an exception ends, its question counts again.' },
    not_examining: { name: 'Decided not to examine', what: 'Your team decided to go on for now without finding these out.' },
    later: { name: 'Not due yet', what: 'These count as open once your project form says that their moment has come.' },
    closed: { name: 'Closed', what: null },
  } satisfies Record<SectionKey, { name: string; what: string | null }>),
  /** The two groups of "Decisions to check again", and how a decision ended that nobody ended. */
  check: Object.freeze({
    ending: { name: 'Ending soon, or just ended', what: 'Each of these ends within 30 days, or ended in the last 30. What it was about may then be open again.' },
    undated: { name: 'Accepted before every risk had a last day', what: 'These still count as closed. Each has no last day, or its day to check again has come. An Owner or Admin can accept it again with a last day. An Owner, Admin or Assessor can reopen it.' },
    ended: (kind: StandingKind, how: 'last_day' | 'first_use', day: string): string => {
      const what = { accepted: 'The acceptance', exception: 'The exception', not_examining: 'The decision not to examine it' }[kind];
      return how === 'last_day' ? `${what} ended after ${day}, its last day.` : `${what} ended on ${day}, when your project form said that the system is in use.`;
    },
  }),
  /** How a question stands, said before or beside its sentence. */
  state: Object.freeze({
    open: 'Open',
    openPart: (until: string | null): string => `Still open. An exception${until === null ? '' : `, which ends after ${until},`} does not, or may not, cover everything`,
    accepted: (until: string): string => `Accepted as a risk until ${until}`,
    exception: (until: string | null): string => `Under an exception${until === null ? ', with no last day' : ` until ${until}`}`,
    not_examining: (until: string | null): string => `Decided not to examine${until === null ? '' : ` until ${until}`}`,
    later: (due: DuePoint | null): string => (due === null ? 'Not due yet' : `Counts as open once ${MOMENT[due]}`),
    settled: 'Closed by an answer', ended: 'No longer applies', mistake: 'Listed by mistake', withdrawn: 'Answer withdrawn',
  }),
  /** Of a problem: the days of the checks that found it. */
  found: (first: string, last: string | null): string => (last === null ? `Found on ${first}` : `Found on ${first}, and again on ${last}`),
  mitigations: (open: number): string => (open === 0 ? 'No open mitigation' : count(open, 'open mitigation', 'open mitigations')),
  /** The work is recorded as done, and the answer still says that something is missing. */
  doneNotAnswered: 'A mitigation is done, but the finding is still open: it needs a new answer',
  movedTo: 'Moved to a newer finding:',
  /** The page of one finding: its questions, the decisions about them, and what happened to each. */
  page: Object.freeze({
    terms: 'What the words on this page mean',
    heading: 'What is in this finding',
    answerAgain: 'Answer again', openQuestion: 'Open the question',
    answered: (word: string, day: string): string => `Your team answered "${word}" on ${day}.`,
    /** Under a decision that took the question off the list. */
    answeredAgain: (word: string, day: string): string => `Your team answered "${word}" on ${day}, after this was recorded.`,
    /** What the check behind that answer showed, in the words of the choice. */
    result: (label: string): string => `Result: "${label}".`,
    changedSince: 'This question changed after your team answered it.',
    notCheckedSince: 'Not checked again since.',
    unfinished: 'The check is not finished: your team answered "Partly".',
    /** When the moment of a question came, by what the project's form said. It says nothing of a decision that held in between. */
    since: (day: string, because: 'stage' | 'no_stage' | 'data', stage: string | null): string => (because === 'no_stage'
      ? `Since ${day} your project form has given no development status, so this is not kept back as not due yet.`
      : because === 'data' ? `Its moment came on ${day}, when your project form said that data collection has started.`
        : `Its moment came on ${day}, when your project form gave the development status "${stage}".`),
    noStage: 'Your project form gives no development status, so every question here counts as due now. Choose the development status in the project form.',
    projectForm: 'Open the project form',
    /** What settles an open question, by the finding's type. `unknownNoResult`: the question does not ask what the check showed. */
    settles: Object.freeze({
      concern: 'This closes when the answer is "Yes" and the result is that nothing concerns your team, or that the problem was dealt with where the question offers that. It also closes when an Owner or Admin answers "Not applicable".',
      required: 'This closes when the answer is "Yes", or "Not applicable" from an Owner or Admin.',
      not_in_place: 'This closes when the answer is "Yes" or "Not applicable".',
      unknown: 'This closes when the check is finished and gives a clear result, or when the answer is "Not applicable". With no result, or with too little information to say, it stays open. A problem that is found gets a finding of its own.',
      unknownNoResult: 'This closes when the check is finished and the answer is "Yes", or when the answer is "Not applicable".',
      general: 'This closes when the answer is "Yes" or "Not applicable".',
    }),
    withdrawnStays: 'The answer was withdrawn. The question stays here until a new answer settles it.',
    settledOn: (word: string, day: string): string => `Your team answered "${word}" on ${day}.`,
    withdrawnOn: (day: string): string => `The answer was withdrawn on ${day}.`,
    scope: 'It is not asked any more, because your team answered that the project uses no personal data.',
    /** The panel that shows a decision. */
    decision: Object.freeze({
      affected: 'Who is affected if it goes wrong', project: 'Our own project. The acceptance ends when people start to use the system.',
      ownEntry: 'This is the team\'s own entry. The platform does not record whether the person in charge saw it.',
      others: 'Other people', inCharge: 'Accepted for them by', behalf: 'For whom', on: (what: string, day: string): string => `${what}, on ${day}`, recordedOn: (day: string): string => `, recorded on ${day}`,
      decidedBy: 'Decided by', why: 'Why', lastDay: 'Last day', noLastDay: 'None', reference: 'Reference', record: 'Linked record',
      grantedBy: 'Granted by', covers: 'It covers', all: 'Covers everything still missing',
      coversWord: Object.freeze({ all: 'Yes', part: 'No, only a part', not_sure: 'Not sure' }),
      toConfirm: 'To confirm', noRecord: 'No letter is linked. Only your team\'s word stands for this.',
      goOnWithout: 'What your team does while this is not examined', bringBack: 'Look at it again if', ends: 'Ends', endsInUse: 'When people start to use the system',
      endsBefore: (day: string): string => `After ${day}, or earlier when people start to use the system`,
      leavesOpen: 'What your team does not know because of this', lookAgain: 'Check again on', goOn: 'What your team will do with the system',
      goOnWord: Object.freeze({ gap_stated: 'Keep using it, and say in the documents that this is not known', replace: 'Replace it', retire: 'Stop using it' }),
      code: 'What happened', codes: Object.freeze({ not_done_any_more: 'The project stopped doing what this question is about', recorded_by_mistake: 'It was listed by mistake' }),
      /** `day`: of the decision, not of the erasure, which `erased` says. */
      erasedOn: (day: string): string => `(text erased), on ${day}`,
      erased: (day: string): string => `The texts of this decision were erased on ${day}.`,
    }),
    /** A decision that does not count any more: what it was, then how it ended. */
    was: Object.freeze({
      accepted: (day: string): string => `It was recorded as an accepted risk on ${day}.`,
      exception: (day: string): string => `An exception was recorded on ${day}.`,
      waiver: (day: string): string => `A waiver was recorded on ${day}.`,
      not_examining: (day: string): string => `Your team recorded on ${day} the decision not to examine it.`,
    }),
    ended: Object.freeze({
      answer: (word: string, day: string): string => `That ended on ${day}, when your team answered "${word}".`,
      withdrawn: (day: string): string => `That ended on ${day}, when the answer was withdrawn.`,
      worse: (name: string, day: string): string => `That ended on ${day}, when ${name} answered that the problem is, or may be, worse than what was accepted.`,
      notAll: (name: string, day: string): string => `That ended on ${day}, when ${name} answered that the exception does not, or may not, cover everything still missing.`,
      byHand: (name: string, day: string): string => `${name} ended it on ${day}.`,
      lastDay: (day: string): string => `That ended after ${day}, its last day.`,
      firstUse: (day: string): string => `That ended on ${day}, when your project form said that the system is in use.`,
      noStage: 'It does not count at the moment, because your project form gives no development status. When one is given it counts again, unless the system is in use.',
    }),
    earlier: (n: number): string => (n === 1 ? '1 earlier decision' : `${n} earlier decisions`),
    /** The section with the forms. */
    decide: Object.freeze({
      heading: 'Record a decision instead',
      intro: 'The usual way is to do the work and then answer the question again.',
      why: 'If your team will not do it now, an Owner or Admin can record why.',
      rule: 'You cannot accept this as a risk.',
      ruleException: 'You cannot accept this as a risk. If a body with the authority granted an exception, record it here.',
      /** For a person who may not record an exception. */
      whoException: 'Owners, Admins and Assessors can record an exception here. Only Owners and Admins can record that a question no longer applies.',
      onlyOwners: 'Only Owners and Admins can record a decision here.',
      onlyException: 'You can record an exception. Only Owners and Admins can record that a question no longer applies.',
      notExaminingInUse: 'You cannot decide to go on without examining this, because your project form says that the system is in use. Examine it, or add a mitigation.',
      notExaminingNoStage: 'You cannot decide to go on without examining this: your project form gives no development status.',
      archived: 'While the project is archived, no decision can be recorded and none ends. When it is taken out of the archive, a decision whose last day has passed ends at once.',
    }),
    /** On a mitigation that is done while its question is still open. */
    done: (day: string): string => `Done on ${day}.`,
    doneNotAnswered: 'The question has not been answered again since.',
    doneAnswered: (word: string, day: string): string => `Your team answered "${word}" on ${day}, and the question is still open.`,
    doneSeveral: 'Some questions of this finding are still open.',
    /** A finding from before findings had types. */
    old: Object.freeze({
      closes: 'When you mark a mitigation as done and no other is open, this finding closes. A question that is still answered "Not yet" or "Partly" can then be listed again in a new finding.',
      renewNoDay: (day: string): string => `This risk was accepted on ${day} with no last day. The platform did not ask then who is affected if it goes wrong. It still counts as closed.`,
      renewDue: (day: string, again: string): string => `This risk was accepted on ${day}, to be checked again on ${again}. It still counts as closed.`,
      /** What the person who reads it can do about it: accept and reopen, reopen alone, neither. */
      renewBoth: 'Accept it again with a last day, or reopen it.',
      renewReopen: 'You can reopen it.',
      renewReopenAsk: 'You can reopen it. An Owner or Admin can also accept it again with a last day.',
      renewAsk: 'An Owner or Admin can accept it again with a last day. An Owner, Admin or Assessor can reopen it.',
      /** After the sentence that the finding cannot be accepted. */
      ruleQuestions: (texts: readonly string[]): string => `${texts.length === 1 ? 'It is about this question' : 'This is true of each of these questions'}: ${texts.map((t) => `"${t}"`).join(' ')}`,
      before: 'An older finding, from before findings were grouped by kind',
      waits: 'This risk was accepted, but the acceptance does not count at the moment, because your project form gives no development status. Choose the development status in the project form.',
    }),
    /** In the history, after the day: what happened, and to which question. */
    log: Object.freeze({
      answer: (word: string, result: string | null): string => `answered "${word}"${result === null ? '' : ` with the result "${result}"`}:`, withdrawal: 'withdrew the answer:',
      accepted: (until: string): string => `accepted it as a risk until ${until}:`,
      exception: (until: string | null): string => (until === null ? 'recorded an exception with no last day:' : `recorded an exception until ${until}:`),
      not_examining: (until: string | null): string => `recorded the decision not to examine it${until === null ? '' : ` until ${until}`}:`,
      no_longer_applies: 'recorded that it no longer applies:', by_mistake: 'recorded that it was listed by mistake:',
      confirmed: 'confirmed that a mitigation was done:',
      ended: 'ended the decision:', worse: 'answered that the problem is, or may be, worse than what was accepted:',
      not_all: 'answered that the exception does not, or may not, cover everything still missing:', wholeFinding: 'this finding',
    }),
  }),
});
