import { describe, expect, it } from 'vitest';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import { SUGGESTIONS_COPY } from '@/lib/suggestions/copy';
import { HOME_COPY } from '@/lib/home/copy';
import { AREA_LINE_REFUSED_TEXT } from '@/lib/data/areaLineRefusal';
import { AREA_FINDING_SOURCE, LINE_STATUS_WORD, areaLineText } from '@/lib/documents/copy';
import { TERM_FINDING, TERM_RAISE_A_FINDING } from '@/lib/vocabulary/terms';
import { FINDING_NOTE } from '@/lib/decision/copy';
import { README_TEXT } from '@/lib/export/readme';
import VOCABULARY from '@/data/vocabulary.json';

/**
 * The words of the findings release. Each sentence is
 * pinned once here so a reword is a visible change; every other test reads the constants.
 */
const F = FINDINGS_COPY;

describe('the refusals of area findings say what did not happen, why, and what to do (CONSOLIDATED §3 rule 3)', () => {
  it('the design\'s earlier_finding_open sentence is kept as the design wrote it', () => {
    expect(F.failures.earlierFindingOpen).toBe('First close every open earlier finding in this risk area, or accept its risk.');
  });
  it('cannot_withdraw_area, area_lines_stale, area_already_open and area_needs_new_save', () => {
    expect(F.failures.cannotWithdrawArea).toBe('A finding for a risk area cannot be withdrawn. If a decision was wrong, change it, then close the finding.');
    expect(F.failures.areaLinesStale).toBe('Not closed. A decision in this risk area changed after the page loaded. Reload the page to see it.');
    expect(F.failures.areaAlreadyOpen).toBe('Not reopened. This risk area already has an open finding. Use that one instead.');
    expect(F.failures.areaNeedsNewSave).toBe('Not closed. This finding was reopened, so it waits until a decision on one of its questions is saved again or withdrawn.');
    expect(F.fields.areaNeedsNewSave).toBe('This finding waits until a decision on one of its questions is saved again or withdrawn.');
  });
  it('a save whose area line the database refuses names the decision, never an "answer"', () => {
    expect(AREA_LINE_REFUSED_TEXT).toBe('Your decision was not saved because its finding could not be recorded. Write to MAK-AI and give the reference shown with this message.');
  });
});

describe('an area finding\'s labels and lines', () => {
  it('the source label is the design\'s "Area finding" with its question count (design §6.9)', () => {
    expect(F.labels.areaFinding(1)).toBe('Area finding: 1 question');
    expect(F.labels.areaFinding(3)).toBe('Area finding: 3 questions');
  });
  it('a close by decision refused because a line still falls short says so in the page\'s own word, "missing"', () => {
    expect(F.fields.closingLines).toBe('Not closed. At least one question in this finding still keeps it open.');
    expect(F.areas.closeAreaNow).toBe('Nothing keeps this finding open now: each of its questions is Done, does not apply, has a withdrawn decision or is no longer in the framework. You can close it when your team agrees.');
  });
  it('the history\'s first line says the platform raised it on a save, never that a person raised it', () => {
    expect(F.mitigation.openedBySave).toBe('Raised by the platform when this person saved a decision on one of its questions.');
  });
  it('documents print a line with its words first and its code after (rule 8)', () => {
    expect(AREA_FINDING_SOURCE).toBe('Source: decisions on the questions behind this finding');
    expect(areaLineText('Q-PP-01', 'No check yet.', 'Partly', LINE_STATUS_WORD.short, 'Must-have')).toBe('- When raised: No check yet. Question Q-PP-01, answer in this record: Partly. Must-have.');
    expect(areaLineText('Q-PP-01', 'No check yet.', null, LINE_STATUS_WORD.withdrawn, 'Good practice')).toBe('- When raised: No check yet. Question Q-PP-01, answer in this record: Withdrawn. Good practice.');
    // A line that keeps its finding open with no answer: the decision that raised it was withdrawn, so there is none to print.
    expect(areaLineText('Q-PP-01', 'No check yet.', null, LINE_STATUS_WORD.short, 'Must-have'))
      .toBe('- When raised: No check yet. Question Q-PP-01, answer in this record: No decision. Must-have.');
  });
  it('the closing line of an area finding says what the record holds: no question kept it open', () => {
    expect(F.mitigation.closedByDecision).toBe('Closed when none of its questions kept it open.');
  });
  it('Home says a person added to a finding; the count is of findings, so no number of questions is claimed (Task 5 re-review N2)', () => {
    expect(HOME_COPY.sinceAddedToFindings('Ana', 1, 'Pre-processing')).toBe('Ana added to a finding in Pre-processing.');
    expect(HOME_COPY.sinceAddedToFindings('Ana', 2, 'Pre-processing')).toBe('Ana added to 2 findings in Pre-processing.');
  });
});

