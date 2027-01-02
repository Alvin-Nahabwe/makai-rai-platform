// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FindingActions } from '@/components/findings/FindingActions';
import { DecideOnItems } from '@/components/findings/DecideOnItems';
import { FindingQuestions } from '@/components/findings/FindingQuestions';
import { DECIDE_COPY as C } from '@/lib/findings/items/form/copy';
import type { ItemsOfPage, PageItem } from '@/lib/findings/itemPage';
import type { FindingPageData } from '@/lib/findings/pageData';
import type { ItemDecisionView } from '@/types/api';

/** A form somebody is writing in stays with its text when the page behind it learns that the question is over, or that it moved to a newer finding. */
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
Element.prototype.scrollIntoView = vi.fn();
afterEach(cleanup);

const decision = {
  id: 'd1', kind: 'accepted', bearer: 'project', texts: { reason: 'Because.' }, textsErased: null, lastDay: '2099-06-30', decidedOn: null, receivedAt: '2026-12-01T08:00:00.000Z',
  decidedBy: { kind: 'member', user: { userId: 'u1', name: 'Grace A.', formerMember: false } }, deciderRole: 'owner', enteredBy: { userId: 'u1', name: 'Grace A.', formerMember: false }, evidence: null, code: null, covers: null, goOn: null, lookAgainOn: null, endsDecisionId: null,
} as unknown as ItemDecisionView;
const item: PageItem = {
  id: 'i1', questionId: 'Q-1', state: 'accepted', ruleBehind: null, raised: { number: 1, at: '2026-11-01T08:00:00.000Z', word: 'Not yet', result: null, changed: false }, withdrawnAt: null, latest: { number: 1, at: '2026-11-01T08:00:00.000Z', word: 'Not yet', result: null, changed: false }, answerNumber: 1,
  found: null, unchecked: false, unfinished: false, comesBack: false, due: null, notDue: false, dueSince: null, settledBy: null, scope: false, decision, beside: null, ended: null, earlier: [], sentence: 'A sentence.', tier: null, href: '/q/1', noControlCovers: false, asksResult: false,
};
const data = { orgSlug: 'org', projectId: 'p1', detail: { id: 'f1' }, title: 'A finding', members: [{ userId: 'u1', name: 'Grace A.' }], viewer: { userId: 'u1', name: 'Grace A.' } } as unknown as FindingPageData;
const items = (i: PageItem): ItemsOfPage => ({ type: 'not_in_place', list: [i], log: [], barred: null, canDecide: true, canExcept: true });
const write = async (opener: RegExp | string, label: string) => {
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: opener })); });
  fireEvent.change(await screen.findByLabelText(label), { target: { value: 'Half a sentence' } });
};
const kept = (label: string) => (screen.getByLabelText(label) as HTMLTextAreaElement).value;

describe('a form whose subject is over', () => {
  it('that ends a decision stays when an answer settles the question', async () => {
    const page = render(<FindingQuestions d={data} items={items(item)} />);
    await write(/^End this decision/, C.why.end);
    page.rerender(<FindingQuestions d={data} items={items({ ...item, state: 'settled', decision: null, settledBy: { number: 2, at: '2026-12-02T08:00:00.000Z', word: 'Done', result: null, changed: false } })} />);
    expect(kept(C.why.end)).toBe('Half a sentence');
    expect(screen.getByRole('alert').textContent).toBe(C.nothingLeft);
  });
  it.each([['closed', { closed: true }], ['moved', { moved: true }], ['withdrawn', { withdrawn: true }]])('that accepts a whole finding stays when the finding is %s', async (_, now) => {
    const show = (offers: Parameters<typeof DecideOnItems>[0]['offers'], over: Partial<Parameters<typeof FindingActions>[0]> = {}) => (
      <FindingActions orgSlug="org" projectId="p1" findingId="f1" findingTitle="A finding" closed={false} withdrawn={false} moved={false} canReopen canWithdraw cannotAccept={null} cannotReopen={null} {...over}
        acceptForm={<DecideOnItems orgSlug="org" projectId="p1" findingId="f1" members={data.members} viewer={data.viewer} barred={null} offers={offers} />} />
    );
    const page = render(show([{ kind: 'accepted', label: C.open.accepted, questions: null }]));
    await write(C.open.accepted, C.why.accepted);
    page.rerender(show([], now));
    expect(kept(C.why.accepted)).toBe('Half a sentence');
    expect(screen.getByRole('alert').textContent).toBe(C.nothingLeft);
  });
});
