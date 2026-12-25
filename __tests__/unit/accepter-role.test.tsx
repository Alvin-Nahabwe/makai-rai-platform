import type { ReactElement, ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { AcceptedRiskView, UserRef } from '@/types/api';
import type { OrgRole } from '@prisma/client';
import { OUTSIDE_ROLES } from '@/types/record';
import { AcceptedSaved, AcceptedSentence, AcceptRiskForm, type AcceptRiskFormProps } from '@/components/findings/AcceptRiskForm';
import { FindingActions, StatusLine } from '@/components/findings/FindingActions';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import { KEPT_IN_FORM } from '@/lib/findings/formRules';
import { accepterClause, accepterLine, OUTSIDE_ROLE_LABELS } from '@/lib/findings/labels';

/**
 * Step 0, R4: a member who accepted a risk is named with the organisation role stored with the acceptance, said to be
 * the role at the time. The environment is `node`, so the form is driven through a stubbed `react` whose state persists
 * between calls, as __tests__/unit/saved-arrival.test.tsx does.
 */

type Harness = { cells: unknown[]; index: number };
let harness: Harness | null = null;
const send = vi.hoisted(() => vi.fn());
const refresh = vi.hoisted(() => vi.fn());
const report = vi.hoisted(() => vi.fn());
vi.mock('@/lib/client/reportClientError', () => ({ reportClientError: report }));

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>();
  return {
    ...actual,
    useId: (() => (harness ? ':r0:' : actual.useId())) as typeof actual.useId,
    useCallback: ((fn: () => void, deps: readonly unknown[]) => (harness ? fn : actual.useCallback(fn, deps))) as typeof actual.useCallback,
    useRef: ((init: unknown) => {
      if (!harness) return actual.useRef(init);
      const at = harness.index;
      harness.index += 1;
      if (!(at in harness.cells)) harness.cells[at] = { current: init };
      return harness.cells[at];
    }) as typeof actual.useRef,
    useEffect: ((effect: () => void, deps?: readonly unknown[]) => (harness ? undefined : actual.useEffect(effect, deps))) as typeof actual.useEffect,
    useState: ((init: unknown) => {
      if (!harness) return actual.useState(init);
      const h = harness;
      const at = h.index;
      h.index += 1;
      if (!(at in h.cells)) h.cells[at] = init;
      return [h.cells[at], (v: unknown) => { h.cells[at] = typeof v === 'function' ? (v as (was: unknown) => unknown)(h.cells[at]) : v; }];
    }) as typeof actual.useState,
  };
});
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh }) }));
vi.mock('@/components/findings/FindingActions', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/components/findings/FindingActions')>()),
  useFindingWrite: () => ({ phase: 'idle', failure: null, send, clearFailure: () => {} }),
}));

