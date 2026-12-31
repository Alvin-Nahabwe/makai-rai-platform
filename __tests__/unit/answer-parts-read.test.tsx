import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { DecisionHistoryList, type HistoryEntry } from '@/components/decision/DecisionHistoryList';
import { reportClientError } from '@/lib/client/reportClientError';
import { ConflictView } from '@/components/decision/ConflictView';
import { ReadingDecision } from '@/components/question/ReadingDecision';
import { previewParts } from '@/components/review/reviewText';
import { loadContent } from '@/lib/content/loader';
import { NOT_RECORDED } from '@/lib/documents/copy';
import { newPartsSince } from '@/lib/question/changedSince';
import type { DecisionDraft } from '@/lib/question/draft';
import { panelQuestion } from '@/lib/question/panelQuestion';
import { choiceRows, partRows } from '@/lib/question/partRows';
import { PART_ROWS_COPY } from '@/lib/question/parts/copy';
import { buildStageRows } from '@/lib/question/stageList';
import type { DecisionVersionView } from '@/types/api';
import type { AnswerParts } from '@/types/record';

vi.mock('@/lib/client/reportClientError', () => ({ reportClientError: vi.fn() }));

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

  it('an empty threshold has no row where the team says that it had decided none', () => {
    const asks = structuredClone(panelQuestion(q('Q-PP-16')));
    const of = (codes: Record<string, string>, texts: Record<string, string> = {}) => partRows(version({ codes, texts }), asks, () => {}).map((r) => r.id);
    expect(of({ before: 'not_decided' })).not.toContain('threshold');
    expect(of({ before: 'not_decided' })).toContain('before');
    expect(of({ before: 'yes' })).toContain('threshold');
    expect(of({ before: 'not_decided' }, { threshold: 'Five points.' })).toContain('threshold');
  });

  it('erased texts are one row that does not say which boxes were filled, and the choices stay', () => {
    expect(rows(ERASED)).toEqual([[R, choice('Q-IP-04', 'result', 'concern')], [PART_ROWS_COPY.texts, "Text erased on 2 Mar 2027 at your organisation's request."]]);
  });

  it('none for an answer that has none: another status, a withdrawal, a question that had no parts then', () => {
    for (const status of ['not_yet', 'not_applicable', 'withdrawn'] as const) expect(rows(version(null, { status })), status).toEqual([]);
    expect(partRows(OLD, panelQuestion(q('Q-IP-04', BEFORE)))).toEqual([]);
    // What was typed under "Yes" and is not part of the answer now.
    expect(rows({ ...CONCERN, status: 'not_yet' })).toEqual([]);
  });

  describe('what the words here cannot show is said, on the page and in the log, and takes nothing else away', () => {
    afterEach(() => { vi.restoreAllMocks(); });
    const log = () => vi.spyOn(console, 'error').mockImplementation(() => {});
    it('a choice that its version does not define', () => {
      const said = log();
      expect(rows(version({ codes: { result: 'nonsense' } as never, texts: { threshold: 'x' } }))).toEqual([[R, PART_ROWS_COPY.unreadable], [T, 'x']]);
      expect(said).toHaveBeenCalledWith(expect.stringContaining('nonsense'));
    });
    it.each([['a part', NOW], ['any part, as a version that is no longer listed', BEFORE]])('%s that the question does not have', (_n, semver) => {
      const said = log();
      const held = version({ codes: { basis: 'record' } as never, texts: {} });
      expect(partRows(held, panelQuestion(q('Q-IP-04', semver))).at(-1)).toMatchObject({ label: PART_ROWS_COPY.others, value: PART_ROWS_COPY.unreadable });
      expect(said).toHaveBeenCalledWith(expect.stringContaining('basis'));
      expect(partRows(held, undefined)).toHaveLength(1);
    });
  });

  it('hands out the code of a choice, by which two versions are compared', () => {
    expect(partRows(CONCERN, panelQuestion(q('Q-IP-04')))[0].code).toBe('concern');
    expect(partRows(CONCERN, panelQuestion(q('Q-IP-04')))[1]).not.toHaveProperty('code');
  });

  it('says "Not recorded" in the words of the documents', () => { expect(PART_ROWS_COPY.notRecorded).toBe(NOT_RECORDED); });
});

