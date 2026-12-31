import { SCOPE_COPY } from '@/lib/question/scope/copy';
import { describe, expect, it } from 'vitest';
import type { DecisionVersionView } from '@/types/api';
import {
  DECISION_COPY, deciderLabel, FINDING_NOTE, findingNote, M11, OUTSIDE_ROLE_LABELS, problemCount, problemSummary, reasonCount, PART_MESSAGES, REQUEST_MESSAGES, savedLine,
  countsAs, savedMessage, SCOPE_OPTIONS, STATUS_OPTIONS, WITHDRAW_COPY, WITHDRAWAL_CODE_LABELS, WITHDRAWAL_CODES,
} from '@/lib/decision/copy';
import { DECISION_FORM_COPY } from '@/lib/decision/form/copy';
import { DECISION_OUTCOME_COPY } from '@/lib/decision/outcome/copy';
import { WITHDRAWAL_OUTCOME_COPY } from '@/lib/decision/withdrawal/copy';
import { QUESTION_COPY } from '@/lib/question/copy';
import { TERM_STATUS, TERM_DONE, TERM_NOT_APPLICABLE, TERM_NOT_YET, TERM_PARTLY, TERM_PERSONAL_DATA_QUESTION_SCOPE_QUESTION } from '@/lib/vocabulary/terms';

const ME = 'user-me';

/** A `DecisionVersionView` literal with the fields a test does not care about filled in. */
function view(over: Partial<DecisionVersionView>): DecisionVersionView {
  return {
    id: 'v-1', projectId: 'p-1', stage: 'pre-processing', questionId: 'Q-PP-01', versionNumber: 1, baseVersionNumber: null,
    content: { contentVersionId: 'fv_fixture_0_0_1', semver: '0.0.1-fixture', contentHash: 'h' }, status: 'done', scopeAnswer: null,
    optionsInPlace: [], reasonCode: null, reason: 'r', reasonErased: null, parts: null, partTextsErased: null, decidedBy: { kind: 'member', user: { userId: ME, name: 'Amina K.', formerMember: false } },
    declaredDate: '2026-10-12', declaredPrecision: 'day', withdrawalCode: null,
    enteredBy: { userId: ME, name: 'Amina K.', formerMember: false }, enteredByRole: 'assessor',
    receivedAt: '2026-10-30T07:42:00.000Z', evidence: [], ...over,
  };
}

