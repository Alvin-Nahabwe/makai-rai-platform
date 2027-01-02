import { createHash } from 'node:crypto';
import { canonicalJson } from '@/lib/integrity/canonical.mjs';
import { questionsInStage } from '@/lib/content/loader';
import { isEarlier } from '@/lib/content/semver';
import type { AnswerKey, AnswerPart, AskedOtherwise, ContentDescriptions, DocumentHelpFile, FindingTier, HeldPart, LoadedContent, ReasonCodeEntry } from '@/types/content';
import type { FieldMap } from '@/types/documents';
import { DOCUMENT_TYPES, STAGES, type DocumentType, type Stage } from '@/types/record';

/**
 * What an owner's sign-off covers, and its digest (FR-CNT-02; 10.1.0 step 4). Every version
 * has seven batches: the texts of each stage, a fourth batch of the document help lines and the reason-code list, and the
 * three question-set approvals over each stage's ids and stems. The sign-off script writes a record with
 * `signOffHash` and `signOffItems` of `signOffPayload`, and the content check (`lib/content/validate.ts`) recomputes
 * them from the current files, so the writer and the checker hash the same bytes and a text changed after its
 * sign-off leaves its batch unsigned. Two more batches are signed only by a version that needs them: the risk mapping, and
 * `other-content`, which holds each text and setting that a page or a rule reads and no other batch holds: the areas' texts, the
 * stages, the modules, the platform's description, each question's module, kind, principle, condition and options,
 * the order of the questions and of the controls, and which stages apply.
 */

export type QuestionSetBatch = `question-set:${Stage}`;
/** The first content version that has document field maps of its own; the ones before it share `data/fieldmaps/`. */
export const OWN_FIELD_MAPS_FROM = '5.4.0';

export type SignOffBatch = Stage | 'help-and-reason-codes' | QuestionSetBatch | 'risk-mapping' | 'other-content';
export type SignOffPayload =
  | {
      batch: Stage;
      questions: Array<{ id: string; text: string; expectedPractice: string; whyAsked: string; reasonPrompt?: string;
        answerLabels?: Record<AnswerKey, string>; answerPrompts?: Record<AnswerKey, string>;
        primaryArea?: string; tier?: FindingTier; gapSentence?: string; noControlCovers?: boolean;
        askedOtherwise?: AskedOtherwise[]; options?: string[]; optionsBefore?: Record<string, string[]>;
        kind?: string; source?: string; answerParts?: AnswerPart[]; heldParts?: HeldPart[];
        ruleBehind?: string; due?: string; needsUse?: boolean; findingSentences?: Record<string, string>; waived?: { label: string; prompt: string };
        evidenceExamples: string[]; helpText: string | null; example: string | null }>;
    }
  | { batch: 'help-and-reason-codes'; documentHelp: DocumentHelpFile; reasonCodes: ReasonCodeEntry[] }
  | { batch: QuestionSetBatch; questions: Array<{ id: string; text: string; practiceSameAs?: string[] }> }
  | {
      batch: 'risk-mapping';
      questions: Array<{ id: string; gaps: string[]; optionAreas: Record<string, string[]> | null; controlsNotSuggested?: string[]; controlsForProblem?: string[] }>;
      areas: Array<{ id: string; name: string; controls: Array<{ id: string; name: string; type: string; description: string;
        resources: Array<{ title: string; url: string; type: string | null }> }> }>;
    }
  | {
      batch: 'other-content';
      areas: Array<{ id: string; stage: string; principle: string; description: string; context: string | null; introduced: string | null;
        exposed: string | null; mitigated: string | null;
        references: Array<{ citation: string; doi: string | null; url: string | null; relevance: string | null }> }>;
      stages: Array<ContentDescriptions['stages'][number]>;
      modules: Array<ContentDescriptions['modules'][number]>;
      platform: string | null;
      controls: string[];
      questions: Array<{ id: string; moduleId: string; type: string; principle: string; condition: { questionId: string; value: string } | null; options: string[] | null }>;
      stageApplicability: LoadedContent['stageApplicability'];
      controlSuggestionsApproved: boolean;
      fieldMaps?: Readonly<Record<DocumentType, FieldMap>>;
    };

/** A question-set batch's payload: the one type the sign-off and the rendered tables (`scripts/content/render-tables.ts`) both build. */
export type QuestionSetPayload = Extract<SignOffPayload, { batch: QuestionSetBatch }>;

const QUESTION_SET = 'question-set:';

