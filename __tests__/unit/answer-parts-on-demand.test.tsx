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
  let AnswerPartFields: typeof import('@/components/decision/AnswerPartFields')['AnswerPartFields'];
  beforeEach(async () => {
    vi.resetModules();
    M = await import('@/components/decision/AnswerPartsOnDemand');
    ({ AnswerPartFields } = await import('@/components/decision/AnswerPartFields'));
    vi.useFakeTimers(); reported.mockClear();
  });
  afterEach(() => { cleanup(); vi.useRealTimers(); });

  it('say that they are loading, then show with what they hold, and are there at once the next time', async () => {
    const load = vi.fn(async () => ({ AnswerPartFields }));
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
    const load = vi.fn<() => Promise<{ AnswerPartFields: typeof AnswerPartFields }>>().mockImplementationOnce(bad).mockResolvedValue({ AnswerPartFields });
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

  it('leave the focus with a person who went on typing while they were loaded again', async () => {
    let arrive: (m: { AnswerPartFields: typeof AnswerPartFields }) => void = () => {};
    const load = vi.fn<() => Promise<{ AnswerPartFields: typeof AnswerPartFields }>>().mockRejectedValueOnce(new Error('gone')).mockImplementation(() => new Promise((r) => { arrive = r; }));
    render(<><textarea aria-label="Reason" /><M.AnswerPartsOnDemand {...props} load={load} /></>);
    await wait(0);
    const button = screen.getByRole('button', { name: C.tryAgain });
    button.focus(); fireEvent.click(button);
    screen.getByLabelText('Reason').focus();
    await act(async () => { arrive({ AnswerPartFields }); });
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
    let arrive: (m: { AnswerPartFields: typeof AnswerPartFields }) => void = () => {};
    render(<M.AnswerPartsOnDemand {...props} load={() => new Promise((r) => { arrive = r; })} />);
    await wait(10_000);
    await act(async () => { arrive({ AnswerPartFields }); });
    expect(shown()).toBeNull();
    // The code is here now, so trying again needs no fetch.
    fireEvent.click(screen.getByRole('button', { name: C.tryAgain }));
    await wait(0);
    expect(shown()).toBeTruthy();
  });
});
