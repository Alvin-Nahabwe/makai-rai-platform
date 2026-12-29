import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DocumentType } from '@/types/record';

/** The hashed files of a content version directory, in hash order (contract, Content bundle). */
export const CONTENT_BUNDLE_FILES = [
  'assessmentAreas.json',
  'projectConfig.json',
  'questionBank.json',
  'reasonCodes.json',
  'documentHelp.json',
] as const;

const sha256Hex = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');

/**
 * SHA-256 hex of the lines `<file>:<sha256 hex of read(file)>` joined by `\n`,
 * in `CONTENT_BUNDLE_FILES` order: the 4.0.0 formula of
 * lib/framework/bundleHash.ts (removed in 0.6.0) with the bare file name as the label. Pure: it
 * reads no file, so a route can import it without putting a computed path
 * into the build trace.
 */
export function hashBundleFiles(read: (file: (typeof CONTENT_BUNDLE_FILES)[number]) => Uint8Array): string {
  const lines = CONTENT_BUNDLE_FILES.map((f) => `${f}:${sha256Hex(read(f))}`);
  return sha256Hex(Buffer.from(lines.join('\n'), 'utf8'));
}

/** The three maps in hash order. Written out, because plain Node scripts import this module and cannot resolve another of the application's. */
const FIELD_MAP_FILES: readonly DocumentType[] = ['data_card', 'model_card', 'mitigation_plan'];

/**
 * The hash of a version's own document field maps, kept beside the version in `index.json`: the lines
 * `fieldmaps/<type>.json:<sha256 hex>` in `FIELD_MAP_FILES` order. It is apart from the bundle hash because a map in
 * `CONTENT_BUNDLE_FILES` would change the hash of every published version, and saves would stop.
 */
export function hashFieldMaps(read: (type: DocumentType) => Uint8Array): string {
  return sha256Hex(Buffer.from(FIELD_MAP_FILES.map((t) => `fieldmaps/${t}.json:${sha256Hex(read(t))}`).join('\n'), 'utf8'));
}

/**
 * For scripts and tests only. No module reachable from `app/` imports this
 * one: its computed path would make Turbopack trace the whole project.
 */
export function computeVersionBundleHash(versionDir: string): string {
  return hashBundleFiles((f) => readFileSync(join(versionDir, f)));
}
