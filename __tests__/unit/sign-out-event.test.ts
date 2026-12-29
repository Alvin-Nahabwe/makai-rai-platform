import { Auth, skipCSRFCheck, type AuthConfig } from '@auth/core';
import { encode } from '@auth/core/jwt';
import { expect, it, vi } from 'vitest';
import { requireAuthSecret } from '@/lib/auth/secret';
import { signOutEvent } from '@/lib/auth/callbacks';
import { captureLogs } from '../helpers/logCapture';

/**
 * `next-auth` loads only inside Next. It hands the application's settings to `@auth/core`, which the last test calls itself:
 * that package comes with `next-auth` and package.json does not name it.
 */
const settings = vi.hoisted((): { of?: () => AuthConfig } => ({}));
vi.mock('next-auth', () => ({ default: (of: () => AuthConfig) => { settings.of = of; return { handlers: {}, auth: vi.fn(), signIn: vi.fn(), signOut: vi.fn() }; } }));

it('writes one AUTH_LOGOUT line with the user id and nothing else from the token', async () => {
  const token = { id: 'user_1', email: 'person@example.org', name: 'A Person', sessionEpoch: 3, sessionIssuedAt: 1 };
  const { lines } = await captureLogs(() => signOutEvent({ token }));
  expect(lines).toHaveLength(1);
  const { timestamp, ...line } = JSON.parse(lines[0]) as Record<string, unknown>;
  expect(typeof timestamp).toBe('string');
  expect(line).toEqual({ level: 'info', event: 'AUTH_LOGOUT', userId: 'user_1' });
});

it.each([[{ token: null }], [{ token: {} }], [{ token: { id: '' } }], [{ session: undefined }]])('writes nothing when nobody is named: %j', async (message) => {
  const { lines } = await captureLogs(() => signOutEvent(message as never));
  expect(lines).toEqual([]);
});

it('is written once when the sign-in library handles a sign-out with the application\'s own settings', async () => {
  await import('@/lib/auth');
  const config = settings.of!();
  const cookie = 'authjs.session-token';
  const token = await encode({ token: { id: 'user_1', email: 'person@example.org' }, secret: requireAuthSecret(), salt: cookie });
  const signOut = new Request('http://localhost/api/auth/signout', {
    method: 'POST', body: '', headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: `${cookie}=${token}` },
  });
  const { result, lines } = await captureLogs(() => Auth(signOut, { ...config, basePath: '/api/auth', trustHost: true, skipCSRFCheck }));
  expect(result.status).toBe(302);
  expect(lines.map((l) => (JSON.parse(l) as { event: string; userId?: string })).filter((l) => l.event === 'AUTH_LOGOUT')).toEqual([expect.objectContaining({ userId: 'user_1' })]);
});
