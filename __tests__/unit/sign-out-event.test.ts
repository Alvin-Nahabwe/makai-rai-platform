import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { signOutEvent } from '@/lib/auth/callbacks';
import { captureLogs } from '../helpers/logCapture';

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

it('is the sign-out event of the application\'s sign-in library', () => {
  expect(readFileSync('lib/auth.ts', 'utf8')).toContain('events: { signOut: signOutEvent }');
});
