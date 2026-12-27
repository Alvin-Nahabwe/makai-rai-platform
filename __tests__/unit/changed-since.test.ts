import { describe, expect, it } from 'vitest';
import type { AskedOtherwise, ContentQuestion } from '@/types/content';
import { askedOtherwise, carryTicks, draftOutdated, optionChanges, questionText } from '@/lib/question/changedSince';
import { changeWords } from '@/lib/question/changeWords';
import { QUESTION_COPY } from '@/lib/question/copy';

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

describe('changeWords: what the question page says of an answer whose question changed', () => {
  const then = { text: 'Which other methods?', answerLabels: { done: 'All of them', partly: 'P', not_yet: 'N', not_applicable: 'NA' }, answerPrompts: { done: 'd', partly: 'p', not_yet: 'n', not_applicable: 'Say why.' } };
  const now = { text: 'Which of these methods?', answerLabels: { ...then.answerLabels, done: 'All, written up', not_applicable: 'No method fits' }, answerPrompts: { ...then.answerPrompts, not_applicable: 'Say why, or that it stays in the study.' } };
  const NA = { answerPrompts: { ...then.answerPrompts } };

  it('says the question changed when its text did, with the earlier text: today\'s is the page\'s title', () => {
    expect(changeWords(then, now, ['text'], 'partly')).toEqual({
      line: "This question changed after your team's decision.",
      check: 'Your answer stands until your team saves a new one. Check that it still fits. If it does, save it again to clear this note.',
      reader: null,
      details: ['The question was: Which other methods?'],
    });
  });
  it('names the answer when only its label changed, and says the label then and now', () => {
    expect(changeWords(then, now, ['answerLabels.done'], 'done')).toMatchObject({
      line: 'What "Done" covers here changed after your team\'s decision.',
      check: expect.stringContaining('Check that it still fits.'),
      details: ['The answer "Done" said: All of them', 'It now says: All, written up'],
    });
  });
  it('points to another answer when that one\'s help changed', () => {
    expect(changeWords(then, now, ['answerPrompts.not_applicable'], 'not_yet')).toEqual({
      line: 'What "Not applicable" covers here changed after your team\'s decision.',
      check: 'Your answer stands until your team saves a new one. Check whether "No method fits" (Not applicable) now fits better. If not, save your answer again to clear this note.',
      reader: 'Your team\'s answer stands. "No method fits" (Not applicable) may now fit better.',
      details: ['The help for "Not applicable" said: Say why.', 'It now says: Say why, or that it stays in the study.'],
    });
  });
  it('names an answer without words of its own by the shared word alone', () => {
    expect(changeWords({ text: 'T' }, { text: 'T' }, ['answerPrompts.not_applicable'], 'not_yet').check).toContain('Check whether "Not applicable" now fits better.');
    expect(changeWords({ text: 'T' }, { text: 'T' }, ['answerPrompts.not_applicable'], 'not_yet').reader).toBe('Your team\'s answer stands. "Not applicable" may now fit better.');
  });
  it('speaks of the team\'s own answer first when several answers changed', () => {
    expect(changeWords(then, now, ['answerPrompts.not_applicable', 'answerLabels.done'], 'done')).toMatchObject({
      line: 'What "Done" covers here changed after your team\'s decision.', check: expect.stringContaining('Check that it still fits.'),
    });
  });
  it('gives only today\'s words where the earlier version had none of its own for that answer', () => {
    expect(changeWords({ text: 'T' }, now, ['answerLabels.done'], 'done').details).toEqual(['The answer "Done" now says: All, written up']);
    expect(changeWords({ text: 'T', ...NA, reasonPrompt: 'R' }, now, ['answerLabels.done', 'answerPrompts.not_applicable'], 'done').details).toHaveLength(3);
    expect(changeWords({ text: 'T', reasonPrompt: 'Say anything.' }, now, ['answerPrompts.not_applicable'], 'not_applicable').details)
      .toEqual(['The help for "Not applicable" now says: Say why, or that it stays in the study.']);
  });
});

describe('optionChanges: what a team that ticked options finds different', () => {
  const now = { options: ['Accuracy by group', 'Calibration', 'Word error rate'], optionsBefore: { 'Accuracy by group': ['Accuracy parity'] } };
  it('tells a ticked option\'s new name and an added option, and nothing for an unticked rename', () => {
    expect(optionChanges(['Accuracy parity'], { options: ['Accuracy parity', 'Calibration'] }, now)).toEqual({ renamed: true, added: 1 });
    expect(optionChanges(['Calibration'], { options: ['Accuracy parity', 'Calibration'] }, now)).toEqual({ renamed: false, added: 1 });
    expect(optionChanges(['Accuracy by group'], { options: now.options }, now)).toEqual({ renamed: false, added: 0 });
  });
  it('knows an option by any of its earlier names', () => {
    const twice = { ...now, optionsBefore: { 'Accuracy by group': ['Accuracy parity', 'Equal accuracy'] } };
    expect(optionChanges(['Equal accuracy'], { options: ['Equal accuracy', 'Calibration', 'Word error rate'] }, twice)).toEqual({ renamed: true, added: 0 });
  });
  it('does not call an option that is gone renamed, and has nothing to say without ticks', () => {
    expect(optionChanges(['Gone'], { options: ['Gone', ...now.options] }, now)).toEqual({ renamed: false, added: 0 });
    expect(optionChanges([], { options: ['Accuracy parity'] }, now)).toEqual({ renamed: false, added: 0 });
  });
  it('is said in words for each case', () => {
    expect(QUESTION_COPY.optionsChanged(true, 0)).toBe('Some options have new names. Check that your ticks are still right.');
    expect(QUESTION_COPY.optionsChanged(true, 1)).toBe('Some options have new names, and one option is new. Check that your ticks are still right.');
    expect(QUESTION_COPY.optionsChanged(false, 2)).toBe('2 options are new. Check that your ticks are still right.');
    expect(QUESTION_COPY.optionsChanged(false, 1)).toBe('One option is new. Check that your ticks are still right.');
    expect(QUESTION_COPY.optionsChanged(true, 2)).toBe('Some options have new names, and 2 options are new. Check that your ticks are still right.');
  });
});
