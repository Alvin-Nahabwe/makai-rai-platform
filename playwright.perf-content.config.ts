import { defineConfig } from '@playwright/test';
import { e2eBaseURL, e2ePort } from './e2e/helpers/port';

/**
 * NFR-PERF-02 on the content people get: e2e/question-page-transfer.spec.ts measures the first visit of every question
 * of the running version, through the production nginx configuration. playwright.perf-nginx.config.ts measures the
 * fixture's questions, whose texts are shorter than the real ones, so a page can pass there and be over here.
 *
 *   npm run build
 *   CI=1 E2E_NGINX_URL=https://127.0.0.1:<8440+K> npx playwright test -c playwright.perf-content.config.ts
 *
 * The browser, the app and nginx are set up as in playwright.perf-nginx.config.ts, which says why, with one difference:
 * the app is given no content seam, so it serves data/content, whose versions the migrations publish. Playwright starts
 * a server with the runner's own environment too, so a seam variable left in the shell is refused here.
 */
const port = e2ePort(process.env); // unset outside CI throws
const nginxUrl = process.env.E2E_NGINX_URL ?? '';
const m = /^https:\/\/127\.0\.0\.1:(\d{4,5})$/.exec(nginxUrl);
if (!m || Number(m[1]) < 8440) throw new Error('E2E_NGINX_URL must be https://127.0.0.1:<8440+K> (scripts/nginx-test/up.sh)');
if (process.env.MAKRAI_TEST_SEAMS || process.env.MAKRAI_CONTENT_ROOT) {
  throw new Error('this config measures the real content: unset MAKRAI_TEST_SEAMS and MAKRAI_CONTENT_ROOT');
}
const nginxPort = Number(m[1]);
const channel = process.env.E2E_BROWSER_CHANNEL ? { channel: process.env.E2E_BROWSER_CHANNEL } : {};
// playwright.config.ts collects every spec of e2e/ and serves the fixture content, so the spec skips unless this is set.
process.env.E2E_PERF_CONTENT = '1';

export default defineConfig({
  testDir: './e2e', workers: 1, retries: 0, reporter: [['list']],
  projects: [{ name: 'perf-content', testMatch: /question-page-transfer\.spec\.ts$/ }],
  use: {
    baseURL: 'https://makrai.org',
    ignoreHTTPSErrors: true, // up.sh's self-signed certificate
    launchOptions: { args: [`--host-resolver-rules=MAP makrai.org:443 127.0.0.1:${nginxPort}`] },
    ...channel,
  },
  webServer: [
    { name: 'app', url: e2eBaseURL(process.env), reuseExistingServer: false,
      command: `sh -c 'mkdir -p test-results && exec npm run start -- -p ${port} > test-results/server.log 2>&1'`,
      env: { NEXTAUTH_URL: 'https://makrai.org', RESEND_API_KEY: '' } },
    { name: 'nginx', command: `scripts/nginx-test/up.sh ${nginxPort - 8440}`, port: nginxPort, reuseExistingServer: false, // a TCP accept, not a url
      timeout: 120_000, gracefulShutdown: { signal: 'SIGTERM', timeout: 15_000 }, env: { E2E_PORT: port } },
  ],
});
