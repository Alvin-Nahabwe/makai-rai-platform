import { describe, expect, it } from 'vitest';
import { isDraftValue, restoreDraft, toSaveBody, withTypedLink, type DecisionDraft } from '@/lib/question/draft';
import type { QuestionPanelData } from '@/lib/question/panel';

/** A web address typed in the evidence block and not added: the draft holds it, and a save never sends it. */
const VALUE: DecisionDraft = {
  status: 'done', scopeAnswer: null, optionsInPlace: [], reasonCode: null, reason: 'Typed', decidedBy: { kind: 'member', userId: 'u' },
  date: { day: '12', month: '10', year: '2026' }, evidenceIds: [], notUploaded: [], href: '/x', whoWhenChanged: true, dateChanged: true, contentSemver: '1.0.0',
};
const LINK = { url: 'https://example.org/guide', label: 'Guide' };
const DATA = { orgSlug: 'o', projectId: 'p', stage: 'pre-processing', question: { id: 'Q-PP-01', type: 'likert-5' }, current: null, viewer: { userId: 'u' }, contentSemver: '1.0.0' } as unknown as QuestionPanelData;

describe('a web address typed and not added', () => {
  it('goes into the draft, with its name, and comes back from it', () => {
    const kept = withTypedLink(VALUE, LINK, false);
    expect(kept.typedLink).toEqual(LINK);
    expect(isDraftValue(JSON.parse(JSON.stringify(kept)))).toBe(true);
    expect(restoreDraft(kept, DATA, null, true)?.typedLink).toEqual(LINK);
  });

  it('says when it is all the person typed', () => {
    expect(withTypedLink(VALUE, LINK, true).typedLink).toEqual({ ...LINK, alone: true });
    expect(isDraftValue(withTypedLink(VALUE, LINK, true))).toBe(true);
  });

  it('leaves no trace once the boxes are empty, spaces included', () => {
    expect(withTypedLink(withTypedLink(VALUE, LINK, false), { url: ' ', label: '' }, false)).toEqual(VALUE);
    expect(withTypedLink(VALUE, { url: '', label: 'Guide' }, false).typedLink).toEqual({ url: '', label: 'Guide' });
  });

  it('is never sent with a save', () => {
    const data = { stage: 'pre-processing' as const, question: { id: 'Q-PP-01', type: 'likert-5' as const } };
    expect(toSaveBody(withTypedLink(VALUE, LINK, false), data, null)).toEqual(toSaveBody(VALUE, data, null));
  });

  it('a draft of an earlier build, without one, is still a draft; one with a broken one is not', () => {
    expect(isDraftValue(VALUE)).toBe(true);
    for (const typedLink of [null, 'https://example.org', { url: 1, label: '' }, { url: 'x' }, { ...LINK, alone: 'yes' }]) {
      expect(isDraftValue({ ...VALUE, typedLink }), JSON.stringify(typedLink)).toBe(false);
    }
  });
});
