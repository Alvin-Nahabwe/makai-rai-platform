import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RATE_LIMITS } from '@/lib/rate-limit';
import { POST } from '@/app/api/client-error/route';
import * as route from '@/app/api/client-error/route';

/**
 * POST /api/client-error (D-430): public, same-origin, 2048 bytes at most, one APP_ERROR line on accept and
 * nothing at all on a reject.
 */

const URL_ = 'https://makrai.org/api/client-error';
let errorLog: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  errorLog = vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

function post(body: string, headers: Record<string, string> = {}): Request {
  return new Request(URL_, {
    method: 'POST',
    body,
    headers: { 'content-type': 'application/json', host: 'makrai.org', origin: 'https://makrai.org', ...headers },
  });
}

const valid = { kind: 'error', name: 'Error', path: '/orgs/acme/dashboard' };

describe('POST /api/client-error', () => {
  it('accepts a same-origin report with 204 and one line', async () => {
    const res = await POST(post(JSON.stringify(valid)) as never);
    expect(res.status).toBe(204);
    expect(errorLog).toHaveBeenCalledTimes(1);
    expect(errorLog).toHaveBeenCalledWith('APP_ERROR kind=client route=/orgs/:org/dashboard name=Error digest=none');
  });

  it('accepts a report with no Origin header', async () => {
    const req = new Request(URL_, { method: 'POST', body: JSON.stringify(valid), headers: { host: 'makrai.org' } });
    expect((await POST(req as never)).status).toBe(204);
  });

  it('accepts all three kinds and a digest', async () => {
    for (const kind of ['error', 'unhandledrejection', 'boundary']) {
      const res = await POST(post(JSON.stringify({ ...valid, kind, digest: 'abc-1' })) as never);
      expect(res.status).toBe(204);
    }
    expect(errorLog).toHaveBeenCalledTimes(3);
  });

  it('never prints the query, a token, or an address from a hostile path or name', async () => {
    const res = await POST(post(JSON.stringify({ kind: 'error', name: 'x@y.org', path: '/invitations/SECRET?e=a@b.org' })) as never);
    expect(res.status).toBe(204);
    const line = String(errorLog.mock.calls[0][0]);
    expect(line).toBe('APP_ERROR kind=client route=/invitations/[token] name=Unknown digest=none');
  });

  it.each([
    ['cross-origin', () => post(JSON.stringify(valid), { origin: 'https://evil.example' }), 403],
    ['Origin: null', () => post(JSON.stringify(valid), { origin: 'null' }), 403],
    ['a 3000-byte body', () => post(JSON.stringify({ ...valid, name: 'E'.repeat(3000) })), 413],
    ['a body of multi-byte characters over 2048 bytes', () => post('é'.repeat(1100)), 413],
    ['an unknown kind', () => post(JSON.stringify({ ...valid, kind: 'x' })), 400],
    ['invalid JSON', () => post('{not json'), 400],
    ['an empty body', () => post(''), 400],
    ['a JSON array', () => post('[]'), 400],
    ['null', () => post('null'), 400],
    ['a missing path', () => post(JSON.stringify({ kind: 'error', name: 'Error' })), 400],
    ['a non-string name', () => post(JSON.stringify({ ...valid, name: 5 })), 400],
    ['a non-string digest', () => post(JSON.stringify({ ...valid, digest: {} })), 400],
  ])('refuses %s and logs nothing', async (_label, make, status) => {
    const res = await POST(make() as never);
    expect(res.status).toBe(status);
    expect(errorLog).not.toHaveBeenCalled();
  });

  it('does not trust Content-Length: a lying small header with a big body is still refused', async () => {
    const big = JSON.stringify({ ...valid, name: 'E'.repeat(3000) });
    const res = await POST(post(big, { 'content-length': '10' }) as never);
    expect(res.status).toBe(413);
    expect(errorLog).not.toHaveBeenCalled();
  });

  it('exports POST only', () => {
    expect(Object.keys(route).filter((k) => ['GET', 'PUT', 'PATCH', 'DELETE', 'HEAD'].includes(k))).toEqual([]);
  });

  it('is limited to 20 a minute per address', () => {
    expect(RATE_LIMITS['POST:/api/client-error$']).toEqual({ window: 60_000, max: 20, keyBy: 'ip' });
  });
});
