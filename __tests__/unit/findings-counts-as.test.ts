import { describe, expect, it } from 'vitest';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import { countsAsWord, findingSourceLabel } from '@/lib/findings/labels';

/**
 * M-3 (owner, 27 Nov 2026, "Add "(counts as Done)" where needed"): on the finding page's source line and close-box sentence a question's
 * own label is followed by "(counts as {word})" only where the label does not hold the shared word as whole words (the test the answer
 * cards use). Label quotes (owner, 27 Nov 2026, "Wrap them in ‘ ’"): the four sentences that print a label bare wrap it in ‘ ’.
 */
const LABELS = { done: 'Yes, we checked', partly: 'Partly, some of it in place', not_yet: 'None yet', not_applicable: 'It will never be used outside the study' };

describe('counts as', () => {
  it('only where the label lacks the shared word; nothing for unlabelled versions', () => {
    expect(countsAsWord('not_yet', { answerLabels: LABELS })).toBe('Not yet');
    expect(countsAsWord('done', { answerLabels: LABELS })).toBe('Done');
    expect(countsAsWord('partly', { answerLabels: LABELS })).toBeNull();
    expect(countsAsWord('not_yet', { answerLabels: { ...LABELS, not_yet: 'No, not yet' } })).toBeNull();
    expect(countsAsWord('not_yet', {})).toBeNull();
    expect(countsAsWord(null, { answerLabels: LABELS })).toBeNull();
    expect(countsAsWord('withdrawn', { answerLabels: LABELS })).toBeNull();
  });

  it('the source line: "From a decision: None yet (counts as Not yet)"; "No, not yet" stays as it is', () => {
    const f = { source: 'shortfall' as const, questionId: 'Q-PO-11' };
    expect(findingSourceLabel(f, { versionNumber: 1, status: 'not_yet', question: { answerLabels: LABELS } })).toBe('From a decision: None yet (counts as Not yet)');
    expect(findingSourceLabel(f, { versionNumber: 1, status: 'not_yet', question: { answerLabels: { ...LABELS, not_yet: 'No, not yet' } } })).toBe('From a decision: No, not yet');
  });

  it('the close box quotes the label and adds the bracket when given; the other three label sentences quote the label', () => {
    expect(FINDINGS_COPY.finding.closeChangedCause('Yes, we checked', 'Done')).toBe('The decision on this question is now ‘Yes, we checked’ (counts as Done).');
    expect(FINDINGS_COPY.finding.closeChanged('No, not yet', null)).toBe('The decision on this question is now ‘No, not yet’. You can close this finding now.');
    expect(FINDINGS_COPY.finding.savedDecisionAs('Partly, some of it in place')).toBe('saved the decision as ‘Partly, some of it in place’.');
    expect(FINDINGS_COPY.mitigation.raisedFromDecision('None yet')).toBe('Raised by the platform when the decision on this question was saved as ‘None yet’.');
  });
});