describe('review round 1 (task-8-review.md Minors 1, 5, 6, 8; Important 1)', () => {
  it('a refused control names the finding, which may have no risk area (Minor 1)', () => {
    expect(F.areas.formRefused.not_offered).toBe('This finding does not offer it. Choose one of its controls instead.');
  });
  it('a refused control on an area finding whose open lines no control covers points to writing one (the owner, 1 Dec 2026)', () => {
    expect(F.areas.formRefused.none_covered).toBe('This finding does not offer it. No control covers what is still open in this finding, so describe your own mitigation.');
  });
  it('the owner, 2 Dec 2026: a refused control on a finding with no open line has its own sentence, and the server\'s refusals say the same', () => {
    expect(F.areas.formRefused.no_open_line).toBe('This finding does not offer it. None of its questions still keeps it open.');
    expect(F.fields.followsControlNoneCovered).toBe(F.areas.formRefused.none_covered);
    expect(F.fields.followsControlNoOpenLine).toBe(F.areas.formRefused.no_open_line);
  });
  it('design §6.6 and T6-R5 keep "(area retired)" and "Question removed"', () => {
    expect(F.finding.areaRetired('Labeling Bias')).toBe('Labeling Bias (area retired)');
    expect(F.finding.questionRemoved).toBe('Question removed');
  });
  it('the README names the separate findingLines list (Minor 6)', () => {
    expect(README_TEXT).toContain('finding, area finding line (findingLines), mitigation version,');
  });
  it('the empty line and the finding note are active and name their antecedent (Minor 8)', () => {
    expect(F.list.emptyProject).toBe('No findings yet. When your team saves a decision as Partly or Not yet, the platform adds its question to a finding. Members other than Viewers can also raise one.');
    expect(FINDING_NOTE).toBe('If you choose Partly or Not yet, the platform adds this question to a finding, or keeps it in the finding it is already in.');
  });
  it('T8-R7: the vocabulary retires "added" only for raising; adding a question to a finding is its own act', () => {
    const raise = VOCABULARY.concepts.find((c) => c.id === 'raise-a-finding');
    const added = raise?.retired.find((r) => r.text === 'added') as { lint: string; why?: string } | undefined;
    expect(added?.lint).toBe('review');
    expect(added?.why).toContain('adds this question to the');
  });
});

describe('who checked the suggestions (owner ruling F4: the owner signs alone)', () => {
  it('both "checked by" labels keep design §7\'s "checked by the product owner" and never name experts (T8-R4)', () => {
    expect(SUGGESTIONS_COPY.card.reviewed('Product owner, MAK-AI', '2 Nov 2026')).toBe('Checked by the product owner on 2 Nov 2026.');
    expect(F.areas.ways(3)).toBe('Suggested controls (3, checked by the product owner)');
    for (const s of [SUGGESTIONS_COPY.card.reviewed('x', 'd'), F.areas.ways(1)]) expect(s).not.toMatch(/expert|verified/i);
  });
});

describe('the vocabulary\'s "raise" and "finding" hold whatever kind a finding is', () => {
  it('a finding is a problem, something missing or not known, or a member\'s concern', () => {
    expect(TERM_FINDING.definition).toBe('Something to deal with: a problem a check found, something missing or not known, or a concern a member raised.');
  });
  it('an answer raises a finding: a problem that was found comes with a "Yes"', () => {
    expect(TERM_RAISE_A_FINDING.definition).toBe('Saving an answer can raise a finding. Anyone except a Viewer can raise one too.');
  });
});
