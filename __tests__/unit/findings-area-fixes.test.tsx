import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { FindingPageView } from '@/components/findings/FindingPageView';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import { formRequestOf } from '@/lib/findings/formRequest';
import { addFormControl, emptyMitigationValue } from '@/lib/findings/formRules';
import { stagesThatApply, UnknownDevelopmentStageError } from '@/lib/project/applicability';
import type { FindingPageData, LineItem } from '@/lib/findings/pageData';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh() {}, push() {} }), usePathname: () => '/o' }));

/**
 * Findings release Task 7, fix round 1 (task-7-sfh-review.md C1, H1, M1, M3; task-7-react-review.md M2; task-7-review.md M6, M7):
 * the S-15 opener's refusals, the add form's control after a draft, a line with no gap sentence, the named applicability error,
 * and the names of repeated links. Markup rendered from data, no database.
 */

const A = FINDINGS_COPY.areas;
const user = { userId: 'u1', name: 'Grace A.', formerMember: false };
const controls = [{ id: 'C-03', name: 'Bias Detection' }, { id: 'C-04', name: 'Data Audit' }];
const line = (over: Partial<LineItem> = {}): LineItem => ({
  questionId: 'Q-PP-04', questionText: 'Have you checked the data for bias?', gapSentence: 'No bias check of the data yet.', tier: 'good-practice',
  removed: false, answer: 'partly', status: 'short', answerWord: 'Partly', noControlCovers: false, unticked: null, ...over,
});
const finding = (over: Partial<FindingPageData> = {}, detail: Partial<FindingPageData['detail']> = {}): FindingPageData => ({
  orgSlug: 'o', orgId: 'org', projectId: 'p', projectName: 'Triage model', archived: false, viewer: { userId: 'u1', name: 'Grace A.' },
  kind: 'area', area: { id: 'PP-03', name: 'Historical Bias', retired: false }, tier: 'must-have', lines: [line()], closeArea: null, areaEarlier: [],
  gapSentence: null,
  detail: {
    id: 'f1', projectId: 'p', stage: 'pre-processing', source: 'area', questionId: null, decisionVersionId: null, riskArea: 'PP-03',
    title: null, description: null, raisedBy: user, raisedAt: '2026-11-15T07:00:00.000Z', state: 'open',
    openMitigations: 0, hasNoMitigation: true, overdueMitigations: 0, mitigations: [], acceptedRisk: null, acceptedRisks: [], events: [], seals: [],
    area: { name: 'Historical Bias', retired: false, questionIds: ['Q-PP-04'] }, ...detail,
  },
  title: 'Historical Bias', sourceLabel: FINDINGS_COPY.labels.areaFinding(1), stateLabel: FINDINGS_COPY.labels.open, questionText: null,
  version: null, contentSemver: '0.0.3-fixture', mitigations: [], closingRecords: [], closure: null, questionHref: null, ownerCannotAct: [],
  owners: [user], members: [user], controls, controlNames: controls, riskAreaName: 'Historical Bias', closeByDecision: null, closeBlocked: false,
  canMitigate: true, canAccept: true, canReopen: true, canWithdraw: false, ...over,
} as FindingPageData);
const page = (d: FindingPageData, request: Parameters<typeof FindingPageView>[0]['request'] = { kind: 'none' }) =>
  renderToStaticMarkup(<FindingPageView data={d} request={request} />);
const esc = (s: string) => s.replaceAll('&', '&amp;').replaceAll("'", '&#x27;').replaceAll('"', '&quot;');

