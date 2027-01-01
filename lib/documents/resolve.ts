import type { OrgRole } from '@prisma/client';
import type { CalendarDate, DecisionVersionRow, DocumentType, ScopeAnswer, Stage, UtcInstant } from '@/types/record';
import { STATUSES } from '@/lib/decision/rules';
import { answerField, layoutSeal } from './fieldMaps';
import { questionOfAnswer } from '@/lib/question/changedSince';
import { STAGES } from '@/types/record';
import type {
  AcceptedRiskView, ContentRef, DeciderView, ErasedMark, EvidenceItemView, FindingEventView, FindingView, ItemDecisionView, MitigationVersionView, UserRef,
} from '@/types/api';
import type { AnswerKey, FindingTier, LoadedContent, LoadedQuestion, PartId } from '@/types/content';
import type { FieldMap, FieldMapEntry, FieldSource, RecordPart, SourceStage, StageShow } from '@/types/documents';
import type { ManifestFact, SealManifest, SealRef } from '@/types/seal';
import { answerLabel } from '@/lib/question/answerWords';
import { listedContents, loadContent, runningContent } from '@/lib/content/loader';
import { controlSuggestionsOn, controlsForArea, controlsForQuestion, questionAreaIds, withoutControls, type ControlGroup } from '@/lib/content/suggestions';
import { outsideRoleSentence, ROLE_LABEL } from './outsideRole';
import { besideLines, day, mitigationNotes, problemLine, sentences, workLine, type Lines, type Paper } from './open/block';
import { OPEN_COPY } from './open/copy';
import { otherStageLines, stageField, type StageTools } from './open/fields';
import { goneNow, stageOfForm, stageView, type StageView } from './stageView';
import { studyOnlyInUse } from '@/lib/question/studyOnly';
import { accepterLine } from '@/lib/findings/labels';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import { usesAreaFindings } from '@/lib/content/findingFields';
import { FindingIntegrityError, areaTier, controlCoverage, controlLines, controlsLeftOut, placeEarlierFinding, shownLine, type ControlCoverage, type ShownLine } from '@/lib/findings/lines';
import { unknownFindingSource } from '@/lib/findings/source';
import { AppError } from '@/lib/http/errors';
import { eatDate, isOverdue } from '@/lib/followup/overdue';
import { formatDay, formatDeclaredDate } from '@/lib/format/dates';
import { DATASET_SIZE_WORDS, PERSONAL_DATA_WORDS } from '@/lib/project/labels';
import { PROJECT_FORM_COPY } from '@/lib/project/form/copy';
import { gateQuestionId } from '@/lib/project/applicability';
import { personalDataMismatch } from '@/lib/project/personalDataMismatch';
import { REVIEW_COPY } from '@/lib/review/copy';
import { formatHasLines } from '@/lib/integrity/sealCheck.mjs';
import { formatFingerprint } from '@/lib/seal/format';
import {
  CLOSED_NO_LONGER_APPLIES, CONTROLS_AFTER_APPROVAL, ETHICS_APPROVED, ETHICS_NOT_REQUIRED, ETHICS_SUBMITTED, FILE_NAME_ERASED, FINDING_CLOSED, GATE_DERIVED_NA, SYSTEM_IN_USE, assignedToLine, closedByLine,
  noDecisionLine, checkAgainLine, decidedByLine, decidedInLine, decisionSource,
  doneEvidenceLine, evidenceFileLine, fileErasedLine, findingOnQuestion, findingOnRemovedQuestion, findingStatusLine, formatUtcDay, fromQuestion, lastCheckNoteLine, personalDataAnswerLine,
  questionSource, reviewLineText, docTextErasedLine, draftReviewLine, utcSecond, wordsThenCode, AREA_FINDING_SOURCE, LINE_STATUS_WORD, TIER_WORD, areaLineText, shortLineText,
} from './copy';
import { allPartLines, onePartLine, type PrintedAnswer } from './answerParts';
import type { ResolvedField } from './render';

/**
 * Field resolution for the data card and the model card (FR-DOC-02, FR-DOC-03, FR-DOC-05; SRS 10.3.1). The copy below is
 * fixed by the SRS; the document tests import these constants rather than repeat the text.
 */

export { outsideRoleSentence, ROLE_LABEL };
export {
  STATEMENT, SEALED_NOTE, NOT_RECORDED, NOT_RECORDED_AT_ISSUE, PROJECT_MARK, TYPED_MARK, NO_EVIDENCE, formatUtcDay, utcSecond,
} from './copy';
import {
  DRAFT_PROJECT_MARK, NOT_RECORDED, NOT_RECORDED_AT_ISSUE, NOT_RECORDED_YET, NOT_SEALED, PERSONAL_DATA_DIFFERS_DRAFT, PERSONAL_DATA_DIFFERS_SEALED, PROJECT_MARK, TYPED_AT_ISSUE, TYPED_MARK, NO_EVIDENCE, NONE,
} from './copy';
import { FROM_PROJECT_FORM, LATE, morePassedSince, noUseLine, type Lateness } from './copy';

/** One decision version of a seal's manifest with the people, evidence and erasure marks of its row. */
export interface SealedDecision {
  row: DecisionVersionRow; content: ContentRef; enteredBy: UserRef; decidedBy: DeciderView | null;
  evidence: EvidenceItemView[]; reasonErased: ErasedMark | null;
  /** When the typed parts of the answer were erased; absent or null when they were not. */
  partTextsErased?: ErasedMark | null;
}
export interface SealedFinding {
  finding: FindingView; mitigations: MitigationVersionView[]; acceptedRisk: AcceptedRiskView | null; events: FindingEventView[];
  /** Of a finding that somebody outside the team reported. A text is null where none was given and once it was erased. */
  reported?: { by: string | null; how: string | null; on: CalendarDate | null };
}
/**
 * One line of an area finding as a seal holds it, from `/2` on: its raising version, and its
 * status and answer at sealing, derived from the rows the seal names. `answer` is the sealed version's label in the words of the
 * content it was saved under; null for a withdrawn question or one the gate left out.
 */
export interface SealedLine {
  /** `raisingSemver`: the content version the raising version was saved under, as the seal names it. */
  id: string; areaFindingId: string; questionId: string; raisingVersionId: string; raisingSemver: string;
  /** `moved`: the question stands on a newer finding, which has its own state. */
  status: 'short' | 'in_place' | 'withdrawn' | 'moved'; answer: string | null;
}
/** A stage as a seal holds it: the seal's own facts. */
export type StageSeal = SealRef & { kind: 'sealed'; fingerprint: string; sealedAt: UtcInstant; sealedBy: UserRef; sealedByRole: OrgRole; enteredByPeople: number };
/** A review of a stage as a draft names it: never its seal, manifest or sealed answers (path to outputs, ADR 0023). */
export interface DraftReviewRef { reviewId: string; reviewName: string }
/**
 * A stage as a draft holds it: its current answers at `takenAt`, in place of a seal (ADR 0023). `openReview` is the stage's review
 * that is open and not sealed, if any; `lastSealedReview` the latest sealed one, if any. Both null: the stage has no review at all.
 */
export type StageDraft = {
  kind: 'draft'; key: `draft:${Stage}`; takenAt: UtcInstant; enteredByPeople: number;
  openReview: DraftReviewRef | null; lastSealedReview: DraftReviewRef | null;
};
/** An answer that a state of the stage rests on, the present one or an earlier one, with the version whose words it was given in. */
export interface RecordedAnswer { row: DecisionVersionRow; content: ContentRef; partTextsErased: ErasedMark | null }
/** What the project's form said, who said it, and when. */
export interface RecordedFact { fact: ManifestFact['fact']; number: number; value: string | null; by: UserRef | null; at: UtcInstant }
/** What a manifest of the third format holds beside answers and findings, as its rows have it: by id, the decisions and the answers. */
export interface StageRecord {
  decisions: ReadonlyMap<string, ItemDecisionView>;
  answers: ReadonlyMap<string, RecordedAnswer>;
  /** By their numbers within each kind. */
  facts: readonly RecordedFact[];
  /** The questions as the stage's own version words them. */
  own: LoadedContent;
}
/** What a seal cannot know, read when a document is made of it: the stage that the form gives now where it is another, the first use, and the stage's newer seal. */
export interface SinceSeal { stage: { value: string | null; at: UtcInstant } | null; inUseSince: UtcInstant | null; newerSeal: UtcInstant | null }
export interface SnapshotStage {
  stage: Stage;
  seal: StageSeal | StageDraft;
  preparedFor: string | null;
  manifest: SealManifest;
  decisions: ReadonlyMap<string, SealedDecision>;   // question id -> the sealed current version (manifest entries carrying an id)
  /** Questions the seal records as not applicable because of the gate answer (manifest entries `derived: not_applicable_gate`): question id -> the gate's decision version id. */
  derived: ReadonlyMap<string, string>;
  /** The questions that nobody had to answer because nobody uses the system (`notAskedInSeal`). */
  noUse?: ReadonlySet<string>;
  findings: readonly SealedFinding[];               // every finding of the manifest, its current mitigation versions and accepted risk
  /** Every line of the manifest (none in `/1`), by line id. */
  lines: readonly SealedLine[];
  /** Absent in the first two formats, which have no open items. */
  record?: StageRecord;
}
export type SealedStage = SnapshotStage & { seal: StageSeal };
/**
 * Where a snapshot's rows come from: seals (an issued document), or the current answers at `takenAt` (a draft; ADR 0023).
 * `omittedAnswers` counts the current answers a draft left out because the running content no longer holds their question:
 * the working report's page 1 is to print a line for them, so nothing is dropped without a word.
 */
export type SnapshotProvenance =
  | { kind: 'sealed' }
  | {
    kind: 'draft'; takenAt: UtcInstant; omittedAnswers: number;
    /**
     * Finding id -> its question's words in the content version its raising decision was recorded against, for each title-less
     * shortfall finding whose question the running content no longer holds; null when that version is not listed or lacks the
     * question. Such a finding prints from here, never from the running content, and is never dropped.
     */
    recordedQuestionWords: ReadonlyMap<string, string | null>;
  };
export interface DocumentSnapshot {
  provenance: SnapshotProvenance;
  documentType: DocumentType;
  reviewStage: Stage;
  chosen: SnapshotStage;
  /** stages[reviewStage] is chosen. Sealed: null means that stage was never sealed (D3). Draft: never null; a stage with no answers is empty. */
  stages: Readonly<Record<Stage, SnapshotStage | null>>;
  contents: ReadonlyMap<string, LoadedContent>;         // by contentVersionId, every version a sealed decision was answered against
  project: { name: string; description: string | null; metadata: Readonly<Record<string, string | null>> };
  organisationName: string;
  today: CalendarDate;                                  // eatDate(now) at the read
  /** The tombstones of the rows the snapshot holds: table -> row id -> erased field (digest name) -> the UTC date of its erasure. */
  erasures: Readonly<Record<'evidence' | 'findings' | 'mitigation_versions' | 'accepted_risks' | 'stage_reviews', ReadonlyMap<string, ReadonlyMap<string, CalendarDate>>>>;
}
/** The only snapshot the issue path takes (a draft is never issued). */
export type SealedSnapshot = DocumentSnapshot & {
  sinceSeal?: SinceSeal;
  provenance: { kind: 'sealed' }; chosen: SealedStage; stages: Readonly<Record<Stage, SealedStage | null>>;
};

// ─── Field resolution (FR-DOC-02, FR-DOC-03, FR-DOC-05; SRS 10.3.1 D1 to D9) ─────────────────────────────────

/** The companion text field of each project value that can be "other" (as the project form and the descriptive line show it). */
export const OTHER_COMPANIONS: Readonly<Record<string, string>> = { aiSystemType: 'aiSystemTypeOther', deploymentSector: 'deploymentSectorOther', datasetType: 'datasetTypeOther' };

export type RowRef = { sourceTable: string; sourceId: string; field: string | null };
export interface ResolvedPart { text: string | null; provenance: string; sources: RowRef[]; /** The stages it read, by `stageKey`. */ stageKeys: string[]; /** Decision versions whose extract this part printed. */ decisionIds: string[]; /** It says that something is not recorded, so the preview marks its field. */ gap?: true; /** Its list is empty, and a field that holds nothing else is left out. */ omit?: true; /** The question its text speaks of, and whether the text begins with it. */ question?: { id: string; text: string; stands: boolean } }
export type SourceResolver<K extends FieldSource['kind']> = (
  source: Extract<FieldSource, { kind: K }>, snap: DocumentSnapshot, typed: Readonly<Record<string, string>>, entry: FieldMapEntry, seen: Map<string, string>, map: Pick<FieldMap, 'fields'>,
) => ResolvedPart;

const part = (p: Partial<ResolvedPart> = {}): ResolvedPart => ({ text: null, provenance: '', sources: [], stageKeys: [], decisionIds: [], ...p });

const SCOPE_WORD: Readonly<Record<ScopeAnswer, string>> = { yes: 'Yes', no: 'No', not_sure: 'Not sure' };
const FINDING_STATE_WORD: Readonly<Record<string, string>> = {
  open: 'Open', closed_mitigation: 'Closed by a mitigation', closed_accepted_risk: 'Closed by an accepted risk', withdrawn: 'Withdrawn',
  moved: FINDINGS_COPY.moved.state, ...FINDINGS_COPY.items.state,
};

/** A table of words, read by key; a key with no word is a defect, not a blank. */
function word<K extends string>(table: Readonly<Record<K, string>>, key: string, what: string): string {
  if (!Object.hasOwn(table, key)) throw new Error(`documents: no word for ${what} "${key}"`);
  return table[key as K];
}

/** The UTC date a field of a row was erased, or null when no tombstone names it. */
function erasedAt(snap: DocumentSnapshot, table: keyof DocumentSnapshot['erasures'], id: string, field: string): CalendarDate | null {
  return snap.erasures[table].get(id)?.get(field) ?? null;
}

/**
 * A text the row holds, else the SRS 7.5.6 line for erased text, else a thrown error: a null with no tombstone is a broken row, and
 * "erased" is never printed for a text that was not.
 */
