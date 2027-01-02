import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { AcceptedRiskView, UserRef } from '@/types/api';
import { OUTSIDE_ROLES } from '@/types/record';
import type { DocumentSnapshot, SealedFinding } from '@/lib/documents/resolve';
import type { FindingListItem, FindingPageData, FindingsPageData } from '@/lib/findings/pageData';
import { AcceptRiskForm } from '@/components/findings/AcceptRiskForm';
import { AreaBlocks } from '@/components/findings/AreaBlocks';
import { FindingPageView } from '@/components/findings/FindingPageView';
import { historyOf } from '@/components/findings/findingHistory';
import { loadContent } from '@/lib/content/loader';
import { loadFieldMap } from '@/lib/documents/fieldMaps';
import { summaryPage } from '@/lib/documents/render/summaryPage';
import { outsideRoleSentence, resolveFields, ROLE_LABEL } from '@/lib/documents/resolve';
import { buildWorkingReportSummary } from '@/lib/documents/workingReport';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import { findingStateLabel, OUTSIDE_ROLE_LABELS } from '@/lib/findings/labels';
import { decisionOf, findingOf, recordOf, TAKEN } from '../helpers/draftRecord';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh() {}, push() {} }) }));

/**
 * Step 0, R4: every place that names who accepted a risk gives the organisation role stored with that acceptance.
 * The recorder here is always another person with another role, so a surface that printed the recorder's role would fail.
 */

const person = (name: string, over: Partial<UserRef> = {}): UserRef => ({ userId: `u-${name}`, name, formerMember: false, ...over });
const KATO = person('Kato');
const RECORDER = person('Olive');
const risk = (over: Partial<AcceptedRiskView> = {}): AcceptedRiskView => ({
  id: 'a1', findingId: 'f1', acceptedBy: { kind: 'member', user: KATO }, accepterRole: 'viewer', reason: 'Low impact.', lookAgainNote: null, lookAgainOn: null,
  enteredBy: RECORDER, enteredByRole: 'owner', findingSeq: 3, receivedAt: '2026-12-24T08:00:00.000Z', erasedFields: [], ...over,
});
const AT_THE_TIME = 'Viewer in the organisation at the time';
const FUNDER = { acceptedBy: { kind: 'outside_role', role: 'funder' }, accepterRole: null } as const;

describe('the state label', () => {
  it.each([
    ['a stored role', risk(), `Closed by an accepted risk (Kato, ${AT_THE_TIME})`],
    ['a former member with a stored role', risk({ acceptedBy: { kind: 'member', user: { ...KATO, formerMember: true } } }), `Closed by an accepted risk (Kato, ${AT_THE_TIME})`],
    ['no stored role', risk({ accepterRole: null }), 'Closed by an accepted risk (Kato)'],
    ['an outside role', risk(FUNDER), 'Closed by an accepted risk (Funder)'],
  ])('%s', (_what, r, expected) => { expect(findingStateLabel('closed_accepted_risk', r)).toBe(expected); });
});

/** A name as stored, and as the application's plain-text lines give it: without the characters that turn the direction of what follows. */
const DIRECTION_NAMES: Array<[string, string, string]> = [
  ['a right-to-left override (U+202E)', 'Ev\u202Eil', 'Evil'],
  ['an isolate that is never closed (U+2067)', 'Ka\u2067to', 'Kato'],
  ['a closing isolate with no opening (U+2069)', 'Ka\u2069to', 'Kato'],
  ['Arabic letters and no control', '\u0623\u0645\u064A\u0646\u0629', '\u0623\u0645\u064A\u0646\u0629'],
];
const called = (name: string): Partial<AcceptedRiskView> => ({ acceptedBy: { kind: 'member', user: person(name) } });