describe('sfh C1: the opener in the address is never dropped without a word', () => {
  const ok = { controls, canMitigate: true, open: true, coverage: 'covered' as const };
  it('works out each refusal reason, a repeated parameter counting as malformed', () => {
    expect(formRequestOf({}, ok)).toEqual({ kind: 'none' });
    expect(formRequestOf({ control: 'C-03' }, ok)).toEqual({ kind: 'add', control: 'C-03' });
    expect(formRequestOf({ add: '1' }, ok)).toEqual({ kind: 'add', control: null });
    expect(formRequestOf({ control: 'C-99' }, ok)).toEqual({ kind: 'refused', control: 'C-99', reason: 'not_offered' });
    expect(formRequestOf({ control: 'C-03' }, { ...ok, canMitigate: false })).toEqual({ kind: 'refused', control: 'C-03', reason: 'cannot_add' });
    expect(formRequestOf({ control: 'C-03' }, { ...ok, open: false })).toEqual({ kind: 'refused', control: 'C-03', reason: 'not_open' });
    // Ruling T13-R3: a value that is not one control id is refused as malformed and never echoed.
    expect(formRequestOf({ control: ['C-03', 'C-04'] }, ok)).toEqual({ kind: 'refused', control: null, reason: 'malformed' });
    expect(formRequestOf({ control: '' }, ok)).toEqual({ kind: 'refused', control: null, reason: 'malformed' });
    // Round 2, N4: any `add` value opens the form as `add=1` does; only a control can be malformed.
    expect(formRequestOf({ add: 'yes' }, ok)).toEqual({ kind: 'add', control: null });
    expect(formRequestOf({ add: ['1', '1'] }, ok)).toEqual({ kind: 'add', control: null });
    expect(formRequestOf({ add: '1' }, { ...ok, open: false })).toEqual({ kind: 'refused', control: null, reason: 'not_open' });
  });

  it('the owner\'s answer of 1 Dec 2026 ("Point to writing one"): an area finding whose open lines no control covers refuses a control as none_covered; one that offers controls keeps not_offered', () => {
    const none = { controls: [], canMitigate: true, open: true, coverage: 'none_covered' as const };
    expect(formRequestOf({ control: 'C-03' }, none)).toEqual({ kind: 'refused', control: 'C-03', reason: 'none_covered' });
    expect(formRequestOf({ control: 'C-99' }, ok)).toEqual({ kind: 'refused', control: 'C-99', reason: 'not_offered' });
    // The other refusals keep their own reasons, and "Add a mitigation" with no control still opens the form.
    expect(formRequestOf({ control: 'C-03' }, { ...none, canMitigate: false })).toEqual({ kind: 'refused', control: 'C-03', reason: 'cannot_add' });
    expect(formRequestOf({ control: 'C-03' }, { ...none, open: false })).toEqual({ kind: 'refused', control: 'C-03', reason: 'not_open' });
    expect(formRequestOf({ add: '1' }, none)).toEqual({ kind: 'add', control: null });
  });

  it('ruling T13-R3 (screen review M-9): the line echoes a control only when it reads ^C-\\d{1,3}$; any other value is malformed, unechoed', () => {
    for (const bad of ['Call 0700 123 456 to unlock', 'C-1000', 'c-03', 'C-03 ', 'C-', 'C-0x1', '<b>C-01</b>']) {
      expect(formRequestOf({ control: bad }, ok), bad).toEqual({ kind: 'refused', control: null, reason: 'malformed' });
    }
    // An id of the right shape keeps its own refusal and is named: C-99 is not offered (as the keyboard e2e pins).
    expect(formRequestOf({ control: 'C-99' }, ok)).toEqual({ kind: 'refused', control: 'C-99', reason: 'not_offered' });
    expect(formRequestOf({ control: 'C-1' }, ok)).toEqual({ kind: 'refused', control: 'C-1', reason: 'not_offered' });
    // The malformed check comes first: a closed finding still does not echo it.
    expect(formRequestOf({ control: 'free text' }, { ...ok, open: false })).toEqual({ kind: 'refused', control: null, reason: 'malformed' });
  });

  it('the owner\'s answer of 2 Dec 2026 ("Own sentence"): a finding with no open line refuses a control as no_open_line, not none_covered', () => {
    const noLine = { controls: [], canMitigate: true, open: true, coverage: 'no_open_line' as const };
    expect(formRequestOf({ control: 'C-03' }, noLine)).toEqual({ kind: 'refused', control: 'C-03', reason: 'no_open_line' });
    expect(formRequestOf({ add: '1' }, noLine)).toEqual({ kind: 'add', control: null });
  });

  it('shows one status line in the mitigations section naming the control, in <bdi>, and the reason, for each reason', () => {
    for (const reason of ['not_offered', 'none_covered', 'no_open_line', 'cannot_add', 'not_open', 'malformed'] as const) {
      const html = page(finding(), { kind: 'refused', control: 'C-99<b>', reason });
      const section = html.slice(html.indexOf('aria-labelledby="f-mitigations"'));
      expect(section, reason).toContain(`id="f-form-request"`);
      expect(section, reason).toContain(`<bdi>C-99&lt;b&gt;</bdi>`);
      expect(section, reason).toContain(esc(A.formRefused[reason]));
      expect(html.match(/id="f-form-request"/g), reason).toHaveLength(1);
    }
  });

  it('says nothing when there is no request, and opens no refusal for a usable one', () => {
    expect(page(finding())).not.toContain('f-form-request');
    expect(page(finding(), { kind: 'add', control: 'C-03' })).not.toContain('f-form-request');
  });
});