export function textOf(snap: DocumentSnapshot, table: keyof DocumentSnapshot['erasures'], id: string, field: string, value: string | null): string {
  if (value !== null) return value;
  const on = erasedAt(snap, table, id, field);
  if (on === null) throw new Error(`documents: ${table} ${id} has no ${field} and no tombstone for it`);
  return docTextErasedLine(on);
}

const runningOf = new WeakMap<DocumentSnapshot, LoadedContent>();
/** The running content, read once per snapshot. */
function running(snap: DocumentSnapshot): LoadedContent {
  let c = runningOf.get(snap);
  if (c === undefined) { c = runningContent(); runningOf.set(snap, c); }
  return c;
}
/** The question in the running content, for the words of a finding whose seal names a version that is not listed. */
function runningQuestion(snap: DocumentSnapshot, questionId: string): LoadedQuestion {
  const c = running(snap);
  const q = c.questions.get(questionId);
  if (q === undefined) throw new Error(`documents: question ${questionId} is not in content ${c.semver}`);
  return q;
}

/** The stage whose version of the questions gives the document its layout and the layout's questions their words. A draft has one version, the running one. */
export const layoutStage = (snap: DocumentSnapshot): SnapshotStage =>
  isDraft(snap) ? snap.chosen : layoutSeal(snap.documentType, snap.reviewStage, snap.chosen, (stage) => snap.stages[stage], (s) => (s.manifest as Partial<SealManifest>).content?.semver);

/**
 * The question as the document's map has it: the map belongs to the content of one of the document's seals (in a draft, the running
 * one), so a question that the running content has lost is still found.
 */
function mapQuestion(snap: DocumentSnapshot, questionId: string): LoadedQuestion {
  const c = mapContent(snap);
  const q = c.questions.get(questionId);
  // The map was checked against this content when it was loaded (parseFieldMap), so this is a broken deployment.
  if (q === undefined) throw new Error(`documents: question ${questionId} is not in content ${c.semver}`);
  return q;
}
const mapContent = (snap: DocumentSnapshot): LoadedContent => namingContent(layoutStage(snap), snap) ?? running(snap);

function stageSource(stage: SourceStage, snap: DocumentSnapshot): SnapshotStage | null {
  return snap.stages[stage === 'review' ? snap.reviewStage : stage];
}

/** A stage's key in `ResolvedPart.stageKeys`: its seal's id, or `draft:<stage>`. */
function stageKey(s: SnapshotStage): string {
  switch (s.seal.kind) {
    case 'sealed': return s.seal.sealId;
    case 'draft': return s.seal.key;
  }
}

/**
 * The gap line of a stage a field reads, or null when the stage has rows to print (D3 as amended for drafts, ADR 0023). Sealed: a
 * stage never sealed is null and reads `NOT_RECORDED_AT_ISSUE`. Draft: every stage is present, and one with no current decision,
 * gate-derived entry or finding reads `NOT_RECORDED_YET`. A sealed stage with no decisions is not a gap: it prints as it always did.
 */
function stageGap(snap: DocumentSnapshot, s: SnapshotStage | null): string | null {
  switch (snap.provenance.kind) {
    case 'sealed': return s === null ? NOT_RECORDED_AT_ISSUE : null;
    case 'draft':
      if (s === null) throw new Error('documents: a draft snapshot holds every stage, and one is missing');
      return s.decisions.size === 0 && s.derived.size === 0 && (s.noUse?.size ?? 0) === 0 && s.findings.length === 0 ? NOT_RECORDED_YET : null;
  }
}

/** Whether the snapshot is a draft: the rules that differ for a draft (typed values, the typed gap) read this. */
function isDraft(snap: DocumentSnapshot): boolean {
  switch (snap.provenance.kind) {
    case 'sealed': return false;
    case 'draft': return true;
  }
}

/** The line under a project value: the issued document's PROJECT_MARK, or in a draft one that never calls it a sealed record. */
function projectMark(snap: DocumentSnapshot): string {
  switch (snap.provenance.kind) {
    case 'sealed': return PROJECT_MARK;
    case 'draft': return DRAFT_PROJECT_MARK;
  }
}

/** The gap lines: a field that prints one is not recorded (FR-DOC-08), and the line prints once in it. */
const isGap = (t: string | null): boolean => t === NOT_RECORDED_AT_ISSUE || t === NOT_RECORDED_YET;

/**
 * Every stage of a snapshot comes from where its provenance says: a draft never holds a seal (it would read a seal's rows, ADR 0023),
 * and a sealed snapshot never holds a draft stage (it would issue one). A snapshot that mixes them is a defect and throws.
 */
function assertOneProvenance(snap: DocumentSnapshot): void {
  for (const s of [snap.chosen, ...STAGES.map((st) => snap.stages[st])]) {
    if (s !== null && s.seal.kind !== snap.provenance.kind) {
      throw new Error(`documents: a ${snap.provenance.kind} snapshot holds a ${s.seal.kind} stage (${s.stage}); its provenance is mixed`);
    }
  }
}

/**
 * The source rows of printed evidence: one for the file's bytes (`field` null), and one for each text the extract prints, named as
 * erase_text_field keys them (`fileName`, `url`, `label`); the function nulls a document through a row whose field is the key or the column.
 */
function evidenceRows(items: readonly EvidenceItemView[]): RowRef[] {
  return items.flatMap((e): RowRef[] => [
    { sourceTable: 'evidence', sourceId: e.id, field: null },
    ...(e.kind === 'file' ? [{ sourceTable: 'evidence', sourceId: e.id, field: 'fileName' }] : [
      { sourceTable: 'evidence', sourceId: e.id, field: 'url' }, { sourceTable: 'evidence', sourceId: e.id, field: 'label' },
    ]),
  ]);
}

// A decision, as an extract ---------------------------------------------------------------------------------

type PartName = RecordPart;
const ALL_PARTS: ReadonlySet<PartName> = new Set<PartName>(['status', 'reason', 'options', 'evidence', 'scope']);

function declaredText(row: DecisionVersionRow): string | null {
  if (row.declaredOn === null || row.declaredPrecision === null) return null;
  const day = row.declaredOn.toISOString().slice(0, 10);
  return formatDeclaredDate(row.declaredPrecision === 'year' ? day.slice(0, 4) : row.declaredPrecision === 'month' ? day.slice(0, 7) : day);
}

function deciderText(d: SealedDecision): string | null {
  return d.decidedBy === null ? null : d.decidedBy.kind === 'member' ? d.decidedBy.user.name : ROLE_LABEL[d.decidedBy.role];
}

function provenanceOf(d: SealedDecision): string {
  const who = deciderText(d);
  const when = declaredText(d.row);
  if (who === null) return decisionSource(d.row.questionId, d.row.versionNumber);
  // A date known only to the month or the year is decided "in" it, a whole day "on" it (the precision is the row's, never read from the text).
  const decided = when !== null && (d.row.declaredPrecision === 'month' || d.row.declaredPrecision === 'year') ? decidedInLine(who, when) : decidedByLine(who, when);
  return `${decisionSource(d.row.questionId, d.row.versionNumber)} ${decided}`;
}

/** A link item's address as text. Read by key: the redirect-origin lint reads any `.url` as a request address, and this one is stored text. */
const linkOf = (e: EvidenceItemView): string | null => e['url'];

/**
 * One evidence item as a document prints it, with the SRS 7.5.6 lines for erasure: erased link text
 * reads `docTextErasedLine` ("Text erased on <date> at the organisation's request."), an erased file name "File name erased", and a file
 * whose bytes were erased `fileErasedLine` ("<file name>: file erased on <date> at the organisation's request. ...").
 * A text that is null with no tombstone is a broken row and throws.
 */
function evidenceItem(e: EvidenceItemView, snap: DocumentSnapshot): string {
  if (e.kind === 'link') {
    const label = e.label !== null ? `'${e.label}'` : erasedAt(snap, 'evidence', e.id, 'label') !== null ? docTextErasedLine(erasedAt(snap, 'evidence', e.id, 'label') as string) : '';
    const url = linkOf(e) ?? textOf(snap, 'evidence', e.id, 'url', null);
    return `link ${label} ${url}`.replace(/ {2,}/g, ' ');
  }
  const name = e.fileName ?? (erasedAt(snap, 'evidence', e.id, 'fileName') !== null ? FILE_NAME_ERASED : textOf(snap, 'evidence', e.id, 'fileName', null));
  if (e.erased !== null) return fileErasedLine(name, e.erased.erasedOn);
  return evidenceFileLine(name, e.sha256 === null ? null : formatFingerprint(e.sha256, 'short'));
}

/**
 * D2: "Not applicable (<the code's label>). Reason: '<reason>'", the reason read from the decision's own content; an erased reason
 * prints the SRS 7.5.6 line without quotes. A reason that was never typed (NULL, not erased) prints no "Reason:" part at all.
 */
export function notApplicableLine(d: SealedDecision, content: LoadedContent, stage: SnapshotStage): string {
  return notApplicableParts(d, content, stage, (label, codeLabel) => `${label} (${codeLabel}).`);
}

/**
 * The working report's reason line for a not applicable answer: "<the code's label>. Reason: '<reason>'". Page 1 prints the
 * answer's label on its own "Answer:" line, so this line leaves it out rather than say it
 * twice; the reason part reads as `notApplicableLine`'s.
 */
export function notApplicableReasonLine(d: SealedDecision, content: LoadedContent, stage: SnapshotStage): string {
  return notApplicableParts(d, content, stage, (_label, codeLabel) => `${codeLabel}.`);
}

function notApplicableParts(d: SealedDecision, content: LoadedContent, stage: SnapshotStage, stemOf: (label: string, codeLabel: string) => string): string {
  const code = content.reasonCodes.find((c) => c.code === d.row.reasonCode);
  if (code === undefined) throw new Error(`documents: reason code ${String(d.row.reasonCode)} of ${d.row.id} is not in content ${content.semver}`);
  // The question's own word for the answer, read from the decision's own content (D4); the shared word when it names none.
  // A question that content lacks is a fault, refused by name as `extract` refuses it, not printed in the shared word.
  const own = content.questions.get(d.row.questionId);
  if (own === undefined) throw new Error(`documents: question ${d.row.questionId} is not in its own content ${content.semver}`);
  const stem = stemOf(answerLabel(own, 'not_applicable'), code.label);
  const line = d.reasonErased !== null ? `${stem} Reason: ${docTextErasedLine(d.reasonErased.erasedOn)}` : d.row.reason === null ? stem : `${stem} Reason: '${d.row.reason}'`;
  return studyOnlyInUse(d.row, stageOfForm(stage)) ? `${line} ${SYSTEM_IN_USE}` : line;
}

function evidenceLine(d: SealedDecision, snap: DocumentSnapshot): string {
  return d.evidence.length === 0 ? NO_EVIDENCE : `Evidence: ${d.evidence.map((e) => evidenceItem(e, snap)).join('; ')}`;
}

/** The answer's label with the label of its reason code, both from the decision's own content. One that says that a body waived it has no code. */
function statusWithCode(d: SealedDecision, own: LoadedQuestion, snap: DocumentSnapshot): string {
  if (d.row.answerCode === 'waived') return answerLabel(own, d.row.status as AnswerKey, true);
  const code = snap.contents.get(d.row.contentVersionId)?.reasonCodes.find((c) => c.code === d.row.reasonCode);
  if (code === undefined) throw new Error(`documents: reason code ${String(d.row.reasonCode)} of ${d.row.id} is not in content ${d.content.semver}`);
  return `${answerLabel(own, d.row.status as AnswerKey)} (${code.label})`;
}

/**
 * The lines and source rows of one decision. `parts` are the record parts to print; `option` restricts the options part to one
 * checklist option (a `record_option` source). The question stem comes first, and the evidence line always comes last, the list
 * or `NO_EVIDENCE` (D9): every evidence file printed is a source row. The answer's own parts (what was found, what it rests on) print
 * after the rest of it, all of them, whichever record parts or option the map names: a layout from before the results can print a question
 * by one option of its list alone, and a concern recorded for it has to show there, whether or not that option is ticked.
 */
function extract(d: SealedDecision, sealed: SnapshotStage, snap: DocumentSnapshot, parts: ReadonlySet<PartName>, option?: string, noRecord = false): ResolvedPart {
  const content = snap.contents.get(d.row.contentVersionId);
  if (content === undefined) throw new Error(`documents: content ${d.row.contentVersionId} is not in the snapshot`);
  const own = content.questions.get(d.row.questionId);
  if (own === undefined) throw new Error(`documents: question ${d.row.questionId} is not in its own content ${content.semver}`);
  const lines: string[] = [own.text];
  const sources: RowRef[] = [];
  const wantsReason = parts.has('reason') || parts.has('status');
  if (d.row.status === 'not_applicable' && wantsReason) {
    lines.push(notApplicableLine(d, content, sealed));
    sources.push({ sourceTable: 'decision_versions', sourceId: d.row.id, field: 'reason' });
  } else {
    if (parts.has('status') && d.row.status !== null) {
      // SRS 7.5.6: a Not yet decision prints "Not yet (<label>)", the label read from the decision's own content.
      if (!(STATUSES as readonly string[]).includes(d.row.status)) throw new Error(`documents: no word for status "${d.row.status}"`);
      // The question's own word for it, from the decision's own content (D4): the same voice as the stem printed above it.
      lines.push(`Status: ${d.row.status === 'not_yet' ? statusWithCode(d, own, snap) : answerLabel(own, d.row.status as AnswerKey)}`);
    }
    // A reason never typed (NULL, not erased) prints no line; an erased one prints its erasure line.
    if (parts.has('reason') && (d.reasonErased !== null || d.row.reason !== null)) {
      lines.push(`Reason: ${d.reasonErased !== null ? docTextErasedLine(d.reasonErased.erasedOn) : d.row.reason}`);
      sources.push({ sourceTable: 'decision_versions', sourceId: d.row.id, field: 'reason' });
    }
  }
  if (parts.has('scope') && d.row.scopeAnswer !== null) lines.push(personalDataAnswerLine(word(SCOPE_WORD, d.row.scopeAnswer, 'scope answer')));
  // A whole decision lists the options of a checklist question; any other question has none to list.
  if (parts.has('options') && (own.type === 'checklist' || option !== undefined)) {
    if (option === undefined && own.options === undefined) throw new Error(`documents: checklist ${d.row.questionId} has no options in content ${content.semver}`);
    for (const o of option === undefined ? [...(own.options as readonly string[])] : [option]) lines.push(`${o}: ${d.row.optionsInPlace.includes(o) ? 'Ticked' : 'Not ticked'}`);
  }
  const answered = allPartLines(printedAnswer(d, sealed, snap));
  lines.push(...answered.lines);
  if (answered.texts) sources.push(partTextsRow(d));
  lines.push(noRecord ? OPEN_COPY.noRecord : evidenceLine(d, snap));
  sources.push(...evidenceRows(d.evidence));
  if (d.decidedBy?.kind === 'outside_role') lines.push(outsideRoleSentence(d.enteredBy.name, d.decidedBy.role));
  return part({ text: lines.join('\n'), provenance: provenanceOf(d), sources, decisionIds: [d.row.id], question: { id: own.id, text: own.text, stands: true }, ...(answered.gap && { gap: true as const }) });
}