describe('the ticks of a list and the main reason, as a screen reads them', () => {
  const list = q('Q-PP-17');
  const [A, B] = list.options!;
  const words = (code: string) => (code === 'ny_planned_later' ? 'Planned for a later stage' : undefined);
  const rows = (v: Partial<DecisionVersionView>, of = 'Q-PP-17') => choiceRows(version(null, v), panelQuestion(q(of)), words).map((r) => [r.label, r.value]);
  it('names what is ticked, and says when a "Yes" or "Partly" to a list has no tick', () => {
    expect(rows({ status: 'partly', optionsInPlace: [A, B] })).toEqual([[PART_ROWS_COPY.ticked, `${A}; ${B}`]]);
    expect(rows({ status: 'done' })).toEqual([[PART_ROWS_COPY.ticked, PART_ROWS_COPY.noTicks]]);
    expect(rows({ status: 'not_yet' })).toEqual([]);
    expect(rows({ status: 'done' }, 'Q-IP-04')).toEqual([]);
  });
  it('names the main reason of a "Not yet" or "Not applicable", or its code where no version has words for it', () => {
    expect(rows({ status: 'not_yet', reasonCode: 'ny_planned_later' }, 'Q-IP-04')).toEqual([[PART_ROWS_COPY.mainReason, 'Planned for a later stage']]);
    expect(rows({ status: 'not_yet', reasonCode: 'ny_gone' as never }, 'Q-IP-04')).toEqual([[PART_ROWS_COPY.mainReason, 'ny_gone']]);
  });
});

describe('the history', () => {
  it('shows the ticks and the main reason of each version', () => {
    const list = q('Q-PP-17');
    const of = (v: DecisionVersionView): HistoryEntry => ({ version: v, seals: [], mainReason: v.reasonCode === null ? undefined : 'Planned for a later stage', wording: { text: 't', expectedPractice: 'e', answerLabels: null, options: list.options } });
    const h = text(renderToStaticMarkup(<DecisionHistoryList orgSlug="a" entries={[
      of(version(null, { id: 'v2', versionNumber: 2, status: 'partly', optionsInPlace: [list.options![1]] })), of(version(null, { status: 'not_yet', reasonCode: 'ny_planned_later' }))]} />));
    expect(h).toContain(`|${PART_ROWS_COPY.ticked}|${list.options![1]}|`);
    expect(h).toContain(`|${PART_ROWS_COPY.mainReason}|Planned for a later stage|`);
  });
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
  it('shows the ticks of a list and the main reason', () => {
    const list = q('Q-PP-17');
    const read = (v: Partial<DecisionVersionView>, mainReason?: string) => text(renderToStaticMarkup(<ReadingDecision orgSlug="a" current={version(null, v)} historyCount={1} historyHref="/h" seals={[]} isScopeQuestion={false} question={panelQuestion(list)} mainReason={mainReason} />));
    expect(read({ status: 'partly', optionsInPlace: [list.options![0]] })).toContain(`|${PART_ROWS_COPY.ticked}|${list.options![0]}|`);
    expect(read({ status: 'not_yet', reasonCode: 'ny_planned_later' }, 'Planned for a later stage')).toContain(`|${PART_ROWS_COPY.mainReason}|Planned for a later stage|`);
  });
  it('an old answer has no row, and no empty list', () => { expect(card(OLD, BEFORE)).not.toContain('answer-rows'); });
});

