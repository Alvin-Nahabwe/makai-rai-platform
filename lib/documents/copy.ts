/**
 * The copy the SRS fixes for documents, and the date helper (FR-DOC-02, FR-DOC-03, FR-DOC-05; 7.5.8). Imports only the pure date formatter: S-18's client
 * component imports these words, and `resolve.ts` (which reads content files) cannot go into a browser bundle. `resolve.ts`
 * re-exports them, so the tests and the renderers name them there.
 */

import { formatDay, formatTime } from '@/lib/format/dates';
import { PLATFORM_ZONE } from '@/lib/format/zone';
import { TERM_DATA_CARD, TERM_MITIGATION_PLAN, TERM_MODEL_CARD, TERM_STAGE_1, TERM_STAGE_2, TERM_STAGE_3 } from '@/lib/vocabulary/terms';
import type { DocumentType, Stage, UtcInstant } from '@/types/record';

/** Used in place of FR-DOC-02's wording. */
export const STATEMENT = 'Made from this team\'s own unverified records in the MAK-AI RAI Platform. MAK-AI has not checked these statements, and this document is not legal advice, an ethics approval, an audit, a certification or a compliance statement.';
/** Used in place of D8's wording. */
export const SEALED_NOTE = 'The platform keeps this seal. No outside body has time-stamped it.';
/**
 * The sealed note for a document drawn from `count` seals: a document prints the chosen seal and the latest seal of each
 * other sealed stage it uses (resolve.ts `sealsOf`), so up to three. One seal keeps `SEALED_NOTE`; more take its plural.
 */
export const sealedNote = (count: number): string =>
  (count === 1 ? SEALED_NOTE : 'The platform keeps the seals this document is made from. No outside body has time-stamped them.');
/** A list with nothing in it. */
export const NONE = 'None';
export const NOT_RECORDED = 'Not recorded';                                           // FR-DOC-02, D1
export const NOT_RECORDED_AT_ISSUE = 'Not recorded: this stage had no seal when the document was issued'; // FR-DOC-05, D3

// A draft document (path to outputs; ADR 0023).
/** D3 in a draft: a stage with no answers yet. */
export const NOT_RECORDED_YET = 'Not recorded yet';
/**
 * What a field with no text prints, one rule for the screen and the PDF: a draft says it is not
 * recorded yet, an issued document says not recorded, as it always did.
 */
export const emptyFieldText = (kind: 'draft' | 'issued'): string => (kind === 'draft' ? NOT_RECORDED_YET : NOT_RECORDED);
/** A typed field in a draft, with no value beside it: typed fields are written when the document is issued. */
export const TYPED_AT_ISSUE = 'For the team to type when it creates this document';
/** A project value in a draft, in place of PROJECT_MARK: a draft never calls itself a sealed record. */
export const DRAFT_PROJECT_MARK = 'From the project details as they were at the time shown. This is a draft, not a sealed record.';
/** The seals field of a draft (MP-10, DC-33, MC-31). */
export const NOT_SEALED = 'Not sealed';
/** DC-35, under the form's statement, when the form and the personal data question's answer contradict each other. */
export const PERSONAL_DATA_DIFFERS_DRAFT = 'The project form and the personal data question give different answers.';
export const PERSONAL_DATA_DIFFERS_SEALED = "These two answers differ. The project form's answer above is as it stood on the day this document was issued; the answer to the personal data question is the one sealed with the stage.";
/** MP-04 in a draft while the running content's risk-area mapping is not approved. */
export const CONTROLS_AFTER_APPROVAL =
  'Suggested controls are listed here once experts approve the links between risk areas and controls.';
/**
 * MP-01 in a draft: the stage, then its review's state. An open review not yet sealed is named first; else the last sealed review;
 * "no review yet" only when the stage has no review at all.
 */
export const draftReviewLine = (stageName: string, openReviewName: string | null, lastSealedReviewName: string | null): string => {
  if (openReviewName !== null) return `${stageName} · draft, ${openReviewName} open, not sealed yet`;
  if (lastSealedReviewName !== null) return `${stageName} · draft; last sealed review: ${lastSealedReviewName}`;
  return `${stageName} · draft, no review yet`;
};
/** The line on every page of a draft: when its answers were read, in the platform's zone, which formatTime names. */
export const draftLine = (takenAt: UtcInstant): string =>
  `Draft · from answers as of ${formatDay(takenAt, PLATFORM_ZONE)}, ${formatTime(takenAt, PLATFORM_ZONE)}`;
