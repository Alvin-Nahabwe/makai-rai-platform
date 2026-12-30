import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { FindingsPageView } from '@/components/findings/FindingsPageView';
import { FindingPageView, withStoredControl } from '@/components/findings/FindingPageView';
import { MitigationForm } from '@/components/findings/MitigationForm';
import { REVIEW_COPY } from '@/lib/review/copy';
import type { MitigationVersionView } from '@/types/api';
import { FINDING_ITEMS_COPY } from '@/lib/findings/items/copy';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import type { FindingListItem, FindingPageData, FindingsPageData } from '@/lib/findings/pageData';
import {
  TERM_ACCEPTED_RISK, TERM_DOES_NOT_APPLY, TERM_FINDING, TERM_MITIGATION, TERM_NOT_YET, TERM_PARTLY, TERM_PERSONAL_DATA_QUESTION_SCOPE_QUESTION,
  TERM_RISK_AREA, TERM_STAGE_1, TERM_STAGE_2,
} from '@/lib/vocabulary/terms';
import { STORED_CANCEL_REASONS } from '@/lib/findings/storedCancelReasons';
import { firstUseProblems } from '../helpers/firstUseHtml';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh() {}, push() {} }) }));

/**
 * First-use definitions on the findings list (S-14), every query variant:
 * "Findings" in the heading, mitigation under it, each stage's meaning under its group
 * heading, and risk area beside the raise form's field.
 */

const esc = (s: string) => s.replaceAll('&', '&amp;').replaceAll("'", '&#x27;').replaceAll('"', '&quot;');

const row = (over: Partial<FindingListItem> = {}): FindingListItem => ({
  id: 'f1', stage: 'pre-processing', title: 'Labels are inconsistent', sourceLabel: FINDINGS_COPY.labels.raisedByTeam, sourceStatus: null,
  stateLabel: FINDINGS_COPY.labels.open, state: 'open', decisionVersionId: null, closeReason: null, closeLines: null, openMitigations: 0, overdueMitigations: 0,
  raisedAt: '2026-11-15T07:00:00.000Z', kind: 'team', area: null, questionRemoved: false, tier: null, lines: [], shortLines: 0, folded: false, gapSentence: null, hasNoMitigation: false, coverage: 'covered', controlCount: 1, items: null, doneNotAnswered: false, ...over,
});

const data = (over: Partial<FindingsPageData> = {}): FindingsPageData => ({
  orgSlug: 'o', orgId: 'org', projectId: 'p', projectName: 'Triage model', archived: false, userId: 'u', stageFilter: null,
  canRaise: true, canClose: true, canMitigate: true, canAccept: true, usesAreas: false, notApplying: [], shown: null, empty: false, decisionDone: [], decisionWithdrawn: [], gateNo: [], areaHeadings: [],
  stages: [{ stage: 'pre-processing', name: 'Pre-processing', count: 1, noMitigation: [row()], overdue: [], other: [] }],
  lookAgain: [], toCheck: [], closed: [], withdrawn: [],
  raise: { areas: { 'pre-processing': [{ id: 'RA-01', name: 'Unfair results' }], 'in-processing': [], 'post-processing': [] }, asksReport: false, prefill: null },
  sections: null, openCount: { findings: 1, questions: 0 }, ...over,
});

const page = (d: FindingsPageData) => renderToStaticMarkup(<FindingsPageView data={d} />);

describe('the number of what is open', () => {
  it.each([[1, 0, '1 open finding.'], [2, 1, '2 open findings, 1 open question.'], [1, 3, '1 open finding, 3 open questions.']])('%i and %i', (findings, questions, want) => {
    expect(FINDING_ITEMS_COPY.list.count(findings, questions)).toBe(want);
  });
});