/** The answer with the two versions of its question that its parts are read by: its own, and that of its stage's seal or, in a draft, the running one. */
function printedAnswer(d: SealedDecision, sealed: SnapshotStage, snap: DocumentSnapshot): PrintedAnswer {
  const own = snap.contents.get(d.row.contentVersionId)?.questions.get(d.row.questionId);
  if (own === undefined) throw new Error(`documents: question ${d.row.questionId} is not in its own content ${d.content.semver}`);
  const asked = (isDraft(snap) ? running(snap) : sealContentOf(sealed))?.questions.get(d.row.questionId) ?? own;
  return { row: d.row, own, asked, textsErasedOn: d.partTextsErased?.erasedOn ?? null };
}
/** Under this name the operator's erasure of an answer's texts finds the documents that printed one. */
const partTextsRow = (d: SealedDecision): RowRef => ({ sourceTable: 'decision_versions', sourceId: d.row.id, field: 'partTexts' });

/** What stands in place of an answer to a question that needs a user, where nobody uses the system. */
export const noUseOf = (s: Pick<SnapshotStage, 'seal'>): string => noUseLine(s.seal.kind === 'sealed' ? formatDay(s.seal.sealedAt) : null);

/** The answer of a question in the seal of its stage, or what a field prints in its place: the stage's gap line (D3), the gate's line, or nothing (D1). */
type Found = { sealed: SnapshotStage; stageKeys: string[]; decision: SealedDecision } | { instead: ResolvedPart; derived: boolean };
function findDecision(questionId: string, snap: DocumentSnapshot): Found {
  const sealed = snap.stages[mapQuestion(snap, questionId).stage];
  const gap = stageGap(snap, sealed);
  if (gap !== null || sealed === null) return { instead: part({ text: gap }), derived: false };       // D3, as amended for drafts
  const stageKeys = [stageKey(sealed)];
  const d = sealed.decisions.get(questionId);
  const gate = sealed.derived.get(questionId);
  if (d === undefined && gate !== undefined) {
    // The gate answered "no": the seal records this question as not applicable because of it (SRS 7.5.6, FR-CNT-04).
    const from = [...sealed.decisions.values()].find((x) => x.row.id === gate);
    if (from === undefined) throw new Error(`documents: question ${questionId} is derived from decision version ${gate}, which the seal does not hold`);
    return { instead: part({ text: GATE_DERIVED_NA, provenance: `${fromQuestion(from.row.questionId, from.row.versionNumber)}.`, stageKeys }), derived: true };
  }
  if (d === undefined && sealed.noUse?.has(questionId) === true) return { instead: part({ text: noUseOf(sealed), provenance: FROM_PROJECT_FORM, stageKeys }), derived: true };
  if (d === undefined || d.row.status === 'withdrawn') return { instead: part({ stageKeys }), derived: false };   // D1
  return { sealed, stageKeys, decision: d };
}

/**
 * One part of an answer by itself (`record_part`). It is not a use of the question: it never prints "See <field>" and never causes one.
 * An answer other than "Yes" or "Partly" has no parts, so the field gives the answer instead, without its reason. The question is
 * named, not printed: `resolveFields` puts it above the line where the reader would otherwise take the line for another question's.
 */
function answerPart(questionId: string, id: PartId, snap: DocumentSnapshot): ResolvedPart {
  const found = findDecision(questionId, snap);
  if ('instead' in found) return { ...found.instead, question: { id: questionId, text: mapQuestion(snap, questionId).text, stands: false } };
  const { sealed, stageKeys, decision: d } = found;
  const a = printedAnswer(d, sealed, snap);
  const base = { provenance: provenanceOf(d), stageKeys, decisionIds: [d.row.id], question: { id: questionId, text: a.own.text, stands: false } };
  if (d.row.status === 'done' || d.row.status === 'partly') {
    const p = onePartLine(a, id);
    return part({ ...base, text: p.text, sources: p.texts ? [partTextsRow(d)] : [], ...(p.gap && { gap: true as const }) });
  }
  return part({ ...base, text: `Status: ${statusWithCode(d, a.own, snap)}` });
}

/**
 * One record part, the first rule that applies: the stage's gap line (D3); for a gate-derived question, `See <that id>` in any
 * field but the first that names it, else the gate-derived line; no text for a withdrawn or missing decision (D1); `See <that id>`
 * in any field but the first (D4); otherwise the extract, whole in the first of several fields.
 */
function recordPart(questionId: string, parts: ReadonlySet<PartName>, option: string | undefined, snap: DocumentSnapshot, entry: FieldMapEntry, seen: Map<string, string>, map: Pick<FieldMap, 'fields'>): ResolvedPart {
  const found = findDecision(questionId, snap);
  const first = seen.get(questionId);
  const later = first !== undefined && first !== entry.fieldId;
  const question = { id: questionId, text: mapQuestion(snap, questionId).text, stands: false };
  if ('instead' in found) {
    if (later) return { ...(found.derived ? part({ text: `See ${first}`, stageKeys: found.instead.stageKeys }) : found.instead), question };
    const beside = besideAnswer(questionId, null, snap, map);
    if (beside.lines.length === 0) return { ...found.instead, question };
    // Something stands on a question with no answer, so the line that names it stands above, and the field still has a gap.
    const none = found.instead.text === null;
    return { ...found.instead, question, text: [found.instead.text ?? noDecisionLine(questionId), ...beside.lines].join('\n'), sources: [...found.instead.sources, ...beside.sources], ...(none && { gap: true as const }) };
  }
  const { sealed, stageKeys, decision: d } = found;
  if (later) return part({ text: `See ${first}`, stageKeys, question });                      // D4, later field
  const wholeDecision = first === entry.fieldId;                                              // D4, first field of several
  const noRecord = viewOf(sealed)?.toConfirm.some((c) => c.questionId === questionId && c.why === 'record') === true;
  const e = extract(d, sealed, snap, wholeDecision ? ALL_PARTS : parts, wholeDecision ? undefined : option, noRecord);
  const beside = besideAnswer(questionId, d.row.id, snap, map);
  return { ...e, stageKeys, text: [e.text, ...beside.lines].join('\n'), sources: [...e.sources, ...beside.sources] };
}

const views = new WeakMap<SnapshotStage, { view: StageView | null }>();
/** What the stage's record says of its open questions, read once for the whole document; null for a stage from before they stood on the list one by one. */
export function viewOf(s: SnapshotStage): StageView | null {
  const known = views.get(s) ?? { view: stageView(s) };
  views.set(s, known);
  return known.view;
}
/** What stands beside a question's answer, or in place of one: why it is asked all the same, a problem nobody cleared, a decision, and that it cannot be found out. `answerId`: the answer printed above. */
function besideAnswer(questionId: string, answerId: string | null, snap: DocumentSnapshot, map: Pick<FieldMap, 'fields'>): Lines {
  const { stage } = mapQuestion(snap, questionId);
  const s = snap.stages[stage];
  const view = s === null ? null : viewOf(s);
  if (s === null || view === null) return { lines: [], sources: [] };
  const beside = besideLines(view.questions.filter((q) => q.questionId === questionId), answerId, view.limits.get(questionId) ?? null, stageTools(s, view, snap, map, stage));
  const asked = view.project.disputedNo && s.record?.own.questions.get(questionId)?.condition !== undefined;
  return { lines: [...(asked ? [OPEN_COPY.disputedNo] : []), ...beside.lines], sources: beside.sources };
}

/** One block for each named question: its answer, what its check showed and any problem that still stands, and the field with the rest of it. */
function resultsPart(source: Extract<FieldSource, { kind: 'results' }>, snap: DocumentSnapshot, map: Pick<FieldMap, 'fields'>): ResolvedPart {
  const found = source.questionIds.map((id) => ({ id, found: findDecision(id, snap) }));
  const stageKeys = [...new Set(found.flatMap(({ found: f }) => ('instead' in f ? f.instead.stageKeys : f.stageKeys)))];
  const gaps = found.map(({ found: f }) => ('instead' in f ? f.instead.text : null));
  if (gaps.every((g) => g !== null && isGap(g))) return part({ text: gaps[0], stageKeys });
  let gap = false as boolean;
  const blocks = found.map(({ id, found: f }) => {
    const { stage, text } = mapQuestion(snap, id);
    const s = snap.stages[stage];
    const problem = (s === null ? null : viewOf(s))?.questions.filter((q) => q.questionId === id) ?? [];
    const see = OPEN_COPY.see(answerField(map, id) as string);
    if ('instead' in f) {
      gap = true;
      const stands = problem.flatMap((q) => problemLine(q) ?? []);
      return [`${id}: ${text}`, sentences(`${(f.instead.text ?? noDecisionLine(id)).replace(/\.$/, '')}.`, ...stands, stands.length > 0 && see)];
    }
    const { decision: d, sealed } = f;
    const a = printedAnswer(d, sealed, snap);
    const result = d.row.status === 'done' || d.row.status === 'partly' ? onePartLine(a, 'result') : null;
    if (result?.gap === true) gap = true;
    return [`${id}: ${a.own.text}`, sentences(
      OPEN_COPY.answer(answerLabel(a.own, d.row.status as AnswerKey, d.row.answerCode === 'waived'), day(d.row.receivedAt.toISOString())), result !== null && `${result.text.replace(/\.$/, '')}.`,
      ...problem.filter((q) => q.found?.last.id !== d.row.id).flatMap((q) => problemLine(q) ?? []), see,
    )];
  });
  return part({ text: [...(source.preface === undefined ? [] : [source.preface]), ...blocks.map((b) => b.join('\n'))].join('\n\n'), stageKeys, ...(gap && { gap: true as const }) });
}

// Project, typed and structured fields ----------------------------------------------------------------------

function projectValue(snap: DocumentSnapshot, field: string): string | null {
  if (field === 'name') return snap.project.name;
  if (field === 'description') return snap.project.description;
  const v = snap.project.metadata[field] ?? null;
  if (v === null || v.trim() === '') return null;
  if (Object.hasOwn(OTHER_COMPANIONS, field) && v === 'other') {
    const companion = snap.project.metadata[OTHER_COMPANIONS[field]] ?? null;
    return companion === null || companion.trim() === '' ? 'Other' : companion;
  }
  if (field === 'datasetSize' && Object.hasOwn(DATASET_SIZE_WORDS, v)) return DATASET_SIZE_WORDS[v as keyof typeof DATASET_SIZE_WORDS];
  if (field === 'processesPersonalData' && Object.hasOwn(PERSONAL_DATA_WORDS, v)) return PERSONAL_DATA_WORDS[v as 'true' | 'false'];
  // The AI system type is stored as the form's option value; print the option's words as the form shows them.
  if (field === 'aiSystemType') {
    const option = PROJECT_FORM_COPY.aiSystemTypes.find((o) => o.value === v);
    if (option !== undefined) return option.label;
  }
  return v;
}

/**
 * The line under the form's statement when the form and the personal data question's answer contradict each other
 * (step 0, R7), else null. The sealed line or the draft line, by what the snapshot was made from.
 */
function personalDataMismatchLine(snap: DocumentSnapshot): string | null {
  // The form's answer as the snapshot holds it, as text: 'true' or 'false'; with anything else there is no answer.
  const stored = snap.project.metadata.processesPersonalData;
  const form = stored === 'true' ? true : stored === 'false' ? false : null;
  // The question's answer as the snapshot holds it: the sealed one, or in a draft the current one. There is none for a
  // stage the snapshot does not hold, and a withdrawal holds no scope answer.
  const gateId = gateQuestionId(mapContent(snap));
  const gate = gateId === null ? null : snap.stages[mapQuestion(snap, gateId).stage]?.decisions.get(gateId)?.row.scopeAnswer ?? null;
  if (!personalDataMismatch(form, gate)) return null;
  switch (snap.provenance.kind) {
    case 'sealed': return PERSONAL_DATA_DIFFERS_SEALED;
    case 'draft': return PERSONAL_DATA_DIFFERS_DRAFT;
  }
}

const ETHICS_SUB = ['state', 'committee', 'reference', 'date', 'why', 'decidedBy'] as const;
/** The typed entries of a map, in map order: the fields a person types into (a typed source, or a typed addition beside a record or project one). */
export function typedEntries(map: FieldMap): Array<{ fieldId: string; label: string; structured?: 'ethics_approval' }> {
  return map.fields.flatMap((e) => {
    const ethics = e.sources.some((x) => x.kind === 'typed' && x.structured === 'ethics_approval');
    if (ethics) return [{ fieldId: e.fieldId, label: e.label, structured: 'ethics_approval' as const }];
    return e.typedAddition || e.sources.some((x) => x.kind === 'typed') ? [{ fieldId: e.fieldId, label: e.label }] : [];
  });
}

/** The boxes S-18 shows for a map, each marked where an answer that prints in its field is asked for groups: a person would type the same figures again. */
export function typedBoxes(map: FieldMap, content: LoadedContent): Array<ReturnType<typeof typedEntries>[number] & { groupsPrint: boolean }> {
  const asksGroups = (id: string) => content.questions.get(id)?.answerParts?.some((p) => p.id === 'groups') === true;
  const marked = new Set(map.fields.filter((e) => e.sources.some((s) => (s.kind === 'record' || s.kind === 'record_option') && asksGroups(s.questionId))).map((e) => e.fieldId));
  return typedEntries(map).map((e) => ({ ...e, groupsPrint: marked.has(e.fieldId) }));
}