/** A group whose figure a document leaves out, with what its box for the number of cases says. */
export const FIGURE_WITHHELD = (group: string, cases: 'number of cases not recorded' | 'fewer than 10 cases'): string => `${group === '' ? 'Group not named' : group} (${cases}): figure not printed`;
/** Whether planned work is late: on the day of the seal, or only by its due date, which has passed since. */
export type Lateness = 'overdue' | 'passed_since' | null;
export const PASSED_SINCE = 'The due date has passed since the stage was sealed.';
/** After the status of a mitigation. */
export const LATE = Object.freeze({ overdue: ' (overdue)', passed_since: `. ${PASSED_SINCE}`, none: '' });
/** After the numbers of mitigations, beside those that were overdue on the day of the seal. */
export const morePassedSince = (n: number): string => `Due date passed since the stage was sealed: ${n}.`;
/** The first line of the text copy of a document that was withdrawn, before its marking. */
export const textCopyWithdrawn = (at: UtcInstant): string => `This document was withdrawn on ${formatUtcDay(at)}.`;
/** A part of an answer that the questions its stage was sealed on did not ask for yet, where a field prints that part by itself. */
export const PART_ASKED_LATER = 'The platform did not ask for this yet when the question was answered.';
/** A question with no decision inside a field that has another value. */
export const noDecisionLine = (questionId: string): string => `No decision is recorded for question ${questionId}.`;
export const PROJECT_MARK = 'From the project details on the day of issue. Not part of the sealed record.'; // FR-DOC-02
export const TYPED_MARK = 'Typed for this document; not part of the sealed record and not checked by MAK-AI';   // FR-DOC-03
export const NO_EVIDENCE = 'Evidence: none attached';                                 // FR-DOC-02, D9

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

/** 7.5.8 "2 Nov 2026" from the UTC date of `iso`. A fixed month list: `Intl` prints "Sept" for September on this Node. */
export function formatUtcDay(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) throw new TypeError('formatUtcDay: not a date');
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}


/** The names of the three documents (FR-DOC-01), in S-18's fixed order. */
export const DOCUMENT_TITLES = { data_card: 'Data card', model_card: 'Model card', mitigation_plan: 'Mitigation plan' } as const;
/** The vocabulary entry of each document, for its first use on S-18: the choice in the form carries its definition. */
export const DOCUMENT_TERMS = Object.freeze({ data_card: TERM_DATA_CARD, model_card: TERM_MODEL_CARD, mitigation_plan: TERM_MITIGATION_PLAN } satisfies Record<DocumentType, unknown>);
/** The vocabulary entry of each stage's name (a stage name always has its plain meaning beside it). */
export const STAGE_TERMS = Object.freeze({ 'pre-processing': TERM_STAGE_1, 'in-processing': TERM_STAGE_2, 'post-processing': TERM_STAGE_3 } satisfies Record<Stage, unknown>);

/** The values the data card's ethics review (DC-15, CG-10) takes, and the words S-18 shows for them. */
export const ETHICS_APPROVED = 'approved';
export const ETHICS_SUBMITTED = 'submitted';
export const ETHICS_NOT_REQUIRED = 'not_required';
export const ETHICS_STATES: ReadonlyArray<[value: string, word: string]> = [[ETHICS_APPROVED, 'Approval granted'], [ETHICS_SUBMITTED, 'Submitted, awaiting decision'], [ETHICS_NOT_REQUIRED, 'Not required']];

/** S-18's word for a seal whose stored bytes no longer match its fingerprint (NFR-INT-05); the seal cannot be chosen. */
export const SEAL_CHECK_FAILED = 'Cannot be used';

