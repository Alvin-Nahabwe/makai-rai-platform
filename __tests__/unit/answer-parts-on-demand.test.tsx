// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AnswerPartFieldsProps } from '@/components/decision/AnswerPartFields';
import { loadContent } from '@/lib/content/loader';
import { DECISION_FORM_COPY } from '@/lib/decision/form/copy';
import { partTarget } from '@/lib/decision/form/partTarget';

/** The boxes that "Yes" and "Partly" ask for: their code is fetched when one of these is chosen, beside a form that goes on working. */
const reported = vi.hoisted(() => vi.fn());
vi.mock('@/lib/client/reportClientError', () => ({ reportClientError: reported }));
const C = DECISION_FORM_COPY.parts;
const question = loadContent('0.0.5-fixture').questions.get('Q-PP-18')!;
const props: AnswerPartFieldsProps = { parts: question.answerParts!, value: { codes: {}, texts: { groups: 'Women\t120\t' } }, errors: [], disabled: false, prints: undefined, onChange: () => {} };
const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
/** What stands in the place of the boxes until they are there. */
const waiting = () => document.querySelector('.answer-parts__waiting');
const shown = () => screen.queryByRole('group', { name: 'Which groups did you compare?' });

describe('the boxes of an answer, loaded when they are needed', () => {
  // A fresh module each time: once loaded, the code stays for the page.
  let M: typeof import('@/components/decision/AnswerPartsOnDemand');
  let AnswerBoxes: typeof import('@/components/decision/AnswerPartFields')['AnswerPartFields'];
  beforeEach(async () => {
    vi.resetModules();
    M = await import('@/components/decision/AnswerPartsOnDemand');
    ({ AnswerBoxes } = await import('@/components/decision/AnswerPartsWithGroups'));
    vi.useFakeTimers(); reported.mockClear();
  });
  afterEach(() => { cleanup(); vi.useRealTimers(); });

  it('say that they are loading, then show with what they hold, and are there at once the next time', async () => {
    const load = vi.fn(async () => ({ AnswerBoxes }));
    const first = render(<M.AnswerPartsOnDemand {...props} load={load} />);
    expect(waiting()?.textContent).toBe(C.loading);
    await wait(0);
    expect(shown()).toBeTruthy();
    expect(screen.queryByText(C.loading)).toBeNull();
    expect((document.querySelector('#decision-part-groups-0-cases') as HTMLInputElement).value).toBe('120');
    first.unmount();
    render(<M.AnswerPartsOnDemand {...props} load={load} />);
    expect(shown()).toBeTruthy();
    expect(load).toHaveBeenCalledTimes(1);
    expect(reported).not.toHaveBeenCalled();
  });

  it.each([
    ['fails', () => Promise.reject(new Error('gone')), 0],
    ['does not arrive', () => new Promise<never>(() => {}), 10_000],
  ] as const)('when their code %s, say so, tell the server, and load when the person tries again', async (_name, bad, ms) => {
    const load = vi.fn<() => Promise<{ AnswerBoxes: typeof AnswerBoxes }>>().mockImplementationOnce(bad).mockResolvedValue({ AnswerBoxes });
    const states: string[] = [];
    render(<M.AnswerPartsOnDemand {...props} load={load} onState={(x) => states.push(x)} />);
    await wait(ms);
    expect(waiting()?.textContent).toContain(C.notLoaded);
    expect(reported).toHaveBeenCalledTimes(1);
    const button = screen.getByRole('button', { name: C.tryAgain });
    button.focus(); fireEvent.click(button);
    // The button is gone, so the line that took its place has the focus, and then the boxes.
    expect(waiting()?.textContent).toBe(C.loading);
    expect(document.activeElement).toBe(waiting());
    await wait(0);
    expect(shown()).toBeTruthy();
    expect(document.activeElement).not.toBe(document.body);
    expect(document.activeElement?.contains(shown())).toBe(true);
    expect(states).toEqual(['loading', 'not_loaded', 'loading', 'shown']);
  });

  describe('on a page that opens with a saved answer', () => {
    let near: () => void = () => {};
    let margin: string | undefined;
    const stop = vi.fn();
    beforeEach(() => {
      stop.mockClear();
      vi.stubGlobal('IntersectionObserver', class { constructor(cb: (e: { isIntersecting: boolean }[]) => void, o?: { rootMargin?: string }) { margin = o?.rootMargin; near = () => cb([{ isIntersecting: true }]); cb([{ isIntersecting: false }]); } observe() {} disconnect() { stop(); } });
    });
    afterEach(() => { vi.unstubAllGlobals(); });

    it('are fetched when the person comes near them, and nothing is read out before that', async () => {
      const load = vi.fn(async () => ({ AnswerBoxes }));
      render(<M.AnswerPartsBlock {...props} {...{ load }} />);
      await wait(20_000);
      expect(load).not.toHaveBeenCalled();
      expect(reported).not.toHaveBeenCalled();
      expect(waiting()?.textContent).toBe(C.loading);
      expect(screen.getByRole('status').textContent).toBe('');
      // Before the person is there: some way outside the window, above it and below.
      expect(Number(/^(\d+)px 0px$/.exec(margin ?? '')?.[1])).toBeGreaterThanOrEqual(100);
      act(() => near());
      expect(screen.getByRole('status').textContent).toBe(C.loading);
      await wait(0);
      expect(shown()).toBeTruthy();
      expect(load).toHaveBeenCalledTimes(1);
      expect(stop).toHaveBeenCalled();
    });

    it('are fetched when the person first scrolls the page that holds them, wherever they stand, and not when something beside them scrolls', async () => {
      const load = vi.fn(async () => ({ AnswerBoxes }));
      render(<><nav /><main><M.AnswerPartsOnDemand {...props} load={load} /></main></>);
      // `scroll` does not bubble from an element, as in the browser.
      const scroll = (at: Element | Document) => act(() => { at.dispatchEvent(new Event('scroll')); });
      scroll(document.querySelector('nav')!);
      await wait(0);
      expect(load).not.toHaveBeenCalled();
      scroll(document.querySelector('main')!);
      await wait(0);
      expect(shown()).toBeTruthy();
      expect(load).toHaveBeenCalledTimes(1);
      cleanup();
      vi.resetModules();
      M = await import('@/components/decision/AnswerPartsOnDemand');
      render(<M.AnswerPartsOnDemand {...props} load={load} />);
      scroll(document);
      await wait(0);
      expect(load).toHaveBeenCalledTimes(2);
    });

    it('are fetched at once when a save was refused because of one of them', async () => {
      const load = vi.fn(async () => ({ AnswerBoxes }));
      const { rerender } = render(<M.AnswerPartsOnDemand {...props} load={load} />);
      await wait(0);
      expect(load).not.toHaveBeenCalled();
      rerender(<M.AnswerPartsOnDemand {...props} load={load} errors={[{ field: 'parts.groups', message: 'Too long.' }]} />);
      await wait(0);
      expect(shown()).toBeTruthy();
    });

    it('stop waiting when the person leaves the answer', async () => {
      const load = vi.fn(async () => ({ AnswerBoxes }));
      const off = vi.spyOn(document, 'removeEventListener');
      render(<M.AnswerPartsOnDemand {...props} load={load} />).unmount();
      expect(stop).toHaveBeenCalled();
      expect(off).toHaveBeenCalledWith('scroll', expect.any(Function), true);
      off.mockRestore();
      expect(load).not.toHaveBeenCalled();
    });
  });

  it('are fetched at once, and said to load, for a person who has pressed something on the page, wherever they stand', async () => {
    vi.useRealTimers();
    vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} });
    Object.defineProperty(navigator, 'userActivation', { configurable: true, value: { hasBeenActive: true } });
    render(<M.AnswerPartsBlock {...props} />);
    expect(screen.getByRole('status').textContent).toBe(C.loading);
    await vi.waitFor(() => expect(shown()).toBeTruthy());
    Reflect.deleteProperty(navigator, 'userActivation');
    vi.unstubAllGlobals();
  });
  it('of a question that has only parts, bring no code of the boxes about decisions', async () => {
    vi.useRealTimers();
    const fetched = vi.fn();
    vi.doMock('@/components/decision/AnswerBoxes', () => { fetched(); return { AnswerBoxes: () => <p>About a decision</p> }; });
    const { AnswerPartsBlock } = M;
    const { rerender } = render(<AnswerPartsBlock {...props} />);
    await vi.waitFor(() => expect(shown()).toBeTruthy());
    expect(fetched).not.toHaveBeenCalled();
    const typed = screen.getByRole('group', { name: 'Which groups did you compare?' });
    rerender(<AnswerPartsBlock {...props} decisions={{ draft: { status: 'partly' }, data: {}, records: [], onDraft: () => {} } as never} />);
    expect(screen.getAllByRole('status')[0].textContent).toBe(C.loading);
    expect(await screen.findByText('About a decision')).toBeTruthy();
    // The parts that stood there are the same boxes, so nobody who types in one loses it.
    expect(shown()).toBe(typed);
    vi.doUnmock('@/components/decision/AnswerBoxes');
  });
  it('leave the focus with a person who went on typing while they were loaded again', async () => {
    let arrive: (m: { AnswerBoxes: typeof AnswerBoxes }) => void = () => {};
    const load = vi.fn<() => Promise<{ AnswerBoxes: typeof AnswerBoxes }>>().mockRejectedValueOnce(new Error('gone')).mockImplementation(() => new Promise((r) => { arrive = r; }));
    render(<><textarea aria-label="Reason" /><M.AnswerPartsOnDemand {...props} load={load} /></>);
    await wait(0);
    const button = screen.getByRole('button', { name: C.tryAgain });
    button.focus(); fireEvent.click(button);
    screen.getByLabelText('Reason').focus();
    await act(async () => { arrive({ AnswerBoxes }); });
    expect(shown()).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText('Reason'));
  });

  it('report nothing when the person leaves the answer before the time is up', async () => {
    const page = render(<M.AnswerPartsOnDemand {...props} load={() => new Promise(() => {})} />);
    await wait(5_000);
    page.unmount();
    await wait(10_000);
    expect(reported).not.toHaveBeenCalled();
  });

  it('are where the link of a refused box leads, on the page or not', async () => {
    const errors = [{ field: 'parts.groups', message: 'Type a number.' }];
    const value = { codes: {}, texts: { groups: 'Women\t120\t\nMen\tmany\t' } };
    render(<M.AnswerPartsOnDemand {...props} value={value} errors={errors} load={() => Promise.reject(new Error('gone'))} />);
    await wait(0);
    expect(document.getElementById('decision-part-groups-1-cases')).toBe(waiting());
    expect(waiting()?.textContent).toContain(C.notLoadedRefused);
  });

  it('give every refused box a place that its link leads to', async () => {
    const errors = [{ field: 'parts.groups', message: 'Type a number.' }, { field: 'parts.basis', message: 'Too long.' }];
    const value = { codes: {}, texts: { groups: 'Men\tmany\t' } };
    render(<M.AnswerPartsOnDemand {...props} value={value} errors={errors} load={() => Promise.reject(new Error('gone'))} />);
    await wait(0);
    for (const id of ['groups', 'basis'].map((x) => partTarget(question.answerParts!.find((q) => q.id === x), value.texts.groups)!)) {
      const place = document.getElementById(id);
      expect(place, id).toBeTruthy();
      place!.focus();
      expect(document.activeElement, id).toBe(place);
    }
  });

  it('are not put on the page after the person was told that they did not load', async () => {
    let arrive: (m: { AnswerBoxes: typeof AnswerBoxes }) => void = () => {};
    render(<M.AnswerPartsOnDemand {...props} load={() => new Promise((r) => { arrive = r; })} />);
    await wait(10_000);
    await act(async () => { arrive({ AnswerBoxes }); });
    expect(shown()).toBeNull();
    // The code is here now, so trying again needs no fetch.
    fireEvent.click(screen.getByRole('button', { name: C.tryAgain }));
    await wait(0);
    expect(shown()).toBeTruthy();
  });
});