/** The sub-field ids of DC-15 (CG-10): `DC-15:state` and the rest. */
export const ethicsFieldIds = (fieldId: string): string[] => ETHICS_SUB.map((s) => `${fieldId}:${s}`);

function ethicsText(fieldId: string, typed: Readonly<Record<string, string>>): string | null {
  const get = (s: (typeof ETHICS_SUB)[number]) => (typed[`${fieldId}:${s}`] ?? '').trim() || NOT_RECORDED;
  const state = (typed[`${fieldId}:state`] ?? '').trim();
  if (state === ETHICS_APPROVED) return `Approved (committee: ${get('committee')}; reference: ${get('reference')}; date: ${/^\d{4}-\d{2}-\d{2}$/.test(get('date')) ? formatDay(get('date')) : get('date')})`;
  if (state === ETHICS_SUBMITTED) return 'Submitted, awaiting decision';
  if (state === ETHICS_NOT_REQUIRED) return `Not required (why: ${get('why')}; decided by: ${get('decidedBy')})`;
  return null;
}

function typedPart(entry: FieldMapEntry, structured: 'ethics_approval' | undefined, typed: Readonly<Record<string, string>>): ResolvedPart {
  const value = structured === 'ethics_approval' ? ethicsText(entry.fieldId, typed) : (typed[entry.fieldId] ?? '').trim() === '' ? null : typed[entry.fieldId];
  return value === null ? part() : part({ text: `${value}\n${TYPED_MARK}` });
}

// Findings, mitigations, accepted risks ---------------------------------------------------------------------

/**
 * A risk area as a document prints it: its name, then its code; the code alone when no content read here names it.
 * The name comes from `namingContent` (a sealed stage's own content version), else from the running content.
 */
function areaText(snap: DocumentSnapshot, id: string | null, sealed: SnapshotStage): string {
  if (id === null) return NOT_RECORDED;
  const name = namingContent(sealed, snap)?.areas.get(id)?.name ?? running(snap).areas.get(id)?.name;
  return name === undefined ? id : wordsThenCode(name, id);
}

/**
 * The content a sealed stage was sealed on (its manifest names the version), or null when this deployment does not list it. Only a
 * `/1` seal may name a version that is not listed and still print (its layout predates area findings; the decision and finding
 * words fall back as `sealedQuestionWords` says): from `/2` on, a seal's placement, tiers and area names come from its own version only,
 * so an unlisted one is thrown on. A snapshot built by hand may name none (null).
 */
function sealContentOf(sealed: SnapshotStage): LoadedContent | null {
  const semver = (sealed.manifest as Partial<SealManifest>).content?.semver;
  if (semver === undefined) return null;
  try {
    return loadContent(semver);
  } catch (e) {
    if (e instanceof AppError && e.code === 'unknown_content_version' && !formatHasLines(sealed.manifest.format)) return null;
    throw e;
  }
}

/**
 * The content a document takes a stage's area and control names from before the running content: a sealed stage's own version
 * (`sealContentOf`), so two documents made from one seal carry the same names whenever they are made; null for a draft, which follows
 * the screens and reads the running content. The running name is still printed, with nothing to mark it, for a `/1` seal on a version
 * this deployment does not list, and for a control, or an area under a `/1` seal, that the seal's version does not hold (an area that
 * the version of a seal from `/2` on does not hold: `riskAreaLine`).
 */
function namingContent(sealed: SnapshotStage, snap: DocumentSnapshot): LoadedContent | null {
  switch (snap.provenance.kind) {
    case 'sealed': return sealContentOf(sealed);
    case 'draft': return null;
  }
}

/**
 * The content the area layout of a stage reads: a sealed stage's own content version, a draft's running
 * content, when that content uses area findings; null otherwise, and the stage prints in the layout used before the findings
 * release (every `/1` seal does: its content predates area findings), with its own version's names (`namingContent`).
 */
function layoutOf(sealed: SnapshotStage, snap: DocumentSnapshot): LoadedContent | null {
  let c: LoadedContent | null;
  switch (snap.provenance.kind) {
    case 'sealed': c = sealContentOf(sealed); break;
    case 'draft': c = running(snap); break;
  }
  return c !== null && usesAreaFindings(c) ? c : null;
}

/**
 * An area finding's name, as `areaText` prints an area: from the stage's own content (sealed: its seal's
 * version; draft: running), else from the content of one of its lines' raising versions, marked retired. An area finding with no
 * risk area, or an area no content names, is FindingIntegrityError: never printed by its id alone.
 */
function areaFindingText(f: FindingView, sealed: SnapshotStage, snap: DocumentSnapshot): string {
  if (f.riskArea === null) throw new FindingIntegrityError(`documents: area finding ${f.id} has no risk area`);
  const own = snap.provenance.kind === 'sealed' ? sealContentOf(sealed) ?? running(snap) : running(snap);
  const now = own.areas.get(f.riskArea);
  if (now !== undefined) return wordsThenCode(now.name, f.riskArea);
  for (const l of sealed.lines) {
    const then = l.areaFindingId === f.id ? loadContent(l.raisingSemver).areas.get(f.riskArea) : undefined;
    if (then !== undefined) return FINDINGS_COPY.finding.areaRetired(wordsThenCode(then.name, f.riskArea));
  }
  throw new FindingIntegrityError(`documents: area finding ${f.id}: no content names area ${f.riskArea}`);
}

/**
 * The content that words a line: the stage's layout content when it holds the question with a gap sentence,
 * else the content its raising version was saved under, as the seal names it (a seal made on content without area findings, or a question the layout no
 * longer holds). A line neither words is FindingIntegrityError: an area finding never prints without its lines.
 * The plan takes the tier and the order from here, and the sentence from `raisedGap`.
 */
function lineWording(l: SealedLine, layout: LoadedContent | null): { gap: string; tier: FindingTier; order: number } {
  const from = (c: LoadedContent | null | undefined) => {
    const q = c?.questions.get(l.questionId);
    return q?.gapSentence === undefined || q.tier === undefined ? undefined : { gap: q.gapSentence, tier: q.tier, order: q.order };
  };
  // The raising version's content as the seal names it; a version this deployment does not list is a retention breach.
  const w = from(layout) ?? from(loadContent(l.raisingSemver));
  if (w === undefined) throw new FindingIntegrityError(`documents: line ${l.id} of ${l.questionId}: no content can word it`);
  return w;
}

/**
 * A line's gap sentence in the words of the content its raising version was saved under: the plan writes "When raised:" before it, and
 * the layout's content may word the gap otherwise. Only content that gives the question a gap sentence raises a line, so a version
 * without one is FindingIntegrityError.
 */
function raisedGap(l: SealedLine): string {
  const gap = loadContent(l.raisingSemver).questions.get(l.questionId)?.gapSentence;
  if (gap === undefined) throw new FindingIntegrityError(`documents: line ${l.id}: no sentence for ${l.questionId} in the content it was raised under, ${l.raisingSemver}`);
  return gap;
}

/**
 * A line's gap sentence on a card: the layout's (`lineWording`), unless its question asks something else since the sealed answer
 * (`questionOfAnswer`); then the one of the version that answer was given under, or of the raising version where that one has none.
 */
function sealedGap(l: SealedLine, w: { gap: string }, sealed: SnapshotStage, layout: LoadedContent | null, snap: DocumentSnapshot): string {
  const d = sealed.decisions.get(l.questionId);
  const now = layout?.questions.get(l.questionId);
  if (d === undefined || now === undefined) return w.gap;
  const own = snap.contents.get(d.row.contentVersionId);
  if (own === undefined) throw new Error(`documents: content ${d.row.contentVersionId} of ${d.row.id} is not in the record`);
  const words = questionOfAnswer(now, own.questions.get(l.questionId), own.semver, d.row.status);
  return words === now ? w.gap : words?.gapSentence ?? raisedGap(l);
}

/**
 * The lines an area finding prints under it, in the wording content's question order: the
 * mitigation plan prints every line with the gap as it was raised (`raisedGap`), its answer at sealing (or its status, where the answer
 * has no label) and its tier; the cards print the short lines' gap sentences only. Every line is worded (`lineWording`), with or without
 * an area layout.
 */
function lineTexts(f: FindingView, sealed: SnapshotStage, layout: LoadedContent | null, snap: DocumentSnapshot, all: boolean): string[] {
  const own = sealed.lines.filter((l) => l.areaFindingId === f.id).map((l) => ({ l, w: lineWording(l, layout) }))
    .sort((x, y) => x.w.order - y.w.order || x.l.questionId.localeCompare(y.l.questionId));
  // A line in place only because the gate was answered No (no sealed answer, the seal records the question as derived)
  // prints the gate's not-applicable words, as every other gate-derived item does.
  const statusWord = (l: SealedLine): string =>
    (l.status === 'in_place' && l.answer === null && sealed.derived.has(l.questionId) ? GATE_DERIVED_NA : LINE_STATUS_WORD[l.status]);
  return own.filter(({ l }) => all || l.status === 'short').map(({ l, w }) => (all
    // The answer to a question that stands on a newer finding is that finding's matter: beside this one it could read as settled.
    ? areaLineText(l.questionId, raisedGap(l), l.status === 'moved' ? null : l.answer, statusWord(l), TIER_WORD[w.tier])
    : shortLineText(sealedGap(l, w, sealed, layout, snap))));
}

/**
 * "Risk area:" of a finding. An area finding: its name as its title gives it (`areaFindingText`). In a document
 * from a seal of `/2` or later: the seal's own content; an area it no longer holds is named from the newest listed content holding it, marked
 * retired; one no listed content names is FindingIntegrityError. Otherwise (a `/1` seal, a draft): `areaText`.
 */
function riskAreaLine(f: FindingView, area: string | null, sealed: SnapshotStage, snap: DocumentSnapshot): string {
  if (f.source === 'area') return `Risk area: ${areaFindingText(f, sealed, snap)}`;
  if (snap.provenance.kind === 'sealed' && formatHasLines(sealed.manifest.format) && area !== null) {
    const own = sealContentOf(sealed)?.areas.get(area);
    if (own !== undefined) return `Risk area: ${wordsThenCode(own.name, area)}`;
    // An area the seal's content no longer holds (retired) is named from the newest listed content that holds it, marked
    // retired; only an area no listed content names is an integrity error.
    const then = listedContents().map((c) => c.areas.get(area)).find((x) => x !== undefined);
    if (then === undefined) throw new FindingIntegrityError(`documents: finding ${f.id}: no listed content names area ${area}`);
    return `Risk area: ${FINDINGS_COPY.finding.areaRetired(wordsThenCode(then.name, area))}`;
  }
  return `Risk area: ${areaText(snap, area, sealed)}`;
}

/**
 * The area an earlier (shortfall) finding is placed in, the one rule for MP-03, MP-04, the cards and the working report:
 * with an area layout, its question's primary area in that content (`placeEarlierFinding`), whatever area its row stores;
 * null when that content no longer holds its question, or with no layout. Any other finding: null (it is placed by its own row).
 */
export function earlierFindingArea(f: Pick<FindingView, 'source' | 'questionId'>, layout: LoadedContent | null): string | null {
  if (layout === null || f.source !== 'shortfall' || f.questionId === null) return null;
  const place = placeEarlierFinding(f.questionId, layout);
  return place.kind === 'area' ? place.areaId : null;
}

/**
 * Where a finding goes in the area layout: an area finding under its own risk area; an earlier (shortfall) finding
 * under its question's primary area in the layout content (`placeEarlierFinding`), or "question removed" when that content does not
 * hold its question; a team finding after every area (it closes each stage's list).
 */
type Place = { kind: 'area'; areaId: string } | { kind: 'question_removed' } | { kind: 'team' };
function placeOf(f: FindingView, layout: LoadedContent): Place {
  switch (f.source) {
    case 'area': case 'item':
      if (f.riskArea === null) throw new FindingIntegrityError(`documents: area finding ${f.id} has no risk area`);
      return { kind: 'area', areaId: f.riskArea };
    case 'shortfall':
      if (f.questionId === null) throw new FindingIntegrityError(`documents: shortfall finding ${f.id} names no question`);
      return placeEarlierFinding(f.questionId, layout);
    case 'team': return { kind: 'team' };
    default: return unknownFindingSource(f.source, 'placeOf');
  }
}

/**
 * The findings of a stage in the area layout's order: area by area, must-have areas first (an area's tier
 * over every question its findings list: its area findings' lines and its earlier findings' questions, each once), then the
 * layout content's area order; inside an area, its area findings, then its earlier findings, each in the stage's order; then the
 * earlier findings whose question the content no longer holds; then the team findings.
 */
function inAreaOrder(items: readonly SealedFinding[], sealed: SnapshotStage, layout: LoadedContent): SealedFinding[] {
  const areaOrder = [...layout.areas.keys()];
  const groups = new Map<string, { areaId: string; findings: SealedFinding[]; questions: Set<string> }>();
  const removed: SealedFinding[] = [];
  const team: SealedFinding[] = [];
  for (const sf of items) {
    const place = placeOf(sf.finding, layout);
    if (place.kind === 'team') { team.push(sf); continue; }
    if (place.kind === 'question_removed') { removed.push(sf); continue; }
    let g = groups.get(place.areaId);
    if (g === undefined) { g = { areaId: place.areaId, findings: [], questions: new Set() }; groups.set(place.areaId, g); }
    g.findings.push(sf);
    if (sf.finding.source === 'shortfall') g.questions.add(sf.finding.questionId as string);
    for (const l of sealed.lines) if (l.areaFindingId === sf.finding.id && layout.questions.has(l.questionId)) g.questions.add(l.questionId);
  }
  const tierPlace = (g: { questions: Set<string> }) => {
    if (g.questions.size === 0) return 2;
    return areaTier([...g.questions], layout) === 'must-have' ? 0 : 1;
  };
  const rank = (id: string) => (areaOrder.includes(id) ? areaOrder.indexOf(id) : areaOrder.length);
  const ordered = [...groups.values()].sort((x, y) => tierPlace(x) - tierPlace(y) || rank(x.areaId) - rank(y.areaId) || x.areaId.localeCompare(y.areaId));
  const kindPlace = (sf: SealedFinding) => (sf.finding.source === 'area' ? 0 : 1);
  return [...ordered.flatMap((g) => g.findings.map((sf, i) => ({ sf, i })).sort((x, y) => kindPlace(x.sf) - kindPlace(y.sf) || x.i - y.i).map((x) => x.sf)), ...removed, ...team];
}

