import type { SealManifest, SealCheckResult } from '../../types/seal';
import type { RuleKind } from '../findings/itemState.mjs';

export declare const SEAL_SOURCE_TABLES: readonly [
  'seals', 'stage_reviews', 'framework_versions', 'decision_versions', 'decision_evidence', 'evidence',
  'findings', 'finding_events', 'mitigation_versions', 'mitigation_evidence', 'accepted_risks', 'finding_lines',
  'item_decisions', 'project_facts', 'action_confirmations',
];
export declare const FORMAT_V1: 'makrai.seal/1';
export declare const FORMAT_V2: 'makrai.seal/2';
export declare const FORMAT_V3: 'makrai.seal/3';
/** Whether a manifest of this format carries the stage's lines, and whether it carries the parts of an answer. */
export function formatHasLines(format: SealManifest['format']): boolean;
export function formatHasParts(format: SealManifest['format']): boolean;
/** Whether a manifest of this format carries the open items of the stage and what their states rest on. */
export function formatHasItems(format: SealManifest['format']): boolean;
export type SealSourceTable = (typeof SEAL_SOURCE_TABLES)[number];
/**
 * Each row exactly as PostgreSQL `row_to_json` writes it in a session with `TimeZone` set to `UTC`
 * (timestamptz as ISO text, bytea as `\x` hex text, date `YYYY-MM-DD`).
 */
export type SealSourceRows = Readonly<Record<SealSourceTable, ReadonlyArray<Readonly<Record<string, unknown>>>>>;
/** `row_to_json` of a `tombstones` row. */
export type TombstoneRow = Readonly<Record<string, unknown>>;
/** One `SELECT row_to_json(t) AS r FROM <table> t WHERE ...` per table, `$1` the organisation id. */
export declare const SEAL_SOURCE_SQL: Readonly<Record<SealSourceTable | 'tombstones', string>>;

export type SealedIdSet = {
  decisionVersions: string[]; evidence: string[]; findings: string[]; findingEvents: string[];
  mitigationVersions: string[]; acceptedRisks: string[];
  /** Of `/3` only. `history`: the decision versions named only because a state rests on them; a seal does not show them as answers. */
  items?: string[]; history?: string[]; itemDecisions?: string[]; facts?: string[]; confirmations?: string[];
};

/** Each array sorted, no duplicates. */
export function manifestIds(m: SealManifest): SealedIdSet;
/** `sealId`: the id of the seal row the bytes and fingerprint were read from. */
export function checkSealRows(input: {
  sealId: string; manifestBytes: Uint8Array; fingerprint: string; rows: SealSourceRows; tombstones: TombstoneRow[];
}): SealCheckResult;
/** Internal: whether a seal row's stored bytes vouch for that row (fingerprint, readable manifest, its own seal id). */
export function trustedManifest(input: { sealId: string; manifestBytes: Uint8Array; fingerprint: string }):
  | { kind: 'trusted'; manifest: SealManifest }
  | { kind: 'fingerprint_mismatch' }
  | { kind: 'mismatch'; firstDifference: 'format' | 'seal.id' };

/** Internal: the seal check and the seal builder call these; other modules call only the names above. */
/**
 * `format` absent: `/1` (the frozen `/1` vectors' plans name none). A later format names itself, each question's `version` (its current
 * version's id, a withdrawal's included, or null with no decision; ignored for a gate-derived question) and its line ids.
 */
export interface ManifestPlan {
  sealId: string;
  format?: SealManifest['format'];
  questions: ReadonlyArray<{ question: string; derivedFrom: string | null; version?: string | null }>;
  lines?: ReadonlyArray<{ id: string; current: string; gate: string | null }>;
  /** Of `/3`: each open item with its question's gate version, and each answer their states rest on with the kind of question it was given to. */
  items?: ReadonlyArray<{ id: string; gate: string | null }>;
  answers?: ReadonlyArray<{ id: string; kind: RuleKind }>;
  ids: SealedIdSet;
}
/** `tombstones`: read in the same snapshot as `rows`; a field erased before sealing is sealed with its tombstone's digest. */
export function manifestFromRows(rows: SealSourceRows, plan: ManifestPlan, tombstones?: TombstoneRow[]): SealManifest;
export function planFromManifest(m: SealManifest): ManifestPlan;
