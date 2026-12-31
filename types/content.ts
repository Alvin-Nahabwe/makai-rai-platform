import type { DevelopmentStage } from '@prisma/client';
import type { FieldMap } from './documents';
import type { DuePoint, ItemType } from '@/lib/findings/itemState';
import type { Stage, DocumentType } from './record';

export type ContentSemver = string;
/** 'likert-5' stays the type name of a practice question in 5.0.0 ("type unchanged"). */
export type QuestionType = 'likert-5' | 'checklist' | 'gate';
export interface OptionMapping { area: string; role?: 'primary' | 'supporting' | 'supplementary' }
/** From 5.3.0: whether a practice must be in place or is good to have. */
export type FindingTier = 'must-have' | 'good-practice';

/** One text of a question, as `askedOtherwise` names it: the question, one answer's label, or one answer's help text. */
export type QuestionText = 'text' | `answerLabels.${AnswerKey}` | `answerPrompts.${AnswerKey}`;

/** The versions of `in` asked something else of the answers in `answers` (all four when left out), by the texts in `changed`. */
export interface AskedOtherwise { in: readonly string[]; answers?: readonly AnswerKey[]; changed: readonly QuestionText[] }

/**
 * The four stored answer statuses a question's own labels and prompts are keyed by (per-question wording, content 5.2.0), in
 * the order the content check, the sign-off guard and the rendered tables walk them: one list, so a fifth key reaches all three.
 */
export const ANSWER_KEYS = ['done', 'partly', 'not_yet', 'not_applicable'] as const;
export type AnswerKey = (typeof ANSWER_KEYS)[number];
/**
 * What a question asks for: a check that shows something, a protection that somebody runs, something written down, or something owed.
 */
export type AnswerKind = 'examination' | 'safeguard' | 'record' | 'duty';
export type PartId = 'result' | 'missing' | 'threshold' | 'before' | 'groups' | 'in_place' | 'basis';
/** What a result means, whatever its words are: rules read this and never the label. */
export type ResultMeaning = 'none' | 'fixed' | 'concern' | 'too_little';
export interface PartChoice {
  /** What is stored and sealed. */
  code: string;
  label: string;
  /** What a document prints for it. */
  sentence: string;
  help?: string;
  /** On the choices of `result`, and only there. */
  meaning?: ResultMeaning;
}
export interface AnswerPart {
  id: PartId;
  type: 'choice' | 'text';
  /** On the form. */
  label: string;
  hint?: string;
  /** Beside the value, wherever it is read. */
  readingLabel: string;
  choices?: readonly PartChoice[];
  /** On `missing` only: it shows once the chosen result has this meaning. */
  showsAfter?: { part: 'result'; meaning: 'too_little' };
  /** On `groups` only: what the project's form says here stands under the hint, so that the team can compare the two. */
  besideForm?: 'targetPopulation';
}
/**
 * A part of the question's kind that a version does not ask for: the sentence that a document prints in its place, or `none`, where the
 * part does not fit the question at all (a check that compares no groups) and a document says nothing of it.
 */
export type HeldPart = { part: PartId; sentence: string; none?: undefined } | { part: PartId; none: true; sentence?: undefined };

/**
 * The arrays and maps that `LoadedContent` reaches are `readonly`: the loader freezes what it returns because every request
 * shares it, so `q.options.sort()` or `area.controls.push(...)` would be a runtime TypeError; as a type it is a compile error.
 * The 4.0.0-shaped types further down (`NewQuestion`, `SurvivorMapping`) are not reached and keep plain arrays.
 */
