/** What the page of a question says where nobody uses the system. Apart from the scope sentences, because the page's form loads those in the browser. */
export const USE_COPY = Object.freeze({
  /** On the page of a question that needs a user, where nobody uses the system: to a person who may answer it, and to anybody else. */
  notNeeded: (mayAnswer: boolean): string => `The project form says that nobody has used the system and nobody will. So ${mayAnswer
    ? 'you do not need to answer this question. If you do, your answer counts.' : 'the team does not need to answer this question.'}`,
});