/** The `ProjectMetadata` columns a document can print, in schema order (ids and `updatedAt` are not fields). */
export const METADATA_KEYS = [
  'aiSystemType', 'aiSystemTypeOther', 'institution', 'department', 'country', 'developmentStage', 'deploymentSector', 'deploymentSectorOther',
  'targetPopulation', 'processesPersonalData', 'datasetSize', 'datasetType', 'datasetTypeOther', 'datasetDescription', 'teamSize',
  'fundingSource', 'regulatoryContext', 'projectStart', 'projectEnd',
] as const;
/** What a `project` source of a field map may name: the project's name and description, or a metadata column. */
export const PROJECT_FIELDS: readonly string[] = ['name', 'description', ...METADATA_KEYS];

// The lines that stand in place of erased text (SRS 7.5.6), screen and document forms together: they live in the erasure copy
// module, so a client component can show the screen line without loading this module; named here too for documents and tests.
export { AT_ORGANISATION_REQUEST, AT_YOUR_ORGANISATION_REQUEST, FILE_NAME_ERASED, docTextErasedLine, fileErasedLine, partTextsErasedLine, textErasedLine } from '@/lib/erasure/copy';
/** The gate-derived line (SRS 7.5.6 "Gate-derived N/A", FR-CNT-04). */
export const GATE_DERIVED_NA = 'Does not apply: the team answered No to the personal data question';
const NOBODY = 'that nobody has used the system and nobody will.';
/** A question that needs a user, in a project that nobody uses. `sealed`: the day of the seal; null in a draft, which reads the form as it is. */
export const noUseLine = (sealed: string | null): string =>
  `Does not apply: ${sealed === null ? 'the project form says' : `when this stage was sealed on ${sealed}, the project form said`} ${NOBODY}`;
/** The source of such a line. */
export const FROM_PROJECT_FORM = 'From the project form.';
/** After the reason of an answer that the system will not be used beyond the study, while the project form says that it is in use. */
export const SYSTEM_IN_USE = 'The project form says that the system is in use.';

// The lines a document prints around the record (they keep FR-DOC-02's four items).
/** A decision's source, first sentence of its provenance: "Source: question <Q-id>, version <n> of the decision." */
export const decisionSource = (questionId: string, version: number): string => `Source: question ${questionId}, version ${version} of the decision.`;
/** The second sentence of a decision's provenance, when it has a decider and its date is a whole day (or it has no date). */
export const decidedByLine = (who: string, on: string | null): string => `Decided by ${who}${on === null ? '' : ` on ${on}`}.`;
/** The same sentence for a decision dated only by month or by year: "in", not "on". */
export const decidedInLine = (who: string, period: string): string => `Decided by ${who} in ${period}.`;
/** The short source of a finding or of a gate-derived line: "From question <Q-id> (decision version <n>)". */
export const fromQuestion = (questionId: string, version?: number): string =>
  `From question ${questionId}${version === undefined ? '' : ` (decision version ${version})`}`;
/** The source of a finding raised from a decision: "question <Q-id> (decision version <n>)", after "Source: " (said once). */
export const questionSource = (questionId: string, version?: number): string =>
  `question ${questionId}${version === undefined ? '' : ` (decision version ${version})`}`;
/** A finding raised with no title (a shortfall): its question's words, then its code. */
export const findingOnQuestion = (words: string, questionId: string): string => `Finding on the question: ${words} (${questionId})`;
/** A draft's title-less shortfall finding whose question no content version this deployment lists still holds. */
export const findingOnRemovedQuestion = (questionId: string): string => `${questionId} · question no longer in the framework`;
/** Page 1 of the working report: the heading of open items that have no risk area. */
export const NO_RISK_AREA_GROUP = 'Raised by the team, no risk area';
/**
 * Area findings in documents. An area finding's source line; a line's status where its sealed answer has no label; the tier words; a line
 * as the mitigation plan prints it (gap sentence, question, answer or status, tier) and as the cards print it (gap sentence); an
 * earlier finding as the working report lists it under its area.
 */
export const AREA_FINDING_SOURCE = 'Source: decisions on the questions behind this finding';
export const LINE_STATUS_WORD = Object.freeze({ short: 'No decision', in_place: 'In place', withdrawn: 'Withdrawn', moved: 'Moved to a newer finding' } as const);
export const TIER_WORD = Object.freeze({ 'must-have': 'Must-have', 'good-practice': 'Good practice' } as const);
export const areaLineText = (questionId: string, gap: string, answer: string | null, status: string, tier: string): string =>
  `- When raised: ${gap} Question ${questionId}, answer in this record: ${answer ?? status}. ${tier}.`;