describe('lib/decision/copy.ts', () => {
  it('UX-09: four statuses in order with the 7.5.6 helper texts and the finding note', () => {
    expect(STATUS_OPTIONS).toEqual([
      { value: 'done', label: 'Done', help: 'This is in place.' },
      { value: 'partly', label: 'Partly', help: 'Some of it is in place, but not all of it.' },
      { value: 'not_yet', label: 'Not yet', help: 'It is not in place yet.' },
      // "Say why in the reason." dropped from the definition.
      { value: 'not_applicable', label: 'Not applicable', help: 'It does not apply to this project.' },
    ]);
    // The help sentences are the vocabulary's own definitions, character for character
    expect(STATUS_OPTIONS.map((o) => o.help)).toEqual([TERM_DONE, TERM_PARTLY, TERM_NOT_YET, TERM_NOT_APPLICABLE].map((t) => t.definition));
    expect(FINDING_NOTE).toBe('If you choose Partly or Not yet, the platform adds this question to a finding, or keeps it in the finding it is already in.');
  });

  it("TERM_STATUS's definition names the four statuses, then says each question names them in its own words (owner, 27 Nov 2026, Step E)", () => {
    expect(TERM_STATUS.definition).toBe("Your team's answer to a question: Done, Partly, Not yet or Not applicable. Questions name them in their own words.");
  });

  it('the finding note names the question\'s own Partly and Not yet labels after the shared words (owner, 27 Nov 2026, M-2)', () => {
    expect(findingNote({ partly: 'Some of the measures our setting needs', notYet: 'None yet' })).toBe(
      'If you choose Partly or Not yet, the platform adds this question to a finding, or keeps it in the finding it is already in. This question names them ‘Some of the measures our setting needs’ and ‘None yet’. After an accepted risk, the platform may add nothing.');
    // A question with no labels of its own: today's sentence alone.
    expect(findingNote(null)).toBe(`${FINDING_NOTE} After an accepted risk, the platform may add nothing.`);
  });

  it('countsAs names the generic word an answer counts as', () => {
    expect(countsAs('Done')).toBe('Counts as Done');
    expect(countsAs('Not applicable')).toBe('Counts as Not applicable');
  });

  it('FR-DEC-02: the three scope answers in order with the 7.5.6 helper texts', () => {
    expect(SCOPE_OPTIONS).toEqual([
      { value: 'yes', label: 'Yes', help: 'The data includes personal or sensitive information.' },
      { value: 'no', label: 'No', help: 'The data includes no personal or sensitive information.' },
      { value: 'not_sure', label: 'Not sure', help: 'We do not know yet. With this answer, the questions about consent and anonymisation apply.' },
    ]);
  });

  it('UX-12: the live count in text', () => {
    expect(reasonCount(212)).toBe('212 / 4,000 characters');
    expect(reasonCount(4001)).toBe('4,001 / 4,000 characters');
  });

  it('UX-11 M-03: the saved confirmation names who decided and who entered', () => {
    expect(savedMessage(view({ versionNumber: 1, decidedBy: { kind: 'outside_role', role: 'ethics_committee' } }), '10:42 EAT', ME))
      .toBe('Saved at 10:42 EAT as version 1. Decided by: Ethics committee.');
    expect(savedLine('10:42 EAT', 2, null)).toBe('Saved at 10:42 EAT as version 2.');
    expect(Object.values(OUTSIDE_ROLE_LABELS)).toEqual(['Principal investigator', 'Supervisor', 'Ethics committee',
      'Data-access committee', 'Institutional data-protection officer', 'Funder', 'Another person or body']);
    expect(deciderLabel({ kind: 'outside_role', role: 'principal_investigator' }, ME, 'record')).toBe('Principal investigator (no platform account)');
    expect(deciderLabel({ kind: 'member', user: { userId: 'u2', name: 'Grace A.', formerMember: true } }, ME, 'record')).toBe('Grace A. (former member)');
    expect(deciderLabel({ kind: 'member', user: { userId: ME, name: 'Amina K.', formerMember: false } }, ME, 'confirmation')).toBe('you');
    expect(deciderLabel({ kind: 'member', user: { userId: 'u2', name: 'Grace A.', formerMember: false } }, ME, 'confirmation')).toBe('Grace A.');
  });

  it('M-11: the summary does not say the text is kept in a browser that keeps no copy', () => {
    expect(problemCount(1)).toBe('There is a problem with this decision.');
    expect(problemCount(2)).toBe('There are 2 problems with this decision.');
  });

  it('the caution beside the saved version names the button that brings the answers back', () => {
    expect(DECISION_FORM_COPY.outdatedVersion).toBe('The question, its answers or its description of good practice changed after you wrote your version. Before you save it, select "Edit my version" and read the question, the answers and "What good looks like" again.');
  });

  it('names the ticks that no longer fit the question, one or several', () => {
    expect(DECISION_FORM_COPY.lostTicks(['Gone'])).toBe('This option is no longer in the question, so it is not ticked: Gone.');
    expect(DECISION_FORM_COPY.lostTicks(['Gone', 'Also gone'])).toBe('These options are no longer in the question, so they are not ticked: Gone; Also gone.');
  });

  it('M-11: the summary counts the problems and keeps the answer', () => {
    expect(problemSummary(1)).toBe('There is a problem with this decision. Your text is kept.');
    expect(problemSummary(2)).toBe('There are 2 problems with this decision. Your text is kept.');
    expect([M11.monthDays(2, 2028), M11.monthDays(4, 2026), M11.reasonTooLong(12345), M11.unchanged(2)]).toEqual([
      'February has 29 days.', 'April has 30 days.', 'The reason is 12,345 characters. The limit is 4,000.',
      'Nothing has changed since the current decision. Change something before you save.',
    ]);
    expect([M11.scopeAnswer, M11.reasonCode, M11.reasonCodeNotAllowed]).toEqual(['Choose an answer.', 'Choose a main reason.', 'Choose a main reason from the list.']);
    expect(REQUEST_MESSAGES).toEqual({
      body: 'Something went wrong. Reload the page and try again.',
      requestId: 'Something went wrong. Reload the page and try again.',
      stage: 'This page is out of date. Reload it and try again.',
      questionId: 'This question is not in use. Go back to the stage to see its questions.',
      baseVersionNumber: 'This page is out of date. Reload it and try again.',
      contentSemver: 'This page is out of date. Reload it and try again.',
      parts: 'This page is out of date. Reload it and try again.',
      statusOnScope: 'This page is out of date. Reload it and try again.',
      scopeOnPractice: 'This page is out of date. Reload it and try again.',
      optionsNotOfQuestion: 'This page is out of date. Reload it and try again.',
      optionsOnPractice: 'This page is out of date. Reload it and try again.',
      evidenceIds: 'Attach each file or link once.',
      evidenceTooMany: 'Attach at most 100 files or links to one decision.',
      withdrawalCode: 'Choose what kind of mistake it was.',
      noCurrentDecision: 'There is no current decision to withdraw.',
    });
  });

  it('a refused part of an answer is named by the label the form shows', () => {
    const label = 'What was missing?';
    expect([PART_MESSAGES.notAsked('severity'), PART_MESSAGES.notInList(label), PART_MESSAGES.tooLong(label, 4001), PART_MESSAGES.notStorable(label), PART_MESSAGES.onlyAfterTooLittle(label)]).toEqual([
      'This answer cannot hold "severity". Reload the page and try again.',
      'Choose an answer from the list under "What was missing?".',
      'Your text under "What was missing?" is 4,001 characters. The limit is 4,000.',
      'Your text under "What was missing?" contains a character that cannot be stored. Remove it and try again.',
      '"What was missing?" goes only with the answer that there was too little information. Clear it, or choose that answer.',
    ]);
  });

  it('UX-29 UX-42 FR-DEC-08: the withdrawal confirmation names the object and the consequence and repeats the action', () => {
    expect(WITHDRAW_COPY.trigger).toBe('Withdraw this decision');
    expect(WITHDRAW_COPY.action).toBe('Withdraw decision');
    expect(WITHDRAW_COPY.objectName(2, 'Q-PP-01')).toBe('Withdraw the decision on Q-PP-01?');
    expect([WITHDRAW_COPY.codeLabel, WITHDRAW_COPY.chooseOne, WITHDRAW_COPY.reasonLabel, WITHDRAW_COPY.more, WITHDRAW_COPY.retry])
      .toEqual(['What kind of mistake was it?', 'Choose one', 'Explain', 'More actions', 'Retry']);
    expect(WITHDRAW_COPY.consequence).toBe('The question will have no current decision. Every version stays in the history. Open findings stay open.');
    expect(Object.values(WITHDRAWAL_CODE_LABELS)).toEqual(['Entered in error', 'Wrong project', 'Duplicate', 'Test entry']);
    expect(WITHDRAWAL_CODES).toEqual(['entered_in_error', 'wrong_project', 'duplicate', 'test_entry']);
  });

  it('the question page title separates the id and the module with a middle dot', () => {
    expect(DECISION_COPY.titles.question('Q-PP-01', 'Problem Formulation')).toBe('Q-PP-01 \u00b7 Problem Formulation');
    expect(DECISION_COPY.titles.history('Q-PP-01')).toBe('History of Q-PP-01');
  });
});

