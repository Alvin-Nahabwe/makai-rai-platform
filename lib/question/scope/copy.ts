/**
 * What the pages say about the personal data question's effect on the questions that depend on it (FR-CNT-04). Read on the server: the
 * question page hands its form the sentence of each answer, because the page is close to its first-load limit.
 */
export const SCOPE_COPY = Object.freeze({
  /** Beside each answer before it is saved. */
  saving: Object.freeze({
    yes: 'Saving \u2018Yes\u2019 means the questions about consent and anonymisation apply to this project.',
    no: 'Saving \u2018No\u2019 means the questions about consent and anonymisation do not apply to this project.',
    not_sure: 'Saving \u2018Not sure\u2019 means the questions about consent and anonymisation apply.',
  }),
  /** The same for "No" while the project form says Yes. */
  savingNoAgainstForm: 'Saving \u2018No\u2019 does not switch off the questions about consent and anonymisation, because the project form says that the system uses personal data.',
  /** On the project page and the personal data question's page, after the line that the two answers differ. */
  stillAsked: 'While the form says Yes, the questions about consent and anonymisation are asked.',
  /** On the page of such a question. */
  askedAllTheSame: 'Your team answered No to the personal data question, and the project form says that the system uses personal data. While the form says so, this question is asked.',
  seePersonalDataQuestion: 'See the personal data question',
  /** On the page of a question that needs a user, where nobody uses the system: to a person who may answer it, and to anybody else. */
  notNeeded: (mayAnswer: boolean): string => `The project form says that nobody has used the system and nobody will. So ${mayAnswer
    ? 'you do not need to answer this question. If you do, your answer counts.' : 'the team does not need to answer this question.'}`,
});

/** Under the hint of the boxes on groups that the content names: whom the system is for, in the words of the project form. The team compares. */
export const WHO_FOR_COPY = Object.freeze({
  line: (who: string): string => `The project form says that the system is for: ${who}`,
});
