import { describe, expect, it, vi } from 'vitest';
import { copyAddress } from '@/lib/help/copyAddress';

/** D-014: the Copy address press. The clipboard is passed in, so no browser is needed to see each way it can go. */

describe('copyAddress', () => {
  it('writes the address and answers copied when the clipboard accepts it', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    await expect(copyAddress('help@makrai.org', { writeText })).resolves.toBe('copied');
    expect(writeText).toHaveBeenCalledExactlyOnceWith('help@makrai.org');
  });

  it('answers failed when the clipboard refuses (permission denied)', async () => {
    const writeText = vi.fn().mockRejectedValue(new DOMException('denied', 'NotAllowedError'));
    await expect(copyAddress('help@makrai.org', { writeText })).resolves.toBe('failed');
  });

  it('answers failed when writeText throws before it returns a promise', async () => {
    const writeText = vi.fn(() => { throw new Error('no'); });
    await expect(copyAddress('help@makrai.org', { writeText })).resolves.toBe('failed');
  });

  it('answers failed when there is no clipboard (an insecure page, an old browser)', async () => {
    await expect(copyAddress('help@makrai.org', undefined)).resolves.toBe('failed');
  });
});