describe('lib/decision/outcome/copy.ts', () => {
  it('the save lines say the outcome as its own sentence and keep "your text" for what was typed', () => {
    expect(DECISION_OUTCOME_COPY.save).toEqual({
      saving: 'Saving...',
      slow: 'Still saving. No reply yet. A copy of your text is kept in this browser.',
      slowNoStorage: 'Still saving. No reply yet.',
      connection: 'We could not confirm that this was saved. Your text is still here. Select Retry. It will not save twice.',
      noReply: 'We did not get a reply in time, so we do not know whether your decision was saved. Select Retry. It will not save twice.',
      server: 'We could not confirm that this was saved. Your text is still here. Select Retry. It will not save twice.',
      signedOut: 'Not saved. You have been signed out. Your text is kept in this browser. Sign in again to save it.',
      signedOutNoStorage: 'Not saved. You have been signed out. Copy your text before you sign in again: this browser cannot keep it.',
      forbidden: 'Not saved. Your role no longer allows this. Ask an Owner or Admin to change your role.',
      archived: 'Not saved. This project is archived. Owners and Admins can unarchive it.',
      copyFirst: 'Copy your text before you leave this page: this browser cannot keep it.',
    });
    expect(DECISION_OUTCOME_COPY.alreadySaved('10:42 EAT', 1)).toBe('This was already saved at 10:42 EAT (version 1).');
    expect(DECISION_OUTCOME_COPY.gate).toEqual({
      terms: 'Not saved. You have terms or privacy texts to read and accept first. Copy what you typed before you go: this browser cannot keep it.',
      password: 'Not saved. Change your password first. Copy your text before you go: this browser cannot keep it.',
      termsLink: 'Read and accept', passwordLink: 'Change password',
    });
  });

  it('the conflict sentence names who saved the newer version, and "your version" for the reader\'s side', () => {
    // The newer version stays in the history whichever button is selected.
    expect(DECISION_OUTCOME_COPY.conflict.other('Joseph K.', '10:42 EAT')).toBe('Joseph K. saved a newer version at 10:42 EAT. It stays in the history whichever button you select. Compare the two, then choose what happens to your version.');
    expect(DECISION_OUTCOME_COPY.conflict.own('10:42 EAT')).toBe('You saved a newer version at 10:42 EAT. It stays in the history whichever button you select. Compare the two, then choose what happens to your version.');
  });

  it('the withdrawal lines', () => {
    expect(WITHDRAWAL_OUTCOME_COPY).toEqual({
      withdrawing: 'Withdrawing...',
      withdrawn: 'Withdrawn. The question has no current decision.',
      maybeArrived: 'We did not get a clear reply, so we do not know whether the decision was withdrawn. Select Retry. It will not withdraw twice.',
      moved: 'Not withdrawn. This question has a newer version. Reload the page to see it.',
      forbidden: 'Not withdrawn. Your role no longer allows this. Ask an Owner or Admin.',
      terms: 'Not withdrawn. You have terms or privacy texts to read and accept first.',
      password: 'Not withdrawn. Change your password first.',
      archived: 'Not withdrawn. This project is archived. Owners and Admins can unarchive it.',
      signedOut: 'Not withdrawn. You have been signed out. Sign in again to withdraw it.',
      server: 'We could not confirm that the decision was withdrawn. Select Retry. It will not withdraw twice.',
    });
  });

  it('the kept-evidence line has a singular and a plural', () => {
    expect(DECISION_OUTCOME_COPY.keptEvidence(1)).toBe('1 file or link you added earlier is still in your unsaved answer. It will be attached when you save.');
    expect(DECISION_OUTCOME_COPY.keptEvidence(2)).toBe('2 files or links you added earlier are still in your unsaved answer. They will be attached when you save.');
  });
});

