import { DECIDE_OPEN_COPY } from '@/lib/findings/items/open/copy';

/** The words of the forms in which a person decides about open questions, and of the buttons that open them. */
export const DECIDE_COPY = Object.freeze({
  ...DECIDE_OPEN_COPY,
  heading: Object.freeze({
    accepted: 'Accept as a risk', not_examining: 'Go on without examining it', no_longer_applies: 'Say that it no longer applies', exception: 'Record an exception', end: 'End this decision',
  }),
  summary: (n: number): string => `Not saved. ${n === 1 ? '1 box needs' : `${n} boxes need`} another look. What you typed is still here.`,
  questions: Object.freeze({
    accepted: 'Which questions do you accept? (required)', not_examining: 'Which questions will you not examine? (required)',
    no_longer_applies: 'Which questions no longer apply? (required)', exception: 'Which questions does the exception cover? (required)',
  }),
  onlyTicked: 'The decision is about the ones you tick, and no others.',
  one: 'About:',
  alreadyDecided: (standing: string): string => `${standing}. Ticking it replaces that decision.`,
  replaces: (standing: string): string => `${standing}. What you record here replaces that decision.`,
  fixed: 'Have you fixed it? Then do not use this form.',
  fixedLink: 'Answer the question again',
  comesBack: 'Your last answer does not say what the check showed, so the question is then listed under "Not examined, or no clear result".',
  affected: 'Who is affected if it goes wrong? (required)',
  project: 'Our own project', projectHint: 'For example, lost time or a model that has to be trained again. This ends when people start to use the system.',
  others: 'Other people', othersHint: 'For example, patients or the people in the data. Somebody in charge has to have accepted it for them.',
  barredInUse: 'You cannot choose "Our own project": your project form says that the system is in use. So this is about other people.',
  barredNoStage: 'You cannot choose "Our own project": your project form gives no development stage. So this is about other people, unless you give the stage first.',
  projectForm: 'Open the project form',
  inCharge: 'Who accepted this risk for them? (required)', inChargeHint: 'The role of the person in charge, for example head of the district health office. Never a name.',
  onBehalfOf: 'Which people? (required)', onBehalfOfHint: 'For example, the patients of the two clinics.',
  acceptedOn: 'On which day did that person accept it? (required)',
  decidedBy: 'Who decided this for your project? (required)', choose: 'Choose who decided',
  you: (name: string): string => `You (${name})`, outsideGroup: 'Someone without a platform account', outside: (role: string): string => `${role} (no platform account)`,
  why: Object.freeze({ accepted: 'Why is it accepted? (required)', not_examining: 'Why is it not examined? (required)', no_longer_applies: 'Explain what happened. (required)', end: 'Why does it end? (required)' }),
  lastDay: 'Last day it holds (required)', lastDayOptional: 'Last day (optional)', lastDayOptionalHint: 'Fill this in if you only put it off.',
  reference: 'Reference (optional)', referenceHint: 'For example, the number of a minute or a letter.',
  record: 'Link a record (optional)', recordException: 'Link the letter or the minute (optional)', recordExceptionHint: 'Without it, the exception is listed as "To confirm".',
  oneRecord: 'Link one record only. Remove the others.',
  uploading: 'The record is still uploading. Wait until it is there, then save again.',
  recordFailed: 'The record did not upload. Try it again, or remove it.',
  linkNotAdded: 'You typed a link and did not add it. Add it, or clear the box.',
  goOnWithout: 'What will you do until then? (required)', goOnWithoutHint: 'For example, limit what the system is used for.',
  bringBack: 'What would make you examine it after all? (required)',
  code: 'What happened? (required)',
  stopped: 'Our project stopped doing what this question is about', mistake: 'It was listed by mistake', mistakeHint: 'For example, the answer was meant for another project.',
  /** What will happen, above the button. `reopens`: the first day on which the decision does not hold. */
  will: Object.freeze({
    accepted: (until: string, reopens: string): string => `This will read "Accepted as a risk until ${until}". On ${reopens} it is open again. Mitigations go on as they are.`,
    acceptedProject: (until: string, reopens: string): string => `This will read "Accepted as a risk until ${until}". It is open again on ${reopens}, or earlier when people start to use the system. Mitigations go on as they are.`,
    /** `Later`: the question is not due yet, so it does not open on that day by itself. */
    acceptedLater: (until: string, reopens: string): string => `This will read "Accepted as a risk until ${until}". On ${reopens} it reads "Not due yet" again, or it is open if its moment has come. Mitigations go on as they are.`,
    acceptedProjectLater: (until: string, reopens: string): string => `This will read "Accepted as a risk until ${until}". On ${reopens} it reads "Not due yet" again, or it is open if its moment has come. It ends earlier when people start to use the system. Mitigations go on as they are.`,
    not_examining: 'This will read "Decided not to examine". It is open again when people start to use the system.',
    not_examiningUntil: (reopens: string): string => `This will read "Decided not to examine". It is open again on ${reopens}, or earlier when people start to use the system.`,
    no_longer_applies: 'This ends the question here for good. If it comes up again, a new answer lists it again.',
    end: 'It then counts as open again now, or as not due yet where its moment has not come. The decision stays in the history.',
  }),
  submit: Object.freeze({ accepted: 'Accept as a risk', not_examining: 'Record this decision', no_longer_applies: 'Record that it no longer applies', exception: 'Record the exception', end: 'End this decision' }),
  cancel: 'Cancel',
  confirm: Object.freeze({ title: 'End this for good?', consequence: 'You cannot undo it.', action: 'End it for good' }),
  saving: 'Saving...', slow: 'Still saving. No reply yet. What you typed is still in the form.',
  /** What the form was about is not open any more. */
  /** The project's form changed, and this decision is not possible any more. */
  barredNow: 'Not saved. Your project form changed, and this decision is not possible any more. The page says why. You can copy your text, then cancel.',
  nothingLeft: 'Not saved. Nothing in this form is open any more. The page now shows what became of it. You can copy your text, then cancel.',
});
