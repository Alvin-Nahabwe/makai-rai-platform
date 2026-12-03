import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CLIENT_ERROR_PATH } from '@/lib/observability/appError';
import { reportBoundaryError, reportClientError, resetClientErrorReports } from '@/lib/client/reportClientError';
import type { ReactElement, ReactNode } from 'react';
import { BoundaryErrorReport, listenForBrowserErrors } from '@/components/observability/ErrorReporter';
import ErrorPage from '@/app/error';

/**
 * D-430 Task 2: the browser reporter. vitest runs in the `node` environment with no DOM library, so the browser's
 * globals (`window`, `location`, `navigator`) are stubbed one by one; what a real browser does with the beacon is
 * driven by e2e/error-report.spec.ts.
 */

type BeaconCall = [url: string, body: Blob];
let beacons: BeaconCall[];
let sendBeacon: ReturnType<typeof vi.fn>;

function stubBrowser(over: { sendBeacon?: unknown; fetch?: unknown } = {}) {
  vi.stubGlobal('window', {});
  vi.stubGlobal('location', { pathname: '/orgs/acme/dashboard', search: '?email=a@b.test', hash: '#secret' });
  vi.stubGlobal('navigator', 'sendBeacon' in over ? { sendBeacon: over.sendBeacon } : { sendBeacon });
  if ('fetch' in over) vi.stubGlobal('fetch', over.fetch);
}

