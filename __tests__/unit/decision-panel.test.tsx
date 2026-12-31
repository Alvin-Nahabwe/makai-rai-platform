import { FINDING_ITEMS_COPY } from '@/lib/findings/items/copy';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DecisionPanel } from '@/components/findings/DecisionPanel';
import type { ItemDecisionView } from '@/types/api';

/** FR-FND-05: what the panel of a decision says of its end and of its days. */
const user = { userId: 'u', name: 'Amina N.', formerMember: false };
const decision = (over: Partial<ItemDecisionView>): ItemDecisionView => ({
  id: 'd', projectId: 'p', stage: 'in-processing', questionId: 'Q-IP-07', itemId: 'i', findingId: 'f', number: 1, kind: 'not_examining', code: null, endsDecisionId: null, bearer: null, covers: null,
  goOn: null, decidedBy: { kind: 'member', user }, deciderRole: 'owner', decidedOn: null, lastDay: null, lookAgainOn: null, texts: { goOnWithout: 'We watch it.', bringBack: 'A complaint.', reason: 'No budget.' },
  textsErased: null, evidence: null, enteredBy: user, enteredByRole: 'owner', receivedAt: '2027-01-04T09:00:00.000Z', ...over,
});
/** Each row as [label, text]. */
const rows = (d: ItemDecisionView) => [...renderToStaticMarkup(<DecisionPanel d={d} orgSlug="o" />).matchAll(/<dt>(.*?)<\/dt><dd>(.*?)<\/dd>/g)].map((m) => [m[1], m[2].replace(/<[^>]*>/g, '')]);

describe('the panel of a decision', () => {
  it('says once how a decision not to examine ends, with its last day where it has one', () => {
    const ends = (lastDay: string | null) => rows(decision({ lastDay })).filter(([, text]) => /2027|start to use/.test(text) && !text.startsWith('Amina'));
    expect(ends(null)).toEqual([['Ends', 'When people start to use the system']]);
    expect(ends('2027-06-30')).toEqual([['Ends', 'After 30 Jun 2027, or earlier when people start to use the system']]);
  });
  it('gives the day a decision was recorded as that, and not as the day it was taken', () => {
    for (const decidedOn of [null, '2026-12-01']) expect(rows(decision({ decidedOn })).find(([, text]) => text.startsWith('Amina'))?.[1], String(decidedOn)).toMatch(/, recorded on 4 Jan 2027$/);
  });
  it('says of an acceptance for other people that it is the team\'s own entry, and of one for the project nothing of the kind', () => {
    const html = (bearer: 'other_people' | 'project') => renderToStaticMarkup(<DecisionPanel d={decision({ kind: 'accepted', bearer, lastDay: '2027-06-30', texts: { reason: 'R', inCharge: 'Head' } })} orgSlug="o" />);
    const words = 'This is the team&#x27;s own entry. The platform does not record whether the person in charge saw it.';
    expect(html('other_people')).toContain(words);
    expect(html('project')).not.toContain(words);
  });
  it('says of an erased text that it is erased, beside the day that the decision has', () => {
    const d = decision({ kind: 'accepted', bearer: 'other_people', lastDay: '2027-06-30', decidedOn: '2027-01-02', texts: null, textsErased: { erasedOn: '2027-03-02' } as ItemDecisionView['textsErased'] });
    expect(rows(d).map(([, text]) => text)).toContain('(text erased), on 2 Jan 2027');
  });
  it('names the questions behind a finding that cannot be accepted, and says so of each of several', () => {
    const { ruleQuestions } = FINDING_ITEMS_COPY.page.old;
    expect(ruleQuestions(['One?'])).toBe('It is about this question: "One?"');
    expect(ruleQuestions(['One?', 'Two?'])).toBe('This is true of each of these questions: "One?" "Two?"');
  });
});
