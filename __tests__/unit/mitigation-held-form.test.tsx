// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACTION_CARD_COPY as K, ACTION_FIELDS_COPY as A, ACTION_FORM_COPY as C, ACTION_REFUSALS } from '@/lib/findings/action/copy';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import { HELD_BY_MAX as SERVER_MAX } from '@/lib/findings/validate';
import { conflictAction, emptyMitigationValue, HELD_BY_MAX, isFormValue, mitigationFormErrors, mitigationRequestBody, valueOf, writeFailure, type MitigationFormValue } from '@/lib/findings/formRules';
import type { MitigationVersionView } from '@/types/api';

/** Who outside the team has to act first, in the form of a mitigation (FR-FND-03): offered, checked, sent only when it changed, and kept in a draft. */
const mocks = vi.hoisted(() => ({ refresh: vi.fn(), send: vi.fn(), report: vi.fn() }));
vi.mock('@/lib/client/reportClientError', () => ({ reportClientError: mocks.report }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: mocks.refresh, push: vi.fn() }) }));
vi.mock('@/lib/client/retrySafeWrite', async (original) => ({ ...(await original<typeof import('@/lib/client/retrySafeWrite')>()), sendWrite: mocks.send }));
const { MitigationForm } = await import('@/components/findings/MitigationForm');
beforeEach(() => { mocks.refresh.mockReset(); mocks.send.mockReset(); mocks.send.mockResolvedValue({ kind: 'not_saved', reason: 'network' }); window.localStorage.clear(); });
afterEach(cleanup);

const U = { userId: 'u1', name: 'Grace A.', formerMember: false };
const base = (over: Partial<MitigationVersionView> = {}): MitigationVersionView => ({
  id: 'mv2', mitigationId: 'm1', findingId: 'f1', versionNumber: 2, kind: 'action', what: 'Ask for the letter', dueDate: '2099-03-01', status: 'planned', owner: U, enteredBy: U,
  followsControl: null, closureNote: null, cancelReason: null, changeNote: null, evidence: [], erasedFields: [], receivedAt: '2026-12-02T08:00:00.000Z',
  heldBy: 'The ethics committee', askedOn: '2026-12-01', confirmation: null, ...over,
} as unknown as MitigationVersionView);
const filled = (over: Partial<MitigationFormValue> = {}): MitigationFormValue => ({ ...valueOf(base()), ...over });

describe('what the form sends', () => {
  it('leaves the field out of a new mitigation that depends on nobody, and of an update that did not change it', () => {
    expect('held' in mitigationRequestBody({ ...emptyMitigationValue(null), what: 'x' }, null)).toBe(false);
    expect('held' in mitigationRequestBody(filled({ what: 'Ask again' }), base())).toBe(false);
  });
  it('sends the party and the day, or no day', () => {
    const held = { on: true, by: ' The hospital ', askedOn: { day: '4', month: '12', year: '2026' } };
    expect(mitigationRequestBody({ ...emptyMitigationValue(null), held }, null).held).toEqual({ by: 'The hospital', askedOn: '2026-12-04' });
    expect(mitigationRequestBody(filled({ held: { ...held, askedOn: { day: '', month: '', year: '' } } }), base()).held).toEqual({ by: 'The hospital', askedOn: null });
  });
  it('sends null when it was taken off', () => {
    expect(mitigationRequestBody(filled({ held: { ...valueOf(base()).held!, on: false } }), base()).held).toBeNull();
  });
  it('keeps an erased name: nothing to correct, and nothing sent', () => {
    for (const askedOn of ['2026-12-01', null]) {
      const b = base({ heldBy: null, askedOn, erasedFields: ['heldBy'] } as Partial<MitigationVersionView>);
      expect(valueOf(b).held).toMatchObject({ on: true, by: '' });
      expect(mitigationFormErrors(valueOf(b), b)).toEqual([]);
      expect('held' in mitigationRequestBody(valueOf(b), b)).toBe(false);
    }
  });
});