beforeEach(() => {
  beacons = [];
  sendBeacon = vi.fn((url: string, body: Blob) => {
    beacons.push([url, body]);
    return true;
  });
  stubBrowser();
  resetClientErrorReports();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const distinct = (n: number) => Array.from({ length: n }, (_, i) => Object.assign(new Error('x'), { name: `Err${i}` }));

describe('reportClientError', () => {
  it('sends one JSON beacon to the endpoint with kind, name and the path, and nothing else', async () => {
    reportClientError({ kind: 'error', error: new TypeError('cannot read secret@example.test') });

    expect(beacons).toHaveLength(1);
    const [url, body] = beacons[0];
    expect(url).toBe(CLIENT_ERROR_PATH);
    expect(body.type).toBe('application/json');
    expect(JSON.parse(await body.text())).toEqual({ kind: 'error', name: 'TypeError', path: '/orgs/acme/dashboard' });
  });

  it('never puts the message, the stack, the query or the fragment in the body', async () => {
    const error = new Error('token=abc123 for jane@example.test');
    reportClientError({ kind: 'unhandledrejection', error });

    const text = await beacons[0][1].text();
    expect(Object.keys(JSON.parse(text)).sort()).toEqual(['kind', 'name', 'path']);
    for (const leak of ['abc123', 'jane@example.test', 'message', 'stack', 'email=', 'secret', String(error.stack).split('\n')[1].trim()]) {
      expect(text, leak).not.toContain(leak);
    }
  });

  it('names a thrown value that is not an error Unknown, and survives an error whose name getter throws', async () => {
    const hostile = Object.create(Error.prototype, { name: { get: () => { throw new Error('getter'); } } });
    reportClientError({ kind: 'error', error: 'a thrown string' });
    reportClientError({ kind: 'unhandledrejection', error: hostile });

    expect(beacons.map(([, b]) => b)).toHaveLength(2);
    expect((await Promise.all(beacons.map(([, b]) => b.text()))).map((t) => JSON.parse(t).name)).toEqual(['Unknown', 'Unknown']);
  });

  it('sends the same error once, however often it is reported', () => {
    const error = new TypeError('boom');
    reportClientError({ kind: 'error', error });
    reportClientError({ kind: 'error', error });
    reportClientError({ kind: 'error', error: new TypeError('another message, same class') });

    expect(beacons).toHaveLength(1);
  });

  it('sends the same class again when the kind or the path differs', () => {
    const error = new TypeError('boom');
    reportClientError({ kind: 'error', error });
    reportClientError({ kind: 'unhandledrejection', error });
    reportClientError({ kind: 'boundary', error });
    vi.stubGlobal('location', { pathname: '/login' });
    reportClientError({ kind: 'error', error });

    expect(beacons).toHaveLength(4);
  });

  it('stops at 5 reports for one page load: seven distinct errors send five beacons', () => {
    for (const error of distinct(7)) reportClientError({ kind: 'error', error });

    expect(beacons).toHaveLength(5);
  });

  it('falls back to fetch with keepalive when there is no sendBeacon', async () => {
    const fetchSpy = vi.fn(() => Promise.resolve(new Response(null, { status: 204 })));
    stubBrowser({ sendBeacon: undefined, fetch: fetchSpy });

    reportClientError({ kind: 'error', error: new RangeError('x') });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(CLIENT_ERROR_PATH);
    expect(init.method).toBe('POST');
    expect(init.keepalive).toBe(true);
    expect(JSON.parse(await new Response(init.body).text())).toEqual({ kind: 'error', name: 'RangeError', path: '/orgs/acme/dashboard' });
  });

  it('falls back to fetch when the browser refuses to queue the beacon', () => {
    const refusing = vi.fn(() => false);
    const fetchSpy = vi.fn(() => Promise.resolve(new Response(null, { status: 204 })));
    stubBrowser({ sendBeacon: refusing, fetch: fetchSpy });

    reportClientError({ kind: 'error', error: new Error('x') });

    expect(refusing).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('falls back to fetch when sendBeacon throws, so the report is not lost', async () => {
    const throwing = vi.fn(() => {
      throw new Error('beacon');
    });
    const fetchSpy = vi.fn(() => Promise.resolve(new Response(null, { status: 204 })));
    stubBrowser({ sendBeacon: throwing, fetch: fetchSpy });

    expect(() => reportClientError({ kind: 'error', error: new RangeError('x') })).not.toThrow();

    expect(throwing).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(CLIENT_ERROR_PATH);
    expect(init.keepalive).toBe(true);
    expect(JSON.parse(await new Response(init.body).text())).toEqual({ kind: 'error', name: 'RangeError', path: '/orgs/acme/dashboard' });
  });

  it('sends nothing and throws nothing on the server, where there is no window', () => {
    vi.unstubAllGlobals();
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    expect(typeof window).toBe('undefined');

    expect(() => reportClientError({ kind: 'error', error: new Error('x') })).not.toThrow();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('does not throw when sendBeacon throws, nor when the fallback fetch throws or rejects', async () => {
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    try {
      stubBrowser({ sendBeacon: () => { throw new Error('beacon'); }, fetch: () => { throw new Error('fetch'); } });
      expect(() => reportClientError({ kind: 'error', error: new Error('a') })).not.toThrow();

      stubBrowser({ sendBeacon: undefined, fetch: () => Promise.reject(new Error('offline')) });
      expect(() => reportClientError({ kind: 'error', error: Object.assign(new Error('b'), { name: 'B' }) })).not.toThrow();
      await new Promise((resolve) => setTimeout(resolve, 10));
      expect(unhandled).not.toHaveBeenCalled();
    } finally {
      process.off('unhandledRejection', unhandled);
    }
  });
});

describe('listenForBrowserErrors (what ErrorReporter mounts)', () => {
  const event = (type: string, props: Record<string, unknown>) => Object.assign(new Event(type), props);

  it('reports a window error as kind error and an unhandled rejection as kind unhandledrejection', async () => {
    const target = new EventTarget();
    listenForBrowserErrors(target);

    target.dispatchEvent(event('error', { error: new TypeError('boom'), message: 'boom' }));
    target.dispatchEvent(event('unhandledrejection', { reason: new RangeError('later') }));

    const bodies = await Promise.all(beacons.map(([, b]) => b.text()));
    expect(bodies.map((t) => JSON.parse(t))).toEqual([
      { kind: 'error', name: 'TypeError', path: '/orgs/acme/dashboard' },
      { kind: 'unhandledrejection', name: 'RangeError', path: '/orgs/acme/dashboard' },
    ]);
  });

  it('drops a window error whose error is not an object (a cross-origin "Script error.", a ResizeObserver notice, a thrown string): it names nothing and would keep the check red', () => {
    const target = new EventTarget();
    listenForBrowserErrors(target);

    target.dispatchEvent(event('error', { error: null, message: 'Script error.' }));
    target.dispatchEvent(event('error', { error: undefined, message: 'ResizeObserver loop completed with undelivered notifications.' }));
    target.dispatchEvent(event('error', { error: 'a thrown string', message: 'Uncaught a thrown string' }));

    expect(beacons).toHaveLength(0);
  });

  it('still reports a rejection whose reason is not an error, as Unknown', async () => {
    const target = new EventTarget();
    listenForBrowserErrors(target);

    target.dispatchEvent(event('unhandledrejection', { reason: 'nope' }));

    const bodies = await Promise.all(beacons.map(([, b]) => b.text()));
    expect(bodies.map((t) => JSON.parse(t).name)).toEqual(['Unknown']);
  });

  it('stops listening when the returned function is called, as on unmount', () => {
    const target = new EventTarget();
    const stop = listenForBrowserErrors(target);
    stop();

    target.dispatchEvent(event('error', { error: new Error('after unmount') }));
    target.dispatchEvent(event('unhandledrejection', { reason: new Error('after unmount') }));

    expect(beacons).toHaveLength(0);
  });
});

describe('reportBoundaryError', () => {
  it('sends nothing for an error that carries a digest: the server already logged it (onRequestError)', () => {
    reportBoundaryError(Object.assign(new Error('x'), { digest: '66040270' }));
    reportBoundaryError(Object.assign(new Error('x'), { digest: 'has spaces <b>' }));

    expect(beacons).toHaveLength(0);
  });

  it('sends one report, with no digest, for a render error that happened only in the browser', async () => {
    reportBoundaryError(new TypeError('client only'));
    reportBoundaryError(new TypeError('client only'));
    reportBoundaryError('a string was thrown');
    reportBoundaryError({ message: 'x', digest: 42 });

    const bodies = (await Promise.all(beacons.map(([, b]) => b.text()))).map((t) => JSON.parse(t));
    expect(bodies).toEqual([
      { kind: 'boundary', name: 'TypeError', path: '/orgs/acme/dashboard' },
      { kind: 'boundary', name: 'Unknown', path: '/orgs/acme/dashboard' },
    ]);
  });

  it('survives an error whose digest getter throws, as a browser error without one', () => {
    const hostile = Object.create(Error.prototype, { digest: { get: () => { throw new Error('getter'); } } });

    expect(() => reportBoundaryError(hostile)).not.toThrow();
    expect(beacons).toHaveLength(1);
  });
});

describe('the error boundary page reports what it caught', () => {
  // Effects do not run under vitest's node environment, so this holds the wiring: the page hands the reporting
  // component the error itself, and the component decides (reportBoundaryError, above). (Called as a function, as
  // app/error's own unit tests do.)
  function findAll(node: ReactNode, type: unknown, found: ReactElement<Record<string, unknown>>[] = []) {
    if (node === null || typeof node !== 'object') return found;
    if (Array.isArray(node)) {
      node.forEach((n) => findAll(n, type, found));
      return found;
    }
    const el = node as ReactElement<{ children?: ReactNode } & Record<string, unknown>>;
    if (el.type === type) found.push(el);
    findAll(el.props?.children, type, found);
    return found;
  }

  it('renders one BoundaryErrorReport carrying the error and nothing else', () => {
    const error = Object.assign(new Error('x'), { digest: 'd1g3st_9' });
    const found = findAll(ErrorPage({ error, retry: () => {} }) as ReactElement, BoundaryErrorReport);

    expect(found).toHaveLength(1);
    expect(found[0].props).toEqual({ error });
  });
});