export interface ContentQuestion {
  id: string;
  type: QuestionType;
  text: string;
  principle: string;
  /** Checklist options; an option's id is its text, as in 4.0.0 (`data/questionBank.json`). */
  options?: readonly string[];
  gaps: readonly string[];
  optionGapMap?: Readonly<Record<string, ReadonlyArray<string | OptionMapping>>>;
  /** Kept only on the gate-dependent questions. */
  condition?: { questionId: string; value: string };
  helpText?: string;
  example?: string;
  expectedPractice: string;
  whyAsked: string;
  /** Optional from 5.2.0: only the gate keeps it; a question with `answerPrompts` has none. */
  reasonPrompt?: string;
  /** From 5.2.0, on every non-gate question: the question's own name for each stored status. */
  answerLabels?: Readonly<Record<AnswerKey, string>>;
  /** From 5.2.0, on every non-gate question: what to write in the reason box for each status. */
  answerPrompts?: Readonly<Record<AnswerKey, string>>;
  /**
   * From 5.3.0, on every non-gate question (all or none): the one risk area of the question's own stage that
   * a line from this question is raised under. It is also one of the areas the question maps to.
   */
  primaryArea?: string;
  /** From 5.3.0, with `primaryArea`: must-have or good-practice. */
  tier?: FindingTier;
  /** From 5.3.0, with `primaryArea`: what is missing, one sentence of at most 15 words. */
  gapSentence?: string;
  /** From 5.3.0, question level only: `true` where no control covers the practice; the line says so and shows no controls. */
  noControlCovers?: boolean;
  /**
   * From 5.4.0: controls of the question's areas that do not fit its practice, so they are not suggested for it (`controlsLeftOut`).
   * The areas' own lists keep them.
   */
  controlsNotSuggested?: readonly string[];
  /**
   * From 5.4.0, on a check with a result: controls of its primary area that help once the check has found a problem. They are suggested for
   * that problem, and not while the check is still to be made.
   */
  controlsForProblem?: readonly string[];
  /** Earlier content versions whose `expectedPractice` for this question the owner confirmed is the same practice. */
  practiceSameAs?: readonly string[];
  /**
   * From 5.4.0: the earlier versions whose wording asked something else, by the owner's sign-off: a truthful answer given under a
   * version of `in` may differ from one given now. Only what an entry names is marked; a rewording no entry names is the same question.
   */
  askedOtherwise?: readonly AskedOtherwise[];
  /**
   * From 5.4.0, on a checklist: by option, the names it had in earlier versions, so an earlier tick is read as today's option. An
   * option added since has none.
   */
  optionsBefore?: Readonly<Record<string, readonly string[]>>;
  /** From 5.4.0: what the question asks for, which decides the parts its answer can have. For authors and signers; no screen shows it. */
  kind?: AnswerKind;
  /** From 5.4.0, with `answerParts`: where the question comes from. No screen shows it. */
  source?: string;
  /** From 5.4.0: what "Yes" and "Partly" ask for beside the reason, in the order the form shows it. */
  answerParts?: readonly AnswerPart[];
  /** From 5.4.0: parts of the question's kind that this version does not ask for, and what a document says of each. */
  heldParts?: readonly HeldPart[];
  /** From 5.4.0: a rule stands behind the question, and whether the body that made the rule can grant an exception from it. No screen shows it. */
  ruleBehind?: 'exception' | 'no_exception';
  /** From 5.4.0: until when an open item of the question can wait. Only where one of its types can. */
  due?: DuePoint;
  /**
   * From 5.4.0: the question needs somebody who uses the system. While the project says that nobody has and nobody will, nobody has to answer
   * it, as long as nothing was ever recorded on it (`notAskedForUse`).
   */
  needsUse?: true;
  /** From 5.4.0: what an open item of the question says, for each type that its answers raise. A version that has them raises by type. */
  findingSentences?: Readonly<Partial<Record<ItemType, string>>>;
  /** From 5.4.0: a fifth answer, that a body with the authority waived what the question asks. It is stored as "Not yet" with a code. */
  waived?: Readonly<{ label: string; prompt: string }>;
  evidenceExamples: readonly string[];
}
export interface ContentModule {
  id: string;
  title: string;
  description?: string;
  momentsOfBias?: unknown;
  questions: ContentQuestion[];
}
export interface QuestionBankFile {
  meta: { version: ContentSemver; [k: string]: unknown };
  stages: Record<Stage, { modules: ContentModule[] }>;
}
export interface ResourceLink { title: string; url: string; type?: string }
export interface ContentArea {
  id: string; name: string; stage: Stage; principle: string; description: string;
  context?: string; introduced?: string; exposed?: string; mitigated?: string;
  controls?: readonly string[]; references?: ReadonlyArray<{ citation: string; doi?: string; url?: string; relevance?: string }>;
}
/** No `notebook` or `template` field: availability lives in data/resources.json (FR-CNT-05, ADR-C9). */
export interface ContentControl { id: string; name: string; type: string; description: string; resources?: readonly ResourceLink[] }
export interface AreasFile { meta: { version: ContentSemver; [k: string]: unknown }; areas: ContentArea[]; controls: ContentControl[] }
export interface ReasonCodeEntry {
  code: `na_${string}` | `ny_${string}`;
  status: 'not_applicable' | 'not_yet';
  label: string;
  useWhen: string;
  reasonMustSay: string;
}
export interface ReasonCodesFile { codes: ReasonCodeEntry[] }
export type DocumentHelpFile = Record<DocumentType, string>;
export interface ContentIndexFile {
  running: ContentSemver;
  versions: ContentSemver[];
  /**
   * The versions that have document field maps of their own (`<version>/fieldmaps/`), each with the hash of its three files
   * (`hashFieldMaps`), or null while the version is not released. A version it does not name keeps the frozen maps of `data/fieldmaps/`.
   */
  fieldMaps?: Readonly<Record<ContentSemver, string | null>>;
}
export interface SignOffRecord {
  /** 'pre-processing' | 'in-processing' | 'post-processing' | 'help-and-reason-codes' | 'question-set:<stage>' */
  batch: string;
  approver: string;
  at: string;
  sha256: string;
  items: string[];
}
export interface SignOffsFile { records: SignOffRecord[] }
export interface ResourcesFile {
  /** `file`: the URL path the file is served at, `/templates/<name>.html`; on disk under `public`. */
  templates: Array<{ controlId: string; file: string; kind: string; bytes: number; sha256: string;
    review: { reviewer: string; date: string; outcome: 'passed' | 'failed' } }>;
  /** `file` `/notebooks/<name>.ipynb`, `requirementsFile` `/notebooks/requirements.txt`; `released` only with outcome 'passed'. */
  notebooks: Array<{ controlId: string; file: string; requirementsFile: string; sha256: string; bytes: number;
    review: { reviewer: string; date: string; outcome: 'passed' | 'failed' }; released: boolean }>;
}
export interface LoadedQuestion extends ContentQuestion {
  stage: Stage;
  moduleId: string;
  moduleTitle: string;
  /** 0-based position in the stage in module order (7.1.6). */
  order: number;
}
/** The question-set proposal file `docs/content/question-set-5.0.0/proposal.json`. */
/**
 * An action that leaves a question in the set (`keep`, `reword`, and `replace` for its `newId`) may carry
 * that question's `practiceSameAs`, the versions whose practice the owner confirmed is the same. Once any action of a proposal carries
 * it, the proposal is its source: signing and the content check hold the bank to it, and an action without it means "none".
 */
