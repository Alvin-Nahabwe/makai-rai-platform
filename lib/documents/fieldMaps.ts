import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DocumentType } from '@/types/record';
import type { FieldMap, FieldMapEntry, FieldSource } from '@/types/documents';
import type { LoadedContent } from '@/types/content';
import { runningContent } from '@/lib/content/loader';
import { PROJECT_FIELDS } from './copy';

const KINDS: readonly string[] = ['record', 'record_option', 'findings', 'mitigations', 'accepted_risks', 'project', 'typed', 'meta', 'mapping'];

/**
 * The field maps of the three documents (FR-DOC-01, FR-DOC-02; SRS 10.3). The files are `data/fieldmaps/<type>.json`;
 * this module reads one by a literal path under `process.cwd()` (so the image traces it) and
 * checks it against the running content, so a map that names a question the content lacks fails loudly.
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
  findings: { kind: true, stage: true, filter: true, areas: true, preface: true, noneText: true },
  mitigations: { kind: true, stage: true, filter: true },
  accepted_risks: { kind: true, stage: true },
  project: { kind: true, field: true },
  typed: { kind: true, structured: true },
  meta: { kind: true, item: true },
  mapping: { kind: true },
};
const ENTRY_KEYS: Readonly<Record<keyof FieldMapEntry, true>> = { fieldId: true, label: true, section: true, sources: true, typedAddition: true };

/** Refuses a key the type does not have: a misspelt optional key would otherwise be ignored, and the document print without it. */
function checkKeys(fieldId: string, what: string, value: object, allowed: object): void {
  const unknown = Object.keys(value).find((key) => !Object.hasOwn(allowed, key));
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
  checkFindingsText(entry, s);
  if (s.kind === 'project' && !PROJECT_FIELDS.includes(s.field)) return fail(entry.fieldId, `project field "${s.field}" is not a project column`);
  if (s.kind === 'typed' && s.structured !== undefined && s.structured !== 'ethics_approval') return fail(entry.fieldId, `typed structure "${String(s.structured)}" is not known`);
  if (s.kind !== 'record' && s.kind !== 'record_option') return;
  const q = content.questions.get(s.questionId);
  if (q === undefined) return fail(entry.fieldId, `question ${s.questionId} is not in content ${content.semver}`);
  if (s.kind === 'record_option') {
    if (Object.hasOwn(s, 'status') && s.status !== true) fail(entry.fieldId, 'status must be true on a record_option source, or absent');
    if (!q.options?.includes(s.option)) fail(entry.fieldId, `question ${s.questionId} has no option "${s.option}"`);
    return;
  }
  if (s.parts.includes('scope') && q.type !== 'gate') fail(entry.fieldId, `part scope is only for a gate question, ${s.questionId} is a ${q.type}`);
  if (s.parts.includes('options') && q.type !== 'checklist') fail(entry.fieldId, `part options is only for a checklist question, ${s.questionId} is a ${q.type}`);
}

/** Validates a parsed map file against `content`; returns it typed. Throws an Error naming the field and the cause. */
export function parseFieldMap(json: unknown, content: LoadedContent): FieldMap {
  const map = json as FieldMap;
  if (typeof map !== 'object' || map === null || !Array.isArray(map.fields)) throw new Error('field map: not a map file');
  for (const entry of map.fields) {
    checkKeys(entry.fieldId, 'field', entry, ENTRY_KEYS);
    for (const s of entry.sources) checkSource(entry, s, content);
  }
  return map;
}

/** The committed map of a document type, checked against the running content version. */
export function loadFieldMap(type: DocumentType): FieldMap {
  const json: unknown = JSON.parse(readFileSync(join(process.cwd(), 'data', 'fieldmaps', `${type}.json`), 'utf8'));
  const map = parseFieldMap(json, runningContent());
  if (map.documentType !== type) throw new Error(`field map ${type}: the file says ${map.documentType}`);
  return map;
}
