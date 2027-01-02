/** The words of the boxes of an answer (components/decision/AnswerPartFields.tsx), which load with them. "Not recorded" is what a document prints for an empty one. */
export const PART_FIELDS_COPY = Object.freeze({
  heading: 'What you found (optional)',
  leadUnderHeading: (inDocuments: string): string => `You can save at any point. A part left empty prints as "Not recorded"${inDocuments}.`,
  leadOne: (inDocuments: string): string => `The next part is optional. Left empty, it prints as "Not recorded"${inDocuments}.`,
  leadMore: (inDocuments: string): string => `The next parts are optional. A part left empty prints as "Not recorded"${inDocuments}.`,
  prints: Object.freeze({ data_card: ' in the data card', model_card: ' in the model card', both: ' in the data card and the model card' }),
  clear: 'Clear this choice',
  clearOf: (label: string): string => `Clear this choice: ${label}`,
  /** Before the line that gives the date, above boxes that open empty because their texts were erased. */
  erased: 'The boxes here open empty.',
  /** After the same line when a box holds the person's own text (a draft, or their version of a conflict). */
  notSaved: 'The text in the boxes is not saved yet.',
  /** Under the parts, where one of them is a box. */
  erasing: "To have a text here erased later, an Owner of your organisation asks MAK-AI in writing. MAK-AI then erases all the texts in these parts, in every version of this answer, and its own copies of documents that print any of them. Copies that people have downloaded stay as they are. The choices and the reason stay too.",
  /** Under the question of a part whose choice is gone, until another is made. */
  lostChoice: (choice: string | undefined): string => `${choice === undefined ? 'The earlier choice' : `"${choice}"`} was taken out when the question changed. Choose the one that fits now.`,
});

/** The rows of the part that asks which groups were compared (components/decision/GroupRows.tsx). */
export const GROUPS_COPY = Object.freeze({
  row: (n: number): string => `Group ${n}`,
  group: 'Group',
  cases: 'Number of cases',
  figure: 'Figure',
  add: 'Add a group',
  remove: 'Remove this group',
  removeOf: (group: string): string => `Remove this group: ${group}`,
  small: (group: string): string => `${group}: a group of fewer than 10 can point to people. Consider merging it with another group. Documents print "fewer than 10" and leave the figure out. Your team's own screens and export still show both.`,
  /** Where a figure stands beside an empty box for the number. */
  noCases: (group: string): string => `${group}: type the number of cases. Documents print a figure only beside a number of 10 or more, because a smaller group can point to people. Without it they leave out this group's figures, also a figure typed with its name. Your team's own screens and export still show them.`,
});
