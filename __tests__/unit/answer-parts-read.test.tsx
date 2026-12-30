import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { DecisionHistoryList } from '@/components/decision/DecisionHistoryList';
import { ConflictView } from '@/components/decision/ConflictView';
import { ReadingDecision } from '@/components/question/ReadingDecision';
import { previewParts } from '@/components/review/reviewText';
import { loadContent } from '@/lib/content/loader';
import { NOT_RECORDED } from '@/lib/documents/copy';
import { newPartsSince } from '@/lib/question/changedSince';
import type { DecisionDraft } from '@/lib/question/draft';
import { panelQuestion } from '@/lib/question/panelQuestion';
import { partRows } from '@/lib/question/partRows';
import { PART_ROWS_COPY } from '@/lib/question/parts/copy';
import { buildStageRows } from '@/lib/question/stageList';
import type { DecisionVersionView } from '@/types/api';
import type { AnswerParts } from '@/types/record';

/** Where an answer is read (FR-DEC-04, FR-DEC-08): its history, the reader's card, a conflict, the stage list and the review of a stage. */
const BEFORE = '0.0.3-fixture';   // no question has parts
const NOW = '0.0.5-fixture';      // Q-IP-04: result, what was missing, threshold; Q-PO-01: in place, basis
const LATER = '0.0.6-fixture';    // Q-IP-04 also asks for the basis
const q = (id: string, semver = NOW) => loadContent(semver).questions.get(id)!;
const part = (id: string, p: string, semver = NOW) => q(id, semver).answerParts!.find((x) => x.id === p)!;
const choice = (id: string, p: string, code: string, semver = NOW) => part(id, p, semver).choices!.find((c) => c.code === code)!.label;
const version = (parts: AnswerParts | null, more: Partial<DecisionVersionView> = {}): DecisionVersionView => ({
  id: 'v1', versionNumber: 1, status: 'done', scopeAnswer: null, optionsInPlace: [], reasonCode: null, reason: 'Compared by sex.', parts, partTextsErased: null, reasonErased: null,
  withdrawalCode: null, baseVersionNumber: null, questionId: 'Q-IP-04', enteredBy: { userId: 'u-me', name: 'Amina N.', formerMember: false },
  decidedBy: { kind: 'member', user: { userId: 'u-me', name: 'Amina N.', formerMember: false } }, declaredDate: '2026-12-29', receivedAt: '2026-12-29T09:00:00.000Z', evidence: [],
  content: { contentVersionId: NOW, semver: NOW, contentHash: 'h' }, ...more,
} as unknown as DecisionVersionView);
const CONCERN = version({ codes: { result: 'concern' }, texts: { threshold: 'A gap of 5 points.' } });
const LITTLE = version({ codes: { result: 'too_little' }, texts: { missing: 'Only 9 people over 60.' } });
const ERASED = version({ codes: { result: 'concern' }, texts: {} }, { partTextsErased: { erasedOn: '2027-03-02' } as never });
const OLD = version(null, { content: { contentVersionId: BEFORE, semver: BEFORE, contentHash: 'h' } as never });
const text = (h: string) => h.replace(/<[^>]+>/g, '|').replace(/\|+/g, '|').replaceAll('&quot;', '"').replaceAll('&#x27;', "'");

describe('the parts of an answer as a screen reads them', () => {
  const rows = (v: DecisionVersionView, id = 'Q-IP-04', semver = NOW) => partRows(v, panelQuestion(q(id, semver))).map((r) => [r.label, r.value]);
  const R = part('Q-IP-04', 'result').readingLabel, T = part('Q-IP-04', 'threshold').readingLabel, M = part('Q-IP-04', 'missing').readingLabel;

  it('each part with its short label and its words, in the order of the form; an empty one says so', () => {
    expect(rows(CONCERN)).toEqual([[R, choice('Q-IP-04', 'result', 'concern')], [T, 'A gap of 5 points.']]);
    expect(rows(LITTLE)).toEqual([[R, choice('Q-IP-04', 'result', 'too_little')], [M, 'Only 9 people over 60.'], [T, NOT_RECORDED]]);
    expect(rows(version({ codes: {}, texts: {} }))).toEqual([[R, NOT_RECORDED], [T, NOT_RECORDED]]);
  });

  it('erased texts are one row that does not say which boxes were filled, and the choices stay', () => {
    expect(rows(ERASED)).toEqual([[R, choice('Q-IP-04', 'result', 'concern')], [PART_ROWS_COPY.texts, "Text erased on 2 Mar 2027 at your organisation's request."]]);
  });

  it('none for an answer that has none: another status, a withdrawal, a question that had no parts then', () => {
    for (const status of ['not_yet', 'not_applicable', 'withdrawn'] as const) expect(rows(version(null, { status })), status).toEqual([]);
    expect(partRows(OLD, panelQuestion(q('Q-IP-04', BEFORE)))).toEqual([]);
    expect(partRows(CONCERN, undefined)).toEqual([]);
  });

  it('a code that its version does not define is a broken record, never a blank', () => {
    expect(() => rows(version({ codes: { result: 'nonsense' } as never, texts: {} }))).toThrow(/nonsense/);
  });

  it('says "Not recorded" in the words of the documents', () => { expect(PART_ROWS_COPY.notRecorded).toBe(NOT_RECORDED); });
});