describe.each(DIRECTION_NAMES)('a name holding %s', (_what, stored, shown) => {
  const label = `Closed by an accepted risk (${shown}, ${AT_THE_TIME})`;

  it('the state label carries the name without the control, so the role after it reads in order', () => {
    expect(findingStateLabel('closed_accepted_risk', risk(called(stored)))).toBe(label);
  });

  it('the finding page\'s label carries the same words, and its header keeps the stored name inside <bdi>', () => {
    const html = renderToStaticMarkup(<FindingPageView data={pageOf(risk(called(stored)))} />);
    expect(html).toContain(`<bdi class="status-label">${label}</bdi>`);
    expect(html).toContain(`<p>Closed by an accepted risk (<bdi>${stored}</bdi>, ${AT_THE_TIME}), last recorded on 24 Dec 2026.`);
  });

  it('an area block\'s label and the aria-label of its link carry the same words', () => {
    const item = (id: string): FindingListItem => ({
      id, stage: 'pre-processing', title: 'Historical Bias', sourceLabel: '', stateLabel: findingStateLabel('closed_accepted_risk', risk(called(stored))),
      state: 'closed_accepted_risk', sourceStatus: null, decisionVersionId: null, closeReason: null, closeLines: null, openMitigations: 0, overdueMitigations: 0,
      raisedAt: '2026-11-15T07:00:00.000Z', hasNoMitigation: true, items: null, doneNotAnswered: false, kind: 'area', area: { id: 'PP-03', name: 'Historical Bias', retired: false },
      questionRemoved: false, tier: 'must-have', gapSentence: null, lines: [], shortLines: 0, coverage: 'covered', controlCount: 0, folded: false,
    });
    const items = [item('f1'), item('f2')];   // two in one block, so each says its own state
    const d = {
      orgSlug: 'o', projectId: 'p', canMitigate: false, canAccept: false, canClose: false,
      areaHeadings: [{ stage: 'pre-processing', areaId: 'PP-03', name: 'Historical Bias', retired: false, tier: 'must-have', findingIds: ['f1', 'f2'], areaFindingId: null, areaActions: false }],
    } as unknown as FindingsPageData;
    const html = renderToStaticMarkup(<AreaBlocks d={d} items={items} level={3} groupId="g" row={() => <li />} />);
    expect(html.split(`<bdi class="status-label">${label}</bdi>`)).toHaveLength(3);
    expect(html.split(`aria-label="Open the finding: Historical Bias, ${label}"`)).toHaveLength(3);
  });
});

const pageOf = (current: AcceptedRiskView, all: AcceptedRiskView[] = [current]): FindingPageData => ({
  orgSlug: 'o', orgId: 'org', projectId: 'p', projectName: 'Triage model', archived: false, viewer: { userId: 'u1', name: 'Grace A.' },
  kind: 'team', area: null, tier: null, lines: [], closeArea: null, areaEarlier: [], items: null, whole: null, movedTo: [], takesWork: true, gapSentence: null, controlCoverage: 'covered',
  detail: {
    id: 'f1', projectId: 'p', stage: 'pre-processing', source: 'team', questionId: null, decisionVersionId: null, riskArea: null,
    title: 'Labels are inconsistent', description: null, raisedBy: RECORDER, raisedAt: '2026-11-15T07:00:00.000Z', state: 'closed_accepted_risk',
    openMitigations: 0, hasNoMitigation: true, overdueMitigations: 0, mitigations: [], acceptedRisk: current, acceptedRisks: all, events: [], seals: [],
  },
  title: 'Labels are inconsistent', sourceLabel: FINDINGS_COPY.labels.raisedByTeam, stateLabel: findingStateLabel('closed_accepted_risk', current), questionText: null,
  version: null, contentSemver: '0.0.1-fixture', mitigations: [], closingRecords: [], closure: null, questionHref: null, ownerCannotAct: [],
  owners: [], members: [], controls: [], controlNames: [], riskAreaName: null, closeByDecision: null, closeBlocked: false,
  canMitigate: false, canAccept: false, canReopen: false, canWithdraw: false, mayConfirm: false,
});

describe('the finding page header', () => {
  it.each([
    ['a stored role', risk(), `<bdi>Kato</bdi>, ${AT_THE_TIME}), last recorded on 24 Dec 2026.`],
    ['no stored role', risk({ accepterRole: null }), '<bdi>Kato</bdi>), last recorded on 24 Dec 2026.'],
    ['an outside role', risk(FUNDER), '<bdi>Funder</bdi>), last recorded on 24 Dec 2026.'],
  ])('%s', (_what, r, expected) => {
    expect(renderToStaticMarkup(<FindingPageView data={pageOf(r)} />)).toContain(`<p>Closed by an accepted risk (${expected}`);
  });
});