/**
 * A question's words as the seal's content held them (its manifest names the version, as MP-07 reads it). When this deployment does not list
 * that version (`loadContent` answers `unknown_content_version`), the manifest names none, or the version lacks the question, the running
 * content's words are printed:
 * the question's current wording, beside its code. Any other failure to read content is a fault and is thrown.
 */
function sealedQuestionWords(sealed: SnapshotStage, snap: DocumentSnapshot, questionId: string): string {
  // A stored seal's manifest names its content: the seal builder writes it, and trustedManifest checks only that `content` is an object.
  // A snapshot built by hand may not, and reads as unlisted.
  const semver = (sealed.manifest as Partial<SealManifest>).content?.semver;
  let content: LoadedContent | null = null;
  try {
    if (semver !== undefined) content = loadContent(semver);
  } catch (e) {
    if (!(e instanceof AppError && e.code === 'unknown_content_version')) throw e;
  }
  return content?.questions.get(questionId)?.text ?? runningQuestion(snap, questionId).text;
}

/**
 * A finding's title: a shortfall finding is raised with none, so it is named by its question's words and code; a null on
 * any other is an erasure. `sealed` is the stage whose seal lists the finding.
 */
export function findingTitle(f: FindingView, sealed: SnapshotStage, snap: DocumentSnapshot): string {
  switch (f.source) {
    case 'area': case 'item': return areaFindingText(f, sealed, snap);
    case 'shortfall': case 'team': break;
    default: return unknownFindingSource(f.source, 'findingTitle');
  }
  if (f.title !== null) return f.title;
  if (f.source === 'shortfall' && f.questionId !== null) {
    switch (snap.provenance.kind) {
      case 'sealed': return findingOnQuestion(sealedQuestionWords(sealed, snap, f.questionId), f.questionId);
      case 'draft': {
        // A draft's manifest names the running content, so a question it still holds reads as before (a moved one included).
        if (running(snap).questions.has(f.questionId)) return findingOnQuestion(sealedQuestionWords(sealed, snap, f.questionId), f.questionId);
        const words = snap.provenance.recordedQuestionWords.get(f.id) ?? null;
        return words === null ? findingOnRemovedQuestion(f.questionId) : findingOnQuestion(words, f.questionId);
      }
    }
  }
  return textOf(snap, 'findings', f.id, 'title', null);
}

/**
 * The row a document prints a finding's title from, if any (erasing it must reach the document): a shortfall or team finding
 * whose title is stored; none for an area finding (named by its area) or a shortfall finding named by its question.
 */
function titleSourceOf(f: FindingView): RowRef[] {
  switch (f.source) {
    case 'area': case 'item': return [];
    case 'shortfall': case 'team': return f.title === null ? [] : [{ sourceTable: 'findings', sourceId: f.id, field: 'title' }];
    default: return unknownFindingSource(f.source, 'titleSourceOf');
  }
}

/**
 * MP-02's first line. A finding the platform holds as closed by a mitigation is counted as "Closed by a mitigation" only when its
 * status line says so (a real one closed it); the others are counted as "Closed", an item added only when there is one,
 * so a document with none prints what it always printed.
 */
function findingCounts(sealed: SnapshotStage, snap: DocumentSnapshot): ResolvedPart {
  // A finding is an area finding, a team finding or an earlier finding, each counted once; lines are never counted.
  const words = sealed.findings.map((sf) => {
    switch (sf.finding.source) {
      case 'area': case 'item': case 'shortfall': case 'team': return findingStateWord(sf, snap);
      default: return unknownFindingSource(sf.finding.source, 'findingCounts');
    }
  });
  const n = (w: string) => words.filter((x) => x === w).length;
  const byMitigation = FINDING_STATE_WORD.closed_mitigation;
  const closed = n(FINDING_CLOSED);
  return part({
    text: `Open findings: ${n(FINDING_STATE_WORD.open)}. Closed by a mitigation: ${n(byMitigation)}. Closed by an accepted risk: ${n(FINDING_STATE_WORD.closed_accepted_risk)}.${closed === 0 ? '' : ` ${FINDING_CLOSED}: ${closed}.`}`,
    stageKeys: [stageKey(sealed)],
  });
}

/** What first ended a decision or finished work on a finding after it was recorded: the finding was opened again, or withdrawn. */
function endedAfter(sf: SealedFinding, findingSeq: number): { how: 'reopened' | 'withdrawn'; day: string } | null {
  const [first] = sf.events.filter((e) => e.findingSeq > findingSeq).sort((a, b) => a.findingSeq - b.findingSeq);
  return first === undefined ? null : { how: first.kind, day: formatUtcDay(first.at) };
}

/** The `findingSeq` of the finding's latest reopen, or 0: R of `deriveFindingState` (lib/findings/state.mjs, lines 33 to 36). */
function reopenedAt(sf: SealedFinding): number {
  return Math.max(0, ...sf.events.filter((e) => e.kind === 'reopened').map((e) => e.findingSeq));
}

/**
 * A closing record: the row `closeByDecision` writes when a decision closes a finding (kind decision_changed or decision_withdrawn,
 * version 1, done, no text and no tombstone on its text). It is not a mitigation:
 * documents print it as a line under its finding, never as a mitigation, and do not count it. Any other row of a decision kind (a
 * later version, one not done, one with text, one whose text was erased) takes the ordinary mitigation path.
 */
function isClosingRecord(m: MitigationVersionView, snap: DocumentSnapshot): boolean {
  return (m.kind === 'decision_changed' || m.kind === 'decision_withdrawn') && m.versionNumber === 1 && m.status === 'done' && m.what === null
    && erasedAt(snap, 'mitigation_versions', m.id, 'what') === null;
}

/**
 * A finding's status word. One the platform holds as closed by a mitigation says so only when a real (kind action) mitigation is
 * done after its latest reopen, by the rule `deriveFindingState` uses for which done mitigations count (lib/findings/state.mjs,
 * line 41: a current version done with `findingSeq` above R); otherwise a decision closed it, and it says "Closed".
 */
function findingStateWord(sf: SealedFinding, snap: DocumentSnapshot): string {
  const f = sf.finding;
  if (f.state !== 'closed_mitigation') return word(FINDING_STATE_WORD, f.state, 'finding state');
  const r = reopenedAt(sf);
  const real = sf.mitigations.some((m) => m.kind === 'action' && m.status === 'done' && m.findingSeq > r && !isClosingRecord(m, snap));
  return real ? FINDING_STATE_WORD.closed_mitigation : FINDING_CLOSED;
}

/** Every sealed decision version of the snapshot with this id, in any stage, or undefined. */
function sealedVersion(snap: DocumentSnapshot, id: string): SealedDecision | undefined {
  for (const stage of STAGES) {
    const s = snap.stages[stage];
    if (s === null) continue;
    for (const d of s.decisions.values()) if (d.row.id === id) return d;
  }
  return undefined;
}

/**
 * The cause a closing record supports, or null. A withdrawal says so by its kind. A change names the version that closed it: one of
 * the finding's own question says the decision changed; one of another question answering No is the personal data question's
 * answer; a version the snapshot does not hold, or of another question answering anything else, states no cause (never a guess).
 */
function closingCause(m: MitigationVersionView, f: FindingView, snap: DocumentSnapshot): string | null {
  if (m.kind === 'decision_withdrawn') return FINDINGS_COPY.mitigation.closedBecauseDecisionWithdrawn;
  switch (f.source) {
    // An area finding closed by decision names no version: its own label, as `causeOf` gives it.
    case 'area': if (m.kind === 'decision_changed' && m.closureDecisionVersionId === null) return FINDINGS_COPY.mitigation.closedByDecision; break;
    case 'shortfall': case 'team': case 'item': break;
    default: return unknownFindingSource(f.source, 'closingCause');
  }
  const d = m.closureDecisionVersionId === null ? undefined : sealedVersion(snap, m.closureDecisionVersionId);
  if (d === undefined) return null;
  if (d.row.questionId === f.questionId) return FINDINGS_COPY.mitigation.closedBecauseDecisionChanged;
  return d.row.scopeAnswer === 'no' ? CLOSED_NO_LONGER_APPLIES : null;
}

/**
 * The lines under a closed finding's status line: for the closing record that closed it, who entered it and the UTC day it was
 * received (as "Raised on:" prints a day), then its cause when the record supports one. A closing record closed the finding only when
 * it is after the latest reopen and nothing was recorded on the finding's mitigations after it (its `findingSeq` is the highest of the
 * current versions): one entered while a planned mitigation was still open did not close it, and prints nothing. A finding that is
 * open, withdrawn or closed by an accepted risk prints none.
 */
function closingLines(sf: SealedFinding, snap: DocumentSnapshot): string[] {
  if (sf.finding.state !== 'closed_mitigation') return [];
  const r = reopenedAt(sf);
  const last = Math.max(...sf.mitigations.map((m) => m.findingSeq));
  return sf.mitigations.filter((m) => isClosingRecord(m, snap) && m.findingSeq > r && m.findingSeq === last).flatMap((m) => {
    const cause = closingCause(m, sf.finding, snap);
    return [closedByLine(m.enteredBy.name, formatUtcDay(m.receivedAt)), ...(cause === null ? [] : [cause])];
  });
}

/**
 * Whether a finding is in one of a field's risk areas (DC-23, MC-23): an area or team finding by the area its row names; an earlier
 * finding, in the area layout, by the area it is placed in (it is listed where the same document places
 * it), else by its row's area, as before.
 */
function inAreas(f: FindingView, areas: readonly string[] | undefined, layout: LoadedContent | null): boolean {
  if (areas === undefined) return true;
  switch (f.source) {
    case 'area': case 'item': case 'team': return f.riskArea !== null && areas.includes(f.riskArea);
    case 'shortfall': {
      const area = earlierFindingArea(f, layout) ?? f.riskArea;
      return area !== null && areas.includes(area);
    }
    default: return unknownFindingSource(f.source, 'inAreas');
  }
}

/** What a document prints below a finding's name: where it comes from, its area, what it says, its state and what closed it. `sources` takes the rows the text came from. */
function findingBody(sf: SealedFinding, sealed: SnapshotStage, layout: LoadedContent | null, snap: DocumentSnapshot, o: { raisedOn: boolean; allLines: boolean }, sources: RowRef[]): string[] {
  const f = sf.finding;
  let head: string[];
  switch (f.source) {
    case 'area': case 'item':
      head = [AREA_FINDING_SOURCE, riskAreaLine(f, f.riskArea, sealed, snap)];
      break;
    case 'shortfall': case 'team': {
      const version = f.decisionVersionId === null ? undefined : [...sealed.decisions.values()].find((d) => d.row.id === f.decisionVersionId)?.row.versionNumber;
      const origin = f.source === 'team' || f.questionId === null ? 'Raised by the team' : questionSource(f.questionId, version);
      sources.push({ sourceTable: 'findings', sourceId: f.id, field: 'title' }, { sourceTable: 'findings', sourceId: f.id, field: 'description' });
      const shortfall = f.source === 'shortfall' && f.questionId !== null;
      // In the area layout an earlier finding is printed under its question's primary area in the layout content.
      const area = earlierFindingArea(f, layout) ?? f.riskArea;
      head = [`Source: ${origin}`, riskAreaLine(f, area, sealed, snap),
        ...(f.description === null && shortfall ? [] : [`Description: ${textOf(snap, 'findings', f.id, 'description', f.description)}`])];
      break;
    }
    default: return unknownFindingSource(f.source, 'findingBody');
  }
  return [...head, ...(o.raisedOn ? [`Raised on: ${formatUtcDay(f.raisedAt)}`] : []),
    findingStatusLine(findingStateWord(sf, snap)), ...closingLines(sf, snap), ...(f.source === 'area' ? lineTexts(f, sealed, layout, snap, o.allLines) : [])];
}

function resolveFindings(source: Extract<FieldSource, { kind: 'findings' }>, snap: DocumentSnapshot): ResolvedPart {
  const sealed = stageSource(source.stage, snap);
  const gap = stageGap(snap, sealed);
  if (gap !== null || sealed === null) return part({ text: gap });
  if (source.filter === 'counts') return findingCounts(sealed, snap);
  const wanted = (state: FindingView['state']): boolean => {
    if (source.filter === 'open') return state === 'open';
    if (source.filter === 'closed_by_mitigation') return state === 'closed_mitigation';
    return source.filter === 'all' || state !== 'withdrawn';
  };
  const layout = layoutOf(sealed, snap);
  const listed = sealed.findings.filter(({ finding: f }) => wanted(f.state) && inAreas(f, source.areas, layout));
  const items = layout === null ? listed : inAreaOrder(listed, sealed, layout);
  // The mitigation plan prints every line of an area finding with its answer and tier; the cards its short lines only.
  const allLines = snap.documentType === 'mitigation_plan';
  const sources: RowRef[] = [];
  const listing = items.length === 0 ? source.noneText ?? NONE : items.map((sf, i) =>
    [`${i + 1}. ${findingTitle(sf.finding, sealed, snap)}`, ...findingBody(sf, sealed, layout, snap, { raisedOn: source.filter === 'open', allLines }, sources)].join('\n')).join('\n\n');
  const text = source.preface === undefined ? listing : `${source.preface}\n${listing}`;
  return part({ text, sources, stageKeys: [stageKey(sealed)] });
}

const MITIGATION_STATUS_WORD: Readonly<Record<string, string>> = { planned: 'Planned', in_progress: 'In progress', done: 'Done', cancelled: 'Cancelled' };

/** The sentence for a done mitigation that closed its finding because of a decision. */
const CLOSED_BY_DECISION: Readonly<Record<string, string>> = {
  decision_changed: FINDINGS_COPY.mitigation.closedBecauseDecisionChanged,
  decision_withdrawn: FINDINGS_COPY.mitigation.closedBecauseDecisionWithdrawn,
};

