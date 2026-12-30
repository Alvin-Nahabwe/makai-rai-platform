import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { describe, expect, it } from 'vitest';
import { openDraftStore, type DraftKey } from '@/lib/client/drafts';
import { unpressDraft } from '@/lib/question/draft';
import { SaveStatus } from '@/components/decision/SaveStatus';
import { QUESTION_DOES_NOT_APPLY } from '@/lib/decision/copy';
import { DECISION_FORM_COPY } from '@/lib/decision/form/copy';
import { QUESTION_COPY } from '@/lib/question/copy';
import { navigationForOutcome, statusForOutcome } from '@/lib/question/saveOutcome';
import { draftWords, retryAllSummary } from '@/lib/question/stageList';
import type { DecisionVersionView } from '@/types/api';

/** A save refused because the personal data answer switched the question off: the server's own sentence, and no retry. */
const refused = { kind: 'rejected', status: 409, body: { error: 'The sentence the server sent.', code: 'question_does_not_apply' } } as const;
const status = statusForOutcome(refused, { viewerId: 'u-me', timeText: () => '10:42 EAT' });

describe('409 question_does_not_apply', () => {
  it('shows the server\'s message as a failure, with no retry and no navigation', () => {
    expect(status).toEqual({ id: 'DOES_NOT_APPLY', text: 'The sentence the server sent.', live: 'assertive', next: 'none' });
    expect(navigationForOutcome(refused, '/x')).toBeNull();
  });

  it('is announced once; a browser that cannot keep the text says to copy it, not to save it', () => {
    const alert = (storageUnavailable: boolean) =>
      renderToStaticMarkup(createElement(SaveStatus, { status, draftSavedAt: null, storageUnavailable }));
    expect(alert(true)).toContain('<p role="alert" data-message-id="DOES_NOT_APPLY">The sentence the server sent. '
      + 'Copy your text before you leave this page: this browser cannot keep it.</p>');
    expect(alert(true)).not.toContain(DECISION_FORM_COPY.noStorage);
    expect(alert(false)).toContain('<p role="alert" data-message-id="DOES_NOT_APPLY">The sentence the server sent.</p>');
  });

  it('counts as not saved after "Save all"', () => {
    expect(retryAllSummary(['M-03', status.id])).toBe(retryAllSummary(['M-03', 'M-12']));
  });

  describe('"Save all" on a refused draft', () => {
    const key: DraftKey = { userId: 'u', orgId: 'o', projectId: 'p', target: { kind: 'question', questionId: 'Q-PP-13' } };
    const saved = '2026-10-12T07:42:00.000Z';
    const later = new Date('2026-10-15T07:42:00.000Z');
    /** A browser holding the draft as its Save left it; `refuse` makes every later write of a draft fail, as a full storage does. */
    function browser() {
      const held = new Map<string, string>();
      let full = false;
      const storage: Storage = {
        get length() { return held.size; }, key: (i) => [...held.keys()][i] ?? null, getItem: (k) => held.get(k) ?? null,
        setItem: (k, v) => { if (full) throw new DOMException('full', 'QuotaExceededError'); held.set(k, v); },
        removeItem: (k) => { held.delete(k); }, clear: () => { held.clear(); },
      };
      const store = openDraftStore(storage)!;
      store.write(key, { baseVersionNumber: null, value: { reason: 'Typed' }, savedAt: saved, savePressedAt: saved, retry: { requestId: 'r1', sentBody: 'b' } });
      return { store, refuse: () => { full = true; } };
    }

    it('keeps it with its text and its last day, no longer as a Save that was pressed, and says so', () => {
      const { store } = browser();
      const [before] = store.list('u', later);
      expect(unpressDraft(store, key, later)).toBe(true);
      const [after] = store.list('u', later);
      expect(after.draft).toMatchObject({ value: { reason: 'Typed' }, savedAt: saved, savePressedAt: null });
      expect(after.keptUntil).toBe(before.keptUntil);
    });

    it('says it is not kept when the browser refuses the write, which removes the older draft', () => {
      const { store, refuse } = browser();
      refuse();
      expect(unpressDraft(store, key, later)).toBe(false);
      expect(store.list('u', later)).toEqual([]);
    });

    it('says it is not kept when there is no draft or no store, and makes none', () => {
      const { store } = browser();
      expect(unpressDraft(store, { ...key, projectId: 'other' }, later)).toBe(false);
      expect(store.list('u', later)).toHaveLength(1);
      expect(unpressDraft(null, key, later)).toBe(false);
    });
  });

  it('a kept draft\'s row: "changes kept" while the question applies, and that it cannot be saved once it does not', () => {
    expect(draftWords('no_decision', '2026-10-19')).toBe('changes kept in this browser until 19 Oct 2026 at the latest');
    expect(draftWords('does_not_apply', '2026-10-19')).toBe('your unsaved answer cannot be saved while this does not apply (kept in this browser until 19 Oct 2026 at the latest)');
  });

  it('security 2: the server\'s sentence is "Not saved." and the sentence the switched-off page shows every member, nothing more', () => {
    expect(QUESTION_DOES_NOT_APPLY).toBe(`Not saved. ${QUESTION_COPY.doesNotApply}`);
  });
});

describe('a decision that still stands under the saved answer', () => {
  const body = (stands?: DecisionVersionView['stands']) => ({
    versionNumber: 3, receivedAt: '2026-12-30T07:42:00.000Z', enteredBy: { userId: 'u-me', name: 'Amina', formerMember: false }, decidedBy: { kind: 'outside_role', role: 'ethics_committee' }, stands,
  }) as unknown as DecisionVersionView;
  const line = (http: 200 | 201, stands?: DecisionVersionView['stands']) => statusForOutcome({ kind: 'saved', status: http, body: body(stands) }, { viewerId: 'u-me', timeText: () => '10:42 EAT' });

  it.each([
    ['M-03', 201, { kind: 'accepted', lastDay: '2027-06-30' }, 'This was accepted as a risk before, until 30 Jun 2027. That still stands.'],
    ['M-04', 200, { kind: 'accepted', lastDay: null }, 'This was accepted as a risk before. That still stands.'],
    ['M-03', 201, { kind: 'not_examining', lastDay: null }, 'Your team decided before not to examine this. That still stands.'],
    ['M-04', 200, { kind: 'not_examining', lastDay: '2027-01-02' }, 'Your team decided before not to examine this, until 2 Jan 2027. That still stands.'],
  ] as const)('is named after the line of %s (%#)', (id, http, stands, sentence) => {
    expect(line(http, stands)).toMatchObject({ id, text: `${line(http).text} ${sentence}` });
  });
});
