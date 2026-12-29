/**
 * The words of My account (`/account`). Its client files (`SignOutEverywhere`,
 * `PersonalExportAndDeletionForm`) are on that page only, so this module ships to no other page. The words of the slots the page
 * renders (`MyAcceptances`, `ReminderEmailsSetting`, `PreparingDownload`, `DraftsOnThisDevice`) are theirs, not these.
 */
export const ACCOUNT_COPY = Object.freeze({
  titles: Object.freeze({ myAccount: 'My account' }),
  page: Object.freeze({
    heading: 'My account',
    /** The h2 over name and email: it no longer repeats the h1. */
    detailsHeading: 'Name and email',
    name: 'Name',
    email: 'Email',
    passwordHeading: 'Password',
    changePassword: 'Change password',
    /** The h2 over Sign out everywhere. */
    devicesHeading: 'Signed-in devices',
  }),
});

/** Sign out everywhere. */
export const SIGN_OUT_EVERYWHERE_COPY = Object.freeze({
  button: 'Sign out everywhere',
  explains: 'Signs you out on every device, including this one.',
  /** The request did not reach the platform, or it refused: nothing ended. */
  notDone: 'We could not confirm that you were signed out everywhere. You may still be signed in on other devices. Try again.',
  /**
   * A 401: this browser's session had already ended and nothing says the others did. The row says "on this device", which
   * the vocabulary retires (unsaved-changes-draft); "in this browser" is the vocabulary's own word for where this browser's
   * session is, and the sentence this one replaces said "signed out of this browser".
   */
  signedOutHere: 'You are signed out in this browser. You may still be signed in on other devices. Sign in again, then select Sign out everywhere.',
});

/** My data and Delete my account. */
export const PERSONAL_DATA_COPY = Object.freeze({
  dataHeading: 'My data',
  /** The download link's words, and what it says while the file is prepared. */
  download: 'Download my data',
  preparing: 'Download requested.',
  /** Said before the link, so a person reads it before downloading. */
  downloadIntro: 'You can download a file with your data. It has your account details, your memberships, the legal texts you accepted, your reminder setting, and your browser and password reset records. For the organisations you belong to now, it also lists the invitations sent to you and the records that give you as their author, decider, owner or accepter. It does not include the text of those records. That text belongs to your institution.',
  deleteHeading: 'Delete my account',
  /**
   * The shown name is written by `lib/data/identity.ts` (`DELETED_USER_NAME`): "Deleted user", as the approved
   * legal texts say.
   */
  deleteConsequence: 'Your name and email are removed from your account. You are signed out everywhere and you leave every organisation. Records you entered stay with your organisations, shown as entered by "Deleted user". Your name stays in documents already issued and in text that names you, and your email stays in invitations sent to you. Some records stay, linked only to an account number, such as the legal texts you accepted. Logs and backups are deleted on their own schedule. This cannot be undone.',
  objectName: 'Your account',
  deleteAction: 'Delete my account',
  deleteTrigger: 'Delete my account...',
  /** The confirmation's password field: "Password" alone could read as choosing one. */
  passwordLabel: 'Your current password',
});

/** The typed-phrase field's label; the phrase itself stays in `lib/export/messages.ts`. */
export function phraseLabel(phrase: string): string {
  return `Type ${phrase} to confirm`;
}
