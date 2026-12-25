import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { FailureText } from '@/components/findings/FindingActions';
import { MitigationConflictView, MitigationForm } from '@/components/findings/MitigationForm';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import type { SendOutcome } from '@/lib/client/retrySafeWrite';
import type { MitigationVersionView } from '@/types/api';

/**
 * After a lost reply or a server fault, the line says how to try again. The view of two versions (7.4.4) has no Retry button, so
 * there the line names "Save my version"; the form has a Retry button and says "Select Retry." vitest runs in `node` with no DOM,
 * so the form is called as a function over a stubbed `react` (state and refs persist between calls, effects do not run), and its
 * buttons are pressed through the props of the elements it returns.
 */
const harness = vi.hoisted(() => ({ states: [] as unknown[], refs: [] as Array<{ current: unknown }>, state: 0, ref: 0, outcomes: [] as unknown[], sends: 0, duringSend: null as ((o: { onSlow: () => void }) => void) | null }));

vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react')>()),
  useState: (first: unknown) => {
    const at = harness.state++;
    if (!(at in harness.states)) harness.states[at] = typeof first === 'function' ? (first as () => unknown)() : first;
    return [harness.states[at], (next: unknown) => { harness.states[at] = typeof next === 'function' ? (next as (was: unknown) => unknown)(harness.states[at]) : next; }];
  },
  useRef: (first: unknown) => {
    const at = harness.ref++;
    harness.refs[at] ??= { current: first };
    return harness.refs[at];
  },
  useMemo: (make: () => unknown) => make(),
  useCallback: (fn: unknown) => fn,
  useEffect: () => {},
  useId: () => ':r0:',
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {} }) }));
vi.mock('@/lib/client/retrySafeWrite', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/client/retrySafeWrite')>()),
  sendWrite: async (...sent: unknown[]) => {
    harness.sends += 1;
    if (harness.duringSend !== null) harness.duringSend(sent[3] as { onSlow: () => void });
    return harness.outcomes.shift();
  },
}));

const version = (n: number): MitigationVersionView => ({
  id: `mv${n}`, mitigationId: 'm1', findingId: 'f1', versionNumber: n, what: 'Relabel the class', dueDate: '2026-11-10', status: 'planned',
  owner: { userId: 'u-joseph', name: 'Joseph K.', formerMember: false }, enteredBy: { userId: 'u-grace', name: 'Grace A.', formerMember: false },
  followsControl: null, closureNote: null, cancelReason: null, evidence: [], receivedAt: '2026-11-02T08:00:00.000Z', changeNote: null,
}) as unknown as MitigationVersionView;

const draw = (): ReactElement => {
  harness.state = 0;
  harness.ref = 0;
  return MitigationForm({
    orgSlug: 'o', projectId: 'p1', findingId: 'f1', base: version(1), owners: [version(1).owner], controls: [], userId: 'u1', orgId: 'o1',
  } as Parameters<typeof MitigationForm>[0])!;
};
const submit = async (): Promise<void> => {
  (draw().props as { onSubmit: (e: { preventDefault: () => void }) => void }).onSubmit({ preventDefault: () => {} });
  await new Promise((done) => setTimeout(done, 0));
};
/** The props of the first element of `type` in the tree. */
function find(node: ReactNode, type: unknown): Record<string, unknown> | null {
  if (Array.isArray(node)) return node.reduce<Record<string, unknown> | null>((found, child) => found ?? find(child as ReactNode, type), null);
  if (!isValidElement(node)) return null;
  const props = node.props as Record<string, unknown>;
  return node.type === type ? props : find(props.children as ReactNode, type);
}

/** Every string the tree holds, joined. */
function shown(node: ReactNode): string {
  if (Array.isArray(node)) return node.map((n) => shown(n as ReactNode)).join('');
  if (typeof node === 'string') return node;
  return isValidElement(node) ? shown((node.props as { children?: ReactNode }).children) : '';
}
/** Types into "What will be done", as a person does. */
const edit = (what: string): void => {
  const field = findField(draw(), 'what')!;
  (field.onChange as (e: { target: { value: string } }) => void)({ target: { value: what } });
};
/** The props of the Retry button. */
function findRetry(node: ReactNode): Record<string, unknown> | null {
  if (Array.isArray(node)) return node.reduce<Record<string, unknown> | null>((found, child) => found ?? findRetry(child as ReactNode), null);
  if (!isValidElement(node)) return null;
  const props = node.props as Record<string, unknown>;
  return props.children === 'Retry' ? props : findRetry(props.children as ReactNode);
}
/** The props of the textarea with this name, drawn by its Field's `render`. */
function findField(node: ReactNode, name: string): Record<string, unknown> | null {
  if (Array.isArray(node)) return node.reduce<Record<string, unknown> | null>((found, child) => found ?? findField(child as ReactNode, name), null);
  if (!isValidElement(node)) return null;
  const props = node.props as Record<string, unknown>;
  if (props.name === name && typeof props.onChange === 'function') return props;
  if (typeof props.render === 'function') return findField((props.render as (a: object) => ReactNode)({}), name);
  return findField(props.children as ReactNode, name);
}

const moved = { kind: 'rejected', status: 409, body: { error: 'moved', code: 'base_version_moved', current: version(2) } };
const FAILURES: ReadonlyArray<[string, SendOutcome<unknown>]> = [
  ['the connection was lost', { kind: 'not_saved', reason: 'network' }],
  ['no reply came in time', { kind: 'not_saved', reason: 'timeout' }],
  ['the server had a fault', { kind: 'rejected', status: 500, body: { error: 'x', code: 'internal_error' } }],
];