describe('S-14 first-use definitions', () => {
  it('the heading holds "Findings"; finding and mitigation are defined under it, mitigation before "Open, with no open mitigation"', () => {
    const out = page(data());
    expect(out).toContain(`<h1 class="ui-page-header__title" aria-describedby="findings-term-finding"><span data-term="finding">${FINDINGS_COPY.titles.findings}</span></h1>`);
    expect(out).toContain(`<dt>Finding</dt><dd><span class="ui-definition" id="findings-term-finding" data-definition="finding">${esc(TERM_FINDING.definition)}</span></dd>`);
    expect(out).toContain(`<dt><span data-term="mitigation">Mitigation</span></dt><dd><span class="ui-definition" id="findings-term-mitigation" data-definition="mitigation">${esc(TERM_MITIGATION.definition)}</span></dd>`);
    expect(out.indexOf('data-definition="mitigation"')).toBeLessThan(out.indexOf(FINDINGS_COPY.list.noMitigation));
    expect(firstUseProblems(out)).toEqual([]);
  });

  it('each stage group heading marks the stage, and its meaning follows the heading', () => {
    const out = page(data({ stages: [
      { stage: 'pre-processing', name: 'Pre-processing', count: 1, noMitigation: [row()], overdue: [], other: [] },
      { stage: 'in-processing', name: 'In-processing', count: 2, noMitigation: [], overdue: [], other: [row({ id: 'f2', stage: 'in-processing' }), row({ id: 'f3', stage: 'in-processing' })] },
    ] }));
    expect(out).toContain(`<h2 id="g-pre-processing"><span data-term="stage-1">Pre-processing</span>: 1 finding</h2><p class="ui-definition" data-definition="stage-1">${esc(TERM_STAGE_1.definition)}</p>`);
    expect(out).toContain(`<h2 id="g-in-processing"><span data-term="stage-2">In-processing</span>: 2 findings</h2><p class="ui-definition" data-definition="stage-2">${esc(TERM_STAGE_2.definition)}</p>`);
    expect(firstUseProblems(out)).toEqual([]);
  });

  it('the raise form\'s risk area label marks the term, its definition is the field\'s hint and describes the select', () => {
    const out = page(data());
    expect(out).toContain(`<label class="ui-field__label" for="riskArea"><span data-term="risk-area">${FINDINGS_COPY.raise.riskAreaWord}</span> ${FINDINGS_COPY.raise.optional}</label>`);
    expect(out).toContain(`<div class="ui-field__hint" id="riskArea-help"><span class="ui-definition" data-definition="risk-area">${esc(TERM_RISK_AREA.definition)}</span></div>`);
    expect(out).toMatch(/<select[^>]*id="riskArea"[^>]*aria-describedby="riskArea-help"/);
  });

  it('every query variant passes: a stage filter, the raise link (?raise=1&stage=&questionId=&versionId=), a viewer with no form', () => {
    expect(firstUseProblems(page(data({ stageFilter: 'pre-processing' })))).toEqual([]);
    const prefill = { stage: 'pre-processing' as const, questionId: 'Q-PP-04', questionText: 'Are the labels consistent?', versionId: 'v1', versionNumber: 1, areaIds: ['RA-01'] };
    expect(firstUseProblems(page(data({ raise: { ...data().raise!, prefill } })))).toEqual([]);
    expect(firstUseProblems(page(data({ raise: null, canRaise: false, canClose: false })))).toEqual([]);
    expect(firstUseProblems(page(data({ stages: [], empty: true })))).toEqual([]);
  });

  it('defines the decision statuses the rows show, and accepted risk when the page lists one', () => {
    const shortfall = row({ id: 'f9', sourceLabel: FINDINGS_COPY.labels.fromDecisionWith('Partly'), sourceStatus: 'partly' });
    const closed = row({ id: 'f8', state: 'closed_accepted_risk', stateLabel: FINDINGS_COPY.labels.closedByAcceptedRiskBy('Grace A.') });
    const out = page(data({ stages: [{ stage: 'pre-processing', name: 'Pre-processing', count: 1, noMitigation: [shortfall], overdue: [], other: [] }], closed: [closed] }));
    expect(out).toContain(`<dt><span data-term="partly">${TERM_PARTLY.term}</span></dt>`);
    expect(out).not.toContain('data-definition="not-yet"');
    expect(out).toContain(`<dt><span data-term="accepted-risk">Accepted risk</span></dt>`);
    expect(firstUseProblems(out)).toEqual([]);
    expect(page(data())).not.toContain('data-definition="accepted-risk"');
  });

  it('defines control when an area\'s "Suggested controls" line shows, and not when none does', () => {
    const area = row({ id: 'a1', kind: 'area', area: { id: 'PP-01', name: 'Selection', retired: false }, title: 'Selection' });
    const withArea = (over: Partial<FindingListItem>) => page(data({
      usesAreas: true,
      areaHeadings: [{ stage: 'pre-processing', areaId: 'PP-01', name: 'Selection', retired: false, tier: null, findingIds: ['a1'], areaFindingId: 'a1', areaActions: false }],
      stages: [{ stage: 'pre-processing', name: 'Pre-processing', count: 1, noMitigation: [{ ...area, ...over }], overdue: [], other: [] }],
    }));
    const shown = withArea({});
    expect(shown).toContain(FINDINGS_COPY.areas.ways(1));
    expect(shown).toContain('<dt><span data-term="control">Control</span></dt>');
    expect(firstUseProblems(shown).filter((p) => p.id === 'control')).toEqual([]);
    for (const over of [{ coverage: 'none_covered' as const }, { controlCount: 0 }]) {
      const none = withArea(over);
      expect(none).not.toContain('Suggested controls (');
      expect(none).not.toContain('data-definition="control"');
    }
  });

  it('an empty project names Partly and Not yet in its sentence, so both are defined', () => {
    const out = page(data({ stages: [], empty: true }));
    expect(out).toContain(`<dt><span data-term="not-yet">${TERM_NOT_YET.term}</span></dt>`);
    expect(out).toContain('data-definition="partly"');
    expect(out).not.toContain(`data-definition="${TERM_ACCEPTED_RISK.id}"`);
  });
});

