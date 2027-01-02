import type { StageCounts, StageReviewView } from '@/types/api';
import { STAGES, type Stage } from '@/types/record';
import type { DefinedTallyKind } from '@/components/ui/RouteRow';
import type { Tally } from '@/lib/ui/marks';

/**
 * Where S-10 first uses each defined term (a term is explained where it is first met, as in
 * lib/vocabulary/firstUse.ts), so its definition shows there and nowhere else on the page. Pure: it reads the same counts
 * and reviews the page renders, in the page's order (the stages in order, and in each stage its stops in order), and
 * names the one place each term's words first appear. The stage names are each defined under their own heading, always.
 * When a stop's words change in components/project/StageLine.tsx, this is the function to update.
 */
export type FirstUses = {
  /** The stage whose open-findings line in Still open is the first sentence that says "finding" (a review's line no longer does). */
  finding: { stage: Stage } | null;
  /** The first line of "Still open" that says "mitigation": the findings line's bracket, the Overdue line, or "No overdue mitigations". */
  mitigation: { stage: Stage; at: 'bracket' | 'overdue' | 'noOverdue' } | null;
  /** The stage whose "accepted risks, documents issued" line comes first. */
  acceptedRisk: Stage | null;
  /** "No stage review yet." or "Open a stage review" in a stage's Reviews stop, else the share line after the stages. */
  stageReview: { stage: Stage; at: 'empty' | 'open' } | 'share';
  /** A damaged seal's sentence ("Something in this seal has changed..."), else the share line ("seal a stage review"). */
  seal: { reviewId: string } | 'share';
  /**
   * For each status word the vocabulary defines, the stage whose "Recorded so far" tally first shows it (a count above
   * zero); absent when no tally shows it. The tally is the route's, as StageLine passes it to RouteRow.
   */
  statusWords: Partial<Record<DefinedTallyKind, Stage>>;
  /**
   * The review whose "nothing left" sentence under "Before sealing" is shown first, when it is the page's first use of
   * "Done" or of "mitigation": which of the two it defines. Absent when both were met before it, or no line shows it.
   */
  nothingLeft?: { reviewId: string; done: boolean; mitigation: boolean };
};

/** The defined status words, in the tally's order, each with the first of the words that its definition covers: "does not apply" has one, for two grounds. */
const STATUS_WORDS: Readonly<Record<DefinedTallyKind, DefinedTallyKind>> = {
  done: 'done', partly: 'partly', not_yet: 'not_yet', not_applicable: 'not_applicable', does_not_apply: 'does_not_apply', no_use: 'does_not_apply',
};

/** Whether a stage's "Still open" holds a list (else it reads "Nothing is open in this stage."). */
export const hasOpenWork = (c: StageCounts): boolean => c.noDecision + c.openFindings + c.overdueMitigations + c.openMitigations > 0;

/** Whether a review not sealed yet has nothing to list under "Before sealing" (components/project/StageLine.tsx). */
export const nothingLeftBeforeSealing = (c: StageCounts): boolean => c.noDecision === 0 && c.doneWithoutEvidence === 0 && c.overdueMitigations === 0;

/** A review whose latest seal no longer holds together: its state line is the damaged sentence. */
export const sealDamaged = (r: StageReviewView): boolean => r.latestSeal !== null && (r.latestSealUnreadable || !r.latestSeal.bytesMatch);

export function firstUses(i: {
  counts: Readonly<Record<Stage, StageCounts>>; reviews: Readonly<Record<Stage, readonly StageReviewView[]>>; canOpenReview: boolean;
  tallies: Readonly<Record<Stage, Tally>>;
}): FirstUses {
  const out: FirstUses = { finding: null, mitigation: null, acceptedRisk: null, stageReview: 'share', seal: 'share', statusWords: {} };
  let stageReviewFound = false;
  for (const stage of STAGES) {
    const c = i.counts[stage];
    if (hasOpenWork(c)) {
      if (out.finding === null && c.openFindings > 0) out.finding = { stage };
      if (out.mitigation === null && out.nothingLeft?.mitigation !== true) {
        out.mitigation = c.openFindings > 0 && c.openFindingsWithoutMitigation > 0 ? { stage, at: 'bracket' }
          : { stage, at: c.overdueMitigations > 0 ? 'overdue' : 'noOverdue' };
      }
    }
    // Recorded so far follows Still open in a stage; its tally's words are the first status words a reader sees there.
    for (const kind of Object.keys(STATUS_WORDS) as DefinedTallyKind[]) {
      const met = Object.keys(out.statusWords).some((k) => STATUS_WORDS[k as DefinedTallyKind] === STATUS_WORDS[kind]);
      if (!(kind === 'done' && out.nothingLeft?.done) && !met && (i.tallies[stage][kind] ?? 0) > 0) out.statusWords[kind] = stage;
    }
    if (out.acceptedRisk === null && c.acceptedRisks + c.documentsIssued > 0) out.acceptedRisk = stage;
    const reviews = i.reviews[stage];
    const unsealed = reviews.find((r) => r.latestSeal === null);
    if (unsealed !== undefined && out.nothingLeft === undefined && nothingLeftBeforeSealing(c)) {
      const done = out.statusWords.done === undefined;
      const mitigation = out.mitigation === null;
      if (done || mitigation) out.nothingLeft = { reviewId: unsealed.id, done, mitigation };
    }
    // Reviews come after Still open in a stage. "sealed" and "sealing" are not uses of "seal" (lib/vocabulary/firstUse.ts
    // matches the whole word with an optional plural "s"), and a review's "k changed since" says no "finding".
    if (out.seal === 'share') {
      const damaged = reviews.find(sealDamaged);
      if (damaged !== undefined) out.seal = { reviewId: damaged.id };
    }
    if (!stageReviewFound && (reviews.length === 0 || i.canOpenReview)) {
      out.stageReview = { stage, at: reviews.length === 0 ? 'empty' : 'open' };
      stageReviewFound = true;
    }
  }
  return out;
}
