import { describe, expect, it } from 'vitest';
import { isDraftValue, isLinkOnly, recordWithLink, restoreDraft, stampDraft, toSaveBody, withTypedLink, type DecisionDraft } from '@/lib/question/draft';
import type { QuestionPanelData } from '@/lib/question/panel';

/** A web address typed in the evidence block and not added: the draft holds it, and a save never sends it. */
const VALUE: DecisionDraft = {
  status: 'done', scopeAnswer: null, optionsInPlace: [], reasonCode: null, reason: 'Typed', decidedBy: { kind: 'member', userId: 'u' },
  date: { day: '12', month: '10', year: '2026' }, evidenceIds: [], notUploaded: [], href: '/x', whoWhenChanged: true, dateChanged: true, contentSemver: '1.0.0',
};
const LINK = { url: 'https://example.org/guide', label: 'Guide' };
const DATA = { orgSlug: 'o', projectId: 'p', stage: 'pre-processing', question: { id: 'Q-PP-01', type: 'likert-5' }, runningQuestion: { id: 'Q-PP-01', type: 'likert-5' }, current: null, viewer: { userId: 'u' }, contentSemver: '1.0.0' } as unknown as QuestionPanelData;

describe('a web address typed and not added', () => {
  it('goes into the draft, with its name, and comes back from it', () => {
    const kept = withTypedLink(VALUE, LINK);
    expect(kept.typedLink).toEqual(LINK);
    expect(isDraftValue(JSON.parse(JSON.stringify(kept)))).toBe(true);
    expect(restoreDraft(kept, DATA, null, true)?.typedLink).toEqual(LINK);
  });

  it('says when it is all the person typed', () => {
    const record = { baseVersionNumber: null, value: withTypedLink(VALUE, LINK), savedAt: '2026-11-02T08:00:00.000Z', savePressedAt: null, retry: { requestId: null, sentBody: null } };
    expect(isLinkOnly(stampDraft(record, true))).toBe(true);
    expect(isLinkOnly(stampDraft(record))).toBe(false);
    // An earlier build writes the five fields anew, perhaps with an answer typed there: the mark goes, the link stays.
    const { baseVersionNumber, value, savedAt, savePressedAt, retry } = stampDraft(record, true);
    const rewritten = { baseVersionNumber, value: { ...value, reason: 'Typed there' }, savedAt, savePressedAt, retry };
    expect(isLinkOnly(rewritten)).toBe(false);
    expect(rewritten.value.typedLink).toEqual(LINK);
  });

  it('the record leaves the press out while a link is typed, and has it again once the boxes are empty', () => {
    const at = '2026-11-02T08:00:00.000Z';
    const pressed = { baseVersionNumber: null, value: VALUE, savedAt: at, savePressedAt: at, retry: { requestId: 'r1', sentBody: 'b' } };
    expect(recordWithLink(pressed, LINK).savePressedAt).toBeNull();
    expect(recordWithLink(pressed, { url: '', label: '' }).savePressedAt).toBe(at);
  });

  it('leaves no trace once the boxes are empty, spaces included', () => {
    expect(withTypedLink(withTypedLink(VALUE, LINK), { url: ' ', label: '' })).toEqual(VALUE);
    expect(withTypedLink(VALUE, { url: '', label: 'Guide' }).typedLink).toEqual({ url: '', label: 'Guide' });
  });

  it('is never sent with a save', () => {
    const data = { stage: 'pre-processing' as const, question: { id: 'Q-PP-01', type: 'likert-5' as const } };
    expect(toSaveBody(withTypedLink(VALUE, LINK), data, null)).toEqual(toSaveBody(VALUE, data, null));
  });

  it('a draft of an earlier build, without one, is still a draft; one with a broken one is not', () => {
    expect(isDraftValue(VALUE)).toBe(true);
    for (const typedLink of [null, 'https://example.org', { url: 1, label: '' }, { url: 'x' }]) {
      expect(isDraftValue({ ...VALUE, typedLink }), JSON.stringify(typedLink)).toBe(false);
    }
  });
});