// ─── S-15, one finding ──────────────────────────────────────────────────────────────────────────────────────────
const user = { userId: 'u1', name: 'Grace A.', formerMember: false };
const mitigation = (over: Partial<MitigationVersionView> = {}): MitigationVersionView => ({
  id: 'mv1', findingId: 'f1', mitigationId: 'm1', versionNumber: 1, baseVersionNumber: null, what: 'Relabel the data', changeNote: null,
  owner: user, dueDate: '2026-12-01', status: 'planned', kind: 'action', followsControl: null, closureNote: null, closureDecisionVersionId: null,
  cancelReason: null, enteredBy: user, enteredByRole: 'assessor', findingSeq: 2, receivedAt: '2026-11-15T07:00:00.000Z', evidence: [], erasedFields: [],
  heldBy: null, askedOn: null, confirmation: null, ...over,
});
const finding = (over: Partial<FindingPageData> = {}, detail: Partial<FindingPageData['detail']> = {}): FindingPageData => ({
  orgSlug: 'o', orgId: 'org', projectId: 'p', projectName: 'Triage model', archived: false, viewer: { userId: 'u1', name: 'Grace A.' },
  kind: 'team', area: null, tier: null, lines: [], closeArea: null, areaEarlier: [], gapSentence: null, controlCoverage: 'covered', items: null, whole: null, movedTo: [], takesWork: true,
  detail: {
    id: 'f1', projectId: 'p', stage: 'pre-processing', source: 'team', questionId: null, decisionVersionId: null, riskArea: null,
    title: 'Labels are inconsistent', description: null, raisedBy: user, raisedAt: '2026-11-15T07:00:00.000Z', state: 'open',
    openMitigations: 0, hasNoMitigation: true, overdueMitigations: 0, mitigations: [], acceptedRisk: null, acceptedRisks: [], events: [], seals: [], ...detail,
  },
  title: 'Labels are inconsistent', sourceLabel: FINDINGS_COPY.labels.raisedByTeam, stateLabel: FINDINGS_COPY.labels.open, questionText: null,
  version: null, contentSemver: '0.0.1-fixture', mitigations: [], closingRecords: [], closure: null, questionHref: null, ownerCannotAct: [],
  owners: [user], members: [{ ...user, role: 'owner' }], controls: [], controlNames: [], riskAreaName: null, closeByDecision: null, closeBlocked: false,
  canMitigate: false, canAccept: false, canReopen: false, canWithdraw: false, mayConfirm: false, ...over,
});
const findingPage = (d: FindingPageData) => renderToStaticMarkup(<FindingPageView data={d} />);
/** The title the team typed: the browser spec skips a node that is wholly team text. */
const TEAM = ['Labels are inconsistent'];