describe('lib/decision/form/copy.ts', () => {
  it('the unsaved line is plan line 925\'s sentence, with no time', () => {
    expect(DECISION_FORM_COPY.unsaved).toBe('Not saved yet. Your text is kept in this browser for up to 7 days. Signing out here, or another person signing in on this browser, removes it.');
    expect(DECISION_FORM_COPY.noStorage).toBe('This browser cannot keep a copy of your text. Save before you leave this page.');
  });

  it('R2: the card\'s heading, the way on, and the consequence sentences as the owner checks them', () => {
    const C = DECISION_FORM_COPY.consequence;
    expect(DECISION_FORM_COPY.card.heading).toBe('Your decision');
    expect(DECISION_FORM_COPY.card.next('Who is affected?')).toBe('Next: Who is affected?');
    expect(DECISION_FORM_COPY.card.position(5, 22)).toBe('Question 5 of 22');
    expect(`${C.keepsOpen('Partly')} ${C.version(2)}`).toBe('Saving \u2018Partly\u2019 keeps a finding open for this question until your team closes it. This save becomes version 2.');
    // The sentence, exact.
    expect(C.raises('Not yet')).toBe('Saving \u2018Not yet\u2019 raises a finding for this question, unless its last finding was closed as an accepted risk at this level or a worse one and no version since was Done or Not applicable.');
    expect(DECISION_FORM_COPY.card.savedAs(2)).toBe('Saved as version 2 \u00b7 ');
    expect(DECISION_FORM_COPY.card.enteredBy('Joseph K.')).toBe('Entered by: Joseph K. on ');
    expect(DECISION_FORM_COPY.conflict.notChosen).toBe('not chosen yet');
    expect(C.raisesNone('Done')).toBe('Saving \u2018Done\u2019 raises no finding.');
    expect(C.closesNot('Not applicable')).toBe("Saving \u2018Not applicable\u2019 does not close the open finding by itself. Your team closes it on the finding's page.");
    expect(SCOPE_COPY.saving).toEqual({
      yes: 'Saving \u2018Yes\u2019 means the questions about consent and anonymisation apply to this project.',
      no: 'Saving \u2018No\u2019 means the questions about consent and anonymisation do not apply to this project.',
      not_sure: 'Saving \u2018Not sure\u2019 means the questions about consent and anonymisation apply.',
    });
  });

  it('the field labels (spec 9.3: "Reason", "Decided on") and the personal data question\'s line', () => {
    expect(DECISION_FORM_COPY.fields).toEqual({
      status: 'Status', scopeAnswer: 'Answer', optionsInPlace: 'Which of these are in place?', reasonCode: 'Main reason',
      reason: 'Reason', decidedBy: 'Decided by', declaredDate: 'Decided on',
    });
    expect(DECISION_FORM_COPY.scopeLegend).toBe('Answer (required)');
    expect(DECISION_FORM_COPY.scopeNote).toBe(TERM_PERSONAL_DATA_QUESTION_SCOPE_QUESTION.definition);
    expect(DECISION_FORM_COPY.noAccountGroup).toBe('Someone without a platform account');
    expect(DECISION_FORM_COPY.sameAsMyLast('Oct 2026')).toBe('Same date as my last decision (Oct 2026)');
    expect(DECISION_FORM_COPY.sameAsCurrent('12 Oct 2026')).toBe('Same date as the current decision (12 Oct 2026)');
  });

  it('singular and plural for the kept evidence and the files still uploading', () => {
    expect([DECISION_FORM_COPY.removeKept(1), DECISION_FORM_COPY.removeKept(3)]).toEqual(['Remove it from this decision', 'Remove them from this decision']);
    expect([DECISION_FORM_COPY.saveWithout(1), DECISION_FORM_COPY.saveWithout(2)]).toEqual(['Save without this file', 'Save without these files']);
    // one file "add it", more than one "add them"
    expect(`${DECISION_FORM_COPY.savedWithout.before}a.pdf${DECISION_FORM_COPY.savedWithout.after}`).toBe('Saved without a.pdf. If the upload failed, upload the file again. When it has finished, save again to add it.');
    expect(`${DECISION_FORM_COPY.savedWithout.before}a.pdf, b.pdf${DECISION_FORM_COPY.savedWithout.afterMany}`).toBe('Saved without a.pdf, b.pdf. If an upload failed, upload that file again. When the uploads have finished, save again to add them.');
  });

  it('B3: the line for a link that was not added while Save waited (the wait\'s own line is the evidence block\'s)', () => {
    expect('waitingLink' in DECISION_FORM_COPY).toBe(false);
    // "or clear the box": an address left in the box holds the next Save back too.
    expect(DECISION_FORM_COPY.linkNotAdded).toBe('Not saved. The link was not added. Select Add link again, or clear the box, then save.');
  });

  it('the conflict view: the heading as its own sentence, and "my version" on the buttons', () => {
    expect(DECISION_FORM_COPY.conflict.heading).toBe('Not saved. Another version has been saved for this question.');
    expect([DECISION_FORM_COPY.conflict.saveMine, DECISION_FORM_COPY.conflict.editMine, DECISION_FORM_COPY.conflict.discardMine])
      .toEqual(['Save my version', 'Edit my version', 'Discard my version']);
    expect([DECISION_FORM_COPY.conflict.saved(2), DECISION_FORM_COPY.conflict.mine]).toEqual(['Saved version (2)', 'Your version (not saved)']);
  });

  // The texts no other test pins as written, pinned once each.
  it('the form\'s other words, as ruled', () => {
    const F = DECISION_FORM_COPY;
    expect(F.startingNote(3)).toBe('Starting from version 3. Change what is different, then save.');
    expect(F.optionsCount(2, 5)).toBe('2 of 5 in place');
    expect(F.chooseOne).toBe('Choose one');
    expect(`${F.waiting.before}a.pdf${F.waiting.after}`).toBe('Waiting for a.pdf to finish uploading.');
    expect(F.evidenceFallback).toBe('Evidence');
    expect(F.you('Amina K.')).toBe('You (Amina K.)');
    expect(F.formerMember('Amina K.')).toBe('Amina K. (former member)');
    expect(F.dateHelp).toBe('Leave the day empty if you only know the month. Leave both empty if you only know the year.');
    expect([F.cancel, F.save, F.retry, F.signInAgain]).toEqual(['Cancel', 'Save decision', 'Retry', 'Sign in again']);
    expect([F.conflict.status, F.conflict.reason, F.conflict.decidedBy, F.conflict.evidence, F.conflict.also, F.conflict.none, F.conflict.erased])
      .toEqual(['Status', 'Reason', 'Decided by', 'Evidence', 'Also attached', 'None', 'Text erased']);
    expect(F.conflict.withdrawn('Duplicate')).toBe('Withdrawn: Duplicate');
  });
});

