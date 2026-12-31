import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DOCUMENT_TYPES, type DocumentType, type Stage } from '@/types/record';
import type { FieldMap, FieldMapEntry, FieldSource, StageShow } from '@/types/documents';
import type { ContentSemver, LoadedContent } from '@/types/content';
import { hashFieldMaps } from '@/lib/content/fieldMapHash';
import { usesTypedFindings } from '@/lib/content/typedFindings';
import { loadContent, ownFieldMaps, runningContent } from '@/lib/content/loader';
import { readFieldMapBytes } from '@/lib/content/root';
import { PROJECT_FIELDS } from './copy';

const KINDS: readonly string[] = ['record', 'record_option', 'record_part', 'findings', 'mitigations', 'accepted_risks', 'project', 'typed', 'meta', 'mapping', 'stage', 'results'];
const SHOWS: Readonly<Record<StageShow, true>> = {
  facts: true, numbers: true, open: true, due: true, accepted: true, exceptions: true, not_examining: true, limits: true, to_confirm: true, later: true, closed: true, unanswered: true, not_applicable: true, card: true,
};

/**
 * The field maps of the three documents (FR-DOC-01, FR-DOC-02; SRS 10.3). `data/fieldmaps/<type>.json` holds the maps of every
 * content version before 5.4.0, read by a literal path under `process.cwd()` (so the image traces it); a later version has its own
 * beside its content. Each is checked against its own version, so a map that names a question that version lacks fails loudly.
 */

const fail = (fieldId: string, why: string): never => {
  throw new Error(`field map ${fieldId}: ${why}`);
};

type Kind = FieldSource['kind'];
/** The keys of every form of a source kind, `kind` included. */
type KeysOf<K extends Kind, S = Extract<FieldSource, { kind: K }>> = S extends unknown ? keyof S : never;

/** The keys each source kind may have, and a field. Typed from `FieldSource` and `FieldMapEntry`: a missing or extra key here does not compile. */
const SOURCE_KEYS: { readonly [K in Kind]: Readonly<Record<KeysOf<K>, true>> } = {
  record: { kind: true, questionId: true, parts: true },
  record_option: { kind: true, questionId: true, option: true, status: true },
  record_part: { kind: true, questionId: true, part: true },
  findings: { kind: true, stage: true, filter: true, areas: true, preface: true, noneText: true },
  mitigations: { kind: true, stage: true, filter: true },
  accepted_risks: { kind: true, stage: true },
  project: { kind: true, field: true, label: true },
  typed: { kind: true, structured: true },
  meta: { kind: true, item: true },
  mapping: { kind: true },
  stage: { kind: true, stage: true, show: true },
  results: { kind: true, questionIds: true, preface: true },
};
/** What the two lists that take a filter know. An unknown one would list every finding, so it is refused. */
const FILTERS: { readonly [K in 'findings' | 'mitigations']: Readonly<Record<Extract<FieldSource, { kind: K }>['filter'], true>> } = {
  findings: { all: true, open: true, open_and_closed: true, closed_by_mitigation: true, counts: true },
  mitigations: { current: true, done: true, counts: true },
};
const MAP_KEYS: Readonly<Record<keyof FieldMap, true>> = { documentType: true, homeStage: true, templateVersion: true, fields: true };
const ENTRY_KEYS: Readonly<Record<keyof FieldMapEntry, true>> = { fieldId: true, label: true, section: true, sources: true, typedAddition: true };

const unknownKey = (value: object, allowed: object): string | undefined => Object.keys(value).find((key) => !Object.hasOwn(allowed, key));
/** Refuses a key the type does not have: a misspelt optional key would otherwise be ignored, and the document print without it. */
function checkKeys(fieldId: string, what: string, value: object, allowed: object): void {
  const unknown = unknownKey(value, allowed);
  if (unknown !== undefined) fail(fieldId, `a ${what} has no key "${unknown}"`);
}

/** The sentences a findings source may carry (`FieldSource`): only on a source that lists findings, and never empty. `checkKeys` refuses them on other kinds. */
function checkFindingsText(entry: FieldMapEntry, s: FieldSource): void {
  if (s.kind !== 'findings') return;
  for (const key of ['preface', 'noneText'] as const) {
    if (!Object.hasOwn(s, key)) continue;
    if (s.filter === 'counts') return fail(entry.fieldId, `${key} is not for a findings source that prints counts`);
    const value: unknown = s[key];
    if (typeof value !== 'string' || value.trim() === '') return fail(entry.fieldId, `${key} must be a non-empty string`);
  }
}