describe('S-15 first-use definitions', () => {
  it('"Back to findings" marks the term and names its definition, which sits under the heading with the page\'s other terms', () => {
    const out = findingPage(finding());
    expect(out).toContain('<p class="finding-back-line"><a class="finding-back" aria-describedby="finding-term-finding" href="/orgs/o/projects/p/findings">Back to <span data-term="finding">findings</span></a></p>');
    expect(out).toContain('<dt>Finding</dt><dd><span class="ui-definition" id="finding-term-finding" data-definition="finding">');
    expect(out).toContain('<dt><span data-term="stage-1">Pre-processing</span></dt>');
    expect(out).toContain('<dt><span data-term="mitigation">Mitigation</span></dt>');
    expect(out).not.toContain('data-definition="seal"'); expect(out).not.toContain('data-definition="risk-area"');
    expect(firstUseProblems(out, TEAM)).toEqual([]);
  });

  it('a finding in a seal defines seal; its marker stays plain (the stage is defined above it)', () => {
    const out = findingPage(finding({}, { seals: [{ sealId: 's1', sealNumber: 1, reviewId: 'r1', reviewName: 'Pre-processing review 1' }] }));
    expect(out).toContain('<dt><span data-term="seal">Seal</span></dt>');
    expect(out).toContain(`<li>${REVIEW_COPY.mounted.sealMarker(1, 'Pre-processing review 1')}</li>`);
    expect(firstUseProblems(out, TEAM)).toEqual([]);
  });

  it('a finding with a risk area, raised from a decision saved as Partly and now Done, defines risk area and both statuses', () => {
    const out = findingPage(finding({
      sourceLabel: FINDINGS_COPY.labels.fromDecisionWith('Partly'), version: { versionNumber: 1, status: 'partly', statusWord: 'Partly' }, riskAreaName: 'Unfair results',
      closeByDecision: { reason: 'decision_done', decisionVersionId: 'v2', questionId: 'Q-PP-04', versionNumber: 2, statusWord: 'Done', status: 'done' }, canMitigate: true,
    }, { source: 'shortfall', questionId: 'Q-PP-04', decisionVersionId: 'v1', riskArea: 'RA-01' }));
    for (const id of ['risk-area', 'partly', 'done']) expect(out).toContain(`data-definition="${id}"`);
    expect(firstUseProblems(out, TEAM)).toEqual([]);
  });

  it('a finding closed by an accepted risk defines accepted risk', () => {
    const accepted = { id: 'a1', findingId: 'f1', acceptedBy: { kind: 'member' as const, user }, accepterRole: 'owner' as const, reason: 'Committee minutes', lookAgainNote: null, lookAgainOn: null, enteredBy: user, enteredByRole: 'owner' as const, findingSeq: 3, receivedAt: '2026-11-15T08:00:00.000Z', erasedFields: [] };
    const out = findingPage(finding({ stateLabel: FINDINGS_COPY.labels.closedByAcceptedRiskBy('Grace A.') }, { state: 'closed_accepted_risk', acceptedRisk: accepted, acceptedRisks: [accepted] }));
    expect(out).toContain('<dt><span data-term="accepted-risk">Accepted risk</span></dt>');
    expect(firstUseProblems(out, [...TEAM, 'Committee minutes'])).toEqual([]);
  });

  it('a finding whose page lists its area\'s suggested controls defines control under the heading, and one that lists none does not', () => {
    const inArea = (controlCoverage: FindingPageData['controlCoverage']) => findingPage(finding({ controlCoverage, controls: ['C-03', 'C-04', 'C-06'].map((id) => ({ id, name: id })), riskAreaName: 'Historical & Societal Bias' }, { riskArea: 'PP-03' }));
    const shown = inArea('covered');
    expect(shown).toContain(`<h2 id="f-ways">${FINDINGS_COPY.finding.ways}</h2>`);
    expect(shown).toContain('<dt><span data-term="control">Control</span></dt>');
    expect(firstUseProblems(shown, TEAM).filter((p) => p.id === 'control')).toEqual([]);
    const none = inArea('none_covered');
    expect(none).not.toContain('id="f-ways"');
    expect(none).not.toContain('data-definition="control"');
  });

  // The gate cause sentences. A gate's version stores a scope answer and no status (decision_versions_answer_check),
  // so `status` is null for gate_no and the box defines no status.
  const gateShortfall = { source: 'shortfall' as const, questionId: 'Q-PP-09', decisionVersionId: 'v1' };
  const gateClosing = { reason: 'gate_no' as const, decisionVersionId: 'g1', questionId: 'Q-PP-GATE-SENSITIVE', versionNumber: 1, statusWord: '', status: null };
  const PDQ = TERM_PERSONAL_DATA_QUESTION_SCOPE_QUESTION;
  const NOT_STATUSES = ['done', 'partly', 'not-yet', 'not-applicable'];

  it('the gate_no close box defines the personal data question and Does not apply, and no status', () => {
    const out = findingPage(finding({ closeByDecision: gateClosing, canMitigate: true }, gateShortfall));
    expect(out).toContain(FINDINGS_COPY.finding.closeGate);
    expect(out).toContain(`<dt><span data-term="${PDQ.id}">The personal data question</span></dt>`);
    expect(out).toContain(`<dt><span data-term="${TERM_DOES_NOT_APPLY.id}">Does not apply</span></dt>`);
    for (const id of NOT_STATUSES) expect(out).not.toContain(`data-definition="${id}"`);
    expect(firstUseProblems(out, TEAM)).toEqual([]);
  });

  it('the blocked gate_no box (its cause alone) defines the same two terms', () => {
    const out = findingPage(finding({ closeByDecision: gateClosing, closeBlocked: true, canMitigate: true }, gateShortfall));
    expect(out).toContain(FINDINGS_COPY.finding.closeGateCause);
    expect(out).toContain(`data-definition="${PDQ.id}"`);
    expect(out).toContain(`data-definition="${TERM_DOES_NOT_APPLY.id}"`);
    // The blocked line's "Mark the mitigation Done" is a mitigation status, read as the
    // decision status Done; it is not a gate term.
    expect(firstUseProblems(out, TEAM)).toEqual([{ id: 'done', text: FINDINGS_COPY.finding.closeBlocked }]);
  });

  it('a finding closed because the question no longer applies defines the personal data question (not Does not apply)', () => {
    for (const closedBy of [null, { by: 'Grace A.', at: '2026-11-15T08:00:00.000Z' }]) {
      const out = findingPage(finding({ stateLabel: FINDINGS_COPY.labels.closed, closure: { closedBy, cause: 'no_longer_applies' } }, { ...gateShortfall, state: 'closed_mitigation' }));
      expect(out).toContain(esc(FINDINGS_COPY.mitigation.closedBecauseNoLongerApplies));
      expect(out).toContain(`data-definition="${PDQ.id}"`);
      expect(out).not.toContain(`data-definition="${TERM_DOES_NOT_APPLY.id}"`);
      expect(firstUseProblems(out, TEAM)).toEqual([]);
    }
  });

  it('a close by a changed decision defines neither gate term', () => {
    const out = findingPage(finding({ closeByDecision: { ...gateClosing, reason: 'decision_done', statusWord: 'Done', status: 'done' }, canMitigate: true }, gateShortfall));
    expect(out).not.toContain(`data-definition="${PDQ.id}"`);
    expect(out).not.toContain(`data-definition="${TERM_DOES_NOT_APPLY.id}"`);
  });
});

