import { afterAll, describe, it, expect } from 'vitest';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

/**
 * The npm CLI that ships in the `node:22-alpine` base image carries cross-spawn 7.0.6 (CVE-2026-137199, register row D-456), and
 * a container scan fails on it. Neither production image needs npm to do its job: the web image runs `node server.js`, and the
 * migrator runs Prisma from the project's own `node_modules`. So the `runner` and `migrator` stages delete npm, its two bin links
 * and `npx`, and the migrator gets a small stand-in `npx` (`docker/npx-standin.sh`) so that every operator command written as
 * `migrator npx prisma ...` keeps working. The `deps` and `builder` stages still need npm to install and build, and are
 * discarded or inherited only for their files.
 *
 * The Dockerfile is read line by line, as the neighbouring lint tests read it (`telemetry-off.test.ts`). The stand-in is run for
 * real with `sh`, on a machine where `/app` does not exist, which exercises its "tool is not installed" path. That the stand-in
 * passes its arguments through unchanged is checked statically here and against the built image by hand.
 */

const REPO_ROOT = join(__dirname, '../..');
const DOCKERFILE_PATH = 'docker/Dockerfile';
const STANDIN_PATH = 'docker/npx-standin.sh';
const BASE_DIGEST = '0a7108bf6c7bf5de370ffb1a3ed6be93d405b43ff159f681a8d18c0e2bc2e402';
const NPM_PATHS = ['/usr/local/lib/node_modules/npm', '/usr/local/bin/npm', '/usr/local/bin/npx'];

function read(rel: string): string {
  return readFileSync(join(REPO_ROOT, rel), 'utf8');
}

/** The lines of the Dockerfile stage named `name` (from its `FROM ... AS name` to the next `FROM`), comments dropped. */
function stageLines(dockerfile: string, name: string): string[] {
  const lines = dockerfile.split(/\r?\n/).map((l) => l.trim()).filter((l) => l !== '' && !l.startsWith('#'));
  const from = lines.findIndex((l) => new RegExp(`^FROM\\s+\\S+\\s+AS\\s+${name}$`, 'i').test(l));
  if (from === -1) return [];
  const next = lines.findIndex((l, i) => i > from && /^FROM\s/i.test(l));
  return lines.slice(from + 1, next === -1 ? lines.length : next);
}

/** Index of the stage's `RUN rm -rf` line that names every path in `paths`, or -1. */
function removalOf(stage: string[], paths: string[]): number {
  return stage.findIndex((l) => /^RUN\s+rm\s+-rf\s/.test(l) && paths.every((p) => l.split(/\s+/).includes(p)));
}

describe('neither production image carries the npm CLI', () => {
  const dockerfile = read(DOCKERFILE_PATH);

  it.each(['runner', 'migrator'])("%s removes npm, npm's bin links and npx", (stage) => {
    const lines = stageLines(dockerfile, stage);
    expect(lines.length, `the Dockerfile has a ${stage} stage`).toBeGreaterThan(0);
    expect(removalOf(lines, NPM_PATHS), `${stage} has a RUN rm -rf line naming ${NPM_PATHS.join(', ')}`).toBeGreaterThanOrEqual(0);
  });

  it.each(['deps', 'builder'])('%s keeps npm, and nothing in it removes or replaces the npm paths', (stage) => {
    const lines = stageLines(dockerfile, stage);
    expect(lines.length, `the Dockerfile has a ${stage} stage`).toBeGreaterThan(0);
    // Any instruction that names one of the paths could remove npm (RUN rm/mv/ln) or replace npx (COPY, ADD, RUN cp).
    for (const p of NPM_PATHS) {
      expect(lines.filter((l) => l.includes(p)), `${stage} must not name ${p} in any instruction`).toEqual([]);
    }
  });

  it('the migrator installs the stand-in with mode 0755 after removing npm, and keeps its CMD', () => {
    const lines = stageLines(dockerfile, 'migrator');
    const removal = removalOf(lines, NPM_PATHS);
    const copy = lines.findIndex((l) => l === `COPY --chmod=0755 ${STANDIN_PATH} /usr/local/bin/npx`);
    expect(copy, 'the migrator COPYs docker/npx-standin.sh to /usr/local/bin/npx with --chmod=0755').toBeGreaterThanOrEqual(0);
    expect(removal, 'the migrator removes npm').toBeGreaterThanOrEqual(0);
    expect(copy, 'the stand-in is copied after npm is removed, or the rm would delete it').toBeGreaterThan(removal);
    expect(lines[lines.length - 1]).toBe('CMD ["npx", "prisma", "migrate", "deploy"]');
  });

  it('the runner keeps CMD ["node", "server.js"]', () => {
    const lines = stageLines(dockerfile, 'runner');
    expect(lines[lines.length - 1]).toBe('CMD ["node", "server.js"]');
  });

  it('the runner removes npm before it drops to the nextjs user', () => {
    const lines = stageLines(dockerfile, 'runner');
    const removal = removalOf(lines, NPM_PATHS);
    const user = lines.findIndex((l) => l === 'USER nextjs');
    expect(user).toBeGreaterThanOrEqual(0);
    expect(removal, 'the rm runs as root, so it comes before USER nextjs').toBeGreaterThanOrEqual(0);
    expect(removal).toBeLessThan(user);
  });

  it('the base image digest is unchanged', () => {
    const from = dockerfile.split(/\r?\n/).filter((l) => /^FROM\s+node:22-alpine@/.test(l));
    expect(from).toEqual([`FROM node:22-alpine@sha256:${BASE_DIGEST} AS base`]);
  });

  it('the stand-in has exactly one bin= line, /app/node_modules/.bin, the directory the test copy below patches', () => {
    // The refusal cases patch only the first `bin=` line. A typo in the shipped line, or a second one, would send every
    // `migrator npx ...` to the wrong directory (or leave part of the script unpatched) while those cases stay green.
    const lines = read(STANDIN_PATH).split(/\r?\n/).filter((l) => /^bin=/.test(l));
    expect(lines).toEqual(['bin=/app/node_modules/.bin']);
  });
});

