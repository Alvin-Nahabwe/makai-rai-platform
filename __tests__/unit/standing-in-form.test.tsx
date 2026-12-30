// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { QuestionPanelData } from '@/lib/question/panel';
import type { DecisionVersionView } from '@/types/api';
import type { LoadedQuestion, QuestionBankFile } from '@/types/content';

/** Saving an answer while a decision about the question stands (FR-DEC-01, FR-FND-05): the reply that has to be given, and what the save's own reply says. */
const mocks = vi.hoisted(() => ({ send: vi.fn(), refresh: vi.fn(), push: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: mocks.refresh, push: mocks.push }), usePathname: () => '/x', useParams: () => ({ slug: 'acme' }) }));
vi.mock('@/lib/client/retrySafeWrite', async (original) => ({ ...await original<typeof import('@/lib/client/retrySafeWrite')>(), sendWrite: mocks.send }));
const { DecisionForm } = await import('@/components/decision/DecisionForm');
await (await import('@/components/decision/AnswerPartsOnDemand')).loadAnswerParts();
const { panelQuestion } = await import('@/lib/question/panelQuestion');
const { FORM_COPY } = await import('@/lib/decision/form/page/copy');
const { STANDING_COPY } = await import('@/lib/question/standing/copy');

const V = '0.0.8-fixture';
const question = (() => {
  const bank = JSON.parse(readFileSync(`__tests__/fixtures/content/${V}/questionBank.json`, 'utf8')) as QuestionBankFile;
  for (const [stage, s] of Object.entries(bank.stages)) for (const m of s.modules) {
    const q = m.questions.find((x) => x.id === 'Q-PP-18');
    if (q !== undefined) return panelQuestion({ ...q, stage, moduleId: m.id, moduleTitle: m.title, order: 1 } as unknown as LoadedQuestion);
  }
  throw new Error('Q-PP-18');
})();
const saved = (more: Partial<DecisionVersionView> = {}): DecisionVersionView => ({
  id: 'v1', projectId: 'p1', questionId: 'Q-PP-18', versionNumber: 1, status: 'done', scopeAnswer: null, optionsInPlace: [], reasonCode: null, reason: 'Compared by sex.', reasonErased: null, partTextsErased: null,
  parts: { codes: { result: 'concern' }, texts: {} }, decidedBy: { kind: 'member', user: { userId: 'u-me', name: 'Amina N.', formerMember: false } }, declaredDate: '2026-12-29', evidence: [],
  enteredBy: { userId: 'u-me', name: 'Amina N.', formerMember: false }, receivedAt: '2026-12-29T09:00:00.000Z', content: { semver: V }, ...more,
} as unknown as DecisionVersionView);
const STANDS = { id: 'd1', kind: 'accepted' as const, lastDay: '2027-06-30', by: 'Grace A.', at: '2026-03-04T08:00:00.000Z', text: 'We check by hand.', stays: 'It stays.', ends: 'It ends.' };
const page = (asked: boolean): QuestionPanelData => ({
  orgSlug: 'acme', projectId: 'p1', projectArchived: false, stage: 'pre-processing', question, runningQuestion: question, position: { index: 1, total: 24, previousId: null, nextId: null },
  historyCount: 1, seals: [], reasonCodes: [], members: [], viewer: { userId: 'u-me', name: 'Amina N.', role: 'assessor' }, canWrite: true, canRaiseFinding: true, lastOwnSaveDate: null, openFinding: null,
  consequence: { kind: 'none' }, gateAnswer: null, contentSemver: V, orgId: 'o1', current: saved(), items: asked ? { says: {}, asks: { 'done:concern': 'worse' }, standing: STANDS } : { says: {}, asks: {} },
}) as unknown as QuestionPanelData;

const open = (asked: boolean) => render(<DecisionForm data={page(asked)} stageHref="/stage" />);
const save = async (user: ReturnType<typeof userEvent.setup>) => { await user.click(screen.getByRole('button', { name: /^Save/ })); };
const refused = { kind: 'rejected', status: 422, body: { error: 'Check the boxes.', code: 'validation', fields: [{ field: 'standing', message: 'Choose.' }] } };
const summary = () => document.querySelector('[data-error-summary]')?.textContent;

describe('saving while a decision stands', () => {
  beforeEach(() => { window.scrollTo = () => {}; Element.prototype.scrollIntoView = () => {}; for (const m of Object.values(mocks)) m.mockReset(); });
  afterEach(() => { cleanup(); localStorage.clear(); vi.restoreAllMocks(); });

  it('sends nothing without the reply, and leads to the question', async () => {
    const user = userEvent.setup();
    open(true);
    await save(user);
    expect(mocks.send).not.toHaveBeenCalled();
    expect(screen.getByRole('link', { name: new RegExp(STANDING_COPY.missing.worse.slice(0, -1)) }).getAttribute('href')).toBe('#decision-standing');
  });

  it('sends the reply with the decision it is about', async () => {
    const user = userEvent.setup();
    mocks.send.mockResolvedValue({ kind: 'saved', status: 201, body: saved({ versionNumber: 2 }) });
    open(true);
    await user.click(within(screen.getByRole('group', { name: `${STANDING_COPY.legend.worse} (required)` })).getByRole('radio', { name: /^No\b/ }));
    await save(user);
    expect(mocks.send.mock.calls[0][2]).toMatchObject({ status: 'done', standing: { decisionId: 'd1', reply: 'no' } });
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith('/stage/next?after=Q-PP-18'));
  });

  it('stays on the question when the reply names a decision that still stands, and says it', async () => {
    const user = userEvent.setup();
    mocks.send.mockResolvedValue({ kind: 'saved', status: 201, body: saved({ versionNumber: 2, stands: { kind: 'accepted', lastDay: '2027-06-30' } }) });
    open(false);
    await user.type(screen.getByRole('textbox', { name: /Reason|What/ }), ' More.');
    await save(user);
    await waitFor(() => expect(document.body.textContent).toContain('This was accepted as a risk before, until 30 Jun 2027. That still stands.'));
    expect(mocks.push).not.toHaveBeenCalled();
    expect(mocks.refresh).toHaveBeenCalled();
  });

  it('loads the page again, with the answer kept, when the server asks about a decision that the page does not show', async () => {
    const user = userEvent.setup();
    mocks.send.mockResolvedValue(refused);
    open(false);
    await user.type(screen.getByRole('textbox', { name: /Reason|What/ }), ' More.');
    await save(user);
    await waitFor(() => expect(summary()).toContain(FORM_COPY.standingNew));
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
    expect(JSON.stringify({ ...localStorage })).toContain('Compared by sex. More.');
  });

  it('does the same when the decision it asked about was replaced', async () => {
    const user = userEvent.setup();
    mocks.send.mockResolvedValue(refused);
    open(true);
    await user.click(within(screen.getByRole('group', { name: `${STANDING_COPY.legend.worse} (required)` })).getByRole('radio', { name: /^No\b/ }));
    await save(user);
    await waitFor(() => expect(summary()).toContain(FORM_COPY.standingNew));
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
  });

  it('does not load the page again where the browser cannot keep the answer, and says to copy it', async () => {
    const user = userEvent.setup();
    mocks.send.mockResolvedValue(refused);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full'); });
    open(false);
    await user.type(screen.getByRole('textbox', { name: /Reason|What/ }), ' More.');
    await save(user);
    await waitFor(() => expect(summary()).toContain(FORM_COPY.standingNewCopyFirst));
    expect(mocks.refresh).not.toHaveBeenCalled();
  });
});
