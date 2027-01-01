/**
 * Every word of the project form, S-09 in create and edit mode.
 * Its one client importer is components/project/ProjectForm.tsx (these words ship with the form only).
 */
const CREATE = 'Create project';
const SAVE = 'Save changes';
const decisions = (n: number): string => `${n} ${n === 1 ? 'decision' : 'decisions'}`;
const listed = (n: number): string => (n === 1 ? 'What it was about counts as open:' : 'What they were about counts as open:');

export const PROJECT_FORM_COPY = Object.freeze({
  /** The same address in both modes; "Back to {project}" needs a new target and is not built. */
  back: 'Back to all projects',
  headingCreate: 'New project',
  headingEdit: 'Edit project',
  leadCreate: 'Add one of your team\'s AI systems. You will record your team\'s decisions about it here.',
  leadEdit: 'Change the project\'s name and details.',
  labels: Object.freeze({
    name: 'Project name',
    aiSystemType: 'AI system type',
    description: 'Description',
    deploymentSector: 'Sector',
    datasetType: 'Dataset type',
    datasetSize: 'Dataset size',
    processesPersonalData: 'Does the system use personal data?',
    dataCollectionStarted: 'Has the team started to collect or receive data?',
    useOfSystem: 'Has anyone used the system or acted on its results, or will anyone?',
    fundingSource: 'Funding source',
    regulatoryContext: 'Regulatory context',
    developmentStage: 'Development status',
    teamSize: 'Team size',
    projectStart: 'Start date',
    projectEnd: 'End date',
    institution: 'Institution',
    department: 'Department',
    country: 'Country',
    targetPopulation: 'Who the system is for',
    /** Shown only while AI system type is Other. */
    aiSystemTypeOther: 'Describe the type of AI system',
  }),
  /** Fields with no entry here have no placeholder. */
  placeholders: Object.freeze({
    name: 'For example: Patient triage model',
    description: 'What the system does and who it is for',
    deploymentSector: 'For example: health, agriculture',
    datasetType: 'For example: tables, images, text',
    regulatoryContext: 'For example: your country\'s data protection law',
    institution: 'For example: your university or research centre',
    department: 'For example: computer science',
    targetPopulation: 'For example: adults in rural districts who speak Runyankole or Swahili',
  }),
  /** Under a field whose text other pages and a document show, and under the question on use. */
  help: Object.freeze({
    targetPopulation: 'Name the languages and places too. The model card can print this, so name no group so small that people could be recognised.',
    useOfSystem: 'A trial counts as use, also a trial by your own team. So does a system that acts by itself, and giving the model or the software to others. If nobody has and nobody will, questions that need a user and have nothing recorded on them are marked "Does not apply".',
  }),
  /** The first option of every select, with the empty value. */
  notChosen: 'Not chosen',
  /** The AI system types, in the order the form lists them; the values are the API's. */
  aiSystemTypes: Object.freeze([
    { value: 'classification', label: 'Classification' },
    { value: 'regression', label: 'Regression' },
    { value: 'nlp', label: 'Natural language processing' },
    { value: 'computer_vision', label: 'Computer vision' },
    { value: 'recommendation', label: 'Recommendation system' },
    { value: 'generative_ai', label: 'Generative AI' },
    { value: 'other', label: 'Other' },
  ] as const),
  /** The two sections of the form. */
  sectionAbout: 'About the project',
  sectionDetails: 'More details (optional)',
  /** The toggle of the optional details, by its state: closed, then open. */
  showDetails: 'Show more details',
  hideDetails: 'Hide more details',
  optional: 'Optional. You can add these later.',
  cancel: 'Cancel',
  create: CREATE,
  save: SAVE,
  creating: 'Creating...',
  saving: 'Saving...',
  /** Under the development status and the data collection question, before the save: what the choice does to the list of open questions. */
  preview: Object.freeze({
    lead: 'If you save this:',
    nothing: 'This changes nothing on your list of findings.',
    opens: (n: number): string => `${n} ${n === 1 ? 'question that is' : 'questions that are'} not due yet will be listed as open.`,
    waits: (n: number): string => `${n} ${n === 1 ? 'question that is' : 'questions that are'} open now will be listed as not due yet.`,
    returns: (n: number): string => `${n} ${n === 1 ? 'question' : 'questions'} about personal data will come back on your list, because the form then says that the system uses personal data.`,
    leaves: (n: number): string => `${n} ${n === 1 ? 'question' : 'questions'} about personal data will leave your list, because your team then answers that the system uses none.`,
    back: (n: number): string => (n === 1 ? '1 decision will count again, so what it is about will not be open.' : `${n} decisions will count again, so what they are about will not be open.`),
    /** Then what each decision was about, one under the other. */
    endInUse: (n: number): string => `${decisions(n)} will end, because the system is then in use. ${listed(n)}`,
    noUse: 'Questions that need a user and have nothing recorded on them will be marked "Does not apply".',
    /** Beside it, and the lead of the list under the field after the save: an answer "Not yet" is never set aside. */
    stillAsked: (n: number): string => `${n} ${n === 1 ? 'question' : 'questions'} answered "Not yet" will still be asked. After you save, open this form again to see ${n === 1 ? 'it' : 'them'}.`,
    notYet: (n: number): string => `${n === 1 ? 'This question is still asked, because the answer to it is "Not yet". If it' : `These ${n} questions are still asked, because the answer to each is "Not yet". For each that`} does not apply to your project, open it, choose the last answer, which counts as "Not applicable", and give the reason. Where the page does not offer that answer, ask an Owner or Admin.`,
    askedAgain: 'Questions that need a user will be asked again.',
    /** Beside the development status "Deployed", which no later status undoes. */
    forGood: 'This stays so, also if you change the development status back.',
    /** The first "Deployed" beside no answer, or one that is not decided yet. */
    fromThenOn: 'From then on, questions that need a user are always asked, also if you change the development status back.',
    /** Beside "nobody", before the save and after it. True of "Deployed" and of a system that was already "Retired" when the platform began to keep the status. */
    noEffect: 'The answer "No, nobody has and nobody will" has no effect: the development status shows, or showed before, that the system was used. So the questions that need a user are asked.',
    endNoStage: (n: number): string => `${decisions(n)} will not count while the form gives no development status. ${listed(n)}`,
  }),
  /** The form's own check before it sends anything. */
  nameRequired: 'Enter a project name.',
  /** A start or end date that is incomplete or not in the calendar. */
  dateInvalid: 'Enter a real date, or leave the date empty.',
  slow: 'Still saving. No reply yet.',
  /**
   * No reply in time, or no usable reply: the outcome is not known.
   * Save's "It will not be saved twice" is true because the same form sent again keeps its request id
   * (lib/client/retrySafeWrite.ts requestIdFor) and the route answers a repeated id with the first result
   * (lib/data/idempotency.ts receiptWrite). Create makes no such promise: a create form edited before it is sent
   * again gets a new request id.
   */
  noReply: Object.freeze({
    create: `We did not get a clear reply, so the project may already be created. Select ${CREATE} again.`,
    save: `We did not get a clear reply, so your changes may already be saved. Select ${SAVE} again. It will not be saved twice.`,
  }),
});
