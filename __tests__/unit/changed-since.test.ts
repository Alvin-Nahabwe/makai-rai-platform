import { describe, expect, it } from 'vitest';
import type { AskedOtherwise, ContentQuestion } from '@/types/content';
import { askedOtherwise, carryTicks, draftOutdated, questionText } from '@/lib/question/changedSince';

/** What the running content says of an answer or a draft from an earlier version, by its own lists, never by comparing texts. */
const labels = (w: string) => ({ done: `Yes ${w}`, partly: `Partly ${w}`, not_yet: `No ${w}`, not_applicable: `Never ${w}` });
const q = (over: Partial<ContentQuestion> = {}): ContentQuestion => ({
  id: 'Q-IP-13', type: 'checklist', text: 'Which methods did you use?', principle: 'p', gaps: [], expectedPractice: 'practice', whyAsked: 'w',
  answerLabels: labels('now'), answerPrompts: labels('help'), practiceSameAs: ['1.0.0', '2.0.0'], evidenceExamples: [], ...over,
});
const entries: AskedOtherwise[] = [
  { in: ['1.0.0', '2.0.0'], changed: ['text'] },
  { in: ['1.0.0'], answers: ['done'], changed: ['answerLabels.done'] },
];

describe('askedOtherwise: which texts changed what an earlier answer means', () => {
  it('names the texts of every entry that holds the version and the answer', () => {
    expect(askedOtherwise(q({ askedOtherwise: entries }), '1.0.0', 'done')).toEqual(['text', 'answerLabels.done']);
    expect(askedOtherwise(q({ askedOtherwise: entries }), '1.0.0', 'partly')).toEqual(['text']);
    expect(askedOtherwise(q({ askedOtherwise: entries }), '2.0.0', 'done')).toEqual(['text']);
  });
  it('names a text once when two entries name it', () => {
    expect(askedOtherwise(q({ askedOtherwise: [...entries, { in: ['2.0.0'], changed: ['text'] }] }), '2.0.0', 'done')).toEqual(['text']);
  });
  it('is empty for a version or an answer no entry holds, and for a question without the list', () => {
    expect(askedOtherwise(q({ askedOtherwise: entries }), '3.0.0', 'done')).toEqual([]);
    expect(askedOtherwise(q({ askedOtherwise: [entries[1]] }), '1.0.0', 'not_yet')).toEqual([]);
    expect(askedOtherwise(q(), '1.0.0', 'done')).toEqual([]);
  });
});

describe('questionText: a named text as a version shows it', () => {
  it('reads the text, a label and a help text', () => {
    expect(questionText(q(), 'text')).toBe('Which methods did you use?');
    expect(questionText(q(), 'answerLabels.not_applicable')).toBe('Never now');
    expect(questionText(q(), 'answerPrompts.done')).toBe('Yes help');
  });
  it('a version without own labels or helps shows the shared word and its one help text', () => {
    const old = q({ answerLabels: undefined, answerPrompts: undefined, reasonPrompt: 'Say why.' });
    expect(questionText(old, 'answerLabels.done')).toBe('Done');
    expect(questionText(old, 'answerPrompts.not_applicable')).toBe('Say why.');
  });
});

describe('draftOutdated: whether what a person typed was typed for another question', () => {
  const marked = q({ askedOtherwise: [{ in: ['1.0.0'], answers: ['done'], changed: ['answerLabels.done'] }] });
  it('for the version and the answer an entry holds', () => {
    expect(draftOutdated(marked, '1.0.0', 'done')).toBe(true);
    expect(draftOutdated(marked, '1.0.0', 'partly')).toBe(false);
    expect(draftOutdated(marked, '2.0.0', 'done')).toBe(false);
  });
  it('for any entry of the version while no answer is chosen', () => {
    expect(draftOutdated(marked, '1.0.0', null)).toBe(true);
    expect(draftOutdated(marked, '2.0.0', null)).toBe(false);
  });
  it('when the good practice is not said to be the same as that version\'s', () => {
    expect(draftOutdated(q({ practiceSameAs: ['2.0.0'] }), '1.0.0', 'done')).toBe(true);
    expect(draftOutdated(q({ practiceSameAs: ['2.0.0'] }), '2.0.0', 'done')).toBe(false);
  });
  it('a draft that does not say its version: any entry for the answer, or a practice no version shares', () => {
    expect(draftOutdated(marked, undefined, 'done')).toBe(true);
    expect(draftOutdated(marked, undefined, 'partly')).toBe(false);
    expect(draftOutdated(q({ practiceSameAs: [] }), undefined, 'done')).toBe(true);
    expect(draftOutdated(q(), undefined, 'done')).toBe(false);
  });
  it('a question without the list says nothing of its practice: its draft is not outdated', () => {
    expect(draftOutdated(q({ type: 'gate', practiceSameAs: undefined }), '1.0.0', null)).toBe(false);
  });
});

describe('carryTicks: earlier ticks in today\'s names', () => {
  const now = q({ options: ['Accuracy by group', 'Error rates by group', 'Word error rate by group'],
    optionsBefore: { 'Accuracy by group': ['Accuracy parity'], 'Error rates by group': ['Equalized odds', 'Equal odds'], 'Word error rate by group': [] } });
  it('gives each earlier name its new one, in the question\'s order', () => {
    expect(carryTicks(['Equalized odds', 'Accuracy parity'], now)).toEqual({ ticks: ['Accuracy by group', 'Error rates by group'], lost: [] });
  });
  it('keeps a name the question still has, and two earlier names of one option give one tick', () => {
    expect(carryTicks(['Equal odds', 'Equalized odds', 'Accuracy by group'], now)).toEqual({ ticks: ['Accuracy by group', 'Error rates by group'], lost: [] });
  });
  it('says which names the question no longer has', () => {
    expect(carryTicks(['Accuracy parity', 'Something else'], now)).toEqual({ ticks: ['Accuracy by group'], lost: ['Something else'] });
  });
  it('a question with no renamed option keeps its ticks as they are', () => {
    expect(carryTicks(['B', 'A'], q({ options: ['A', 'B'] }))).toEqual({ ticks: ['A', 'B'], lost: [] });
    expect(carryTicks([], q({ options: undefined }))).toEqual({ ticks: [], lost: [] });
  });
});