describe('lib/question/copy.ts', () => {
  it('the question page\'s own words', () => {
    expect(QUESTION_COPY.nav.allQuestions).toBe('All questions');
    expect(QUESTION_COPY.nav).not.toHaveProperty('back');
    expect(QUESTION_COPY.reworded).toEqual({ line: 'The description of good practice changed after your team\'s decision.', summary: 'See the earlier description' });
    expect(QUESTION_COPY.headings.seals).toBe('Sealed reviews');
    expect(QUESTION_COPY.current.history(2)).toBe('See all versions (2)');
    expect(QUESTION_COPY.current.withdrawn('Duplicate')).toBe('No decision. The last decision was withdrawn (Duplicate).');
    expect(QUESTION_COPY.current.enteredBy('Joseph K.', '12 Oct 2026', '10:42 EAT')).toBe('Entered by: Joseph K. on 12 Oct 2026 at 10:42 EAT');
    // the rest of the page's words, pinned once each
    expect(QUESTION_COPY.nav.label).toBe('Questions in this stage');
    // The position strip names its links in words (frame.previous, frame.next); the old bare words are gone.
    expect(QUESTION_COPY.frame.previous('Who decides?', 3, 'Done')).toBe('Previous question: Who decides? (question 3, Done)');
    expect(QUESTION_COPY.frame.next('Who decides?', 5, 'Partly')).toBe('Next question: Who decides? (question 5, Partly)');
    // The reader's way on names the next question's place under "Next: question n".
    expect(QUESTION_COPY.nav.position(10, 24, 'Pre-processing')).toBe('Question 10 of 24 in Pre-processing');
    expect(QUESTION_COPY.headings).not.toHaveProperty('suggestions');
    expect(QUESTION_COPY.headings.findings).toBe('Findings');
    expect(QUESTION_COPY.headings).not.toHaveProperty('question');
    expect(QUESTION_COPY.current.none).toBe('No decision yet.');
    expect(QUESTION_COPY.current.version(2)).toBe('version 2');
    expect(QUESTION_COPY.current.withdrawnNoCode).toBe('No decision. The last decision was withdrawn.');
    expect(QUESTION_COPY.current.decidedBy('Ethics committee', '12 Oct 2026')).toBe('Decided by: Ethics committee, 12 Oct 2026.');
    expect(QUESTION_COPY.current.decidedBy('Ethics committee', null)).toBe('Decided by: Ethics committee.');
    expect(QUESTION_COPY.current.formerMember('Amina K.')).toBe('Amina K. (former member)');
    expect([QUESTION_COPY.current.reason, QUESTION_COPY.current.evidence, QUESTION_COPY.current.noEvidence]).toEqual(['Reason', 'Evidence', 'None']);
  });
});
