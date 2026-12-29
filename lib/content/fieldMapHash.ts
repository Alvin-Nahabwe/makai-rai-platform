import { createHash } from 'node:crypto';

/** The three maps in hash order. Written out, because plain Node scripts import this module and cannot resolve another of the application's. */
const FIELD_MAP_FILES = ['data_card', 'model_card', 'mitigation_plan'] as const;

const sha256Hex = (bytes: Uint8Array | string): string => createHash('sha256').update(bytes).digest('hex');

/**
 * The hash of a version's own document field maps, kept beside the version in `index.json`: the lines
 * `fieldmaps/<type>.json:<sha256 hex>` in `FIELD_MAP_FILES` order. It is apart from the bundle hash (`./bundleHash`) because a map
 * in `CONTENT_BUNDLE_FILES` would change the hash of every published version, and saves would stop. Pure: it reads no file.
 */
export function hashFieldMaps(read: (type: (typeof FIELD_MAP_FILES)[number]) => Uint8Array): string {
  return sha256Hex(FIELD_MAP_FILES.map((t) => `fieldmaps/${t}.json:${sha256Hex(read(t))}`).join('\n'));
}