/**
 * The seven batches, in this order: the three stages' texts, the help lines with the reason codes, and the three
 * question-set approvals. The content check requires a sign-off of each; the sign-off script signs them.
 */
export const SIGN_OFF_BATCHES: readonly SignOffBatch[] = [...STAGES, 'help-and-reason-codes', ...STAGES.map((s) => `${QUESTION_SET}${s}` as const)];
/**
 * Batches that only a version with the control switch on (`controlSuggestionsApproved`) or with area findings needs signed: the owner's
 * sign-off of the question -> risk area -> control mapping (G6, docs/content/mapping-5.2.0/). Kept apart from `SIGN_OFF_BATCHES` so a version
 * without either is complete with the seven; the requirement lives in `validateContentVersion`. `other-content` is needed
 * from the version that `signsOtherContent` (lib/content/validate.ts) names on, so the versions before it stay complete.
 */
export const CONDITIONAL_SIGN_OFF_BATCHES: readonly SignOffBatch[] = ['risk-mapping', 'other-content'];
/** A copy of a list of texts; anything else throws, because a spread of a string would sign its characters. */
function strings<T extends string>(v: readonly T[], problem: string): T[] {
  if (!Array.isArray(v) || !v.every((x) => typeof x === 'string')) throw new Error(`signOffPayload: ${problem}`);
  return [...v] as T[];
}
function signedChanges(id: string, v: readonly AskedOtherwise[]): AskedOtherwise[] {
  const problem = `question ${id} askedOtherwise is not a list of entries`;
  if (!Array.isArray(v)) throw new Error(`signOffPayload: ${problem}`);
  return (v as readonly AskedOtherwise[]).map((e) => ({
    in: strings(e?.in, problem), ...(e.answers !== undefined && { answers: strings(e.answers, problem) }), changed: strings(e.changed, problem),
  }));
}
function signedNames(id: string, v: Readonly<Record<string, readonly string[]>>): Record<string, string[]> {
  const problem = `question ${id} optionsBefore is not a map of options to names`;
  if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new Error(`signOffPayload: ${problem}`);
  return Object.fromEntries(Object.entries(v).map(([option, names]) => [option, strings(names, problem)]));
}
/** A copy of a list of objects, whole: the content check refuses a field it does not know, so nothing is signed unseen and nothing is left out. */
function signedObjects<T extends object>(v: readonly T[], problem: string): T[] {
  if (!Array.isArray(v) || !v.every((x) => typeof x === 'object' && x !== null && !Array.isArray(x))) throw new Error(`signOffPayload: ${problem}`);
  return structuredClone(v) as T[];
}
/** A copy of a map of texts. A spread of a string would be signed as its letters. */
function signedTexts(v: unknown, problem: string): Record<string, string> {
  if (typeof v !== 'object' || v === null || Array.isArray(v) || !Object.values(v).every((x) => typeof x === 'string')) throw new Error(`signOffPayload: ${problem}`);
  return { ...(v as Record<string, string>) };
}
const isStage = (v: string): v is Stage => (STAGES as readonly string[]).includes(v);

/**
 * The texts one batch covers, from loaded content: a stage's questions in `questionsInStage` order with their four
 * texts and the help text and example (`null` when absent, because `canonicalJson` refuses `undefined`); the help
 * lines in `DOCUMENT_TYPES` order and the reason codes in file order; or a stage's ids and stems. Every field is copied
 * by name, so the payload holds exactly the typed fields, with one exception: `answerParts` and `heldParts` are copied whole
 * (each part's label, hint, readingLabel, `besideForm` and choices, each choice's label, sentence, help and meaning, each held part's sentence),
 * because the content check refuses a field it does not know there. Throws for a batch name that is none of these.
 */
