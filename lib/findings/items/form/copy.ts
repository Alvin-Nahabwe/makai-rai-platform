import { DECIDE_OPEN_COPY } from '@/lib/findings/items/open/copy';

/** The words of the forms in which a person decides about open questions, and of the buttons that open them. */
export const DECIDE_COPY = Object.freeze({
  ...DECIDE_OPEN_COPY,
  heading: Object.freeze({
    accepted: 'Accept as a risk', not_examining: 'Go on without examining it', no_longer_applies: 'Record that it no longer applies, or was listed by mistake', exception: 'Record an exception', end: 'End this decision',
  }),
  summary: (n: number): string => `Not saved. ${n === 1 ? '1 box needs' : `${n} boxes need`} another look. What you typed is still here.`,
  questions: Object.freeze({
    accepted: 'Which of these do you accept as a risk? (required)', not_examining: 'Which questions will you not examine? (required)',
    no_longer_applies: 'Which questions is this about? (required)', exception: 'Which questions does the exception cover? (required)',
  }),
  onlyTicked: 'The decision is about the ones you tick, and no others.',
  one: 'About:',
  alreadyDecided: (standing: string): string => `${standing}. If you tick it, what you record here replaces that decision.`,
  replaces: (standing: string): string => `${standing}. What you record here replaces that decision.`,
  fixed: 'Have you fixed it? Then do not use this form.',
  fixedLink: 'Answer the question again',
  affected: 'Who is affected if it goes wrong? (required)',
  project: 'Our own project', projectHint: 'For example, lost time or a model that has to be trained again. The acceptance ends when people start to use the system.',
  others: 'Other people', othersHint: 'For example, patients or the people in the data. Somebody in charge must already have accepted this risk.',
  barredInUse: 'Your project form says that the system is in use, so this form can only record a risk for other people. Somebody in charge must already have accepted this risk.',
  barredNoStage: 'Your project form gives no development status, so this form can only record a risk for other people. Somebody in charge must already have accepted this risk. To accept a risk for your own project alone, give the development status first.',
  projectForm: 'Open the project form',
  inCharge: 'Who accepted this risk for them? (required)', inChargeHint: 'The role of the person in charge, for example head of the district health office. Never a name.',
  onBehalfOf: 'Which people? (required)', onBehalfOfHint: "For example, the patients of the two clinics. Never a person's name.",
  acceptedOn: 'On which day did that person accept it? (required)',
  decidedBy: 'Who decided this for your project? (required)', choose: 'Choose who decided',
  you: (name: string): string => `You (${name})`, outsideGroup: 'Someone without a platform account', outside: (role: string): string => `${role} (no platform account)`,
  why: Object.freeze({ accepted: 'Why is the risk accepted? (required)', not_examining: 'Why is it not examined? (required)', no_longer_applies: 'Why do you say so? (required)', end: 'Why does it end? (required)' }),
  lastDay: 'Last day it holds (required)', lastDayOptional: 'Last day (optional)', lastDayOptionalHint: 'Give a day if your team will examine it later. After that day this decision ends.',
  reference: 'Reference (optional)', referenceOthers: 'Where is this recorded? (required)', referenceHint: 'For example, the number of a minute or a letter.',
  record: 'Link a record (optional)', recordException: 'Link the letter or the minute (optional)', recordExceptionHint: 'Without it, the exception is listed as "To confirm".',
  oneRecord: 'Link one record only. Remove the others.',
  uploading: 'The record is still uploading. Wait until it is there, then save again.',
  recordFailed: 'The record did not upload. Try it again, or remove it.',
  linkNotAdded: 'You typed a link and did not add it. Add it, or clear the box.',
  goOnWithout: 'What will your team do while this is not examined? (required)', goOnWithoutHint: 'For example, use the system only with test data.',
  bringBack: 'What would make you examine it after all? (required)',
  code: 'What happened? (required)',
  stopped: 'Our project stopped doing what this question is about', mistake: 'It was listed by mistake', mistakeHint: "For example, the answer was meant for another project. This does not change the answer: correct it on the question's page too.",
  /** What will happen, above the button. `reopens`: the first day on which the decision does not hold. */
  will: Object.freeze({
    accepted: (until: string, reopens: string): string => `This will read "Accepted as a risk until ${until}". On ${reopens} it is open again. Mitigations go on as they are.`,
    acceptedProject: (until: string, reopens: string): string => `This will read "Accepted as a risk until ${until}". It is open again on ${reopens}, or earlier when people start to use the system. Mitigations go on as they are.`,
    /** `Later`: the question is not due yet, so it does not open on that day by itself. */
    acceptedLater: (until: string, reopens: string): string => `This will read "Accepted as a risk until ${until}". On ${reopens} it is listed under "Not due yet" again, or it is open if its moment has come. Mitigations go on as they are.`,
    acceptedProjectLater: (until: string, reopens: string): string => `This will read "Accepted as a risk until ${until}". On ${reopens} it is listed under "Not due yet" again, or it is open if its moment has come. It ends earlier when people start to use the system. Mitigations go on as they are.`,
    not_examining: 'This will read "Decided not to examine". The question counts again when people start to use the system.',
    not_examiningUntil: (until: string, reopens: string): string => `This will read "Decided not to examine until ${until}". The question counts again on ${reopens}, or earlier when people start to use the system.`,
    not_examiningUntilLater: (until: string, reopens: string): string => `This will read "Decided not to examine until ${until}". On ${reopens} it is listed under "Not due yet" again, or it is open if its moment has come. It ends earlier when people start to use the system.`,
    no_longer_applies: 'This takes the question off your list. You cannot undo it, but a new answer can list it again.',
    /** In its place, for a problem whose last check is not finished. */
    comesBack: 'This takes the problem off your list. You cannot undo it. The question itself stays on the list, because its check is not finished or gave no clear result.',
    end: 'Without this decision the question is open, or not due yet where its moment has not come. The decision stays in the history.',
  }),
  submit: Object.freeze({ accepted: 'Accept as a risk', not_examining: 'Record this decision', no_longer_applies: 'Record this', exception: 'Record the exception', end: 'End this decision' }),
  cancel: 'Cancel',
  confirm: Object.freeze({ title: 'Take this off your list?', consequence: 'You cannot undo it.', action: 'Take it off the list' }),
  saving: 'Saving...', slow: 'Still saving. No reply yet. What you typed is still in the form.',
  /** The project's form changed, and this decision is not possible any more. */
  barredNow: 'Not saved. Your project form changed, and this decision is not possible any more. The page now says why, above this form. You can copy your text, then cancel.',
  /** What the form was about is not open any more. */
  nothingLeft: 'Not saved. Nothing in this form is open any more. The page now shows what became of it. You can copy your text, then cancel.',
});