describe('what the form checks', () => {
  it('has the limit of the server', () => { expect(HELD_BY_MAX).toBe(SERVER_MAX); });
  const D = { day: '4', month: '12', year: '2026' };
  const faults = (held: NonNullable<MitigationFormValue['held']>, today = '2026-12-30') => mitigationFormErrors(filled({ held }), base(), today);
  it('asks for the party, within its limit, and for a day that is a date and has come', () => {
    expect(faults({ on: true, by: ' ', askedOn: D })).toEqual([{ field: 'heldBy', message: A.heldBy }]);
    expect(faults({ on: true, by: 'x'.repeat(201), askedOn: D })).toEqual([{ field: 'heldBy', message: FINDINGS_COPY.tooLong(201, 200) }]);
    expect(faults({ on: true, by: 'The hospital', askedOn: { ...D, day: '' } })).toEqual([{ field: 'askedOn', message: A.askedOn }]);
    expect(faults({ on: true, by: 'The hospital', askedOn: D }, '2026-12-03')).toEqual([{ field: 'askedOn', message: A.askedOnLater }]);
    expect(faults({ on: true, by: 'The hospital', askedOn: D }, '2026-12-04')).toEqual([]);
  });
  it('checks nothing once the box is off', () => {
    expect(faults({ on: false, by: '', askedOn: { ...D, day: 'x' } })).toEqual([]);
  });
});

describe('a draft', () => {
  it('from before these boxes is still read, and one with a broken group is not', () => {
    const { held: _held, ...older } = filled();
    expect(isFormValue(older)).toBe(true);
    expect(mitigationFormErrors(older as MitigationFormValue, base())).toEqual([]);
    expect('held' in mitigationRequestBody(older as MitigationFormValue, base())).toBe(false);
    for (const held of [null, 'x', { on: true }, { on: true, by: 'x', askedOn: null }]) expect(isFormValue({ ...older, held }), JSON.stringify(held)).toBe(false);
  });
});

describe('under questions that do not ask for it', () => {
  it('is left out of what the form sends, and a refusal says that the page is out of date', async () => {
    const b = base();
    const held = { on: true, by: 'The hospital', askedOn: { day: '', month: '', year: '' } };
    expect('held' in mitigationRequestBody(filled({ held, heldTouched: true }), b, false)).toBe(false);
    expect(mitigationRequestBody(filled({ held, heldTouched: true }), b, true).held).toEqual({ by: 'The hospital', askedOn: null });
    expect(mitigationFormErrors(filled({ held: { ...held, by: '' }, heldTouched: true }), b, '2026-12-30', false)).toEqual([]);
    expect(writeFailure({ kind: 'rejected', status: 409, body: { error: 'x', code: 'not_offered' } } as never, 'Kept.')?.text).toBe(ACTION_REFUSALS.notOffered);
  });
});

describe('the boxes', () => {
  const at = (over: object = {}) => <MitigationForm orgSlug="org" projectId="p1" findingId="f1" base={null} owners={[U]} controls={[]} userId="u1" orgId="o1" asksHeld {...over} />;
  const tick = () => fireEvent.click(screen.getByRole('checkbox', { name: C.depends }));
  const box = (label: string) => screen.getByLabelText(label) as HTMLInputElement;
  const submit = async () => { await act(async () => { fireEvent.submit(screen.getByRole('form')); }); };
  it('are not offered where findings have no types', () => {
    render(at({ asksHeld: false }));
    expect(screen.queryByRole('checkbox', { name: C.depends })).toBeNull();
  });
  it('open once ticked, and take what is typed', async () => {
    render(at());
    expect(screen.queryByLabelText(C.heldBy)).toBeNull();
    tick();
    fireEvent.change(box(C.heldBy), { target: { value: 'The hospital' } });
    const g = within(screen.getByRole('group', { name: C.askedOn }));
    for (const [l, v] of [['Day', '4'], ['Month', '12'], ['Year', '2020']]) fireEvent.change(g.getByLabelText(l), { target: { value: v } });
    fireEvent.change(document.querySelector('textarea[name="what"]')!, { target: { value: 'Ask for the letter' } });
    fireEvent.change(document.querySelector('select[name="ownerUserId"]')!, { target: { value: 'u1' } });
    const due = within(screen.getByRole('group', { name: FINDINGS_COPY.mitigationForm.dueLegend }));
    for (const [l, v] of [['Day', '1'], ['Month', '3'], ['Year', '2099']]) fireEvent.change(due.getByLabelText(l), { target: { value: v } });
    await submit();
    expect(mocks.send.mock.calls[0][2]).toMatchObject({ held: { by: 'The hospital', askedOn: '2020-12-04' } });
  });
  it('are filled in on an update, and lead from the summary to the empty one', async () => {
    render(at({ base: base() }));
    expect((screen.getByRole('checkbox', { name: C.depends }) as HTMLInputElement).checked).toBe(true);
    expect(box(C.heldBy).value).toBe('The ethics committee');
    fireEvent.change(box(C.heldBy), { target: { value: '' } });
    await submit();
    expect(mocks.send).not.toHaveBeenCalled();
    const link = screen.getByRole('link', { name: A.heldBy });
    expect(document.getElementById(link.getAttribute('href')!.slice(1))).toBe(box(C.heldBy));
  });
  it('show the server\'s own sentence for a day that has not come there yet', async () => {
    mocks.send.mockResolvedValue({ kind: 'rejected', status: 422, body: { error: 'x', code: 'validation_failed', fields: [{ field: 'askedOn', message: A.askedOnLater }] } });
    render(at({ base: base() }));
    fireEvent.change(box(C.heldBy), { target: { value: 'The hospital' } });
    await submit();
    expect(screen.getByRole('link', { name: A.askedOnLater })).toBeTruthy();
  });
});

