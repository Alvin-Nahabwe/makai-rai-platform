import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { DecisionVersionView } from '@/types/api';

/** An answer that a body waived it is stored as "Not yet" (FR-DEC-01): wherever a page names the answer, it reads as the question's own words for it. */
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh() {} }), usePathname: () => '/x', useParams: () => ({ slug: 'acme' }) }));
const { ConflictView } = await import('@/components/decision/ConflictView');
const { DecisionHistoryList } = await import('@/components/decision/DecisionHistoryList');
const { ReadingDecision } = await import('@/components/question/ReadingDecision');
const { savedArrivalFor } = await import('@/components/question/SavedArrival');
const { answerLabel } = await import('@/lib/question/answerWords');

const answerLabels = { done: 'Yes, everyone gave consent', partly: 'Some gave it', not_yet: 'No, not so far', not_applicable: 'No personal data' };
const waived = { label: 'No, a body waived it', prompt: 'Say for which data.' };
const q = { answerLabels, waived };
const v = (more: Partial<DecisionVersionView> = {}): DecisionVersionView => ({
  id: 'v1', projectId: 'p1', stage: 'pre-processing', questionId: 'Q-PP-13', versionNumber: 2, baseVersionNumber: 1, content: { contentVersionId: 'c', semver: '9.9.9', contentHash: 'h' }, status: 'not_yet', scopeAnswer: null,
  optionsInPlace: [], reasonCode: null, reason: 'See the letter.', reasonErased: null, parts: null, partTextsErased: null, decidedBy: { kind: 'member', user: { userId: 'u1', name: 'Amina N.', formerMember: false } },
  declaredDate: '2026-12-30', declaredPrecision: 'day', withdrawalCode: null, enteredBy: { userId: 'u1', name: 'Amina N.', formerMember: false }, enteredByRole: 'assessor', receivedAt: '2026-12-30T07:42:00.000Z', evidence: [], waived: true, ...more,
});

describe('a waived answer', () => {
  it('has the question\'s own label, and the word for "Not yet" where the question\'s words are not known', () => {
    expect([answerLabel(q, 'not_yet', true), answerLabel(q, 'not_yet'), answerLabel({ answerLabels }, 'not_yet', true), answerLabel({}, 'not_yet', true)]).toEqual([waived.label, answerLabels.not_yet, answerLabels.not_yet, 'Not yet']);
  });
  it('reads so in the history, by the words of its own version', () => {
    const html = renderToStaticMarkup(<DecisionHistoryList orgSlug="acme" entries={[{ version: v(), seals: [], wording: { text: 'T', expectedPractice: 'P', answerLabels, waived } }]} />);
    expect(html).toContain(waived.label);
    expect(html).not.toContain(answerLabels.not_yet);
  });
  it('reads so on the page of a person who only reads', () => {
    const html = renderToStaticMarkup(<ReadingDecision orgSlug="acme" current={v()} historyCount={2} historyHref="/h" seals={[]} isScopeQuestion={false} question={q} />);
    expect(html).toContain(waived.label);
  });
  it('reads so in the line after a save', () => {
    const row = { questionId: 'Q-PP-13' } as never;
    expect(savedArrivalFor({ orgSlug: 'acme', projectId: 'p1', stage: 'pre-processing', rows: [row], viewerId: 'u1', current: new Map([['Q-PP-13', v()]]), questionOf: () => q }, 'Q-PP-13')?.label).toBe(waived.label);
  });
  it('is another answer than "Not yet" when two versions stand side by side', () => {
    const mine = { status: 'not_yet', scopeAnswer: null, optionsInPlace: [], reasonCode: null, reason: 'See the letter.', decidedBy: { kind: 'member', userId: 'u1' }, date: { day: '30', month: '12', year: '2026' }, evidenceIds: [], notUploaded: [], href: '/x' } as never;
    const html = renderToStaticMarkup(<ConflictView current={v()} mine={mine} viewerId="u2" question={q as never} currentQuestion={q} mineDecidedBy="Amina N." onSaveMine={() => {}} onEditMine={() => {}} onDiscard={() => {}} />);
    expect(html).toContain(waived.label);
    expect(html).toContain(answerLabels.not_yet);
    expect(html.match(/data-differs="true"><dt>[^<]*/g)?.[0]).toMatch(/Answer|Status/);
  });
});