describe('F7: the cancel reason an acceptance writes', () => {
  it('shows the stored "risk accepted" of earlier rows in the new words, and the new words as they are', () => {
    const card = (cancelReason: string) => findingPage(finding({ mitigations: [{ current: mitigation({ status: 'cancelled', cancelReason }), versions: 2, history: [], overdue: false, canConfirm: false }] }));
    const shown = `${FINDINGS_COPY.mitigation.cancelReason} <bdi>${esc(FINDINGS_COPY.mitigation.riskAcceptedCancel)}</bdi>`;
    expect(card(STORED_CANCEL_REASONS.riskAcceptedBeforeLd25)).toContain(shown);
    expect(card(STORED_CANCEL_REASONS.riskAccepted)).toContain(shown);
    expect(card('Budget moved to Q2')).toContain(`${FINDINGS_COPY.mitigation.cancelReason} <bdi>Budget moved to Q2</bdi>`);
    expect(FINDINGS_COPY.mitigation.riskAcceptedCancel).toBe('The risk was accepted, so this work was cancelled.');
  });
});

describe('the update form keeps a stored control outside the finding\'s list (ruling T4-R2)', () => {
  const c = (id: string) => ({ id, name: `Control ${id}` });
  it('adds the stored control to the update form\'s list; leaves the list alone otherwise', () => {
    const d = finding({ controls: [c('C-03'), c('C-04')], controlNames: [c('C-01'), c('C-03'), c('C-04')] });
    expect(withStoredControl(d, 'C-01').map((x) => x.id)).toEqual(['C-03', 'C-04', 'C-01']);
    expect(withStoredControl(d, 'C-03')).toEqual([c('C-03'), c('C-04')]);
    expect(withStoredControl(d, null)).toEqual([c('C-03'), c('C-04')]);
  });

  it('labels a stored control outside the list as no longer suggested, named when the content still holds it, by its id when it does not (T4-R7)', () => {
    const d = finding({ controls: [c('C-03')], controlNames: [c('C-01'), c('C-03')] });
    expect(withStoredControl(d, 'C-01')).toEqual([c('C-03'), { id: 'C-01', name: FINDINGS_COPY.mitigation.noLongerSuggested('Control C-01') }]);
    expect(withStoredControl(d, 'C-RETIRED')).toEqual([c('C-03'), { id: 'C-RETIRED', name: FINDINGS_COPY.mitigation.noLongerSuggested(null) }]);
  });
});

