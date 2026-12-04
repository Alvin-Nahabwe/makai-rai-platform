import { describe, expect, it } from 'vitest';
import { reportMailto } from '@/lib/help/reportMailto';

const base = { email: 'help@makrai.org', subject: 'Problem report' };
const bodyOf = (link: string) => link.slice(link.indexOf('&body=') + '&body='.length);

describe('reportMailto', () => {
  it('builds the link from the address, subject and page address', () => {
    const url = 'https://makrai.org/orgs/acme/projects/p1';
    expect(reportMailto({ ...base, pageUrl: url })).toBe(
      'mailto:help@makrai.org?subject=Problem%20report&body=' + encodeURIComponent(url + '\r\n\r\n'),
    );
  });

  it('drops the query string and the fragment', () => {
    const url = 'https://makrai.org/orgs/acme/projects/p1';
    expect(reportMailto({ ...base, pageUrl: url + '?tab=2#x' })).toBe(reportMailto({ ...base, pageUrl: url }));
  });

  it('encodes a path with a space and non-ASCII letters, and nothing raw follows the question mark', () => {
    const url = 'https://makrai.org/orgs/acme/projects/Nnaŋŋa test';
    const link = reportMailto({ ...base, pageUrl: url });
    expect(decodeURIComponent(bodyOf(link))).toBe(url + '\r\n\r\n');
    const afterQuery = link.slice(link.indexOf('?') + 1);
    expect(afterQuery).not.toMatch(/[ #]/);
    expect(afterQuery.split('&')).toHaveLength(2);
  });

  it('writes a percent sign in the address as %25, so a mail program does not read it as an escape', () => {
    const link = reportMailto({ email: 'help%41@x.org', subject: 'Problem report', pageUrl: 'https://makrai.org/a' });
    const address = link.slice('mailto:'.length, link.indexOf('?'));
    expect(address).toBe('help%2541@x.org');
    expect(decodeURIComponent(address)).toBe('help%41@x.org');
  });
});
