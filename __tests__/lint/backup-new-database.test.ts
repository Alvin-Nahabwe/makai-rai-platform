import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

/**
 * ops/host/makrai-backup.sh refuses a dump that is under half the largest backup it keeps, because a dump of the wrong database
 * looks healthy. A host that starts again on an empty database has such a dump every night until the earlier backups are pruned.
 * The marker file `.new-database` says when the new database began, and only backups taken after it are compared.
 *
 * The real script runs, with its four fixed paths pointed at a temporary directory and a `docker` that prints a dump.
 */
const SCRIPT = readFileSync(path.join(process.cwd(), 'ops/host/makrai-backup.sh'), 'utf8');
let dir: string;
const backups = () => path.join(dir, 'backups');

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'makrai-backup-'));
  for (const d of ['backups', 'app', 'bin', 'gnupg']) mkdirSync(path.join(dir, d), { mode: 0o700 });
  const fixed = { '/srv/makrai/backups': backups(), '/srv/makrai/app': path.join(dir, 'app'), '/srv/makrai/backup.log': path.join(dir, 'backup.log'), '/var/lock/makrai-backup.lock': path.join(dir, 'lock') };
  let text = SCRIPT;
  for (const [from, to] of Object.entries(fixed)) { expect(text, from).toContain(from); text = text.replaceAll(from, to); }
  writeFileSync(path.join(dir, 'backup.sh'), text, { mode: 0o755 });
  writeFileSync(path.join(dir, 'app/.env'), 'POSTGRES_USER=u\nPOSTGRES_DB=d\nBACKUP_PASSPHRASE=for-this-test-only\n');
  writeFileSync(path.join(dir, 'bin/docker'), '#!/bin/sh\necho "-- a small dump"\necho "-- PostgreSQL database dump complete"\n');
  chmodSync(path.join(dir, 'bin/docker'), 0o755);
});
afterEach(() => {
  spawnSync('gpgconf', ['--homedir', path.join(dir, 'gnupg'), '--kill', 'all']);
  rmSync(dir, { recursive: true, force: true });
});

const kept = () => readdirSync(backups()).filter((f) => f.endsWith('.sql.gz.gpg')).sort();
/** A file of the folder, `hours` old. */
function put(name: string, bytes: number, hours: number) {
  const at = new Date(Date.now() - hours * 3_600_000);
  writeFileSync(path.join(backups(), name), Buffer.alloc(bytes));
  utimesSync(path.join(backups(), name), at, at);
}
function run() {
  const r = spawnSync('bash', [path.join(dir, 'backup.sh')], { encoding: 'utf8', env: { ...process.env, PATH: `${path.join(dir, 'bin')}:${process.env.PATH}`, HOME: dir, GNUPGHOME: path.join(dir, 'gnupg') } });
  return { status: r.status, log: existsSync(path.join(dir, 'backup.log')) ? readFileSync(path.join(dir, 'backup.log'), 'utf8') : '' };
}

describe('the size guard of the nightly backup', () => {
  const PILOT = 'makrai-20270101-000000.sql.gz.gpg';

  it('refuses a dump under half the largest earlier backup', () => {
    put(PILOT, 100_000, 20);
    const { status, log } = run();
    expect(status).toBe(1);
    expect(log).toContain('is under half the previous backup (100000). Discarding.');
    expect(kept()).toEqual([PILOT]);
  });

  it('takes the first backup of a new database, and leaves the earlier ones to their own age', () => {
    put(PILOT, 100_000, 20);
    put('.new-database', 0, 1);
    const { status, log } = run();
    expect(log).toContain('Backup complete.');
    expect(status).toBe(0);
    expect(kept()).toHaveLength(2);
    expect(kept()).toContain(PILOT);
  });

  it('still refuses a small dump beside a backup taken after the new database began', () => {
    put(PILOT, 100_000, 50);
    put('.new-database', 0, 30);
    put('makrai-20270102-000000.sql.gz.gpg', 80_000, 20);
    const { status, log } = run();
    expect(status).toBe(1);
    expect(log).toContain('is under half the previous backup (80000). Discarding.');
  });

  it('discards a truncated dump, whatever the marker says', () => {
    writeFileSync(path.join(dir, 'bin/docker'), '#!/bin/sh\necho "-- a dump that stops in the middle"\n');
    put(PILOT, 100_000, 20);
    put('.new-database', 0, 1);
    const { status, log } = run();
    expect(status).toBe(1);
    expect(log).toContain('TRUNCATED. Discarding.');
    expect(kept()).toEqual([PILOT]);
  });
});
