import { TERM_PERSONAL_DATA_QUESTION_SCOPE_QUESTION, TERM_WHAT_GOOD_LOOKS_LIKE } from '@/lib/vocabulary/terms';
import { formerMemberName } from '@/lib/decision/copy';

/** The unsaved line's two parts: the first sentence alone is what the pinned Save row shows on a wide screen. */
const UNSAVED_SHORT = 'Not saved yet.';
const UNSAVED_MORE = 'Your text is kept in this browser for up to 7 days. Signing out here, or another person signing in on this browser, removes it.';
/** The conflict view's button, which a sentence there names. */
const EDIT_MINE = 'Edit my version';

/**
 * The words of the question page's decision form (components/decision/{DecisionForm, DecisionFields, ConflictView,
 * SaveStatus}) that lib/decision/copy.ts does not already hold. Only the form's client files import it.
 */
export const DECISION_FORM_COPY = Object.freeze({
  /** The label each field is listed under in the error summary, and its label or legend without "(required)". */
  fields: Object.freeze({
    status: 'Status',
    scopeAnswer: 'Answer',
    optionsInPlace: 'Which of these are in place?',
    reasonCode: 'Main reason',
    reason: 'Reason',
    decidedBy: 'Decided by',
    declaredDate: 'Decided on',
  }),
  scopeLegend: 'Answer (required)',
  /** The line for the personal data question: the vocabulary's own definition. */
  scopeNote: TERM_PERSONAL_DATA_QUESTION_SCOPE_QUESTION.definition,
  optionsCount: (inPlace: number, of: number): string => `${inPlace} of ${of} in place`,
  chooseOne: 'Choose one',
  /** The name of a term's (i) button in the form (TermTip), as the project page's (lib/project/copy.ts whatMeans). */
  whatMeans: (term: string): string => `What does "${term}" mean?`,
  /** Above the fields when a draft was typed before its question, or its good practice, changed for its answer. */
  outdated: `The question, its answers or its description of good practice changed after you wrote this. Read the question, the answers and "${TERM_WHAT_GOOD_LOOKS_LIKE.term}" again before you save.`,
  /** The same in the conflict view, where the person's version stands beside the saved one and the form with the answers is hidden. */
  outdatedVersion: `The question, its answers or its description of good practice changed after you wrote your version. Before you save it, select "${EDIT_MINE}" and read the question, the answers and "${TERM_WHAT_GOOD_LOOKS_LIKE.term}" again.`,
  /** Above the fields: options ticked before that the question no longer has. */
  lostTicks: (names: readonly string[]): string => (names.length === 1
    ? `This option is no longer in the question, so it is not ticked: ${names[0]}.` : `These options are no longer in the question, so they are not ticked: ${names.join('; ')}.`),
  /**
   * Above the fields: a part of the answer that the question can no longer hold, in the words it was given in where the page has them.
   * It never says who gave it: the form also opens with what a colleague saved.
   */
  lostPart: ({ part, choice, text, asked }: { part?: string; choice?: string; text?: string; asked?: true }): string => {
    if (text !== undefined && asked === true) return `An earlier text of the box${part === undefined ? '' : ` “${part}”`} is not part of this answer. Copy it before you save if you still need it: “${text}”`;
    if (text !== undefined) return `${part === undefined ? 'A box that was filled in' : `The box “${part}”`} is no longer in the question, so its text is not part of this answer. Copy it before you save if you still need it: “${text}”`;
    const what = `The choice${part === undefined ? '' : ` under “${part}”`}${choice === undefined ? '' : `, “${choice}”,`}`;
    return asked === true ? `${what} was taken out when the question changed.` : `${what} is not part of this answer, because the question no longer asks for it.`;
  },
  /** Under the question of a part whose choice is gone, until another is made. */
  lostChoice: (choice: string | undefined): string => `${choice === undefined ? 'The earlier choice' : `“${choice}”`} was taken out when the question changed. Choose the one that fits now.`,
  /** Above the main reason's select: the one the answer holds is not in the list any more. */
  droppedReason: (label: string): string => `The main reason "${label}" is no longer offered. Choose the one that fits now.`,
  /** Above the fields when they open from the current version `n`. */
  startingNote: (n: number): string => `Starting from version ${n}. Change what is different, then save.`,
  you: (name: string): string => `You (${name})`,
  formerMember: formerMemberName,
  noAccountGroup: 'Someone without a platform account',
  /** The Decided by list's group of everyone who has left: names bare inside it, "A former member" when unnamed. */
  formerGroup: 'Former members',
  formerUnnamed: 'A former member',
  /**
   * Under the reason box when Not applicable is chosen: where the reason prints, by the group
   * lib/documents/notApplicablePrints.ts gives the question.
   */
  notApplicablePrints: {
    plan: 'Your reason prints in the working report and the mitigation plan.',
    data_card: 'Your reason prints in the working report, the mitigation plan and the data card.',
    model_card: 'Your reason prints in the working report, the mitigation plan and the model card.',
    both: 'Your reason prints in the working report, the mitigation plan, the data card and the model card.',
  },
  /** The parts of an answer, under the reason. "Not recorded" is what a document prints for an empty one. */
  parts: Object.freeze({
    heading: 'What you found (optional)',
    leadUnderHeading: (inDocuments: string): string => `You can save at any point. A part left empty prints as “Not recorded”${inDocuments}.`,
    leadOne: (inDocuments: string): string => `The next part is optional. Left empty, it prints as “Not recorded”${inDocuments}.`,
    leadMore: (inDocuments: string): string => `The next parts are optional. A part left empty prints as “Not recorded”${inDocuments}.`,
    prints: Object.freeze({ data_card: ' in the data card', model_card: ' in the model card', both: ' in the data card and the model card' }),
    loading: 'Loading the boxes for this answer.',
    notLoaded: 'The boxes for this answer did not load. What they already hold is kept. Load them again, or save now and fill them in later. If they fail again, save and then reload the page.',
    /** The same, where a save was refused because of what one of the boxes holds. */
    notLoadedRefused: 'The boxes for this answer did not load, and one of them has to be corrected before you can save. Load them again to correct it.',
    tryAgain: 'Load the boxes again',
    clear: 'Clear this choice',
    clearOf: (label: string): string => `Clear this choice: ${label}`,
    arrived: (label: string): string => `The box "${label}" is now below.`,
    /** Before the line that gives the date, above boxes that open empty because their texts were erased. */
    erased: 'The boxes here open empty.',
    /** After the same line when a box holds the person's own text (a draft, or their version of a conflict). */
    notSaved: 'The text in the boxes is not saved yet.',
    /** Under the parts, where one of them is a box. */
    erasing: "If a text here has to be erased later, an owner of your organisation asks MAK-AI in writing. MAK-AI then erases all the texts in these parts, in every version of this answer, and its copies of documents that printed one. The choices and the reason stay.",
  }),
  /** The rows of the part that asks which groups were compared (components/decision/GroupRows.tsx). */
  groups: Object.freeze({
    row: (n: number): string => `Group ${n}`,
    group: 'Group',
    cases: 'Number of cases',
    figure: 'Figure',
    add: 'Add a group',
    remove: 'Remove this group',
    removeOf: (group: string): string => `Remove this group: ${group}`,
    small: (group: string): string => `${group}: a group of fewer than 10 can point to people. Consider merging it with another group. Documents print “fewer than 10” and leave the figure out. Your team’s own screens and export still show both.`,
  }),
  dateHelp: 'Leave the day empty if you only know the month. Leave both empty if you only know the year.',
  sameAsMyLast: (date: string): string => `Same date as my last decision (${date})`,
  sameAsCurrent: (date: string): string => `Same date as the current decision (${date})`,
  /** Beside a re-decision's empty date boxes, the current version's date at its precision. */
  lastDecidedOn: (date: string): string => `Last decided on ${date}`,
  evidenceFallback: 'Evidence',
  removeKept: (n: number): string => (n === 1 ? 'Remove it from this decision' : 'Remove them from this decision'),
  /** "Waiting for {files} to finish uploading.": the names sit between the two parts, in their own element. */
  waiting: Object.freeze({
    before: 'Waiting for ', after: ' to finish uploading.',
    /** After a failed or refused file's name in the wait card. */
    failed: ' did not upload. Remove it, or save without it. If its line has Retry upload, you can try it again.',
  }),
  /**
   * The link's request ended without the link while Save waited. Nothing was sent; the summary shows this.
   * "or clear the box": an address left in the box holds the next Save back too (lib/evidence/copy.ts, `typedNotAdded`).
   */
  linkNotAdded: 'Not saved. The link was not added. Select Add link again, or clear the box, then save.',
  saveWithout: (n: number): string => (n === 1 ? 'Save without this file' : 'Save without these files'),
  cancel: 'Cancel',
  save: 'Save decision',
  retry: 'Retry',
  signInAgain: 'Sign in again',
  /** "Saved without {files}. ...": `after` for one file, `afterMany` for more than one. */
  savedWithout: Object.freeze({
    before: 'Saved without ', after: '. If the upload failed, upload the file again. When it has finished, save again to add it.',
    afterMany: '. If an upload failed, upload that file again. When the uploads have finished, save again to add them.',
  }),
  /** Under the form while the field holds text that is not saved. */
  unsaved: `${UNSAVED_SHORT} ${UNSAVED_MORE}`,
  /** The pinned row shows `unsavedShort` only; `unsavedMore` follows the row in the card, read once in `unsaved`. */
  unsavedShort: UNSAVED_SHORT,
  unsavedMore: UNSAVED_MORE,
  noStorage: 'This browser cannot keep a copy of your text. Save before you leave this page.',
  /** Where the copy this browser kept was deleted while the form was open (in another tab, or by a sign-out that was then refused). */
  draftGone: 'This browser no longer keeps a copy of your text. Save before you leave this page.',
  conflict: Object.freeze({
    heading: 'Not saved. Another version has been saved for this question.',
    saved: (versionNumber: number): string => `Saved version (${versionNumber})`,
    mine: 'Your version (not saved)',
    status: 'Status',
    reason: 'Reason',
    decidedBy: 'Decided by',
    evidence: 'Evidence',
    also: 'Also attached',
    none: 'None',
    erased: 'Text erased',
    withdrawn: (label: string): string => `Withdrawn: ${label}`,
    /** "Your version" with no decider chosen yet (a first decision's draft): never "Decided by: , date". */
    notChosen: 'not chosen yet',
    /** In place of the two columns when their code does not load. True with or without a copy kept in the browser. */
    notShown: (who: string | null, at: string): string =>
      `${who === null ? 'You saved a newer version' : `${who} saved a newer version`} at ${at}. The two versions could not be shown side by side. Select “${EDIT_MINE}” to go on with yours, or read the saved one in `,
    /** The link that ends it. A new tab: this page may be the only place that holds the person's text. */
    notShownHistory: "this question's history (opens in a new tab)",
    /** While that code is on its way. */
    loading: 'Another version has been saved for this question. Loading both versions.',
    saveMine: 'Save my version',
    editMine: EDIT_MINE,
    discardMine: 'Discard my version',
    /** The in-place confirm of Discard; its consequence is `discardConsequence`. */
    discardObject: 'Discard your version?',
    /**
     * After "Edit my version", once the page's reload lands and the newer version is an answer: in ink, no green, in place
     * of the saved mark. `who`: a name, "<name> (former member)", "Deleted user" or "you".
     */
    // A name that ends in a period ends the sentence with it ("…saved by Joseph K. Your version…").
    currentNotMine: (n: number, who: string): string => `Version ${n} is the current decision, saved by ${who}${who.endsWith('.') ? '' : '.'} Your version is not saved yet.`,
    you: 'you',
  }),
  /** The decision card: its heading and the way on beside Save. */
  card: Object.freeze({
    heading: 'Your decision',
    /** The corner on a wide screen: "Saved as version N · <saved date>"; the date sits after the separator. */
    savedAs: (n: number): string => `Saved as version ${n} \u00b7 `,
    /** The foot's "Entered by: <name> on <saved time>.": the time, in East Africa time with its zone, follows these words. */
    enteredBy: (name: string): string => `Entered by: ${name} on `,
    next: (title: string): string => `Next: ${title}`,
    /**
     * The way on, on a phone, in place of `next(<words>)`. Only about 12 characters
     * of the question's words fit there, so they are not shown. It is also the phrase
     * `lib/question/list/copy.ts` next uses to point to the next question.
     */
    nextQuestion: 'Next question',
    position: (n: number, of: number): string => `Question ${n} of ${of}`,
  }),
  /**
   * The line before Save on what this save will do. Each sentence is true of the code that decides
   * findings (lib/data/findings.ts): only Partly and Not yet raise a finding, and only when the question has no open one
   * (onShortfallSaved); after a finding closed by an accepted risk a new one is raised
   * unless the risk was accepted at this level or a worse one and no version since was Done or Not applicable
   * (raisesAfterAcceptance); Done and Not applicable never close a finding themselves, they let the team close it
   * (findingsToCloseByDecision). The personal data answer switches the conditional questions (lib/content/loader.ts,
   * questionApplies): Yes and Not sure keep them, No switches them off.
   */
  consequence: Object.freeze({
    version: (n: number): string => `This save becomes version ${n}.`,
    /**
     * The sentence, exact ("its last finding was closed as
     * an accepted risk"; not to be reworded). True of onShortfallSaved and raisesAfterAcceptance: a finding
     * is withheld only when the version the risk was accepted on was Partly or Not yet ("at this level or a worse one"),
     * no Done or Not applicable version lies between it and this one, and this status is not worse; a withdrawal has no
     * level, so a risk accepted on one never withholds a finding (__tests__/integration/findings-consequence-sentence.test.ts).
     * With `area`: the area wording, exact, with the area's name, for a question whose save acts on an area finding.
     * Without it: the question's own sentences, unchanged, which stay true where the question's earlier finding is open.
     * Both sets are pinned by that test.
     */
    raises: (status: string, area?: string): string => `Saving \u2018${status}\u2019 ${area === undefined ? 'raises a finding for this question' : `adds this question to the \u2018${area}\u2019 finding`}, unless its last finding was closed as an accepted risk at this level or a worse one and no version since was Done or Not applicable.`,
    keepsOpen: (status: string, area?: string): string => `Saving \u2018${status}\u2019 ${area === undefined ? 'keeps a finding open for this question' : `keeps this question in the open \u2018${area}\u2019 finding`} until your team closes it.`,
    raisesNone: (status: string): string => `Saving \u2018${status}\u2019 raises no finding.`,
    closesNot: (status: string, area?: string): string => `Saving \u2018${status}\u2019 does not close ${area === undefined ? 'the open' : `the \u2018${area}\u2019`} finding by itself. Your team closes it on the finding's page.`,
    scope: Object.freeze({
      yes: 'Saving \u2018Yes\u2019 means the questions about consent and anonymisation apply to this project.',
      no: 'Saving \u2018No\u2019 means the questions about consent and anonymisation do not apply to this project.',
      not_sure: 'Saving \u2018Not sure\u2019 means the questions about consent and anonymisation apply.',
    }),
  }),
});

/** The confirm's first sentence, also announced once the discard is done. */
export const discardedLine = (storageUnavailable: boolean): string =>
  (storageUnavailable ? 'Your version is deleted from this page.' : 'Your version is deleted from this browser.');

/**
 * The Discard confirm's consequence: what goes, "from this page" where
 * the browser cannot keep drafts; the uploads that stop, when any run (Discard stops every one); then that it cannot be
 * undone and that the saved version stays.
 */
export function discardConsequence(s: { storageUnavailable: boolean; uploading: number }): string {
  return [
    discardedLine(s.storageUnavailable),
    ...(s.uploading === 0 ? [] : [s.uploading === 1 ? 'The file still uploading stops.' : 'The files still uploading stop.']),
    'This cannot be undone. The saved version stays as it is.',
  ].join(' ');
}