/**
 * What a mitigation did, as a document prints it. A done mitigation of a decision kind that never had text and was never erased
 * (`closeByDecision` writes it so) prints its `CLOSED_BY_DECISION` sentence; every other row goes through `textOf`, so any other null
 * with no tombstone still throws.
 */
function mitigationWhat(m: MitigationVersionView, snap: DocumentSnapshot): string {
  const sentence = Object.hasOwn(CLOSED_BY_DECISION, m.kind) ? CLOSED_BY_DECISION[m.kind] : undefined;
  if (m.what === null && m.status === 'done' && sentence !== undefined && erasedAt(snap, 'mitigation_versions', m.id, 'what') === null) return sentence;
  return textOf(snap, 'mitigation_versions', m.id, 'what', m.what);
}

/**
 * One mitigation as a document prints it: what, owner, due date, then the control it follows, named as `areaText` names an
 * area. `sealed` is the stage whose seal lists the finding; `sources` takes the rows the text came from.
 */
function mitigationLines(m: MitigationVersionView, sealed: SnapshotStage, snap: DocumentSnapshot, sources: RowRef[]): string[] {
  sources.push({ sourceTable: 'mitigation_versions', sourceId: m.id, field: 'what' });
  const lines = [mitigationWhat(m, snap), assignedToLine(m.owner.name), `Due: ${formatDay(m.dueDate)}`];
  if (m.followsControl !== null) {
    const control = namingContent(sealed, snap)?.controls.get(m.followsControl) ?? running(snap).controls.get(m.followsControl);
    lines.push(`Control this mitigation follows: ${m.followsControl}${control === undefined ? '' : ` ${control.name}`}`);
  }
  return lines;
}

/**
 * A document from a seal tells of the record on the day of the seal, so work is overdue by that day. A due date that has passed since is
 * said apart: what became of the work after the seal, the seal does not know. A draft holds the record of today.
 */
function lateness(m: Pick<MitigationVersionView, 'status' | 'dueDate'>, state: FindingView['state'], s: SnapshotStage, snap: DocumentSnapshot): Lateness {
  if (isOverdue(m, state, s.seal.kind === 'sealed' ? eatDate(new Date(s.seal.sealedAt)) : snap.today)) return 'overdue';
  return isOverdue(m, state, snap.today) ? 'passed_since' : null;
}

/** The current mitigation versions of the sealed stage, counted by status; those of withdrawn findings are not counted. */
function mitigationCounts(sealed: SnapshotStage, snap: DocumentSnapshot): ResolvedPart {
  const counted = sealed.findings.filter(({ finding }) => finding.state !== 'withdrawn');
  // A closing record is not a mitigation, so it is not counted.
  const all = counted.flatMap(({ finding, mitigations }) => mitigations.filter((m) => !isClosingRecord(m, snap)).map((m) => ({ m, state: finding.state })));
  const n = (status: string) => all.filter(({ m }) => m.status === status).length;
  const late = (as: Lateness) => all.filter(({ m, state }) => lateness(m, state, sealed, snap) === as).length;
  return part({
    text: `Mitigations planned: ${n('planned')}, in progress: ${n('in_progress')}, done: ${n('done')}, cancelled: ${n('cancelled')}, overdue: ${late('overdue')}.${late('passed_since') === 0 ? '' : ` ${morePassedSince(late('passed_since'))}`}`,
    stageKeys: [stageKey(sealed)],
  });
}

/** MP-03: each open finding's mitigations, from the sealed manifest's versions (NFR-INT-10); nothing when no finding is open. */
function currentMitigations(sealed: SnapshotStage, snap: DocumentSnapshot): ResolvedPart {
  const layout = layoutOf(sealed, snap);
  const openNow = sealed.findings.filter(({ finding }) => finding.state === 'open');
  // In the area layout, in the order MP-03's findings list prints them.
  const open = layout === null ? openNow : inAreaOrder(openNow, sealed, layout);
  if (open.length === 0) return part({ stageKeys: [stageKey(sealed)] });
  const sources: RowRef[] = [];
  const text = open.map(({ finding, mitigations }, i) => {
    switch (finding.source) {
      case 'area': case 'item': break;   // named by its area: no title row
      case 'shortfall': case 'team': sources.push({ sourceTable: 'findings', sourceId: finding.id, field: 'title' }); break;
      default: return unknownFindingSource(finding.source, 'currentMitigations');
    }
    // A closing record prints nothing here; its row stays a source of the document, as it was when it printed.
    for (const m of mitigations) if (isClosingRecord(m, snap)) sources.push({ sourceTable: 'mitigation_versions', sourceId: m.id, field: 'what' });
    const blocks = mitigations.filter((m) => !isClosingRecord(m, snap)).map((m, j) => {
      const [what, ...rest] = mitigationLines(m, sealed, snap, sources);
      return [`Mitigation ${j + 1}: ${what}`, ...rest, `Status: ${word(MITIGATION_STATUS_WORD, m.status, 'mitigation status')}${LATE[lateness(m, finding.state, sealed, snap) ?? 'none']}`].join('\n');
    });
    return [`${i + 1}. ${findingTitle(finding, sealed, snap)}`, ...(blocks.length === 0 ? ['Mitigations: None'] : blocks)].join('\n');
  }).join('\n\n');
  return part({ text, sources, stageKeys: [stageKey(sealed)] });
}

/** What a done mitigation rests on: its closure note, and the evidence that it is done. `sources` takes the rows the text came from. */
function doneLines(m: MitigationVersionView, snap: DocumentSnapshot, sources: RowRef[]): string[] {
  const lines: string[] = [];
  if (m.closureNote !== null || erasedAt(snap, 'mitigation_versions', m.id, 'closureNote') !== null) {
    lines.push(`Closure note: ${textOf(snap, 'mitigation_versions', m.id, 'closureNote', m.closureNote)}`);
    sources.push({ sourceTable: 'mitigation_versions', sourceId: m.id, field: 'closureNote' });
  }
  if (m.evidence.length > 0) {
    lines.push(doneEvidenceLine(m.evidence.map((e) => evidenceItem(e, snap)).join('; ')));
    sources.push(...evidenceRows(m.evidence));
  }
  return lines;
}

function resolveMitigations(source: Extract<FieldSource, { kind: 'mitigations' }>, snap: DocumentSnapshot): ResolvedPart {
  const sealed = stageSource(source.stage, snap);
  // Beside the numbers of what is open, those of the work stand also where nothing is recorded yet.
  if (source.filter === 'counts' && sealed !== null && viewOf(sealed) !== null) return mitigationCounts(sealed, snap);
  const gap = stageGap(snap, sealed);
  if (gap !== null || sealed === null) return part({ text: gap });
  if (source.filter === 'counts') return mitigationCounts(sealed, snap);
  if (source.filter === 'current') return currentMitigations(sealed, snap);
  // A mitigation plan lists the done mitigations of the findings it calls closed by a mitigation, each with its finding; the cards list every done one.
  const plan = snap.documentType === 'mitigation_plan';
  const listed = sealed.findings
    .filter(({ finding }) => !plan || finding.state === 'closed_mitigation')
    .flatMap((sf) => sf.mitigations.filter((m) => m.status === 'done').map((m) => ({ sf, finding: sf.finding, m })));
  // A closing record prints under its finding, not here; its row stays a source of the document, as it was when it printed.
  const sources: RowRef[] = listed.filter(({ m }) => isClosingRecord(m, snap)).map(({ m }) => ({ sourceTable: 'mitigation_versions', sourceId: m.id, field: 'what' }));
  const done = listed.filter(({ m }) => !isClosingRecord(m, snap));
  // The plan's findings list above already says None or holds the findings; an empty list under the same field prints nothing.
  if (done.length === 0 && plan) return part({ sources, stageKeys: [stageKey(sealed)] });
  const text = done.length === 0 ? NONE : done.map(({ sf, finding, m }, i) => {
    const [what, ...rest] = mitigationLines(m, sealed, snap, sources);
    const lines = [`${i + 1}. ${what}`, ...(plan ? [`Finding: ${findingTitle(finding, sealed, snap)}`] : []), ...rest];
    if (plan) sources.push(...titleSourceOf(finding));
    // In a plan whose findings have types, the finding above says what became of it.
    return [...lines, ...doneLines(m, snap, sources), ...(plan && viewOf(sealed) !== null ? [] : sinceWork(sf, m, sealed, snap, sources))].join('\n');
  }).join('\n\n');
  return part({ text, sources, stageKeys: [stageKey(sealed)] });
}
/** Whom done work depended on, who confirmed it, and what became of its finding, in a stage that records them. */
function sinceWork(sf: SealedFinding, m: MitigationVersionView, s: SnapshotStage, snap: DocumentSnapshot, sources: RowRef[]): string[] {
  const view = viewOf(s);
  if (view === null) {
    const after = endedAfter(sf, m.findingSeq);
    return after === null ? [] : [OPEN_COPY.workOver(after.how, after.day)];
  }
  const f = view.findings.find((x) => x.id === sf.finding.id);
  if (f === undefined) return [];
  const notes = mitigationNotes(m, { text: paperText(snap) });
  sources.push(...notes.sources);
  return [...notes.lines, ...(f.source === 'item' ? f.questions.map((q) => workLine(q, m.receivedAt, true)) : [OPEN_COPY.work.finding(findingStateWord(sf, snap))])];
}
/** What the lines of an open question or a decision need of a snapshot, on a page that points to no field. */
export const paperWithoutFields = (snap: DocumentSnapshot): Paper => ({ evidence: (e) => evidenceItem(e, snap), text: paperText(snap), see: () => null, limitField: null, madeOn: null });
/** A typed text of a row as a document prints it: the text, the line of its erasure, or null where none was typed. */
const paperText = (snap: DocumentSnapshot): StageTools['text'] => (table, id, field, value) => (value === null && erasedAt(snap, table, id, field) === null ? null : textOf(snap, table, id, field, value));

function resolveAcceptedRisks(source: Extract<FieldSource, { kind: 'accepted_risks' }>, snap: DocumentSnapshot): ResolvedPart {
  const sealed = stageSource(source.stage, snap);
  const gap = stageGap(snap, sealed);
  if (gap !== null || sealed === null) return part({ text: gap });
  const risks = sealed.findings.filter((f) => f.acceptedRisk !== null);
  const sources: RowRef[] = [];
  const text = risks.length === 0 ? NONE : risks.map((sf, i) => {
    const { finding, acceptedRisk } = sf;
    const r = acceptedRisk as NonNullable<typeof acceptedRisk>;
    let name: string;
    switch (finding.source) {
      // An area finding is named by its area where a finding title is printed today; it has no title row.
      case 'area': case 'item': name = findingTitle(finding, sealed, snap); break;
      case 'shortfall': case 'team': {
        const labelled = finding.title === null && finding.source === 'shortfall' && finding.questionId !== null;
        name = labelled ? findingTitle(finding, sealed, snap) : textOf(snap, 'findings', finding.id, 'title', finding.title);
        // The title is printed here whether or not MC-23 lists this finding, so erasing it must reach this document too.
        if (!labelled) sources.push({ sourceTable: 'findings', sourceId: finding.id, field: 'title' });
        break;
      }
      default: return unknownFindingSource(finding.source, 'resolveAcceptedRisks');
    }
    const lines = [`${i + 1}. ${name}`, `Accepted by: ${accepterLine(r)}`];
    if (r.acceptedBy.kind === 'outside_role') lines.push(outsideRoleSentence(r.enteredBy.name, r.acceptedBy.role));
    lines.push(`Reason: ${textOf(snap, 'accepted_risks', r.id, 'reason', r.reason)}`);
    sources.push({ sourceTable: 'accepted_risks', sourceId: r.id, field: 'reason' });
    if (r.lookAgainOn !== null) lines.push(checkAgainLine(formatDay(r.lookAgainOn)));
    if (r.lookAgainNote !== null || erasedAt(snap, 'accepted_risks', r.id, 'lookAgainNote') !== null) {
      lines.push(lastCheckNoteLine(textOf(snap, 'accepted_risks', r.id, 'lookAgainNote', r.lookAgainNote)));
      sources.push({ sourceTable: 'accepted_risks', sourceId: r.id, field: 'lookAgainNote' });
    }
    const after = endedAfter(sf, r.findingSeq);
    if (after !== null) lines.push(OPEN_COPY.acceptanceOver(after.how, after.day));
    return lines.join('\n');
  }).join('\n\n');
  return part({ text, sources, stageKeys: [stageKey(sealed)] });
}

// Meta -------------------------------------------------------------------------------------------------------

/** The chosen stage first, then the other stages present in STAGES order: the seals of an issued document. */
function sealsOf(snap: DocumentSnapshot): SnapshotStage[] {
  return [snap.chosen, ...STAGES.filter((s) => s !== snap.reviewStage).flatMap((s) => { const st = snap.stages[s]; return st === null ? [] : [st]; })];
}

/** The seal of a stage of a sealed snapshot; a draft stage there is a mixed provenance, refused by `assertOneProvenance`. */
function sealOf(s: SnapshotStage): StageSeal {
  switch (s.seal.kind) {
    case 'sealed': return s.seal;
    case 'draft': throw new Error(`documents: the ${s.stage} stage is a draft and has no seal`);
  }
}

function sealLine(seal: StageSeal): string {
  const at = utcSecond(seal.sealedAt);
  const n = seal.enteredByPeople;
  return `Seal ${seal.sealNumber} of ${seal.reviewName}: sealed ${at} by ${seal.sealedBy.name} (${word(REVIEW_COPY.roleWords, seal.sealedByRole, 'role')}); decisions entered by ${n} ${n === 1 ? 'person' : 'people'}. Fingerprint ${formatFingerprint(seal.fingerprint, 'full')}`;
}

/** The seals field: each seal the document used, or in a draft `NOT_SEALED` (MP-10, DC-33, MC-31) with no fingerprint or stage key. */
function sealsPart(snap: DocumentSnapshot): ResolvedPart {
  switch (snap.provenance.kind) {
    case 'sealed': {
      const seals = sealsOf(snap).map(sealOf);
      return part({ text: seals.map(sealLine).join('\n'), stageKeys: seals.map((x) => x.sealId) });
    }
    case 'draft': return part({ text: NOT_SEALED });
  }
}