describe('the accept form\'s key on the finding page', () => {
  const keyOf = (state: 'open' | 'closed_accepted_risk', acceptedRisk: AcceptedRiskView | null, acceptedRisks: AcceptedRiskView[]) => {
    const page = pageOf(risk());
    const seen: Array<string | null> = [];
    const walk = (n: unknown): void => {
      if (Array.isArray(n)) return n.forEach(walk);
      if (typeof n !== 'object' || n === null) return;
      const el = n as { type?: unknown; key?: string | null; props?: Record<string, unknown> };
      if (el.type === AcceptRiskForm) seen.push(el.key ?? null);
      for (const v of Object.values(el.props ?? {})) walk(v);
    };
    walk(FindingPageView({ data: { ...page, canAccept: true, detail: { ...page.detail, state, acceptedRisk, acceptedRisks } } }));
    expect(seen).toHaveLength(1);
    return seen[0];
  };

  // The accepter's page may be redrawn only after someone else has reopened the finding: the form must still be replaced.
  it('a finding accepted once and then reopened does not keep the form of one never accepted', () => {
    const never = keyOf('open', null, []);
    expect(keyOf('open', null, [risk()])).not.toBe(never);
  });
});

describe('the history line', () => {
  const lines = (rs: AcceptedRiskView[]) => historyOf(pageOf(rs[rs.length - 1], rs)).slice(1).map((h) => renderToStaticMarkup(<>{h.text}</>));
  it.each([
    ['a stored role', risk(), `Risk accepted by <bdi>Kato</bdi>, ${AT_THE_TIME}: <bdi>Low impact.</bdi>`],
    ['a former member', risk({ acceptedBy: { kind: 'member', user: { ...KATO, formerMember: true } } }), `Risk accepted by <bdi>Kato (former member)</bdi>, ${AT_THE_TIME}: <bdi>Low impact.</bdi>`],
    ['an erased reason', risk({ reason: null }), `Risk accepted by <bdi>Kato</bdi>, ${AT_THE_TIME}.`],
    ['no stored role', risk({ accepterRole: null }), 'Risk accepted by <bdi>Kato</bdi>: <bdi>Low impact.</bdi>'],
    ['an outside role', risk(FUNDER), 'Risk accepted by <bdi>Funder (no platform account)</bdi>: <bdi>Low impact.</bdi>'],
  ])('%s', (_what, r, expected) => { expect(lines([r])).toEqual([expected]); });

  it.each(DIRECTION_NAMES)('a name holding %s stands as stored, inside <bdi>', (_what, stored) => {
    expect(lines([risk(called(stored))])).toEqual([`Risk accepted by <bdi>${stored}</bdi>, ${AT_THE_TIME}: <bdi>Low impact.</bdi>`]);
  });

  it('each of two acceptances gives its own stored role, not the current one\'s', () => {
    const [first, second] = lines([risk({ id: 'a0', findingSeq: 1, accepterRole: 'admin' }), risk()]);
    expect(first).toContain('</bdi>, Admin in the organisation at the time');
    expect(second).toContain(`</bdi>, ${AT_THE_TIME}`);
  });
});

const content = loadContent('0.0.1-fixture');
const accepted = (stage: 'pre-processing' | 'in-processing', id: string, over: Partial<AcceptedRiskView>): SealedFinding =>
  ({ ...findingOf({ id, stage, title: id, riskArea: null, state: 'closed_accepted_risk' }), acceptedRisk: risk({ id: `ar-${id}`, findingId: id, ...over }) });

