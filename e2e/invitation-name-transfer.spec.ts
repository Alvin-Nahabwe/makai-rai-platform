import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { test, expect, request as pwRequest } from '@playwright/test';
import { testDb } from '../__tests__/helpers/db';
import { buildOrg } from '../__tests__/helpers/recordFixture';
import { abortIfPendingBackground } from './helpers/pendingLinks';
import { closeOpenedContexts } from './helpers/contexts';
import { prefetchSplit } from './helpers/prefetchSplit';

// Every context a test opened is closed after it (helpers/contexts.ts says why).
test.afterEach(closeOpenedContexts);

/**
 * NFR-PERF-02 (SRS line 3195): every public page transfers at most 220 KB on a first visit, 220000 bytes. S-04, the
 * invitation page, shows the inviter's name in Overpass (app/(public)/invitations/[token]/page.tsx). Ugandan
 * and other African names are written with latin-ext letters such as U+014B (Luganda's eng); one such letter would
 * fetch the whole latin-ext file (46,080 B for Overpass; 60,048 B for the Source Sans 3 it replaced, which put the page at
 * 264 KB). The letters names commonly carry sit in a small
 * face of their own (app/fonts/overpass-latin-ext-common.woff2, scripts/fonts/subset.sh), and this spec measures
 * the page with such a name.
 *
 * The count is every byte the browser received for the page itself from navigation to `networkidle` in a fresh context,
 * as e2e/first-visit-transfer.spec.ts counts it: CDP `Network.loadingFinished` `encodedDataLength` for a request that
 * finished. Responses for pages prefetched in the background are not part of it (NFR-PERF-02's clause, the owner's
 * decision of 27 Nov 2026, "Exclude prefetches, back to 300 KB (Recommended)"): a request the Next.js router sends with
 * its `next-router-prefetch` header is left out and reported beside the count (`prefetch_bytes_not_counted`), by the
 * split both specs share (e2e/helpers/prefetchSplit.ts); a redirect's own response is counted as that spec counts it.
 * A Link prefetch can also end aborted (`net::ERR_ABORTED`): on CI's Chrome Headless Shell every prefetch of S-04's
 * links did (run 41948739222), on a local Chrome none did. Such a request gets no
 * `loadingFinished`, so the bytes it did receive are counted from its `responseReceived` header bytes and
 * `dataReceived` chunks (which sum to the `loadingFinished` figure, to within 5 B, for the prefetches that finish).
 * An abandoned prefetch is not a failure of the page; any other failed request is, because its bytes may be missing
 * from the count. A background request to a link whose page is not built yet is aborted by the spec
 * (e2e/helpers/pendingLinks.ts), as every networkidle spec does. Meaningful only on the production build (CI=1 serves
 * `next start`).
 */

/**
 * Whether a failed request is a Link prefetch the browser aborted: `net::ERR_ABORTED`, and either the router's own
 * `next-router-prefetch` header (Next 16.4.2 sets it on every prefetch, node_modules/next/dist/client/components/
 * segment-cache/cache.js) or the `_rsc` query every router request carries.
 */
function isAbandonedPrefetch(url: string, headers: Record<string, string>, errorText: string | undefined): boolean {
  if (errorText !== 'net::ERR_ABORTED') return false;
  return headers['next-router-prefetch'] !== undefined || new URL(url).searchParams.has('_rsc');
}

/** S-04's limit with an inviter name: owner's ruling of 15 Nov 2026 15:35 (box: "Raise the limit ~4 KB"): 224,000 B. */
const S04_BUDGET = 224_000;
/**
 * The stylesheets S-04's first visit receives, exactly. The kit's sheets reach S-04 through styles entries
 * (components/ui/<part>Styles.ts; the lints __tests__/lint/kit-styles-entries.test.ts and
 * __tests__/lint/invitation-kit-sheets.test.ts read the source). That an entry's sheets are served as one file is
 * measured, not derived (components/ui/formStyles.ts), so the built page is checked here: the next/font sheet with
 * Icon.css, globals.css, Button.css with Dialog.css, the four form sheets in one file, and the gate frame's public sheet
 * (components/layout/gate.css, drawn by GatePublicFrame: owner's R6 and the 15 Nov 15:35 ruling). An exact figure, so a join
 * that forms by chance is noticed as well as a split; and by content, so a split and a join at once are noticed too.
 */
const S04_STYLESHEETS = 5;
/**
 * The sheets that must share one built file, each found by a class its own rules open with: a built file is minified,
 * so a rule starts at a line's start (each source sheet begins a line) or after a `}`. Each class below opens a rule in its own sheet only (checked
 * against the built files when this was written).
 */
