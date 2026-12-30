import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { DecisionVersionView } from '@/types/api';

/** An answer that a body waived it is stored as "Not yet" (FR-DEC-01): wherever a page names the answer, it reads as the question's own words for it. */
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh() {} }), usePathname: () => '/x', useParams: () => ({ slug: 'acme' }) }));
const { ConflictView } = await import('@/components/decision/ConflictView');
const { DecisionHistoryList } = await import('@/components/decision/DecisionHistoryList');
const { ReadingDecision } = await import('@/components/question/ReadingDecision');
const { savedArrivalFor } = await import('@/components/question/SavedArrival');
const { CONFLICT_EXCEPTION_COPY: EXCEPTION_ROW } = await import('@/lib/decision/form/conflict/copy');
const { STANDING_COPY } = await import('@/lib/question/standing/copy');
const { answerLabel } = await import('@/lib/question/answerWords');

const answerLabels = { done: 'Yes, everyone gave consent', partly: 'Some gave it', not_yet: 'No, not so far', not_applicable: 'No personal data' };
const waived = { label: 'No, a body waived it', prompt: 'Say for which data.' };
const q = { answerLabels, waived };
const v = (more: Partial<DecisionVersionView> = {}): DecisionVersionView => ({
  id: 'v1', projectId: 'p1', stage: 'pre-processing', questionId: 'Q-PP-13', versionNumber: 2, baseVersionNumber: 1, content: { contentVersionId: 'c', semver: '9.9.9', contentHash: 'h' }, status: 'not_yet', scopeAnswer: null,
  optionsInPlace: [], reasonCode: null, reason: 'See the letter.', reasonErased: null, parts: null, partTextsErased: null, decidedBy: { kind: 'member', user: { userId: 'u1', name: 'Amina N.', formerMember: false } },
  declaredDate: '2026-12-30', declaredPrecision: 'day', withdrawalCode: null, enteredBy: { userId: 'u1', name: 'Amina N.', formerMember: false }, enteredByRole: 'assessor', receivedAt: '2026-12-30T07:42:00.000Z', evidence: [], waived: true, ...more,
});

const NO_DAY = { day: '', month: '', year: '' };
const BOXES = { body: 'The ethics committee', coverage: 'The recordings of 2024', covers: 'part', reference: 'REC-7', decidedOn: { day: '1', month: '2', year: '2026' }, lastDay: { day: '31', month: '12', year: '2027' }, noLastDay: false, evidenceId: null };
/** Two versions side by side: the saved one, and one that holds `more`. */
const conflict = (more: object, current = v(), items: object = { says: {}, asks: {} }): string => renderToStaticMarkup(<ConflictView
  current={current} viewerId="u2" question={{ ...q, ruleBehind: 'exception' } as never} currentQuestion={q} items={items as never} mineDecidedBy="Amina N." onSaveMine={() => {}} onEditMine={() => {}} onDiscard={() => {}}
  mine={{ scopeAnswer: null, optionsInPlace: [], reasonCode: null, reason: '', decidedBy: null, date: NO_DAY, evidenceIds: [], notUploaded: [], href: '', ...more } as never} />);
const rowsOf = (html: string): string[][] => [...html.matchAll(/<dt>([^<]*): <\/dt><dd><bdi>([^<]*)</g)].map((m) => [m[1], m[2]].map((t) => t.replaceAll('&quot;', '"').replaceAll('&#x27;', "'")));

describe('the exception recorded with an answer', () => {
  const exception = { id: 'd1', kind: 'exception', number: 1, code: null, bearer: null, covers: 'all', goOn: null, decidedBy: null, deciderRole: null, decidedOn: '2026-02-01', lastDay: '2027-12-31', lookAgainOn: null, texts: { body: 'The ethics committee', coverage: 'The recordings of 2024' },
    textsErased: null, evidence: null, enteredBy: { userId: 'u1', name: 'Amina N.', formerMember: false }, receivedAt: '2026-12-30T07:42:00.000Z' } as never;
  const entry = (more: object) => renderToStaticMarkup(<DecisionHistoryList orgSlug="acme" entries={[{ version: v(), seals: [], wording: null, ...more }]} />);
  it('stands under its version in the history, with what it holds', () => {
    const html = entry({ exceptions: [exception] });
    for (const t of ['The ethics committee', 'The recordings of 2024', '31 Dec 2027']) expect(html).toContain(t);
  });
  it('is not mentioned where a version has none', () => { expect(entry({})).not.toContain('exception'); });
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
  it('says beside a waived answer where the exception of the saved version is, and shows what the unsaved one holds', () => {
    const html = conflict({ status: 'not_yet', waived: true, exception: BOXES });
    expect(rowsOf(html)).toContainEqual(['The waiver', EXCEPTION_ROW.inHistory]);
    expect(rowsOf(html)).toContainEqual(['The waiver', 'Granted by: The ethics committee. Covers: The recordings of 2024. Everything that is still missing: No, only a part. Granted on 1 Feb 2026. Last day: 31 Dec 2027. Reference: REC-7. Letter or minute: none linked.']);
  });
  it('says so of an exception beside "Partly", and names what is not filled in yet', () => {
    const html = conflict({ status: 'partly', exception: { ...BOXES, body: ' ', covers: '', decidedOn: NO_DAY, lastDay: NO_DAY, noLastDay: true, reference: '' } }, v({ status: 'partly', waived: undefined }));
    expect(rowsOf(html)).toContainEqual(['The exception', 'Granted by: not filled in. Covers: The recordings of 2024. Everything that is still missing: not filled in. Granted on: not filled in. It has no last day. Letter or minute: none linked.']);
    expect(rowsOf(html)).toContainEqual(['The exception', EXCEPTION_ROW.notKnown]);
  });
  it('shows no such row for an answer that takes no exception, or that has none', () => {
    expect(conflict({ status: 'done', exception: BOXES }, v({ status: 'partly', waived: undefined }))).not.toContain('The exception');
    expect(conflict({ status: 'partly' }, v({ status: 'partly', waived: undefined }))).not.toContain('The exception');
  });
  it('shows the reply about a decision that stands, or that it is still to be given', () => {
    const items = { says: {}, asks: { partly: 'covers' as const }, standing: { id: 'd1', kind: 'exception' as const, lastDay: null, by: 'A', at: '2026-03-04T08:00:00.000Z', text: 'x', stays: '', ends: '' } };
    const label = STANDING_COPY.legend.covers;
    expect(rowsOf(conflict({ status: 'partly', standing: { decisionId: 'd1', reply: 'not_sure' } }, undefined, items))).toContainEqual([label, 'Not sure']);
    expect(rowsOf(conflict({ status: 'partly', standing: { decisionId: 'other', reply: 'yes' } }, undefined, items))).toContainEqual([label, 'not chosen yet']);
    expect(conflict({ status: 'not_yet' }, undefined, items)).not.toContain(label);
  });
});
