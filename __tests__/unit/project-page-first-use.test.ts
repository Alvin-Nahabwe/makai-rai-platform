import { describe, expect, it } from 'vitest';
import { firstUses } from '@/components/project/firstUse';
import type { Tally } from '@/lib/ui/marks';
import type { StageCounts } from '@/types/api';

/** UX-27, first use: the project page defines a status word where a person first meets it, and once. */
const NOTHING = { noDecision: 0, openFindings: 0, openFindingsWithoutMitigation: 0, overdueMitigations: 0, openMitigations: 0, acceptedRisks: 0, documentsIssued: 0, doneWithoutEvidence: 0 } as StageCounts;
const defined = (pre: Tally, post: Tally) => firstUses({
  counts: { 'pre-processing': NOTHING, 'in-processing': NOTHING, 'post-processing': NOTHING },
  reviews: { 'pre-processing': [], 'in-processing': [], 'post-processing': [] }, canOpenReview: false,
  tallies: { 'pre-processing': pre, 'in-processing': {}, 'post-processing': post },
}).statusWords;

describe('the words of a stage\'s tally', () => {
  it('"do not apply without users" is defined where it stands first', () => {
    expect(defined({ no_decision: 20 }, { no_use: 8, no_decision: 20 })).toEqual({ no_use: 'post-processing' });
  });
  it('and not again where "do not apply" was defined before it, since one definition says both', () => {
    expect(defined({ does_not_apply: 2 }, { no_use: 8 })).toEqual({ does_not_apply: 'pre-processing' });
    expect(defined({}, { does_not_apply: 2, no_use: 8 })).toEqual({ does_not_apply: 'post-processing' });
  });
});
