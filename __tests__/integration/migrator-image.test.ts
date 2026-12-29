import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { bundleSeed, packagesFor } from '../../scripts/migrator-image.mjs';
import { identityDb } from '../../lib/data/identity';
import { resetDb } from '../helpers/db';

/**
 * The migrator image holds what `migrator npx prisma ...` needs and nothing else of the project (docker/Dockerfile, the
 * `migrator` stage): the Prisma CLI's packages, the schema and migrations, a Prisma configuration of its own, and the seed as
 * one file. `scripts/migrator-image.mjs` collects them while the image is built.
 */
const ROOT = join(__dirname, '../..');
const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');

/** The instructions of one stage, comments dropped and continued lines joined. */
function stage(name: string): string[] {
  const lines = read('docker/Dockerfile').replace(/\\\n/g, ' ').split('\n').map((l) => l.trim()).filter((l) => l !== '' && !l.startsWith('#'));
  const from = lines.findIndex((l) => new RegExp(`^FROM\\s+\\S+\\s+AS\\s+${name}$`).test(l));
  if (from === -1) return [];
  const next = lines.findIndex((l, i) => i > from && l.startsWith('FROM '));
  return lines.slice(from, next === -1 ? lines.length : next);
}

describe('the migrator stage', () => {
  const lines = stage('migrator');

  it('starts from the bare base image and copies in only the stand-in and the collected files', () => {
    expect(lines[0]).toBe('FROM base AS migrator');
    expect(lines.filter((l) => /^(COPY|ADD)\s/.test(l))).toEqual([
      'COPY --chmod=0755 docker/npx-standin.sh /usr/local/bin/npx',
      'COPY --from=migrator-files /migrator ./',
    ]);
    expect(stage('migrator-files')).toEqual(['FROM builder AS migrator-files', 'RUN node scripts/migrator-image.mjs /migrator']);
  });

  it('runs as an unprivileged user, set after the last step that needs root', () => {
    const user = lines.findIndex((l) => l === 'USER node');
    expect(user).toBeGreaterThan(0);
    expect(lines.slice(user + 1).filter((l) => /^(RUN|COPY|ADD|USER)\s/.test(l))).toEqual([]);
    expect(lines.at(-1)).toBe('CMD ["npx", "prisma", "migrate", "deploy"]');
  });

  it('no operator command writes into the image, which its user cannot', () => {
    const pulls = ['docs/runbooks/troubleshooting.md', 'docs/runbooks/deployment.md', 'docs/runbooks/backup-restore.md']
      .flatMap((f) => read(f).split('\n').filter((l) => /migrator npx prisma db pull/.test(l)));
    expect(pulls.length).toBeGreaterThan(0);
    for (const line of pulls) expect(line).toMatch(/db pull --print/);
  });
});

describe('the packages', () => {
  const lock = JSON.parse(read('package-lock.json')) as { packages: Record<string, unknown> };
  const found = packagesFor(lock, ['prisma']);

  it('are the Prisma CLI and what it depends on, by the lock file', () => {
    expect(found).toContain('node_modules/prisma');
    expect(found).toContain('node_modules/@prisma/engines');
    expect(found).toContain('node_modules/@prisma/config');
    expect(found.every((p: string) => p in lock.packages)).toBe(true);
    expect(new Set(found).size).toBe(found.length);
  });

  it('are none of the packages of the application or its tests', () => {
    for (const name of ['next', 'next-auth', 'react-dom', 'vitest', '@playwright/test', 'typescript', 'tsx', 'eslint', 'resend']) {
      expect(`node_modules/${name}` in lock.packages, name).toBe(true);
      expect(found, name).not.toContain(`node_modules/${name}`);
    }
  });

  it('a nested copy is taken where the lock file nests one, and the shared one elsewhere', () => {
    const lockOf = (packages: Record<string, unknown>) => ({ packages });
    expect(packagesFor(lockOf({
      'node_modules/a': { dependencies: { b: '1', c: '1' } },
      'node_modules/a/node_modules/b': { dependencies: { c: '1' } },
      'node_modules/b': {}, 'node_modules/c': { optionalDependencies: { gone: '1' } }, 'node_modules/d': {},
    }), ['a'])).toEqual(['node_modules/a', 'node_modules/a/node_modules/b', 'node_modules/c']);
  });

  it('a dependency the lock file does not hold is an error, not a smaller image', () => {
    expect(() => packagesFor({ packages: { 'node_modules/a': { dependencies: { b: '1' } } } }, ['a'])).toThrow(/node_modules\/a needs b/);
    expect(() => packagesFor({ packages: {} }, ['prisma'])).toThrow(/needs prisma/);
  });
});

it('the collected folder holds a Prisma CLI that runs from there and accepts the schema', () => {
  const parent = mkdtempSync(join(tmpdir(), 'migrator-files-'));
  const out = join(parent, 'app');
  try {
    const node = (args: string[], cwd: string) => spawnSync(process.execPath, args, { cwd, encoding: 'utf8', timeout: 60_000 });
    const collect = node(['scripts/migrator-image.mjs', out], ROOT);
    expect(collect.status, collect.stderr).toBe(0);
    const validate = node(['node_modules/prisma/build/index.js', 'validate'], out);
    expect(validate.status, `${validate.stdout}${validate.stderr}`).toBe(0);
    expect(validate.stdout).toContain('is valid');
    // A second run does not write over the first.
    expect(node(['scripts/migrator-image.mjs', out], ROOT).status).not.toBe(0);
  } finally {
    rmSync(parent, { recursive: true, force: true });
  }
}, 60_000);

describe('the seed as one file, run the way the image runs it', () => {
  const dir = mkdtempSync(join(tmpdir(), 'migrator-seed-'));
  const EMAIL = 'seed-bundle-admin@example.test';
  const PASSWORD = randomBytes(18).toString('base64url');
  const env = (extra: Record<string, string>) => {
    const base: NodeJS.ProcessEnv = { ...process.env, ...extra };
    if (!('ADMIN_PASSWORD' in extra)) delete base.ADMIN_PASSWORD;
    return base;
  };
  /** From a folder with no package and no source beside it, as in the image. */
  const run = (extra: Record<string, string>) => {
    const r = spawnSync(process.execPath, ['seed.mjs'], { cwd: dir, env: env(extra), encoding: 'utf8', timeout: 60_000 });
    return { status: r.status, out: `${r.stdout}\n${r.stderr}` };
  };

  beforeAll(async () => { await bundleSeed(join(dir, 'seed.mjs')); });
  beforeEach(resetDb);
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it('creates the administrator, and prints neither the address nor the password', async () => {
    const r = run({ ADMIN_EMAIL: EMAIL, ADMIN_PASSWORD: PASSWORD });
    expect(r.status, r.out).toBe(0);
    expect(r.out).toContain('Database seeded successfully');
    expect(r.out).not.toContain(EMAIL);
    expect(r.out).not.toContain(PASSWORD);
    expect((await identityDb.user.findUniqueOrThrow({ where: { email: EMAIL } })).role).toBe('admin');
  });

  it('without a password it stops, names the variable and creates nothing', async () => {
    const r = run({ ADMIN_EMAIL: EMAIL });
    expect(r.status).toBe(1);
    expect(r.out).toContain('ADMIN_PASSWORD is not set');
    expect(await identityDb.user.findUnique({ where: { email: EMAIL } })).toBeNull();
  });
});
