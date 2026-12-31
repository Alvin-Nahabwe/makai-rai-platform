// @vitest-environment jsdom
import { act, type ComponentProps, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
const { KeptLine } = await import('@/components/findings/KeptLine');
const { MitigationFormToggle } = await import('@/components/findings/MitigationFormToggle');

/** FR-FND-03: a save that closes the finding, or cancels the mitigation, takes the form's button off the page. What the save said stays, under the heading that gets the focus. */
let n = 0;
const load = async () => ({ MitigationForm: (({ onSaved }: { onSaved: (t: string) => void }) => <button type="button" id="save" onClick={() => { n += 1; onSaved(`Saved ${n}`); }}>Save</button>) as never });
const toggle = (key: string): ReactElement => <MitigationFormToggle key={key} {...({ userId: 'u', orgId: 'o', orgSlug: 'o', projectId: 'p', findingId: 'f', base: null, controls: [], members: [], load } as unknown as ComponentProps<typeof MitigationFormToggle>)} label="Add a mitigation" />;
let root: Root;
let box: HTMLElement;
const draw = (keys: string[]) => act(async () => { root.render(<KeptLine>{keys.map(toggle)}</KeptLine>); });
const press = (el: Element) => act(async () => { (el as HTMLElement).click(); await new Promise((r) => { setTimeout(r, 0); }); });
beforeEach(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; n = 0; box = document.createElement('div'); document.body.append(box); root = createRoot(box); });
afterEach(async () => { await act(async () => root.unmount()); box.remove(); });
const kept = () => box.querySelector('[aria-live="polite"]')!.textContent;
const save = async (at: number) => { await press(box.querySelectorAll('button')[at]); await press(box.querySelector('#save')!); };

it('stays on the page when the button that it came from leaves, and goes at the next save', async () => {
  await draw(['a', 'b']);
  expect(kept()).toBe('');
  await save(0);
  expect(box.textContent).toContain('Saved 1');
  expect(kept(), 'said once while the button is there').toBe('');
  await draw(['b']);
  expect(kept()).toBe('Saved 1');
  await save(0);
  expect(kept()).toBe('');
  expect(box.textContent).toContain('Saved 2');
  expect(box.textContent).not.toContain('Saved 1');
});

it.each([[[1, 0]], [[0, 1]]])('is the line of the last save when both buttons leave together (saved in the order %j)', async (order) => {
  await draw(['a', 'b']);
  for (const at of order) await save(at);
  await draw([]);
  expect(kept()).toBe('Saved 2');
});

it('is the line of the last of two saves from one button', async () => {
  await draw(['a']);
  await save(0);
  await save(0);
  await draw([]);
  expect(kept()).toBe('Saved 2');
});

it('is not replaced by the line of an older save whose button leaves later', async () => {
  await draw(['a', 'b']);
  await save(1);
  await save(0);
  await draw(['b']);
  await draw([]);
  expect(kept()).toBe('Saved 2');
});

it('says nothing when a button leaves without a save', async () => {
  await draw(['a']);
  await draw([]);
  expect(kept()).toBe('');
});