const hasSh = spawnSync('sh', ['-c', 'exit 0']).status === 0;

describe.skipIf(!hasSh)('the migrator\'s npx stand-in (docker/npx-standin.sh), run with sh where /app does not exist', () => {
  function runStandin(args: string[]) {
    const r = spawnSync('sh', [STANDIN_PATH, ...args], { cwd: REPO_ROOT, encoding: 'utf8' });
    return { status: r.status, stderr: r.stderr, stdout: r.stdout };
  }

  // Inside the image `.bin` exists, so a directory or a plain file there must be refused as well. Here a copy of the
  // script has its `bin=` line pointed at a throwaway directory holding one runnable tool, one non-executable file
  // and one directory.
  const fake = mkdtempSync(join(tmpdir(), 'npx-standin-'));
  const fakeBin = join(fake, 'bin');
  mkdirSync(fakeBin);
  mkdirSync(join(fakeBin, 'adir'));
  writeFileSync(join(fakeBin, 'hello'), '#!/bin/sh\nfor a in "$@"; do printf "[%s]" "$a"; done\n');
  chmodSync(join(fakeBin, 'hello'), 0o755);
  writeFileSync(join(fakeBin, 'plain'), '#!/bin/sh\necho ran\n');
  chmodSync(join(fakeBin, 'plain'), 0o644);
  const original = read(STANDIN_PATH);
  const patched = original.replace(/^bin=.*$/m, `bin=${fakeBin}`);
  writeFileSync(join(fake, 'npx'), patched);
  afterAll(() => rmSync(fake, { recursive: true, force: true }));

  function runPatched(args: string[]) {
    const r = spawnSync('sh', [join(fake, 'npx'), ...args], { cwd: REPO_ROOT, encoding: 'utf8' });
    return { status: r.status, stderr: r.stderr, stdout: r.stdout };
  }

  it('the test copy really points at the throwaway directory', () => {
    expect(patched).not.toBe(original);
    expect(patched).toContain(`bin=${fakeBin}`);
  });

  it('runs an executable file from the directory with each argument intact, spaces included', () => {
    const r = runPatched(['hello', 'x y', '', '$HOME', '*']);
    expect(r.status).toBe(0);
    expect(r.stdout).toBe('[x y][][$HOME][*]');
  });

  it.each([['an empty name', ''], ['.', '.'], ['..', '..'], ['a directory', 'adir'], ['a file without the execute bit', 'plain']])(
    '%s as the tool is refused with exit 127 and one npx stand-in line, not the shell\'s 126',
    (_label, name) => {
      const r = runPatched([name]);
      expect(r.status).toBe(127);
      expect(r.stderr.startsWith('npx stand-in:')).toBe(true);
      expect(r.stderr.trimEnd().split('\n')).toHaveLength(1);
      expect(r.stdout).toBe('');
    },
  );

  it('a tool that is not in node_modules/.bin exits 127 and names it', () => {
    const r = runStandin(['prisma', '--version']);
    expect(r.status).toBe(127);
    expect(r.stderr.startsWith('npx stand-in:')).toBe(true);
    expect(r.stderr).toContain('prisma');
    expect(r.stdout).toBe('');
  });

  it.each(['-y', '--yes'])('%s as the first argument exits 127 with an npx stand-in line, and downloads nothing', (flag) => {
    const r = runStandin([flag, 'prisma']);
    expect(r.status).toBe(127);
    expect(r.stderr.startsWith('npx stand-in:')).toBe(true);
    expect(r.stderr).toContain(flag);
    expect(r.stdout).toBe('');
  });

  it('a path in place of a tool name exits 127, so nothing outside node_modules/.bin can run', () => {
    const r = runStandin(['../../bin/sh', '-c', 'echo escaped']);
    expect(r.status).toBe(127);
    expect(r.stderr.startsWith('npx stand-in:')).toBe(true);
    expect(r.stdout).toBe('');
  });

  it('no arguments exits 127 with an npx stand-in line', () => {
    const r = runStandin([]);
    expect(r.status).toBe(127);
    expect(r.stderr.startsWith('npx stand-in:')).toBe(true);
    expect(r.stdout).toBe('');
  });

  it('hands its arguments to the tool as they came, quoted', () => {
    const script = read(STANDIN_PATH);
    expect(script).toMatch(/^\s*exec\s+"\$\{?\w+\}?\/\$\{?\w+\}?"\s+"\$@"\s*$/m);
  });

  it('is POSIX sh that stops on an unset variable or a failed command', () => {
    const script = read(STANDIN_PATH);
    expect(script.split(/\r?\n/)[0]).toBe('#!/bin/sh');
    expect(script).toMatch(/^set -eu$/m);
  });
});