export const shortLineText = (gap: string): string => `- ${gap}`;
export const earlierFindingTitle = (gap: string): string => `Earlier finding: ${gap}`;
/** Page 1: the heading of open items whose question a release has since removed, so no area can be named for them. */
export const REMOVED_QUESTION_GROUP = 'On questions with no risk area in the framework';
/** The name of the whole draft PDF and of page 1 on its own (the document title and the footer's first line). */
export const WORKING_REPORT_TITLE = 'Working report';
/** 503 `report_busy` on a working-report download (lib/data/workingReportPdf.ts), and the report page's line when one comes back. */
export const WORKING_REPORT_BUSY_MESSAGE = 'The report could not be prepared just now. Try again in a few seconds.';
/** 429 on a working-report download (lib/rate-limit.ts, 10 a minute per person), and the report page's line when one comes back. */
export const WORKING_REPORT_RATE_LIMITED_MESSAGE = 'You can download 10 reports or parts a minute. Wait a minute, then try again.';
/** 422 on `?part=` of a working-report download, and the report page's line when one comes back. */
export const PART_MESSAGE = 'Choose the whole report, the summary, the data card, the model card, or the mitigation plan of one stage.';

/** The words of page 1 of the working report. */
export const WORKING_REPORT_PAGE = Object.freeze({
  title: 'Where this project stands',
  nextSteps: 'Next steps',
  riskAccepted: 'Risk accepted',
  inPlace: 'Recorded as done',
  doesNotApply: "Doesn't apply",
  nothingOpen: 'No finding is open.',
  /** Over a stage's must-have questions that have no answer, on screen and in the PDF alike. */
  mustHaves: (stageName: string): string => `Must-have questions with no answer: ${stageName}`,
  nothingInPlace: 'No question is recorded as done yet.',
  nothingNotApplicable: 'No question is recorded as not applying.',
  question: 'Question',
  /** The question line of an item whose answer was saved under other wording than today's. */
  questionWhenAnswered: 'Question as worded when answered',
  answer: 'Answer',
  /** Under an answer in "Recorded as done" that the record does not back yet. */
  toConfirm: (why: string): string => `To confirm: ${why}`,
  alsoTouches: 'Also touches',
  controls: 'Suggested controls',
  /** A control's notebook on page 1, on screen and in the PDF alike. */
  hasNotebook: 'notebook available',
  /** Where an open item sits on page 1, on screen and in the PDF alike: its stage, and its question when it has one. */
  placeOf: (stageName: string, questionId: string | null): string => (questionId === null ? stageName : `${stageName}, question ${questionId}`),
  reason: 'Reason',
  /** Printed only when some current answers could not be shown because the running content no longer holds their question. */
  omitted: (n: number): string => (n === 1
    ? '1 recorded answer is not shown here, because its question is no longer in the stage it was answered in.'
    : `${n} recorded answers are not shown here, because their questions are no longer in the stages they were answered in.`),
});
/** A named item with a code, words first and the code after: "Techno-solutionist Bias (PP-01)". */
export const wordsThenCode = (words: string, code: string): string => `${words} (${code})`;
/** A gate decision's answer (FR-DOC-02). */
export const personalDataAnswerLine = (answer: string): string => `Answer to the personal data question: ${answer}`;
/** Who a mitigation is assigned to ("Assigned to", over "Owner"). */
export const assignedToLine = (name: string): string => `Assigned to: ${name}`;
/** The evidence of a done mitigation ("Evidence that it is done", over "Closure evidence"). */
export const doneEvidenceLine = (items: string): string => `Evidence that it is done: ${items}`;
/** FR-DOC-02 / D7: the sentence that stops a team's entry reading as the outside body's own record. `role` is the role's label. */
export const outsideRoleLine = (member: string, role: string): string =>
  `Entered by ${member} as a decision of the ${role.toLowerCase()}. The platform does not record whether the ${role.toLowerCase()} saw this entry.`;
