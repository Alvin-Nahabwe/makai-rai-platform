/**
 * The words of the three project writers' outcomes: the refusal lines and the error summary of
 * lib/projects/writeRefusal.ts, and the words of Archive and Unarchive. Client importers:
 * components/project/ProjectForm.tsx (through writeRefusal.ts), ArchiveProjectControl.tsx and
 * UnarchiveProjectButton.tsx.
 */
export const PROJECT_WRITE_COPY = Object.freeze({
  forbidden: 'This change was refused. Copy anything you typed, then reload the page. If you still cannot make it, ask an Owner or Admin.',
  gone: 'This project is no longer here, or you no longer have access to it.',
  archivedForm: 'This project is archived. Nothing in it can be changed.',
  tryAgain: 'Something went wrong. Please try again.',
  /** The form's error summary: one problem, or n of them. */
  summary: (n: number) => (n === 1
    ? 'There is a problem with this project. What you typed is kept.'
    : `There are ${n} problems with this project. What you typed is kept.`),
  /** Archive on S-10: the trigger, the confirmation, the status lines and Retry. */
  archive: Object.freeze({
    trigger: 'Archive project',
    objectName: (project: string) => `Archive ${project}?`,
    consequence: 'Nothing in it can be changed until it is unarchived. No reminders are sent. Its issued documents stay stored and can still be downloaded.',
    action: 'Archive project',
    archiving: 'Archiving...',
    slow: 'Still archiving. The connection is slow.',
    archived: 'Archived. Nothing in this project can be changed until it is unarchived.',
    /** No reply in time, or no usable reply: the outcome is not known. Retry keeps the request id, which the route answers again. */
    lost: 'We did not get a clear reply, so it may already be archived. Select Retry. It will not archive twice.',
    failed: 'Not archived. Something went wrong. Please try again.',
    retry: 'Retry',
  }),
  /** Unarchive on S-32. */
  unarchive: Object.freeze({
    button: 'Unarchive',
    /** The button's accessible name, which names the project. */
    named: (project: string) => `Unarchive ${project}`,
    slow: 'Still unarchiving. The connection is slow.',
    /** No reply in time, or no usable reply: the outcome is not known. Retry keeps the request id, which the route answers again. */
    lost: 'We did not get a clear reply, so it may already be unarchived. Select Retry. It will not unarchive twice.',
    failed: 'Not unarchived. Something went wrong. Please try again.',
    retry: 'Retry',
    /** After a 204, or a 409 that means another person unarchived it first: said in the list's status line. */
    unarchived: (project: string) => `${project} is active again. Your team can change it.`,
  }),
});