describe('the mitigation form names a chosen control outside the finding\'s list (Task 7; rulings T4-R2, T4-R7)', () => {
  const c = (id: string) => ({ id, name: `Control ${id}` });
  const form = (followsControl: string | null) => renderToStaticMarkup(
    <MitigationForm orgSlug="o" projectId="p" findingId="f1" base={followsControl === null ? null : mitigation({ followsControl })} owners={[user]}
      controls={[c('C-03')]} controlNames={[c('C-01'), c('C-03')]} userId="u1" orgId="org" />,
  );
  it('the form\'s own value, from a stored version or a restored draft, outside the list is offered and labelled no longer suggested', () => {
    expect(form('C-01')).toContain(`>${FINDINGS_COPY.finding.namedId(FINDINGS_COPY.mitigation.noLongerSuggested('Control C-01'), 'C-01')}</option>`);
    expect(form('C-03')).not.toContain(FINDINGS_COPY.mitigation.noLongerSuggested('Control C-03'));
    expect(form(null)).not.toContain('C-01');
  });
});

describe('S-15 history of an area finding (Task 5 review sfh H1)', () => {
  it('does not say the team raised it: its first line names who opened it by saving an answer', () => {
    const out = findingPage(finding({ kind: 'area', title: 'Historical & Societal Bias', sourceLabel: FINDINGS_COPY.labels.areaFinding(1) },
      { source: 'area', title: null, riskArea: 'PP-03', area: { name: 'Historical & Societal Bias', retired: false, questionIds: ['Q-PP-04'] } }));
    expect(out).not.toContain(FINDINGS_COPY.mitigation.raisedByTeam);
    expect(out).toContain(FINDINGS_COPY.mitigation.openedBySave);
  });
});
