import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { BESIDE_COPY as C } from '@/lib/question/beside/copy';
import { FINDING_ITEMS_COPY } from '@/lib/findings/items/copy';
import { decode } from '@/__tests__/helpers/markup';
import type { ItemDecisionView } from '@/types/api';

/** What stands beside an answer, for every reader of the question page (FR-FND-05). */
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh() {} }), usePathname: () => '/x', useParams: () => ({ slug: 'acme' }) }));
const { LimitBeside, StandingBeside } = await import('@/components/question/BesideAnswer');

const who = { userId: 'u1', name: 'Grace A.', formerMember: false };
const d = (more: object): ItemDecisionView => ({
  id: 'd1', projectId: 'p1', stage: 'pre-processing', questionId: 'Q-PP-18', itemId: 'i1', findingId: null, number: 1, kind: 'accepted', code: null, endsDecisionId: null, bearer: 'project', covers: null, goOn: null,
  decidedBy: { kind: 'member', user: who }, deciderRole: 'owner', decidedOn: null, lastDay: '2027-06-30', lookAgainOn: null, texts: { reason: 'We check by hand' }, textsErased: null, evidence: null, enteredBy: who, enteredByRole: 'owner',
  receivedAt: '2026-12-01T08:00:00.000Z', ...more,
}) as ItemDecisionView;
const NONE = { state: 'open' as const, due: null, decision: null, beside: null, ended: null, findingId: 'f1' };
const html = (s: object) => decode(renderToStaticMarkup(<StandingBeside orgSlug="acme" projectId="p1" s={{ ...NONE, ...s } as never} />));

describe('a decision that stands', () => {
  it('is named by how the question stands, with what it holds and the way to its finding', () => {
    const h = html({ state: 'accepted', decision: d({}) });
    expect(h).toContain(FINDING_ITEMS_COPY.page.decision.why);
    expect(h).toContain(`${FINDING_ITEMS_COPY.state.accepted('30 Jun 2027')}.`);
    expect(h).toContain('We check by hand');
    expect(h).toContain('href="/orgs/acme/projects/p1/findings/f1"');
  });
  it('covers a part and leaves the question open', () => {
    expect(html({ beside: d({ kind: 'exception', covers: 'part', bearer: null, texts: { body: 'The committee', coverage: 'The records of 2024' } }) })).toContain(FINDING_ITEMS_COPY.state.openPart('30 Jun 2027'));
  });
  it('that ended says what it was and when it ended', () => {
    const h = html({ ended: { decision: d({ kind: 'exception', bearer: null }), how: 'last_day', on: '2027-06-30', word: null, row: null } });
    expect(h).toContain(FINDING_ITEMS_COPY.page.was.exception('1 Dec 2026'));
    expect(h).toContain(FINDING_ITEMS_COPY.page.ended.lastDay('30 Jun 2027'));
  });
});

describe('the record that a question cannot be answered any more', () => {
  it('says what stays open, why, by whom, until when, and what happens now', () => {
    const h = decode(renderToStaticMarkup(<LimitBeside orgSlug="acme" d={d({ kind: 'cannot_establish', bearer: null, itemId: null, lastDay: null, lookAgainOn: '2028-05-04', goOn: 'gap_stated', texts: { leavesOpen: 'Who labelled it', reason: 'The hospital closed' } })} />));
    for (const t of [C.limitHeading, C.limit('1 Dec 2026'), 'Who labelled it', 'The hospital closed', 'Grace A.', '4 May 2028', FINDING_ITEMS_COPY.page.decision.goOnWord.gap_stated]) expect(h).toContain(t);
  });
});