function resolveMeta(source: Extract<FieldSource, { kind: 'meta' }>, snap: DocumentSnapshot): ResolvedPart {
  if (source.item === 'seals') return sealsPart(snap);
  if (source.item === 'deciders') {
    const names = new Set<string>();
    for (const s of sealsOf(snap)) for (const d of s.decisions.values()) { const who = deciderText(d); if (who !== null) names.add(who); }
    return names.size === 0 ? part() : part({ text: [...names].join('; ') });
  }
  if (source.item === 'review') return reviewLine(snap.chosen, snap);
  if (source.item === 'no_decision') return noDecisionList(snap);
  return notApplicableList(snap);
}

/**
 * MP-01: the stage, the review's name and its "Prepared for" note, which is omitted when empty (SRS 10.3.4). A note the operator erased
 * prints the SRS 7.5.6 erasure line in its place (the snapshot holds it as null with a tombstone on the review). A draft names the
 * stage's review and its state, never its seal: open and not sealed, the last one sealed, or none (ADR 0023).
 */
function reviewLine(s: SnapshotStage, snap: DocumentSnapshot): ResolvedPart {
  const seal = s.seal;
  switch (seal.kind) {
    case 'sealed': {
      const erasedOn = erasedAt(snap, 'stage_reviews', seal.reviewId, 'preparedFor');
      const note = s.preparedFor !== null && s.preparedFor.trim() !== '' ? s.preparedFor : erasedOn !== null ? docTextErasedLine(erasedOn) : null;
      // The note is team text that an operator may erase, so its row is a source of this document.
      const sources: RowRef[] = note === null ? [] : [{ sourceTable: 'stage_reviews', sourceId: seal.reviewId, field: 'preparedFor' }];
      return part({ text: reviewLineText(FINDINGS_COPY.stages[s.stage], seal.reviewName, note), sources, stageKeys: [seal.sealId] });
    }
    case 'draft':
      return part({
        text: draftReviewLine(FINDINGS_COPY.stages[s.stage], seal.openReview?.reviewName ?? null, seal.lastSealedReview?.reviewName ?? null),
        stageKeys: [seal.key],
      });
  }
}

/** MP-07: the chosen seal's questions that hold no decision, each with its stem from the content the seal was made on (as MP-04 reads it). */
function noDecisionList(snap: DocumentSnapshot): ResolvedPart {
  const s = snap.chosen;
  const ids = s.manifest.decisions.flatMap((d) => ('none' in d && s.noUse?.has(d.question) !== true ? [d.question] : []));
  const content = ids.length === 0 ? null : loadContent(s.manifest.content.semver);
  const stem = (q: string): string => {
    const text = (content as LoadedContent).questions.get(q)?.text;
    if (text === undefined) throw new Error(`documents: question ${q} is not in content ${s.manifest.content.semver}`);
    return text;
  };
  return part({ text: ids.length === 0 ? NONE : ids.map((q) => `${q}: ${stem(q)}`).join('\n'), stageKeys: [stageKey(s)] });
}

/** MP-08: the chosen seal's not applicable questions with the code's label and the reason, then those the scope answer made not applicable (SRS 7.5.6), then those that need a user where nobody uses the system. */
/** `named`: with the question's text after its code, as every list of a plan whose findings have types prints it. */
function notApplicableList(snap: DocumentSnapshot, named = false): ResolvedPart {
  const s = snap.chosen;
  const sources: RowRef[] = [];
  const provenance: string[] = [];
  const lines: string[] = [];
  const nameOf = (id: string, content: LoadedContent | undefined): string => { const text = named ? content?.questions.get(id)?.text : undefined; return text === undefined ? `${id}:` : `${id}: ${text}`; };
  const decided = [...s.decisions.values()].filter((d) => d.row.status === 'not_applicable');
  for (const d of decided) {
    const content = snap.contents.get(d.row.contentVersionId);
    if (content === undefined) throw new Error(`documents: content ${d.row.contentVersionId} is not in the snapshot`);
    lines.push(`${nameOf(d.row.questionId, content)} ${notApplicableLine(d, content, s)}`);
    provenance.push(provenanceOf(d));
    sources.push({ sourceTable: 'decision_versions', sourceId: d.row.id, field: 'reason' });
  }
  for (const [question, gate] of s.derived) {
    const from = [...s.decisions.values()].find((x) => x.row.id === gate);
    if (from === undefined) throw new Error(`documents: question ${question} is derived from decision version ${gate}, which the seal does not hold`);
    lines.push(`${nameOf(question, snap.contents.get(from.row.contentVersionId))} ${GATE_DERIVED_NA}`);
    provenance.push(`${fromQuestion(from.row.questionId, from.row.versionNumber)}.`);
  }
  if (s.noUse !== undefined && s.noUse.size > 0) {
    const own = loadContent(s.manifest.content.semver);
    lines.push(...[...s.noUse].map((question) => `${nameOf(question, own)} ${noUseOf(s)}`));
    provenance.push(FROM_PROJECT_FORM);
  }
  return part({
    text: lines.length === 0 ? NONE : lines.join('\n'), provenance: provenance.join('\n'), sources, stageKeys: [stageKey(s)],
    decisionIds: decided.map((d) => d.row.id),
  });
}

/**
 * The content MP-04 reads its controls from, or null when it may suggest none. An issued plan reads the content its seal was made on,
 * as it always has. A draft reads the running content, and only once experts have approved its mapping.
 */
function controlsContent(snap: DocumentSnapshot): LoadedContent | null {
  switch (snap.provenance.kind) {
    case 'sealed': return loadContent(snap.chosen.manifest.content.semver);
    case 'draft': {
      const c = running(snap);
      return controlSuggestionsOn(c) ? c : null;
    }
  }
}

/**
 * MP-04: the controls the framework suggests for the risk areas of each open finding, read from the content the seal was made on
 * (SRS 10.3.4), or in a draft from the running content once its mapping is approved. A finding with a risk area lists that area's controls. One without, but on a question (every finding raised from a
 * decision, FR-FND-01), lists its question's risk areas and the controls they reach: the set its question page suggests, every
 * control once (FR-SUG-01). A finding with neither is not listed.
 *
 * Coverage (`controlCoverage`, read in the content the controls come from): a finding
 * whose open lines no control covers (an area finding whose open lines are all flagged `noControlCovers`, an earlier finding on a
 * flagged question) is listed with "No control covers this practice yet." in place of its controls;
 * an area finding with no open line left has nothing to suggest and is not listed. A control its questions leave out in that content
 * is not listed either (`controlsLeftOut`).
 */
function mappedControls(snap: DocumentSnapshot): ResolvedPart {
  const s = snap.chosen;
  const c = controlsContent(snap);
  if (c === null) return part({ text: CONTROLS_AFTER_APPROVAL, stageKeys: [stageKey(s)] });
  const sources: RowRef[] = [];
  const layout = layoutOf(s, snap);
  const { coverageOf, controlsOf } = controlsIn(c, s, snap);
  const listed = ({ finding }: SealedFinding) => {
    if (finding.state !== 'open') return false;
    switch (finding.source) {
      case 'area': case 'item': return coverageOf(finding) !== 'no_open_line';
      case 'team': case 'shortfall': return finding.riskArea !== null || finding.questionId !== null;
      default: return unknownFindingSource(finding.source, 'mappedControls');
    }
  };
  // In the area layout, in MP-03's order.
  const open = s.findings.filter(listed);
  const blocks = (layout === null ? open : inAreaOrder(open, s, layout)).map(({ finding }) => {
    if (finding.source !== 'area') sources.push({ sourceTable: 'findings', sourceId: finding.id, field: 'title' });
    return [findingTitle(finding, s, snap), ...controlsOf(finding)];
  });
  const text = blocks.length === 0 ? NONE : blocks.map((b, i) => [`${i + 1}. ${b[0]}`, ...b.slice(1)].join('\n')).join('\n\n');
  return part({ text, sources, stageKeys: [stageKey(s)] });
}

/** What the framework suggests for the findings of a stage, by the controls of `c`: whether one covers a finding's open lines, and the two lines that say where from and which. */
function controlsIn(c: LoadedContent, s: SnapshotStage, snap: DocumentSnapshot): { coverageOf: (f: FindingView) => ControlCoverage; controlsOf: (f: FindingView) => [place: string, controls: string] } {
  const layout = layoutOf(s, snap);
  /** The lines of an area finding, or the open questions of one that holds those, as the content the controls come from reads them; none for the other findings. */
  const linesOf = (finding: SealedFinding['finding']): ShownLine[] => {
    if (finding.source === 'item') {
      const f = viewOf(s)?.findings.find((x) => x.id === finding.id);
      if (f === undefined || f.type === null) throw new FindingIntegrityError(`MP-04: finding ${finding.id} of open questions is not in its stage's record`);
      const { type } = f;
      return controlLines(type, f.questions.map((q) => ({ questionId: q.questionId, state: { state: q.state } })), c);
    }
    if (finding.source !== 'area') return [];
    const own = s.lines.filter((l) => l.areaFindingId === finding.id);
    // From `/2` on, a sealed manifest holds every line of every sealed area finding, and the raising write inserts the finding with its
    // first line: in a seal, an area finding with none is a fault, never "no open line". A `/1` seal holds
    // no line. A draft drops the lines of questions running content no longer holds (`readDraftRecord`), so there it is not one.
    if (own.length === 0 && snap.provenance.kind === 'sealed' && formatHasLines(s.manifest.format)) {
      throw new FindingIntegrityError(`MP-04: area finding ${finding.id} has no line in the record`);
    }
    return own.map((l) => shownLine(l, c));
  };
  const coverageOf = (finding: SealedFinding['finding']): ControlCoverage => controlCoverage(finding, c, linesOf(finding));
  const controlsOf = (finding: FindingView): [string, string] => {
    const leftOut = controlsLeftOut(finding, c, linesOf(finding));
    const names = (groups: ControlGroup[]) => withoutControls(groups, leftOut).flatMap((g) => g.controls.map((x) => `${x.control.id} ${x.control.name}`));
    const listOf = (xs: string[]) => (xs.length === 0 ? NONE : xs.join('; '));
    // An earlier finding in the area layout lists the controls of the area it is placed in.
    const area = earlierFindingArea(finding, layout) ?? finding.riskArea;
    const controlsLine = (text: string) => (coverageOf(finding) === 'none_covered' ? FINDINGS_COPY.areas.noControlCovers : text);
    if (area !== null) {
      return [riskAreaLine(finding, area, s, snap), controlsLine(`Controls: ${listOf(names(controlsForArea(c, area)))}`)];
    }
    const q = finding.questionId as string;
    const { first, rest } = controlsForQuestion(c, q, []);
    const areas = questionAreaIds(c, q).map((a) => areaText(snap, a, s));
    return [`Risk areas of question ${q}: ${listOf(areas)}`, controlsLine(`Controls: ${listOf(names([...first, ...rest]))}`)];
  };
  return { coverageOf, controlsOf };
}

// The lists of open questions and decisions -------------------------------------------------------------------

/** What `stageField` borrows of the document it stands in. `map`: the document's layout, for a pointer from one of its fields to another. */
function stageTools(s: SnapshotStage, view: StageView, snap: DocumentSnapshot, map: Pick<FieldMap, 'fields'>, stage: SourceStage): StageTools {
  const layout = layoutOf(s, snap);
  const c = controlsContent(snap);
  const controls = c === null ? null : controlsIn(c, s, snap);
  /** A problem that no control is for: it says nothing of controls, now or once they may be suggested. */
  const bareProblem = ({ finding }: SealedFinding, by: Pick<ReturnType<typeof controlsIn>, 'coverageOf'>): boolean =>
    view.findings.some((f) => f.id === finding.id && f.type === 'concern') && by.coverageOf(finding) !== 'covered';
  const areas = [...(layout?.areas.keys() ?? [])];
  const fieldOf = (show: StageShow): string | null => map.fields.find((e) => e.sources.some((x) => x.kind === 'stage' && x.show === show && x.stage === stage))?.fieldId ?? null;
  return {
    evidence: (e) => evidenceItem(e, snap),
    text: paperText(snap),
    see: (questionId) => {
      const problem = view.questions.find((q) => q.questionId === questionId && q.type === 'concern');
      if (problem === undefined) return null;
      const open = view.findings.some((f) => f.id === problem.findingId && f.state === 'open');
      return fieldOf(goneNow(problem) ? 'not_applicable' : problem.over !== null ? (open ? 'open' : 'closed') : problem.state === 'accepted' ? 'accepted' : 'open');
    },
    limitField: fieldOf('limits'), answerField: (questionId) => answerField(map, questionId), otherStages: otherStagesOf(snap, map, s.stage), madeOn: snap.provenance.kind === 'sealed' ? snap.today : null, fieldOf,
    title: ({ finding }) => findingTitle(finding, s, snap), titleSources: ({ finding }) => titleSourceOf(finding),
    olderBody: (sf) => { const sources: RowRef[] = []; return { lines: findingBody(sf, s, layout, snap, { raisedOn: true, allLines: true }, sources), sources }; },
    controls: (sf) => {
      const { finding } = sf;
      if (controls === null) return null;
      // A problem that no control is for has no line on controls: the heading over all of them says so once.
      if (bareProblem(sf, controls)) return null;
      if (finding.source === 'area' || finding.source === 'item' ? controls.coverageOf(finding) === 'no_open_line' : finding.riskArea === null && finding.questionId === null) return null;
      return controls.controlsOf(finding)[1];
    },
    // Only a draft has none yet, and it reads the running content.
    controlsLater: (sf) => (controls !== null || bareProblem(sf, controlsIn(running(snap), s, snap)) ? null : CONTROLS_AFTER_APPROVAL),
    mitigations: ({ finding, mitigations }) => mitigations.filter((m) => !isClosingRecord(m, snap)).map((m, i) => {
      const [status, late] = [word(MITIGATION_STATUS_WORD, m.status, 'mitigation status'), lateness(m, finding.state, s, snap)];
      const [text, rests]: [RowRef[], RowRef[]] = [[], []];
      const [what, ...rest] = mitigationLines(m, s, snap, text);
      const done = m.status === 'done' ? doneLines(m, snap, rests) : [];
      return { m, what, status, late, whole: { lines: [`Mitigation ${i + 1}: ${what}`, ...rest, `Status: ${status}${LATE[late ?? 'none']}`], sources: text }, done: { lines: done, sources: rests }, source: text };
    }),
    notApplicable: () => { const p = notApplicableList(snap, true); return p.text === null || p.text === NONE ? null : { lines: p.text.split('\n'), sources: p.sources }; },
    areaPlace: (id) => (id === null || !areas.includes(id) ? areas.length : areas.indexOf(id)),
    tierOf: ({ source, sealed: { finding }, questions }) => {
      const standing = questions.filter((q) => q.over === null);
      const held = source === 'item' ? (standing.length > 0 ? standing : questions).map((q) => q.questionId) : source === 'area' ? s.lines.filter((l) => l.areaFindingId === finding.id).map((l) => l.questionId) : finding.questionId === null ? [] : [finding.questionId];
      const asked = [...new Set(held)].filter((id) => layout?.questions.has(id));
      return layout === null || asked.length === 0 ? null : areaTier(asked, layout);
    },
  };
}

