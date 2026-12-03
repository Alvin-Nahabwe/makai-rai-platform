import { test, expect, type Browser, type Page, type Request } from '@playwright/test';
import { SIGN_IN_COPY } from '../lib/auth/copy';
import { closeOpenedContexts } from './helpers/contexts';
import { startServerLogCapture } from './helpers/logs';

// Every context a test opened is closed after it (helpers/contexts.ts says why).
test.afterEach(closeOpenedContexts);

/**
 * D-430 Task 2: the browser reporter. A signed-out visitor on /login, at 1280 px, has a script throw. The page must send
 * one request to POST /api/client-error, from a real browser, answered 204 by the endpoint's same-origin check; the body
 * must hold the error's class name and the path and never its message; and a page that throws without end must stop at
 * five requests (the cap that keeps one browser from flooding the endpoint).
 *
 * The requests pass through `page.route` untouched, so the server prints its APP_ERROR line for each one.
 */

type Seen = { requests: Request[]; statuses: number[]; pageErrors: number };

/** Opens /login in its own context (its own address, so the endpoint's 20-a-minute limit is shared with no other spec). */
async function openLogin(browser: Browser, address: string, query = ''): Promise<{ page: Page; seen: Seen }> {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, extraHTTPHeaders: { 'x-forwarded-for': address } });
  const page = await context.newPage();
  const seen: Seen = { requests: [], statuses: [], pageErrors: 0 };
  await page.route('**/api/client-error', async (route) => {
    seen.requests.push(route.request());
    await route.continue();
  });
  page.on('response', (response) => {
    if (new URL(response.url()).pathname === '/api/client-error') seen.statuses.push(response.status());
  });
  page.on('pageerror', () => {
    seen.pageErrors += 1;
  });
  await page.goto(`/login${query}`);
  // The sign-in button is disabled until React has hydrated, which is also when the reporter's listeners are added.
  await expect(page.getByRole('button', { name: SIGN_IN_COPY.submit })).toBeEnabled();
  return { page, seen };
}

test.describe('Browser error reporting', () => {
  test('a script error sends one request holding the error name and the path, never the message, and the endpoint answers 204', async ({ browser }) => {
    const { page, seen } = await openLogin(browser, '10.53.0.1', '?probe=query-4417#fragment-4417');
    const log = startServerLogCapture();

    // A name no other test or spec uses, so the log check below finds this test's line and no other (the server log is
    // shared by every worker).
    await page.evaluate(() => {
      setTimeout(() => {
        const error = new Error('message-4417 for someone@example.test');
        error.name = 'ProbeError4417';
        throw error;
      });
    });

    await expect.poll(() => seen.requests.length).toBe(1);
    await expect.poll(() => seen.statuses).toEqual([204]);

    const request = seen.requests[0];
    expect(request.method()).toBe('POST');
    expect(new URL(request.url()).pathname).toBe('/api/client-error');
    const body = request.postData() ?? '';
    expect(JSON.parse(body)).toEqual({ kind: 'error', name: 'ProbeError4417', path: '/login' });
    for (const leak of ['message-4417', 'someone@example.test', 'query-4417', 'fragment-4417', 'stack']) expect(body, leak).not.toContain(leak);

    // What the server printed for it: one client line, with the path and class and none of the text.
    await expect
      .poll(async () => (await log.stop()).filter((l) => l.includes('name=ProbeError4417')))
      .toEqual(['APP_ERROR kind=client route=/login name=ProbeError4417 digest=none']);
  });

  test('an unhandled promise rejection is reported as kind unhandledrejection', async ({ browser }) => {
    const { page, seen } = await openLogin(browser, '10.53.0.2');

    await page.evaluate(() => {
      void Promise.reject(new TypeError('rejection-4417'));
    });

    await expect.poll(() => seen.requests.length).toBe(1);
    const body = seen.requests[0].postData() ?? '';
    expect(JSON.parse(body)).toEqual({ kind: 'unhandledrejection', name: 'TypeError', path: '/login' });
    expect(body).not.toContain('rejection-4417');
    await expect.poll(() => seen.statuses).toEqual([204]);
  });

  test('a page that keeps throwing distinct errors sends no more than five requests', async ({ browser }) => {
    const { page, seen } = await openLogin(browser, '10.53.0.3');

    await page.evaluate(() => {
      for (let i = 0; i < 6; i += 1) {
        setTimeout(() => {
          const error = new Error('flood');
          error.name = `Flood${i}`;
          throw error;
        });
      }
    });

    // All six threw, and five of them reached the endpoint.
    await expect.poll(() => seen.pageErrors).toBe(6);
    await expect.poll(() => seen.requests.length).toBe(5);
    // A request is issued in the same task as the throw, so a sixth would be here already; the pause is only for the network.
    await page.waitForTimeout(500);
    expect(seen.requests).toHaveLength(5);
    await expect.poll(() => seen.statuses).toEqual([204, 204, 204, 204, 204]);
  });
});