const SHARED_FILES: ReadonlyArray<{ entry: string; sheets: Record<string, string> }> = [
  { entry: 'components/ui/formStyles.ts', sheets: { 'TextInput.css': 'ui-field', 'StatusRegion.css': 'ui-status', 'Checkbox.css': 'ui-checkbox', 'ErrorSummary.css': 'ui-error-summary' } },
  { entry: 'components/ui/buttonStyles.ts', sheets: { 'Button.css': 'ui-button', 'Dialog.css': 'ui-dialog' } },
];
const WHERE_TO_LOOK = 'The files are .next/static/chunks/<name>; a sheet is found in them by grepping the class its rules open with '
  + "(grep -lE '(^|})\\.ui-field\\{' .next/static/chunks/*.css); the entries are components/ui/*Styles.ts; the import rules "
  + 'are __tests__/lint/kit-styles-entries.test.ts.';
/**
 * Inviter names in three orthographies whose letters sit in the common latin-ext face: Luganda (U+014B), Kikuyu
 * (U+0169, U+0129) and Hausa (U+018A, U+0181). The sign-in rate limit keys on the client address
 * (e2e/fixtures/auth.setup.ts), so each sign-in gets its own.
 */
const CASES = [
  { language: 'Luganda', inviter: 'Ssekandi Nnaŋŋa', letters: 'U+014B', clientIp: '10.66.0.1' },
  { language: 'Kikuyu', inviter: 'Mũthoni Gĩtau', letters: 'U+0169 U+0129', clientIp: '10.66.0.2' },
  { language: 'Hausa', inviter: 'Ɗanjuma Ɓello', letters: 'U+018A U+0181', clientIp: '10.66.0.3' },
] as const;

test.afterAll(async () => {
  await testDb.$disconnect();
});

for (const { language, inviter, letters, clientIp } of CASES) test(`NFR-PERF-02: S-04 with a ${language} inviter name (${letters}) transfers at most 224 KB on first visit, fetching the small latin-ext face only`, async ({ browser }) => {
  test.setTimeout(120_000);
  const baseURL = test.info().project.use.baseURL!;
  const fx = await buildOrg({ label: `name-transfer-${language.toLowerCase()}` });
  await testDb.user.update({ where: { id: fx.members.owner.userId }, data: { name: inviter } });

  // Sign the owner in on the form and create the invitation over route 25, the only place the raw token appears.
  const signIn = await browser.newContext({ baseURL, extraHTTPHeaders: { 'x-forwarded-for': clientIp } });
  let token: string;
  try {
    const page = await signIn.newPage();
    await page.goto('/login');
    await page.getByLabel('Email').fill(fx.members.owner.email);
    await page.getByLabel('Password').fill(fx.members.owner.password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.waitForURL((u) => /^\/(orgs\/[^/]+\/dashboard)?$/.test(u.pathname), { timeout: 15_000 });
    const api = await pwRequest.newContext({ baseURL, storageState: await signIn.storageState() });
    try {
      const res = await api.post(`/api/v1/orgs/${fx.org.slug}/members`, {
        data: { requestId: randomUUID(), email: `name-transfer-${language.toLowerCase()}-${Date.now()}@fixture.test`, role: 'viewer', showLink: true },
      });
      expect(res.status(), await res.text()).toBe(201);
      const { acceptUrl } = (await res.json()) as { acceptUrl: string };
      const found = /^\/invitations\/([^/]+)$/.exec(new URL(acceptUrl, baseURL).pathname);
      expect(found, 'acceptUrl is /invitations/<token>').not.toBeNull();
      token = found![1];
    } finally {
      await api.dispose();
    }
  } finally {
    await signIn.close();
  }

  // The first visit, in a fresh context with an empty cache.
  const context = await browser.newContext({ baseURL });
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
    /** Bytes received so far by each request that has not finished: response headers, then each body chunk. */
    const received = new Map<string, number>();
    /** The count, with the router's prefetch requests counted apart (e2e/helpers/prefetchSplit.ts). */
    const split = prefetchSplit();
    cdp.on('Network.requestWillBeSent', (e) => {
      urls.set(e.requestId, e.request.url);
      // A redirect's own response is reported here, and loadingFinished then covers only the final hop.
      if (e.redirectResponse) split.add(e.requestId, e.redirectResponse.encodedDataLength);
      split.sent(e.requestId, e.request.url, e.request.headers);
    });
    /** Every stylesheet response of the visit: URL to request id (a stylesheet fetched twice counts once). */
    const stylesheets = new Map<string, string>();
    cdp.on('Network.responseReceived', (e) => {
      received.set(e.requestId, (received.get(e.requestId) ?? 0) + e.response.encodedDataLength);
      if (e.type === 'Stylesheet') stylesheets.set(e.response.url, e.requestId);
    });
    cdp.on('Network.dataReceived', (e) => { received.set(e.requestId, (received.get(e.requestId) ?? 0) + e.encodedDataLength); });
    cdp.on('Network.loadingFinished', (e) => { split.add(e.requestId, e.encodedDataLength); received.delete(e.requestId); });
    // A request that ends without finishing still transferred what it received before it ended.
    cdp.on('Network.loadingFailed', (e) => { split.add(e.requestId, received.get(e.requestId) ?? 0); received.delete(e.requestId); });
    const failed: string[] = [];
    const abandonedPrefetches: string[] = [];
    page.on('requestfailed', (r) => {
      const errorText = r.failure()?.errorText;
      if (aborted.has(r.url())) return;
      if (isAbandonedPrefetch(r.url(), r.headers(), errorText)) abandonedPrefetches.push(r.url());
      else failed.push(`${r.url()} ${errorText ?? ''}`);
    });
    const path = `/invitations/${token}`;
    const res = await page.goto(path, { waitUntil: 'networkidle' });
    expect(res?.status(), 'the invitation page answered').toBe(200);
    expect(new URL(page.url()).pathname, 'landed on S-04').toBe(path);
    await expect(page.getByText(inviter)).toBeVisible();
    expect(failed, 'requests that failed').toEqual([]);
    // The visit's bytes, taken before the stylesheets' bodies are read back below.
    const measured = split.total();
    const prefetchBytes = split.prefetchBytes();
    const prefetches = split.prefetches();
    expect(split.unproven(), 'requests left out that are not provably the router\'s prefetches').toEqual([]);
    const fonts = [...urls.values()].filter((u) => u.endsWith('.woff2')).map((u) => u.split('/').pop()!);
    const nameOf = (u: string) => new URL(u).pathname.split('/').pop()!;
    const sheets = [...stylesheets.keys()].map(nameOf).sort();
    console.log(`route=/invitations/[token] inviter=${language} bytes=${measured} budget=${S04_BUDGET} abandoned_prefetches=${abandonedPrefetches.length} fonts=${fonts.join(',')} stylesheets=${sheets.length}:${sheets.join(',')}`
      + ` prefetches=${prefetches} prefetch_bytes_not_counted=${prefetchBytes}`);
    // The bodies come from the browser's memory (CDP Network.getResponseBody): no request is made.
    const bodies = new Map<string, string>();
    for (const [url, requestId] of stylesheets) {
      const { body, base64Encoded } = await cdp.send('Network.getResponseBody', { requestId });
      bodies.set(nameOf(url), base64Encoded ? Buffer.from(body, 'base64').toString('utf8') : body);
    }
    for (const { entry, sheets: markers } of SHARED_FILES) {
      const holders = Object.fromEntries(Object.entries(markers).map(([sheet, cls]) => [sheet,
        [...bodies].filter(([, css]) => new RegExp(String.raw`(?:^|\})\.${cls}\{`, 'm').test(css)).map(([name]) => name)]));
      const files = new Set(Object.values(holders).flat());
      expect(files.size === 1 && Object.values(holders).every((h) => h.length === 1), `the sheets of ${entry} must arrive in `
        + `one stylesheet of S-04; found ${JSON.stringify(holders)}. ${WHERE_TO_LOOK}`).toBe(true);
    }
    expect(sheets, `S-04 received ${sheets.length} stylesheets, not ${S04_STYLESHEETS}: a kit stylesheet was split, a new one `
      + `was added, or two files joined. ${WHERE_TO_LOOK}`).toHaveLength(S04_STYLESHEETS);
    // The name's letters come from the small face; the large remainder face is not fetched.
    expect(fonts.some((f) => f.startsWith('overpass_latin_ext_common'))).toBe(true);
    expect(fonts.some((f) => f.startsWith('overpass_latin_ext_rest'))).toBe(false);
    expect(measured, `first-visit bytes of S-04 with a ${language} inviter name`).toBeLessThanOrEqual(S04_BUDGET);
  } finally {
    await context.close();
  }
});

