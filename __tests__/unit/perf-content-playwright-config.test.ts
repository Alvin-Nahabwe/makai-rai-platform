import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync, statSync } from 'node:fs';
import { ICON_BYTES, ICON_FILE_BYTES } from '../../e2e/helpers/firstVisit';

/**
 * The Playwright config that measures the question pages of the real content through nginx (NFR-PERF-02), and the
 * site icon's weight, which that spec adds where the browser did not fetch it. Loaded as
 * __tests__/unit/nginx-playwright-config.test.ts loads its config: importing one starts no server.
 */
const saved = { ...process.env };
async function load(env: Record<string, string>) {
  process.env = { PATH: saved.PATH, ...env } as unknown as NodeJS.ProcessEnv;
  vi.resetModules();
  return (await import('../../playwright.perf-content.config')).default;
}
afterEach(() => {
  process.env = { ...saved };
  vi.resetModules();
});

const env = { CI: '1', E2E_PORT: '3104', E2E_NGINX_URL: 'https://127.0.0.1:8444' };

describe('playwright.perf-content.config.ts', () => {
  it('NFR-PERF-02: refuses to load without the local nginx address', async () => {
    await expect(load({ CI: '1', E2E_PORT: '3104' })).rejects.toThrow(/E2E_NGINX_URL must be https:\/\/127\.0\.0\.1:<8440\+K>/);
    await expect(load({ ...env, E2E_NGINX_URL: 'https://makrai.org' })).rejects.toThrow(/E2E_NGINX_URL/);
  });

  it('NFR-PERF-02: serves the real content: neither seam variable is given to the app, and an inherited one is refused', async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the webServer entries are read field by field
    const ws = (await load(env)).webServer as Array<Record<string, any>>;
    expect(ws.map((w) => w.name)).toEqual(['app', 'nginx']);
    expect(ws.every((w) => w.reuseExistingServer === false)).toBe(true);
    expect(ws[0].env).toEqual({ NEXTAUTH_URL: 'https://makrai.org', RESEND_API_KEY: '' });
    expect(ws[1]).toMatchObject({ command: 'scripts/nginx-test/up.sh 4', port: 8444, env: { E2E_PORT: '3104' } });
    // Playwright gives a server the runner's own environment too, so leaving a name out of `env` is not enough.
    await expect(load({ ...env, MAKRAI_CONTENT_ROOT: '/x' })).rejects.toThrow(/real content/);
    await expect(load({ ...env, MAKRAI_TEST_SEAMS: '1' })).rejects.toThrow(/real content/);
  });

  it('NFR-PERF-02: one project runs the one spec, with no retry, and the spec is told so by name', async () => {
    const c = await load(env);
    expect(c.projects).toHaveLength(1);
    expect(c.projects![0]).not.toHaveProperty('dependencies');
    expect('e2e/question-page-transfer.spec.ts').toMatch(c.projects![0].testMatch as RegExp);
    expect('e2e/first-visit-transfer.spec.ts').not.toMatch(c.projects![0].testMatch as RegExp);
    expect(c.retries).toBe(0);
    expect(process.env.E2E_PERF_CONTENT).toBe('1');
    expect(c.use).not.toHaveProperty('channel');
    expect((await load({ ...env, E2E_BROWSER_CHANNEL: 'chrome' })).use).toMatchObject({ channel: 'chrome' });
  });
});

describe('the CI step', () => {
  it('NFR-PERF-02: CI measures the real question pages once, on the shard that pulled nginx, and cannot pass on a retry', async () => {
    const { load: yaml } = await import('js-yaml');
    interface Step { name?: string; run?: string; if?: unknown; 'continue-on-error'?: unknown }
    const steps = (yaml(readFileSync('.github/workflows/ci.yml', 'utf8')) as { jobs: Record<string, { steps: Step[] }> }).jobs['test-e2e'].steps;
    const at = (name: string) => steps.findIndex((s) => s.name === name);
    const pull = at('Pull the nginx image the nginx-in-front run pins');
    const signIn = at('Run the sign-in specs with nginx in front');
    const measure = at('Measure the real question pages through nginx');
    expect(pull).toBeGreaterThan(0);
    expect(signIn).toBeGreaterThan(pull);
    expect(measure).toBeGreaterThan(signIn); // both use port 8440, so one runs after the other has stopped its nginx
    expect(steps[measure].run?.trim()).toBe('E2E_NGINX_URL=https://127.0.0.1:8440 npx playwright test -c playwright.perf-content.config.ts --fail-on-flaky-tests');
    expect(steps[measure].if).toBe(steps[pull].if);
    expect(steps[measure]).not.toHaveProperty('continue-on-error');
  });
});

describe('the site icon', () => {
  it('NFR-PERF-02: the file has the size the added weight was measured with', () => {
    expect(statSync('public/favicon.png').size).toBe(ICON_FILE_BYTES);
    expect(ICON_BYTES).toBeGreaterThan(ICON_FILE_BYTES);
  });
});