describe('sfh H1, react M2: the add form\'s control after a restored draft', () => {
  const draft = (followsControl: string | null) => ({ ...emptyMitigationValue(null), what: 'Kept words', followsControl });
  it('"Use this control" is applied over the draft and said', () => {
    expect(addFormControl(draft('C-04'), 'C-03', controls)).toEqual({ value: draft('C-03'), notice: { kind: 'applied', control: 'C-03' } });
    expect(addFormControl(draft('C-03'), 'C-03', controls)).toEqual({ value: draft('C-03'), notice: null });
  });
  it('a draft\'s control outside the list becomes no control, and says so', () => {
    expect(addFormControl(draft('C-01'), null, controls)).toEqual({ value: draft(null), notice: { kind: 'dropped', control: 'C-01' } });
    expect(addFormControl(draft('C-04'), null, controls)).toEqual({ value: draft('C-04'), notice: null });
    expect(addFormControl(draft(null), null, controls)).toEqual({ value: draft(null), notice: null });
  });
});

describe('sfh M1: a line with no gap sentence', () => {
  it('a removed question says it was removed', () => {
    const html = page(finding({ lines: [line({ removed: true, gapSentence: null, questionText: null })] }));
    expect(html).toContain(A.removedLine);
  });
  it('a live question with no gap sentence shows its question text and its link, never "removed"', () => {
    const html = page(finding({ lines: [line({ gapSentence: null })] }));
    expect(html).not.toContain(A.removedLine);
    expect(html).toContain('Have you checked the data for bias?');
    expect(html).toContain('/stages/pre-processing/questions/Q-PP-04');
  });
});

describe('task M6: repeated links carry their line in their name', () => {
  it('"Open the question" names its line', () => {
    expect(page(finding())).toContain(`aria-label="${esc(A.namedAction(A.lineQuestion, 'No bias check of the data yet.'))}"`);
  });
});

describe('round 2 N2: S-15\'s earlier findings are linked by the words that head their own page', () => {
  it('the gap sentence when there is one, else the question', () => {
    const html = page(finding({ areaEarlier: [
      { findingId: 'e1', title: 'Do you have a written data policy?', gapSentence: 'No written data policy yet.', state: 'open' },
      { findingId: 'e2', title: 'Is consent recorded?', gapSentence: null, state: 'open' },
    ] }));
    const earlier = html.slice(html.indexOf('aria-labelledby="f-earlier"'));
    expect(earlier).toContain('<bdi>No written data policy yet.</bdi>');
    expect(earlier).not.toContain('Do you have a written data policy?');
    expect(earlier).toContain('<bdi>Is consent recorded?</bdi>');
  });
});

describe('task M7: an earlier finding\'s S-15 heading matches the S-14 link', () => {
  it('the gap sentence is the heading, the question text under it', () => {
    const html = page(finding({ kind: 'earlier', gapSentence: 'No written data policy yet.', title: 'Do you have a written data policy?', lines: [] },
      { source: 'shortfall', questionId: 'Q-PP-01', riskArea: null, area: undefined }));
    expect(html).toMatch(/<h1[^>]*><bdi>No written data policy yet\.<\/bdi><\/h1>/);
    expect(html).toContain('Do you have a written data policy?');
  });
});

describe('sfh M3: an unknown development stage is a named error with the project and the key', () => {
  it('names the project id and the stage key', () => {
    const table = { stageApplicability: { concept: ['pre-processing'] } } as unknown as Parameters<typeof stagesThatApply>[0];
    expect(() => stagesThatApply(table, 'pilot', 'p-42')).toThrow(UnknownDevelopmentStageError);
    expect(() => stagesThatApply(table, 'pilot', 'p-42')).toThrow(/p-42.*pilot|pilot.*p-42/);
  });
});
