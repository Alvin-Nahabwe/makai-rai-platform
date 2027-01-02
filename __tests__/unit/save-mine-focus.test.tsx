// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { startTransition, useEffect, useState, type ReactElement } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { QuestionPanelData } from '@/lib/question/panel';
import type { DecisionVersionView } from '@/types/api';
import type { LoadedQuestion, QuestionBankFile } from '@/types/content';

/**
 * Where focus goes when the conflict view closes under the button that was pressed (UX-27, NFR-A11Y-02): to the save bar, also when the
 * page's own reload, which the refused save asked for, is drawn just before the press. React then runs the effects of that reload after
 * the press and before it draws the closing.
 */
const mocks = vi.hoisted(() => ({ send: vi.fn(), refresh: vi.fn(), push: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: mocks.refresh, push: mocks.push }), usePathname: () => '/x', useParams: () => ({ slug: 'acme' }) }));
vi.mock('@/lib/client/retrySafeWrite', async (original) => ({ ...await original<typeof import('@/lib/client/retrySafeWrite')>(), sendWrite: mocks.send }));
const { DecisionForm } = await import('@/components/decision/DecisionForm');
await import('@/components/decision/ConflictView');
const { panelQuestion } = await import('@/lib/question/panelQuestion');
const { DECISION_FORM_COPY } = await import('@/lib/decision/form/copy');

const V = '0.0.5-fixture';
const C = DECISION_FORM_COPY.conflict;
const question = (() => {
  const bank = JSON.parse(readFileSync(`__tests__/fixtures/content/${V}/questionBank.json`, 'utf8')) as QuestionBankFile;
  for (const [stage, s] of Object.entries(bank.stages)) for (const m of s.modules) {
    const q = m.questions.find((x) => x.id === 'Q-IP-05');
    if (q !== undefined) return panelQuestion({ ...q, stage, moduleId: m.id, moduleTitle: m.title, order: 1 } as unknown as LoadedQuestion);
  }
  throw new Error('Q-IP-05');
})();
const version = (versionNumber: number, userId: string, name: string): DecisionVersionView => ({
  id: `v${versionNumber}`, projectId: 'p1', questionId: 'Q-IP-05', versionNumber, status: 'done', scopeAnswer: null, optionsInPlace: [], reasonCode: null, reason: `Reason ${versionNumber}.`, reasonErased: null, partTextsErased: null,
  parts: null, decidedBy: { kind: 'member', user: { userId, name, formerMember: false } }, declaredDate: '2026-12-29', evidence: [],
  enteredBy: { userId, name, formerMember: false }, receivedAt: '2026-12-29T09:00:00.000Z', content: { semver: V },
} as unknown as DecisionVersionView);
const page = (current: DecisionVersionView): QuestionPanelData => ({
  orgSlug: 'acme', projectId: 'p1', projectArchived: false, stage: 'in-processing', question, runningQuestion: question, position: { index: 1, total: 24, previousId: null, nextId: null },
  historyCount: current.versionNumber, seals: [], reasonCodes: [], members: [], viewer: { userId: 'u-me', name: 'Amina N.', role: 'assessor' }, canWrite: true, canRaiseFinding: true, lastOwnSaveDate: null, openFinding: null,
  consequence: { kind: 'none' }, gateAnswer: null, contentSemver: V, orgId: 'o1', current, items: { says: {}, asks: {} },
}) as unknown as QuestionPanelData;
const THEIRS = version(2, 'u-other', 'Grace A.');

let reload: (d: QuestionPanelData) => void = () => {};
function Page(): ReactElement {
  const [data, setData] = useState(page(version(1, 'u-me', 'Amina N.')));
  useEffect(() => { reload = setData; }, []);
  return <DecisionForm data={data} stageHref="/stage" />;
}
const bar = () => document.querySelector('.decision-save-bar');
const focused = () => `${document.activeElement?.tagName}.${document.activeElement?.className}`;

/**
 * A save refused because version 2 was saved meanwhile; the save after it gets no answer yet. `by`: the press of Save, which itself asks
 * for the focus to go to the bar, or Enter in a field, which does not, so that only the buttons of the view ask for it.
 */
async function refused(by: 'press' | 'enter'): Promise<void> {
  const user = userEvent.setup();
  mocks.send.mockResolvedValueOnce({ kind: 'rejected', status: 409, body: { error: 'Newer version.', code: 'base_version_moved', current: THEIRS } });
  mocks.send.mockReturnValue(new Promise(() => {}));
  render(<Page />);
  if (by === 'press') await user.click(screen.getByRole('button', { name: DECISION_FORM_COPY.save }));
  else { document.getElementById('decision-reason')!.focus(); await act(async () => { fireEvent.submit(document.querySelector('form[data-region-form="answer-form"]')!); }); }
  await waitFor(() => expect(document.activeElement?.textContent).toBe(C.heading));
}
/** Draws the page's reload as the router does, and presses the button after that drawing and before its effects have run. */
async function pressAsTheReloadLands(button: HTMLElement): Promise<void> {
  const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
  const was = env.IS_REACT_ACT_ENVIRONMENT;
  env.IS_REACT_ACT_ENVIRONMENT = false;
  try {
    button.focus();
    await new Promise<void>((done) => {
      const watch = new MutationObserver(() => { watch.disconnect(); button.click(); done(); });
      watch.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
      startTransition(() => reload(page(THEIRS)));
    });
    await new Promise((r) => { setTimeout(r, 50); });
  } finally { env.IS_REACT_ACT_ENVIRONMENT = was; }
}

describe('focus when the conflict view closes', () => {
  beforeEach(() => { window.scrollTo = () => {}; Element.prototype.scrollIntoView = () => {}; for (const m of Object.values(mocks)) m.mockReset(); });
  afterEach(() => { cleanup(); localStorage.clear(); vi.restoreAllMocks(); });

  it('goes to the save bar after "Save my version"', async () => {
    await refused('enter');
    await userEvent.click(screen.getByRole('button', { name: C.saveMine }));
    expect(screen.queryByText(C.heading)).toBeNull();
    expect(document.activeElement, focused()).toBe(bar());
  });

  it('goes there too when the page\'s reload lands in the moment of the press', async () => {
    await refused('enter');
    await pressAsTheReloadLands(screen.getByRole('button', { name: C.saveMine }));
    expect(screen.queryByText(C.heading)).toBeNull();
    expect(document.activeElement, focused()).toBe(bar());
  });

  it('goes there after "Discard my version" too, with the reload landing in the moment of the press', async () => {
    await refused('enter');
    await userEvent.click(screen.getByRole('button', { name: C.discardMine }));
    await pressAsTheReloadLands(within(screen.getByRole('group', { name: C.discardObject })).getByRole('button', { name: C.discardMine }));
    expect(screen.queryByText(C.heading)).toBeNull();
    expect(document.activeElement, focused()).toBe(bar());
  });

  it('goes to the reason after "Edit my version", and not to the save bar on the way', async () => {
    await refused('press');
    const barFocused = vi.fn();
    bar()!.addEventListener('focus', barFocused);
    await userEvent.click(screen.getByRole('button', { name: C.editMine }));
    await waitFor(() => expect(document.activeElement?.id).toBe('decision-reason'));
    expect(barFocused).not.toHaveBeenCalled();
  });
});