export type RevisionAction =
  | { action: 'keep'; id: string; originalText: string; reason: string; practiceSameAs?: string[] }
  | { action: 'reword'; id: string; originalText: string; text: string; reason: string; practiceSameAs?: string[] }
  | { action: 'merge'; id: string; originalText: string; into: string; reason: string }
  | { action: 'cut'; id: string; originalText: string; reason: string }
  | { action: 'replace'; id: string; originalText: string; newId: string; reason: string; practiceSameAs?: string[] };
export interface NewQuestion { id: string; stage: Stage; moduleId: string; type: QuestionType; text: string; principle: string;
  options?: string[]; gaps: string[]; optionGapMap?: Record<string, Array<string | OptionMapping>> }
export interface SurvivorMapping { id: string; gaps: string[]; optionGapMap?: Record<string, Array<string | OptionMapping>> }
export interface FieldRepoint { documentType: DocumentType; fieldId: string; from: string; to: string | 'typed_only' }
export interface QuestionSetProposal {
  base: { commit: 'd13be0c'; file: 'data/questionBank.json'; sha256: string };
  status: 'draft' | 'checked' | 'revised' | 'approved';
  actions: RevisionAction[];
  newQuestions: NewQuestion[];
  survivors: SurvivorMapping[];
  decisions: { 'OD-08': string; 'OD-09': string; 'OD-C3': string };
  repoints: FieldRepoint[];
  disputed: Array<{ id: string; proposer: string; checker: string }>;
}
/** A text that a file lacks is null. */
export interface ContentDescriptions {
  platform: string | null;
  stages: ReadonlyArray<{ stage: Stage; label: string | null; description: string | null }>;
  /** `momentsOfBias` is as the file has it, or null. */
  modules: ReadonlyArray<{ id: string; title: string; description: string | null; momentsOfBias: unknown }>;
}
export interface LoadedContent {
  semver: ContentSemver;
  contentHash: string;
  questions: ReadonlyMap<string, LoadedQuestion>;
  areas: ReadonlyMap<string, ContentArea>;
  controls: ReadonlyMap<string, ContentControl>;
  reasonCodes: readonly ReasonCodeEntry[];
  documentHelp: DocumentHelpFile;
  /**
   * What the files say about the platform, each stage and each module, for the owner's signature. No page reads them from
   * here. The loader always fills them in; content built by hand may leave them out, and then cannot be signed.
   */
  descriptions?: ContentDescriptions;
  /** The version's own document field maps, for the owner's signature and its sheet (`contentWithFieldMaps`). The loader leaves them out: a document reads its map by itself. */
  fieldMaps?: Readonly<Record<DocumentType, FieldMap>>;
  /**
   * Which stages apply at each development stage (`projectConfig.json` stageApplicability); null when the content has no
   * table, which leaves every stage applying.
   */
  stageApplicability: Readonly<Record<DevelopmentStage, readonly Stage[]>> | null;
  /** True only when `projectConfig.json` says `"controlSuggestionsApproved": true`; absent means false (controls hidden). */
  controlSuggestionsApproved: boolean;
}