/** The same sentence for the outside role `other`: it names no body. */
export const outsideOtherBodyLine = (member: string): string =>
  `Entered by ${member} as a decision of another person or body. The platform does not record whether they saw this entry.`;
/** An evidence file, with the short form of its fingerprint. */
export const evidenceFileLine = (name: string, fingerprint: string | null): string => `file ${name}${fingerprint === null ? '' : ` (fingerprint ${fingerprint})`}`;
/** A finding's state, in its block. */
export const findingStatusLine = (word: string): string => `Status: ${word}`;
/**
 * The status word of a finding closed with no real (kind action) mitigation done since its latest reopen:
 * a decision closed it. "Closed by a mitigation" stays for a finding a real one closed.
 */
export const FINDING_CLOSED = 'Closed';
/** Under a finding a decision closed: who entered the closing record and the UTC day it was received. */
export const closedByLine = (name: string, day: string): string => `Closed by ${name} on ${day}.`;
/** The cause under it when the record names the personal data question's version answering No. */
export const CLOSED_NO_LONGER_APPLIES = 'Closed because this question no longer applies: the team answered No to the personal data question.';
/** An accepted risk's check date and the note of its last check. */
export const checkAgainLine = (day: string): string => `Date set to check this risk again: ${day}`;
export const lastCheckNoteLine = (note: string): string => `Notes from the last check: ${note}`;
/** MP-01: the stage's name, the review's name, and its "Prepared for" note when there is one. */
export const reviewLineText = (stageName: string, reviewName: string, note: string | null): string =>
  `Stage: ${stageName}. Review: ${reviewName}.${note === null ? '' : ` Prepared for: ${note}`}`;

/**
 * The erasable text fields as erase_text_field names them: [table, key, column] (the VALUES list at the top of the function, in the newest
 * migration that defines it). A tombstone carries the key; the function nulls a document through a source row whose field is the
 * key or the column. `__tests__/unit/document-field-maps.test.ts` reads the migration and fails when this list and the SQL differ.
 */
export const ERASABLE_FIELDS: ReadonlyArray<readonly [table: string, key: string, column: string]> = [
  ['decision_versions', 'reason', 'reason'],
  ['decision_versions', 'partTexts', 'partTexts'],
  ['evidence', 'fileName', 'filename'],
  ['evidence', 'url', 'url'],
  ['evidence', 'label', 'label'],
  ['findings', 'title', 'title'],
  ['findings', 'description', 'description'],
  ['findings', 'reportedBy', 'reportedBy'],
  ['findings', 'reportedHow', 'reportedHow'],
  ['finding_events', 'reason', 'reason'],
  ['mitigation_versions', 'what', 'what'],
  ['mitigation_versions', 'changeNote', 'changeNote'],
  ['mitigation_versions', 'closureNote', 'closureNote'],
  ['mitigation_versions', 'cancelReason', 'cancelReason'],
  ['mitigation_versions', 'heldBy', 'heldBy'],
  ['item_decisions', 'texts', 'texts'],
  ['accepted_risks', 'reason', 'reason'],
  ['accepted_risks', 'lookAgainNote', 'lookAgainNote'],
  ['stage_reviews', 'preparedFor', 'preparedFor'],
];

/** The words of the S-18 failure lines. Free of any claim about the device. */
export const MSG_PREVIEW_SERVER = 'Preview not shown. The server had a problem. Try again.';
/**
 * Shown after no reply, a reply that is not the API's, or a 5xx. "It will not
 * issue twice" holds: Retry resends the same request id for the same body (GenerateDocumentForm `submitIssue`, `requestIdFor`), and the
 * route replays a stored id (lib/data/documents.ts `issueDocument`, `idempotentWrite`).
 */
export const MSG_ISSUE_NO_REPLY = 'We could not confirm that the document was issued. It may already be issued. Select Retry. It will not issue twice.';
export const MSG_SEAL_CHECK_FAILED = 'A seal needed here failed its check against the record, so it cannot be used. Contact MAK-AI through Help and contact.';
/** In the form's place on S-18 when the latest seal of another stage fails its check: no document of this review can be made then. */
export const otherStageSealFailed = (stage: string): string =>
  `No document can be made here for now, because the latest seal of the ${stage} stage failed its check against the record. Contact MAK-AI through Help and contact.`;
