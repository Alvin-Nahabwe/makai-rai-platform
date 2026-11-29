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
 * Whether a content version raises findings by risk area: its non-gate questions carry `primaryArea` (ruling PR-1). The content
 * check makes this all-or-nothing and requires it from 5.3.0, so any one question carrying it means all do. A gate never carries it.
 */
export function usesAreaFindings(content: LoadedContent): boolean {
  for (const q of content.questions.values()) if (q.type !== 'gate' && q.primaryArea !== undefined) return true;
  return false;
}
