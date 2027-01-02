import { readdirSync, readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { afterSignIn, purgeDraftsAfterSignIn } from '@/app/(public)/login/LoginClient';
import { SaveStatus } from '@/components/decision/SaveStatus';
import { onDraftsChanged } from '@/lib/client/draftEvents';
import { openDraftStore, type DraftKey } from '@/lib/client/drafts';
import { heldStorage } from '@/lib/client/heldStorage';
import { DECISION_FORM_COPY } from '@/lib/decision/form/copy';

/**
 * A browser whose storage is full refuses the draft store's trial write, and `openDraftStore()` answers "no store" although an
 * earlier draft is still there. `heldStorage` is the way to that draft.
 */
const K = (userId: string): DraftKey => ({ userId, orgId: 'o', projectId: 'p', target: { kind: 'question', questionId: 'Q-PP-01' } });
const NOW = new Date('2026-11-02T09:00:00Z');
const draft = (value: unknown) => ({ baseVersionNumber: null, value, savedAt: '2026-11-02T08:00:00.000Z', savePressedAt: null, retry: { requestId: null, sentBody: null } });

function browser(): { fill: () => void; free: () => void } {
  const held = new Map<string, string>();
  let full = false;
  vi.stubGlobal('localStorage', {
    get length() { return held.size; }, key: (i: number) => [...held.keys()][i] ?? null, getItem: (k: string) => held.get(k) ?? null,
    setItem: (k: string, v: string) => { if (full) throw new DOMException('full', 'QuotaExceededError'); held.set(k, v); },
    removeItem: (k: string) => { held.delete(k); }, clear: () => { held.clear(); },
  });
  return { fill: () => { full = true; }, free: () => { full = false; } };
}
afterEach(() => { vi.unstubAllGlobals(); });

describe('what a full browser still holds', () => {
  it('a draft kept before the storage filled is read, though no new one can be kept', () => {
    const b = browser();
    openDraftStore()!.write(K('a'), draft('typed'));
    b.fill();
    expect(openDraftStore()).toBeNull();
    expect(openDraftStore(heldStorage())!.read(K('a'), NOW)?.value).toBe('typed');
  });

  it('a later write is still refused, takes the older draft with it, and works again once there is room', () => {
    const b = browser();
    openDraftStore()!.write(K('a'), draft('first'));
    b.fill();
    const s = openDraftStore(heldStorage())!;
    expect(s.write(K('a'), draft('second'))).toBe(false);
    expect(s.read(K('a'), NOW)).toBeNull();
    b.free();
    expect(s.write(K('a'), draft('third'))).toBe(true);
    expect(s.read(K('a'), NOW)?.value).toBe('third');
  });

  it('there is none where there is no storage, or where reading it is refused', () => {
    expect(heldStorage()).toBeNull();
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new DOMException('blocked', 'SecurityError'); } });
    expect(heldStorage()).toBeNull();
    Reflect.deleteProperty(globalThis, 'localStorage');
  });

  it('after a sign-in, another account\'s draft in a full browser is asked about, and then removed; one\'s own stays', () => {
    const b = browser();
    openDraftStore()!.write(K('a'), draft('a typed this'));
    openDraftStore()!.write(K('b'), draft('b typed this'));
    b.fill();
    expect(afterSignIn(heldStorage(), 'b', NOW)).toEqual({ kind: 'confirm', who: 'other' });
    expect(purgeDraftsAfterSignIn(heldStorage(), 'b')).toBe(1);
    const s = openDraftStore(heldStorage())!;
    expect(s.read(K('a'), NOW)).toBeNull();
    expect(s.read(K('b'), NOW)?.value).toBe('b typed this');
  });
});

describe('who opens the draft store', () => {
  const sources = ['app', 'components'].flatMap((dir) => readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f)).map((f) => `${dir}/${f}`))
    .map((file) => ({ file, text: readFileSync(file, 'utf8') }));

  it('every page part that opens it reads a full browser too; the three that also write ask first whether it takes a draft', () => {
    const plain = sources.filter(({ text }) => /openDraftStore\(\)/.test(text));
    expect(plain.map(({ file }) => file).sort()).toEqual(['components/decision/DecisionForm.tsx', 'components/decision/StageQuestionList.tsx', 'components/findings/MitigationForm.tsx']);
    for (const { file, text } of plain) expect(text, file).toContain('free ?? openDraftStore(heldStorage())');
    expect(sources.filter(({ text }) => text.includes('openDraftStore(heldStorage())')).length).toBeGreaterThan(8);
  });

  it('every part that deletes an account\'s drafts says so to the rest of the page, but the list that shows them, which reads itself again', () => {
    const silent = sources.filter(({ text }) => /\.purgeAccount\(|\bsweepAccountDrafts\(/.test(text) && !text.includes('announceDraftRemoved()'));
    expect(silent.map(({ file }) => file)).toEqual(['components/decision/DraftsOnThisDevice.tsx']);
  });
});

describe('hearing that a draft is gone', () => {
  it('tells of another tab\'s change to a draft and of a cleared storage, not of other keys or of a store being opened', () => {
    const page = new EventTarget();
    vi.stubGlobal('window', page);
    const heard = vi.fn();
    const stop = onDraftsChanged(heard);
    const storage = (key: string | null) => page.dispatchEvent(Object.assign(new Event('storage'), { key }));
    storage('theme'); storage('makrai.draft.v1:probe');
    expect(heard).not.toHaveBeenCalled();
    storage('makrai.draft.v1:u:o:p:q:Q-PP-01'); storage(null);
    expect(heard).toHaveBeenCalledTimes(2);
    page.dispatchEvent(new Event('makrai:draft-removed'));
    expect(heard).toHaveBeenCalledTimes(3);
    stop();
    storage(null); page.dispatchEvent(new Event('makrai:draft-removed'));
    expect(heard).toHaveBeenCalledTimes(3);
  });
});

describe('the line beside Save when the copy in this browser was deleted', () => {
  const html = (over: object) => renderToStaticMarkup(<SaveStatus status={null} draftSavedAt="2026-11-02T08:00:00.000Z" storageUnavailable draftGone {...over} />);
  it('says that this browser no longer keeps the text, not that it cannot', () => {
    expect(DECISION_FORM_COPY.draftGone).toBe('This browser no longer keeps a copy of your text. Save before you leave this page.');
    expect(html({})).toContain(DECISION_FORM_COPY.draftGone);
    expect(html({})).not.toContain(DECISION_FORM_COPY.noStorage);
    expect(html({})).not.toContain(DECISION_FORM_COPY.unsaved);
    expect(html({ draftGone: false })).toContain(DECISION_FORM_COPY.noStorage);
  });
  it('is part of what a screen reader hears of a failed save', () => {
    const failed = html({ status: { id: 'M-07', text: 'Failed.', live: 'assertive', next: 'retry' } });
    expect(failed).toContain(`Failed. ${DECISION_FORM_COPY.draftGone}`);
  });
});