/**
 * The PDF download's failure (app/api/v1/orgs/[slug]/documents/[documentId]/pdf/route.ts). The reference is its own field beside
 * the message in the answer (lib/http/toResponse.ts), which the browser shows as it is (the PDF link is a plain link), so the
 * sentence points at it rather than holding it.
 */
export const MSG_DOCUMENT_CHECK_FAILED = 'This document no longer matches its fingerprint, so it was not opened. Write to MAK-AI and give the reference shown with this message.';
/**
 * Preview and issue: another stage's latest seal no longer matches its rows. The route answers it (500
 * integrity_failure); S-18 shows it with `OTHER_SEAL_NEXT_STEP` and no Retry (lib/documents/generate.ts), since a retry meets the
 * same seal.
 */
export const MSG_OTHER_SEAL_CHECK_FAILED = 'This document was not made because a seal of another stage failed its check against the record.';
/** What to do next after `MSG_OTHER_SEAL_CHECK_FAILED` on S-18, as `MSG_SEAL_CHECK_FAILED` says it. */
export const OTHER_SEAL_NEXT_STEP = 'Contact MAK-AI through Help and contact.';

/** One "<day> hh:mm:ss UTC" for an instant (FR-DOC-02: UTC, to the second). */
export function utcSecond(iso: string): string {
  return `${formatUtcDay(iso)} ${new Date(iso).toISOString().slice(11, 19)} UTC`;
}

/** The two phases of S-18 a failure can happen in: making the preview, or issuing. */
export type DocumentPhase = 'generating' | 'issuing';
/** A failure's first words: "Preview not shown." before anything is issued, "Not issued." while issuing. */
const failed = (phase: DocumentPhase): string => (phase === 'issuing' ? 'Not issued.' : 'Preview not shown.');
/** The opening of the refusals that may not say "Not issued.": an earlier Issue may have made the document. */
const notDone = (phase: DocumentPhase): string => (phase === 'issuing' ? 'This request to issue was refused.' : 'Preview not shown.');
/** Ends the refusals that an Issue already made can meet; a preview issues nothing. */
const maybeIssued = (phase: DocumentPhase): string => (phase === 'issuing' ? ' If you selected Issue this document before that, the document may already be issued: open this page in a new tab and look under Issued documents.' : '');

/**
 * The words of S-18 and of its S-16 slot ("Generate" is retired on this screen; a full stop, then a capital; "Owner or Admin").
 * Page titles first.
 */
