import { QUESTION_CARD_COPY as CARD } from '@/lib/question/card/copy';

const NEW_PARTS_PRINT = 'In the working report, and in documents from a new seal, a part left empty prints as “Not recorded”.';

/**
 * The question page's own words: its navigation, its region headings, the earlier-wording disclosure, the current
 * decision, the question's content and the finding link; the stage page's and the history page's own words, with
 * DecisionHistoryList's. SERVER ONLY: no file the browser is sent may import it, directly or through another module
 * (__tests__/lint/browser-copy.test.ts). The words the browser draws are in lib/question/card/copy.ts.
 */
export const QUESTION_COPY = Object.freeze({
  nav: Object.freeze({
    label: 'Questions in this stage',
    /** The reader's way on, under "Next: question n" (components/question/ReadingAside.tsx). */
    position: (n: number, of: number, stage: string): string => `Question ${n} of ${of} in ${stage}`,
    /** The strip's link to the stage page. */
    allQuestions: CARD.allQuestions,
  }),
  /**
   * The frame of the question page outside the decision card and the route column: the top strip from 1160px
   * (breadcrumb and the stage's tally), the position strip under 1160px, and the guidance aside's risk areas and
   * folded list.
   */
  frame: Object.freeze({
    /** The tally list's label (a label, so no heading comes before the h1). */
    tallyHeading: "Your team's work in this stage",
    /** The accessible name of the (i) beside a noun the vocabulary defines. */
    whatIs: (term: string): string => `What is a ${term}?`,
    /** The accessible name of the (i) beside a term that carries its own article: "What is the personal data question?". */
    whatIsTerm: (term: string): string => `What is ${term}?`,
    /** The word of PROJECT_COPY.followUpCounts.overdueMitigation(s) drawn in red in the strip. */
    overdueWord: 'overdue',
    /**
     * The tally's words for the personal data question once answered (the vocabulary's term,
     * never "scope question"), after its bold count: "1 personal data question answered": the term without its article,
     * marked so its (i) can follow, then `after`.
     */
    personalDataAnswered: Object.freeze({ term: 'personal data question', after: ' answered' }),
    /** The accessible name of the (i) beside a status word the vocabulary defines: 'What does "Not yet" mean?'. */
    whatMeans: (term: string): string => `What does "${term}" mean?`,
    /**
     * The position strip's links: the neighbour's words, then its place (the number the link shows) and its
     * status in words, never the mark alone.
     */
    previous: (text: string, n: number, status: string): string => `Previous question: ${text} (question ${n}, ${status})`,
    next: (text: string, n: number, status: string): string => `Next question: ${text} (question ${n}, ${status})`,
    /** After "Question n of N" in the position strip, read by a screen reader only: this question's status. */
    hereStatus: (status: string): string => `, you are here, ${status}`,
    /** The list of the question's risk areas under "Why this is asked". */
    riskAreas: 'Risk areas',
  }),
  /** On paper only: the boxes of a saved answer load when a person comes near them, so a printed page can be without them. */
  boxesOnPaper: 'The boxes of this answer can be missing from this page on paper. The history of the question has them all.',
  headings: Object.freeze({
    seals: 'Sealed reviews',
    findings: 'Findings',
  }),
  /**
   * Under the code line of a question the personal data answer switched off. The first sentence of
   * FINDINGS_COPY.closeGate (lib/findings/copy.ts); question-frame.test.tsx holds the two together.
   */
  doesNotApply: 'Your team answered No to the personal data question, so this question does not apply.',
  /** The way on at the foot of the main column, after the form. */
  foot: Object.freeze({
    next: (title: string): string => `Next question: ${title}`,
    last: CARD.last,
  }),
  /** The link to a stage's end screen (path to outputs). */
  end: Object.freeze({
    link: CARD.endLink,
  }),
  /** On a "Yes" or "Partly" from before the question asked for one of its parts. "Not recorded" is what a document prints for an empty one. */
  newParts: Object.freeze({
    line: "This question has new parts since your team's answer.",
    /** Alone where the note above it has said that the answer stands, and how to clear it. */
    prints: NEW_PARTS_PRINT,
    writer: `The answer stands as it was given. ${NEW_PARTS_PRINT} Save the answer again to clear this note.`,
    reader: `The answer stands as it was given. ${NEW_PARTS_PRINT}`,
  }),
  reworded: Object.freeze({
    line: "The description of good practice changed after your team's decision.",
    summary: 'See the earlier description',
  }),
  /** The mark on an answer whose question asks something else since (lib/question/changeWords.ts). The checks are for a person who can answer it now. */
  questionChanged: Object.freeze({
    line: "This question changed after your team's decision.",
    /** When the question reads as before and only an answer's label or help changed: the answer, by its shared word. */
    answerLine: (answer: string): string => `What "${answer}" covers here changed after your team's decision.`,
    check: 'Your answer stands until your team saves a new one. Check that it still fits. If it does, save it again to clear this note.',
    /** The other answer by its label on the form, then the shared word the line above it uses. */
    checkOther: (label: string, answer: string): string => `Your answer stands until your team saves a new one. Check whether "${label}"${label === answer ? '' : ` (${answer})`} now fits better. If not, save your answer again to clear this note.`,
    /** For a person who may only read: why the line above names an answer that is not the team's. */
    readerOther: (label: string, answer: string): string => `Your team's answer stands. "${label}"${label === answer ? '' : ` (${answer})`} may now fit better.`,
    summary: 'See what changed',
    text: (earlier: string): string => `The question was: ${earlier}`,
    answerLabels: Object.freeze({
      then: (answer: string, words: string): string => `The answer "${answer}" said: ${words}`,
      only: (answer: string, words: string): string => `The answer "${answer}" now says: ${words}`,
    }),
    answerPrompts: Object.freeze({
      then: (answer: string, words: string): string => `The help for "${answer}" said: ${words}`,
      only: (answer: string, words: string): string => `The help for "${answer}" now says: ${words}`,
    }),
    now: (words: string): string => `It now says: ${words}`,
  }),
  /** Beside an answer with ticks whose options were renamed or added to since, for a person who can answer it now. */
  optionsChanged: (renamed: boolean, added: number): string => {
    const isNew = added === 1 ? 'one option is new' : `${added} options are new`;
    const what = added === 0 ? 'Some options have new names' : renamed ? `Some options have new names, and ${isNew}` : `${isNew[0].toUpperCase()}${isNew.slice(1)}`;
    return `${what}. Check that your ticks are still right.`;
  },
  current: Object.freeze({
    none: 'No decision yet.',
    history: (n: number): string => `See all versions (${n})`,
    withdrawn: (code: string): string => `No decision. The last decision was withdrawn (${code}).`,
    withdrawnNoCode: 'No decision. The last decision was withdrawn.',
    version: (n: number): string => `version ${n}`,
    decidedBy: CARD.decidedBy,
    enteredBy: (name: string, day: string, time: string): string => `Entered by: ${name} on ${day} at ${time}`,
    formerMember: CARD.formerMember,
    reason: 'Reason',
    evidence: 'Evidence',
    noEvidence: 'None',
  }),
  /**
   * The read-only question page: what a Reviewer, a
   * Viewer or anyone in an archived project reads in place of the form. components/question/ReadingDecision.tsx (the card),
   * OpenWorkList.tsx (what is still open) and ReadingAside.tsx (the sealed copy, the role note, the way on).
   */
  reading: Object.freeze({
    title: 'What the team decided',
    /** Under the quotation, with the declared date after a separator the page draws. */
    decidedBy: (who: string): string => `Decided by ${who}`,
    /** The version line (status and version are separate text nodes; the status is in the card's corner). */
    version: (n: number): string => `Version ${n}`,
    saved: (day: string): string => `saved ${day}`,
    history: (n: number): string => `History: ${n} ${n === 1 ? 'version' : 'versions'}`,
    /** A withdrawn decision is struck through (the page strikes "Version n"), with who, when and why. */
    withdrawnVersion: (n: number): string => `Version ${n}`,
    withdrawnBy: (who: string, day: string, kind: string | null): string =>
      (kind === null ? ` was withdrawn by ${who} on ${day}.` : ` was withdrawn by ${who} on ${day} (${kind}).`),
    /** The withdrawal of a version with no earlier one to name (not expected: a withdrawal always has a base). */
    withdrawnNoBase: (who: string, day: string, kind: string | null): string =>
      (kind === null ? `The last decision was withdrawn by ${who} on ${day}.` : `The last decision was withdrawn by ${who} on ${day} (${kind}).`),
    evidence: 'Evidence',
    noEvidence: 'None attached',
    /** A file's line under its name: the size, a separator the page draws, then this. */
    added: (day: string): string => `added ${day}`,
    download: 'Download',
    /**
     * After a link's name: the host it really goes to, so a name cannot claim another site (link spoofing), in the pattern
     * of lib/suggestions/copy.ts's resource line "(PDF, opens another site)". The page sets it in its own quieter element.
     */
    linkTo: (host: string): string => `(${host}, opens another site)`,
    /** After the name of a link to the platform's own host (lib/evidence/format.ts isOwnHost): the host alone, since it opens no other site. */
    linkOwn: (host: string): string => `(${host})`,
    /** After the name of a link that is not a web address (shown as text, not as a link): the address, cleaned. */
    notWebLink: Object.freeze({ before: ' (', after: ')' }),
    stillOpen: (n: number): string => `Open findings linked to this question: ${n}`,
    mitigation: (what: string): string => `Mitigation: ${what}`,
    noMitigationYet: 'No open mitigation',
    /** Beside "No open mitigation": a finding is assigned through its mitigations (vocabulary "Assigned to"). */
    notAssignedYet: 'Not assigned to anyone',
    /** After the word Overdue and a separator the page draws. */
    wasDue: (day: string): string => `was due ${day}`,
    /** The term before its definition in the reading view: the vocabulary's word, capitalised. */
    defTerm: (term: string): string => `${term.charAt(0).toUpperCase()}${term.slice(1)}:`,
    sealedHeading: 'In a sealed copy',
    /** One per review, its highest seal holding the current version. */
    sealKeeps: (sealNumber: number, reviewName: string, versionNumber: number): string =>
      `Seal ${sealNumber} of ${reviewName} keeps version ${versionNumber} of this decision.`,
    /** The reader's way on (a reader has no Save, so this is the page's one primary action). */
    next: (n: number): string => `Next: question ${n}`,
  }),
  /** components/question/QuestionContent.tsx. */
  content: Object.freeze({
    /** The folded control's summary in the guidance aside (one link that opens the list in place). */
    jump: (n: number): string => `Suggested controls (${n})`,
    goodPractice: 'What good looks like',
    whyAsked: 'Why this is asked',
  }),
  /** The stage page, All questions. */
  stage: Object.freeze({
    topics: (titles: readonly string[]): string => titles.join(' · '),
    nothingRecorded: 'No decision is recorded for this stage yet. You can open any question. The stages can be done in any order.',
    reviewName: (name: string): string => `${name}:`,
    showMore: 'Show more' as const,
    /**
     * The question page's column: its link to the stage page. The strip's link already reads nav.allQuestions, so this one
     * reads the words of the project page's link to a stage (PROJECT_COPY at lib/project/copy.ts,
     * `allQuestions`), copied here because this module is the question page's own; __tests__/unit/route-column.test.tsx
     * holds the two equal.
     */
    allQuestionsInStage: 'All questions in this stage',
    /**
     * Under the column's heading and the stage's meaning. The wording "Each stop is a question. Go to any
     * one." uses a word the interface never says; this is the nearest true sentence.
     */
    routeIntro: 'Each mark is a question. Open any one.',
  }),
  /** The history page of a question and components/decision/DecisionHistoryList.tsx. */
  history: Object.freeze({
    back: (questionId: string): string => `Back to ${questionId}`,
    none: 'No decision has been recorded for this question yet.',
    count: (n: number): string => `${n} ${n === 1 ? 'version' : 'versions'}, newest first.`,
    showOlder: 'Show older' as const,
    version: (n: number): string => `Version ${n}`,
    status: 'Status',
    withdrawn: (code: string): string => `Withdrawn: ${code}`,
    reason: 'Reason',
    decidedBy: 'Decided by',
    enteredBy: 'Entered by',
    exception: 'Exception, as it was recorded',
    questionThen: 'Question as worded then',
    goodPracticeThen: 'What good looked like',
    evidence: 'Evidence',
    noEvidence: 'None',
  }),
  /** components/findings/QuestionFindingLink.tsx. */
  findingLink: CARD.findingLink,
});
