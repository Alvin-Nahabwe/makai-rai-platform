import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { sendFailure } from '@/lib/email/failure';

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

  await expect(sendEmail({ to: 'a@example.org', from: 'b@example.org', subject: 's', html: '<p>h</p>', text: 't' })).rejects.toSatisfy((e) => sendFailure(e) === 'no_answer');
  expect(limit).toHaveBeenCalledWith(10_000);
});

it('a refusal by the provider is a failure to send, not a missing answer', async () => {
  vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ name: 'invalid_from_address', message: 'refused', statusCode: 422 }), { status: 422, headers: { 'content-type': 'application/json' } }));
  const { sendEmail } = await import('../../lib/email/send');
  await expect(sendEmail({ to: 'a@example.org', from: 'b@example.org', subject: 's', html: '<p>h</p>', text: 't' })).rejects.toSatisfy((e) => sendFailure(e) === 'send_failed' && /invalid_from_address/.test(String(e)));
});
