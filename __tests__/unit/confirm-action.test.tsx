// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACTION_CONFIRM_COPY as C, ACTION_REFUSALS } from '@/lib/findings/action/copy';
import { FINDINGS_COPY } from '@/lib/findings/copy';

/** A second person's confirmation that a mitigation was done (FR-FND-04): what it sends, and that a refusal and a saved line outlive the refresh. */
const mocks = vi.hoisted(() => ({ refresh: vi.fn(), send: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: mocks.refresh, push: vi.fn() }) }));
vi.mock('@/lib/client/retrySafeWrite', async (original) => ({ ...(await original<typeof import('@/lib/client/retrySafeWrite')>()), sendWrite: mocks.send }));
const { ConfirmAction } = await import('@/components/findings/ConfirmAction');
beforeEach(() => { mocks.refresh.mockReset(); mocks.send.mockReset(); mocks.send.mockResolvedValue({ kind: 'saved', status: 201, body: {} }); });
afterEach(cleanup);

const at = (over: object = {}) => <ConfirmAction url="/api/x/confirmation" about="Ask for the letter" versionNumber={3} offered records={[{ id: 'e1', name: 'letter.pdf' }]} {...over} />;
const press = async (name: string | RegExp) => { await act(async () => { fireEvent.click(screen.getByRole('button', { name })); }); };
const open = () => press(new RegExp(`^${C.open}`));
const sent = () => (mocks.send.mock.calls.at(-1) as [string, string, Record<string, unknown>]);
const refuse = (status: number, code: string) => mocks.send.mockResolvedValueOnce({ kind: 'rejected', status, body: { error: 'x', code, current: { versionNumber: 4 } } });

describe('confirming', () => {
  it('names the mitigation in the button, for a list with several', () => {
    render(at());
    expect(screen.getByRole('button').textContent).toBe(`${C.open}: Ask for the letter`);
  });
  it('sends the version on screen and the record that was chosen, and says that it is saved', async () => {
    const page = render(at());
    await open();
    expect(document.activeElement).toBe(screen.getByRole('combobox'));
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'e1' } });
    await press(C.submit);
    expect(sent().slice(0, 2)).toEqual(['/api/x/confirmation', 'POST']);
    expect(sent()[2]).toMatchObject({ versionNumber: 3, evidenceId: 'e1' });
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
    page.rerender(at({ offered: false }));
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByRole('status').textContent).toBe(C.saved);
    expect(document.activeElement).toBe(screen.getByRole('status'));
  });
  it('offers the button again, without the saved line, when a newer version is there to confirm', async () => {
    const page = render(at());
    await open(); await press(C.submit);
    page.rerender(at({ offered: false }));
    page.rerender(at({ versionNumber: 5 }));
    expect(screen.queryByText(C.saved)).toBeNull();
    await open(); await press(C.submit);
    expect(sent()[2]).toMatchObject({ versionNumber: 5 });
    expect(screen.getByText(C.saved)).toBeTruthy();
  });
  it('shows the server\'s sentence for the record that it refused', async () => {
    render(at());
    await open();
    mocks.send.mockResolvedValueOnce({ kind: 'rejected', status: 422, body: { error: 'x', code: 'validation_failed', fields: [{ field: 'evidenceId', message: FINDINGS_COPY.fields.evidenceIds }] } });
    await press(C.submit);
    expect(screen.getByRole('alert').textContent).toBe(FINDINGS_COPY.fields.evidenceIds);
  });
  it('sends no record where none was chosen, and asks for none where the mitigation has none', async () => {
    const page = render(at());
    await open(); await press(C.submit);
    expect(sent()[2]).toMatchObject({ evidenceId: null });
    page.unmount();
    render(at({ records: [] }));
    await open();
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.getByRole('form').contains(document.activeElement)).toBe(true);
  });
  it('gives the focus back on Cancel and sends nothing', async () => {
    render(at());
    await open(); await press(C.cancel);
    expect(mocks.send).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(screen.getByRole('button'));
  });
  it('on a newer version: loads the page again, and confirms that version only at the next press', async () => {
    const page = render(at());
    await open();
    refuse(409, 'base_version_moved');
    await press(C.submit);
    expect(screen.getByRole('alert').textContent).toBe(C.moved);
    expect(document.activeElement).toBe(screen.getByRole('alert'));
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
    page.rerender(at({ versionNumber: 4 }));
    await press(C.submit);
    expect(sent()[2]).toMatchObject({ versionNumber: 4 });
  });
  it('an open form keeps to the version that was read, when the page loads again for another reason', async () => {
    const page = render(at());
    await open();
    page.rerender(at({ versionNumber: 4 }));
    await press(C.submit);
    expect(sent()[2]).toMatchObject({ versionNumber: 3 });
  });
  it.each([['own_action', ACTION_REFUSALS.own], ['already_confirmed', ACTION_REFUSALS.already], ['action_not_done', ACTION_REFUSALS.notDone]])('%s: says why, and the refresh leaves the line and takes the button', async (code, line) => {
    const page = render(at());
    await open();
    refuse(409, code);
    await press(C.submit);
    expect(screen.getByRole('alert').textContent).toBe(line);
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
    page.rerender(at({ offered: false }));
    expect(screen.getByRole('alert').textContent).toBe(line);
    expect(screen.queryByRole('button', { name: C.submit })).toBeNull();
    await press(C.cancel);
    expect(screen.queryByRole('form')).toBeNull();
  });
  it('a record that is gone is not sent', async () => {
    const page = render(at());
    await open();
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'e1' } });
    page.rerender(at({ records: [] }));
    await press(C.submit);
    expect(sent()[2]).toMatchObject({ evidenceId: null });
  });
  it('a cut connection keeps the form, and the next press is the same request', async () => {
    render(at());
    await open();
    mocks.send.mockResolvedValueOnce({ kind: 'not_saved', reason: 'network' });
    await press(C.submit);
    const first = sent()[2].requestId;
    expect(screen.getByRole('alert').textContent).toContain(C.submit);
    await press(C.submit);
    expect(sent()[2].requestId).toBe(first);
  });
});