afterEach(() => { harness = null; send.mockReset(); refresh.mockReset(); report.mockReset(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const ROLE_WORDS: Array<[OrgRole, string]> = [['owner', 'Owner'], ['admin', 'Admin'], ['assessor', 'Assessor'], ['reviewer', 'Reviewer'], ['viewer', 'Viewer']];
const person = (name: string, over: Partial<UserRef> = {}): UserRef => ({ userId: `u-${name}`, name, formerMember: false, ...over });
const by = (user: UserRef): AcceptedRiskView['acceptedBy'] => ({ kind: 'member', user });

describe('the words for who accepted a risk', () => {
  it.each(ROLE_WORDS)('a member stored as %s is named with "%s in the organisation at the time"', (role, word) => {
    expect(accepterLine({ acceptedBy: by(person('Kato')), accepterRole: role })).toBe(`Kato, ${word} in the organisation at the time`);
    expect(accepterClause('member', role)).toBe(`, ${word} in the organisation at the time`);
  });

  it('a member with no stored role is the name alone', () => {
    expect(accepterLine({ acceptedBy: by(person('Kato')), accepterRole: null })).toBe('Kato');
    expect(accepterClause('member', null)).toBe('');
  });

  it.each([[undefined], [''], ['Owner'], ['superadmin'], ['toString'], ['__proto__']])('refuses the stored value %j, which is not a role, instead of printing it', (value) => {
    const bad = value as unknown as OrgRole;
    expect(() => accepterClause('member', bad)).toThrow(/no word for the accepter's role/);
    expect(() => accepterLine({ acceptedBy: by(person('Kato')), accepterRole: bad })).toThrow(/no word for the accepter's role/);
  });

  it.each(OUTSIDE_ROLES.map((r) => [r]))('the outside role %s prints its label alone, whatever role is stored beside it', (role) => {
    expect(accepterLine({ acceptedBy: { kind: 'outside_role', role }, accepterRole: null })).toBe(OUTSIDE_ROLE_LABELS[role]);
    expect(accepterLine({ acceptedBy: { kind: 'outside_role', role }, accepterRole: 'owner' })).toBe(OUTSIDE_ROLE_LABELS[role]);
  });
});

describe('the acceptance form', () => {
  const KATO = person('Kato');
  const VIEWER = person('Olive');
  const names = new Map([[KATO.userId, KATO.name]]);
  const choice = { kind: 'member' as const, userId: KATO.userId };

  it('both sentences put the clause after the name and outside <bdi>, so a direction control in the name cannot reorder it', () => {
    const hostile = new Map([[KATO.userId, 'Ev\u202Eil']]);
    expect(renderToStaticMarkup(<AcceptedSentence choice={choice} names={hostile} clause={accepterClause('member', 'viewer')} />))
      .toBe('The finding will show as &quot;Closed by an accepted risk (<bdi>Ev\u202Eil</bdi>, Viewer in the organisation at the time)&quot;.');
    expect(renderToStaticMarkup(<AcceptedSaved choice={choice} names={hostile} clause={accepterClause('member', 'viewer')} />))
      .toBe('Closed by an accepted risk (<bdi>Ev\u202Eil</bdi>, Viewer in the organisation at the time).');
  });

  it('with no stored role, and for an outside role, the sentences are as they were', () => {
    expect(renderToStaticMarkup(<AcceptedSaved choice={choice} names={names} clause={accepterClause('member', null)} />)).toBe('Closed by an accepted risk (<bdi>Kato</bdi>).');
    expect(renderToStaticMarkup(<AcceptedSentence choice={{ kind: 'outside_role', role: 'funder' }} names={names} clause={accepterClause('outside_role', null)} />))
      .toBe('The finding will show as &quot;Closed by an accepted risk (<bdi>Funder</bdi>)&quot;.');
  });

  // Every element below the form's root whose props carry `key`.
  type El = ReactElement<Record<string, unknown>>;
  const elements = (n: unknown): El[] => {
    if (Array.isArray(n)) return n.flatMap(elements);
    if (typeof n !== 'object' || n === null || !('props' in n)) return [];
    const el = n as El;
    return [el, ...elements(el.props.children)];
  };
  const FORM: AcceptRiskFormProps = { orgSlug: 'o', projectId: 'p', findingId: 'f', mode: 'accept', viewer: VIEWER, members: [{ ...KATO, role: 'viewer' }, { ...VIEWER, role: 'owner' }] };
  const mounted = (props: Partial<AcceptRiskFormProps> = {}) => {
    const h: Harness = { cells: [], index: 0 };
    const saved: ReactNode[] = [];
    const draw = (): El => {
      harness = h; h.index = 0;
      const tree = AcceptRiskForm({ ...FORM, onAccepted: (t) => { saved.push(t); }, ...props }) as El;
      harness = null;
      return tree;
    };
    const preview = () => renderToStaticMarkup(<>{elements(draw()).filter((e) => e.type === AcceptedSentence)}</>);
    const choose = (value: string) => (elements(draw()).find((e) => e.props.name === 'acceptedBy')!.props.onChange as (e: unknown) => void)({ target: { value } });
    const giveReason = (value: string) => {
      const field = elements(draw()).find((e) => String(e.props.id).endsWith('-reason'))!;
      const area = (field.props.render as (a: object) => El)({});
      (area.props.onChange as (e: unknown) => void)({ target: { value } });
    };
    const submit = async () => {
      (draw().props.onSubmit as (e: unknown) => void)({ preventDefault: () => {} });
      await new Promise((r) => setTimeout(r, 0));
    };
    const alerts = () => elements(draw()).filter((e) => e.props.role === 'alert').map((e) => renderToStaticMarkup(e));
    const cancel = () => (elements(draw()).find((e) => e.props.variant === 'secondary')!.props.onClick as () => void)();
    const open = () => (draw().props.onClick as () => void)();   // "Keep the risk accepted" stands closed behind its button
    const note = (value: string) => {
      const field = elements(draw()).find((e) => String(e.props.id).endsWith('-lookAgainNote'))!;
      ((field.props.render as (a: object) => El)({}).props.onChange as (e: unknown) => void)({ target: { value } });
    };
    const busy = () => elements(draw()).find((e) => e.props.type === 'submit')!.props.busy;
    return { preview, choose, giveReason, submit, saved, alerts, cancel, draw, open, note, busy };
  };

  it('the preview gives the role the chosen member holds now, and nothing while nobody is chosen', () => {
    const f = mounted();
    expect(f.preview()).toBe('');
    f.choose(`member:${KATO.userId}`);
    expect(f.preview()).toContain('(<bdi>Kato</bdi>, Viewer in the organisation at the time)');
    f.choose(`member:${VIEWER.userId}`);
    expect(f.preview()).toContain('(<bdi>Olive</bdi>, Owner in the organisation at the time)');
    f.choose('outside:funder');
    expect(f.preview()).toContain('(<bdi>Funder</bdi>)');
  });

  it.each([
    ['another role than the one previewed', 'reviewer', '(<bdi>Kato</bdi>, Reviewer in the organisation at the time).'],
    ['no role', null, '(<bdi>Kato</bdi>).'],
  ])('the saved sentence gives what the server stored: %s', async (_what, accepterRole, expected) => {
    const f = mounted();
    f.choose(`member:${KATO.userId}`);
    f.giveReason('Low impact.');
    send.mockResolvedValue({ status: 201, body: { acceptedBy: by(KATO), accepterRole } });
    await f.submit();
    expect(send).toHaveBeenCalledTimes(1);
    expect(f.saved).toHaveLength(1);
    expect(renderToStaticMarkup(<>{f.saved[0]}</>)).toContain(expected);
  });

  const NOT_SHOWN = `<p role="alert" class="finding-alert">${FINDINGS_COPY.mitigationForm.replyNotShown(KEPT_IN_FORM)}</p>`;
  const NOT_SHOWN_OUTCOME = 'The reply could not be shown, so this may or may not be saved. Copy anything you typed, then reload the page to see.';
  const filled = (props: Partial<AcceptRiskFormProps> = {}) => {
    const f = mounted(props);
    if (props.mode === 'keep_accepted') { f.open(); f.note('Read the minutes.'); }
    f.choose(`member:${KATO.userId}`);
    f.giveReason('Low impact.');
    return f;
  };

  it.each([
    ['no body (204)', undefined],
    ['null', null],
    ['an empty object', {}],
    ['no accepter', { accepterRole: 'viewer' }],
    ['an accepter of no kind', { acceptedBy: {}, accepterRole: null }],
    ['another kind of accepter than the one sent', { acceptedBy: { kind: 'outside_role', role: 'funder' }, accepterRole: null }],
    ['no role field', { acceptedBy: by(KATO) }],
    ['another member than the one sent', { acceptedBy: by(VIEWER), accepterRole: 'owner' }],
    ['a role that is not one', { acceptedBy: by(KATO), accepterRole: 'superadmin' }],
  ])('a success status whose reply holds %s hands the parent the outcome without a word about the form, reports the fault, and refreshes first', async (_what, body) => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const f = filled({ onAccepted: (t) => { f.saved.push(t); expect(refresh).toHaveBeenCalledTimes(1); } });
    send.mockResolvedValue({ status: 201, body });
    await f.submit();
    expect(f.saved).toEqual([NOT_SHOWN_OUTCOME]);
    expect(f.alerts()).toEqual([]);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledTimes(1);
    expect(report.mock.calls).toEqual([[{ kind: 'error', error: expect.any(Error) }]]);
  });

  it('a reply about another outside role than the one sent is refused, and one about the same role is shown', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const reply = (role: string) => ({ status: 201, body: { acceptedBy: { kind: 'outside_role', role }, accepterRole: null } });
    const other = filled();
    other.choose('outside:funder');
    send.mockResolvedValue(reply('supervisor'));
    await other.submit();
    expect(other.saved).toEqual([NOT_SHOWN_OUTCOME]);
    const same = filled();
    same.choose('outside:funder');
    send.mockResolvedValue(reply('funder'));
    await same.submit();
    expect(renderToStaticMarkup(<>{same.saved[0]}</>)).toBe('Closed by an accepted risk (<bdi>Funder</bdi>).');
  });

  it('with no parent to hand it to, an unreadable reply shows the form\'s own error line', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const f = filled({ onAccepted: undefined });
    send.mockResolvedValue({ status: 201, body: {} });
    await f.submit();
    expect(f.alerts()).toEqual([NOT_SHOWN]);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('an error thrown by the send shows the error line; no success status came, so nothing is refreshed', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const f = filled();
    const fault = new TypeError('the browser has no crypto.randomUUID');
    send.mockRejectedValue(fault);
    await f.submit();
    expect(f.alerts()).toEqual([NOT_SHOWN]);
    expect(f.saved).toEqual([]);
    expect(refresh).not.toHaveBeenCalled();
    expect(log.mock.calls[0]).toContain(fault);
    expect(report.mock.calls).toEqual([[{ kind: 'error', error: fault }]]);
    expect(f.busy()).toBe(false);
  });

  it('after a send that threw, the error line goes at the next send and at Cancel', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const f = filled();
    send.mockRejectedValueOnce(new Error('fault'));
    await f.submit();
    expect(f.alerts()).toHaveLength(1);
    send.mockResolvedValueOnce(null);
    await f.submit();
    expect(send).toHaveBeenCalledTimes(2);
    expect(f.alerts()).toEqual([]);
    send.mockRejectedValueOnce(new Error('fault'));
    await f.submit();
    expect(f.alerts()).toHaveLength(1);
    f.cancel();
    expect(f.alerts()).toEqual([]);
  });

  describe.each([['a good reply', { acceptedBy: by(KATO), accepterRole: 'viewer' }], ['a malformed reply', {}]])('"Keep the risk accepted" after %s', (_what, body) => {
    it('a second press sends nothing, and the button stays busy', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const f = filled({ mode: 'keep_accepted' });
      send.mockResolvedValue({ status: 201, body });
      expect(f.busy()).toBe(false);
      await f.submit();
      expect(f.busy()).toBe(true);
      await f.submit();
      expect(send).toHaveBeenCalledTimes(1);
      expect(f.saved).toHaveLength(1);
      expect(refresh).toHaveBeenCalledTimes(1);
    });

    it('a second press on the form as it was drawn before the reply sends nothing either', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const f = filled({ mode: 'keep_accepted' });
      send.mockResolvedValue({ status: 201, body });
      const drawnBefore = f.draw().props.onSubmit as (e: unknown) => void;   // its state still says nothing is stored
      drawnBefore({ preventDefault: () => {} });
      await new Promise((r) => setTimeout(r, 0));
      drawnBefore({ preventDefault: () => {} });
      await new Promise((r) => setTimeout(r, 0));
      expect(send).toHaveBeenCalledTimes(1);
    });

    it('Cancel does not make the form ready to send again: opened and filled once more, a press sends nothing', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.stubGlobal('requestAnimationFrame', () => 0);
      const f = filled({ mode: 'keep_accepted' });
      send.mockResolvedValue({ status: 201, body });
      await f.submit();
      f.cancel();
      f.open();
      f.note('Read the minutes again.');
      f.choose(`member:${KATO.userId}`);
      f.giveReason('Still low impact.');
      await f.submit();
      expect(send).toHaveBeenCalledTimes(1);
      expect(f.busy()).toBe(true);
    });
  });

  it('an unreadable reply replaces "Reopened." in the finding\'s status line, which outlives the form', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const page: Harness = { cells: [], index: 0 };
    const actions = (): El => {
      harness = page; page.index = 0;
      const tree = FindingActions({
        orgSlug: 'o', projectId: 'p', findingId: 'f', findingTitle: 'T', closed: true, withdrawn: false, canReopen: true, canWithdraw: false,
        cannotAccept: null, cannotReopen: null, acceptForm: <AcceptRiskForm {...FORM} />,
      }) as El;
      harness = null;
      return tree;
    };
    const status = () => elements(actions()).find((e) => e.type === StatusLine)!.props.children;
    // The finding is reopened through its own form first.
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ id: 'e1' }), { status: 201 }));
    (elements(actions()).find((e) => e.props.children === FINDINGS_COPY.actions.reopenTrigger)!.props.onClick as () => void)();
    const reason = elements(actions()).find((e) => typeof e.props.render === 'function')!;
    ((reason.props.render as (a: object) => El)({}).props.onChange as (e: unknown) => void)({ target: { value: 'New facts.' } });
    (elements(actions()).find((e) => e.type === 'form')!.props.onSubmit as (e: unknown) => void)({ preventDefault: () => {} });
    await vi.waitFor(() => expect(status()).toBe('Reopened.'));

    const form = elements(actions()).find((e) => e.type === AcceptRiskForm)!;
    const f = filled({ onAccepted: form.props.onAccepted as AcceptRiskFormProps['onAccepted'] });
    send.mockResolvedValue({ status: 201, body: {} });
    await f.submit();
    expect(status()).toBe(NOT_SHOWN_OUTCOME);
  });

  it('a refused send keeps its own path: no second error line, and no refresh', async () => {
    const f = filled();
    send.mockResolvedValue(null);
    await f.submit();
    expect(f.alerts()).toEqual([]);
    expect(refresh).not.toHaveBeenCalled();
  });
});
