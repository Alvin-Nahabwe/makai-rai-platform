import { PROJECT_COPY } from '@/lib/project/copy';
import { TERM_PRODUCT } from '@/lib/vocabulary/terms';
import { HOME_UNSAVED_COPY } from '@/lib/home/unsaved/copy';

/**
 * The words of Home. Server only: no file
 * with 'use client' imports it; the unsaved-changes line's words are in lib/home/unsaved/copy.ts for that
 * reason. The follow-up words Home shares with the project page (Overdue, the due lines, the erased text, "Assigned to")
 * are the project page's, in lib/project/copy.ts.
 */
export const HOME_COPY = Object.freeze({
  titles: Object.freeze({ home: 'Home' }),
  /** The page's one h1, except after joining, when the welcome line is (`lib/org/copy.ts` welcomeLine). */
  welcomeBack: (name: string) => `Welcome back, ${name}.`,
  /** The first visit's h1; "back" is not true on a person's first sight of an empty organisation. */
  welcomeFirst: (name: string) => `Welcome, ${name}.`,
  /** Shown only when all three parts are on the page. */
  recorderLead: "Here is your next step, changes by others since you last saved or withdrew a decision in an active project, and where your team's project stands.",
  nextStepHeading: 'Your next step',
  reasonNextOpen: (stage: string, day: string) => `You last saved or withdrew a decision in an active project on ${day}, in ${stage}. This question in the same stage has no decision.`,
  reasonLastSaved: (day: string) => `You last saved here on ${day}.`,
  reasonFirstOpen: 'You have not saved a decision in this organisation yet. This is the first question with no decision.',
  continueRecording: 'Continue recording',
  chooseAnother: 'Choose another question',
  otherProjects: (n: number) => (n === 1 ? 'You have 1 other active project.' : `You have ${n} other active projects.`),
  allProjects: 'All projects',
  assignedHeading: 'Assigned to you',
  assignedNone: 'You have no open mitigations in active projects.',
  sinceHeading: (day: string) => `Since you last saved or withdrew a decision in an active project (${day})`,
  sinceDecisions: (who: string, n: number, stage: string) => (n === 1 ? `${who} saved or withdrew 1 decision in ${stage}.` : `${who} saved or withdrew ${n} decisions in ${stage}.`),
  /** A group counts every finding that person raised in that stage that day. */
  sinceFindings: (who: string, n: number, stage: string) => (n === 1 ? `${who} raised a finding in ${stage}.` : `${who} raised ${n} findings in ${stage}.`),
  /**
   * The area findings a person's saves added questions to, a new one included (its first question is added the
   * same way). The count is of findings, so the sentence names no number of questions.
   */
  sinceAddedToFindings: (who: string, n: number, stage: string) => (n === 1 ? `${who} added to a finding in ${stage}.` : `${who} added to ${n} findings in ${stage}.`),
  sinceSeals: (who: string, n: number, stage: string) => (n === 1 ? `${who} sealed a review of ${stage}.` : `${who} made ${n} seals on reviews of ${stage}.`),
  sinceFindingDecisions: (who: string, n: number, stage: string) => (n === 1
    ? `${who} recorded or ended a decision about a finding in ${stage}.` : `${who} recorded or ended ${n} decisions about findings in ${stage}.`),
  /** Nobody did it: a last day passed, or the system came into use. */
  sinceEnded: (n: number, stage: string) => (n === 1
    ? `A decision about a finding in ${stage} ended: its last day passed, or the system came into use.`
    : `${n} decisions about findings in ${stage} ended: their last day passed, or the system came into use.`),
  sinceNone: 'Since then, nobody else has saved or withdrawn a decision, raised a finding or sealed a review in an active project.',
  sinceMore: 'Only the 10 newest rows are shown.',
  /** A person who left: the vocabulary's "former member", as the question page writes it. */
  // "Deleted user" takes no suffix on Home either (the rule of lib/decision/copy.ts formerMemberName).
  formerMember: (name: string) => (name === 'Deleted user' ? name : `${name} (former member)`),
  /** S-10: each stage name is followed by its Definition (TERM_STAGE_1..3). */
  stagesLead: 'You can work on the stages in any order.',
  /** The stage plate's last line, "Next: …". */
  next: 'Next:',
  /** The stage that holds the person's next step names it by its place, as the next-step card does. */
  nextHere: (position: string) => `${position}, your next step`,
  /** Any other stage with an open question. */
  nextFirstOf: (n: number) => (n === 1 ? 'the one question with no decision' : `the first of ${n} questions with no decision`),
  /** After the red word "Overdue" (red only on the word), the count in ink. */
  overdueCount: (n: number) => (n === 1 ? ': 1 mitigation' : `: ${n} mitigations`),
  leadToCheckHeading: 'Decisions about findings to check again',
  leadOverdueHeading: 'Overdue mitigations',
  leadNoMitigationHeading: 'Findings with no open mitigation',
  /** A lead row's owner, in ink; the reader's own item says "you". */
  assignedToName: (name: string) => `Assigned to ${name}`,
  assignedToReader: 'Assigned to you',
  /** Each lead list shows its first rows, then this link to the whole list. */
  leadToCheckAll: (n: number) => (n === 1 ? 'See the decision to check again' : 'See all decisions to check again'),
  leadOverdueAll: (n: number) => (n === 1 ? 'See the overdue mitigation' : 'See all overdue mitigations'),
  leadNoMitigationAll: (n: number) => (n === 1 ? 'See the finding with no open mitigation' : 'See all findings with no open mitigation'),
  reviewerUnsealed: 'Reviews not sealed yet',
  reviewerChanged: 'Sealed reviews with changes since',
  reviewerRaised: 'Open findings you raised',
  /** Each Reviewer list says so when it is empty, so the three headings always stand. */
  reviewerUnsealedNone: 'No review is waiting to be sealed. This covers the newest review of each stage in active projects.',
  reviewerChangedNone: 'No changes found since sealing. This covers the newest review of each stage in active projects, if its seal could be compared with the current record.',
  reviewerRaisedNone: 'You have raised no finding that is still open in an active project.',
  viewerRecent: 'Recorded in the last 14 days',
  viewerRecentNone: 'In the last 14 days nobody has saved or withdrawn a decision, raised a finding or sealed a review in an active project.',
  viewerOpen: 'Where each project stands',
  /** "A place where your team records its decisions about each AI system, tracks what is open and makes documents." */
  firstTimeLead: TERM_PRODUCT.definition,
  /** The same sentence as the project page's, for a person with no project yet. */
  whatYouGet: PROJECT_COPY.overview.whatYouGet,
  firstTimeCreate: 'Create a project',
  firstTimeAsk: 'Ask an Owner, Admin or Assessor to create your project.',
  /** Archived projects only: the All projects link follows it. The page is headed "Projects". */
  noActiveProjects: 'No active projects. Your archived projects are on the Projects page.',
  unsaved: HOME_UNSAVED_COPY.unsaved,
});