describe('how to try again after a lost reply or a server fault', () => {
  beforeEach(() => { harness.states = []; harness.refs = []; harness.outcomes = []; harness.sends = 0; harness.duringSend = null; });

  it.each(FAILURES)('with the view of two versions open, when %s, the line names "Save my version"', async (_what, outcome) => {
    harness.outcomes = [moved, outcome];
    await submit();
    const view = find(draw(), MitigationConflictView) as { onSaveMine: () => void } | null;
    expect(view).not.toBeNull();
    view!.onSaveMine();
    await new Promise((done) => setTimeout(done, 0));
    const after = find(draw(), MitigationConflictView) as { alert: { text: string } | null };
    expect(after.alert?.text).toMatch(/ Select Save my version again\. If you have not changed anything, it will not save twice\.$/);
    expect(after.alert?.text).not.toContain('Select Retry');
    expect(harness.outcomes).toEqual([]);
  });

  it('a failure met in the view says "Select Retry." on the form once "Edit my version" closes it', async () => {
    for (const [, outcome] of FAILURES) {
      harness.states = []; harness.refs = []; harness.outcomes = [moved, outcome];
      await submit();
      (find(draw(), MitigationConflictView) as { onSaveMine: () => void }).onSaveMine();
      await new Promise((done) => setTimeout(done, 0));
      (find(draw(), MitigationConflictView) as { onEditFirst: () => void }).onEditFirst();
      const tree = draw();
      expect(find(tree, MitigationConflictView)).toBeNull();
      expect(find(tree, FailureText)?.text).toMatch(/ Select Retry\. If you have not changed anything, it will not save twice\.$/);
    }
  });

  it.each(FAILURES)('with the view closed, when %s, the line says "Select Retry."', async (_what, outcome) => {
    harness.outcomes = [outcome];
    await submit();
    const tree = draw();
    expect(find(tree, MitigationConflictView)).toBeNull();
    expect(find(tree, FailureText)?.text).toMatch(/ Select Retry\. If you have not changed anything, it will not save twice\.$/);
  });

  it.each(FAILURES)('when %s, "Not saved yet." does not stand beside the line that says it may be saved', async (_what, outcome) => {
    const { unsaved } = FINDINGS_COPY.mitigationForm;
    harness.outcomes = [outcome];
    edit('Relabel the minority class.');
    const before = shown(draw());
    expect(before, 'an unsaved change says so').toContain(unsaved(false));
    await submit();
    const after = shown(draw());
    expect(after).toContain('Retry');
    expect(after).not.toContain(unsaved(false));
    expect(after).not.toContain(unsaved(true));
  });

  it('when the reply cannot be shown, "Not saved yet." does not stand beside the line that says it may be saved', async () => {
    const reported = vi.spyOn(console, 'error').mockImplementation(() => {});
    harness.outcomes = [{ kind: 'saved', status: 201, body: null }];
    edit('Relabel the minority class.');
    await submit();
    expect(reported).toHaveBeenCalledOnce();
    reported.mockRestore();
    const after = shown(draw());
    expect(after).not.toContain(FINDINGS_COPY.mitigationForm.unsaved(false));
    expect(after).not.toContain(FINDINGS_COPY.mitigationForm.unsaved(true));
    expect(find(draw(), FailureText)?.text).toBe(FINDINGS_COPY.mitigationForm.replyNotShown(FINDINGS_COPY.failures.keptInForm));
  });

  it('a refusal keeps the "Not saved yet." line, since nothing was saved', async () => {
    harness.outcomes = [{ kind: 'rejected', status: 403, body: { error: 'x', code: 'forbidden' } }];
    edit('Relabel the minority class.');
    await submit();
    expect(shown(draw())).toContain(FINDINGS_COPY.mitigationForm.unsaved(false));
  });

  it('"Discard my version" after a lost reply leaves no Retry, so the discarded version cannot be sent again', async () => {
    for (const [, outcome] of FAILURES) {
      harness.states = []; harness.refs = []; harness.outcomes = [moved, outcome];
      await submit();
      (find(draw(), MitigationConflictView) as { onSaveMine: () => void }).onSaveMine();
      await new Promise((done) => setTimeout(done, 0));
      (find(draw(), MitigationConflictView) as { onDiscard: () => void }).onDiscard();
      const tree = draw();
      expect(find(tree, MitigationConflictView)).toBeNull();
      expect(find(tree, FailureText)).toBeNull();
      expect(shown(tree)).not.toContain('Retry');
    }
  });

  it('too many requests: the line itself says "Not saved.", so the note is not beside it', async () => {
    harness.outcomes = [{ kind: 'rejected', status: 429, body: { error: 'x', code: 'rate_limited' } }];
    edit('Relabel the minority class.');
    await submit();
    expect(find(draw(), FailureText)?.text).toBe(FINDINGS_COPY.failures.tooMany(FINDINGS_COPY.failures.keptInBrowser));
    expect(shown(draw())).not.toContain(FINDINGS_COPY.mitigationForm.unsaved(false));
  });

  it.each(['Save mitigation', 'Retry'])('after a lost reply, the note stays away while "%s" sends again, a slow reply included', async (button) => {
    const seen: string[] = [];
    harness.outcomes = [{ kind: 'not_saved', reason: 'network' }, { kind: 'not_saved', reason: 'network' }];
    edit('Relabel the minority class.');
    await submit();
    harness.duringSend = ({ onSlow }) => { seen.push(shown(draw())); onSlow(); seen.push(shown(draw())); };
    if (button === 'Retry') (findRetry(draw())!.onClick as () => void)(); else await submit();
    await new Promise((done) => setTimeout(done, 0));
    expect(harness.sends).toBe(2);
    expect(seen).toHaveLength(2);
    for (const text of seen) expect(text).not.toContain(FINDINGS_COPY.mitigationForm.unsaved(false));
  });
});
