import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement, Fragment } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { KeptDraftProps } from '@/components/decision/KeptDraftPanel';
import { openDraftStore, type DraftKey } from '@/lib/client/drafts';

/**
 * KeptDraft's effect, without a DOM: `useEffect` runs its callback on `mount` and `useState` keeps what is set, one entry of
 * `states` per change; `shown` draws the component again with it. That React mounts it in a page is a browser check.
 *
 * `loads` counts each time the panel's module is asked for, and `calls` each time the panel is made: the mock is registered
 * again for every case (`mockPanel`), because a module already loaded would be handed over without its factory running.
 */
const seen = vi.hoisted(() => ({ states: [] as unknown[], mounting: false, loads: 0, calls: 0, reported: [] as unknown[] }));
vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  useState: (first: unknown) => [seen.states.at(-1) ?? first, (next: unknown) => { seen.states.push(next); }],
  useEffect: (run: () => void) => { if (seen.mounting) run(); },
}));
vi.mock('@/lib/client/reportClientError', () => ({ reportClientError: (input: unknown) => { seen.reported.push(input); } }));
type Panel = typeof import('@/components/decision/KeptDraftPanel');
/** What the panel's module does from here on: its loading, then the panel it makes (the real one unless given). */
let panelModule: { loading: () => void | Promise<void>; make?: Panel['keptDraftPanel'] };
function panelIs(loading: () => void | Promise<void> = () => {}, make?: Panel['keptDraftPanel']): void { panelModule = { loading, make }; }
/** Once per case: of two registrations before one import, either may win. The cases change `panelModule`, never the mock. */
function mockPanel(): void {
  vi.doMock('@/components/decision/KeptDraftPanel', async (original) => {
    seen.loads += 1;
    await panelModule.loading();
    const real = await original<Panel>();
    return { keptDraftPanel: (...args: Parameters<Panel['keptDraftPanel']>) => { seen.calls += 1; return (panelModule.make ?? real.keptDraftPanel)(...args); } };
  });
}