describe('a fault of the page after a reply', () => {
  it('is reported, and the person reads that the reply could not be shown', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.send.mockResolvedValue({ kind: 'saved', body: null });
    render(<MitigationForm orgSlug="org" projectId="p1" findingId="f1" base={base()} owners={[U]} controls={[]} userId="u1" orgId="o1" asksHeld />);
    await act(async () => { fireEvent.submit(screen.getByRole('form')); });
    expect(screen.getByRole('alert').textContent).toContain(FINDINGS_COPY.mitigationForm.replyNotShown(FINDINGS_COPY.failures.keptInForm));
    expect(mocks.report).toHaveBeenCalledWith({ kind: 'error', error: expect.any(TypeError) });
    quiet.mockRestore();
  });
});

describe('when somebody saved a newer version meanwhile', () => {
  const show = (b: MitigationVersionView) => render(<MitigationForm orgSlug="org" projectId="p1" findingId="f1" base={b} owners={[U]} controls={[]} userId="u1" orgId="o1" asksHeld />);
  const nobody = base({ heldBy: null, askedOn: null });
  const newer = base({ id: 'mv3', versionNumber: 3, enteredBy: { userId: 'u2', name: 'Okello B.', formerMember: false } });
  const conflict = async (b: MitigationVersionView, n: MitigationVersionView, edit: () => void) => {
    mocks.send.mockResolvedValueOnce({ kind: 'rejected', status: 409, body: { error: 'x', code: 'base_version_moved', current: n } });
    show(b); edit();
    await act(async () => { fireEvent.submit(screen.getByRole('form')); });
  };
  const text = () => fireEvent.change(document.querySelector('textarea[name="what"]')!, { target: { value: 'Ask twice' } });
  const press = async (name: string) => { await act(async () => { fireEvent.click(screen.getByRole('button', { name })); }); };
  const M = FINDINGS_COPY.mitigationForm;
  const rows = () => [...document.querySelectorAll('section p')].map((x) => x.textContent).filter((x) => x?.startsWith(M.newerVersion) || x?.startsWith(M.yours));

  it('shows on whom each version depends, and keeps the newer one\'s where the person did not touch it', async () => {
    await conflict(nobody, newer, text);
    for (const r of rows()) expect(r).toContain('Depends on: The ethics committee, asked on 1 Dec 2026');
    expect(rows()).toHaveLength(2);
    await press(M.saveMine);
    expect(mocks.send.mock.calls[1][2]).toMatchObject({ what: 'Ask twice' });
    expect(mocks.send.mock.calls[1][2]).not.toHaveProperty('held');
  });
  it('keeps it in the form too, when the person edits first', async () => {
    await conflict(nobody, newer, text);
    await press(M.editMine);
    expect((screen.getByLabelText(C.heldBy) as HTMLInputElement).value).toBe('The ethics committee');
  });
  it('sends what the person changed, and says in the view that it is taken off', async () => {
    await conflict(base(), newer, () => fireEvent.click(screen.getByRole('checkbox', { name: C.depends })));
    expect(rows()[0]).toContain('Depends on: The ethics committee');
    expect(rows()[1]).toContain('Depends on nobody outside the team');
    await press(M.saveMine);
    expect(mocks.send.mock.calls[1][2]).toMatchObject({ held: null });
  });
  it('says nothing of it where no version depends on anybody', async () => {
    await conflict(nobody, base({ heldBy: null, askedOn: null, versionNumber: 3 }), text);
    expect(rows().join(' ')).not.toContain('Depends on');
  });
  it('says that the newer version took the party off, and that this one follows it', async () => {
    await conflict(base(), base({ heldBy: null, askedOn: null, versionNumber: 3 }), text);
    expect(rows()[0]).toContain('Depends on nobody outside the team.');
    expect(rows()[1]).toContain(`Depends on nobody outside the team. ${K.asNewer}`);
  });
  it('says where a party is the newer version\'s, and not where it is the person\'s own', async () => {
    await conflict(nobody, newer, text);
    expect(rows()[1]).toContain(K.asNewer);
    cleanup(); window.localStorage.clear();
    await conflict(base(), newer, () => fireEvent.change(screen.getByLabelText(C.heldBy), { target: { value: 'The hospital' } }));
    expect(rows()[1]).toContain('Depends on: The hospital');
    expect(rows()[1]).not.toContain(K.asNewer);
  });
  it.each([
    ['name', () => fireEvent.change(screen.getByLabelText(C.heldBy), { target: { value: 'The hospital' } }), { by: 'The hospital', askedOn: '2026-12-01' }],
    ['day', () => fireEvent.change(within(screen.getByRole('group', { name: C.askedOn })).getByLabelText('Day'), { target: { value: '2' } }), { by: 'The ethics committee', askedOn: '2026-12-02' }],
  ])('sends the %s that the person typed, not the newer version\'s party', async (_what, edit, held) => {
    await conflict(base(), base({ heldBy: 'The ministry', askedOn: null, versionNumber: 3 }), edit);
    await press(M.saveMine);
    expect(mocks.send.mock.calls[1][2]).toMatchObject({ held });
  });
  it('keeps the newer one\'s party when the answer to the save is lost and the page is loaded again', async () => {
    await conflict(nobody, newer, text);
    await press(M.saveMine);
    cleanup();
    show(newer);
    await act(async () => {});
    expect((screen.getByLabelText(C.heldBy) as HTMLInputElement).value).toBe('The ethics committee');
    await act(async () => { fireEvent.submit(screen.getByRole('form')); });
    expect(mocks.send.mock.calls.at(-1)![2]).toMatchObject({ what: 'Ask twice' });
    expect(mocks.send.mock.calls.at(-1)![2]).not.toHaveProperty('held');
  });
  it('counts a box that was ticked and unticked as left alone', async () => {
    const box = () => screen.getByRole('checkbox', { name: C.depends });
    await conflict(nobody, newer, () => { text(); fireEvent.click(box()); fireEvent.click(box()); });
    await press(M.saveMine);
    expect(mocks.send.mock.calls[1][2]).not.toHaveProperty('held');
  });
  it('says of a box left empty that nobody is named yet, and of an erased name that it was erased', async () => {
    show(nobody);
    text();
    fireEvent.click(screen.getByRole('checkbox', { name: C.depends }));
    await act(async () => {});
    cleanup();
    show(base({ heldBy: null, askedOn: '2026-12-01', erasedFields: ['heldBy'], versionNumber: 3 } as Partial<MitigationVersionView>));
    await act(async () => {});
    expect(rows()[0]).toContain(K.dependsErased);
    expect(rows()[1]).toContain(K.dependsUnnamed);
    expect(rows()[1]).not.toContain(K.dependsErased);
  });
  it('puts the focus on the form\'s heading when the view of two versions closes into it', async () => {
    for (const name of [M.editMine, M.discardMine]) {
      await conflict(nobody, newer, text);
      expect(document.activeElement?.textContent).toBe(M.conflictHeading);
      await press(name);
      expect(document.activeElement?.textContent, name).toBe(M.updateHeading);
      cleanup(); window.localStorage.clear();
    }
  });
  it('knows after a reload what the person had touched', () => {
    const v: MitigationFormValue = { ...valueOf(nobody), what: 'Ask twice' };
    expect(conflictAction('save_mine', newer, JSON.parse(JSON.stringify(v))).value.held).toEqual(valueOf(newer).held);
    expect(conflictAction('save_mine', newer, JSON.parse(JSON.stringify({ ...v, heldTouched: true }))).value.held).toEqual(v.held);
    expect(isFormValue({ ...v, heldTouched: true })).toBe(true);
    expect(isFormValue({ ...v, heldTouched: 'yes' })).toBe(false);
  });
});