describe('a conflict', () => {
  const mine = (parts: AnswerParts, more: Partial<DecisionDraft> = {}): DecisionDraft => ({
    status: 'done', scopeAnswer: null, optionsInPlace: [], reasonCode: null, reason: 'Compared by sex.', decidedBy: { kind: 'member', userId: 'u-me' },
    date: { day: '29', month: '12', year: '2026' }, evidenceIds: [], notUploaded: [], parts, ...more,
  } as unknown as DecisionDraft);
  const view = (current: DecisionVersionView, m: DecisionDraft, semver = NOW, id = 'Q-IP-04') => renderToStaticMarkup(
    <ConflictView current={current} mine={m} viewerId="u-me" question={panelQuestion(q(id))} currentQuestion={panelQuestion(q(id, semver))}
      reasonWords={(code) => ({ ny_planned_later: 'Planned for a later stage', ny_unsure_how: 'We are not sure how' })[code]} mineEvidence={(m.evidenceIds ?? []).map(() => 'a.pdf')}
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
  it('shows and marks other ticks of a list, whatever their order', () => {
    const [A, B, C] = q('Q-PP-17').options!;
    const saved = (ticks: string[]) => version(null, { questionId: 'Q-PP-17', status: 'partly', optionsInPlace: ticks });
    const of = (ticks: string[]) => mine({ codes: {}, texts: {} }, { status: 'partly', optionsInPlace: ticks });
    const h = view(saved([A]), of([B, C]), NOW, 'Q-PP-17');
    expect(marked(h)).toEqual([expect.arrayContaining([PART_ROWS_COPY.ticked]), expect.arrayContaining([PART_ROWS_COPY.ticked])]);
    expect(text(h)).toContain(`${B}; ${C}`);
    const same = marked(view(saved([A, B]), of([B, A]), NOW, 'Q-PP-17'));
    expect(same.flat()).not.toContain(PART_ROWS_COPY.ticked);
  });
  it('reads a tick by the name that its option has now', () => {
    const [A] = q('Q-PP-17').options!;
    const renamed = { ...panelQuestion(q('Q-PP-17')), optionsBefore: { [A]: ['An earlier name'] } };
    const h = renderToStaticMarkup(<ConflictView current={version(null, { status: 'partly', optionsInPlace: ['An earlier name'] })} mine={mine({ codes: {}, texts: {} }, { status: 'partly', optionsInPlace: [A] })}
      viewerId="u-me" question={renamed} onSaveMine={() => {}} onEditMine={() => {}} onDiscard={() => {}} />);
    expect(marked(h).flat()).not.toContain(PART_ROWS_COPY.ticked);
  });
  it('shows and marks another main reason', () => {
    const saved = version(null, { status: 'not_yet', reasonCode: 'ny_planned_later' });
    const h = view(saved, mine({ codes: {}, texts: {} }, { status: 'not_yet', reasonCode: 'ny_unsure_how' }));
    expect(marked(h)).toEqual([[PART_ROWS_COPY.mainReason], [PART_ROWS_COPY.mainReason]]);
    for (const s of ['Planned for a later stage', 'We are not sure how']) expect(text(h)).toContain(s);
    expect(view(saved, mine({ codes: {}, texts: {} }, { status: 'not_yet', reasonCode: 'ny_planned_later' }))).not.toContain(D);
    // A reason chosen under an answer that is not chosen any more is not sent, and not shown.
    expect(text(view(CONCERN, mine({ codes: { result: 'concern' }, texts: { threshold: 'A gap of 5 points.' } }, { reasonCode: 'ny_unsure_how' })))).not.toContain(PART_ROWS_COPY.mainReason);
  });
  it('compares evidence by the items, not by their names or order', () => {
    const files = (...ids: string[]) => ids.map((id) => ({ id, kind: 'file', fileName: 'a.pdf', url: null, label: null, erased: null })) as never;
    const saved = (...ids: string[]) => ({ ...CONCERN, evidence: files(...ids) });
    const of = (...ids: string[]) => mine({ codes: { result: 'concern' }, texts: { threshold: 'A gap of 5 points.' } }, { evidenceIds: ids });
    expect(marked(view(saved('e1', 'e2'), of('e2', 'e1')))).toEqual([[], []]);
    expect(marked(view(saved('e1'), of('e2')))).toEqual([['Evidence'], ['Evidence']]);
  });
  it('compares a choice by its code, and a text by what a person sees', () => {
    const later = marked(view(CONCERN, mine({ codes: { result: 'concern' }, texts: { threshold: 'A gap of 5 points.' } }), LATER))[1];
    expect(later).not.toContain(part('Q-IP-04', 'result').readingLabel);
    const accents = version({ codes: { result: 'concern' }, texts: { threshold: 'Caf\u00e9' } }, { reason: 'Caf\u00e9' });
    expect(view(accents, mine({ codes: { result: 'concern' }, texts: { threshold: 'Cafe\u0301' } }, { reason: 'Cafe\u0301' }))).not.toContain(D);
  });
  it('names the saved side in the words of its own version', () => {
    const [saved, own] = view(CONCERN, mine({ codes: { result: 'concern' }, texts: {} }), LATER).split('<h4>').slice(1).map(text);
    expect(saved).toContain(choice('Q-IP-04', 'result', 'concern', LATER));
    expect(own).toContain(choice('Q-IP-04', 'result', 'concern'));
    expect(choice('Q-IP-04', 'result', 'concern', LATER)).not.toBe(choice('Q-IP-04', 'result', 'concern'));
  });
  it('says so when the page does not have the version the saved answer was given under', () => {
    const h = renderToStaticMarkup(<ConflictView current={CONCERN} mine={mine({ codes: { result: 'concern' }, texts: {} })} viewerId="u-me" question={panelQuestion(q('Q-IP-04'))} currentQuestion={{}}
      onSaveMine={() => {}} onEditMine={() => {}} onDiscard={() => {}} />);
    expect(text(h.split('<h4>')[1])).toContain(PART_ROWS_COPY.unreadable);
    // The view runs in the browser, whose console nobody reads: the server is told.
    expect(vi.mocked(reportClientError).mock.calls.map(([r]) => [r.kind, (r.error as Error).name])).toContainEqual(['error', 'AnswerPartsUnreadable']);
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
  it('and not a question that does not apply', () => {
    const conditional = { ...q('Q-IP-04'), condition: q('Q-PP-13').condition };
    const of = (gate: 'yes' | 'no') => buildStageRows({ questions: [conditional], current: new Map([['Q-IP-04', OLD]]), gate, openFindingsByQuestion: new Map(), changed: [], reworded: [] })[0];
    expect(of('yes').resultOpen).toBe(true);
    expect(of('no')).not.toHaveProperty('resultOpen');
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
    // "What was missing" is asked after one result only, so it is new to an answer that has this result and to no other.
    const without = { answerParts: q('Q-IP-04').answerParts!.filter((p) => p.id !== 'missing') };
    expect(newPartsSince(CONCERN, without, q('Q-IP-04'))).toBe(false);
    expect(newPartsSince(LITTLE, without, q('Q-IP-04'))).toBe(true);
    expect(since(CONCERN, LATER, NOW)).toBe(false);
  });
});

describe('the review of a stage', () => {
  const preview = {
    byStatus: { done: 2, partly: 0, not_yet: 0, not_applicable: 0 }, byReasonCode: {}, noDecision: [], doneWithoutEvidence: 0, enteredByPeople: 1, openFindings: 0, openMitigations: 0,
    sealer: { name: 'Grace A.', role: 'reviewer' as const }, rewordedSinceDecision: 0, scopeAnswer: null, evidence: { files: 0, links: 0 },
  };
  it('counts the concerns and the results that are missing, and says nothing where no question asks for a result', () => {
    expect(previewParts({ ...preview, results: { concern: 1, missing: 2 } }, {}).lines).toEqual(expect.arrayContaining(['Answers that report a problem: 1', 'Results not recorded: 2']));
    expect(previewParts(preview, {}).lines.join()).not.toMatch(/problem|Results/);
  });
});
