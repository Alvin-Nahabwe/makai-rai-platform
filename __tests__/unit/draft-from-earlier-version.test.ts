import { describe, expect, it } from 'vitest';
import { adoptDraft, draftErrors, draftFromCurrent, toSaveBody, type DecisionDraft } from '@/lib/question/draft';
import type { PanelQuestion, QuestionPanelData } from '@/lib/question/panel';
import type { DecisionVersionView } from '@/types/api';

/** The form under content 2.0.0, over an answer and a draft from 1.0.0, when 2.0.0 renamed an option and changed the question. */
const question = (over: Partial<PanelQuestion>): PanelQuestion => ({
  id: 'Q-IP-06', type: 'checklist', text: 'Which measures?', principle: 'p', gaps: [], expectedPractice: 'x', whyAsked: 'y', evidenceExamples: [],
  options: ['Accuracy parity', 'Calibration'], practiceSameAs: [], stage: 'in-processing', moduleId: 'M', moduleTitle: 'Training', order: 0, ...over,
} as PanelQuestion);
const NOW = question({ options: ['Accuracy by group', 'Calibration', 'Word error rate by group'], practiceSameAs: ['1.0.0'],
  optionsBefore: { 'Accuracy by group': ['Accuracy parity'], 'Word error rate by group': [] },
  askedOtherwise: [{ in: ['1.0.0'], answers: ['done'], changed: ['answerLabels.done'] }] });
const current = {
  id: 'v1', projectId: 'p', stage: 'in-processing', questionId: 'Q-IP-06', versionNumber: 1, status: 'done', scopeAnswer: null,
  content: { contentVersionId: 'c1', semver: '1.0.0', contentHash: 'h' }, optionsInPlace: ['Calibration', 'Accuracy parity', 'Gone'], reasonCode: null, reason: 'r',
  decidedBy: null, declaredDate: '2026-12-01', evidence: [],
} as unknown as DecisionVersionView;
const DATA = {
  orgSlug: 'o', orgId: 'o1', projectId: 'p', stage: 'in-processing', question: question({}), runningQuestion: NOW, contentSemver: '2.0.0', current,
  reasonCodes: [], members: [], viewer: { userId: 'u', name: 'A', role: 'owner' },
} as unknown as QuestionPanelData;
const typed = (over: Partial<DecisionDraft> = {}): DecisionDraft => ({ ...draftFromCurrent(DATA, { day: '27', month: '12', year: '2026' }), contentSemver: '1.0.0', optionsInPlace: ['Accuracy parity', 'Gone'], ...over });

describe('the form over an answer from an earlier version', () => {
  it('opens with the earlier ticks under today\'s names, as an answer to the running questions', () => {
    const d = draftFromCurrent(DATA, null);
    expect(d.optionsInPlace).toEqual(['Accuracy by group', 'Calibration']);
    expect(d.contentSemver).toBe('2.0.0');
  });
  it('checks the ticks against the running question\'s options, so the carried answer can be saved', () => {
    const d = draftFromCurrent(DATA, { day: '27', month: '12', year: '2026' });
    expect(draftErrors(d, DATA, new Date('2026-12-27T09:00:00Z')).map((e) => e.field)).not.toContain('optionsInPlace');
  });
  it('sends the version the person had on screen', () => {
    expect(toSaveBody(typed(), DATA, 1).contentSemver).toBe('1.0.0');
    expect(toSaveBody(draftFromCurrent(DATA, null), DATA, 1).contentSemver).toBe('2.0.0');
  });
});

describe('adoptDraft: a draft typed under another version', () => {
  it('becomes a draft of the running version: ticks renamed, what is lost named, and marked when its question changed', () => {
    const a = adoptDraft(typed(), DATA);
    expect(a.draft).toEqual({ ...typed(), contentSemver: '2.0.0', optionsInPlace: ['Accuracy by group'] });
    expect(a).toMatchObject({ outdated: true, lost: ['Gone'] });
  });
  it('is not marked when the change does not concern its answer', () => {
    expect(adoptDraft(typed({ status: 'partly', optionsInPlace: ['Calibration'] }), DATA)).toMatchObject({ outdated: false, lost: [] });
  });
  it('a draft of an older build says no version and is read as an earlier one\'s', () => {
    expect(adoptDraft(typed({ contentSemver: undefined }), DATA)).toMatchObject({ outdated: true, lost: ['Gone'], draft: { contentSemver: '2.0.0' } });
  });
  it('a draft of the running version is handed back as it is', () => {
    const d = typed({ contentSemver: '2.0.0' });
    expect(adoptDraft(d, DATA)).toEqual({ draft: d, outdated: false, lost: [] });
    expect(adoptDraft(d, DATA).draft).toBe(d);
  });
});
