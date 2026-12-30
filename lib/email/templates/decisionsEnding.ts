import type { EmailContent } from '../templates';
import { escapeHtml } from '../escape';
import { EMAIL_COPY } from '../copy';
import { formatDay } from '../../format/dates';
import type { CalendarDate } from '../../../types/record';

/**
 * To the owners and admins, 30 days before the last day of decisions about findings (FR-FND-05): the organisation, the project, how many end,
 * the day and one link. Nothing of a finding, a question or a person. Pure: `lib/reminders/job.ts` sends it.
 */
export type DecisionsEndingInput = { orgName: string; projectName: string; count: number; lastDay: CalendarDate; findingsUrl: string };

export function decisionsEndingEmail(i: DecisionsEndingInput): EmailContent {
  const C = EMAIL_COPY.ending;
  const day = formatDay(i.lastDay);
  const before = [(x: (s: string) => string) => C.intro(x(i.projectName), x(i.orgName), i.count, day), () => C.look(i.count)];
  return {
    // A name is typed by a person: the subject stays one line whatever it holds.
    subject: C.subject(i.projectName.replace(/\s+/g, ' '), i.count, day),
    text: [...before.map((p) => p((s) => s)), `${C.linkLead(i.count)}\n${i.findingsUrl}`, C.closing].join('\n\n'),
    html: [
      ...before.map((p) => `<p>${p(escapeHtml)}</p>`),
      `<p>${C.linkLead(i.count)}</p>`,
      `<p><a href="${escapeHtml(i.findingsUrl)}">${escapeHtml(i.findingsUrl)}</a></p>`,
      `<p>${C.closing}</p>`,
    ].join('\n'),
  };
}