export const DOCUMENTS_COPY = Object.freeze({
  titles: Object.freeze({
    documentsOf: (reviewName: string): string => `Documents of ${reviewName}`,
  }),
  page: Object.freeze({
    heading: 'Documents',
    chooseHeading: 'Choose a document',
    issuedHeading: 'Issued documents',
  }),
  form: Object.freeze({
    neverSealed: 'This review has not been sealed. Documents are made from a sealed review.',
    sealThisReview: 'Seal this review',
    legend: 'Choose a document',
    /** The stages are display names ("In-processing"); one stage keeps the singular sentence. */
    neverSealedStages: (names: readonly string[]): string => (names.length === 1
      ? `Part of this document comes from the ${names[0]} stage, which has not been sealed. Those fields will read "${NOT_RECORDED_AT_ISSUE}".`
      : `Part of this document comes from the ${names.slice(0, -1).join(', ')} and ${names[names.length - 1]} stages, which have not been sealed. Those fields will read "${NOT_RECORDED_AT_ISSUE}".`),
    sealLabel: 'Make it from seal',
    sealOption: (n: number, day: string, latest: boolean): string => `Seal ${n}, ${day}${latest ? ' (latest)' : ''}`,
    /** Beside the list of seals, for those that cannot be chosen. */
    sealsUnusable: (numbers: readonly number[]): string => numbers.length === 1
      ? `Seal ${numbers[0]} failed its check against the record, so it cannot be used. Contact MAK-AI through Help and contact.`
      : `Seals ${numbers.slice(0, -1).join(', ')} and ${numbers.at(-1)} failed their check against the record, so they cannot be used. Contact MAK-AI through Help and contact.`,
    sealOptionUnusable: (n: number, day: string): string => `Seal ${n}, ${day}: ${SEAL_CHECK_FAILED.toLowerCase()}`,
    olderSeal: (chosen: number, latest: number): string => `Seal ${latest} is newer. This document will list seal ${chosen} as its source.`,
    typedHeading: (title: string): string => `${title}: fields to type in`,
    typedNote: `Type these for this document only. They are not part of the sealed record. When you issue the document, the platform keeps what you typed and fills it in next time. If you leave a field empty, the document prints what the record or the project details hold for it, or "${NOT_RECORDED}".`,
    /** Above a box in whose field an answer prints with the groups it compared. The answer leaves out a figure of fewer than 10 cases, and nothing checks what is typed here. */
    groupsPrint: "If the team answered a question on this, the answer also prints here, with any groups it listed. Preview the document to read it, and type only what it leaves out. Do not type a figure for a group unless the group has 10 cases or more.",
    printNotRecorded: `Print "${NOT_RECORDED}"`,
    committee: 'Committee',
    reference: 'Reference',
    approvalDate: 'Date of approval',
    whyNotRequired: 'Why approval is not required',
    whoDecided: 'Who decided it is not required',
    /** With the singular at one. */
    fromRecord: (r: { fields: number; questions: number; notRecorded: number; sealNumber?: number }): string => {
      const fields = (n: number) => `${n} ${n === 1 ? 'field' : 'fields'}`;
      const from = r.questions === 0 ? fields(r.fields) : `${fields(r.fields)} from ${r.questions} ${r.questions === 1 ? 'question' : 'questions'}`;
      return `${from}\u00a0· ${fields(r.notRecorded)} with something not recorded, going by ${r.sealNumber === undefined ? 'the newest seal that can be used' : `seal ${r.sealNumber}`} and what was typed last time`;
    },
    previewButton: 'Preview document',
    retry: 'Retry',
  }),
  preview: Object.freeze({
    heading: (title: string): string => `Preview: ${title}`,
    nothingSaved: 'Nothing is saved until you select Issue this document.',
    notRecordedCount: (n: number): string => `${n} ${n === 1 ? 'field has' : 'fields have'} something not recorded.`,
    issue: 'Issue this document',
    back: 'Back to edit',
  }),
  issued: Object.freeze({
    /** M-35 with "Fingerprint" for "SHA-256". */
    status: (short: string): string => `Issued. Fingerprint ${short}.`,
    download: (size: string): string => `Download PDF (${size})`,
    another: 'Create another document',
  }),
  status: Object.freeze({
    making: 'Making the preview...',
    issuing: 'Issuing the document...',
    stillMaking: 'Still making the preview.',
    stillIssuing: 'Still issuing the document.',
  }),
  refusal: Object.freeze({
    lost: 'Preview not shown. We did not get a usable reply. Making a preview does not issue anything.',
    archived: (phase: DocumentPhase): string => `${failed(phase)} This project is archived. Owners and Admins can unarchive it.`,
    role: (phase: DocumentPhase): string => `${notDone(phase)} Your role in this organisation no longer allows this. Ask an Owner or Admin.${maybeIssued(phase)}`,
    signedOut: (phase: DocumentPhase): string => `${notDone(phase)} You are signed out. Sign in again in a new tab. If you selected Issue this document before that, open this page in the new tab and look under Issued documents: the document may already be issued. Unless you find it there, come back here and try again.`,
    other: (phase: DocumentPhase): string => `${notDone(phase)} If you selected Issue this document before that, the document may already be issued: open this page in a new tab and look under Issued documents. Unless you find it there, try again.`,
    tooMany: (phase: DocumentPhase, minutes: number): string => `${notDone(phase)} Too many attempts. Try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.${maybeIssued(phase)}`,
    /** A server field message the screen knows, after the phase's first words. */
    field: (phase: DocumentPhase, message: string): string => `${failed(phase)} ${message}`,
    /** A server field message the screen does not know: never shown. */
    unknownField: (phase: DocumentPhase): string => `${failed(phase)} Reload the page and try again.`,
  }),
  list: Object.freeze({
    empty: 'No documents issued from this review yet.',
    /** The facts of one issued document, a description list in place of a line joined with " · ". */
    facts: Object.freeze({ seal: 'From seal', issuedOn: 'Issued on', issuedBy: 'Issued by', fingerprint: 'Fingerprint', approved: 'Platform questions approved on' }),
    /** The stages stand beside the days where a document was made from questions approved on different days. */
    approvedOf: (day: string, stage: string): string => `${day} (${stage})`,
    answersChanged: 'Some answers in this document are out of date.',
    statesChanged: 'Open questions or decisions have changed since this document was made.',
    answersUnknown: 'This document cannot be compared with today\'s answers: a seal it was made from failed its check against the record.',
    olderSeal: 'Made from an older seal. A newer seal exists.',
    withdrawn: (day: string, reason: string): string => `Withdrawn on ${day}: ${reason}`,
    erased: (day: string): string => `File erased on ${day}`,
    issuedWord: 'Issued ',
    reviewLine: (title: string, sealNumber: number, day: string, short: string, withdrawn: boolean): string =>
      `${title}\u00a0· from seal ${sealNumber}\u00a0· issued ${day}\u00a0· Fingerprint ${short}\u00a0· ${withdrawn ? 'Withdrawn' : 'Issued'}`,
  }),
  actions: Object.freeze({
    copy: 'Copy as text',
    copied: 'Copied.',
    copyLost: 'Not copied. Connection lost.',
    copySignedOut: 'Not copied. You are signed out. Sign in again, then come back.',
    copyErased: "Not copied. This document's text was erased.",
    copyTooMany: 'Not copied. Too many requests. Wait a minute, then try again.',
    copyOther: 'Not copied. Reload the page and try again.',
    selectAll: 'Select all and copy',
    withdraw: 'Withdraw document',
    reasonLabel: 'Reason (required)',
    objectName: (title: string, day: string): string => `${title} issued ${day}`,
    /** M-36; `document` is the lower-case name ("data card"). */
    withdrawConsequence: (document: string): string => `Withdraw this ${document}? It will be marked Withdrawn in the list, with your reason. Withdrawing does not delete the PDF: anyone who can download it now still can.`,
    withdrawn: 'Withdrawn.',
    withdrawTaken: 'This document was already withdrawn. The reason shown is the one recorded.',
    /** The pattern of MSG_ISSUE_NO_REPLY. A Retry resends the same request id for the same reason (DocumentActions `withdrawSend`), and a document is withdrawn once (409 already_withdrawn). */
    withdrawLost: 'We could not confirm the withdrawal. The document may already be withdrawn. Select Retry. It will not withdraw twice.',
    withdrawOther: 'We could not withdraw this document just now. Copy your reason, then reload the page to see whether it is withdrawn. If it is not, try again in a minute.',
    withdrawSignedOut: 'Not withdrawn. You are signed out. Sign in again, then come back.',
    withdrawEarlier: 'Withdrawn. Your earlier request may have done it. The reason shown is the one recorded.',
    withdrawUnconfirmed: 'Not confirmed. It may already have been withdrawn. Reload the page to see. You may have to sign in again first.',
    withdrawForbidden: 'Not withdrawn. Your role in this organisation no longer allows this. Ask an Owner or Admin.',
    withdrawArchived: 'Not withdrawn. This project is archived. Owners and Admins can unarchive it.',
    retry: 'Retry',
  }),
  /** The server's field messages for a document request (lib/data/documents.ts), one copy each, so S-18 can tell a known one. */
  fieldMessages: Object.freeze({
    sealNotOfReview: 'This seal is not from this review.',
    chooseSeal: 'Choose a seal.',
    notTypeable: 'This is not a field you can type into for this document.',
    mustBeText: 'This must be text.',
    tooLong: (max: number): string => `Use at most ${max} characters.`,
    chooseEthics: 'Choose Approval granted, Submitted or Not required.',
    notOfState: 'This does not belong to the state you chose.',
    noSuchDay: 'There is no such day in the calendar. Check the date.',
    chooseDocument: 'Choose a data card, a model card or a mitigation plan.',
    /** A body that is not a JSON object. The same words as HTTP_COPY.unreadable (lib/http/copy.ts). */
    unreadable: 'The request could not be read. Reload the page and try again.',
  }),
});
