/**
 * The words of the emails the platform sends to people.
 * Server code only: no client file may import this module. It imports nothing, so a template file passes in
 * what varies: the organisation, the role with its article (`roleWithArticle(role)` in `lib/org/copy.ts`), a date
 * written by `formatDay`. A raw role value is never written into an email.
 *
 * Every sentence here holds none of the characters `HTML` escapes, so the same sentence is the text part's and the
 * HTML part's. What varies is escaped, or wrapped in `<strong>`, by the template before it arrives. A text part is
 * paragraphs separated by one empty line; a link stands alone on its own line under the sentence that ends with a colon.
 * (`signInAlert.ts` goes to the operator and has no words here.)
 */
export const EMAIL_COPY = Object.freeze({
  /** E-01, the invitation. `organisation` and `roleSentence` are bold in the HTML part. */
  invitation: Object.freeze({
    subject: (organisation: string): string => `You are invited to ${organisation} on the MAK-AI RAI Platform`,
    intro: (organisation: string, roleSentence: string): string =>
      `You are invited to join ${organisation} on the MAK-AI RAI Platform. Research teams use the platform to record decisions about their AI systems. You will join as ${roleSentence}.`,
    linkLead: 'To accept, open this link:',
    closing: (date: string): string =>
      `The link works once. It stops working on ${date}. If you did not expect this email, you can ignore it.`,
  }),
  /** E-06, an account was created from an invitation. */
  accountCreated: Object.freeze({
    subject: 'An account was created for you on the MAK-AI RAI Platform',
    intro: (organisation: string, date: string): string =>
      `An account for this email address was created on the MAK-AI RAI Platform on ${date}. It is a member of ${organisation}. If you did not create it, reset the password now:`,
    closing: (organisation: string): string => `Then tell an Owner of ${organisation}. If there is none you can tell, contact MAK-AI through Help and contact on the platform.`,
    /** Over the sign-in link, the email's last line. */
    later: 'To open the platform later:',
  }),
  /** E-03, the reset link. */
  passwordReset: Object.freeze({
    subject: 'Reset your MAK-AI RAI Platform password',
    linkLead: 'To set a new password, open this link:',
    closing:
      'The link works once. It stops working after 30 minutes. If you did not ask for this, ignore this email. Your password will not change.',
  }),
  /** E-02, the password was changed. */
  passwordChanged: Object.freeze({
    subject: 'Your MAK-AI RAI Platform password was changed',
    intro: (date: string, time: string): string =>
      `The password for your MAK-AI RAI Platform account was changed on ${date} at ${time} UTC. If you did not change it, reset your password now:`,
    closing: 'Then tell an Owner of your organisation. If there is none you can tell, contact MAK-AI through Help and contact on the platform.',
  }),
  /** E-04 and E-05, the mitigation reminders (subjects keep today's words). */
  reminder: Object.freeze({
    dueSubject: (organisation: string): string => `A mitigation has reached its due date in ${organisation}`,
    overdueSubject: (organisation: string): string => `A mitigation is overdue in ${organisation}`,
    dueIntro: (organisation: string, date: string): string =>
      `A mitigation assigned to you in ${organisation} reached its due date on ${date}.`,
    overdueIntro: (organisation: string, date: string): string =>
      `A mitigation assigned to you in ${organisation} was due on ${date}.`,
    linkLead: 'Open Home to see it:',
    closing:
      'You get this email because this mitigation is assigned to you. You can turn these emails off in My account.',
  }),
  /** To the owners and admins, 30 days before the last day of decisions about findings. */
  ending: Object.freeze({
    subject: (project: string, n: number, day: string): string =>
      `${n === 1 ? '1 decision ends' : `${n} decisions end`} on ${day}: ${project}`,
    intro: (project: string, organisation: string, n: number, day: string): string =>
      `In the project ${project} of ${organisation}, ${day} is the last day of ${n === 1 ? '1 decision' : `${n} decisions`} on your list of findings: a risk that was accepted, an exception, or a decision not to examine something. After that day, what ${n === 1 ? 'it is' : 'they are'} about can be open again.`,
    look: 'Before then, finish the work and answer the question again where there is one, or record a new decision. An exception can go on only if the body that granted it extends it.',
    linkLead: (n: number): string => `Open the findings of the project to see ${n === 1 ? 'it' : 'them'}:`,
    closing: 'You get this email because you are an Owner or an Admin of this organisation. You can turn it off in My account. That also turns off the reminders about mitigations assigned to you.',
  }),
});
