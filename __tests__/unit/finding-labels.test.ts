import { describe, expect, it } from 'vitest';
import type { AcceptedRiskView, FindingView, UserRef } from '@/types/api';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import { FindingIntegrityError } from '@/lib/findings/lines';
import { areaFindingTitle, UnknownFindingSourceError, cancelReasonText, decisionStatusWord, findingSourceLabel, findingStateLabel, OUTSIDE_ROLE_LABELS, overdueLabel, stageCountHeading, STAGE_NAMES } from '@/lib/findings/labels';
import { STORED_CANCEL_REASONS } from '@/lib/findings/storedCancelReasons';

const ANNA: UserRef = { userId: 'u-anna', name: 'Anna K.', formerMember: false };
const AR = { id: 'a1', findingId: 'f1', acceptedBy: { kind: 'member', user: ANNA }, accepterRole: 'owner', reason: 'Why', lookAgainNote: null, lookAgainOn: null,
  enteredBy: ANNA, enteredByRole: 'owner', findingSeq: 3, receivedAt: '2026-10-30T10:00:00.000Z', erasedFields: [] } as AcceptedRiskView;
const SHORTFALL = { id: 'f1', source: 'shortfall', questionId: 'Q-PP-12' } as FindingView;
const TEAM = { id: 'f2', source: 'team', questionId: 'Q-PP-12' } as FindingView;

describe('finding labels (7.5.6, 7.5.8)', () => {
  it('FR-FND-05: state labels follow 7.5.6, naming the accepter', () => {
    // The label names the outside role alone, or the person with the organisation role stored at the time; no marker, no nested parentheses.
    expect(findingStateLabel('closed_accepted_risk', { ...AR, acceptedBy: { kind: 'outside_role', role: 'ethics_committee' } })).toBe('Closed by an accepted risk (Ethics committee)');
    expect(findingStateLabel('closed_accepted_risk', AR)).toBe(FINDINGS_COPY.labels.closedByAcceptedRiskBy('Anna K., Owner in the organisation at the time'));
    expect(findingStateLabel('closed_accepted_risk', { ...AR, acceptedBy: { kind: 'member', user: { ...ANNA, formerMember: true } } })).toBe(FINDINGS_COPY.labels.closedByAcceptedRiskBy('Anna K., Owner in the organisation at the time'));
    expect(findingStateLabel('closed_mitigation', null)).toBe(FINDINGS_COPY.labels.closedByMitigation);
    expect(findingStateLabel('open', null)).toBe(FINDINGS_COPY.labels.open);
    expect(findingStateLabel('withdrawn', null)).toBe(FINDINGS_COPY.labels.withdrawn);
    expect(findingSourceLabel(SHORTFALL, { versionNumber: 3, status: 'not_yet' })).toBe(FINDINGS_COPY.labels.fromDecisionWith('Not yet'));
    expect(findingSourceLabel(SHORTFALL, { versionNumber: 1, status: 'partly' })).toBe(FINDINGS_COPY.labels.fromDecisionWith('Partly'));
    expect(findingSourceLabel(TEAM, null)).toBe(FINDINGS_COPY.labels.raisedByTeam);
    expect(findingSourceLabel(SHORTFALL, null)).toBe(FINDINGS_COPY.labels.fromDecision);
  });

  it('D4: the source label and the status word use the running question\'s label when given one, else the shared word', () => {
    const question = { answerLabels: { done: 'Yes, we compared', partly: 'Partly compared', not_yet: 'Not compared yet', not_applicable: 'Does not apply here' } };
    expect(findingSourceLabel(SHORTFALL, { versionNumber: 3, status: 'not_yet', question })).toBe(FINDINGS_COPY.labels.fromDecisionWith('Not compared yet', 'Not yet'));   // the label lacks "Not yet"
    expect(decisionStatusWord('partly', question)).toBe('Partly compared');
    expect(decisionStatusWord('partly', {})).toBe('Partly');
    expect(decisionStatusWord('partly')).toBe('Partly');
    expect(decisionStatusWord('withdrawn', question)).toBe(FINDINGS_COPY.labels.withdrawn);
    expect(decisionStatusWord(null, question)).toBe(FINDINGS_COPY.labels.noStatus);
  });

  it('FR-DEC-01: the outside roles are FR-DEC-01\'s list', () => {
    expect(Object.values(OUTSIDE_ROLE_LABELS)).toEqual(['Principal investigator', 'Supervisor', 'Ethics committee', 'Data-access committee',
      'Institutional data-protection officer', 'Funder', 'Other']);
  });

  it('UX-07 UX-06 (R13-7, R13-9): the stage heading carries a whole-number count with the singular for one, and the overdue phrase comes in two parts', () => {
    expect(stageCountHeading('Pre-processing', 41)).toBe(FINDINGS_COPY.labels.stageCount('Pre-processing', 41));
    expect(stageCountHeading('In-processing', 1)).toBe(FINDINGS_COPY.labels.stageCount('In-processing', 1));
    expect(overdueLabel('2026-10-28')).toEqual({ label: FINDINGS_COPY.labels.overdue, rest: FINDINGS_COPY.labels.wasDue('28 Oct 2026') });
    expect(STAGE_NAMES).toEqual({ 'pre-processing': 'Pre-processing', 'in-processing': 'In-processing', 'post-processing': 'Post-processing' });
    expect(STAGE_NAMES).toBe(FINDINGS_COPY.stages);
  });
});

describe('F7: the cancel reason an acceptance stores, and how the finding page shows it (B4 I3)', () => {
  it('the stored values are data, pinned as written: a copy edit cannot change what is stored', () => {
    expect(STORED_CANCEL_REASONS).toEqual({ riskAcceptedBeforeLd25: 'risk accepted', riskAccepted: 'The risk was accepted, so this work was cancelled.' });
    expect(Object.isFrozen(STORED_CANCEL_REASONS)).toBe(true);
  });

  it('shows each stored value the platform wrote in the copy sentence, and any other reason as typed', () => {
    for (const stored of Object.values(STORED_CANCEL_REASONS)) expect(cancelReasonText(stored)).toBe(FINDINGS_COPY.mitigation.riskAcceptedCancel);
    expect(cancelReasonText('Budget moved to Q2')).toBe('Budget moved to Q2');
  });
});

describe('area findings in the labels (findings release design §6.6, §6.9)', () => {
  const AREA = { id: 'f3', source: 'area', questionId: null, title: null, area: { name: 'Historical & Societal Bias', retired: false, questionIds: ['Q-PP-04', 'Q-PP-05'] } } as FindingView;

  it('the source label is "Area finding" with its line count, never "From a decision"', () => {
    expect(findingSourceLabel(AREA, null)).toBe(FINDINGS_COPY.labels.areaFinding(2));
  });

  it('an area finding is named by its area, with "(area retired)" when running content no longer holds it', () => {
    expect(areaFindingTitle(AREA)).toBe('Historical & Societal Bias');
    expect(areaFindingTitle({ ...AREA, area: { ...AREA.area!, retired: true } })).toBe('Historical & Societal Bias (area retired)');
  });

  it('an area finding read without its summary, or a source no reader knows, is a named error', () => {
    expect(() => areaFindingTitle({ ...AREA, area: undefined })).toThrow(/area finding f3 was read without its area summary/);
    expect(() => areaFindingTitle({ ...AREA, area: undefined })).toThrow(FindingIntegrityError);
    expect(() => findingSourceLabel({ ...AREA, source: 'other' } as unknown as FindingView, null)).toThrow(UnknownFindingSourceError);
  });
});
