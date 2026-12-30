import type { DuePoint } from '@/lib/findings/itemState';
import type { SectionKey } from '@/lib/findings/sections';

/** A count with its word. */
const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
/** The moment of the project's form at which a question counts as open. */
const MOMENT: Readonly<Record<DuePoint, string>> = { before_data: 'data collection or development starts', before_use: 'testing starts', in_use: 'the system is in use' };

/** The findings pages once findings are sorted by what is the matter: the sections of the list and what stands beside each open question. */
export const FINDING_ITEMS_COPY = Object.freeze({
  list: Object.freeze({
    lead: 'What your team still has to deal with. Open a finding to see what to do. When the work is finished, answer its question again.',
    count: (findings: number, questions: number): string => `${count(findings, 'open finding', 'open findings')}, ${count(questions, 'open question', 'open questions')}.`,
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
    team: { name: 'Raised by the team', what: 'Your team wrote these down itself.' },
    again: { name: 'Accepted risks to check again', what: 'These still count as closed. Each has no last day, or its day to check again has come. Accept it again with a last day, or reopen it.' },
    accepted: { name: 'Accepted as a risk', what: 'These are not solved. Your team decided to live with each risk until the day shown.' },
    exception: { name: 'Under an exception', what: 'A body with the authority decided that your project may go on without what is missing here. When an exception ends, its question is open again.' },
    not_examining: { name: 'Decided not to examine', what: 'Your team does not know these, and decided to go on without finding out for now.' },
    later: { name: 'Not due yet', what: 'These count as open once your project form says that their moment has come.' },
    closed: { name: 'Closed', what: null },
  } satisfies Record<SectionKey, { name: string; what: string | null }>),
  /** How a question stands, said before or beside its sentence. */
  state: Object.freeze({
    open: 'Open',
    openPart: (until: string | null): string => `Still open. An exception covers a part of it${until === null ? '' : ` until ${until}`}`,
    accepted: (until: string): string => `Accepted as a risk until ${until}`,
    exception: (until: string | null): string => `Under an exception${until === null ? ', with no last day' : ` until ${until}`}`,
    not_examining: (until: string | null): string => `Decided not to examine${until === null ? '' : ` until ${until}`}`,
    later: (due: DuePoint | null): string => (due === null ? 'Not due yet' : `Counts as open once ${MOMENT[due]}`),
    settled: 'Answered since', ended: 'No longer applies', withdrawn: 'Answer withdrawn',
  }),
  /** Of a problem: the days of the checks that found it. */
  found: (first: string, last: string | null): string => (last === null ? `Found on ${first}` : `Found on ${first}, and again on ${last}`),
  mitigations: (open: number): string => (open === 0 ? 'No open mitigation' : count(open, 'open mitigation', 'open mitigations')),
  /** The work is recorded as done, and the answer still says that something is missing. */
  doneNotAnswered: 'A mitigation is done, but the question has not been answered again',
  movedTo: 'Moved to a newer finding:',
});