function checkSource(entry: FieldMapEntry, s: FieldSource, content: LoadedContent): void {
  if (!KINDS.includes(s.kind)) return fail(entry.fieldId, `source kind "${String(s.kind)}" is not one the generators know`);
  checkKeys(entry.fieldId, `${s.kind} source`, s, SOURCE_KEYS[s.kind]);
  if ((s.kind === 'findings' || s.kind === 'mitigations') && !Object.hasOwn(FILTERS[s.kind], String(s.filter))) return fail(entry.fieldId, `a ${s.kind} source cannot filter by "${String(s.filter)}"`);
  checkFindingsText(entry, s);
  if (s.kind === 'project' && !PROJECT_FIELDS.includes(s.field)) return fail(entry.fieldId, `project field "${s.field}" is not a project column`);
  if (s.kind === 'project' && Object.hasOwn(s, 'label') && (typeof s.label !== 'string' || s.label.trim() === '')) return fail(entry.fieldId, 'label must be a non-empty string');
  if (s.kind === 'typed' && s.structured !== undefined && s.structured !== 'ethics_approval') return fail(entry.fieldId, `typed structure "${String(s.structured)}" is not known`);
  if (s.kind === 'stage') {
    if (!Object.hasOwn(SHOWS, s.show)) fail(entry.fieldId, `a stage source cannot show "${String(s.show)}"`);
    if (!usesTypedFindings(content)) fail(entry.fieldId, `a stage source needs questions that stand on the list one by one, and those of content ${content.semver} do not`);
  }
  if (s.kind === 'results') {
    if (!Array.isArray(s.questionIds) || s.questionIds.length === 0) fail(entry.fieldId, 'a results source names no question');
    if (Object.hasOwn(s, 'preface') && (typeof s.preface !== 'string' || s.preface.trim() === '')) fail(entry.fieldId, 'preface must be a non-empty string');
    for (const id of s.questionIds) {
      const asked = content.questions.get(id);
      if (asked === undefined) fail(entry.fieldId, `question ${id} is not in content ${content.semver}`);
      else if (!asked.answerParts?.some((p) => p.id === 'result')) fail(entry.fieldId, `question ${id} asks for no result`);
    }
    return;
  }
  if (s.kind !== 'record' && s.kind !== 'record_option' && s.kind !== 'record_part') return;
  const q = content.questions.get(s.questionId);
  if (q === undefined) return fail(entry.fieldId, `question ${s.questionId} is not in content ${content.semver}`);
  if (s.kind === 'record_part') {
    const part: string = s.part;
    if (part === 'missing') fail(entry.fieldId, 'part missing prints beside its result only, never by itself');
    if (!q.answerParts?.some((p) => p.id === part) && !q.heldParts?.some((p) => p.part === part && p.sentence !== undefined)) fail(entry.fieldId, `question ${s.questionId} has no part "${part}"`);
    return;
  }
  if (s.kind === 'record_option') {
    if (Object.hasOwn(s, 'status') && s.status !== true) fail(entry.fieldId, 'status must be true on a record_option source, or absent');
    if (!q.options?.includes(s.option)) fail(entry.fieldId, `question ${s.questionId} has no option "${s.option}"`);
    return;
  }
  if (s.parts.includes('scope') && q.type !== 'gate') fail(entry.fieldId, `part scope is only for a gate question, ${s.questionId} is a ${q.type}`);
  if (s.parts.includes('options') && q.type !== 'checklist') fail(entry.fieldId, `part options is only for a checklist question, ${s.questionId} is a ${q.type}`);
}

/** The field that prints a question's answer: the first that names it. A part of an answer by itself does not count. */
export const answerField = (map: Pick<FieldMap, 'fields'>, questionId: string): string | null =>
  map.fields.find((e) => e.sources.some((s) => (s.kind === 'record' || s.kind === 'record_option') && s.questionId === questionId))?.fieldId ?? null;

/** Validates a parsed map file against `content`; returns it typed. Throws an Error naming the field and the cause. */
export function parseFieldMap(json: unknown, content: LoadedContent): FieldMap {
  const map = json as FieldMap;
  if (typeof map !== 'object' || map === null || !Array.isArray(map.fields)) throw new Error('field map: not a map file');
  const unknown = unknownKey(map, MAP_KEYS);
  if (unknown !== undefined) throw new Error(`field map: a map has no key "${unknown}"`);
  for (const entry of map.fields) {
    checkKeys(entry.fieldId, 'field', entry, ENTRY_KEYS);
    for (const s of entry.sources) checkSource(entry, s, content);
  }
  // A list of results points to the field with the rest of each answer, so that field has to exist.
  for (const entry of map.fields) for (const s of entry.sources) {
    if (s.kind === 'results') for (const id of s.questionIds) if (answerField(map, id) === null) fail(entry.fieldId, `question ${id} is in the results, and no field prints its answer`);
  }
  return map;
}