export function signOffPayload(c: LoadedContent, batch: SignOffBatch): SignOffPayload {
  if (batch === 'help-and-reason-codes') {
    const documentHelp = Object.fromEntries(DOCUMENT_TYPES.map((t) => [t, c.documentHelp[t]])) as DocumentHelpFile;
    const reasonCodes = c.reasonCodes.map(({ code, status, label, useWhen, reasonMustSay }) => ({ code, status, label, useWhen, reasonMustSay }));
    return { batch, documentHelp, reasonCodes };
  }
  if (batch === 'risk-mapping') {
    // No version string anywhere in this payload, so the same mapping hashes the same under any semver. Option entries are
    // normalised to area ids (as `areaOfEntry` in suggestions.ts); a map's key order does not matter to `canonicalJson`.
    return {
      batch,
      questions: [...c.questions.values()].map((q) => ({
        id: q.id,
        ...(q.controlsNotSuggested !== undefined && { controlsNotSuggested: strings(q.controlsNotSuggested, `question ${q.id} controlsNotSuggested is not a list of control ids`) }),
        ...(q.controlsForProblem !== undefined && { controlsForProblem: strings(q.controlsForProblem, `question ${q.id} controlsForProblem is not a list of control ids`) }),
        gaps: [...q.gaps],
        optionAreas: q.optionGapMap === undefined ? null
          : Object.fromEntries(Object.entries(q.optionGapMap).map(([o, es]) => [o, es.map((e) => (typeof e === 'string' ? e : e.area))])),
      })),
      // Each area's controls with every field the question page and the report show, so a control's text changed after the
      // sign-off leaves this batch unsigned.
      areas: [...c.areas.values()].map((a) => ({
        // The name the control card shows under "Also helps with" is signed too, so a renamed area leaves this batch unsigned.
        id: a.id, name: a.name,
        controls: (a.controls ?? []).map((id) => {
          const k = c.controls.get(id);
          if (k === undefined) throw new Error(`signOffPayload: area ${a.id} lists control ${id}, which the content does not define`);
          return {
            id: k.id, name: k.name, type: k.type, description: k.description,
            resources: (k.resources ?? []).map((r) => ({ title: r.title, url: r.url, type: r.type ?? null })),
          };
        }),
      })),
    };
  }
  if (batch === 'other-content') {
    if (c.fieldMaps === undefined && !isEarlier(c.semver, OWN_FIELD_MAPS_FROM)) throw new Error(`signOffPayload: content ${c.semver} is without its field maps, which this signature covers`);
    if (c.descriptions === undefined) throw new Error('signOffPayload: the content holds no descriptions of its stages and modules');
    const { platform, stages, modules } = c.descriptions;
    return {
      batch, platform,
      // An area's name and controls are in `risk-mapping`; every other field is here.
      areas: [...c.areas.values()].map((a) => ({
        id: a.id, stage: a.stage, principle: a.principle, description: a.description, context: a.context ?? null, introduced: a.introduced ?? null,
        exposed: a.exposed ?? null, mitigated: a.mitigated ?? null,
        references: (a.references ?? []).map((r) => ({ citation: r.citation, doi: r.doi ?? null, url: r.url ?? null, relevance: r.relevance ?? null })),
      })),
      stages: stages.map(({ stage, label, description }) => ({ stage, label, description })),
      modules: modules.map(({ id, title, description, momentsOfBias }) => ({ id, title, description, momentsOfBias })),
      // The texts of the controls are in `risk-mapping`; the controls page lists them in this order.
      controls: [...c.controls.keys()],
      questions: [...c.questions.values()].map((q) => ({
        id: q.id, moduleId: q.moduleId, type: q.type, principle: q.principle,
        condition: q.condition === undefined ? null : { questionId: q.condition.questionId, value: q.condition.value },
        options: q.options === undefined ? null : [...q.options],
      })),
      stageApplicability: c.stageApplicability, controlSuggestionsApproved: c.controlSuggestionsApproved,
      // What each document prints, under which label and in which order.
      ...(c.fieldMaps !== undefined && { fieldMaps: c.fieldMaps }),
    };
  }
  if (isStage(batch)) {
    return {
      batch,
      questions: questionsInStage(c, batch).map((q) => {
        // The loader does not check this field's shape; a spread of a string or a missing field would sign the wrong thing or throw unnamed.
        if (!Array.isArray(q.evidenceExamples)) throw new Error(`signOffPayload: question ${q.id} evidenceExamples is not a list`);
        // The same for the per-question wording maps; a spread of a string would sign {0: "Y", ...} as approved.
        for (const f of ['answerLabels', 'answerPrompts'] as const) {
          if (q[f] !== undefined && !isAnswerMap(q[f])) throw new Error(`signOffPayload: question ${q.id} ${f} is not a map of the four answers to text`);
        }
        return {
          id: q.id, text: q.text, expectedPractice: q.expectedPractice, whyAsked: q.whyAsked,
          // An optional key is copied only when the question has it (canonicalJson refuses undefined), so 5.0.0 and 5.1.0 hash as committed.
          ...(q.reasonPrompt !== undefined && { reasonPrompt: q.reasonPrompt }),
          ...(q.answerLabels !== undefined && { answerLabels: { ...q.answerLabels } }),
          ...(q.answerPrompts !== undefined && { answerPrompts: { ...q.answerPrompts } }),
          // Findings release: the same pattern, so 5.0.0 to 5.2.1 hash as committed; a bank that carries a field hashes it as it is.
          ...(q.primaryArea !== undefined && { primaryArea: q.primaryArea }),
          ...(q.tier !== undefined && { tier: q.tier }),
          ...(q.gapSentence !== undefined && { gapSentence: q.gapSentence }),
          ...(q.noControlCovers !== undefined && { noControlCovers: q.noControlCovers }),
          ...(q.askedOtherwise !== undefined && { askedOtherwise: signedChanges(q.id, q.askedOtherwise) }),
          // The options are signed only beside their earlier names, which mean nothing without them.
          ...(q.optionsBefore !== undefined && { options: [...(q.options ?? [])], optionsBefore: signedNames(q.id, q.optionsBefore) }),
          ...(q.kind !== undefined && { kind: q.kind }),
          ...(q.source !== undefined && { source: q.source }),
          ...(q.answerParts !== undefined && { answerParts: signedObjects(q.answerParts, `question ${q.id} answerParts is not a list of parts`) }),
          ...(q.heldParts !== undefined && { heldParts: signedObjects(q.heldParts, `question ${q.id} heldParts is not a list of parts`) }),
          ...(q.ruleBehind !== undefined && { ruleBehind: q.ruleBehind }),
          ...(q.due !== undefined && { due: q.due }),
          ...(q.needsUse !== undefined && { needsUse: q.needsUse }),
          ...(q.findingSentences !== undefined && { findingSentences: signedTexts(q.findingSentences, `question ${q.id} findingSentences is not a map of texts`) }),
          ...(q.waived !== undefined && { waived: signedTexts(q.waived, `question ${q.id} waived is not a map of texts`) as { label: string; prompt: string } }),
          evidenceExamples: [...q.evidenceExamples], helpText: q.helpText ?? null, example: q.example ?? null,
        };
      }),
    };
  }
  const stage = batch.startsWith(QUESTION_SET) ? batch.slice(QUESTION_SET.length) : '';
  if (!isStage(stage)) throw new Error(`signOffPayload: unknown batch ${JSON.stringify(String(batch))}`);
  return { batch: `${QUESTION_SET}${stage}`, questions: questionsInStage(c, stage).map((q) => {
    // A string would spread into its characters and be signed as a list of one-letter versions.
    if (q.practiceSameAs !== undefined && !(Array.isArray(q.practiceSameAs) && q.practiceSameAs.every((v) => typeof v === 'string'))) {
      throw new Error(`signOffPayload: question ${q.id} practiceSameAs is not a list of content versions`);
    }
    return { id: q.id, text: q.text, ...(q.practiceSameAs !== undefined && { practiceSameAs: [...q.practiceSameAs] }) };
  }) };
}

