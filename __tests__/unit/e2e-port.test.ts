import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { outageContainer } from '../../e2e/helpers/outage';
import { e2ePort, e2eBaseURL } from '../../e2e/helpers/port';

/**
 * `NodeJS.ProcessEnv` requires `NODE_ENV` under this project's types, so a
 * partial environment needs the assertion to type-check (`npm run typecheck`
 * and `next build` both include the test files).
 */
const asEnv = (env: Record<string, string>) => env as NodeJS.ProcessEnv;

/**
 * A Playwright run must never attach to another builder's server. The first
 * two tests pin the helper; the `describe` below pins the property itself,
 * which is about `playwright.config.ts` as it loads: a helper that throws
 * proves nothing if the config never calls it.
 */

it('NFR-MNT-03 (harness): an unset E2E_PORT outside CI throws', () => {
  expect(() => e2ePort(asEnv({}))).toThrow(/E2E_PORT/);
});

it('NFR-MNT-03 (harness): a set but malformed E2E_PORT says so, without repeating the value, and the unset case keeps its own message', () => {
  // The unset message ("must be set") is false for a set value, and the value goes into a `sh -c` line, so it is never echoed.
  const malformed: Array<Record<string, string>> = [{ E2E_PORT: '31x' }, { CI: 'true', E2E_PORT: '3104; id' }, { E2E_PORT: '$(id)' }, { CI: 'true', E2E_PORT: '123456' }];
  for (const env of malformed) {
    expect(() => e2ePort(asEnv(env)), JSON.stringify(env)).toThrow(/E2E_PORT must be 2 to 5 digits/);
    let message = '';
    try {
      e2ePort(asEnv(env));
    } catch (e) {
      message = (e as Error).message;
    }
    expect(message).not.toContain(env.E2E_PORT);
    expect(message).not.toMatch(/must be set/);
  }
  expect(() => e2ePort(asEnv({}))).toThrow(/E2E_PORT must be set/);
  expect(() => e2ePort(asEnv({ E2E_PORT: '' }))).toThrow(/E2E_PORT must be set/);
});

it('NFR-MNT-03 (harness): CI keeps port 3000, a slot uses its own', () => {
  expect(e2eBaseURL(asEnv({ CI: 'true' }))).toBe('http://localhost:3000');
  expect(e2eBaseURL(asEnv({ E2E_PORT: '3104' }))).toBe('http://localhost:3104');
  expect(() => e2ePort(asEnv({ E2E_PORT: '31x' }))).toThrow(/E2E_PORT/);
  // The port is interpolated into a `sh -c` command line (playwright.config.ts),
  // so anything but 2 to 5 digits must be refused, shell metacharacters and
  // trailing newlines included, and a bad value must not fall back to 3000 in CI.
  for (const bad of ['3104; id', '3104 ', ' 3104', '3104\n', '$(id)', '3', '123456', '']) {
    expect(() => e2ePort(asEnv({ E2E_PORT: bad })), JSON.stringify(bad)).toThrow(/E2E_PORT/);
  }
  expect(() => e2ePort(asEnv({ CI: 'true', E2E_PORT: '31x' }))).toThrow(/E2E_PORT/);
  // An empty value counts as unset: it is what `E2E_PORT=` in an env file gives.
  expect(e2ePort(asEnv({ CI: 'true', E2E_PORT: '' }))).toBe('3000');
  expect(e2ePort(asEnv({ CI: 'true', E2E_PORT: '3104' }))).toBe('3104');
});

it('NFR-AVL-04 (harness): the outage spec skips without a container outside CI, and in CI an empty one fails the run instead of skipping', () => {
  // Outside CI the variable is optional: the spec is skipped, with its reason printed.
  expect(outageContainer(asEnv({}))).toBeNull();
  expect(outageContainer(asEnv({ E2E_DB_CONTAINER: '' }))).toBeNull();
  expect(outageContainer(asEnv({ E2E_DB_CONTAINER: 'v060-pg-b5' }))).toBe('v060-pg-b5');
  // In CI the step's `docker ps` filter matching no container leaves the variable empty; a skip there would be a green run that tested nothing.
  const emptyInCi: Array<Record<string, string>> = [{ CI: 'true' }, { CI: 'true', E2E_DB_CONTAINER: '' }, { CI: '1', E2E_DB_CONTAINER: '' }];
  for (const env of emptyInCi)
    expect(() => outageContainer(asEnv(env)), JSON.stringify(env)).toThrow(/E2E_DB_CONTAINER is empty in CI: the docker ps filter matched no Postgres container/);
  expect(outageContainer(asEnv({ CI: 'true', E2E_DB_CONTAINER: '4f2c1a9b7d3e' }))).toBe('4f2c1a9b7d3e');
  // The name goes to the docker CLI as an argument: never an option, a path or a second word.
  for (const bad of ['-f', '--help', 'a b', 'a;b', '$(id)', '../x', 'a\nb', 'two\nlines'])
    expect(() => outageContainer(asEnv({ E2E_DB_CONTAINER: bad })), JSON.stringify(bad)).toThrow(/not a container name or id/);
  // The spec uses it at load, in place of the old skip on an empty string.
  const spec = readFileSync('e2e/db-outage.spec.ts', 'utf8');
  expect(spec).toContain('outageContainer(process.env)');
  expect(spec).not.toMatch(/E2E_DB_CONTAINER \?\? ''/);
});