/** The parsed file of a document type, checked against the content of the version it belongs to. */
export function fieldMapFrom(type: DocumentType, bytes: Uint8Array, content: LoadedContent): FieldMap {
  const map = parseFieldMap(JSON.parse(Buffer.from(bytes).toString('utf8')), content);
  if (map.documentType !== type) throw new Error(`field map ${type}: the file says ${map.documentType}`);
  return map;
}

/** The stage that a document is about: a plan's is that of its review, the data card's is pre-processing, the model card's in-processing. */
export const ownStageOf = (type: DocumentType, reviewStage: Stage): Stage => (type === 'data_card' ? 'pre-processing' : type === 'model_card' ? 'in-processing' : reviewStage);

/** The stages that a document prints something from, its own included. */
export function stagesRead(type: DocumentType, reviewStage: Stage, map: Pick<FieldMap, 'fields'>, stageOf: (questionId: string) => Stage | undefined): ReadonlySet<Stage> {
  const of = (s: FieldSource): Array<Stage | undefined> => {
    if ('stage' in s) return [s.stage === 'review' ? reviewStage : s.stage];
    return ('questionIds' in s ? s.questionIds : 'questionId' in s ? [s.questionId] : []).map(stageOf);
  };
  return new Set([ownStageOf(type, reviewStage), ...map.fields.flatMap((e) => e.sources.flatMap(of)).filter((x) => x !== undefined)]);
}

/**
 * The seal whose version of the questions gives a document its layout, and the words of the questions that the layout names: that of the
 * document's own stage, so that a card cannot leave out what a newer version records there. The chosen seal's where that stage has none, and
 * between two versions that share the frozen layout. `at` finds the seal of a stage. `semverOf`:
 * undefined for a snapshot built by hand that names no version, which reads as one that shares the frozen layout.
 */
export function layoutSeal<T>(type: DocumentType, reviewStage: Stage, chosen: T, at: (stage: Stage) => T | null | undefined, semverOf: (seal: T) => ContentSemver | undefined): T {
  const own = at(ownStageOf(type, reviewStage)) ?? chosen;
  const frozen = (seal: T): boolean => { const v = semverOf(seal); return v === undefined || ownFieldMaps(v) === null; };
  return frozen(own) && frozen(chosen) ? chosen : own;
}

/**
 * The map that a document type has in one content version: the version's own where `index.json` names it, else the frozen one, which
 * every version before 5.4.0 shares. A document takes the version of a seal (`layoutSeal`), so that a new map never changes what an
 * earlier seal prints. A version's own maps must match their hash, all three together, so one that is changed after its release is refused.
 */
export function loadFieldMapOf(type: DocumentType, semver: ContentSemver): FieldMap {
  const content = loadContent(semver);
  const own = ownFieldMaps(semver);
  if (own === null) return fieldMapFrom(type, readFileSync(join(process.cwd(), 'data', 'fieldmaps', `${type}.json`)), content);
  const bytes = new Map(DOCUMENT_TYPES.map((t) => [t, readFieldMapBytes(semver, t)]));
  if (own.hash !== null && hashFieldMaps((t) => bytes.get(t) as Buffer) !== own.hash) {
    throw new Error(`field maps of content ${semver}: the files do not match the hash in index.json`);
  }
  return fieldMapFrom(type, bytes.get(type) as Buffer, content);
}

/** `content` with the field maps that `read` gives, each checked against it. */
export function withFieldMaps(content: LoadedContent, read: (type: DocumentType) => Uint8Array): LoadedContent {
  return { ...content, fieldMaps: Object.fromEntries(DOCUMENT_TYPES.map((t) => [t, fieldMapFrom(t, read(t), content)])) as Record<DocumentType, FieldMap> };
}

/** A listed version with its own field maps, where it has them: what the signing tool and its sheets read. */
export function contentWithFieldMaps(semver: ContentSemver): LoadedContent {
  const content = loadContent(semver);
  return ownFieldMaps(semver) === null ? content : withFieldMaps(content, (t) => readFieldMapBytes(semver, t));
}

/** The running content's map, for what has no seal: the working report and the question page. A document takes `loadFieldMapOf`. */
export function loadFieldMap(type: DocumentType): FieldMap {
  return loadFieldMapOf(type, runningContent().semver);
}