describe('the history', () => {
  const entry = (v: DecisionVersionView, semver: string) => ({
    version: v, seals: [], wording: { text: 't', expectedPractice: 'e', answerLabels: null, answerParts: panelQuestion(q('Q-IP-04', semver)).answerParts },
  });
  it('gives every version its own parts, and adds nothing to one from before there were any', () => {
    const [two, one] = renderToStaticMarkup(<DecisionHistoryList orgSlug="a" entries={[entry({ ...CONCERN, id: 'v2', versionNumber: 2 }, NOW), entry(OLD, BEFORE)]} />).split('data-version-number="1"');
    expect(text(two)).toContain(`|${part('Q-IP-04', 'result').readingLabel}|${choice('Q-IP-04', 'result', 'concern')}|`);
    expect(text(two)).toContain('|A gap of 5 points.|');
    for (const label of [part('Q-IP-04', 'result').readingLabel, NOT_RECORDED]) expect(one).not.toContain(label);
  });
  it('names a choice in the words it was made in', () => {
    const h = renderToStaticMarkup(<DecisionHistoryList orgSlug="a" entries={[entry(CONCERN, LATER)]} />);
    expect(text(h)).toContain(choice('Q-IP-04', 'result', 'concern', LATER));
  });
});

describe("the reader's card", () => {
  const card = (v: DecisionVersionView, semver = NOW) =>
    renderToStaticMarkup(<ReadingDecision orgSlug="a" current={v} historyCount={1} historyHref="/h" seals={[]} isScopeQuestion={false} question={panelQuestion(q('Q-IP-04', semver))} />);
  it('shows the parts between the reason and who decided', () => {
    const t = text(card(CONCERN));
    const at = ['Compared by sex.', choice('Q-IP-04', 'result', 'concern'), 'A gap of 5 points.', 'Decided by'].map((s) => t.indexOf(s));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });
  it('an old answer has no row, and no empty list', () => { expect(card(OLD, BEFORE)).not.toContain('answer-rows'); });
});

describe('a conflict', () => {
  const mine = (parts: AnswerParts, more: Partial<DecisionDraft> = {}): DecisionDraft => ({
    status: 'done', scopeAnswer: null, optionsInPlace: [], reasonCode: null, reason: 'Compared by sex.', decidedBy: { kind: 'member', userId: 'u-me' },
    date: { day: '29', month: '12', year: '2026' }, evidenceIds: [], notUploaded: [], parts, ...more,
  } as unknown as DecisionDraft);
  const view = (current: DecisionVersionView, m: DecisionDraft, semver = NOW) => renderToStaticMarkup(
    <ConflictView current={current} mine={m} viewerId="u-me" question={panelQuestion(q('Q-IP-04'))} currentQuestion={panelQuestion(q('Q-IP-04', semver))}
      mineDecidedBy="you" onSaveMine={() => {}} onEditMine={() => {}} onDiscard={() => {}} />);
  const D = 'conflict-view__differs';
  /** The labels of a column's rows that are marked as different. */
  const marked = (h: string) => h.split('<h4>').slice(1).map((col) => [...col.matchAll(/<div data-differs="true"><dt>(.*?): <\/dt><dd>.*?<\/dd>(.*?)<\/div>/g)].map((m) => { expect(m[2]).toContain(D); return m[1]; }));

  it('shows the parts of both sides and marks the rows that differ', () => {
    const h = view(CONCERN, mine({ codes: { result: 'too_little' }, texts: { missing: 'Too few.' } }));
    for (const s of [choice('Q-IP-04', 'result', 'concern'), 'A gap of 5 points.', choice('Q-IP-04', 'result', 'too_little'), 'Too few.', NOT_RECORDED]) expect(text(h)).toContain(s);
    const [R, M, T] = ['result', 'missing', 'threshold'].map((p) => part('Q-IP-04', p).readingLabel);
    expect(marked(h)).toEqual([[R, T], [R, M, T]]);
  });
  it('marks nothing when both say the same, however the decider is worded', () => {
    expect(view(CONCERN, mine({ codes: { result: 'concern' }, texts: { threshold: ' A gap of 5 points. ' } }))).not.toContain(D);
  });
  it('marks a difference outside the parts too: answer, reason, decider and date', () => {
    const h = view(CONCERN, mine({ codes: {}, texts: {} }, { status: 'not_yet', reason: 'Other.', date: { day: '28', month: '12', year: '2026' } }));
    expect(marked(h)[1]).toEqual(['Status', 'Reason', 'Decided by']);
    expect(marked(h)[0]).toContain(part('Q-IP-04', 'result').readingLabel);
  });
  it('a saved answer from before there were parts gets none', () => {
    const h = view(OLD, mine({ codes: { result: 'concern' }, texts: {} }), BEFORE).split('<h4>');
    expect(h[1]).not.toContain(part('Q-IP-04', 'result').readingLabel);
    expect(h[2]).toContain(part('Q-IP-04', 'result').readingLabel);
  });
});