it('NFR-AVL-04 (harness): the outage spec starts the database again after every test, and no navigation in it can wait for ever', () => {
  const spec = readFileSync('e2e/db-outage.spec.ts', 'utf8');
  // An afterEach that runs `docker start` (idempotent) and waits until the database accepts connections, so a test that timed out
  // or failed anywhere never leaves the slot's database stopped.
  const hook = /test\.afterEach\(async \(\) => \{([\s\S]*?)\n\}\);/.exec(spec)?.[1] ?? '';
  expect(hook, 'the spec has an afterEach').not.toBe('');
  expect(hook).toContain("docker('start', CONTAINER)");
  expect(hook).toContain('waitUntilAccepting()');
  // Every page.goto has its own 60 second limit instead of the test's 240.
  const gotos = spec.match(/page\.goto\([^)]*\)/g) ?? [];
  expect(gotos.length).toBeGreaterThanOrEqual(3);
  for (const call of gotos) expect(call, call).toMatch(/\{ timeout: 60_000 \}\)$/);
});

describe('playwright.config.ts as it loads', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  async function loadConfig(env: Record<string, string | undefined>) {
    for (const key of ['CI', 'E2E_PORT', 'E2E_BROWSER_CHANNEL']) {
      vi.stubEnv(key, env[key]);
    }
    vi.resetModules();
    return (await import('../../playwright.config')).default;
  }

  it('NFR-MNT-03 (harness): the config throws at load when E2E_PORT is unset outside CI', async () => {
    await expect(loadConfig({})).rejects.toThrow(/E2E_PORT must be set/);
  });

  it('NFR-MNT-03 NFR-PRIV-03 (harness): a slot run uses its own port, writes this server\'s log only and takes the channel once', async () => {
    const config = await loadConfig({ E2E_PORT: '3104', E2E_BROWSER_CHANNEL: 'chrome' });
    expect(config.use?.baseURL).toBe('http://localhost:3104');
    const server = config.webServer as { command: string; url: string; reuseExistingServer: boolean };
    expect(server.url).toBe('http://localhost:3104');
    // Never reuse a server that is already listening: a taken port must fail
    // loudly, or a run could test another server.
    expect(server.reuseExistingServer).toBe(false);
    // `mkdir -p`: Playwright removes test-results/ before it starts the web
    // server (node_modules/playwright/lib/runner/index.js, createGlobalSetupTasks
    // lists the output-dir removal first), so without it the redirect fails with
    // "cannot create test-results/server.log: Directory nonexistent" and the run
    // aborts. Seen live on the first run of e2e/auth.spec.ts.
    // One `>`, not `>>`: the file holds this server's lines and no earlier run's.
    expect(server.command).toBe("sh -c 'mkdir -p test-results && exec npm run dev -- -p 3104 > test-results/server.log 2>&1'");
    expect(server.command).not.toContain('>>');
    // The channel is in the top-level `use` once; every project, `content` and `outage` included, takes it from there.
    expect(config.use?.channel).toBe('chrome');
    const chromium = config.projects?.find((p) => p.name === 'chromium');
    expect(chromium?.use?.viewport).toBeTruthy(); // still the Desktop Chrome descriptor
    for (const project of config.projects ?? []) expect(project.use ?? {}, project.name).not.toHaveProperty('channel');
  });

  it('NFR-MNT-03 (harness): with CI set the config keeps port 3000, the production build and Playwright\'s own Chromium', async () => {
    const config = await loadConfig({ CI: 'true' });
    expect(config.use?.baseURL).toBe('http://localhost:3000');
    const server = config.webServer as { command: string; url: string; reuseExistingServer: boolean };
    expect(server.url).toBe('http://localhost:3000');
    expect(server.command).toBe("sh -c 'mkdir -p test-results && exec npm run start -- -p 3000 > test-results/server.log 2>&1'");
    expect(server.reuseExistingServer).toBe(false);
    expect(config.use ?? {}).not.toHaveProperty('channel');
    for (const project of config.projects ?? []) expect(project.use ?? {}, project.name).not.toHaveProperty('channel');
  });

  it('NFR-MNT-03 (harness): baseURL and the server url come from one e2eBaseURL call', async () => {
    const source = readFileSync('playwright.config.ts', 'utf8');
    expect(source.match(/e2eBaseURL\(/g)).toHaveLength(1); // the import names it without a call
    expect(source).toMatch(/const baseURL = e2eBaseURL\(process\.env\);/);
    const config = await loadConfig({ E2E_PORT: '3104' });
    expect(config.use?.baseURL).toBe((config.webServer as { url: string }).url);
  });

  it('NFR-AVL-04: the outage project runs the database outage spec alone, after setup, and the browser project does not run it', async () => {
    const config = await loadConfig({ E2E_PORT: '3104' });
    const byName = Object.fromEntries((config.projects ?? []).map((p) => [p.name, p]));
    expect('db-outage.spec.ts').toMatch(byName.outage.testMatch as RegExp);
    expect('harness.spec.ts').not.toMatch(byName.outage.testMatch as RegExp);
    // After the browser project as well as `setup`: projects without a dependency between them run at the same time,
    // and a full run (the slot's environment sets E2E_DB_CONTAINER) would otherwise stop the database under the other specs.
    expect(byName.outage.dependencies).toEqual(['setup', 'chromium']);
    expect('db-outage.spec.ts').toMatch(byName.chromium.testIgnore as RegExp);
    // The spec stops the database, so no other project may collect it.
    for (const project of config.projects ?? []) {
      if (project.name !== 'outage') expect('db-outage.spec.ts', project.name).not.toMatch(project.testMatch as RegExp ?? /^$/);
    }
  });

  it('NFR-AVL-04: CI runs the outage project after the e2e suite, on the service container, and cannot skip it', async () => {
    const { load } = await import('js-yaml');
    interface Step { name?: string; run?: string; if?: unknown; 'continue-on-error'?: unknown }
    const steps = (load(readFileSync('.github/workflows/ci.yml', 'utf8')) as { jobs: Record<string, { steps: Step[] }> }).jobs['test-e2e'].steps;
    const suite = steps.findIndex((s) => s.name === 'Run e2e suite');
    expect(suite).toBeGreaterThan(0);
    const outage = steps[suite + 1];
    expect(outage?.name).toBe('Run the database outage test');
    // --fail-on-flaky-tests: with `retries: 2` a run that only passes on a retry would otherwise count as green.
    expect(outage?.run?.trim()).toBe('E2E_DB_CONTAINER=$(docker ps -q --filter ancestor=postgres:16-alpine) npx playwright test --project=outage --no-deps --fail-on-flaky-tests');
    expect(outage).not.toHaveProperty('if');
    expect(outage).not.toHaveProperty('continue-on-error');
  });

  it('findings release: CI runs the area findings spec in a command of its own with E2E_CONTENT=areas, once, after the outage test', async () => {
    const { load } = await import('js-yaml');
    interface Step { name?: string; run?: string; if?: unknown; 'continue-on-error'?: unknown }
    const steps = (load(readFileSync('.github/workflows/ci.yml', 'utf8')) as { jobs: Record<string, { steps: Step[] }> }).jobs['test-e2e'].steps;
    const outage = steps.findIndex((s) => s.name === 'Run the database outage test');
    const areas = steps.findIndex((s) => s.name === 'Run the area findings spec (E2E_CONTENT=areas)');
    // The spec skips under the suite's content (e2e/findings-areas.spec.ts), so only this command runs it.
    expect(areas).toBeGreaterThan(outage);
    expect(outage).toBeGreaterThan(0);
    const step = steps[areas];
    expect(step.run?.trim()).toBe('E2E_CONTENT=areas npx playwright test --project=chromium --no-deps --fail-on-flaky-tests --workers=1 e2e/findings-areas.spec.ts');
    expect(step.if).toBe('matrix.shard == 4');
    expect(step).not.toHaveProperty('continue-on-error');
    expect(readFileSync('e2e/findings-areas.spec.ts', 'utf8')).toContain("test.skip(!AREAS, 'needs E2E_CONTENT=areas");
  });

  it('CI runs the answer parts spec in a command of its own with E2E_CONTENT=parts, and each value of it has its content', async () => {
    const { load } = await import('js-yaml');
    interface Step { name?: string; run?: string; if?: unknown; 'continue-on-error'?: unknown }
    const steps = (load(readFileSync('.github/workflows/ci.yml', 'utf8')) as { jobs: Record<string, { steps: Step[] }> }).jobs['test-e2e'].steps;
    const step = steps.find((s) => s.name === 'Run the answer parts spec (E2E_CONTENT=parts)')!;
    expect(steps.indexOf(step)).toBeGreaterThan(steps.findIndex((s) => s.name === 'Run the area findings spec (E2E_CONTENT=areas)'));
    expect(step.run?.trim()).toBe('E2E_CONTENT=parts npx playwright test --project=chromium --no-deps --fail-on-flaky-tests --workers=1 e2e/answer-parts.spec.ts');
    expect(step.if).toBe('matrix.shard == 4');
    expect(step).not.toHaveProperty('continue-on-error');
    expect(readFileSync('e2e/answer-parts.spec.ts', 'utf8')).toContain("test.skip(process.env.E2E_CONTENT !== 'parts', 'needs E2E_CONTENT=parts");
    const { contentRootOf } = await import('../../e2e/helpers/contentRoot');
    const running = (value?: string) => (JSON.parse(readFileSync(join(contentRootOf(value, '__tests__/fixtures/content'), 'index.json'), 'utf8')) as { running: string }).running;
    expect([running(), running('areas'), running('parts')]).toEqual(['0.0.1-fixture', '0.0.3-fixture', '0.0.5-fixture']);
    expect(() => running('part')).toThrow('E2E_CONTENT=part is not one of areas, parts');
  });

  it('FR-CNT-01 G-17: the live server serves the fixture bundle, and a content project publishes its registry rows before the sign-ins', async () => {
    const config = await loadConfig({ E2E_PORT: '3104' });
    const env = (config.webServer as { env: Record<string, string> }).env;
    expect(env.MAKRAI_TEST_SEAMS).toBe('1');
    expect(env.MAKRAI_CONTENT_ROOT).toBe(join(process.cwd(), '__tests__', 'fixtures', 'content'));
    expect(env.RESEND_API_KEY).toBe(''); // the earlier value stays
    const byName = Object.fromEntries((config.projects ?? []).map((p) => [p.name, p]));
    expect('content.setup.ts').toMatch(byName.content.testMatch as RegExp);
    expect('auth.setup.ts').not.toMatch(byName.content.testMatch as RegExp);
    expect(byName.setup.dependencies).toEqual(['content']);
    expect(byName.chromium.dependencies).toEqual(['setup']);
    // The browser project runs neither setup file as a test of its own.
    for (const file of ['auth.setup.ts', 'content.setup.ts']) expect(file).toMatch(byName.chromium.testIgnore as RegExp);
  });

  it('NFR-MNT-03 (harness): npm run test:e2e runs the Chromium suite and the outage test, not the Firefox focus tests, which have a command of their own', async () => {
    const scripts = (JSON.parse(readFileSync('package.json', 'utf8')) as { scripts: Record<string, string> }).scripts;
    const projectsOf = (script: string): string[] => [...script.matchAll(/--project=(\S+)/g)].map((m) => m[1]).sort();
    // The owner, 28 Nov 2026: "Keep the command Chromium-only". Their `content` and `setup` dependencies run with them.
    expect(projectsOf(scripts['test:e2e'])).toEqual(['chromium', 'outage']);
    expect(projectsOf(scripts['test:e2e:firefox'] ?? '')).toEqual(['firefox-focus']);
    // E2E_BROWSER_CHANNEL names a Chromium build; the Firefox command empties it, and an empty one names none.
    expect(scripts['test:e2e:firefox']).toMatch(/^E2E_BROWSER_CHANNEL= playwright test /);
    const config = await loadConfig({ E2E_PORT: '3104', E2E_BROWSER_CHANNEL: '' });
    expect(config.use ?? {}).not.toHaveProperty('channel');
    // Every project the config has is run by one of the two commands, or is a dependency of one.
    const names = (config.projects ?? []).map((p) => p.name).sort();
    expect(names).toEqual(['chromium', 'content', 'firefox-focus', 'outage', 'setup']);
  });
});
