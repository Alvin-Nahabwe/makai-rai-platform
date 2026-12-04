import { describe, expect, it } from 'vitest';
import {
  CLIENT_ERROR_PATH,
  clientErrorLine,
  maskClientPath,
  serverErrorLine,
} from '@/lib/observability/appError';

/**
 * D-430: the APP_ERROR line. It names the kind, the route and the error's class, and never an
 * error message, a stack, an address, an id, an organisation slug, a token or a query string.
 */

function withDigest(err: Error, digest: string): Error {
  return Object.assign(err, { digest });
}

describe('serverErrorLine', () => {
  it('writes the exact line, and neither the message nor an address', () => {
    const err = withDigest(new TypeError('secret a@b.org'), '123');
    const line = serverErrorLine(err, { routePath: '/orgs/[slug]/dashboard', routeType: 'render' });
    expect(line).toBe('APP_ERROR kind=server route=/orgs/[slug]/dashboard type=render digest=none name=TypeError');
    expect(line).not.toContain('secret');
    expect(line).not.toContain('@');
  });

  it('never carries the digest, even a well-formed one: it is the support reference the error page shows (NFR-OBS-05)', () => {
    const err = withDigest(new Error('x'), '66040270');
    expect(serverErrorLine(err, { routePath: '/x', routeType: 'render' })).not.toContain('66040270');
    expect(serverErrorLine(err, { routePath: '/x', routeType: 'render' })).toBe('APP_ERROR kind=server route=/x type=render digest=none name=Error');
  });

  it('names a value that is not an Error Unknown, with no digest', () => {
    expect(serverErrorLine('boom', { routePath: '/x', routeType: 'route' })).toBe(
      'APP_ERROR kind=server route=/x type=route digest=none name=Unknown',
    );
    expect(serverErrorLine(null, {})).toContain('digest=none name=Unknown');
  });

  it('turns a routeType outside the four into unknown', () => {
    expect(serverErrorLine(new Error('x'), { routePath: '/x', routeType: 'weird' })).toContain('type=unknown');
    expect(serverErrorLine(new Error('x'), {})).toContain('type=unknown');
  });

  it.each(['proxy', 'action', 'route', 'render'])('keeps routeType %s', (t) => {
    expect(serverErrorLine(new Error('x'), { routePath: '/x', routeType: t })).toContain(`type=${t} `);
  });

  it('keeps only path characters in routePath and cuts it at 200', () => {
    const line = serverErrorLine(new Error('x'), { routePath: '/a b\n/c@d.org?q=1' + 'z'.repeat(400), routeType: 'route' });
    const route = /route=(\S*) type=/.exec(line)?.[1] ?? '';
    expect(route).toMatch(/^[A-Za-z0-9/_[\].-]*$/);
    expect(route.length).toBeLessThanOrEqual(200);
    expect(line.split('\n')).toHaveLength(1);
  });

  it('turns a name of the wrong shape into Unknown', () => {
    const e = withDigest(Object.assign(new Error('m'), { name: 'has space@x.org' }), 'has space');
    expect(serverErrorLine(e, { routePath: '/x', routeType: 'route' })).toBe(
      'APP_ERROR kind=server route=/x type=route digest=none name=Unknown',
    );
  });

  it('does not throw when the value throws on read', () => {
    const hostile = new Proxy({}, { get() { throw new Error('no'); } });
    expect(() => serverErrorLine(hostile, { routePath: '/x', routeType: 'route' })).not.toThrow();
  });
});

describe('clientErrorLine', () => {
  it('writes the exact line', () => {
    expect(clientErrorLine({ name: 'Error', path: '/orgs/:org/dashboard' })).toBe(
      'APP_ERROR kind=client route=/orgs/:org/dashboard name=Error digest=none',
    );
  });

  it('always prints digest=none: a client line is an unauthenticated report, so a digest on it is whatever the sender chose', () => {
    // An old client, or a forged request, may still hand one over. It is read by nothing and printed nowhere.
    const input: { name: string; path: string } = Object.assign({ name: 'RangeError', path: '/a' }, { digest: 'd-1_x' });
    const line = clientErrorLine(input);
    expect(line).toBe('APP_ERROR kind=client route=/a name=RangeError digest=none');
    expect(line).not.toContain('d-1_x');
  });

  it('sanitises the name and masks the path again', () => {
    const line = clientErrorLine({ name: 'a b@c.org', path: '/invitations/tok123?x=1' });
    expect(line).toBe('APP_ERROR kind=client route=/invitations/[token] name=Unknown digest=none');
  });
});

describe('maskClientPath', () => {
  const uuid = '3f2b8c1e-9d4a-4b7e-8f21-0a1b2c3d4e5f';
  it.each([
    [`/orgs/acme-1/projects/${uuid}/stages/pre/questions/Q-PP-01?x=1#f`, '/orgs/:org/projects/:id/stages/pre/questions/Q-PP-01'],
    ['/invitations/abc.def', '/invitations/[token]'],
    ['/api/v1/invitations/abc.def/register', '/api/v1/invitations/[token]/register'],
    ['/a/b@c.org', '/a/:x'],
    ['/a/b%40c.org', '/a/:x'],
    ['foo', '/:x'],
    ['', '/:x'],
    ['/orgs/Acme%20Ltd/dashboard', '/orgs/:org/dashboard'],
    [`/x/${uuid.toUpperCase()}`, '/x/:id'],
    ['/a/' + 'b'.repeat(41), '/a/:x'],
  ])('%s -> %s', (input, expected) => {
    expect(maskClientPath(input)).toBe(expected);
  });

  it('cuts a 500-character path at 200', () => {
    const out = maskClientPath('/' + 'a/'.repeat(250));
    expect(out.length).toBeLessThanOrEqual(200);
    expect(out.startsWith('/a/a/')).toBe(true);
  });

  it('exports the endpoint path', () => {
    expect(CLIENT_ERROR_PATH).toBe('/api/client-error');
  });
});
