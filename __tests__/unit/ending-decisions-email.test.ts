import { describe, expect, it } from 'vitest';
import { decisionsEndingEmail } from '@/lib/email/templates/decisionsEnding';
import { lintText } from '../lint/helpers/vocabulary-scan';

/** The mail before the last day of decisions about findings (FR-FND-05): the project, how many, the day and a link; nothing that was typed about a finding. */
const IN = { orgName: 'Makerere CAI Lab', projectName: 'Triage model', count: 2, lastDay: '2027-01-30', findingsUrl: 'https://makrai.org/orgs/makerere-cai/projects/p1/findings' };

describe('the mail before a last day', () => {
  it('says how many decisions end, in which project and on which day, what to do, where, and why the reader gets it', () => {
    const e = decisionsEndingEmail(IN);
    expect(e.subject).toBe('2 decisions about findings end on 30 Jan 2027 in Triage model');
    expect(e.text).toBe([
      'In the project Triage model of Makerere CAI Lab, 30 Jan 2027 is the last day of 2 decisions about findings. After that day they stop counting.',
      'Look at each one before then: deal with the finding, or decide again.',
      "Open the findings of the project to see them:\nhttps://makrai.org/orgs/makerere-cai/projects/p1/findings",
      'You get this email because you are an Owner or an Admin of this organisation. You can turn these emails off in My account.',
    ].join('\n\n'));
  });
  it('speaks of one decision as one', () => {
    const e = decisionsEndingEmail({ ...IN, count: 1 });
    expect(e.subject).toBe('1 decision about a finding ends on 30 Jan 2027 in Triage model');
    expect(e.text).toContain('is the last day of 1 decision about a finding. After that day it stops counting.');
    expect(e.text).toContain('Look at it before then: deal with the finding, or decide again.');
    expect(e.text).toContain("Open the findings of the project to see it:");
  });
  it('says the same in both parts, with names that hold signs of the markup escaped in the second', () => {
    const names = { orgName: 'Lab & <Co>', projectName: '<b>X</b>' };
    const { text, html } = decisionsEndingEmail({ ...IN, ...names });
    expect(html).toContain('In the project &lt;b&gt;X&lt;/b&gt; of Lab &amp; &lt;Co&gt;, 30 Jan 2027');
    expect(html).not.toContain('<b>');
    const plain = html.replace(/<[^>]+>/g, '').replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&#39;', "'").replaceAll('&amp;', '&');
    expect(plain.split('\n')).toEqual(text.split(/\n+/));
  });
  it('keeps a name on its line, whatever it holds', () => {
    const e = decisionsEndingEmail({ ...IN, projectName: 'A\r\nBcc: x', orgName: 'Lab\n\nhttps://example.org/' });
    expect(e.subject).toBe('2 decisions about findings end on 30 Jan 2027 in A Bcc: x');
    expect(e.text.split('\n')[0]).toMatch(/^In the project A Bcc: x of Lab https:\/\/example\.org\/, 30 Jan 2027 is/);
    expect(e.html).toContain('In the project A Bcc: x of Lab https://example.org/, 30 Jan 2027');
  });
  it('uses no retired word, and leaves the link alone on its line', () => {
    const { text } = decisionsEndingEmail(IN);
    expect(lintText('email', text)).toEqual([]);
    expect(text.split('\n').filter((l) => l.includes('https://'))).toEqual([IN.findingsUrl]);
  });
});
