import { canonicalJson } from '@/lib/integrity/canonical.mjs';
import type { PartTexts } from '@/types/record';

/**
 * The filled texts as the one JSON text that is stored, sealed by its fingerprint and erased; null when none was filled. Each text is
 * in NFC before the JSON is made, and the JSON itself is never normalised: NFC would join the letter of an escape with a mark after it.
 * In a file of its own, so the page's script does not carry it.
 */
export function partTextsJson(t: PartTexts): string | null {
  return Object.keys(t).length === 0 ? null : canonicalJson(t);
}