/** The stages that a document prints answers from, but for `own`, with the number of their open problems: null where the seal holds no problems. */
function otherStagesOf(snap: DocumentSnapshot, map: Pick<FieldMap, 'fields'>, own: Stage): StageTools['otherStages'] {
  const read = new Set(map.fields.flatMap((e) => e.sources.flatMap((x) => (x.kind === 'record' || x.kind === 'record_option' ? [mapQuestion(snap, x.questionId).stage] : []))));
  return STAGES.filter((stage) => stage !== own && read.has(stage)).map((stage) => {
    const s = snap.stages[stage];
    if (s === null) return { stage, problems: 0 };
    return { stage, problems: viewOf(s)?.questions.filter((q) => q.type === 'concern' && q.state === 'open').length ?? null };
  });
}

function stagePart(source: Extract<FieldSource, { kind: 'stage' }>, snap: DocumentSnapshot, map: Pick<FieldMap, 'fields'>): ResolvedPart {
  const s = stageSource(source.stage, snap);
  const gap = stageGap(snap, s);
  // An empty draft still has its numbers, its unanswered questions and what nobody recorded: only a stage with no seal has nothing to say.
  if (s === null) {
    const own = source.stage === 'review' ? snap.reviewStage : source.stage;
    return part({ text: [gap, ...(source.show === 'card' ? otherStageLines(otherStagesOf(snap, map, own)) : [])].join('\n'), gap: true });
  }
  const view = viewOf(s);
  if (view === null) throw new Error(`documents: a field shows the open questions of the ${s.stage} stage, whose record holds none`);
  const { lines, sources, omit } = stageField(source.show, s, view, 'sinceSeal' in snap ? (snap as SealedSnapshot).sinceSeal ?? null : null, stageTools(s, view, snap, map, source.stage));
  return part({ text: lines.length === 0 ? null : lines.join('\n'), sources, stageKeys: [stageKey(s)], ...(omit === true && { omit: true as const }) });
}

export const SOURCE_RESOLVERS: { [K in FieldSource['kind']]: SourceResolver<K> } = {
  record: (s, snap, _typed, entry, seen, map) => recordPart(s.questionId, new Set(s.parts), undefined, snap, entry, seen, map),
  record_option: (s, snap, _typed, entry, seen, map) => recordPart(s.questionId, new Set<PartName>(s.status === true ? ['status', 'reason', 'options'] : ['reason', 'options']), s.option, snap, entry, seen, map),
  record_part: (s, snap) => answerPart(s.questionId, s.part, snap),
  project: (s, snap, _typed, entry) => {
    const held = (x: Extract<FieldSource, { kind: 'project' }>): string | null => { const v = projectValue(snap, x.field); return v === null || v.trim() === '' ? null : v; };
    const v = held(s);
    if (v === null) return part();
    const differ = s.field === 'processesPersonalData' ? personalDataMismatchLine(snap) : null;
    if (s.label !== undefined) {
      const last = entry.sources.filter((x): x is Extract<FieldSource, { kind: 'project' }> => x.kind === 'project' && x.label !== undefined && held(x) !== null).at(-1);
      return part({ text: [`${s.label}: ${v}`, ...(differ === null ? [] : [differ]), ...(last === s ? [projectMark(snap)] : [])].join('\n') });
    }
    return part({ text: [v, projectMark(snap), ...(differ === null ? [] : [differ])].join('\n') });
  },
  typed: (s, _snap, typed, entry) => typedPart(entry, s.structured, typed),
  findings: (s, snap) => resolveFindings(s, snap),
  mitigations: (s, snap) => resolveMitigations(s, snap),
  accepted_risks: (s, snap) => resolveAcceptedRisks(s, snap),
  meta: (s, snap) => resolveMeta(s, snap),
  mapping: (_s, snap) => mappedControls(snap),
  results: (s, snap, _typed, _entry, _seen, map) => resultsPart(s, snap, map),
  stage: (s, snap, _typed, _entry, _seen, map) => stagePart(s, snap, map),
};

// resolveFields ------------------------------------------------------------------------------------------------

const rowKey = (r: RowRef) => `${r.sourceTable}|${r.sourceId}|${r.field ?? ''}`;
const isDeferred = (s: FieldSource) => s.kind === 'meta' && (s.item === 'seals' || s.item === 'deciders');

/** The snapshot as the seals and deciders fields see it: only the stages the other fields read, and only the decisions they printed. */
function narrowed(snap: DocumentSnapshot, used: ReadonlySet<string>, printed: ReadonlySet<string>): DocumentSnapshot {
  const chosenKey = stageKey(snap.chosen);
  const keep = (s: SnapshotStage | null): SnapshotStage | null => {
    if (s === null || (stageKey(s) !== chosenKey && !used.has(stageKey(s)))) return null;
    return { ...s, decisions: new Map([...s.decisions].filter(([, d]) => printed.has(d.row.id))) };
  };
  const stages = Object.fromEntries(STAGES.map((s) => [s, keep(snap.stages[s])])) as DocumentSnapshot['stages'];
  return { ...snap, stages, chosen: stages[snap.reviewStage] as SnapshotStage };
}

/** Whether `lines` holds all of `run`, one line directly after the other. */
export const holdsRun = (lines: readonly string[], run: readonly string[]): boolean => lines.some((_, at) => run.every((l, k) => lines[at + k] === l));

/** The first field of each question that several fields of a map print: the answer prints whole there, and the others say "See" (D4). */
export function firstFields(map: Pick<FieldMap, 'fields'>): Map<string, string> {
  const named = new Map<string, string[]>();
  for (const e of map.fields) {
    for (const q of new Set(e.sources.flatMap((s) => (s.kind === 'record' || s.kind === 'record_option' ? [s.questionId] : [])))) named.set(q, [...(named.get(q) ?? []), e.fieldId]);
  }
  return new Map([...named].filter(([, ids]) => ids.length > 1).map(([q, ids]) => [q, ids[0]]));
}

/**
 * Fills a field map from a snapshot and the team's typed values (FR-DOC-02). The `seen` map is filled once, before any resolver
 * runs: a question that more than one entry of the map names is printed whole in the first of them in map order and as
 * `See <that id>` in the rest (D4). The seals and deciders fields run last, over the seals the other fields read and the decisions
 * they printed, because they list what the document used. `sealIds` is the chosen seal first, then the others in STAGES order; a
 * draft has none. A draft never reads the typed values (ADR 0023): a typed source with no value beside it prints `TYPED_AT_ISSUE`,
 * and a typed addition resolves as the issued field does with nothing typed.
 */
export function resolveFields(map: FieldMap, snap: DocumentSnapshot, typed: Readonly<Record<string, string>>): {
  fields: ResolvedField[]; notRecordedFields: string[]; typedFieldIds: string[];
  sources: Array<{ sourceTable: string; sourceId: string; field: string | null }>; sealIds: string[];
} {
  assertOneProvenance(snap);
  const draft = isDraft(snap);
  const values: Readonly<Record<string, string>> = draft ? {} : typed;
  const seen = firstFields(map);

  const parts = map.fields.map((e) => e.sources.map((s) => (isDeferred(s) ? null : SOURCE_RESOLVERS[s.kind as 'record'](s as never, snap, values, e, seen, map))));
  const typedAdditions = map.fields.map((e) => (e.typedAddition ? typedPart(e, undefined, values) : null));

  const usedStages = new Set(parts.flat().flatMap((p) => p?.stageKeys ?? []));
  const printed = new Set(parts.flat().flatMap((p) => p?.decisionIds ?? []));
  const narrow = narrowed(snap, usedStages, printed);
  map.fields.forEach((e, i) => e.sources.forEach((s, j) => {
    if (isDeferred(s)) parts[i][j] = SOURCE_RESOLVERS.meta(s as Extract<FieldSource, { kind: 'meta' }>, narrow, values, e, seen, map);
  }));

  const sources = new Map<string, RowRef>();
  const incomplete = new Set<string>();   // fields with a gap the preview marks (FR-DOC-08): see the rules below
  const fields: ResolvedField[] = map.fields.flatMap((e, i) => {
    const own = parts[i] as ResolvedPart[];
    if (own.length > 0 && own.every((p) => p.omit === true)) return [];
    const addition = typedAdditions[i];
    const all = [...own, ...(addition === null ? [] : [addition])];
    // Each part with the source it came from; the typed addition is a typed part after the map's sources.
    const slots: Array<{ p: ResolvedPart; source: FieldSource | { kind: 'typed' } }> = [
      ...own.map((p, j) => ({ p, source: e.sources[j] })), ...(addition === null ? [] : [{ p: addition, source: { kind: 'typed' as const } }]),
    ];
    // A "place" part stands for one thing of the record or the project; the others (findings, mitigations, meta, mapping) print as they are.
    const isPlace = (s: { kind: string }) => s.kind === 'record' || s.kind === 'record_option' || s.kind === 'record_part' || s.kind === 'project' || s.kind === 'typed';
    const isValue = (p: ResolvedPart) => p.text !== null && !isGap(p.text);
    const places = slots.filter((s) => isPlace(s.source));
    // For a field with several parts: beside a value, an empty typed or
    // project part prints nothing and a question with no decision prints the sentence naming it; with no value in any place part,
    // the place parts print "Not recorded" once (or the never-sealed line once, in its stead). A single part is printed as it is.
    // In a draft, a field with a typed source and no value prints TYPED_AT_ISSUE once in their stead, the typed part alone or not.
    const several = all.length > 1;
    const typedPending = draft && e.sources.some((x) => x.kind === 'typed');
    const hasValue = places.some((s) => isValue(s.p));
    const firstPlace = places.length === 0 ? null : places[0];
    const placeGap = typedPending ? TYPED_AT_ISSUE : places.find((s) => isGap(s.p.text))?.p.text ?? NOT_RECORDED;
    if (places.length > 0 && !hasValue) incomplete.add(e.fieldId);
    // A part of an answer by itself does not print its question, and nor does the line that stands in an answer's place. In a field that
    // prints such a part, the question is put above each line of it, unless the field is about that question alone or the line above is
    // the question's own; a line that would follow itself prints once. A field without one prints as it did before there were parts.
    const withParts = e.sources.some((s) => s.kind === 'record_part');
    const ofOne = e.sources.every((s) => 'questionId' in s && s.questionId === (e.sources[0] as { questionId?: string }).questionId);
    let above: { question: string; lines: string[] } | null = null;
    let gapPrinted = false;
    /** The gap line of a value that is of no question, or of any in a field without parts (never sealed, or not recorded yet): once in a field. */
    const gapLine = (t: string): string[] => {
      if (gapPrinted) return [];
      gapPrinted = true;
      above = null;
      return [t];
    };
    const printed = (text: string, question: ResolvedPart['question']): string[] => {
      if (!withParts || question === undefined) {
        if (isGap(text)) return gapLine(text);
        above = null;
        return [text];
      }
      const last = above?.question === question.id ? above.lines : null;
      const lines = text.split('\n');
      above = { question: question.id, lines: [...(last ?? []), ...lines] };
      if (question.stands) return [text];
      if (last === null) return ofOne ? [text] : [question.text, text];
      // Said already under this question: all of its lines, one after the other.
      return holdsRun(last, lines) ? [] : [text];
    };
    const named = e.sources.some((s) => s.kind === 'project' && s.label !== undefined);
    const texts = slots.flatMap((slot): string[] => {
      const { p, source } = slot;
      if ((several || typedPending) && isPlace(source) && !hasValue) return slot === firstPlace ? gapLine(placeGap) : [];
      // Beside texts of the project's form that have a name, a gap says which question it is about.
      if (named && isGap(p.text) && 'questionId' in source) {
        incomplete.add(e.fieldId);
        const gap = p.text as string;
        return [`${source.questionId}: ${gap[0].toLowerCase()}${gap.slice(1)}`];
      }
      if (p.text !== null) return printed(p.text, p.question);
      if (!several || !('questionId' in source)) return [];   // an empty typed box or project value beside a value
      incomplete.add(e.fieldId);
      // It names its question itself.
      const line = noDecisionLine(source.questionId);
      const said = withParts && above?.question === source.questionId && above.lines.includes(line);
      above = { question: source.questionId, lines: [line] };
      return said ? [] : [line];
    });
    if (texts.some(isGap) || own.some((p) => p.gap === true)) incomplete.add(e.fieldId);
    for (const p of all) for (const r of p.sources) sources.set(rowKey(r), r);
    return {
      fieldId: e.fieldId, label: e.label, section: e.section, text: texts.length === 0 ? null : texts.join('\n'),
      provenance: all.map((p) => p.provenance).filter((p) => p !== '').join('\n'),
    };
  });

  const sealIds = sealsOf(narrow).flatMap((s) => {
    switch (s.seal.kind) {
      case 'sealed': return [s.seal.sealId];
      case 'draft': return [];
    }
  });
  return {
    fields,
    notRecordedFields: fields.filter((f) => f.text === null || isGap(f.text) || incomplete.has(f.fieldId)).map((f) => f.fieldId),
    typedFieldIds: typedEntries(map).map((e) => e.fieldId),
    sources: [...sources.values()], sealIds,
  };
}
