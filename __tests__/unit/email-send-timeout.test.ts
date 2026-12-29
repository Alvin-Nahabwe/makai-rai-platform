import { afterEach, beforeEach, expect, it, vi } from 'vitest';

/** The real library with a fetch that never answers, so the test fails if the library stops passing the signal on. */
beforeEach(() => vi.stubEnv('RESEND_API_KEY', 're_test_key_1234567890'));
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it('gives the mail provider ten seconds, then fails, even when it never answers', async () => {
  const real = AbortSignal.timeout.bind(AbortSignal);
  const limit = vi.spyOn(AbortSignal, 'timeout').mockImplementation(() => real(20));
  vi.stubGlobal('fetch', (_url: string, o: { signal?: AbortSignal }) => new Promise((_resolve, reject) => {
    o.signal?.addEventListener('abort', () => reject(o.signal?.reason));
  }));
  const { sendEmail } = await import('../../lib/email/send');

  await expect(sendEmail({ to: 'a@example.org', from: 'b@example.org', subject: 's', html: '<p>h</p>', text: 't' })).rejects.toThrow(/application_error/);
  expect(limit).toHaveBeenCalledWith(10_000);
});
