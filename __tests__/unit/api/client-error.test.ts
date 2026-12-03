import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RATE_LIMITS } from '@/lib/rate-limit';
import { POST } from '@/app/api/client-error/route';
import * as route from '@/app/api/client-error/route';

/**
 * POST /api/client-error (D-430): public, same-origin, 2048 bytes at most, one APP_ERROR line on accept and
 * nothing at all on a reject. The line goes out on `console.info` (stdout, journal priority info), so the
 * `-p err` checks of runbook 8.4 and 9.2 and the rotation check never see a browser report; the route never
 * writes on `console.error`, `warn` or `log`.
 */

const URL_ = 'https://makrai.org/api/client-error';
let infoLog: ReturnType<typeof vi.spyOn>;
let otherLogs: Record<'error' | 'warn' | 'log', ReturnType<typeof vi.spyOn>>;

/** Nothing but `info` was written, by anything: a reject (and an accept) must not leak on another channel. */
function expectNoOtherOutput(): void {
  for (const [channel, spy] of Object.entries(otherLogs)) expect(spy, `console.${channel}`).not.toHaveBeenCalled();
}

beforeEach(() => {
  infoLog = vi.spyOn(console, 'info').mockImplementation(() => {});
  otherLogs = {
    error: vi.spyOn(console, 'error').mockImplementation(() => {}),
    warn: vi.spyOn(console, 'warn').mockImplementation(() => {}),
    log: vi.spyOn(console, 'log').mockImplementation(() => {}),
  };
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function post(body: string, headers: Record<string, string> = {}): Request {
  return new Request(URL_, {
    method: 'POST',
    body,
    headers: { 'content-type': 'application/json', host: 'makrai.org', origin: 'https://makrai.org', ...headers },
  });
}

const valid = { kind: 'error', name: 'Error', path: '/orgs/acme/dashboard' };

describe('POST /api/client-error', () => {
  it('accepts a same-origin report with 204 and one line, on console.info only', async () => {
    const res = await POST(post(JSON.stringify(valid)) as never);
    expect(res.status).toBe(204);
    expect(infoLog).toHaveBeenCalledTimes(1);
    expect(infoLog).toHaveBeenCalledWith('APP_ERROR kind=client route=/orgs/:org/dashboard name=Error digest=none');
    expectNoOtherOutput();
  });

  it('accepts a report with no Origin header', async () => {
    const req = new Request(URL_, { method: 'POST', body: JSON.stringify(valid), headers: { host: 'makrai.org' } });
    expect((await POST(req as never)).status).toBe(204);
  });

  it('accepts all three kinds', async () => {
    for (const kind of ['error', 'unhandledrejection', 'boundary']) {
      const res = await POST(post(JSON.stringify({ ...valid, kind })) as never);
      expect(res.status).toBe(204);
    }
    expect(infoLog).toHaveBeenCalledTimes(3);
  });

  it('accepts a digest from an old client but never prints it: a client line is always digest=none', async () => {
    // 66040270 is what a person sees on an error page; a forged request could carry it into a second line (NFR-OBS-05).
    const res = await POST(post(JSON.stringify({ ...valid, digest: '66040270' })) as never);
    expect(res.status).toBe(204);
    expect(infoLog).toHaveBeenCalledTimes(1);
    const line = String(infoLog.mock.calls[0][0]);
    expect(line).toBe('APP_ERROR kind=client route=/orgs/:org/dashboard name=Error digest=none');
    expect(line).not.toContain('66040270');
  });

  it('never prints the query, a token, or an address from a hostile path or name', async () => {
    const res = await POST(post(JSON.stringify({ kind: 'error', name: 'x@y.org', path: '/invitations/SECRET?e=a@b.org' })) as never);
    expect(res.status).toBe(204);
    const line = String(infoLog.mock.calls[0][0]);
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
    expect(infoLog).not.toHaveBeenCalled();
    expectNoOtherOutput();
  });

  it('does not trust Content-Length: a lying small header with a big body is still refused', async () => {
    const big = JSON.stringify({ ...valid, name: 'E'.repeat(3000) });
    const res = await POST(post(big, { 'content-length': '10' }) as never);
    expect(res.status).toBe(413);
    expect(infoLog).not.toHaveBeenCalled();
    expectNoOtherOutput();
  });

  it('exports POST only', () => {
    expect(Object.keys(route).filter((k) => ['GET', 'PUT', 'PATCH', 'DELETE', 'HEAD'].includes(k))).toEqual([]);
  });

  it('is limited to 20 a minute per address', () => {
    expect(RATE_LIMITS['POST:/api/client-error$']).toEqual({ window: 60_000, max: 20, keyBy: 'ip' });
  });
});

describe('POST /api/client-error: the total ceiling', () => {
  // The per-address limit (proxy.ts, above) holds for one address. Many addresses are many budgets, so the route also
  // keeps one count per process: at most 120 printed lines in any 60-second window, then 204 and nothing printed.
  // Each test loads its own copy of the route, so the count starts at zero.
  async function freshPost(): Promise<(req: Request) => Promise<Response>> {
    vi.resetModules();
    const mod = await import('@/app/api/client-error/route');
    return mod.POST as unknown as (req: Request) => Promise<Response>;
  }

  it('prints 120 lines in a window, then answers 204 and prints nothing', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-03T12:00:00Z'));
    const fresh = await freshPost();
    for (let i = 0; i < 120; i++) expect((await fresh(post(JSON.stringify(valid)))).status).toBe(204);
    expect(infoLog).toHaveBeenCalledTimes(120);

    for (let i = 0; i < 5; i++) expect((await fresh(post(JSON.stringify(valid)))).status).toBe(204);
    expect(infoLog).toHaveBeenCalledTimes(120);
    expectNoOtherOutput();
  });

  it('prints again once the 60-second window has passed', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-03T12:00:00Z'));
    const fresh = await freshPost();
    for (let i = 0; i < 125; i++) await fresh(post(JSON.stringify(valid)));
    expect(infoLog).toHaveBeenCalledTimes(120);

    vi.setSystemTime(new Date('2026-12-03T12:00:59Z'));
    await fresh(post(JSON.stringify(valid)));
    expect(infoLog, 'still inside the window').toHaveBeenCalledTimes(120);

    vi.setSystemTime(new Date('2026-12-03T12:01:00Z'));
    await fresh(post(JSON.stringify(valid)));
    expect(infoLog).toHaveBeenCalledTimes(121);
  });

  it('does not spend the budget on a refused request', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-03T12:00:00Z'));
    const fresh = await freshPost();
    for (let i = 0; i < 300; i++) await fresh(post('{not json'));
    for (let i = 0; i < 120; i++) await fresh(post(JSON.stringify(valid)));
    expect(infoLog).toHaveBeenCalledTimes(120);
  });
});
