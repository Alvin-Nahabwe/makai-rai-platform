import { FINDING_ITEMS_COPY } from '@/lib/findings/items/copy';

/**
 * The line before Save on what this save will do, under content whose findings have types. The server picks the sentence with the rule that the
 * save uses (lib/data/questionItems.ts), so each is true of that save.
 */
const { sections } = FINDING_ITEMS_COPY;
export const EFFECTS_COPY = Object.freeze({
  notChosen: 'Your answer decides whether this question goes on your list of findings.',
  /** Of a question that no answer puts there. */
  neverListed: 'No answer to this question puts it on your list of findings.',
  /** "Yes" to a check whose result is not chosen yet. */
  chooseResult: 'What the check showed decides whether this question goes on your list of findings.',
  raised: (list: string): string => `This puts the question on your list of findings, under "${list}".`,
  raisedConcern: `This puts the problem on your list of findings, under "${sections.concern.name}".`,
  raisedLater: (moment: string): string => `This puts the question on your list of findings, under "${sections.later.name}". It counts as open once ${moment}.`,
  stays: (list: string): string => `The question stays on your list of findings, under "${list}".`,
  staysConcern: 'The problem stays on your list of findings.',
  staysLater: (moment: string): string => `The question stays on your list of findings, under "${sections.later.name}". It counts as open once ${moment}.`,
  /** A decision that this answer leaves as it is. */
  keeps: Object.freeze({
    accepted: (until: string): string => `The risk stays accepted until ${until}.`,
    exception: (until: string | null): string => (until === null ? 'The exception still holds.' : `The exception still holds until ${until}.`),
    not_examining: "Your team's decision not to examine it still holds.",
  }),
  /** A decision that this answer ends. */
  ends: Object.freeze({
    accepted: 'This ends the accepted risk.', exception: 'This ends the exception.', not_examining: "This ends your team's decision not to examine it.",
  }),
  openAgain: 'The question counts as open again.',
  laterAgain: (moment: string): string => `The question counts as open once ${moment}.`,
  /** After any of these sentences, where the question is recorded as one that cannot be found out. */
  endsLimit: 'This also ends the record that this question cannot be found out.',
  settled: 'This takes the question off your list of findings.',
  none: 'This adds nothing to your list of findings.',
  /** A risk accepted before findings had types, under an answer that is no worse. */
  stands: (day: string | null): string => `Your team has already accepted this risk${day === null ? '' : ` until ${day}`}, and that still holds. The question does not go back on your list of findings.`,
  /** After a sentence about a decision that stays: the question opens as well, because it became one of another kind. */
  also: (section: string): string => `The question also goes on your list of findings, under "${section}".`,
  alsoLater: (moment: string): string => `The question also goes on your list of findings, and waits until ${moment}.`,
  /** Beside `none` and `settled`, while a finding from before findings had types is open. */
  olderStays: 'An older finding holds this question too. Its own page says how it stands.',
});