describe.each([['MP-06', 'mitigation_plan', 'pre-processing'], ['MC-25', 'model_card', 'in-processing']] as const)('%s', (fieldId, documentType, stage) => {
  const printed = (findings: SealedFinding[]): string | null | undefined => {
    const r = recordOf(content, { [stage]: { decisions: [decisionOf(content, stage === 'pre-processing' ? 'Q-PP-10' : 'Q-IP-01', 'done')], findings } });
    const snap: DocumentSnapshot = {
      provenance: { kind: 'draft', takenAt: TAKEN, omittedAnswers: 0, recordedQuestionWords: r.recordedQuestionWords }, documentType, reviewStage: stage,
      chosen: r.stages[stage], stages: r.stages, contents: r.contents, project: r.project, organisationName: r.organisationName, today: r.today, erasures: r.erasures,
    };
    return resolveFields(loadFieldMap(documentType), snap, {}).fields.find((f) => f.fieldId === fieldId)?.text;
  };

  it('two accepters recorded by a third person each print their own stored role', () => {
    expect(printed([accepted(stage, 'One', {}), accepted(stage, 'Two', { acceptedBy: { kind: 'member', user: person('Amina') }, accepterRole: 'admin' })])).toBe(
      `1. One\nAccepted by: Kato, ${AT_THE_TIME}\nReason: Low impact.\n\n2. Two\nAccepted by: Amina, Admin in the organisation at the time\nReason: Low impact.`);
  });

  it.each(DIRECTION_NAMES)('a name holding %s prints without the control', (_what, stored, shown) => {
    expect(printed([accepted(stage, 'One', called(stored))])).toBe(`1. One\nAccepted by: ${shown}, ${AT_THE_TIME}\nReason: Low impact.`);
  });

  it('a member with no stored role prints the name alone', () => {
    expect(printed([accepted(stage, 'One', { accepterRole: null })])).toBe('1. One\nAccepted by: Kato\nReason: Low impact.');
  });

  it('each outside role prints as it did, with the sentence that names the recorder', () => {
    for (const role of OUTSIDE_ROLES) {
      expect(OUTSIDE_ROLE_LABELS[role]).toBe(ROLE_LABEL[role]);
      expect(printed([accepted(stage, 'One', { acceptedBy: { kind: 'outside_role', role }, accepterRole: null })]), role)
        .toBe(`1. One\nAccepted by: ${ROLE_LABEL[role]}\n${outsideRoleSentence('Olive', role)}\nReason: Low impact.`);
    }
  });

  it('no accepted risk prints None', () => { expect(printed([])).toBe('None'); });
});

/** Printed by the code before R4 (commit 76c1dbf0). */
const FIRST_PAGE = [
  'Draft · from answers as of 19 Nov 2026, 17:05 EAT',
  'Where this project stands',
  'Organisation: Org',
  'Project: Project',
  '',
  'Next steps',
  'No finding is open.',
  '',
  'Risk accepted',
  '',
  'Labels drift',
  'Reason: Low impact.',
  '',
  'Recorded as done',
  'No question is recorded as done yet.',
  '',
  'Doesn\'t apply',
  'No question is recorded as not applying.',
  '',
  'Working report · Draft · from answers as of 19 Nov 2026, 17:05 EAT',
  'Made from this team\'s own unverified records in the MAK-AI RAI Platform. MAK-AI has not checked these statements, and this document is not legal advice, an ethics approval, an audit, a certification or a compliance statement.',
  '',
].join('\n');

it('the working report\'s first page names nobody: its text with an accepted risk is what it was before the change', () => {
  const r = recordOf(content, { 'pre-processing': { decisions: [decisionOf(content, 'Q-PP-10', 'partly')], findings: [accepted('pre-processing', 'Labels drift', {})] } });
  const { plainText } = summaryPage(buildWorkingReportSummary(r, content), { organisationName: 'Org', projectName: 'Project' });
  expect(plainText).toBe(FIRST_PAGE);
});

it('the first page names neither accepter nor recorder for an area finding either, which has its own row builder', () => {
  const area = accepted('pre-processing', 'Area', {});
  const finding = { ...area.finding, source: 'area' as const, title: null, riskArea: 'PP-02', area: { id: 'PP-02', name: 'Area name', retired: false, questionIds: [] } };
  const r = recordOf(content, { 'pre-processing': { findings: [{ ...area, finding } as SealedFinding] } });
  const { plainText } = summaryPage(buildWorkingReportSummary(r, content), { organisationName: 'Org', projectName: 'Project' });
  expect(plainText).toContain('Reason: Low impact.');
  expect(plainText).not.toMatch(/Kato|Olive|in the organisation|Viewer|Owner/);
});
