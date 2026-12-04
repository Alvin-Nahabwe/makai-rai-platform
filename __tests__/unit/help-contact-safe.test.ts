import { describe, expect, it } from 'vitest';
import { safeHelpEmail } from '@/lib/help/contact';
import { captureLogs } from '../helpers/logCapture';

describe('safeHelpEmail', () => {
  it('returns the address the reader gives', async () => {
    const { result, lines } = await captureLogs(async () => safeHelpEmail(() => 'help@makrai.org'));
    expect(result).toBe('help@makrai.org');
    expect(lines).toEqual([]);
  });

  it('returns null without logging when the address is not set yet', async () => {
    const { result, lines } = await captureLogs(async () => safeHelpEmail(() => null));
    expect(result).toBeNull();
    expect(lines).toEqual([]);
  });

  it('returns null and logs one line naming the problem when the file cannot be read', async () => {
    const { result, lines } = await captureLogs(async () =>
      safeHelpEmail(() => { throw new Error('data/help-contact.json: not valid JSON'); }),
    );
    expect(result).toBeNull();
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('HELP_CONTACT_UNREADABLE');
    expect(lines[0]).toContain('not valid JSON');
  });
});