test('(harness) NFR-PERF-02: only a prefetch the browser aborted is set aside; any other failure is a failure', () => {
  // Every address comes from the configured base URL (__tests__/lint/e2e-no-literal-port.test.ts).
  const at = (pathAndQuery: string) => new URL(pathAndQuery, test.info().project.use.baseURL!).href;
  const prefetch = { 'next-router-prefetch': '1', rsc: '1' };
  // The case CI saw (run 41948739222): Next's Link prefetches, aborted.
  expect(isAbandonedPrefetch(at('/about?_rsc=hdgmOKhmcHuha3Zk'), prefetch, 'net::ERR_ABORTED')).toBe(true);
  expect(isAbandonedPrefetch(at('/login?_rsc=AA3'), {}, 'net::ERR_ABORTED')).toBe(true);
  // A prefetch that failed some other way, a page asset that was aborted, and the document itself are failures.
  expect(isAbandonedPrefetch(at('/about?_rsc=x'), prefetch, 'net::ERR_CONNECTION_REFUSED')).toBe(false);
  expect(isAbandonedPrefetch(at('/_next/static/chunks/a.js'), {}, 'net::ERR_ABORTED')).toBe(false);
  expect(isAbandonedPrefetch(at('/invitations/abc'), {}, 'net::ERR_ABORTED')).toBe(false);
  expect(isAbandonedPrefetch(at('/_next/static/media/x.woff2'), {}, undefined)).toBe(false);
});
