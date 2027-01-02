import type { Browser, Page } from '@playwright/test';
import { expect } from './loopbackOnly';
import { abortIfPendingBackground } from './pendingLinks';
import { isRouterPrefetch, prefetchSplit } from './prefetchSplit';

/**
 * One first visit, measured. e2e/first-visit-transfer.spec.ts says what is counted and why; it and
 * e2e/question-page-transfer.spec.ts measure and check through this file, so their figures compare.
 */

/** The site icon's address, the size of its file, and what it adds to a first visit through nginx, headers included. */
export const ICON_PATH = '/favicon.png';
export const ICON_FILE_BYTES = 851;
export const ICON_BYTES = 1_384;

export type Measured = {
  landed: string; status: number; protocol: string; total: number; sizes: number; bodies: number; failed: string[];
  abandonedPrefetches: number; fonts: string[]; redirectHops: number;
  /** Bytes of the router's prefetch requests, left out of `total`; how many there were; any that were not router fetches. */
  prefetchBytes: number; prefetches: number; prefetchesUnproven: string[];
  /** The bytes of `total` by the path of the file they came from. */
  parts: Record<string, number>;
  /**
   * Whether the browser fetched the site icon. A person's browser does; Playwright's own build does not, so a limit
   * meant for a person's visit adds `ICON_BYTES` when this is false.
   */
  iconFetched: boolean;
};

/**
 * Whether a failed request is a Link prefetch the browser aborted: `net::ERR_ABORTED`, and either the router's own
 * `next-router-prefetch` header or the `_rsc` query every router request carries. The same rule as
 * e2e/invitation-name-transfer.spec.ts; a spec file cannot be imported without running its tests.
 */
function isAbandonedPrefetch(url: string, headers: Record<string, string>, errorText: string | undefined): boolean {
  if (errorText !== 'net::ERR_ABORTED') return false;
  return headers['next-router-prefetch'] !== undefined || new URL(url).searchParams.has('_rsc');
}

/**
 * Opens `path` in a fresh context and counts every byte it received for the page itself until the network was idle; the
 * router's prefetch requests are counted apart (`prefetchBytes`, e2e/helpers/prefetchSplit.ts). A request that failed,
 * other than a pending-link request this function aborted or a prefetch the browser abandoned, is returned in `failed`.
 * `viewport`: the window, where the page fetches code or pictures when they come near it; without one, the browser's own.
 */
export async function measure(browser: Browser, baseURL: string, path: string, storageState?: string,
  check?: (page: Page) => Promise<void>, viewport?: { width: number; height: number }): Promise<Measured> {
  const context = await browser.newContext({ baseURL, ignoreHTTPSErrors: true, storageState, ...(viewport !== undefined && { viewport }) });
  try {
    const aborted = new Set<string>();
    await context.route('**/*', async (route) => {
      if (await abortIfPendingBackground(route)) aborted.add(route.request().url());
      else await route.fallback();
    });
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await cdp.send('Network.enable');
    const urls = new Map<string, string>();
    let protocol = 'unknown';
    /** Bytes received so far by each request that has not finished: response headers, then each body chunk. */
    const received = new Map<string, number>();
    /** The count, with the router's prefetch requests counted apart. */
    const split = prefetchSplit();
    const parts: Record<string, number> = {};
    const count = (requestId: string, url: string | undefined, bytes: number): void => {
      split.add(requestId, bytes);
      if (split.isPrefetch(requestId)) return;
      const file = url === undefined ? 'unknown' : new URL(url).pathname;
      parts[file] = (parts[file] ?? 0) + bytes;
    };
    let redirectHops = 0;
    cdp.on('Network.requestWillBeSent', (e) => {
      urls.set(e.requestId, e.request.url);
      // A redirect's own response is reported here, and loadingFinished then covers only the final hop.
      if (e.redirectResponse) {
        count(e.requestId, e.redirectResponse.url, e.redirectResponse.encodedDataLength);
        if (!split.isPrefetch(e.requestId)) redirectHops++;
      }
      split.sent(e.requestId, e.request.url, e.request.headers);
    });
    cdp.on('Network.responseReceived', (e) => {
      received.set(e.requestId, (received.get(e.requestId) ?? 0) + e.response.encodedDataLength);
      if (e.type === 'Document') protocol = e.response.protocol ?? 'unknown';   // the last document: a redirect's target, where there is one
    });
    cdp.on('Network.dataReceived', (e) => { received.set(e.requestId, (received.get(e.requestId) ?? 0) + e.encodedDataLength); });
    cdp.on('Network.loadingFinished', (e) => { count(e.requestId, urls.get(e.requestId), e.encodedDataLength); received.delete(e.requestId); });
    // A request that ends without finishing still transferred what it received before it ended.
    cdp.on('Network.loadingFailed', (e) => { count(e.requestId, urls.get(e.requestId), received.get(e.requestId) ?? 0); received.delete(e.requestId); });
    const sizes: Promise<{ body: number; headers: number }>[] = [];
    page.on('requestfinished', (r) => {
      if (isRouterPrefetch(r.headers())) return;   // counted apart, as above
      sizes.push(r.sizes().then((s) => ({ body: s.responseBodySize, headers: s.responseHeadersSize })));
    });
    const failed: string[] = [];
    let abandonedPrefetches = 0;
    page.on('requestfailed', (r) => {
      const errorText = r.failure()?.errorText;
      if (aborted.has(r.url())) return;
      if (isAbandonedPrefetch(r.url(), r.headers(), errorText)) abandonedPrefetches++;
      else failed.push(`${r.url()} ${errorText ?? ''}`);
    });
    const res = await page.goto(path, { waitUntil: 'networkidle' });
    if (!res) throw new Error(`${path}: the navigation returned no response`);
    const landed = new URL(page.url()).pathname;
    if (check) await check(page);
    const each = await Promise.all(sizes);
    const bodies = each.reduce((a, b) => a + b.body, 0);
    const fonts = [...urls.values()].filter((u) => u.endsWith('.woff2')).map((u) => u.split('/').pop()!);
    return { landed, status: res.status(), protocol, total: split.total(), sizes: bodies + each.reduce((a, b) => a + b.headers, 0),
      bodies, failed, abandonedPrefetches, fonts, redirectHops, prefetchBytes: split.prefetchBytes(), prefetches: split.prefetches(),
      prefetchesUnproven: split.unproven(), parts, iconFetched: (parts[ICON_PATH] ?? 0) > 0 };
  } finally {
    await context.close();
  }
}

/** The checks every measurement passes before its bytes are compared: the page asked for, rendered, with nothing failed. */
export function expectRendered(m: Measured, path: string, expected: string, shown: string, throughNginx: boolean): void {
  expect(m.landed, `${shown}: landed on the measured page, not /login`).toBe(expected);
  expect(m.status, `${shown}: the document status (a not-found or error page renders at the same address)`).toBe(200);
  expect(m.failed, `${shown}: requests that failed`).toEqual([]);
  expect(m.total, `${shown}: CDP counted bytes`).toBeGreaterThan(0);
  expect(m.total, `${shown}: CDP counted at least the bodies Playwright saw`).toBeGreaterThanOrEqual(m.bodies);
  expect(Object.values(m.parts).reduce((a, b) => a + b, 0), `${shown}: the bytes by file add up to the count`).toBe(m.total);
  expect(m.prefetchesUnproven, `${shown}: requests left out that are not provably the router's prefetches`).toEqual([]);
  // The nginx run measures what production serves, which is HTTP/2 (default.conf, `http2 on`).
  if (throughNginx) expect(m.protocol, `${shown}: the protocol through nginx`).toBe('h2');
}
