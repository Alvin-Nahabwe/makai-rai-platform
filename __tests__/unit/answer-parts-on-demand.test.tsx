// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AnswerPartFieldsProps } from '@/components/decision/AnswerPartFields';
import { loadContent } from '@/lib/content/loader';
import { DECISION_FORM_COPY } from '@/lib/decision/form/copy';

/** The boxes that "Yes" and "Partly" ask for: their code is fetched when one of these is chosen, beside a form that goes on working. */
const reported = vi.hoisted(() => vi.fn());
vi.mock('@/lib/client/reportClientError', () => ({ reportClientError: reported }));
const C = DECISION_FORM_COPY.parts;
const question = loadContent('0.0.5-fixture').questions.get('Q-PP-18')!;
const props: AnswerPartFieldsProps = { parts: question.answerParts!, value: { codes: {}, texts: { groups: 'Women\t120\t' } }, errors: [], disabled: false, prints: undefined, onChange: () => {} };
const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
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
    expect(screen.getByRole('status').textContent).toBe(C.loading);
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
    render(<M.AnswerPartsOnDemand {...props} load={load} />);
    await wait(ms);
    expect(screen.getByRole('status').textContent).toContain(C.notLoaded);
    expect(reported).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: C.tryAgain }));
    expect(screen.getByRole('status').textContent).toBe(C.loading);
    await wait(0);
    expect(shown()).toBeTruthy();
    expect(document.activeElement?.textContent).toContain(C.heading);
  });

  it('are where the link of a refused box leads, on the page or not', async () => {
    const errors = [{ field: 'parts.groups', message: 'Type a number.' }];
    const value = { codes: {}, texts: { groups: 'Women\t120\t\nMen\tmany\t' } };
    render(<M.AnswerPartsOnDemand {...props} value={value} errors={errors} load={() => Promise.reject(new Error('gone'))} />);
    await wait(0);
    expect(document.getElementById('decision-part-groups-1-cases')).toBe(screen.getByRole('status'));
    fireEvent.click(screen.getByRole('button', { name: C.tryAgain }));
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