/**
 * True for a plain object whose values are all text: what can be copied into the payload as it stands. Which keys it has (the
 * four stored answers, no others) is the content check's rule (`checkWordingFields`), which names the missing or extra key.
 */
function isAnswerMap(v: unknown): boolean {
  return typeof v === 'object' && v !== null && !Array.isArray(v) && Object.values(v).every((t) => typeof t === 'string');
}

/** Lowercase hex SHA-256 of the UTF-8 bytes of `canonicalJson(p)`. */
export function signOffHash(p: SignOffPayload): string {
  return createHash('sha256').update(Buffer.from(canonicalJson(p), 'utf8')).digest('hex');
}

/** What a record lists as covered: the question ids, or `documentHelp:<type>` in `DOCUMENT_TYPES` order then `reasonCode:<code>`. */
export function signOffItems(p: SignOffPayload): string[] {
  if (p.batch === 'help-and-reason-codes') {
    const help = p as Extract<SignOffPayload, { batch: 'help-and-reason-codes' }>;
    return [...DOCUMENT_TYPES.map((t) => `documentHelp:${t}`), ...help.reasonCodes.map((r) => `reasonCode:${r.code}`)];
  }
  if (p.batch === 'risk-mapping') return [...p.questions.map((q) => q.id), ...p.areas.map((a) => `area:${a.id}`)];
  if (p.batch === 'other-content') return [...p.areas.map((a) => `area:${a.id}`), ...p.stages.map((s) => `stage:${s.stage}`), ...p.modules.map((m) => `module:${m.id}`),
    ...p.questions.map((q) => `question:${q.id}`), 'platform', 'settings'];
  return (p as Exclude<SignOffPayload, { batch: 'help-and-reason-codes' | 'risk-mapping' | 'other-content' }>).questions.map((q) => q.id);
}