const key: DraftKey = { userId: 'u1', orgId: 'o1', projectId: 'p1', target: { kind: 'question', questionId: 'Q-PP-13' } };
const props: KeptDraftProps = {
  draftKey: key, canSave: true, currentVersionNumber: null, currentEvidenceIds: [], failed: createElement('p', null, 'could not show it'), unreadable: createElement('p', null, 'cannot read it'),
  labels: { status: { done: 'Done', partly: 'Partly', not_yet: 'Not yet', not_applicable: 'Not applicable' }, statusOf: {}, reasonCode: {}, person: {} },
};
function browser(): void {
  const held = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    get length() { return held.size; }, key: (i: number) => [...held.keys()][i] ?? null, getItem: (k: string) => held.get(k) ?? null,
    setItem: (k: string, v: string) => { held.set(k, v); }, removeItem: (k: string) => { held.delete(k); }, clear: () => { held.clear(); },
  });
}
const VALUE = { status: 'done', scopeAnswer: null, optionsInPlace: [], reasonCode: null, reason: 'Typed', decidedBy: null, date: { day: '', month: '', year: '' }, evidenceIds: [], notUploaded: [], href: '/x' };
function keep(at: DraftKey, value: unknown = VALUE): void {
  openDraftStore()!.write(at, { baseVersionNumber: null, value, savedAt: new Date().toISOString(), savePressedAt: null, retry: { requestId: null, sentBody: null } });
}
/** A loaded machine may take longer than waitFor's one second to read the panel's module. */
const WAIT = { timeout: 4_000 };
const EMPTY = '<div role="status"></div>';
const FAILED = '<div role="status"><p>could not show it</p></div>';
const UNREADABLE = '<div role="status"><p>cannot read it</p></div>';
/** The panel stands after the container, which is empty, so its text is never read aloud whole. */
const PANEL = /^<div role="status"><\/div><section data-region="kept-draft"[\s\S]*>Typed<\/blockquote>/;
async function shown(): Promise<string> {
  const { KeptDraft } = await import('@/components/decision/KeptDraft');
  return renderToStaticMarkup(createElement(Fragment, null, KeptDraft(props)));
}
async function mount(): Promise<void> {
  seen.mounting = true;
  expect(await shown()).toBe(EMPTY);   // nothing before the browser has answered
  seen.mounting = false;
}
beforeEach(() => { vi.resetModules(); Object.assign(seen, { states: [], mounting: false, loads: 0, calls: 0, reported: [] }); browser(); panelIs(); mockPanel(); });
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('the kept answer\'s loader', () => {
  it('with a draft for this question, fetches the panel and shows it', async () => {
    keep(key);
    await mount();
    await vi.waitFor(() => expect(seen.states).toHaveLength(1), WAIT);
    expect(await shown()).toMatch(PANEL);
    expect([seen.loads, seen.calls, seen.reported]).toEqual([1, 1, []]);
  });

  it('in a browser that is full, the draft it already holds still shows', async () => {
    keep(key);
    localStorage.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); };
    await mount();
    await vi.waitFor(() => expect(seen.states).toHaveLength(1), WAIT);
    expect(await shown()).toMatch(PANEL);
  });

  it('goes when the draft is deleted in another tab, which a line then says, and stays when another tab changes something else', async () => {
    const page = new EventTarget();
    vi.stubGlobal('window', page);
    const changed = (k: string) => page.dispatchEvent(Object.assign(new Event('storage'), { key: k }));
    keep(key);
    await mount();
    await vi.waitFor(() => expect(seen.states).toHaveLength(1), WAIT);
    changed('makrai.draft.v1:u1:o1:p1:q:Q-PP-99');
    expect(await shown()).toMatch(PANEL);
    openDraftStore()!.remove(key);
    changed('makrai.draft.v1:u1:o1:p1:q:Q-PP-13');
    expect(await shown()).toBe('<div role="status"><p>This browser no longer keeps your answer.</p></div>');
    // Another tab that has the question open can keep one again: the line would be false.
    keep(key);
    changed('makrai.draft.v1:u1:o1:p1:q:Q-PP-13');
    expect(await shown()).toBe(EMPTY);
  });

  it('without one (none, another question\'s, or no storage), never asks for the panel', async () => {
    await mount();
    keep({ ...key, target: { kind: 'question', questionId: 'Q-PP-14' } });
    await mount();
    vi.stubGlobal('localStorage', undefined);
    await mount();
    await new Promise((r) => setTimeout(r, 50));
    expect([seen.loads, seen.calls, seen.states]).toEqual([0, 0, []]);
  });

  it.each([['an unknown status', { ...VALUE, status: 'maybe' }], ['no draft at all', null], ['text', 'Typed']])(
    'a stored value this page cannot read as a draft (%s) has its own line, which is not the one that says to reload', async (_, value) => {
      keep(key, value);
      await mount();
      await vi.waitFor(() => expect(seen.states).toHaveLength(1), WAIT);
      expect(await shown()).toBe(UNREADABLE);
      expect(seen.reported).toEqual([]);
    });

  const broken = new TypeError('broken');
  const fail = (): never => { throw broken; };
  it.each<[string, () => void]>([['does not load', () => panelIs(fail)], ['fails on what the draft holds', () => panelIs(undefined, fail)]])(
    'when the panel %s, shows the line the server made and tells the error watch once', async (_, setUp) => {
      setUp();
      keep(key);
      await mount();
      await vi.waitFor(() => expect(seen.states).toHaveLength(1), WAIT);
      expect(await shown()).toBe(FAILED);
      expect(seen.reported).toEqual([{ kind: 'error', error: expect.any(Error) }]);
    });

  it('when the panel has not arrived after 10 seconds, shows the line, and the panel in its place when it does arrive', async () => {
    let arrive!: () => void;
    panelIs(() => new Promise<void>((r) => { arrive = r; }));
    keep(key);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    await mount();
    await vi.advanceTimersByTimeAsync(9_999);
    expect(await shown()).toBe(EMPTY);
    await vi.advanceTimersByTimeAsync(1);
    expect(await shown()).toBe(FAILED);
    vi.useRealTimers();
    // The panel's module must have been asked for before it can arrive.
    await vi.waitFor(() => expect(seen.loads).toBe(1), WAIT);
    arrive();
    await vi.waitFor(() => expect(seen.states).toHaveLength(2), WAIT);
    expect(await shown()).toMatch(PANEL);
  });

  it.each<[string, () => void]>([['has arrived', () => panelIs()], ['has failed', () => panelIs(fail)]])('once the panel %s, the 10 seconds change nothing', async (_, setUp) => {
    setUp();
    keep(key);
    const started = vi.spyOn(globalThis, 'setTimeout');
    const stopped = vi.spyOn(globalThis, 'clearTimeout');
    await mount();
    await vi.waitFor(() => expect(seen.states).toHaveLength(1), WAIT);
    const wait = started.mock.results[started.mock.calls.findIndex(([, ms]) => ms === 10_000)].value as unknown;
    await vi.waitFor(() => expect(stopped).toHaveBeenCalledWith(wait), WAIT);
  });
});
