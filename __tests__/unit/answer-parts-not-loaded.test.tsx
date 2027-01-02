// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { loadContent } from '@/lib/content/loader';
import { DECISION_FORM_COPY } from '@/lib/decision/form/copy';
import { panelQuestion } from '@/lib/question/panelQuestion';
import { draftFromCurrent } from '@/lib/question/draft';
import type { QuestionPanelData } from '@/lib/question/panel';

/** What the form reads out about the boxes of an answer while their code is on its way, and when it does not come (FR-DEC-01). */
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh() {} }), usePathname: () => '/x', useParams: () => ({ slug: 'acme' }) }));
vi.mock('@/lib/client/reportClientError', () => ({ reportClientError: vi.fn() }));
let arrive: (ok: boolean) => void = () => {};
vi.mock('@/components/decision/AnswerPartFields', async (real) => {
  if (!(await new Promise<boolean>((r) => { arrive = r; }))) throw new Error('gone');
  return real();
});
const { DecisionFields } = await import('@/components/decision/DecisionFields');
const P = DECISION_FORM_COPY.parts;
afterEach(cleanup);

it('says that the boxes load, then that they did not, and never that a box is there which is not', async () => {
  const q = panelQuestion(loadContent('0.0.5-fixture').questions.get('Q-IP-04')!);
  const data = { orgSlug: 'acme', projectId: 'p1', stage: 'in-processing', question: q, runningQuestion: q, current: null, seals: [], reasonCodes: [], members: [],
    viewer: { userId: 'u', name: 'A', role: 'assessor' }, canWrite: true, lastOwnSaveDate: null, contentSemver: '0.0.5-fixture', orgId: 'o', notApplicablePrints: 'model_card' } as unknown as QuestionPanelData;
  const start = draftFromCurrent(data, { day: '1', month: '1', year: '2027' });
  const page = (status: 'done' | 'not_yet', result?: string) => (
    <DecisionFields data={data} value={{ ...start, status, parts: { codes: result === undefined ? {} : { result }, texts: {} } }} errors={[]} disabled={false} onChange={() => {}} whoWhenOpen={false} onOpenWhoWhen={() => {}} />);
  const said = () => screen.getAllByRole('status').map((e) => e.textContent).filter(Boolean);
  const { rerender } = render(page('not_yet'));
  expect(said()).toEqual([]);
  rerender(page('done', 'too_little'));
  expect(said()).toEqual([P.loading]);
  for (let i = 0; i < 20 && screen.queryByRole('button', { name: P.tryAgain }) === null; i++) await act(async () => { arrive(false); await new Promise((r) => { setTimeout(r, 25); }); });
  expect(said()).toEqual([P.notLoaded]);
  rerender(page('not_yet'));
  expect(said()).toEqual([]);
});