describe('the stage list', () => {
  const row = (id: string, v: DecisionVersionView | null) =>
    buildStageRows({ questions: [q(id)], current: new Map(v === null ? [] : [[id, v]]), gate: null, openFindingsByQuestion: new Map(), changed: [], reworded: [] })[0];
  it('marks a "Yes" or "Partly" without a result, old or new, and nothing else', () => {
    for (const v of [OLD, version({ codes: {}, texts: { threshold: 'x' } }), version({ codes: {}, texts: {} }, { status: 'partly' })]) expect(row('Q-IP-04', v).resultOpen).toBe(true);
    for (const v of [CONCERN, ERASED, version(null, { status: 'not_yet' }), version(null, { status: 'withdrawn' }), null]) expect(row('Q-IP-04', v)).not.toHaveProperty('resultOpen');
    expect(row('Q-PO-01', version({ codes: {}, texts: {} }))).not.toHaveProperty('resultOpen');
  });
  it('and still counts it as answered', () => { expect(row('Q-IP-04', OLD).kind).toBe('done'); });
});

describe('new parts since an answer', () => {
  const since = (v: DecisionVersionView | null, then: string, now: string) => newPartsSince(v, q('Q-IP-04', then), q('Q-IP-04', now));
  it('holds for a "Yes" or "Partly" given before the question asked for one of them', () => {
    expect(since(OLD, BEFORE, NOW)).toBe(true);
    expect(since({ ...OLD, status: 'partly' }, BEFORE, NOW)).toBe(true);
    expect(since(CONCERN, NOW, LATER)).toBe(true);
  });
  it('and for no other answer, nor once the team has answered the question as it is', () => {
    for (const status of ['not_yet', 'not_applicable', 'withdrawn'] as const) expect(since({ ...OLD, status }, BEFORE, NOW), status).toBe(false);
    expect(since(CONCERN, NOW, NOW)).toBe(false);
    expect(since(version({ codes: {}, texts: {} }), NOW, NOW)).toBe(false);
    expect(since(null, BEFORE, NOW)).toBe(false);
    expect(since(CONCERN, LATER, NOW)).toBe(false);
  });
});

describe('the review of a stage', () => {
  const preview = {
    byStatus: { done: 2, partly: 0, not_yet: 0, not_applicable: 0 }, byReasonCode: {}, noDecision: [], doneWithoutEvidence: 0, enteredByPeople: 1, openFindings: 0, openMitigations: 0,
    sealer: { name: 'Grace A.', role: 'reviewer' as const }, rewordedSinceDecision: 0, scopeAnswer: null, evidence: { files: 0, links: 0 },
  };
  it('counts the concerns and the results that are missing, and says nothing where no question asks for a result', () => {
    expect(previewParts({ ...preview, results: { concern: 1, missing: 2 } }, {}).lines).toEqual(expect.arrayContaining(['Answers that report a concern: 1', 'Results not recorded: 2']));
    expect(previewParts(preview, {}).lines.join()).not.toMatch(/concern|Results/);
  });
});
