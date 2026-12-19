import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stagingNginx } from '../../scripts/staging-nginx.mjs';

/**
 * Staging's nginx file is production's, with the host name swapped (D-429).
 *
 * `docker/nginx/staging.conf` is generated from `docker/nginx/default.conf` by
 * `scripts/staging-nginx.mjs`, never edited by hand. Without these tests a later edit to
 * default.conf (a header, a rate limit) would reach production and silently not reach staging,
 * and staging would stop being a rehearsal of production.
 *
 * The compose file chooses the file through `NGINX_CONF` (default `default.conf`), so staging's
 * `.env` sets one variable and every runbook command runs as written.
 */

const ROOT = process.cwd();
const REGENERATE = 'node scripts/staging-nginx.mjs --write';
const production = readFileSync('docker/nginx/default.conf', 'utf8');
const staging = stagingNginx(production);
const SERVER_NAME = /^(\s*)server_name makrai\.org;$/;

describe('stagingNginx', () => {
  it('names staging.makrai.org in exactly the two server blocks, and keeps no other makrai.org in a directive', () => {
    expect(staging.match(/^\s*server_name staging\.makrai\.org;$/gm)).toHaveLength(2);
    const live = staging.split('\n').filter((l) => !l.trimStart().startsWith('#'));
    const leftover = live.filter((l) => /(?<![\w.-])makrai\.org/.test(l));
    expect(leftover).toEqual([]);
  });

  it('changes nothing but those two lines', () => {
    const before = production.split('\n');
    const after = staging.split('\n');
    expect(after).toHaveLength(before.length);
    const changed = before.flatMap((line, i) => (line === after[i] ? [] : [i]));
    expect(changed).toHaveLength(2);
    for (const i of changed) {
      const m = SERVER_NAME.exec(before[i]);
      expect(m, `line ${i + 1} of default.conf`).not.toBeNull();
      expect(after[i]).toBe(`${m![1]}server_name staging.makrai.org;`);
    }
  });

  const block = (n: number) =>
    Array.from({ length: n }, () => '    server_name makrai.org;').join('\n    listen 80;\n');

  it.each([0, 1, 3])('refuses a conf with %i production server_name lines', (n) => {
    expect(() => stagingNginx(block(n))).toThrow(
      `staging-nginx: expected 2 "server_name makrai.org;" lines, found ${n}`,
    );
  });

  it('refuses a conf that names makrai.org in another directive', () => {
    const conf = `${block(2)}\n    ssl_certificate /etc/letsencrypt/live/makrai.org/fullchain.pem;\n`;
    expect(() => stagingNginx(conf)).toThrow(/makrai\.org/);
  });

  it('lets comments mention makrai.org', () => {
    expect(() => stagingNginx(`# the domain is makrai.org\n${block(2)}\n`)).not.toThrow();
  });
});

describe('docker/nginx/staging.conf', () => {
  it('equals stagingNginx(default.conf)', () => {
    const committed = readFileSync('docker/nginx/staging.conf', 'utf8');
    expect(
      committed === staging,
      `docker/nginx/staging.conf is out of step with docker/nginx/default.conf. Regenerate it: ${REGENERATE}`,
    ).toBe(true);
  });

  it('is what the script --check agrees with', () => {
    const r = spawnSync('node', ['scripts/staging-nginx.mjs', '--check'], { cwd: ROOT, encoding: 'utf8' });
    expect(r.status, r.stderr).toBe(0);
  });
});

describe('the nginx mount in docker-compose.prod.yml', () => {
  const compose = readFileSync('docker/docker-compose.prod.yml', 'utf8');
  const OLD = '      - ./nginx/default.conf:/etc/nginx/conf.d/default.conf';
  const NEW = '      - ./nginx/${NGINX_CONF:-default.conf}:/etc/nginx/conf.d/default.conf';

  it('picks the file with NGINX_CONF and falls back to default.conf', () => {
    const lines = compose.split('\n').filter((l) => l.includes('/etc/nginx/conf.d/default.conf'));
    expect(lines).toEqual([NEW]);
  });

  // The rest need a docker CLI with compose v2. GitHub's ubuntu-latest runners ship one, and this
  // test is how CI proves the interpolation works.
  const dockerOk = spawnSync('docker', ['compose', 'version'], { encoding: 'utf8' }).status === 0;
  const DUMMY = {
    WEB_IMAGE: `ghcr.io/example-owner/makrai-web@sha256:${'a'.repeat(64)}`,
    MIGRATOR_IMAGE: `ghcr.io/example-owner/makrai-migrator@sha256:${'b'.repeat(64)}`,
  };
  const envOf = (vars: Record<string, string>) => vars as NodeJS.ProcessEnv;
  function render(file: string, stdin: string | undefined, extra: Record<string, string>): string {
    const r = spawnSync(
      'docker',
      ['compose', '-p', 'staging-test', '--project-directory', join(ROOT, 'docker'), '-f', file, 'config'],
      {
        ...(stdin === undefined ? {} : { input: stdin }),
        encoding: 'utf8',
        env: envOf({ PATH: process.env.PATH ?? '', HOME: ROOT, ...DUMMY, ...extra }),
      },
    );
    expect(r.status, r.stderr).toBe(0);
    return r.stdout;
  }
  const mountSource = (out: string) => /source: (\S*\/nginx\/\S+\.conf)\n/.exec(out)?.[1];

  it.skipIf(!dockerOk)('with NGINX_CONF unset mounts default.conf and renders as the file did before', () => {
    expect(compose).toContain(NEW);
    const before = compose.replace(NEW, OLD);
    const now = render('docker/docker-compose.prod.yml', undefined, {});
    const was = render('-', before, {});
    expect(mountSource(now)).toBe(join(ROOT, 'docker/nginx/default.conf'));
    expect(now).toBe(was);
  });

  it.skipIf(!dockerOk)('with NGINX_CONF=staging.conf changes only the nginx mount source', () => {
    const base = render('docker/docker-compose.prod.yml', undefined, {});
    const staged = render('docker/docker-compose.prod.yml', undefined, { NGINX_CONF: 'staging.conf' });
    expect(mountSource(staged)).toBe(join(ROOT, 'docker/nginx/staging.conf'));
    expect(staged.replace('nginx/staging.conf', 'nginx/default.conf')).toBe(base);
  });
});
