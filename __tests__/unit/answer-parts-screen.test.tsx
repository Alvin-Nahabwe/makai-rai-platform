// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { QuestionPanelData } from '@/lib/question/panel';
import type { DecisionVersionView } from '@/types/api';
import type { LoadedQuestion, QuestionBankFile } from '@/types/content';

/** The parts of an answer as a person meets them in the whole form (FR-DEC-01): what shows, what goes, and where the focus is. */
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh() {}, push() {} }), usePathname: () => '/x', useParams: () => ({ slug: 'acme' }) }));
const { DecisionForm } = await import('@/components/decision/DecisionForm');
// The form fetches the boxes when they are asked for; here they are on the page from the start.
await (await import('@/components/decision/AnswerPartsOnDemand')).loadAnswerParts();
const { panelQuestion } = await import('@/lib/question/panelQuestion');

const loaded = (id: string, semver: string): LoadedQuestion => {
  const bank = JSON.parse(readFileSync(`__tests__/fixtures/content/${semver}/questionBank.json`, 'utf8')) as QuestionBankFile;
  for (const [stage, s] of Object.entries(bank.stages)) for (const m of s.modules) {
    const q = m.questions.find((x) => x.id === id);
    if (q !== undefined) return { ...q, stage, moduleId: m.id, moduleTitle: m.title, order: 1 } as unknown as LoadedQuestion;
  }
  throw new Error(id);
};
/** Q-IP-04 running in `semver`, with an answer saved under 0.0.5 that found something of concern. */
const page = (semver: string): QuestionPanelData => ({
  orgSlug: 'acme', projectId: 'p1', projectArchived: false, stage: 'in-processing', question: panelQuestion(loaded('Q-IP-04', '0.0.5-fixture')), runningQuestion: panelQuestion(loaded('Q-IP-04', semver)),
  position: { index: 1, total: 24, previousId: null, nextId: null }, historyCount: 1, seals: [], reasonCodes: [], members: [], viewer: { userId: 'u-me', name: 'Amina N.', role: 'assessor' },
  canWrite: true, canRaiseFinding: true, lastOwnSaveDate: null, openFinding: null, consequence: { kind: 'none' }, gateAnswer: null, contentSemver: semver, orgId: 'o1', notApplicablePrints: 'model_card',
  current: {
    id: 'v1', versionNumber: 1, status: 'done', scopeAnswer: null, optionsInPlace: [], reasonCode: null, reason: 'Compared by sex.', reasonErased: null, partTextsErased: null,
    parts: { codes: { result: 'concern' }, texts: {} }, decidedBy: { kind: 'member', user: { userId: 'u-2', name: 'Joseph K.', formerMember: false } }, declaredDate: '2026-12-29', evidence: [],
    enteredBy: { userId: 'u-2', name: 'Joseph K.', formerMember: false }, receivedAt: '2026-12-29T09:00:00.000Z', content: { semver: '0.0.5-fixture' },
  } as unknown as DecisionVersionView,
}) as unknown as QuestionPanelData;

const part = (semver: string, id: string) => loaded('Q-IP-04', semver).answerParts!.find((p) => p.id === id)!;

describe('the parts in the form', () => {
  beforeEach(() => { window.scrollTo = () => {}; Element.prototype.scrollIntoView = () => {}; });
  afterEach(() => { cleanup(); localStorage.clear(); });

  it('a saved choice that the question no longer offers is said above the form and at its group, until another is made', async () => {
    const user = userEvent.setup();
    render(<DecisionForm data={page('0.0.7-fixture')} />);
    const gone = part('0.0.5-fixture', 'result').choices!.find((c) => c.code === 'concern')!.label;
    expect(document.querySelector('[data-changed-under]')?.textContent).toContain(`"${gone}", was taken out when the question changed.`);
    const group = screen.getByRole('group', { name: part('0.0.7-fixture', 'result').label });
    expect(within(group).getByText(/Choose the one that fits now/)).toBeTruthy();
    await user.click(within(group).getAllByRole('radio')[0]);
    expect(within(group).queryByText(/Choose the one that fits now/)).toBeNull();
    expect(document.querySelector('[data-changed-under]')).toBeNull();
  });

  it('"what was missing" comes and goes with its result, and its text is kept while it is away', async () => {
    const user = userEvent.setup();
    render(<DecisionForm data={page('0.0.5-fixture')} />);
    const [missing, result] = [part('0.0.5-fixture', 'missing').label, part('0.0.5-fixture', 'result')];
    const choose = (code: string) => user.click(screen.getByRole('radio', { name: new RegExp(`^${result.choices!.find((c) => c.code === code)!.label}`) }));
    expect(screen.queryByRole('textbox', { name: missing })).toBeNull();
    await choose('too_little');
    await user.type(screen.getByRole('textbox', { name: missing }), 'only 3 recordings');
    await choose('concern');
    expect(screen.queryByRole('textbox', { name: missing })).toBeNull();
    await choose('too_little');
    expect((screen.getByRole('textbox', { name: missing }) as HTMLTextAreaElement).value).toBe('only 3 recordings');
  });

  it('clearing a choice leaves the focus in its group', async () => {
    const user = userEvent.setup();
    render(<DecisionForm data={page('0.0.5-fixture')} />);
    const { label } = part('0.0.5-fixture', 'result');
    await user.click(screen.getByRole('button', { name: `Clear this choice: ${label}` }));
    const group = screen.getByRole('group', { name: label });
    expect(group.contains(document.activeElement)).toBe(true);
    expect(within(group).queryByRole('radio', { checked: true })).toBeNull();
  });
});
