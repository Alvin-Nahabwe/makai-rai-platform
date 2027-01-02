/**
 * The words of the kept answer (components/decision/KeptDraftPanel.tsx): what this browser still holds for a question the
 * personal data answer switched off. They ship in the panel's own chunk; `failed` and `unreadable` are drawn by the server and
 * handed to the loader.
 */
export const KEPT_DRAFT_COPY = Object.freeze({
  heading: 'Your unsaved answer',
  lead: (date: string): string => `You cannot save it while this question does not apply. This browser keeps it until ${date} at the latest. Signing out here, or another person signing in on this browser, removes it. Copy anything you need now.`,
  /** For a person who could not save here even if the question applied. */
  leadReader: (date: string): string => `You cannot save it. This browser keeps it until ${date} at the latest. Signing out here, or another person signing in on this browser, removes it. Copy anything you need now.`,
  status: (label: string): string => `Status: ${label}`,
  options: (names: string): string => `Which of these are in place? ${names}`,
  reasonCode: (label: string): string => `Main reason: ${label}`,
  reason: 'Reason:',
  /** A part of the answer: its question, and what was chosen. */
  part: (label: string, choice: string): string => `${label} ${choice}`,
  /** A choice or a text of a content version whose words the page was not given. */
  choiceUnknown: 'A choice that this page has no words for',
  textUnknown: 'Text typed in a box:',
  decidedBy: (name: string): string => `Decided by: ${name}`,
  /** A decider the page was given no name for. */
  someone: 'Another person',
  decidedOn: (date: string): string => `Decided on: ${date}`,
  evidence: (n: number): string => `Files or links added: ${n}`,
  /** In place of the two around it when the draft did not start from the current version. */
  evidenceHeld: (n: number): string => `Files or links in it: ${n}`,
  evidenceRemoved: (n: number): string => `Files or links removed: ${n}`,
  notUploaded: (names: string): string => `Files that did not upload: ${names}`,
  linkTyped: (url: string): string => `Web address typed and not added: ${url}`,
  linkTypedName: (name: string): string => `Name typed for a link: ${name}`,
  empty: 'Nothing is chosen or typed in it.',
  failed: 'This browser holds an unsaved answer to this question, but this page is not showing it. Reload the page to try again.',
  /** For a stored value that is not a draft: reloading would not help. My account lists it, and its one button deletes them all. */
  unreadable: 'This browser holds an unsaved answer to this question, but this page cannot read it. My account lists it. There you can delete all your unsaved changes in this browser.',
});
