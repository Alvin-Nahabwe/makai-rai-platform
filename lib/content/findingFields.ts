import type { FindingTier, LoadedContent } from '@/types/content';

/**
 * The fields the findings release adds to a non-gate question (content 5.3.0, design section 5): `primaryArea`, `tier`,
 * `gapSentence` and, optionally, `noControlCovers`. One place for what the content check, the sign-off payload and the
 * screens share.
 */

/** The two tiers a question may carry (F3). */
export const FINDING_TIERS: readonly FindingTier[] = ['must-have', 'good-practice'];
/** A gap sentence is one sentence of at most this many words (F5). */
export const GAP_SENTENCE_MAX_WORDS = 15;

/**
 * The most lines one area finding can hold that closing by decision (POST .../findings/[findingId]/close-by-decision)
 * can name. An area finding holds at most one line per question whose primary area it is, so the content check
 * (lib/content/validate.ts `checkAreaLineCap`) refuses an area that is the primary area of more non-gate questions;
 * lib/findings/validate.ts caps `lines` with this same constant.
 */
export const AREA_LINES_MAX = 66;

/**
 * Whether a content version raises findings by risk area: its non-gate questions carry `primaryArea`. The content
 * check makes this all-or-nothing and requires it from 5.3.0, so any one question carrying it means all do. A gate never carries it.
 */
export function usesAreaFindings(content: LoadedContent): boolean {
  for (const q of content.questions.values()) if (q.type !== 'gate' && q.primaryArea !== undefined) return true;
  return false;
}
