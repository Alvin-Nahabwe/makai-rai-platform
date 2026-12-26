import type { ReactElement } from 'react';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import type { FindingTier } from '@/types/content';
import '@/components/question/workspaceStyles';

/**
 * A practice's tier as a word (feedback: "What is a must have? What is optional but good to have?"): "Must-have"
 * or "Good practice", in a bordered tag. A word and a shape, never a colour (DESIGN.md: a status is a shape and a word); the
 * must-have tag is the heavier of the two so the order reads at a glance. Nothing for no tier (a gate, a team finding).
 * Server-rendered and shared by S-14, S-15 and the question page; it ships no script.
 */
export function TierWord({ tier }: { tier: FindingTier | null | undefined }): ReactElement | null {
  if (tier === null || tier === undefined) return null;
  return <span className="tier-word" data-tier={tier}>{FINDINGS_COPY.areas.tierWord[tier]}</span>;
}
