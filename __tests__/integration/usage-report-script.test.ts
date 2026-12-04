import { spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { resetDb, testDb } from '../helpers/db';
import { addDecision, addProject, buildOrg, type OrgFixture } from '../helpers/recordFixture';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

/**
 * D-431: ops/host/makrai-usage-report.sh run end to end, as the host runs it, against the slot's own Postgres
 * container. The only stand-in is `docker`: it turns the production container name into E2E_DB_CONTAINER and
 * runs the real `docker exec -i ... psql`. So the real script sends the real SQL through the real psql, and
 * what comes back is what the formatter prints. With no E2E_DB_CONTAINER the test throws; it never skips.
 *
 * The database account is the one restore-seal-check.test.ts uses for the same container.
 */

const CONTAINER = process.env.E2E_DB_CONTAINER;
const PG_USER = 'makrai';
const PG_DB = 'makrai_test';
const SALT = 'c0ffee12'.repeat(8);
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

const kampalaToday = new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Kampala' });
const daysBack = (n: number) => new Date(Date.parse(`${kampalaToday}T12:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);

let dir: string;
let real: OrgFixture;
let synth: OrgFixture;
let syntheticProject: string;
let realProject: string;

function runScript(args: string[]): { status: number; stdout: string; stderr: string } {
  if (!CONTAINER) throw new Error('usage-report-script: E2E_DB_CONTAINER is not set, so psql has no database to reach');
  const r = spawnSync('bash', [path.join(dir, 'host', 'makrai-usage-report.sh'), ...args], {
    encoding: 'utf8',
    timeout: 100_000,
    cwd: dir,
    env: {
      NODE_ENV: 'test',
      PATH: `${path.join(dir, 'bin')}:/usr/local/bin:/usr/bin:/bin`,
      HOME: dir,
      TMPDIR: path.join(dir, 'tmp'),
      MAKRAI_ENV_FILE: path.join(dir, 'env'),
      MAKRAI_APP_DIR: path.join(dir, 'app'),
      E2E_DB_CONTAINER: CONTAINER,
      REAL_DOCKER: '/usr/bin/docker',
    },
  });
  return { status: r.status ?? -1, stdout: r.stdout, stderr: r.stderr };
}

beforeAll(async () => {
  if (!CONTAINER) throw new Error('usage-report-script: E2E_DB_CONTAINER is not set, so psql has no database to reach');
  await resetDb();
  real = await buildOrg({ label: 'real' });
  synth = await buildOrg({ label: 'syn' });
  realProject = (await addProject(real)).id;
  syntheticProject = (await addProject(synth)).id;
  const cv = (await testDb.frameworkVersion.findUniqueOrThrow({ where: { semver: '5.3.0' } })).id;
  for (const q of ['Q-PP-01', 'Q-PP-02', 'Q-PP-03']) {
    await addDecision(real, realProject, { stage: 'pre-processing', questionId: q, contentVersionId: cv, status: 'done' });
  }
  await addDecision(synth, syntheticProject, { stage: 'pre-processing', questionId: 'Q-PP-01', contentVersionId: cv, status: 'done' });

  dir = mkdtempSync(path.join(tmpdir(), 'usage-report-it-'));
  for (const d of ['host', 'bin', 'tmp', path.join('app', 'data', 'legal')]) mkdirSync(path.join(dir, d), { recursive: true });
  for (const f of ['makrai-usage-report.sh', 'makrai-usage-report.sql', 'makrai-lib.sh']) copyFileSync(path.join('ops/host', f), path.join(dir, 'host', f));
  writeFileSync(path.join(dir, 'app', 'data', 'legal', 'published.json'), JSON.stringify([{ kind: 'privacy', version: '3', sha256: 'x' }]));
  writeFileSync(
    path.join(dir, 'env'),
    [`POSTGRES_USER=${PG_USER}`, `POSTGRES_DB=${PG_DB}`, `USAGE_REPORT_SALT=${SALT}`, `SYNTHETIC_PROJECT_ID=${syntheticProject}`, ''].join('\n'),
  );
  // The production container name becomes the slot's; everything else is passed to the real docker unchanged.
  writeFileSync(
    path.join(dir, 'bin', 'docker'),
    `#!/usr/bin/env bash
args=()
for a in "$@"; do [ "$a" = docker-postgres-1 ] && a=$E2E_DB_CONTAINER; args+=("$a"); done
exec "$REAL_DOCKER" "\${args[@]}"
`,
  );
  chmodSync(path.join(dir, 'bin', 'docker'), 0o755);
});

afterAll(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
});

const window = () => ['--since', daysBack(3), '--until', kampalaToday];

describe('makrai-usage-report.sh against the slot database', () => {
  it('--json prints exactly one JSON object: the counted project is in the funnel, the synthetic one is not', () => {
    const r = runScript([...window(), '--json']);
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout.trimEnd().split('\n')).toHaveLength(1);
    const report = JSON.parse(r.stdout);
    expect(report.window).toMatchObject({ since: daysBack(3), until: kampalaToday, timezone: 'Africa/Kampala', facilitated: [] });
    expect(report.funnel).toMatchObject({
      created: 1,
      answered_any: 1,
      stage_started: { pre: 1, in: 0, post: 0 },
      stage_complete: { pre: 0, in: 0, post: 0 },
      review_started: 0,
      sealed: 0,
      document_issued: 0,
    });
    expect(report.projects).toHaveLength(1);
    expect(report.projects[0]).toMatchObject({ archived: false, saves: 3, savers: 1, withdrawals: 0 });
    expect(report.projects[0].stages.pre).toMatchObject({ applies: true, answered: 3 });
    expect(r.stdout).not.toMatch(UUID);
    expect(r.stdout).not.toContain('@');
    expect(r.stdout).not.toContain(realProject);
    expect(r.stdout).not.toContain(syntheticProject);
  });

  it('text mode prints the funnel and the project row, with no traceback, UUID or address', () => {
    const r = runScript(window());
    expect(r.status, r.stderr).toBe(0);
    expect(r.stderr).toBe('');
    expect(r.stdout).not.toMatch(/Traceback|Error/);
    expect(r.stdout).toMatch(/^Usage report, /);
    expect(r.stdout).toMatch(/created\s+1\b/);
    expect(r.stdout).toMatch(/answered_any\s+1\b/);
    const rows = r.stdout.split('\n').filter((l) => /^ {2}[0-9a-f]{12} /.test(l));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatch(/saves=3 /);
    expect(r.stdout).not.toMatch(UUID);
    expect(r.stdout).not.toContain('@');
  });

  it('without the synthetic exclusion both projects are counted, so the exclusion is what removed it', () => {
    writeFileSync(path.join(dir, 'env'), [`POSTGRES_USER=${PG_USER}`, `POSTGRES_DB=${PG_DB}`, `USAGE_REPORT_SALT=${SALT}`, ''].join('\n'));
    try {
      const r = runScript([...window(), '--json']);
      expect(r.status, r.stderr).toBe(0);
      expect(JSON.parse(r.stdout).funnel.created).toBe(2);
    } finally {
      writeFileSync(
        path.join(dir, 'env'),
        [`POSTGRES_USER=${PG_USER}`, `POSTGRES_DB=${PG_DB}`, `USAGE_REPORT_SALT=${SALT}`, `SYNTHETIC_PROJECT_ID=${syntheticProject}`, ''].join('\n'),
      );
    }
  });
});
