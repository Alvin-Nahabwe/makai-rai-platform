import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { countAccountDrafts } from '@/lib/client/draftKeys';
import { DRAFT_TTL_DAYS, draftKey, openDraftStore, type DraftTarget } from '@/lib/client/drafts';

/**
 * What M-41 counts before a sign-out (components/decision/SignOutWithDraftsGuard.tsx, components/layout/GateSignOut.tsx): the draft store's own count, without
 * the store, whose code every page with the sidebar would otherwise download (NFR-PERF-02).
 */
const NOW = new Date('2026-12-28T09:00:00.000Z');
const DAY = 24 * 60 * 60 * 1000;
let held: Map<string, string>;
let full: boolean;
let refused: string | null;

const put = (userId: string, target: DraftTarget, ageMs: number): string => {
  const key = draftKey({ userId, orgId: 'o', projectId: 'p', target });
  held.set(key, JSON.stringify({ baseVersionNumber: null, value: { note: 'x' }, savedAt: new Date(NOW.getTime() - ageMs).toISOString(), savePressedAt: null, retry: { requestId: null, sentBody: null } }));
  return key;
};
const question = (questionId: string): DraftTarget => ({ kind: 'question', questionId });

beforeEach(() => {
  held = new Map();
  full = false;
  refused = null;
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  vi.stubGlobal('localStorage', {
    get length() { return held.size; },
    key: (i: number) => [...held.keys()][i] ?? null,
    getItem: (k: string) => { if (k === refused) throw new Error('refused'); return held.get(k) ?? null; },
    setItem: (k: string, v: string) => { if (full) throw new Error('QuotaExceededError'); held.set(k, v); },
    removeItem: (k: string) => { held.delete(k); },
  });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('countAccountDrafts', () => {
  it('counts what the store counts: this account\'s question and mitigation drafts, not another account\'s, not one past its seven days, not a value that is no draft', () => {
    put('u-1', question('Q-PP-01'), 0);
    put('u-1', { kind: 'mitigation', findingId: 'f', mitigationId: null }, DAY);
    put('u-1', question('Q-PP-02'), DRAFT_TTL_DAYS * DAY);
    put('u-1', question('Q-PP-03'), DRAFT_TTL_DAYS * DAY + 1);
    put('u-10', question('Q-PP-01'), 0);
    held.set(draftKey({ userId: 'u-1', orgId: 'o', projectId: 'p', target: question('Q-PP-04') }), 'not json');
    held.set(draftKey({ userId: 'u-1', orgId: 'o', projectId: 'p', target: question('Q-PP-05') }), 'null');
    held.set('other', 'x');
    expect(countAccountDrafts('u-1')).toBe(3);
    expect(openDraftStore()?.count('u-1', NOW)).toBe(3);
  });

  it('still counts when the storage is full, where the store does not open', () => {
    put('u-1', question('Q-PP-01'), 0);
    full = true;
    expect(openDraftStore()).toBeNull();
    expect(countAccountDrafts('u-1')).toBe(1);
  });

  it('leaves out one entry the storage refuses to read and counts the others', () => {
    refused = put('u-1', question('Q-PP-01'), 0);
    put('u-1', question('Q-PP-02'), 0);
    expect(countAccountDrafts('u-1')).toBe(1);
  });

  it('counts none when the storage stops listing its keys half way, as the store does', () => {
    put('u-1', question('Q-PP-01'), 0);
    put('u-1', question('Q-PP-02'), 0);
    vi.spyOn(localStorage, 'key').mockImplementation((i) => { if (i === 1) throw new Error('refused'); return [...held.keys()][i]; });
    expect(countAccountDrafts('u-1')).toBe(0);
    expect(openDraftStore()?.count('u-1', NOW)).toBe(0);
  });

  it('counts none for an empty account id, and none where storage is blocked', () => {
    put('', question('Q-PP-01'), 0);
    expect(countAccountDrafts('')).toBe(0);
    vi.stubGlobal('localStorage', { get length(): number { throw new Error('SecurityError'); } });
    expect(countAccountDrafts('u-1')).toBe(0);
  });
});
