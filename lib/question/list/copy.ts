import type { ScopeAnswer, Stage } from '@/types/record';
import { STATUS_MARK_COPY } from '@/lib/ui/copy';

/**
 * The words of All questions, a stage's question list: the status words, filter labels and stage titles of
 * lib/question/stageList.ts, and the words of components/decision/StageQuestionList.tsx and of "Save all"
 * (components/decision/SaveAllDrafts.tsx, lib/question/saveAll.ts). They run in the browser, so this module ships with the
 * stage page and with the question page, whose column is the same list: it holds these words and nothing else.
 */
export const STAGE_LIST_COPY = Object.freeze({
  stageTitle: Object.freeze({
    'pre-processing': 'Pre-processing', 'in-processing': 'In-processing', 'post-processing': 'Post-processing',
  } satisfies Record<Stage, string>),
  status: Object.freeze({
    noDecision: STATUS_MARK_COPY.no_decision,
    /** The personal data question's row: the answer in the kit's own words ("Answer: Yes"). */
    answer: (a: ScopeAnswer): string => STATUS_MARK_COPY.scope_answered(a),
    /** A question the personal data answer gates ("Does not apply"). */
    doesNotApply: 'Does not apply',
  }),
  filters: Object.freeze({
    all: 'All',
    noDecision: 'No decision',
    shortfalls: 'Partly or not yet',
    doneNoEvidence: 'Done, no evidence attached',
    changedSinceSeal: (n: number | null): string => (n === null ? 'Changed since the last seal' : `Changed since seal ${n}`),
    /** The filter names what changed and since when. */
    reworded: 'Question or good practice changed since the decision',
    /** Where the unsaved text is kept. */
    drafts: 'Unsaved changes in this browser',
  }),
  form: Object.freeze({
    label: 'Show questions',
    legend: 'Show',
    submit: 'Show',
  }),
  /** Decisions whose Save was pressed in this browser and that have not reached the server. */
  unsent: (n: number): string =>
    (n === 1 ? '1 decision you tried to save in this browser is not confirmed as saved.' : `${n} decisions you tried to save in this browser are not confirmed as saved.`),
  saveAll: (n: number): string => `Save all ${n} now`,
  retryAllSummary: (saved: number, n: number): string =>
    (saved === n ? `${n} saved.` : `${saved} of ${n} saved. ${n - saved} not confirmed as saved: see each question.`),
  /** After a refused save's line, when the browser did not keep the answer either. */
  notKept: 'This browser no longer keeps your answer.',
  noMatch: (label: string): string => `No questions match '${label}'. `,
  showAll: (n: number): string => `Show all ${n}`,
  /**
   * The route's line: the words a question's row and a folded run
   * add. The interface never says "stop" or "line". `youAreHere` is the kit's UI_COPY.plate.youAreHere,
   * repeated here because this list imports only its own copy module; __tests__/unit/route-column.test.tsx
   * holds the two equal.
   */
  line: Object.freeze({
    youAreHere: 'You are here',
    next: 'Next question',
    version: (n: number): string => `version ${n}`,
    /**
     * A tally's item for the personal data question once answered: the vocabulary's term (as the
     * question page's strip reads it: QUESTION_COPY.frame.personalDataAnswered), never "scope" or a bare "answered".
     */
    personalDataAnswered: (n: number): string => `${n} personal data ${n === 1 ? 'question' : 'questions'} answered`,
    /** The name of a row's (i) for a term its question first uses, as the question page's strip names it. */
    whatMeans: (term: string): string => `What does "${term}" mean?`,
    /** Between a folded run's tally items. */
    tallySeparator: ' · ',
    /** A folded run of questions, by their places in the stage. */
    run: (first: number, last: number): string => (last === first + 1 ? `Questions ${first} and ${last}` : `Questions ${first} to ${last}`),
  }),
  /** The stage page's count of its questions, beside the tally. */
  count: (n: number): string => `${n} questions`,
  /** A count line: the stage's under its heading, and each topic's under its own. */
  summary: (n: number, noDecision: number): string => `${n} questions · ${noDecision} with no decision`,
  /**
   * The parts of a question plate's one line of state, joined by `separator`. Each part stands alone: the line follows the
   * plate's status mark, not the status words, so its first part starts with no separator.
   */
  row: Object.freeze({
    separator: ' · ',
    inPlace: (n: number, of: number): string => `${n} of ${of} in place`,
    openFindings: (n: number): string => `${n} open ${n === 1 ? 'finding' : 'findings'}`,
    changedSinceSeal: (n: number | null): string => `changed since seal ${n ?? ''}`,
    questionChanged: 'question changed',
    reworded: 'good practice changed',
    notSaved: (date: string): string => `changes kept in this browser until ${date} at the latest`,
    /** The same draft on a question that does not apply; true on the stage page and in the question page's own column. */
    notSavable: (date: string): string => `your unsaved answer cannot be saved while this does not apply (kept in this browser until ${date} at the latest)`,
  }),
  /**
   * Under the filter group, once storage has been read and this browser keeps none: the "Unsaved changes in this browser"
   * option then shows no count. Not the decision form's noStorage line: a reader who may not write sees this one, so it
   * gives no order to save.
   */
  noStorage: 'This browser cannot keep a copy of text that is not saved.',
  /**
   * On a row whose draft was typed before the questions changed, after "Save all". "This time": an earlier Save whose reply
   * was lost may have reached the server.
   */
  openFirst: 'Not saved this time. The questions may have changed after you wrote this. Open the question, check your answer and save it there.',
});
