import { describe, expect, it } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

/**
 * The scripts that run on the host are tracked in `ops/host/`, and this file is
 * the contact point between them and the rules they must keep.
 *
 * Until the first verified restore, the only copy of the backup scripts was the
 * one on the server, plus a second one pasted into a runbook that had already
 * drifted from it by six comment lines. Nothing could say what the host was
 * actually running, and nothing checked the properties that matter about it:
 * that it stops on the first error, that no secret reaches a process table, that
 * a restore test cannot touch the live database or print a row of it.
 *
 * WHAT THESE TESTS CAN AND CANNOT SHOW. They read shell source and assert that
 * strings are present or absent. A script can contain every required string and
 * still do the wrong thing, so none of this is proof that a restore works.
 * That proof is the first live restore on the server (it prints
 * `RESTORE MATCH` and ends its log with `Restore test PASSED`). What these
 * tests do is stop the properties from being edited away afterwards, and they
 * were each made to fail by a deliberate mutation before being trusted.
 *
 * Comment lines are ignored throughout: both live scripts carry a comment that
 * quotes the very `-H "Authorization` form this file forbids, explaining why
 * they do not use it.
 */

const HOST_DIR = 'ops/host';
const RESTORE = 'makrai-restore-test.sh';
const OFFSITE = 'makrai-offsite-copy.sh';
const LIB = 'makrai-lib.sh';
const HOOK = 'makrai-break-glass-session';
/**
 * The exact name of a nightly backup, as a grep -E pattern: the restore test's
 * filter, character for character. The copy's guard and its choice of the newest
 * nightly use the same text (backup-glob-agreement.test.ts keeps the three equal).
 */
const NIGHTLY = '^makrai-[0-9]{8}-[0-9]{6}\\.sql\\.gz\\.gpg$';

const SHIP = 'makrai-auditlog-ship.sh';
const RECONCILE = 'makrai-auditlog-reconcile.sh';
const PREFIX_EXPORT = 'makrai-prefix-export.sh';
const SYNTHETIC = 'makrai-synthetic.sh';
const ROTATE = 'makrai-rotate-secrets.sh';
const USAGE_REPORT = 'makrai-usage-report.sh';

const EXPECTED_SCRIPTS = [
  'makrai-backup-check.sh',
  'makrai-backup.sh',
  LIB,
  OFFSITE,
  RESTORE,
  HOOK,
  SHIP,
  RECONCILE,
  PREFIX_EXPORT,
  SYNTHETIC,
  ROTATE,
  USAGE_REPORT,
];

/**
 * Scripts that must NOT fail fast, each with the reason. A script listed here is still
 * held to every other rule in this file, and to never turning errexit on.
 */
const FAIL_FAST_EXEMPT: Record<string, string> = {
  [HOOK]:
    'the console break-glass PAM session hook (ADR-0010, P3): a root login at the console must ' +
    'never wait on, or be refused by, a failing database, mailer or logger, so it runs every ' +
    'step, logs what failed and always exits 0',
};

function hostFiles(): string[] {
  return readdirSync(HOST_DIR).sort();
}

/** Every shell script: a `.sh` file, or a file that starts with a shebang (the PAM hook has no extension). */
function hostScripts(): string[] {
  return hostFiles().filter(
    (f) => f.endsWith('.sh') || readFileSync(path.join(HOST_DIR, f), 'utf8').startsWith('#!'),
  );
}

function readHost(file: string): string {
  const p = path.join(HOST_DIR, file);
  expect(existsSync(p), `${p} does not exist`).toBe(true);
  return readFileSync(p, 'utf8');
}

/**
 * Executable shell as whole logical lines: backslash continuations joined,
 * whole-line comments and blank lines dropped. A trailing `# ...` on a code line
 * is kept, which can only make a check stricter.
 */
function code(file: string): string[] {
  const out: string[] = [];
  let pending = '';
  for (const raw of readHost(file).split('\n')) {
    const t = raw.trim();
    if (pending === '' && (t === '' || t.startsWith('#'))) continue;
    if (t.endsWith('\\')) {
      pending += t.slice(0, -1).trim() + ' ';
      continue;
    }
    out.push((pending + t).trim());
    pending = '';
  }
  if (pending) out.push(pending.trim());
  return out;
}

/** A script's executable lines as one string, for checks that look for a fragment. */
const text = (file: string): string => code(file).join('\n');

describe('the tracked host scripts', () => {
  it('finds every script it expects, so an empty directory cannot pass vacuously', () => {
    const missing = EXPECTED_SCRIPTS.filter((f) => !hostScripts().includes(f));
    expect(missing, `missing from ${HOST_DIR}/: ${missing.join(', ')}`).toEqual([]);
  });

  it('every ops/host script parses', () => {
    const broken: string[] = [];
    for (const f of hostScripts()) {
      try {
        execFileSync('bash', ['-n', path.join(HOST_DIR, f)], { stdio: 'pipe' });
      } catch (e) {
        broken.push(`${f}: ${String((e as { stderr?: Buffer }).stderr ?? e).trim()}`);
      }
    }
    expect(broken, broken.join('\n')).toEqual([]);
  });

  it('every ops/host script fails fast', () => {
    // The first executable line, after the shebang and any header comment.
    const wrong = hostScripts().filter((f) => !(f in FAIL_FAST_EXEMPT) && code(f)[0] !== 'set -Eeuo pipefail');
    expect(
      wrong,
      `these scripts do not start with \`set -Eeuo pipefail\`, so a failing command in them ` +
        `is ignored and the run goes on to report success: ${wrong.join(', ')}`,
    ).toEqual([]);
  });

  it('the fail-fast exemptions are real scripts that never turn errexit on', () => {
    for (const [f, reason] of Object.entries(FAIL_FAST_EXEMPT)) {
      expect(hostScripts(), `${f} is exempt but is not a script in ${HOST_DIR}`).toContain(f);
      expect(reason.length).toBeGreaterThan(0);
      // `set -e`, `set -Eeuo`, `set -o errexit`, `#!/bin/bash -e`: any of them would let a
      // failing step end the script before its exit 0 (and, for the hook, fail the login).
      const errexit = [readHost(f).split('\n')[0], ...code(f)].filter(
        (l) => /(^|[;&|(]\s*)set\s+(-[A-Za-z]*e|-o\s+errexit)\b/.test(l) || /^#!.*\s-[A-Za-z]*e\b/.test(l),
      );
      expect(errexit, `${f} turns errexit on: ${errexit.join(' | ')}`).toEqual([]);
      expect(code(f).at(-1), `${f} must end with exit 0`).toBe('exit 0');
    }
  });

  it('no secret reaches argv', () => {
    const bad: string[] = [];
    for (const f of hostScripts()) {
      for (const line of code(f)) {
        // A bearer token in a header is in the process table for the life of curl.
        if (/-H\s*["']Authorization/i.test(line)) bad.push(`${f}: ${line.slice(0, 90)}`);
        // `--passphrase-fd` is the safe form; `--passphrase <value>` is not.
        if (/--passphrase(?![-\w])/.test(line)) bad.push(`${f}: ${line.slice(0, 90)}`);
      }
    }
    expect(bad, `a secret would be visible in \`ps\`:\n  ${bad.join('\n  ')}`).toEqual([]);
  });

  it('no URL, address or key is given to curl as an argument in the new scripts', () => {
    // A ping URL is a credential (anyone holding it can send a success ping and
    // silence a real alarm), and the alert's recipient is personal data. In argv
    // either is readable by every local account for the life of the call. The new
    // scripts hand curl its URL, headers and body as a config on stdin
    // (`--config -`); the live backup scripts are tracked unchanged and are not
    // held to this.
    const bad: string[] = [];
    let seen = 0;
    for (const f of [LIB, OFFSITE, RESTORE, HOOK]) {
      for (const line of code(f).filter((l) => /\bcurl\b/.test(l))) {
        seen += 1;
        if (!line.includes('--config -')) bad.push(`${f}: no \`--config -\`: ${line.slice(0, 80)}`);
        if (/\s(-d|--data[\w-]*|--json|--url)\s/.test(line)) bad.push(`${f}: body or URL as an argument: ${line.slice(0, 80)}`);
      }
    }
    expect(seen, 'found no curl calls, so this would pass vacuously').toBeGreaterThanOrEqual(2);
    expect(bad, bad.join('\n')).toEqual([]);
  });

  it('sends the API key to curl on stdin, in the one place a key is used', () => {
    const lib = text(LIB);
    expect(lib, 'the alert function must pass its key with `curl ... --config -`').toMatch(
      /curl[^\n]*--config -/,
    );
  });

  it('no personal identifier', () => {
    // Built from parts so this file does not itself contain the string it forbids.
    const owner = ['al', 'vin'].join('');
    const hits: string[] = [];
    for (const f of hostFiles()) {
      readHost(f).split('\n').forEach((line, i) => {
        const where = `${HOST_DIR}/${f}:${i + 1}`;
        if (line.toLowerCase().includes(owner)) hits.push(`${where}  the owner's name`);
        // /home/<name>/ and `-u <name>`: scripts use $HOME, documents use <operator>.
        if (/\/home\/(?![<$])[A-Za-z_]/.test(line)) hits.push(`${where}  a literal home path`);
        if (/(^|\s)-u\s+(?![<$+])[a-z_][\w-]*/.test(line)) hits.push(`${where}  a literal \`-u <user>\``);
        // A literal user@host, such as a Storage Box sub-account, lives only in the server .env. The public address for
        // questions, in the mail that people get, is not one.
        const checked = f === 'break-glass-notice.txt' ? line.replace('help@makrai.org', '') : line;
        if (/[A-Za-z0-9._-]+@[A-Za-z0-9-]+\.[A-Za-z]{2,}/.test(checked)) hits.push(`${where}  a literal address`);
      });
    }
    expect(hits, `committed host files carry personal identifiers:\n  ${hits.join('\n  ')}`).toEqual([]);
  });
});

describe('the shared library', () => {
  it('defines load_env, read_env, ping_ok, ping_fail and alert', () => {
    const lib = text(LIB);
    for (const fn of ['load_env', 'read_env', 'ping_ok', 'ping_fail', 'alert']) {
      expect(lib, `${LIB} does not define ${fn}()`).toMatch(new RegExp(`(^|\\n)${fn}\\(\\)`));
    }
    expect(lib).toContain('. /srv/makrai/app/.env');
    expect(lib).toContain('curl -fsS -m 10 --retry 3 -o /dev/null');
  });

  it('is the only way the new scripts read the server .env', () => {
    // The operator's own jobs source it (load_env): it is the operator's file. Root's jobs read
    // only named keys from it as text (read_env), so nothing in a file the operator account can
    // write ever runs as root.
    const root = [SHIP, RECONCILE, PREFIX_EXPORT, 'makrai-email-scan.sh', SYNTHETIC, USAGE_REPORT];
    for (const f of [OFFSITE, RESTORE, ...root]) {
      const lines = code(f);
      const joined = lines.join('\n');
      expect(joined, `${f} must source ${LIB}`).toMatch(/\.\s+"?\$[A-Za-z_{}]+\/makrai-lib\.sh"?/);
      if (root.includes(f)) {
        expect(lines.some((l) => /^read_env( [A-Z_]+)+$/.test(l)), `${f} must call read_env with its keys`).toBe(true);
        expect(joined, `${f} runs as root and must not source .env`).not.toMatch(/\bload_env\b/);
        // The library is the only file a root script sources.
        const sourced = lines.filter((l) => /^(\.|source)\s/.test(l) && !/makrai-lib\.sh"?$/.test(l));
        expect(sourced, `${f} sources something other than the library`).toEqual([]);
      } else {
        expect(lines.some((l) => l === 'load_env'), `${f} must call load_env`).toBe(true);
      }
      const direct = lines.filter((l) => /\.env\b/.test(l));
      expect(direct, `${f} reads .env directly instead of through the library: ${direct.join(' | ')}`).toEqual([]);
    }
  });

  it('reads .env for root as text: read_env neither sources, evals nor expands what it reads', () => {
    const lib = code(LIB);
    const start = lib.indexOf('read_env() {');
    expect(start, `${LIB} does not define read_env()`).toBeGreaterThan(-1);
    const end = lib.findIndex((l, i) => i > start && l === '}');
    expect(end).toBeGreaterThan(start);
    const joined = lib.slice(start, end + 1).join('\n');
    expect(joined).not.toMatch(/(^|[\s;])(eval|source)\s/);
    expect(joined).not.toMatch(/(^|[\s;])\.\s+["$\/]/);
    expect(joined, 'values are assigned with printf -v, never by an expansion of the line').toMatch(/printf -v "\$key" '%s' "\$val"/);
  });

  it("runs auditlog.mjs only from root's installed copy, never from the operator's checkout", () => {
    // /srv/makrai/app is the operator's; a root job that runs code from it runs the
    // operator's code. The staged install puts auditlog.mjs and integrity-hash.mjs in
    // /usr/local/lib/makrai, root-owned, and that is what is mounted.
    for (const f of [SHIP, RECONCILE]) {
      const joined = text(f);
      expect(joined).toContain('readonly OPS=/usr/local/lib/makrai');
      expect(joined).toMatch(/-v "\$OPS:\/ops:ro"/);
      expect(joined, `${f} must not reach into the checkout`).not.toContain('/srv/makrai/app/ops');
      expect(joined, 'the image must already be on the host').toContain('--pull never');
    }
  });

  it('runs python3 isolated everywhere, so a json.py in the working directory is never imported (scripts F3, S-F3)', () => {
    // `python3 -c` puts the working directory first on sys.path; -I drops it and ignores the
    // PYTHON* variables. Every call is checked, not every line: two on one line, or on a
    // backslash-joined pipeline (code() joins those), each need it.
    const unisolated = (line: string): number => [...line.matchAll(/\bpython3\b/g)].filter((m) => !/^ -I\b/.test(line.slice((m.index ?? 0) + 7))).length;
    expect(unisolated("a | python3 -I -c 'x' | python3 -c 'import json'"), 'the second call on the line').toBe(1);
    expect(unisolated("a | python3 -I -c 'x' | python3 -I -c 'y'")).toBe(0);
    let calls = 0;
    const bad: string[] = [];
    for (const f of hostScripts()) {
      for (const l of code(f)) {
        calls += [...l.matchAll(/\bpython3\b/g)].length;
        if (unisolated(l) > 0) bad.push(`${f}: ${l.slice(0, 100)}`);
      }
    }
    expect(calls, 'no python3 call found, so this would pass vacuously').toBeGreaterThanOrEqual(4);
    expect(bad).toEqual([]);
  });

  it('the README reads the audit-log target as the jobs do, checks it, and ends rsync\'s options with -- (S-F2)', () => {
    const lines = readHost('README.md').split('\n').filter((l) => /\brsync\b/.test(l) && /OFFSITE_AUDIT_TARGET/.test(l));
    expect(lines.length, 'no README command lists the box').toBeGreaterThan(0);
    for (const l of lines) {
      expect(l).toContain('read_env OFFSITE_AUDIT_TARGET');
      expect(l).toContain('[A-Za-z0-9][A-Za-z0-9._-]*@[A-Za-z0-9][A-Za-z0-9.-]*:');
      expect(l).toMatch(/ -- "\$OFFSITE_AUDIT_TARGET"/);
      expect(l).not.toMatch(/sed -n 's\/\^OFFSITE_AUDIT_TARGET/);
    }
  });

  it("the audit-log jobs refuse a target that rsync could read as an option, and end rsync's options with -- (scripts F2)", () => {
    const re = "target_re='^[A-Za-z0-9][A-Za-z0-9._-]*@[A-Za-z0-9][A-Za-z0-9.-]*:([A-Za-z0-9._-]+/)*$'";
    for (const f of [SHIP, RECONCILE, PREFIX_EXPORT]) {
      expect(code(f), `${f} must validate the target with the anchored expression`).toContain(re);
      const syncs = code(f).filter((l) => /\brsync\b/.test(l));
      expect(syncs.length, `${f} calls rsync`).toBeGreaterThan(0);
      expect(syncs.filter((l) => !/ -- /.test(l)), `${f}: an rsync call without --`).toEqual([]);
    }
  });

  it('every ops/host script is executable, as committed', () => {
    const plain = hostScripts().filter((f) => (statSync(path.join(HOST_DIR, f)).mode & 0o111) === 0);
    expect(plain, 'commit these with mode 100755 (git update-index --chmod=+x)').toEqual([]);
  });
});

describe('the off-site copy', () => {
  it('mirrors backup files only, over the pinned ssh, and pings its own check', () => {
    const joined = text(OFFSITE);
    expect(joined).toContain("--include='makrai-*.sql.gz.gpg'");
    expect(joined).toContain("--exclude='*'");
    expect(joined).toContain('--delete');
    expect(joined).toContain('SRC=/srv/makrai/backups/');
    expect(joined).toContain('"$OFFSITE_TARGET"');
    expect(joined).toContain('-e "$OFFSITE_SSH"');
    expect(joined, 'a success must reach the dead-man check').toMatch(/\bping_ok HC_OFFSITE_PING_URL\b/);
    expect(joined, 'a failure must reach it as /fail').toMatch(/\bping_fail HC_OFFSITE_PING_URL\b/);
    expect(joined, 'a failure must also alert').toMatch(/\balert\b/);
    expect(joined, 'the EXIT trap is what runs the failure path').toContain('trap on_exit EXIT');
  });

  it.each([[OFFSITE], [RESTORE]])('%s: its exit handler keeps going when a log write fails', (file) => {
    // Under errexit, the first `log` that fails (a full disk) would end the
    // handler before it pinged /fail or sent the alert.
    const lines = code(file);
    const at = lines.indexOf('trap - EXIT');
    expect(at, 'no `trap - EXIT` in the handler').toBeGreaterThan(-1);
    expect(lines.slice(at, at + 4), 'errexit must be off right after the trap is cleared').toContain('set +e');
  });

  it('reaches the audit-log sub-account on port 23, with its own key, and only a pinned host key', () => {
    // Root's own key, never the operator's, and StrictHostKeyChecking=yes against
    // root's known_hosts, where the runbook pins the sub-account's host key once.
    const lib = text(LIB);
    expect(lib).toContain(
      'readonly AUDITLOG_SSH="ssh -p 23 -i /root/.ssh/makrai_auditlog -o BatchMode=yes -o IdentitiesOnly=yes ' +
        '-o StrictHostKeyChecking=yes -o UserKnownHostsFile=/root/.ssh/known_hosts"',
    );
    for (const f of [SHIP, RECONCILE, PREFIX_EXPORT]) {
      const joined = text(f);
      expect(joined, `${f} must reach the box with -e "$AUDITLOG_SSH"`).toContain('-e "$AUDITLOG_SSH"');
      expect(joined, `${f} must not use the operator's key`).not.toContain('OFFSITE_SSH');
      expect(joined, `${f} must not weaken host-key checking`).not.toMatch(/StrictHostKeyChecking=(no|accept-new)/);
    }
  });

  it('reaches the Storage Box on port 23, with its own key, without prompting', () => {
    // The restore test uses the same string, so the two cannot disagree.
    const lib = text(LIB);
    expect(lib).toContain('ssh -p 23 -i $HOME/.ssh/makrai_offsite -o BatchMode=yes');
    expect(lib).toContain('-o StrictHostKeyChecking=yes');
    expect(text(RESTORE)).toContain('-e "$OFFSITE_SSH"');
  });

  it('checks, on the line right before rsync, that a settled nightly backup is listed', () => {
    // `rsync --delete` makes the box match the source. From a source with nothing
    // to send it deletes every remote backup, and the run can still report success.
    // "Nothing to send" is wider than an empty directory: a directory holding only
    // a hand-named file sends nothing the restore test can use, and one holding only
    // tonight's nightly, still inside the 2-minute window, sends nothing at all,
    // because rsync is told to leave that file out. So the guard counts the exact
    // nightly names that are not on the fresh list. The copy may wait 30 minutes and
    // then sleep 125 s, so the guard reads the list taken after the wait, and
    // nothing may sit between it and rsync.
    const lines = code(OFFSITE);
    const sync = lines.findIndex((l) => /rsync -a --delete/.test(l));
    expect(sync, 'no rsync line').toBeGreaterThan(0);
    const guard = lines[sync - 1];
    expect(guard, 'the line before rsync must be the guard').toMatch(
      /^\[ "\$\(printf '%s\\n' "\$\{all\[@\]\}" \| grep -E '[^']+' \| grep -cvxF -f <\(printf '%s\\n' "\$\{fresh\[@\]\}"\) \|\| true\)" -gt 0 \] \|\| \{ NOTE="[^"]+"; log "ERROR: .*exit 1; \}$/,
    );
    expect(guard, 'the guard must count exact nightly names, the restore test\'s filter').toContain(`grep -E '${NIGHTLY}'`);
    expect(
      lines.findIndex((l) => COPY_LINES.all[0].test(l)),
      'the list the guard reads must be taken before it',
    ).toBeLessThan(sync - 1);
    expect(
      lines.findIndex((l) => COPY_LINES.fresh[0].test(l)),
      'the fresh list the guard subtracts must be taken before it',
    ).toBeLessThan(sync - 1);
    expect(lines.filter((l) => /-print -quit/.test(l)), 'the early, stale guard must be gone').toEqual([]);
  });

  it('does not run rsync when nothing is listed, and fails with the reason', () => {
    const r = rsyncRun('user@host:', copySteps(['all', 'fresh', 'excludes', 'guard', 'rsync']), []);
    expect(r.status, 'must exit non-zero so on_exit sends /fail and the alert').toBe(1);
    expect(r.calls, 'rsync must not have run').toEqual([]);
    expect(r.note).toBe('no backup to mirror');
    expect(r.logs.some((l) => l.startsWith('ERROR: no settled nightly backup in'))).toBe(true);
  });

  it('counts only backup files when it decides the source is empty', () => {
    // The backup's plaintext temporary is never mirrored and must not make an
    // otherwise empty directory look populated.
    const r = rsyncRun('user@host:', copySteps(['all', 'fresh', 'excludes', 'guard', 'rsync']), [
      { name: '.makrai-20261009-000001.sql.gz.tmp', ageMin: 60 },
    ]);
    expect(r.status).toBe(1);
    expect(r.calls).toEqual([]);
  });

  // The guard's steps, then rsync: what a run does when the directory holds this.
  const guarded = (backups: { name: string; ageMin: number }[]) =>
    rsyncRun('user@host:', copySteps(['all', 'fresh', 'excludes', 'guard', 'rsync']), backups);
  const NIGHT_OLD = 'makrai-20261008-000001.sql.gz.gpg';
  const NIGHT_NEW = 'makrai-20261009-000001.sql.gz.gpg';
  const MANUAL = 'makrai-manual.sql.gz.gpg';

  it('does not run rsync when the only backup is hand-named', () => {
    // The listing matches makrai-*.sql.gz.gpg, so a hand-named file is listed. It is
    // not a nightly, and rsync would send it and delete every remote nightly.
    const r = guarded([{ name: MANUAL, ageMin: 600 }]);
    expect(r.status, 'must exit non-zero so on_exit sends /fail and the alert').toBe(1);
    expect(r.calls, 'rsync must not have run').toEqual([]);
    expect(r.note).toBe('no backup to mirror');
    expect(r.logs.some((l) => l.startsWith('ERROR: no settled nightly backup in'))).toBe(true);
  });

  it('does not run rsync when the only nightly was written in the last 2 minutes', () => {
    // rsync is told to leave a fresh file out, so it would send nothing and delete
    // the remote nightlies, and only afterwards would the newest-backup check fail.
    const r = guarded([{ name: NIGHT_NEW, ageMin: 1 }]);
    expect(r.status).toBe(1);
    expect(r.calls, 'rsync must not have run').toEqual([]);
    expect(r.note).toBe('no backup to mirror');
  });

  it('does not run rsync when the only nightly is fresh and a hand-named file is old', () => {
    // Each half alone is an exact name or a settled file; neither is both.
    const r = guarded([
      { name: NIGHT_NEW, ageMin: 1 },
      { name: MANUAL, ageMin: 600 },
    ]);
    expect(r.status).toBe(1);
    expect(r.calls).toEqual([]);
  });

  it.each([
    ['one settled nightly', [{ name: NIGHT_OLD, ageMin: 600 }]],
    ['a settled nightly and a fresh one', [{ name: NIGHT_OLD, ageMin: 600 }, { name: NIGHT_NEW, ageMin: 1 }]],
    ['a settled nightly and a hand-named file', [{ name: NIGHT_OLD, ageMin: 600 }, { name: MANUAL, ageMin: 600 }]],
  ])('runs rsync when the directory holds %s', (_label, backups) => {
    const r = guarded(backups);
    expect(r.status).toBe(0);
    expect(r.calls.length, 'rsync must have run once').toBe(1);
  });
});

/**
 * The off-site target comes from the server .env in two shapes, and both occur:
 *
 *   user@host:        an empty path, which means the sub-account's home. The
 *                     Storage Box maps that to its base directory.
 *   user@host:dir/    a named directory.
 *
 * A script that builds a file path from the target must not turn the first into
 * `user@host:/`, which names the root of the box rather than the home. That is
 * what `"${OFFSITE_TARGET%/}/"` did. Reading the script text cannot catch it, so
 * these tests run the scripts' own rsync lines, with a stand-in `rsync` that
 * records its arguments, once per shape.
 */
const FAKE_RSYNC = `#!/usr/bin/env bash
printf '%s\\n' "$*" >> "$RECORD"
case "$*" in
  *--list-only*)
    echo "drwx------          4,096 2026/10/08 00:00:45 ."
    echo "-rw-------          1,234 2026/10/08 00:00:45 makrai-20261008-000001.sql.gz.gpg" ;;
esac
exit "\${FAKE_RSYNC_RC:-0}"
`;

/**
 * Runs the given script lines, in order, with `rsync` replaced, and with a
 * stand-in `log` and a trap that records `NOTE`, as the script's own `log` and
 * `on_exit` would. Returns each rsync call's arguments, the exit status, what was
 * logged, the failure note, and the source directory used. `backups` are files
 * created in that source directory, `ageMin` minutes old.
 */
function rsyncRun(
  target: string,
  lines: string[],
  backups: { name: string; ageMin: number }[] = [],
  extraEnv: Record<string, string> = {},
): { calls: string[][]; src: string; status: number; logs: string[]; note: string } {
  const dir = mkdtempSync(path.join(tmpdir(), 'ops-host-'));
  try {
    mkdirSync(path.join(dir, 'bin'));
    mkdirSync(path.join(dir, 'work'));
    mkdirSync(path.join(dir, 'src'));
    for (const b of backups) {
      const f = path.join(dir, 'src', b.name);
      writeFileSync(f, 'x');
      const t = new Date(Date.now() - b.ageMin * 60_000);
      utimesSync(f, t, t);
    }
    const fake = path.join(dir, 'bin', 'rsync');
    writeFileSync(fake, FAKE_RSYNC);
    chmodSync(fake, 0o755);
    const record = path.join(dir, 'record');
    const driver = path.join(dir, 'driver.sh');
    writeFileSync(
      driver,
      [
        'set -Eeuo pipefail',
        `. "${path.resolve(HOST_DIR, LIB)}"`,
        'OFFSITE_TARGET=$1',
        `WORK="${dir}/work"`,
        `SRC="${dir}/src/"`,
        'NOTE=',
        'log() { printf "%s\\n" "$*" >> "$RECORD.log"; }',
        `trap 'printf "%s" "$NOTE" > "$RECORD.note"' EXIT`,
        ...lines.map((_, i) => `eval "$LINE_${i}"`),
      ].join('\n'),
    );
    // A minimal environment, on purpose. NODE_ENV is only here because this
    // project's ProcessEnv type requires it.
    const env: NodeJS.ProcessEnv = {
      NODE_ENV: 'test',
      PATH: `${path.join(dir, 'bin')}:${process.env.PATH ?? ''}`,
      HOME: dir,
      RECORD: record,
      ...extraEnv,
    };
    lines.forEach((l, i) => (env[`LINE_${i}`] = l));
    let status = 0;
    try {
      execFileSync('bash', [driver, target], { env, stdio: 'pipe' });
    } catch (e) {
      status = (e as { status?: number }).status ?? -1;
    }
    const read = (f: string): string => (existsSync(f) ? readFileSync(f, 'utf8') : '');
    return {
      calls: read(record).trim().split('\n').filter(Boolean).map((l) => l.split(' ')),
      src: `${dir}/src/`,
      status,
      logs: read(`${record}.log`).split('\n').filter(Boolean),
      note: read(`${record}.note`),
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Runs `script` after sourcing the library, with a stand-in `curl` that records argv and stdin. */
function runLib(script: string, extraEnv: Record<string, string>): { argv: string; stdin: string; status: number; stdout: string } {
  const dir = mkdtempSync(path.join(tmpdir(), 'ops-host-'));
  try {
    mkdirSync(path.join(dir, 'bin'));
    const fake = path.join(dir, 'bin', 'curl');
    writeFileSync(
      fake,
      `#!/usr/bin/env bash
{ echo CALL; printf '%s\\n' "$@"; } >> "$RECORD_ARGV"
for a in "$@"; do [ "$a" = "--config" ] && cat >> "$RECORD_STDIN"; done
case "$*" in *'%{http_code}'*) printf '\\n200' ;; esac
`,
    );
    chmodSync(fake, 0o755);
    const driver = path.join(dir, 'driver.sh');
    writeFileSync(driver, `. "${path.resolve(HOST_DIR, LIB)}"\nset +e\n${script}\necho "status=$?"\n`);
    const env: NodeJS.ProcessEnv = {
      NODE_ENV: 'test',
      PATH: `${path.join(dir, 'bin')}:${process.env.PATH ?? ''}`,
      HOME: dir,
      RECORD_ARGV: path.join(dir, 'argv'),
      RECORD_STDIN: path.join(dir, 'stdin'),
      ...extraEnv,
    };
    const out = execFileSync('bash', [driver], { env, stdio: 'pipe' }).toString();
    const read = (f: string): string => (existsSync(path.join(dir, f)) ? readFileSync(path.join(dir, f), 'utf8') : '');
    return { argv: read('argv'), stdin: read('stdin'), status: Number(/status=(\d+)/.exec(out)?.[1]), stdout: out };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe('the shared library at run time', () => {
  // Sentinels: unmistakable strings, so a leak into argv cannot be a coincidence.
  const URL_SENTINEL = 'https://hc.invalid/ping-sentinel-7f3a';
  const KEY_SENTINEL = 'k'.repeat(24); // built, not a literal: keeps secret scanners quiet
  const TO_SENTINEL = 'owner-sentinel@example.invalid';
  const FROM_SENTINEL = 'sender-sentinel@example.invalid';
  const mail = {
    RESEND_API_KEY: KEY_SENTINEL,
    ADMIN_EMAIL: TO_SENTINEL,
    EMAIL_FROM_ADDRESS: FROM_SENTINEL,
  };

  it.each([
    ['ping_ok', URL_SENTINEL],
    ['ping_fail', `${URL_SENTINEL}/fail`],
  ])('%s sends the URL on stdin and not in argv', (fn, expected) => {
    const r = runLib(`${fn} HC_X_PING_URL`, { HC_X_PING_URL: URL_SENTINEL });
    expect(r.status).toBe(0);
    expect(r.argv, 'the URL reached curl as an argument').not.toContain('ping-sentinel');
    expect(r.argv).toContain('--config');
    expect(r.stdin).toBe(`url = "${expected}"\n`);
  });

  it('a ping with the variable unset, or a URL that cannot go in a config, calls nothing and returns 1', () => {
    expect(runLib('ping_ok HC_UNSET_PING_URL', {})).toMatchObject({ status: 1, argv: '' });
    // A quote or a newline in the value would end the string and let it add
    // config lines of its own (`output = ...`).
    for (const bad of ['https://hc.invalid/a"b', 'https://hc.invalid/a\nb', 'https://hc.invalid/a b', 'https://hc.invalid/a\\b']) {
      expect(runLib('ping_ok HC_X_PING_URL', { HC_X_PING_URL: bad }), JSON.stringify(bad)).toMatchObject({ status: 1, argv: '' });
    }
  });

  it('alert puts the key, the addresses and the subject on stdin and none of them in argv', () => {
    const r = runLib('alert "restore test FAILED: policies"', mail);
    expect(r.status).toBe(0);
    for (const secret of [KEY_SENTINEL, TO_SENTINEL, FROM_SENTINEL, 'restore test FAILED']) {
      expect(r.argv, `${secret} reached curl as an argument`).not.toContain(secret);
    }
    expect(r.argv, 'the only header in argv is the content type').toContain('Content-Type: application/json');
    expect(r.stdin).toContain(`header = "Authorization: Bearer ${KEY_SENTINEL}"`);

    // The body travels as `data = "<json>"`, with the quoting a curl config needs.
    const line = r.stdin.split('\n').find((l) => l.startsWith('data = "'));
    expect(line, 'no data line on stdin').toBeDefined();
    const unquoted = (line as string).slice('data = "'.length, -1).replace(/\\(["\\])/g, '$1');
    const body = JSON.parse(unquoted) as { from: string; to: string[]; subject: string; text: string };
    expect(body.from).toBe(FROM_SENTINEL);
    expect(body.to).toEqual([TO_SENTINEL]);
    expect(body.subject).toMatch(/^\[makrai\] restore test FAILED: policies on \S+/);
    expect(body.text, 'the body is fixed text with no data in it').toBe(
      'A scheduled job on this host reported a failure. Read its log on the host. This message carries no data.',
    );
  });

  it('alert without its mail settings sends nothing and still returns 0', () => {
    expect(runLib('alert "x"', {})).toMatchObject({ status: 0, argv: '' });
  });
});

/** The off-site copy's own lines, by role, in the order the script runs them. */
const COPY_LINES: Record<string, [RegExp, string]> = {
  all: [/^mapfile -t all /, 'list of local backups'],
  fresh: [/^mapfile -t fresh /, 'list of files written in the last 2 minutes'],
  excludes: [/^excludes=\(\)/, 'exclusion arguments'],
  guard: [/^\[ "\$\(printf '%s\\n' "\$\{all\[@\]\}" \| grep -E '\^makrai-/, 'check that a settled nightly backup is listed'],
  rsync: [/rsync -a --delete/, 'rsync'],
  skipped: [/^for f in "\$\{fresh\[@\]\}"; do log "Skipped /, 'report of skipped files'],
  newestName: [/^newest=\$\(/, 'choice of the newest nightly backup'],
  newest: [/newest backup not copied: still being written/, 'check that the newest backup was copied'],
  complete: [/^log "Off-site copy complete/, 'completion log'],
  ping: [/^if ping_ok HC_OFFSITE_PING_URL; then$/, 'success ping'],
};

/** The roles in the order the script runs them. Tests that run the lines use this order. */
const COPY_ORDER = ['all', 'fresh', 'excludes', 'guard', 'rsync', 'skipped', 'newestName', 'newest', 'complete', 'ping'];
function copySteps(roles: string[]): string[] {
  return roles.map((role) => {
    const [re, what] = COPY_LINES[role];
    const hit = code(OFFSITE).find((l) => re.test(l));
    expect(hit, `no ${what} line found in ${OFFSITE}`).toBeDefined();
    return hit as string;
  });
}

describe('the off-site target', () => {
  const NAME = 'makrai-20261008-000001.sql.gz.gpg';
  const forms = [
    // [target as in .env, what the restore lists, what it fetches, what the copy mirrors to]
    ['user@host:', 'user@host:', `user@host:${NAME}`, 'user@host:'],
    ['user@host:dir/', 'user@host:dir/', `user@host:dir/${NAME}`, 'user@host:dir/'],
    ['user@host:dir', 'user@host:dir/', `user@host:dir/${NAME}`, 'user@host:dir'],
  ];

  it.each(forms)('the restore test lists and fetches from %s', (target, listed, fetched) => {
    const lines = code(RESTORE);
    const find = (re: RegExp, what: string): string => {
      const hit = lines.find((l) => re.test(l));
      expect(hit, `no ${what} line found in ${RESTORE}`).toBeDefined();
      return hit as string;
    };
    const { calls } = rsyncRun(target, [
      find(/^TARGET=/, 'target-building'),
      find(/rsync --list-only/, 'listing'),
      // NEWEST is set by the listing line; the fetch line uses it.
      find(/rsync -t /, 'fetch'),
    ]);
    expect(calls.length, 'expected one listing and one fetch').toBe(2);
    expect(calls[0].at(-1), 'what the restore test lists').toBe(listed);
    expect(calls[1].at(-2), 'what the restore test fetches').toBe(fetched);
  });

  it.each(forms)('the off-site copy mirrors to %s exactly as written', (target, _l, _f, mirrored) => {
    const { calls, src } = rsyncRun(target, copySteps(['fresh', 'excludes', 'rsync']));
    expect(calls.length).toBe(1);
    expect(calls[0].at(-1), 'the destination').toBe(mirrored);
    expect(calls[0].at(-2), 'the source').toBe(src);
  });
});

describe('the off-site copy and a backup that is still being written', () => {
  const OLD = 'makrai-20261008-000001.sql.gz.gpg';

  // The copy's own lines, run in order against a stand-in rsync: what it leaves out,
  // what it says it did, and whether it fails.
  const run = (backups: { name: string; ageMin: number }[]) =>
    rsyncRun('user@host:', copySteps(COPY_ORDER.filter((role) => role !== 'ping')), backups);
  const excluded = (calls: string[][]): string[] => calls[0].filter((a) => a.startsWith('--exclude=/'));
  // rsync applies the first rule that matches. An exclusion placed after the
  // include never applies: the fresh file is copied while the log still says
  // "Skipped". So position in the argument list matters, not only presence.
  const excludesFirst = (args: string[]): boolean => {
    const include = args.indexOf('--include=makrai-*.sql.gz.gpg');
    const last = args.reduce((acc, a, i) => (a.startsWith('--exclude=/') ? i : acc), -1);
    return include > -1 && last > -1 && last < include;
  };
  const NEWER = 'makrai-20261009-000001.sql.gz.gpg';

  it('copies every file and reports the count when nothing was written in the last 2 minutes', () => {
    const r = run([
      { name: OLD, ageMin: 60 },
      { name: NEWER, ageMin: 30 },
    ]);
    expect(r.status).toBe(0);
    expect(excluded(r.calls)).toEqual([]);
    expect(r.logs).toContain('Off-site copy complete: 2 backup file(s) mirrored.');
    expect(r.logs.filter((l) => l.startsWith('Skipped'))).toEqual([]);
  });

  it('skips, and names, a file written less than 2 minutes ago, and counts only what it mirrored', () => {
    // The backup script writes its .gpg in place, so at 00:30 a long run could
    // leave a half-written file that the copy would send. rsync is told to
    // exclude anything touched in the last two minutes, by name, at the top level.
    // Here the fresh one is not the newest, so the run is still a success.
    const r = run([
      { name: OLD, ageMin: 1 },
      { name: NEWER, ageMin: 60 },
    ]);
    expect(excluded(r.calls)).toEqual([`--exclude=/${OLD}`]);
    expect(excludesFirst(r.calls[0]), 'the exclusion must come before the include').toBe(true);
    expect(r.logs.some((l) => l.startsWith(`Skipped ${OLD}:`))).toBe(true);
    expect(r.logs).toContain('Off-site copy complete: 1 backup file(s) mirrored.');
    expect(r.status).toBe(0);
  });

  it('fails, with the reason, when the file it skipped is the newest backup', () => {
    // The newest backup is the one the 01:00 restore test needs. Skipping it, and
    // then pinging success, would hide a day of off-site lag.
    const r = run([
      { name: OLD, ageMin: 60 },
      { name: NEWER, ageMin: 1 },
    ]);
    expect(r.status, 'must exit non-zero so on_exit sends /fail and the alert').toBe(1);
    expect(r.note).toBe('newest backup not copied: still being written');
    expect(excluded(r.calls)).toEqual([`--exclude=/${NEWER}`]);
    expect(excludesFirst(r.calls[0]), 'the exclusion must come before the include').toBe(true);
    expect(r.logs.some((l) => l.startsWith(`Skipped ${NEWER}:`))).toBe(true);
    expect(r.logs.some((l) => l.startsWith('ERROR: newest backup not copied'))).toBe(true);
    expect(r.logs.some((l) => l.startsWith('Off-site copy complete')), 'must not claim completion').toBe(false);
  });

  it('judges "newest" by the nightly name, so a hand-named file cannot hide a fresh nightly', () => {
    // makrai-manual.sql.gz.gpg sorts after every dated name. Taken as the newest, it
    // would leave a fresh nightly as "not the newest": skipped, named, and then
    // reported as a success, which is the silent day of off-site lag again.
    const r = run([
      { name: OLD, ageMin: 60 },
      { name: NEWER, ageMin: 1 },
      { name: 'makrai-manual.sql.gz.gpg', ageMin: 600 },
    ]);
    expect(r.status, 'the fresh nightly is the newest backup: the run must fail').toBe(1);
    expect(r.note).toBe('newest backup not copied: still being written');
    expect(excluded(r.calls)).toEqual([`--exclude=/${NEWER}`]);
  });

  it('a fresh hand-named file is skipped and reported, and is not a failure', () => {
    const r = run([
      { name: OLD, ageMin: 60 },
      { name: NEWER, ageMin: 30 },
      { name: 'makrai-manual.sql.gz.gpg', ageMin: 1 },
    ]);
    expect(r.status).toBe(0);
    expect(excluded(r.calls)).toEqual(['--exclude=/makrai-manual.sql.gz.gpg']);
    expect(r.logs.some((l) => l.startsWith('Skipped makrai-manual.sql.gz.gpg:'))).toBe(true);
    expect(r.logs).toContain('Off-site copy complete: 2 backup file(s) mirrored.');
  });

  it('runs its steps in order: lists, excludes, guard, rsync, skip report, newest check, completion, ping', () => {
    // A step in the wrong place can pass every presence check: a newest check after
    // the completion log still fails the run but claims completion first, and one
    // after the success ping sends /fail after a success.
    const lines = code(OFFSITE);
    const at = COPY_ORDER.map((role) => {
      const [re, what] = COPY_LINES[role];
      const i = lines.findIndex((l) => re.test(l));
      expect(i, `no ${what} line`).toBeGreaterThan(-1);
      return { role, i };
    });
    const wrong = at.filter((x, k) => k > 0 && x.i <= at[k - 1].i).map((x) => `${x.role} is not after the step before it`);
    expect(wrong, `the steps are out of order: ${at.map((x) => `${x.role}@${x.i}`).join(' ')}`).toEqual([]);
  });

  it('puts the reason in the subject of the alert it sends', () => {
    // The mail is what the owner reads first. "off-site copy FAILED" alone does not
    // say whether the copy broke or the newest backup was merely too fresh.
    const joined = text(OFFSITE);
    expect(joined).toContain('alert "off-site copy FAILED${NOTE:+: ${NOTE}}"');
    expect(code(OFFSITE), 'NOTE starts empty, before the handler is installed').toContain('NOTE=');
  });

  it('after a wait, sleeps until the backup it waited for is past the 2-minute window', () => {
    // pgrep sees the backup end within a minute of its last write, so without this
    // the file is always younger than 2 minutes and is skipped: a day of off-site
    // lag, and (before the newest-backup check) no signal at all.
    const lines = code(OFFSITE);
    const settle = lines.findIndex((l) => /^\[ "\$waited" -eq 0 \] \|\| sleep \d+$/.test(l));
    expect(settle, 'no settle sleep that runs only after a wait').toBeGreaterThan(-1);
    const seconds = Number(/sleep (\d+)$/.exec(lines[settle])?.[1]);
    const windowMin = Number(/-mmin -(\d+)/.exec(lines.join('\n'))?.[1]);
    expect(windowMin, 'the freshness window is 2 minutes').toBe(2);
    expect(seconds, 'must outlast the freshness window').toBeGreaterThan(windowMin * 60);
    expect(lines.indexOf('done'), 'the settle sleep comes after the wait loop').toBeLessThan(settle);
    const firstList = lines.findIndex((l) => COPY_LINES.all[0].test(l));
    expect(settle, 'and before the files are listed').toBeLessThan(firstList);
  });

  it('waits for a running makrai-backup.sh, for at most 30 minutes, then fails', () => {
    const joined = text(OFFSITE);
    expect(joined).toContain("pgrep -f 'makrai-backup\\.sh'");
    expect(joined).toMatch(/^readonly BACKUP_WAIT_MIN=30$/m);
    expect(joined).toContain('sleep 60');
    expect(joined).toContain('-mmin -2');
    // Too long a wait is a failure like any other: exit 1 runs on_exit, which
    // sends /fail and the alert.
    expect(joined).toMatch(/\[ "\$waited" -ge "\$BACKUP_WAIT_MIN" \]/);
    // The wait comes before the mirror.
    expect(joined.indexOf('pgrep'), 'pgrep must come before rsync').toBeLessThan(joined.indexOf('rsync -a'));
  });
});

describe('the off-site copy and the deletion limit', () => {
  // The guard cannot see a source that has shrunk but is not empty (a mount that
  // dropped, with tonight's file written into the bare mount point). `--max-delete`
  // is the structural cap: one rotation removes one or two files, so a run that
  // would remove more is stopped by rsync (exit 25) and fails loudly.
  const nightlies = [
    { name: 'makrai-20261008-000001.sql.gz.gpg', ageMin: 600 },
    { name: 'makrai-20261009-000001.sql.gz.gpg', ageMin: 300 },
  ];
  const run = (env: Record<string, string> = {}) =>
    rsyncRun('user@host:', copySteps(COPY_ORDER.filter((role) => role !== 'ping')), nightlies, env);

  it('tells rsync to delete at most 3 files in one run', () => {
    const r = run();
    expect(r.status).toBe(0);
    expect(r.calls.length).toBe(1);
    expect(r.calls[0], 'the mirror must carry the cap').toContain('--max-delete=3');
    expect(r.calls[0]).toContain('--delete');
    expect(r.logs).toContain('Off-site copy complete: 2 backup file(s) mirrored.');
  });

  it('fails when rsync stops the deletions (exit 25), says why, and does not claim completion', () => {
    const r = run({ FAKE_RSYNC_RC: '25' });
    expect(r.status, 'exit 25 must not be swallowed: on_exit sends /fail and the alert only on non-zero').toBe(25);
    expect(r.note, 'the alert subject is built from NOTE').toBe('off-site deletions exceeded limit');
    expect(r.logs.some((l) => l.startsWith('ERROR: off-site deletions exceeded limit'))).toBe(true);
    expect(r.logs.some((l) => l.startsWith('Off-site copy complete')), 'must not claim completion').toBe(false);
  });

  it('fails on any other rsync error too, with no limit reason', () => {
    const r = run({ FAKE_RSYNC_RC: '23' });
    expect(r.status).toBe(23);
    expect(r.note, 'only exit 25 means the limit stopped the deletions').toBe('');
    expect(r.logs.some((l) => l.startsWith('Off-site copy complete'))).toBe(false);
  });
});

/** The text of a runbook section: from its heading to the next heading or rule. */
function section(markdown: string, heading: string): string {
  const lines = markdown.split('\n');
  const start = lines.findIndex((l) => l.startsWith(heading));
  expect(start, `no section "${heading}" in the runbook`).toBeGreaterThan(-1);
  const end = lines.findIndex((l, i) => i > start && (/^#{1,3} /.test(l) || l === '---'));
  return lines.slice(start, end === -1 ? undefined : end).join('\n');
}

/** Lines inside ``` fences: what a reader copies and runs. */
function fenced(markdown: string): string[] {
  const out: string[] = [];
  let inFence = false;
  for (const line of markdown.split('\n')) {
    if (line.trimStart().startsWith('```')) {
      inFence = !inFence;
      continue;
    }
    if (inFence) out.push(line);
  }
  return out;
}

describe('the runbook and the README', () => {
  const RUNBOOK = readFileSync('docs/runbooks/backup-restore.md', 'utf8');
  const README = readFileSync(path.join(HOST_DIR, 'README.md'), 'utf8');

  it('the install steps pre-create each new log, owned by the operator, without truncating one', () => {
    // The scripts create their logs as the operator, before any trap exists. If
    // the operator cannot create a file in /srv/makrai, the first run fails with
    // no ping, no alert and no output. `install ... /dev/null` would truncate a
    // log that exists, so each is guarded.
    const logs = [OFFSITE, RESTORE].map((f) => {
      const m = /^readonly LOG=(\S+)$/m.exec(text(f));
      expect(m, `no LOG constant in ${f}`).not.toBeNull();
      return (m as RegExpExecArray)[1];
    });
    expect(logs.length).toBe(2);
    for (const [name, doc] of [['the runbook', RUNBOOK], ['the README', README]] as const) {
      for (const log of logs) expect(doc, `${name} never mentions ${log}`).toContain(log);
      expect(doc, `${name} has no install command for the logs`).toContain(
        'install -m 600 -o <operator> -g <operator> /dev/null',
      );
      expect(doc, `${name} does not guard against truncating an existing log`).toMatch(/\[ -e "\$log" \] \|\|/);
    }
  });

  it.each([['### 4.2a'], ['### 4.5a']])('%s derives the roles from the migrations and names none', (heading) => {
    // The roles are whatever the migrations create. A list written into the
    // runbook would be wrong the day a migration adds one, and on a new cluster
    // that is the day it matters.
    const derive = /grep -hoE ('[^']+') \/srv\/makrai\/app\/prisma\/migrations/.exec(text(RESTORE));
    expect(derive, 'cannot find the restore test\'s role derivation').not.toBeNull();
    const code = fenced(section(RUNBOOK, heading)).join('\n');
    expect(code, `${heading} must derive roles with the same grep as the restore test`).toContain(
      `grep -hoE ${(derive as RegExpExecArray)[1]} prisma/migrations/*/migration.sql`,
    );
    expect(code, `${heading} names a role in a command`).not.toMatch(/makrai_(app|identity)\b/);
  });

  it('no runbook command displays the backup passphrase', () => {
    // Its only use in a command is the here-string that feeds gpg's file
    // descriptor 3. Anything else (grep, echo, cat of .env) prints it.
    const shown = fenced(RUNBOOK).filter((l) => /PASSPHRASE/.test(l) && !/3<<<"\$BACKUP_PASSPHRASE"/.test(l));
    expect(shown, `these commands can display the passphrase:\n  ${shown.join('\n  ')}`).toEqual([]);
    // The off-server copy is checked with a hidden prompt and the same descriptor.
    expect(fenced(RUNBOOK).join('\n')).toMatch(/read -rs [^\n]*\n[^]*3<<<"\$pp"/);
  });

  it('section 5 says what the copy skips and reports, what it does after a wait, and not to chain commands', () => {
    // Prose is hard-wrapped, so compare with whitespace collapsed.
    const doc = section(RUNBOOK, '## 5. Off-site copy').replace(/\s+/g, ' ');
    expect(doc).toContain('a further 125 seconds');
    expect(doc.toLowerCase()).toContain('immediately before `rsync`');
    expect(doc).toContain('names each in the log');
    // The guard counts settled nightlies, not files; the cap covers what it cannot see.
    expect(doc).toContain('only a hand-named file');
    expect(doc).toContain('`--max-delete=3`');
    expect(doc).toContain('off-site deletions exceeded limit');
    expect(doc, 'how a deliberate larger prune is run').toContain('A deliberate larger prune is run by hand');
    expect(doc).toContain('`--max-delete` raised for that one run');
    expect(doc).toContain('newest backup not copied: still being written');
    // pgrep -f matches any process whose command line names makrai-backup.sh,
    // and that includes the copy's own parent when both are chained in one line.
    expect(doc).toContain('never chained in one command line');
  });

  it('documents every field the restore test can print', () => {
    const script = text(RESTORE);
    const fields = new Set<string>();
    for (const m of script.matchAll(/\bfail (\w+)/g)) fields.add(m[1]);
    for (const m of script.matchAll(/\b(?:STAGE|FIELD)=(\w+)/g)) fields.add(m[1]);
    fields.delete('setup'); // listed with the others below, checked explicitly
    // The paragraph that defines `<field>`, not just any mention of a name in the
    // section: another paragraph can quote `interrupted` while the list lacks it.
    const doc = section(RUNBOOK, '## 6. Restore test');
    const definition = doc.split('\n\n').find((para) => para.startsWith('`<field>` is'));
    expect(definition, 'section 6 has no paragraph that defines `<field>`').toBeDefined();
    const missing = [...fields, 'setup'].filter((f) => !(definition as string).includes(`\`${f}\``));
    expect(fields.has('interrupted'), 'the parser did not find `interrupted`').toBe(true);
    expect(missing, `section 6 does not list these fields: ${missing.join(', ')}`).toEqual([]);
  });

  it('states the deploy window, and that a missing .env is caught by the absent ping', () => {
    // Prose is hard-wrapped, so compare with whitespace collapsed.
    const flat = (t: string): string => t.replace(/\s+/g, ' ');
    const doc = flat(section(RUNBOOK, '## 6. Restore test'));
    expect(doc).toContain('Do not deploy a migration between 00:00 and 01:10 UTC');
    expect(doc).toContain('MISMATCH migrations');
    expect(doc).toContain('Do not deploy a policy change between 00:00 and 01:10 UTC');
    expect(doc).toContain('MISMATCH policies');
    const all = flat(RUNBOOK);
    expect(all).toContain('A `.env` that cannot be loaded stops either job before its failure handler exists');
    expect(all).toContain('the dead-man check alerts on the absence');
  });
});

describe('the restore test', () => {
  it('stays off the live cluster', () => {
    const lines = code(RESTORE);
    const joined = lines.join('\n');
    expect(joined).not.toContain('docker_postgres_data');
    // Named makrai-restore-test-*, which is what the owner's post-check and the
    // cleanup both look for, and run under exactly that name.
    expect(joined).toMatch(/^NAME="makrai-restore-test-[^"]+"$/m);
    expect(joined).toContain('--name "$NAME"');
    expect(joined).toContain('docker rm -fv "$NAME"');
    expect(joined).toContain('--network none');
    expect(joined).toContain('--mount type=tmpfs,destination=/var/lib/postgresql/data');
    expect(joined).toContain('docker rm -fv');
    expect(joined).toContain("docker inspect -f '{{.Image}}' docker-postgres-1");

    // The container shares no storage and no port with another one. Checked on the
    // `docker run` line only: `-v` is also a psql flag.
    // The seal check's own runner (SEAL_RUN=(docker run ...), v0.6.0) is a different container, mounted
    // read-only and offline; ops-host-v060.test.ts holds its flags.
    const run = lines.filter((l) => /\bdocker run\b/.test(l) && !l.startsWith('SEAL_RUN=('));
    expect(run.length, 'expected exactly one docker run').toBe(1);
    expect(run[0]).not.toMatch(/--volumes-from|--volume\b|\s-v\s|--publish|\s-p\s|--privileged|--network (host|container)/);

    // The live container is read by one form only: a single-statement count. A
    // pattern that merely contained `SELECT` would let through a statement that
    // starts with SELECT and goes on to change data after a `;`, so the whole line
    // is anchored and no `;` can appear inside the statement. Its image is
    // inspected. That is all.
    const live = lines.filter((l) => l.includes('docker-postgres-1'));
    expect(live.length, 'the restore test never compares against the live cluster').toBeGreaterThan(0);
    const other = live.filter(
      (l) =>
        !/^\w+=\$\(docker exec docker-postgres-1 psql -U "\$POSTGRES_USER" -d "\$POSTGRES_DB" -Atc "SELECT count\(\*\) FROM [^";]*" 2>>"\$LOG"\)$/.test(l) &&
        !/docker inspect -f '\{\{\.Image\}\}' docker-postgres-1/.test(l),
    );
    expect(other, `these lines touch the live container other than with a one-count SELECT:\n  ${other.join('\n  ')}`).toEqual([]);
  });

  it('never prints a row', () => {
    const lines = code(RESTORE);
    const joined = lines.join('\n');

    // Stdout is rebound to the log before anything runs; the single result goes to fd 4.
    expect(joined).toContain('exec 4>&1 >>"$LOG" 2>&1');

    // Every psql either writes to the log, or returns one count that the script compares.
    const psql = lines.filter((l) => /\bpsql\b/.test(l));
    expect(psql.length, 'no psql invocation found').toBeGreaterThan(0);
    // v0.6.0 (the seal check and the growth figures): a restored row may also go (a) into a variable that
    // the script then checks or only logs as a number, (b) through psql_restored, whose every caller
    // captures it the same way, or (c) down a pipe into the offline seal check, whose output is counts
    // and ids. None of these reaches the session.
    const leaky = psql.filter(
      (l) =>
        !/\s>>"\$LOG" 2>&1$/.test(l) &&
        !/\$\(.*\bpsql\b.* -Atc "SELECT count\(\*\) FROM [^";]*" 2>>"\$LOG"\)/.test(l) &&
        !/^ORG_IDS=\$\(timeout --kill-after=10 300 docker exec "\$NAME" psql [^|;]* -c 'SELECT DISTINCT "orgId" FROM seals ORDER BY 1'\)$/.test(l) &&
        !/^SEAL_ROLE=\$\(timeout --kill-after=10 300 docker exec "\$NAME" psql [^|;]* -c 'SELECT rolsuper OR rolbypassrls FROM pg_roles WHERE rolname = current_user'\)$/.test(l) &&
        !/^SEAL_ROWS=\$\(timeout --kill-after=10 300 docker exec "\$NAME" psql [^|;]* -c 'SELECT count\(\*\) FROM seals'\)$/.test(l) &&
        !/^psql_restored\(\) \{ timeout 300 docker exec "\$NAME" psql [^|;]* -c "\$1"; \}$/.test(l) &&
        !/^CHECK_OUT=\$\(timeout --kill-after=10 300 docker exec -i "\$NAME" psql [^|;]* -f - <"\$WORK\/seal-plan\.sql" \| timeout --kill-after=10 300 "\$\{SEAL_RUN\[@\]\}" check\) \|\| CHECK_RC=\$\?$/.test(l),
    );
    const uncaptured = lines.filter((l) => /\bpsql_restored\b/.test(l) && !/^psql_restored\(\)/.test(l) && !/^\w+=\$\(psql_restored /.test(l));
    expect(uncaptured, `psql_restored output must be captured into a variable:\n  ${uncaptured.join('\n  ')}`).toEqual([]);
    expect(
      leaky,
      `these psql calls can print a row (or an error with row context) to the session:\n  ${leaky.join('\n  ')}`,
    ).toEqual([]);

    // The only echo that is not a log line is the result.
    const echoes = lines.filter((l) => /\becho\b/.test(l));
    const stray = echoes.filter(
      (l) => !/>>"\$LOG"/.test(l) && !/\becho "RESTORE (MATCH|MISMATCH [^"]+)" >&4$/.test(l),
    );
    expect(stray, `these echo lines can reach stdout:\n  ${stray.join('\n  ')}`).toEqual([]);
    expect(joined).toMatch(/echo "RESTORE MATCH" >&4/);
    expect(joined).toMatch(/echo "RESTORE MISMATCH [^"]+" >&4/);
  });

  it('restore creates every role a migration creates', () => {
    const joined = text(RESTORE);
    const derive =
      /grep -hoE '([^']+)' \/srv\/makrai\/app\/prisma\/migrations\/\*\/migration\.sql \| awk '\{print \$3\}' \| sort -u/;
    const m = derive.exec(joined);
    expect(m, 'the role derivation `grep -hoE ... migration.sql | awk ... | sort -u` is missing').not.toBeNull();
    const re = new RegExp(m![1]);

    const actual = new Set<string>();
    const derived = new Set<string>();
    for (const dir of readdirSync('prisma/migrations', { withFileTypes: true })) {
      const sql = path.join('prisma/migrations', dir.name, 'migration.sql');
      if (!dir.isDirectory() || !existsSync(sql)) continue;
      for (const line of readFileSync(sql, 'utf8').split('\n')) {
        const hit = re.exec(line);
        if (hit) derived.add(hit[0].split(/\s+/)[2]);
        const real = /^(?!\s*--).*\bCREATE\s+ROLE\s+"?([A-Za-z0-9_$]+)"?/i.exec(line);
        if (real) actual.add(real[1]);
      }
    }
    expect(actual.size, 'no CREATE ROLE found in prisma/migrations: the check would be vacuous').toBeGreaterThan(0);
    const missed = [...actual].filter((r) => !derived.has(r));
    expect(
      missed,
      `a migration creates ${missed.join(', ')} but the restore test's grep would not find it, so the ` +
        `restore would fail with "role does not exist" on a database that is fine`,
    ).toEqual([]);
    expect(joined, 'roles are created NOLOGIN').toMatch(/CREATE ROLE [^"]*NOLOGIN/);
  });

  it('restore starts the cluster as the backup owner', () => {
    // The dump carries ALTER ... OWNER TO <owner>, so a cluster whose superuser
    // is anyone else fails the restore on its first ownership statement.
    const joined = text(RESTORE);
    expect(joined).toContain('-e POSTGRES_USER="$POSTGRES_USER"');
    expect(joined).toContain('-e POSTGRES_DB="$POSTGRES_DB"');
  });

  it('restore gives the throwaway cluster a random password, never the real one', () => {
    // load_env exports the whole .env, including the production POSTGRES_PASSWORD.
    // A bare `-e POSTGRES_PASSWORD` would hand that to the throwaway container.
    const lines = code(RESTORE);
    const joined = lines.join('\n');
    // The name is built from parts only so a secret scanner does not read this
    // test's regex as an assignment.
    const pw = ['POSTGRES', 'PASSWORD'].join('_');
    expect(joined).toMatch(new RegExp(`${pw}="?\\$\\([^)]*/dev/urandom`));
    const real = lines.filter((l) => new RegExp(`${pw}="?\\$\\{?${pw}`).test(l));
    expect(real, `passes the real database password on: ${real.join(' | ')}`).toEqual([]);
  });

  it('restore requires non-zero users and organizations', () => {
    // A schema-only dump restores "successfully" and has no rows. Matching
    // policy and migration counts alone would call that a pass.
    const joined = text(RESTORE);
    for (const table of ['users', 'organizations']) {
      expect(joined, `no count of restored ${table}`).toMatch(
        new RegExp(`docker exec "\\$NAME" .*SELECT count\\(\\*\\) FROM ${table}"`),
      );
      expect(joined, `restored ${table} are not required to be above 0`).toMatch(
        new RegExp(`-gt 0 \\] \\|\\| fail ${table}\\b`),
      );
    }
  });

  it('compares policy and migration counts with the live cluster', () => {
    const joined = text(RESTORE);
    expect(joined).toMatch(/docker exec docker-postgres-1 .*SELECT count\(\*\) FROM pg_policies WHERE schemaname='public'/);
    expect(joined).toMatch(/docker exec docker-postgres-1 .*SELECT count\(\*\) FROM _prisma_migrations/);
    expect(joined).toMatch(/docker exec "\$NAME" .*SELECT count\(\*\) FROM pg_policies WHERE schemaname='public'/);
    expect(joined).toMatch(/docker exec "\$NAME" .*SELECT count\(\*\) FROM _prisma_migrations/);
    expect(joined).toMatch(/fail policies/);
    expect(joined).toMatch(/fail migrations/);
  });

  it('restore refuses a stale backup', () => {
    const lines = code(RESTORE);
    const joined = lines.join('\n');
    expect(joined, 'the age limit is 26 hours').toMatch(/^(readonly )?RESTORE_MAX_AGE_MIN=1560$/m);
    expect(joined).toMatch(/-gt "\$RESTORE_MAX_AGE_MIN" \] && fail age/);
  });

  it('writes the evidence line the rotation check reads, then a verdict as its last line', () => {
    const joined = text(RESTORE);
    expect(joined).toMatch(/log "fetched=\$\{?NEWEST\}? age_min=\$\{?AGE_MIN\}?"/);
    expect(joined).toContain('log "Restore test PASSED"');
    expect(joined).toMatch(/log "Restore test FAILED: \$\{?FIELD\}?"/);
    expect(joined).toContain('LOG=/srv/makrai/restore-test.log');
    expect(joined).toContain('umask 077');
    expect(joined).toContain('chmod 600 "$LOG"');
    expect(joined).toMatch(/mktemp -d/);
    expect(joined).toMatch(/\bping_ok HC_RESTORE_PING_URL\b/);
    expect(joined).toMatch(/\bping_fail HC_RESTORE_PING_URL\b/);
    expect(joined).toMatch(/\balert\b/);
  });

  it('decrypts with the passphrase on a file descriptor, never in argv', () => {
    const joined = text(RESTORE);
    expect(joined).toMatch(/gpg --batch --decrypt --passphrase-fd 3 /);
  });

  it('stops the load at the first error', () => {
    // Without ON_ERROR_STOP psql carries on past an error and exits 0: a restore
    // with objects missing that reports success. It has to be on the line that
    // loads the dump, not merely somewhere in the file (the role line has it too).
    // The seal check's row export (`-f -`, v0.6.0) is a second `docker exec -i`, with its own ON_ERROR_STOP.
    const load = code(RESTORE).filter((l) => /docker exec -i /.test(l) && !/ -f - /.test(l));
    expect(load.length, 'expected exactly one line that loads the dump').toBe(1);
    expect(load[0]).toContain('-v ON_ERROR_STOP=1');
  });

  it('removes everything it created on every exit, and shreds the encrypted copy', () => {
    const joined = text(RESTORE);
    expect(joined, 'the EXIT trap is what runs on every way out').toContain('trap finish EXIT');
    expect(joined).toContain('shred -u');
    expect(joined).toContain('docker rm -fv "$NAME"');
  });

  it('fails closed: only a run that reached its last line can pass', () => {
    // A signal makes bash run the EXIT trap with $? left over from the last command
    // that finished, usually 0. A pass decided on $? alone therefore reported
    // RESTORE MATCH, logged "Restore test PASSED" and pinged success for a restore
    // that had compared nothing. The pass needs a flag that only the final
    // statement sets.
    const lines = code(RESTORE);
    expect(lines.filter((l) => l === 'COMPLETED='), 'the flag starts empty').toHaveLength(1);
    expect(lines.at(-1), 'the last statement sets the flag').toBe('COMPLETED=1');
    const verdict = lines.filter((l) => /^if \[ "\$rc" -eq 0 \]/.test(l));
    expect(verdict, 'one pass test, on rc, FIELD and the flag').toEqual([
      'if [ "$rc" -eq 0 ] && [ -z "$FIELD" ] && [ "$COMPLETED" = 1 ]; then',
    ]);
    // Reaching the end of the file is the only place the flag may be set.
    expect(lines.filter((l) => /^COMPLETED=1\b/.test(l))).toHaveLength(1);
  });

  it('reports a signal as FAILED: interrupted, with the fail ping and an alert', () => {
    const lines = code(RESTORE);
    const joined = lines.join('\n');
    for (const sig of ['HUP', 'INT', 'TERM']) {
      expect(joined, `no handler for ${sig}`).toMatch(new RegExp(`trap interrupted [A-Z ]*\\b${sig}\\b`));
    }
    expect(joined).toMatch(/^interrupted\(\) \{ FIELD=interrupted; exit 1; \}$/m);
    // A run that exits 0 without finishing (a signal that left $? at 0, or an early
    // `exit 0`) is also labelled interrupted, not given the step it happened in.
    expect(joined).toMatch(/\[ "\$rc" -eq 0 \] && FIELD=interrupted/);
    // The handler must not be cut short by a second signal while it cleans up.
    const handler = lines.slice(lines.indexOf('trap - EXIT'));
    expect(handler.slice(0, 6).join('\n')).toMatch(/trap '' HUP INT TERM/);
  });

  it('logs the two counts when a comparison fails, to the log and never to stdout', () => {
    // A bare "MISMATCH policies" says nothing about by how much. Counts are
    // allowed output, but only in the mode-600 log: fail() writes through log().
    const joined = text(RESTORE);
    expect(joined).toMatch(/fail policies "live=\$\{live_policies\} restored=\$\{rest_policies\}"/);
    expect(joined).toMatch(/fail migrations "live=\$\{live_migrations\} restored=\$\{rest_migrations\}"/);
    expect(joined).toMatch(/fail users "restored=\$\{rest_users\}"/);
    expect(joined).toMatch(/fail organizations "restored=\$\{rest_orgs\}"/);
    expect(joined).toMatch(/^fail\(\) \{ FIELD=\$1; \[ -z "\$\{2:-\}" \] \|\| log "\$1: \$2"; exit 1; \}$/m);
  });
});

/*
 * SSH logins: the operator key, then a TOTP code (ADR-0010).
 *
 * `50-makrai-sshd.conf` is installed as /etc/ssh/sshd_config.d/50-makrai-sshd.conf and
 * `pam.d-sshd` as /etc/pam.d/sshd. As everywhere in this file, the tests read the
 * repository copies: they stop a property being edited away, and cannot show what the
 * host runs. The proof on the host is the owner's three logins after the switch: key and
 * code get in, the key alone is refused at keyboard-interactive, and no key is refused at
 * publickey with no code prompt.
 */
const SSHD_DROPIN = '50-makrai-sshd.conf';
const SSHD_PAM = 'pam.d-sshd';
const TOTP_RULE = 'auth required pam_google_authenticator.so';
/** sha256 of the live /etc/pam.d/sshd, tracked unchanged by the commit before the code rule. */
const LIVE_SSHD_PAM_SHA256 = '65822d20f36db29cb50275526854b584df7a04a9efe975f3801473f81b44f521';

/** sshd_config(5) keywords are case-insensitive, and some have an older name for the same setting. */
const SSHD_ALIASES: Record<string, string> = {
  challengeresponseauthentication: 'kbdinteractiveauthentication',
};

/**
 * The settings of an sshd config file, keyword lower-cased. sshd_config(5): a line that
 * starts with `#`, and an empty line, is a comment. sshd keeps the first value it reads
 * for a keyword, so a second one in the same file would be ignored without a word: the
 * reader refuses it. `Match` makes what follows conditional and `Include` reads another
 * file; this reader can follow neither, so either fails the test.
 */
function sshdSettings(file: string): Map<string, string> {
  const settings = new Map<string, string>();
  for (const line of readHost(file).split('\n').map((l) => l.trim())) {
    if (line === '' || line.startsWith('#')) continue;
    const m = /^(\S+?)(?:\s*=\s*|\s+)(.+)$/.exec(line);
    expect(m, `${file}: not a "Keyword value" line: ${line}`).not.toBeNull();
    const raw = (m as RegExpExecArray)[1].toLowerCase();
    const key = SSHD_ALIASES[raw] ?? raw;
    expect(['match', 'include'], `${file} uses ${key}, which this test cannot follow`).not.toContain(key);
    expect(settings.has(key), `${file} sets ${key} twice; sshd would ignore the second`).toBe(false);
    settings.set(key, (m as RegExpExecArray)[2].trim());
  }
  return settings;
}

/** Every line under ops/host that sets `keyword` (a regex fragment), as `file value`. A `#` line never matches. */
function setAnywhereInHost(keyword: string): string[] {
  const hits: string[] = [];
  for (const f of hostFiles()) {
    for (const line of readHost(f).split('\n')) {
      const m = new RegExp(`^\\s*(?:${keyword})(?:\\s*=\\s*|\\s+)(.*)$`, 'i').exec(line);
      if (m) hits.push(`${f} ${m[1].trim()}`);
    }
  }
  return hits;
}

/**
 * The rules of a PAM file as Linux-PAM reads them: everything from the first `#` on a
 * line is a comment (the live file ends two rules with `# [1]`), and blank lines are
 * skipped. Whitespace is collapsed so a rule compares as one string. A line continued
 * with a trailing `\` fails the test, because this reader does not join lines.
 */
function pamRules(file: string): string[] {
  const rules = readHost(file)
    .split('\n')
    .map((l) => l.replace(/#.*$/, '').trim().replace(/\s+/g, ' '))
    .filter((l) => l !== '');
  const continued = rules.filter((r) => r.endsWith('\\'));
  expect(continued, `${file} continues a line, which this reader does not join`).toEqual([]);
  return rules;
}

describe('ssh: the operator key, then a TOTP code', () => {
  it('sshd requires a key, then a TOTP code', () => {
    // sshd_config(5): every method in an AuthenticationMethods list must succeed, in
    // order. So neither the key nor the code opens a session alone, and the code is
    // asked for only once the key has been accepted.
    const s = sshdSettings(SSHD_DROPIN);
    expect(s.get('authenticationmethods')).toBe('publickey,keyboard-interactive:pam');
    expect(s.get('pubkeyauthentication')).toBe('yes');
    expect(s.get('kbdinteractiveauthentication'), 'the code is asked for over keyboard-interactive').toBe('yes');
    expect(s.get('passwordauthentication')).toBe('no');
    expect(s.get('usepam'), 'keyboard-interactive:pam needs PAM').toBe('yes');
    // sshd keeps the first value it reads, so a list in any other tracked file could be
    // installed ahead of this one and replace it.
    expect(setAnywhereInHost('AuthenticationMethods')).toEqual([
      `${SSHD_DROPIN} publickey,keyboard-interactive:pam`,
    ]);
  });

  it('root can complete the code stage', () => {
    // Root is the only account that logs in over SSH. On the server's OpenSSH 9.6,
    // sshd_config(5) says `prohibit-password` (old name `without-password`) disables
    // keyboard-interactive for root, so a code stage on top of it would lock root out.
    // `yes` does not let a password in: PasswordAuthentication is no, password is not a
    // method in the list, and the PAM stack has no password module (next test).
    expect(sshdSettings(SSHD_DROPIN).get('permitrootlogin')).toBe('yes');
    const other = setAnywhereInHost('PermitRootLogin').filter((h) => h.split(' ')[1].toLowerCase() !== 'yes');
    expect(
      other,
      `a PermitRootLogin other than yes; prohibit-password and without-password lock root out of the code stage`,
    ).toEqual([]);
  });

  it('sshd PAM asks only for the code and never skips it', () => {
    const rules = pamRules(SSHD_PAM);
    // Exactly one code rule, with no options. With `nullok`, an account with no secret
    // file would log in without a code (pam_google_authenticator(8)); without it, a
    // missing file refuses the login.
    expect(rules.filter((r) => r.includes('pam_google_authenticator.so'))).toEqual([TOTP_RULE]);
    expect(rules.filter((r) => /\bnullok\b/.test(r)), 'nullok skips the code when the secret is missing').toEqual([]);
    // common-auth is the Unix password. Without it, root's console password is useless over SSH.
    expect(rules, 'the Unix password stage is still included').not.toContain('@include common-auth');
    expect(rules.filter((r) => /^-?auth\s/.test(r) && r.includes('pam_unix.so'))).toEqual([]);
    // Nothing else in the auth stack either (a `sufficient` rule above the code would
    // skip it): the code is the whole second factor.
    expect(rules.filter((r) => /^-?auth\s/.test(r))).toEqual([TOTP_RULE]);
    // And that rule, with the comment above it naming ADR-0010, is the only change from
    // the live file.
    const lines = readHost(SSHD_PAM).split('\n');
    const at = lines.indexOf(TOTP_RULE);
    expect(at, `${SSHD_PAM} has no line that is exactly "${TOTP_RULE}"`).toBeGreaterThan(0);
    expect(lines[at - 1], 'the comment above the code rule names ADR-0010').toMatch(/^#.*ADR-0010/);
    const live = [...lines.slice(0, at - 1), '@include common-auth', ...lines.slice(at + 1)].join('\n');
    expect(createHash('sha256').update(live).digest('hex'), 'a line other than the code rule changed').toBe(
      LIVE_SSHD_PAM_SHA256,
    );
  });

  it('sshd logs at VERBOSE, so the audit sees which key each login used', () => {
    // At the default INFO, OpenSSH 9.6 logs a two-factor login as one line,
    // `Accepted keyboard-interactive/pam for root ...`, which names no key: the partial
    // publickey success that carries the fingerprint is logged at VERBOSE (auth.c,
    // auth_log). Without it the nightly reconcile cannot tell the operator key from any other.
    expect(sshdSettings(SSHD_DROPIN).get('loglevel')).toBe('VERBOSE');
    // sshd keeps the first value it reads, so no other tracked file may set it.
    expect(setAnywhereInHost('LogLevel')).toEqual([`${SSHD_DROPIN} VERBOSE`]);
    const lines = readHost(SSHD_DROPIN).split('\n');
    const at = lines.findIndex((l) => /^LogLevel\s/.test(l));
    expect(lines[at - 1], 'the comment above it says why').toMatch(/^#.*(audit|reconcile)/i);
  });

  it('sshd reads only authorized_keys', () => {
    // OpenSSH's default AuthorizedKeysFile also names .ssh/authorized_keys2. Naming one
    // file means a key written to the second is ignored, and no command supplies keys.
    expect(sshdSettings(SSHD_DROPIN).get('authorizedkeysfile')).toBe('.ssh/authorized_keys');
    expect(setAnywhereInHost('AuthorizedKeysFile')).toEqual([`${SSHD_DROPIN} .ssh/authorized_keys`]);
    expect(setAnywhereInHost('AuthorizedKeysCommand(?:User)?')).toEqual([]);
  });

  it('no NOPASSWD rule is tracked', () => {
    // GUARD ONLY. Nothing in the repository holds a sudo rule today, so this can
    // fail only if one is added; it is not evidence about the host. The proof
    // is the live check after the old key is removed: `sudo -l -U <operator>` lists no
    // NOPASSWD entry. Tracked and new files both count, as in runbook-paths.test.ts.
    const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { encoding: 'utf8' })
      .split('\n')
      .filter(Boolean);
    expect(files.length, 'git listed almost nothing, so this would pass vacuously').toBeGreaterThan(100);
    expect(files.filter((f) => /(^|\/)sudoers(\.d)?(\/|$)/.test(f)), 'a sudoers file is tracked').toEqual([]);
    const hits: string[] = [];
    for (const f of files) {
      if (!existsSync(f) || statSync(f).isDirectory()) continue; // deleted in the working tree, or a submodule
      readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
        // A rule that skips the password, or a Defaults line that turns authentication off.
        if (/\bNOPASSWD\s*:/.test(line) || /^\s*Defaults\b.*!\s*authenticate\b/.test(line)) hits.push(`${f}:${i + 1}`);
      });
    }
    expect(hits, `a passwordless sudo rule is tracked:\n  ${hits.join('\n  ')}`).toEqual([]);
  });

  it('the runbook never copies root keys or grants sudo', () => {
    // The first runbook gave the operator account root's keys and the sudo group. Every
    // SSH login is now root's, with the operator key and a code; the operator account
    // only owns the cron jobs, and has neither a key nor sudo.
    const forbidden: Array<[RegExp, string]> = [
      [/\busermod\b.*(\s-[a-zA-Z]*G\s*|\s--groups[\s=]+)\S*\b(sudo|admin|wheel)\b/, 'adds a user to a sudo group'],
      [/\b(adduser|addgroup)\s+(-\S+\s+)*[^\s-]\S*\s+(sudo|admin|wheel)\b/, 'adds a user to a sudo group'],
      [/\bgpasswd\s+(-a|--add)\s+\S+\s+(sudo|admin|wheel)\b/, 'adds a user to a sudo group'],
      // Only what grants: the rule syntax, or a write whose target is under /etc/sudoers.
      // Reading, listing, hashing and removing a rule grant nothing and must pass.
      [/\bNOPASSWD\s*:/, 'writes a sudo rule'],
      [/>>?\s*\/etc\/sudoers/, 'writes a sudo rule'],
      [/\btee\b[^;&|]*\s\/etc\/sudoers/, 'writes a sudo rule'],
      [/\b(cp|install)\b[^;&|]*\s\/etc\/sudoers\S*\s*($|[;&|)])/, 'writes a sudo rule'],
      [/\b(rsync|cp|scp|install|ln)\b.*(~|\$HOME|\/root)\/\.ssh(\/?(\s|["']|$)|\/authorized_keys)/, "copies root's keys"],
      [/(\/home\/[^\s/]+|~[^\s/]+)\/\.ssh\/authorized_keys/, 'gives another account an authorized key'],
    ];
    const caught = (line: string): boolean => forbidden.some(([re]) => re.test(line));
    // Both directions, or the patterns prove nothing: the two lines the runbook used to
    // carry and the other grants are caught; checks, listings, hashes and removals are not.
    const grants = [
      'usermod -aG sudo <operator>',
      'rsync --archive --chown=<operator>:<operator> ~/.ssh /home/<operator>',
      'adduser <operator> sudo',
      'gpasswd -a <operator> sudo',
      // Built from parts, so the guard above does not find a rule in this file.
      `echo '<operator> ALL=(ALL) ${'NOPASSWD'}: ALL' >> /etc/sudoers.d/90-<operator>`,
      "echo '<operator> ALL=(ALL) ALL' | tee -a /etc/sudoers.d/90-<operator>",
      'cp -p /root/90-<operator>.prev /etc/sudoers.d/90-<operator>',
      'install -m 0440 rule /etc/sudoers.d/ && visudo -c',
    ];
    const notGrants = [
      'sudo -l -U <operator> | grep -c NOPASSWD',
      'rm /etc/sudoers.d/90-<operator> && visudo -c',
      'visudo -c',
      'ls /etc/sudoers.d',
      'gpasswd -d <operator> sudo',
      'id -nG <operator>',
      'cp -p /etc/sudoers.d/90-<operator> /root/90-<operator>.prev',
      'sha256sum /etc/sudoers /etc/sudoers.d/*',
      'getent group sudo admin wheel docker',
      '/etc/sudoers.d/90-<operator>',
    ];
    expect(grants.filter((l) => !caught(l)), 'grants no pattern catches').toEqual([]);
    expect(notGrants.filter(caught), 'lines that grant nothing but are caught').toEqual([]);
    const hits: string[] = [];
    for (const { file, command } of runbookCommands()) {
      for (const [re, why] of forbidden) if (re.test(command)) hits.push(`${file}: ${why}: ${command.trim().slice(0, 90)}`);
    }
    expect(hits, hits.join('\n')).toEqual([]);
  });

  it("the runbook keeps the operator key's public file out of ~/.ssh", () => {
    // GNOME Keyring's SSH agent, the Ubuntu desktop default, lists every ~/.ssh/*.pub key.
    // A passphrase typed into the pop-up it shows on first use leaves the key decrypted in
    // the agent for the rest of the login session. A runbook command
    // may move the file out of ~/.ssh, and must never use it there.
    const inSsh = /(~|\$HOME|\/home\/[^\s/]+)\/\.ssh\/makrai_operator\.pub\b/;
    const movedOut = /\bmv\s+(~|\$HOME)\/\.ssh\/makrai_operator\.pub\s+\S/;
    const uses = runbookCommands().filter(({ command }) => inSsh.test(command) && !movedOut.test(command));
    expect(uses.map(({ file, command }) => `${file}: ${command.trim()}`)).toEqual([]);
    // Section 12.1 moves it, says where the passphrase is typed, and checks no agent holds the key.
    const doc = section(readFileSync('docs/runbooks/deployment.md', 'utf8'), '### 12.1');
    const code = fenced(doc).map((l) => l.trim());
    expect(code).toContain('mkdir -p ~/makrai-keys && mv ~/.ssh/makrai_operator.pub ~/makrai-keys/');
    expect(code).toContain("ssh-add -l | grep -c '<operator fingerprint>'");
    expect(doc.replace(/\s+/g, ' ')).toContain('never into a desktop pop-up');
  });

  it('runbook commands reach the server as root with the operator key, and use sudo only to act as the operator', () => {
    // After the switch the only shell is root's: the owner's own session with the operator
    // key and a code (12.1), or an agent riding the owner's window (12.2). The operator
    // account has no authorized key and no sudo, so a `sudo <command>` line assumes a login
    // that no longer exists. Root runs the command itself, or `sudo -u <operator>` when the
    // operator must own the result.
    const toServer = /@(<server>|YOUR_SERVER_IP)/;
    const withKey = (c: string): boolean =>
      c.includes('-i ~/.ssh/makrai_operator') && c.includes('-o IdentitiesOnly=yes') && c.includes('-o IdentityAgent=none');
    const viaWindow = (c: string): boolean => c.includes('-S $HOME/.ssh/makrai-window.sock');
    const loginWithoutKey = (c: string): boolean =>
      toServer.test(c) && (!/(^|[\s"'])root@/.test(c) || !(withKey(c) || viaWindow(c)));
    const sudoCommand = (c: string): boolean => /(^|[;&|(`]\s*)sudo\s+(?!-u\s+\S+(\s|$)|-l(\s|$))/.test(c.trim());
    // Both directions.
    expect(['ssh root@<server>', 'scp f <operator>@<server>:/tmp/'].filter((c) => !loginWithoutKey(c))).toEqual([]);
    expect(
      [
        'ssh -i ~/.ssh/makrai_operator -o IdentitiesOnly=yes -o IdentityAgent=none root@<server>',
        'ssh -S $HOME/.ssh/makrai-window.sock -O check root@<server>',
        'git clone git@github.com:org/repo.git /srv/makrai/app',
      ].filter(loginWithoutKey),
    ).toEqual([]);
    expect(['sudo apt update', 'echo x | sudo tee -a /etc/fstab', 'diff <(sudo crontab -l -u <operator>) f'].filter((c) => !sudoCommand(c))).toEqual([]);
    expect(
      ['sudo -u <operator> /usr/local/bin/makrai-restore-test.sh', 'sudo -l -U <operator>', 'gpasswd -d <operator> sudo', 'getent group sudo admin wheel docker'].filter(sudoCommand),
    ).toEqual([]);
    const bad: string[] = [];
    for (const { file, command } of runbookCommands()) {
      if (loginWithoutKey(command)) bad.push(`${file}: logs in without the operator key: ${command.trim().slice(0, 90)}`);
      if (sudoCommand(command)) bad.push(`${file}: runs sudo: ${command.trim().slice(0, 90)}`);
    }
    expect(bad, bad.join('\n')).toEqual([]);
  });

  it('a copy into sshd_config.d keeps a name sshd reads', () => {
    // sshd reads `Include /etc/ssh/sshd_config.d/*.conf`. A copy to the directory keeps the
    // source's name, so restoring `99-hardening.conf.prev` that way leaves a file sshd never
    // reads, and the settings it held fall back to OpenSSH's defaults without a word.
    const unread = (c: string): string[] =>
      [...c.matchAll(/\b(?:cp|install|mv)\b[^;&|]*?\s(\/etc\/ssh\/sshd_config\.d\/?\S*)\s*(?=$|[;&|)])/g)]
        .map((m) => m[1])
        .filter((d) => !/\/[^/]+\.conf$/.test(d));
    for (const c of [
      'cp -p /root/99-hardening.conf.prev /etc/ssh/sshd_config.d/',
      'cp -p /root/99-hardening.conf.prev /etc/ssh/sshd_config.d',
      'cp -p /root/99-hardening.conf.prev /etc/ssh/sshd_config.d/99-hardening.conf.prev && sshd -t',
    ]) {
      expect(unread(c), `not caught: ${c}`).toHaveLength(1);
    }
    for (const c of [
      'cp -p /root/99-hardening.conf.prev /etc/ssh/sshd_config.d/99-hardening.conf',
      'cp -p /etc/ssh/sshd_config.d/99-hardening.conf /root/99-hardening.conf.prev',
      'install -m 0644 a/50-makrai-sshd.conf /etc/ssh/sshd_config.d/50-makrai-sshd.conf && sshd -t',
    ]) {
      expect(unread(c), `caught: ${c}`).toEqual([]);
    }
    const bad = runbookCommands().filter(({ command }) => unread(command).length > 0);
    expect(bad.map(({ file, command }) => `${file}: ${command.trim()}`)).toEqual([]);
  });

  it('every install of the sshd or PAM file is one checked chain', () => {
    // The server checkout is owned, and writable, by the operator account, so root installs
    // these files only after their sha256 matches the reviewed, merged commit's. One `&&`
    // chain: a missing source or a mismatch stops it before anything is installed, and
    // `sshd -t` must pass before the reload.
    const chains = sshdInstallChains();
    expect(chains.length, 'no runbook installs the sshd or PAM file, so this would pass vacuously').toBeGreaterThan(0);
    for (const { where, command, steps, installs } of chains) {
      expect(command, `${where}: not one && chain`).not.toMatch(/;|\|\|/);
      const fromCheckout = installs.filter((i) => i.src.startsWith('/srv/makrai/app/')).map((i) => i.src);
      const tested = steps.filter((s) => s.startsWith('test -f ')).map((s) => s.slice('test -f '.length).trim());
      expect(steps[0].startsWith('test -f '), `${where}: does not start with test -f`).toBe(true);
      expect(fromCheckout.length, `${where}: reads nothing from the checkout`).toBeGreaterThan(0);
      expect(fromCheckout.filter((s) => !tested.includes(s)), `${where}: a source is not tested`).toEqual([]);
      const hash = steps.findIndex((s) => /\|\s*sha256sum\b/.test(s));
      const firstFinal = installs.find((i) => i.final)?.step ?? -1;
      expect(hash, `${where}: no hash compare`).toBeGreaterThan(-1);
      expect(hash, `${where}: the hash compare comes after the install it guards`).toBeLessThan(firstFinal);
      const staged = installs.filter((i) => i.final).map((i) => i.src);
      expect(compareProblems(steps[hash], staged), `${where}: the compare`).toEqual([]);
      expect(steps.slice(-2), `${where}: must end with sshd -t, then the reload`).toEqual(['sshd -t', 'systemctl reload ssh']);
    }
    // Every compare anywhere in the runbooks and the host README is strict, and the README's
    // staged-install rule gives the exact form.
    const readme = readFileSync(path.join(HOST_DIR, 'README.md'), 'utf8');
    const everyCommand = [
      ...runbookCommands().map(({ command }) => command),
      ...fenced(readme).map((l) => l.trim()),
      ...[...readme.matchAll(/`([^`\n]+)`/g)].map((m) => m[1]),
    ];
    const loose = everyCommand.filter((c) => /\bsha256sum\s+(-c|--check)\b/.test(c) && !/\bsha256sum -c --strict\b/.test(c));
    expect(loose, 'a sha256sum -c without --strict skips a malformed line and exits 0').toEqual([]);
    expect(everyCommand).toContain(
      "printf '%s  %s\\n' '<sha256 from the workstation>' /root/makrai-stage/<name> | sha256sum -c --strict && install -m <mode> /root/makrai-stage/<name> <destination>",
    );
  });

  it('the chain installs from a root-owned stage, checked after staging, never from /srv/makrai/app', () => {
    // A file checked in the operator-writable checkout could be swapped between the check and
    // the install. So each source is first copied into a directory only root can write, the
    // copy is what is hash-checked, and the copy is what is installed.
    for (const { where, steps, installs } of sshdInstallChains()) {
      const dir = steps.map((s) => /^install -d -m 0700 (\/root\/\S+)$/.exec(s)?.[1]).find(Boolean);
      expect(dir, `${where}: no root-owned stage (install -d -m 0700 /root/...)`).toBeDefined();
      const hash = steps.findIndex((s) => /\|\s*sha256sum\b/.test(s));
      expect(hash, `${where}: no hash compare`).toBeGreaterThan(-1);
      const staging = installs.filter((i) => i.src.startsWith('/srv/makrai/app/'));
      const finals = installs.filter((i) => i.final);
      expect(finals.length, `${where}: installs nothing`).toBeGreaterThan(0);
      for (const s of staging) {
        expect(s.dst.startsWith(`${dir}/`), `${where}: ${s.src} is staged outside ${dir}`).toBe(true);
        expect(s.step, `${where}: ${s.src} is staged after the compare`).toBeLessThan(hash);
      }
      for (const f of finals) {
        expect(f.src.startsWith('/srv/makrai/app/'), `${where}: ${f.dst} is installed from the checkout`).toBe(false);
        expect(staging.map((s) => s.dst), `${where}: ${f.dst} is installed from an unstaged file`).toContain(f.src);
        expect(f.step, `${where}: ${f.dst} is installed before the compare`).toBeGreaterThan(hash);
      }
      // The compare reads the staged copies, not the checkout, against the workstation's values.
      expect(steps[hash], `${where}: the compare reads the checkout`).not.toContain('/srv/makrai/app/');
      for (const f of finals) expect(steps[hash], `${where}: the compare skips ${f.src}`).toContain(f.src);
      expect(compareProblems(steps[hash], finals.map((f) => f.src)), `${where}: the compare`).toEqual([]);
    }
  });

  it('12.2 states the whole access baseline, in order, and how the agent delivers it', () => {
    // The window-close check. The step that writes the recorded baseline uses this same
    // text, in this same delivery: the window is opened with -N, so the agent has no
    // shell there, only one command per $SSH call, and the lines go to `bash -s` on stdin,
    // byte for byte. The secret file's content changes at every login (DISALLOW_REUSE), so
    // only its mode and owner are recorded, never a hash of it.
    const BASELINE = [
      "sshd -T | grep -E '^(permitrootlogin|passwordauthentication|kbdinteractiveauthentication|pubkeyauthentication|authenticationmethods|authorizedkeysfile|usepam) '",
      "grep -lE '^\\s*Match\\b' /etc/ssh/sshd_config /etc/ssh/sshd_config.d/*.conf",
      'sha256sum /etc/ssh/sshd_config /etc/ssh/sshd_config.d/*.conf /etc/pam.d/sshd /etc/pam.d/login /etc/pam.d/common-auth /etc/pam.d/common-account /etc/pam.d/common-session /etc/pam.d/common-password /etc/pam.d/sudo /etc/pam.d/su /etc/sudoers /etc/sudoers.d/* /etc/makrai/allowed-keys.fp',
      `for d in $(getent passwd | cut -d: -f6 | sort -u); do for f in "$d"/.ssh/authorized_keys "$d"/.ssh/authorized_keys2; do [ -f "$f" ] && ssh-keygen -lf "$f" | awk -v f="$f" '{print f, $2}'; done; done`,
      'getent group sudo admin wheel docker',
      // Accounts whose primary group is one of them: `getent group` lists only supplementary members.
      `getent passwd | awk -F: -v g="$(getent group sudo admin wheel docker | cut -d: -f3 | paste -sd'|')" '$4 ~ "^("g")$" {print $1, $4}'`,
      "stat -c '%a %U %n' /root/.google_authenticator",
    ];
    const DELIVERY = ["$SSH 'bash -s' <<'EOF'", 'export LC_ALL=C', ...BASELINE, 'EOF'];
    const doc = section(readFileSync('docs/runbooks/deployment.md', 'utf8'), '### 12.2');
    // Not trimmed: the heredoc's closing EOF only ends it at the start of a line.
    const code = fenced(doc);
    const at = code.indexOf(DELIVERY[0]);
    expect(at, '12.2 does not state the baseline delivery').toBeGreaterThan(-1);
    expect(code.slice(at, at + DELIVERY.length)).toEqual(DELIVERY);
    expect(doc.replace(/\s+/g, ' '), 'the agent has no shell in the window').not.toContain("window's root shell");
  });

  it('every TOTP enrolment uses the first enrolment\'s flags, varying only the QR form', () => {
    // UTF8 over SSH; ANSI at the Hetzner Console; NONE, with the secret typed by hand, when
    // the console draws no usable code. Everything else stays as first enrolled.
    const FIRST = 'google-authenticator -t -d -f -r 3 -R 30 -w 3 -e 0 -Q UTF8 -l makrai-root -i makrai -s /root/.google_authenticator';
    const runs = runbookCommands()
      .map(({ command }) => command.trim())
      .filter((c) => c.startsWith('google-authenticator '));
    expect([...new Set(runs.map((c) => /-Q (\S+)/.exec(c)?.[1]))].sort()).toEqual(['ANSI', 'NONE', 'UTF8']);
    expect(runs.filter((c) => c.replace(/-Q (ANSI|NONE)(?=\s)/, '-Q UTF8') !== FIRST)).toEqual([]);
  });

  it('section 12 states the group check, the recovery checks and the console duties', () => {
    const md = readFileSync('docs/runbooks/deployment.md', 'utf8');
    const all = md.slice(md.indexOf('## 12. Operator access'));
    const trimmed = (doc: string): string[] => fenced(doc).map((l) => l.trim());
    // The earlier runbook put the operator in group sudo; the access change takes it out.
    expect(trimmed(all)).toContain('gpasswd -d <operator> sudo');
    expect(trimmed(all)).toContain('id -nG <operator>');
    // A key the desktop agent already decrypted is removed from it, not just hidden.
    expect(trimmed(section(md, '### 12.1'))).toContain(
      'SSH_AUTH_SOCK=/run/user/$(id -u)/keyring/.ssh ssh-add -d ~/.ssh/makrai_operator',
    );
    // A refused login has causes beyond drift in the two tracked files.
    const recovery = trimmed(section(md, '### 12.5'));
    for (const check of [
      "stat -c '%a %U' /root/.google_authenticator",
      'timedatectl show -p NTPSynchronized',
      'journalctl -u ssh --since -15min | grep -i google_authenticator',
    ]) {
      expect(recovery).toContain(check);
    }
    // The lost phone may hold the Hetzner 2FA too; the console is a page in a browser; a
    // console login that is not a drill leaves duties behind.
    const prose = all.replace(/\s+/g, ' ');
    expect(prose).toContain('Hetzner account 2FA recovery');
    expect(prose).toContain("the Claude app's Browser pane");
    expect(prose).toContain('records/EXECUTION-LOG.md');
    // A passphrase saved in the login keyring outlives ssh-add -d and a logout.
    expect(prose).toContain('Unlock password for:');
  });
});

/**
 * What is wrong with a chain's compare step, if anything. It must end `| sha256sum -c --strict`:
 * without `--strict`, GNU sha256sum skips a malformed expected line with a warning and exits 0,
 * so that file would be installed unchecked. The expected values must be literal, quoted
 * placeholders for the workstation's sha256, one per staged file and next to its path. Nothing
 * before the `|` may compute a hash or run a command, or the staged files would be checked
 * against themselves.
 */
function compareProblems(step: string, staged: string[]): string[] {
  const problems: string[] = [];
  if (!/\|\s*sha256sum -c --strict$/.test(step)) problems.push('the compare is not `| sha256sum -c --strict`');
  const before = step.split('|')[0];
  if (/\$\(|`|\bsha256sum\b/.test(before)) problems.push('the expected values are computed on the server');
  const quoted = before.match(/'<[^']*>'/g) ?? [];
  if (quoted.length !== staged.length) problems.push(`${quoted.length} expected values for ${staged.length} staged files`);
  for (const src of staged) {
    const placeholder = `'<${path.basename(src)} sha256>' ${src}`;
    if (!before.includes(placeholder)) problems.push(`no ${placeholder}`);
  }
  return problems;
}

/**
 * Every runbook command that installs the sshd or PAM file, split into its `&&` steps, with
 * each `install -m <mode> <src> <dst>` step and whether it is a final install into /etc.
 */
function sshdInstallChains(): Array<{
  where: string;
  command: string;
  steps: string[];
  installs: Array<{ step: number; src: string; dst: string; final: boolean }>;
}> {
  return runbookCommands()
    .filter(({ command }) => /\binstall\b[^;&|]*\s(\/etc\/pam\.d\/sshd|\/etc\/ssh\/sshd_config\.d\/)/.test(command))
    .map(({ file, command }) => {
      const steps = command.trim().split(/\s*&&\s*/);
      const installs = steps.flatMap((s, step) => {
        const m = /^install -m \d+ (\S+) (\S+)$/.exec(s);
        return m ? [{ step, src: m[1], dst: m[2], final: /^\/etc\/(pam\.d\/sshd$|ssh\/sshd_config\.d\/)/.test(m[2]) }] : [];
      });
      return { where: `${file}: ${command.trim().slice(0, 60)}`, command, steps, installs };
    });
}

/**
 * What a reader runs, in every runbook: fenced lines, with `\` continuations joined into
 * one command, and inline code in the prose. Fails when it finds almost nothing, so a
 * broken parser cannot make a check pass vacuously.
 */
function runbookCommands(): Array<{ file: string; command: string }> {
  const out: Array<{ file: string; command: string }> = [];
  for (const file of readdirSync('docs/runbooks').filter((n) => n.endsWith('.md'))) {
    const md = readFileSync(path.join('docs/runbooks', file), 'utf8');
    let pending = '';
    for (const line of fenced(md)) {
      const t = line.trimEnd();
      if (t.endsWith('\\')) {
        pending += t.slice(0, -1).trim() + ' ';
        continue;
      }
      out.push({ file, command: pending ? pending + t.trim() : line });
      pending = '';
    }
    if (pending) out.push({ file, command: pending.trim() });
    for (const m of md.matchAll(/`([^`\n]+)`/g)) out.push({ file, command: m[1] });
  }
  expect(out.length, 'found almost no runbook commands').toBeGreaterThan(100);
  return out;
}

// ---------------------------------------------------------------------------
// The hourly synthetic journey

/**
 * GitHub's `schedule` fires hours late or not at all, and the project publishes
 * `"syntheticJourneyInterval": "PT1H"`. So the hourly journey runs from root's crontab, at 7 past,
 * with `makrai-synthetic.sh --ping`: it signs in to the real site as the synthetic account, saves
 * one fixed decision, reads it back and replays the save (scripts/synthetic-journey.mjs, root's installed
 * copy), in a throwaway container built from the image the live web container is running.
 *
 * The static checks hold the properties that keep the password and the host safe (a fixed origin,
 * the exact `docker run` flags, values by name, one ping from one place). The run-time checks run
 * the script itself, in a sandbox where `docker`, `curl`, `timeout` and `sleep` are stand-ins that
 * record their arguments, and `flock` is the real one.
 */
const SYNTH_KEYS = ['SYNTHETIC_EMAIL', 'SYNTHETIC_PASSWORD', 'SYNTHETIC_ORG_SLUG', 'SYNTHETIC_PROJECT_ID', 'SYNTHETIC_STAGE', 'SYNTHETIC_QUESTION_ID', 'HC_SYNTHETIC_PING_URL'];
const SYNTH_DOCKER_RUN =
  'timeout --kill-after=10 120 docker run --rm --name "$NAME" --pull never ' +
  '--read-only --cap-drop ALL --security-opt no-new-privileges ' +
  '--memory 256m --pids-limit 64 --log-driver none ' +
  '-e BASE_URL -e SYNTHETIC_EMAIL -e SYNTHETIC_PASSWORD -e SYNTHETIC_ORG_SLUG -e SYNTHETIC_PROJECT_ID -e SYNTHETIC_STAGE -e SYNTHETIC_QUESTION_ID ' +
  '-v "$OPS/synthetic-journey.mjs:/ops/synthetic-journey.mjs:ro" ' +
  '--entrypoint node "$image" /ops/synthetic-journey.mjs';
const SYNTH_CRON_LINE = '7 * * * * /usr/local/sbin/makrai-synthetic.sh --ping >> /var/log/makrai/synthetic.log 2>&1';

describe('makrai-synthetic.sh: what it may do', () => {
  it('starts as the other root jobs do, and reads exactly its seven keys from .env as text', () => {
    expect(code(SYNTHETIC).slice(0, 3)).toEqual(['set -Eeuo pipefail', 'cd /', 'umask 077']);
    const reads = code(SYNTHETIC).filter((l) => /^read_env\b/.test(l));
    expect(reads, 'one read_env, naming every key').toEqual([`read_env ${SYNTH_KEYS.join(' ')}`]);
  });

  it('signs in to an allow-listed origin: BASE_URL comes from site_origin, set before .env is read, and is never a .env key', () => {
    // The password goes to this origin and to no other, whatever a line in a file the operator
    // account can write says. The origin is read from a root-owned file (the library's site_origin),
    // never from .env, and the script stops before it makes any request if that file is not usable.
    const lines = code(SYNTHETIC);
    expect(lines.filter((l) => /\bBASE_URL=/.test(l))).toEqual(['BASE_URL=$(site_origin) || exit $?']);
    expect(lines.filter((l) => /^readonly BASE_URL$/.test(l))).toHaveLength(1);
    const at = (re: RegExp): number => lines.findIndex((l) => re.test(l));
    expect(at(/^\. "\$LIBDIR\/makrai-lib\.sh"$/), 'the library is sourced first').toBeLessThan(at(/^BASE_URL=/));
    expect(at(/^readonly BASE_URL$/)).toBeLessThan(at(/^read_env\b/));
    expect(at(/^readonly BASE_URL$/)).toBeLessThan(at(/\bdocker run\b|flock/));
    const readEnvKeys = lines.filter((l) => /^read_env\b/.test(l)).flatMap((l) => l.split(' ').slice(1));
    expect(readEnvKeys).not.toContain('BASE_URL');
  });

  it('runs the journey in a throwaway container with exactly these flags, from root\'s copy', () => {
    const lines = code(SYNTHETIC);
    expect(lines.filter((l) => /\bdocker run\b/.test(l))).toEqual([SYNTH_DOCKER_RUN]);
    expect(lines).toContain('readonly NAME=makrai-synthetic');
    expect(lines).toContain('readonly WEB_CONTAINER=docker-nextjs-1');
    // The default is root's own directory, never the operator's checkout.
    expect(lines).toContain('readonly OPS=${MAKRAI_OPS_DIR:-/usr/local/lib/makrai}');
    expect(text(SYNTHETIC)).not.toContain('/srv/makrai/app/');
  });

  it('gives the container nothing beyond that: no privilege, no host namespace, one read-only mount, values by name', () => {
    const run = code(SYNTHETIC).filter((l) => /\bdocker run\b/.test(l)).join(' ');
    expect(run).not.toMatch(/--privileged|--network|--net\b|--pid\b|--ipc\b|--uts\b|--userns|--cap-add|--device|--volumes-from|docker\.sock|--add-host/);
    const mounts = [...run.matchAll(/(?:^|\s)(?:-v|--volume|--mount)\s+(\S+)/g)].map((m) => m[1]);
    expect(mounts, 'the one mount is the journey, from $OPS, read-only').toEqual(['"$OPS/synthetic-journey.mjs:/ops/synthetic-journey.mjs:ro"']);
    // `-e NAME` takes the value from this process's environment; `-e NAME=value` puts it in argv.
    const envs = [...run.matchAll(/(?:^|\s)(?:-e|--env)\s+(\S+)/g)].map((m) => m[1]);
    expect(envs).toEqual(['BASE_URL', ...SYNTH_KEYS.slice(0, 6)]);
    expect(run).not.toMatch(/--env-file/);
    expect(run, 'the image must already be on the host').toContain('--pull never');
  });

  it('is scheduled by one crontab line, at 7 past, with --ping, between the hourly ship and the nightly jobs', () => {
    // A comment or a blank line may stand anywhere, and may mention the script; only active lines schedule
    // anything, so the neighbours are taken from those.
    const active = readHost('crontab.root').split('\n').filter((l) => l.trim() !== '' && !l.trimStart().startsWith('#'));
    const at = active.indexOf(SYNTH_CRON_LINE);
    expect(at, 'crontab.root has exactly this line').toBeGreaterThan(-1);
    expect(active.filter((l) => l.includes('makrai-synthetic.sh'))).toEqual([SYNTH_CRON_LINE]);
    expect(active[at - 1]).toMatch(/^5 \* \* \* \* \/usr\/local\/sbin\/makrai-auditlog-ship\.sh /);
    expect(active[at + 1]).toMatch(/^0 2 \* \* \* \/usr\/local\/sbin\/makrai-auditlog-reconcile\.sh /);
  });

  it('takes the image from the running web container, checked as an image ID, not from .env', () => {
    const lines = code(SYNTHETIC);
    // The three ways the image step fails keep three reasons: a daemon that did not answer within the bound
    // (timeout's 124), no such container (any other failure of inspect), and an answer that is not an image ID.
    const at = lines.indexOf(`image=$(timeout 30 docker inspect --format '{{.Image}}' "$WEB_CONTAINER" 2>/dev/null) || rc=$?`);
    expect(at, 'docker inspect is bounded and its status kept').toBeGreaterThan(-1);
    expect(lines.slice(at + 1, at + 3)).toEqual([
      '[ "$rc" -ne 124 ] || { echo "step=image status=0 reason=docker_timeout"; return 1; }',
      '[ "$rc" -eq 0 ] || { echo "step=image status=0 reason=no_web_container"; return 1; }',
    ]);
    expect(lines.some((l) => l === '[[ $image =~ ^sha256:[0-9a-f]{64}$ ]] || { echo "step=image status=0 reason=not_an_image_id"; return 1; }')).toBe(true);
    expect(text(SYNTHETIC), 'WEB_IMAGE is set by D2 step 2 before the image is pulled in step 3').not.toContain('WEB_IMAGE');
  });

  it('takes the lock with a wait that outlasts the longest run, so a hand run delays the cron run and never fails it', () => {
    const lines = code(SYNTHETIC);
    // A run that finds the lock taken says so, then waits; only then does it hold the lock.
    const probe = lines.indexOf('if ! flock -n 9; then');
    expect(probe, 'the lock is tried without waiting first, so that only a run that must wait says so').toBeGreaterThan(-1);
    expect(lines.slice(probe, probe + 5)).toEqual([
      'if ! flock -n 9; then',
      'echo "waiting for the lock at=$(date -u +%FT%TZ)"',
      'flock -w 500 9 || fail "the previous run is still going"',
      'fi',
      'LOCKED=1',
    ]);
    expect(lines.filter((l) => /\bflock\b/.test(l)), 'no other way to take the lock').toHaveLength(2);
    // Per attempt: docker inspect, docker run (and the kill that follows it), docker rm. Two attempts, the
    // pause between them, and the ping, whose curl gives up after 1 + retries tries of -m seconds and waits
    // 1, 2, 4... seconds between them.
    const body = text(SYNTHETIC);
    const bound = (re: RegExp): number[] => [...body.matchAll(re)].map((m) => Number(m[1]));
    const inspect = bound(/timeout (\d+) docker inspect\b/g);
    const rms = bound(/timeout (\d+) docker rm -f\b/g);
    const run = /timeout --kill-after=(\d+) (\d+) docker run/.exec(body);
    const retry = /readonly RETRY_AFTER=\$\{MAKRAI_RETRY_AFTER:-(\d+)\}/.exec(body);
    const wait = /flock -w (\d+) 9/.exec(body);
    const curl = /curl -fsS -m (\d+) --retry (\d+)\b/.exec(text(LIB));
    expect(inspect, 'one bounded docker inspect').toHaveLength(1);
    expect(rms, 'two bounded docker rm: before the retry, and in the exit handler').toHaveLength(2);
    expect(run && retry && wait && curl, 'every bound is a literal').toBeTruthy();
    const ping = Number(curl?.[1]) * (Number(curl?.[2]) + 1) + (2 ** Number(curl?.[2]) - 1);
    const attempt = inspect[0] + Number(run?.[1]) + Number(run?.[2]) + Math.max(...rms);
    const longest = 2 * attempt + Number(retry?.[1]) + ping;
    expect(ping, 'the ping, in seconds').toBe(47);
    expect(attempt, 'one attempt, in seconds').toBe(190);
    expect(longest, 'the longest run, in seconds').toBe(487);
    expect(Number(wait?.[1])).toBeGreaterThan(longest);
  });

  it('bounds every docker call, so that a wedged daemon is a /fail and not silence', () => {
    const body = text(SYNTHETIC);
    const calls = [...body.matchAll(/\bdocker (inspect|rm|run)\b/g)];
    expect(calls.map((m) => m[1]).sort()).toEqual(['inspect', 'rm', 'rm', 'run']);
    const bounded = [...body.matchAll(/\btimeout (?:--kill-after=\d+ \d+|\d+) docker (inspect|rm|run)\b/g)];
    expect(bounded.map((m) => m[1]).sort(), 'each is run under timeout').toEqual(['inspect', 'rm', 'rm', 'run']);
  });

  it('removes the container only when this run holds the lock, and keeps the signal handler that turns a signal into a failure', () => {
    const lines = code(SYNTHETIC);
    const handler = lines.slice(lines.indexOf('finish() {'), lines.indexOf('trap finish EXIT'));
    expect(handler).toContain('[ -z "$LOCKED" ] || timeout 30 docker rm -f "$NAME" >/dev/null 2>&1');
    // LOCKED is empty before the handler exists, and becomes 1 once, after the lock is taken.
    expect(lines.indexOf('LOCKED=')).toBeGreaterThan(-1);
    expect(lines.indexOf('LOCKED=')).toBeLessThan(lines.indexOf('trap finish EXIT'));
    expect(lines.filter((l) => /^LOCKED=/.test(l))).toEqual(['LOCKED=', 'LOCKED=1']);
    expect(lines.indexOf('LOCKED=1')).toBeGreaterThan(lines.findIndex((l) => l.startsWith('flock -w ')));
    // Without this line a signal runs the exit handler with the status of the last command, which is 0:
    // a run that was killed would send the success ping and print result=pass.
    expect(lines).toContain("trap 'exit 130' HUP INT TERM");
  });

  it('says in its header what a run that ran out of time exits with', () => {
    const header = readHost(SYNTHETIC).split('\nset -Eeuo pipefail')[0].replace(/\n#\s*/g, ' ');
    expect(header).toContain('1, or 124 / 137 when the last attempt ran out of time (137 when the kill was needed)');
  });

  it('sends its one ping from the exit handler, success or /fail, and removes the container there', () => {
    const lines = code(SYNTHETIC);
    expect(lines.filter((l) => /\bping_ok\b/.test(l))).toHaveLength(1);
    expect(lines.filter((l) => /\bping_fail\b/.test(l))).toHaveLength(1);
    const start = lines.indexOf('finish() {');
    const end = lines.findIndex((l, i) => i > start && l === '}');
    expect(start, 'no finish()').toBeGreaterThan(-1);
    const handler = lines.slice(start, end + 1).join('\n');
    expect(handler).toContain('ping_ok HC_SYNTHETIC_PING_URL');
    expect(handler).toContain('ping_fail HC_SYNTHETIC_PING_URL');
    expect(handler).toContain('timeout 30 docker rm -f "$NAME"');
    expect(handler, 'only with --ping').toMatch(/if \[ -n "\$PING" \]; then/);
    expect(lines).toContain('trap finish EXIT');
    // The verdict is the last line, after anything the ping printed.
    expect(lines.filter((l) => l.startsWith('echo "result=')), 'one result line, printed by the handler').toHaveLength(1);
    expect(handler).toContain('echo "result=');
  });
});

const SYNTH_IMAGE = `sha256:${'a'.repeat(64)}`;
// Invented values; built from parts so that no secret scanner mistakes them for the real thing.
const SYNTH_ENV: Record<string, string> = {
  SYNTHETIC_EMAIL: 'synthetic-sentinel@example.org',
  SYNTHETIC_PASSWORD: ['Sentinel', 'Pw0rd'.repeat(5)].join(''),
  SYNTHETIC_ORG_SLUG: 'zz-synthetic-sentinel',
  SYNTHETIC_PROJECT_ID: '0123456789abcdef0123456789abcdef',
  SYNTHETIC_STAGE: 'pre-processing',
  SYNTHETIC_QUESTION_ID: 'Q-PP-01',
  HC_SYNTHETIC_PING_URL: 'https://hc.invalid/synthetic-ping-sentinel-7f3a',
};

/**
 * The stand-ins the sandbox puts first on PATH. Each records what it was given in $REC.
 *
 * `docker` is stateful: the slow journey (plan s) is a "container" that `docker rm -f` kills, as the real
 * one does, so a run that removes another run's container shows up as a kill.
 */
const SYNTH_STUBS: Record<string, string> = {
  // The plan has one character per `docker run`: p passes, f fails, s passes slowly and can be removed
  // (a `docker rm -f` kills it), h hangs until timeout's TERM, k hangs and ignores TERM (only KILL ends it).
  // STUB_INSPECT_HANG_FIRST makes only the first `docker inspect` hang, as a daemon that recovers does.
  // STUB_WHO names the caller in docker-who, for tests with two runs. STUB_DAEMON_DOWN makes every
  // call exit 1, as an unreachable daemon does; STUB_DAEMON_HANG makes every call hang, as a wedged one does.
  docker: `
printf '%s\\n' "$*" >> "$REC/docker"
printf '%s %s\\n' "\${STUB_WHO:--}" "$*" >> "$REC/docker-who"
[ -z "\${STUB_DAEMON_DOWN:-}" ] || { echo "Cannot connect to the Docker daemon" >&2; exit 1; }
[ -z "\${STUB_DAEMON_HANG:-}" ] || exec /usr/bin/sleep 30
case "$1" in
  inspect)
    [ -z "\${STUB_NO_CONTAINER:-}" ] || exit 1
    i=$(cat "$REC/inspects" 2>/dev/null || echo 0); i=$((i + 1)); echo "$i" > "$REC/inspects"
    [ -z "\${STUB_INSPECT_HANG_FIRST:-}" ] || [ "$i" -ne 1 ] || exec /usr/bin/sleep 30
    echo "\${STUB_IMAGE:-${SYNTH_IMAGE}}" ;;
  rm)
    if [ -e "$REC/running" ]; then
      echo "\${STUB_WHO:--}" >> "$REC/killed"
      kill "$(cat "$REC/running")" 2>/dev/null
      rm -f "$REC/running"
    fi ;;
  run)
    n=$(cat "$REC/runs" 2>/dev/null || echo 0); n=$((n + 1)); echo "$n" > "$REC/runs"
    shift
    names=()
    while [ $# -gt 0 ]; do
      case "$1" in -e|--env) names+=("$2"); shift 2 ;; *) shift ;; esac
    done
    # What the container would receive: only the variables named by -e, from this process's environment.
    for v in "\${names[@]}"; do
      case "$v" in *=*) printf '%s\\n' "$v" ;; *) printf '%s=%s\\n' "$v" "\${!v-<unset>}" ;; esac >> "$REC/dockerenv"
    done
    case "\${STUB_PLAN:n-1:1}" in
      p) echo "step=csrf status=200"; echo "step=readback status=200"; exit 0 ;;
      s) echo $$ > "$REC/running"; trap 'exit 137' TERM
         /usr/bin/sleep "\${STUB_SLOW:-2}" & wait $!
         rm -f "$REC/running"; echo "step=csrf status=200"; echo "step=readback status=200"; exit 0 ;;
      h) exec /usr/bin/sleep 30 ;;
      k) trap '' TERM; exec /usr/bin/sleep 30 ;;
      *) echo "step=save status=502 reason=unexpected_status"; exit 1 ;;
    esac ;;
esac
exit 0`,
  // Records what the script asked for, then runs the real timeout with a short fuse (1 s unless STUB_FUSE), whatever the script asked for.
  timeout: `
printf '%s\\n' "$*" >> "$REC/timeout"
if [ "\${1#--kill-after=}" != "$1" ]; then shift 2; else shift; fi
exec /usr/bin/timeout --kill-after=1 "\${STUB_FUSE:-1}" "$@"`,
  sleep: `
printf '%s\\n' "$*" >> "$REC/sleep"`,
  // The site-origin file must belong to uid 0, which a test cannot arrange, so only the owner field of
  // `stat -c '%u %a'` is replaced (STUB_SITE_UID, default 0). The mode is the file's real one.
  stat: `
if [ "$1" = -c ] && [ "$2" = '%u %a' ]; then
  out=$(/usr/bin/stat "$@") || exit $?
  echo "\${STUB_SITE_UID:-0} \${out#* }"
  exit 0
fi
exec /usr/bin/stat "$@"`,
  curl: `
cat >> "$REC/curl-stdin"
printf '%s\\n' "$*" >> "$REC/curl-argv"
exit "\${STUB_CURL_RC:-0}"`,
};

type SynthOpts = {
  args?: string[];
  plan?: string;
  /** Lines to put in .env, replacing the defaults; null leaves no .env at all. */
  dotenv?: Record<string, string> | null;
  /** Extra lines appended to the .env. */
  extraDotenv?: string;
  env?: Record<string, string>;
  noJourney?: boolean;
  /** Seconds another process holds the lock, from before the script starts. */
  hold?: number;
  /** Read both streams as one, as root's crontab appends them to the log (`stdout` then holds both). */
  merge?: boolean;
  /** Send this signal to the script once its journey is running (`stdout` then holds both streams). */
  signal?: 'TERM' | 'HUP' | 'INT';
  /** What the site-origin file holds, byte for byte; undefined leaves no such file (production's case). */
  site?: string;
  /** The file's mode (default 0644). */
  siteMode?: number;
  /** What stands at the file's path when `site` is set: the file itself (default), a symlink to it, or a directory. */
  siteKind?: 'file' | 'symlink' | 'dir';
};

type SynthRun = {
  status: number;
  stdout: string;
  stderr: string;
  ms: number;
  dir: string;
  docker: string[];
  /** The first word of each docker call. */
  verbs: string[];
  timeout: string[];
  sleeps: string[];
  dockerenv: string[];
  /** Each ping's URL, as the library sent it to curl on stdin. */
  pings: string[];
  curlArgv: string[];
};

/** A sandbox: the script and the library as installed side by side, the stand-ins first on PATH, a .env. */
function synthBox(o: SynthOpts = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), 'ops-host-synth-'));
  const dirs = { host: path.join(dir, 'host'), bin: path.join(dir, 'bin'), rec: path.join(dir, 'rec'), state: path.join(dir, 'state'), ops: path.join(dir, 'ops') };
  for (const d of Object.values(dirs)) mkdirSync(d);
  for (const f of [SYNTHETIC, LIB]) copyFileSync(path.join(HOST_DIR, f), path.join(dirs.host, f));
  for (const [name, body] of Object.entries(SYNTH_STUBS)) {
    writeFileSync(path.join(dirs.bin, name), `#!/usr/bin/env bash\n${body}\n`);
    chmodSync(path.join(dirs.bin, name), 0o755);
  }
  if (!o.noJourney) writeFileSync(path.join(dirs.ops, 'synthetic-journey.mjs'), '// stand-in: the container is a stub\n');
  const envFile = path.join(dir, '.env');
  if (o.dotenv !== null) {
    const lines = Object.entries(o.dotenv ?? SYNTH_ENV).map(([k, v]) => `${k}=${v}`);
    writeFileSync(envFile, `${lines.join('\n')}\n${o.extraDotenv ?? ''}`);
  }
  // The site-origin file: absent unless a test writes it. The path is always the sandbox's, so the host's
  // own /etc/makrai/site-origin is never consulted.
  const siteFile = path.join(dir, 'site-origin');
  if (o.site !== undefined) {
    if (o.siteKind === 'dir') mkdirSync(siteFile);
    else if (o.siteKind === 'symlink') {
      writeFileSync(path.join(dir, 'site-origin.real'), o.site);
      chmodSync(path.join(dir, 'site-origin.real'), o.siteMode ?? 0o644);
      symlinkSync('site-origin.real', siteFile);
    } else {
      writeFileSync(siteFile, o.site);
      chmodSync(siteFile, o.siteMode ?? 0o644);
    }
  }
  // Nothing from the .env is in the environment: every value must come through read_env.
  const env: NodeJS.ProcessEnv = {
    NODE_ENV: 'test',
    PATH: `${dirs.bin}:/usr/bin:/bin`,
    HOME: dir,
    REC: dirs.rec,
    STUB_PLAN: o.plan ?? 'p',
    MAKRAI_STATE_DIR: dirs.state,
    MAKRAI_OPS_DIR: dirs.ops,
    MAKRAI_ENV_FILE: envFile,
    MAKRAI_RETRY_AFTER: '7',
    MAKRAI_SITE_FILE: siteFile,
    ...o.env,
  };
  const script = path.join(dirs.host, SYNTHETIC);
  const rec = (f: string): string[] => (existsSync(path.join(dirs.rec, f)) ? readFileSync(path.join(dirs.rec, f), 'utf8').split('\n').filter(Boolean) : []);
  return { dir, dirs, env, script, rec };
}

function synthRun(o: SynthOpts = {}): SynthRun {
  const box = synthBox(o);
  const { dir, dirs, env, script, rec } = box;
  try {
    if (o.hold) {
      // Another process takes the lock first, as a hand run at 7 past would, and keeps it.
      const lock = path.join(dirs.state, 'synthetic.lock');
      const ready = path.join(dir, 'lock-held');
      spawnSync(
        'bash',
        ['-c', `( exec 9>"${lock}"; flock 9; : > "${ready}"; /usr/bin/sleep ${o.hold} ) </dev/null >/dev/null 2>&1 &\nwhile [ ! -e "${ready}" ]; do /usr/bin/sleep 0.05; done`],
        { stdio: 'ignore', timeout: 10_000 },
      );
    }
    const argv = [script, ...(o.args ?? ['--ping'])];
    // A signal is sent from a wrapper, to the script, once the stub's `docker run` has started. Job control
    // gives the script a process of its own that can receive INT as a terminal would send it.
    const wrapper =
      'set -m; bash "$@" 2>&1 & p=$!; while [ ! -e "$REC/runs" ]; do /usr/bin/sleep 0.05; done; ' +
      'kill -"$SIG" "$p"; wait "$p"; echo "exit=$?"';
    const t0 = Date.now();
    const r = spawnSync('bash', o.signal ? ['-c', wrapper, '_', ...argv] : o.merge ? ['-c', 'exec bash "$@" 2>&1', '_', ...argv] : argv, {
      encoding: 'utf8',
      timeout: 60_000,
      cwd: dir,
      env: o.signal ? { ...env, SIG: o.signal } : env,
    });
    const ms = Date.now() - t0;
    const exit = o.signal ? /^exit=(\d+)$/m.exec(r.stdout) : null;
    const docker = rec('docker');
    return {
      status: exit ? Number(exit[1]) : (r.status ?? -1),
      stdout: o.signal ? r.stdout.replace(/^exit=\d+\n?$/m, '') : r.stdout,
      stderr: r.stderr,
      ms,
      dir,
      docker,
      verbs: docker.map((l) => l.split(' ')[0]),
      timeout: rec('timeout'),
      sleeps: rec('sleep'),
      dockerenv: rec('dockerenv'),
      pings: rec('curl-stdin').map((l) => /^url = "(.*)"$/.exec(l)?.[1] ?? `unparsed: ${l}`),
      curlArgv: rec('curl-argv'),
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * Two runs on one lock. The cron run (`--ping`, plan s: a journey that takes a few seconds) holds it; once its
 * container is running, a hand run starts, says it is waiting, and gets Ctrl-C (SIGINT to its process group).
 */
function synthPair(): { a: { status: number; stdout: string }; b: { status: number; stdout: string }; killed: string[]; who: string[]; pings: string[] } {
  const box = synthBox({ plan: 'sf', env: { STUB_SLOW: '3', STUB_FUSE: '20' } });
  const { dir, env, script, rec } = box;
  try {
    const driver = [
      'set -m',
      `A="${dir}/A.out"; B="${dir}/B.out"`,
      'STUB_WHO=A bash "$S" --ping >"$A" 2>&1 & a=$!',
      'while [ ! -e "$REC/runs" ]; do /usr/bin/sleep 0.05; done',
      'STUB_WHO=B bash "$S" >"$B" 2>&1 & b=$!',
      'while ! grep -q "waiting for the lock" "$B"; do /usr/bin/sleep 0.05; done',
      'kill -INT -- "-$b"; wait "$b"; echo "b=$?"',
      'wait "$a"; echo "a=$?"',
    ].join('\n');
    const r = spawnSync('bash', ['-c', driver], { encoding: 'utf8', timeout: 60_000, cwd: dir, env: { ...env, S: script } });
    const read = (f: string): string => (existsSync(path.join(dir, f)) ? readFileSync(path.join(dir, f), 'utf8') : '');
    return {
      a: { status: Number(/^a=(\d+)$/m.exec(r.stdout)?.[1] ?? -1), stdout: read('A.out') },
      b: { status: Number(/^b=(\d+)$/m.exec(r.stdout)?.[1] ?? -1), stdout: read('B.out') },
      killed: rec('killed'),
      who: rec('docker-who'),
      pings: rec('curl-stdin').map((l) => /^url = "(.*)"$/.exec(l)?.[1] ?? `unparsed: ${l}`),
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const lastLine = (out: string): string => out.trimEnd().split('\n').at(-1) ?? '';
const PASS_LINE = /^result=pass at=\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
const FAIL_LINE = /^result=fail at=\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
const PING = SYNTH_ENV.HC_SYNTHETIC_PING_URL;

describe('makrai-synthetic.sh at run time', () => {
  it('a passing journey sends one success ping, runs once in the web container\'s image, and prints the verdict last', () => {
    const r = synthRun({ plan: 'p' });
    expect(r.status).toBe(0);
    expect(r.pings, 'exactly one ping, the success one').toEqual([PING]);
    expect(lastLine(r.stdout)).toMatch(PASS_LINE);
    expect(r.stdout).toMatch(/^run at=\S+ attempt=1$/m);
    expect(r.stdout).toContain('step=readback status=200');
    expect(r.verbs, 'inspect, one run, then the container is removed').toEqual(['inspect', 'run', 'rm']);
    expect(r.docker[0]).toBe('inspect --format {{.Image}} docker-nextjs-1');
    expect(r.docker[1]).toBe(
      'run --rm --name makrai-synthetic --pull never --read-only --cap-drop ALL --security-opt no-new-privileges ' +
        '--memory 256m --pids-limit 64 --log-driver none -e BASE_URL -e SYNTHETIC_EMAIL -e SYNTHETIC_PASSWORD ' +
        `-e SYNTHETIC_ORG_SLUG -e SYNTHETIC_PROJECT_ID -e SYNTHETIC_STAGE -e SYNTHETIC_QUESTION_ID -v ${r.dir}/ops/synthetic-journey.mjs:/ops/synthetic-journey.mjs:ro ` +
        `--entrypoint node ${SYNTH_IMAGE} /ops/synthetic-journey.mjs`,
    );
    expect(r.docker[2]).toBe('rm -f makrai-synthetic');
    expect(r.timeout, 'every docker call is bounded: 30 s, or 120 s and then killed 10 s later for the run').toEqual([
      '30 docker inspect --format {{.Image}} docker-nextjs-1',
      expect.stringMatching(/^--kill-after=10 120 docker run /),
      '30 docker rm -f makrai-synthetic',
    ]);
  });

  it('hands the values to the container by name and fixes the origin; none is in argv, the ping URL is not either', () => {
    const r = synthRun({ plan: 'p' });
    expect(r.dockerenv).toEqual([
      'BASE_URL=https://makrai.org',
      ...Object.entries(SYNTH_ENV).filter(([k]) => k !== 'HC_SYNTHETIC_PING_URL').map(([k, v]) => `${k}=${v}`),
    ]);
    const argv = [...r.docker, ...r.timeout, ...r.curlArgv].join('\n');
    for (const [k, v] of Object.entries(SYNTH_ENV)) expect(argv, `${k}'s value reached an argument`).not.toContain(v);
    expect(r.docker[1]).not.toMatch(/ -e \w+=/);
  });

  it('retries a failed first attempt once, after the pause, logs both, and a pass on the second sends one success ping', () => {
    const r = synthRun({ plan: 'fp' });
    expect(r.status).toBe(0);
    expect(r.pings).toEqual([PING]);
    expect(r.sleeps, 'the pause between the attempts').toEqual(['7']);
    expect(r.verbs, 'each attempt\'s container is removed before the next').toEqual(['inspect', 'run', 'rm', 'inspect', 'run', 'rm']);
    const out = r.stdout.split('\n');
    const at = (re: RegExp): number => out.findIndex((l) => re.test(l));
    expect(at(/^run at=\S+ attempt=1$/)).toBeGreaterThan(-1);
    expect(at(/^step=save status=502 reason=unexpected_status$/), 'the failed attempt stays on record').toBeGreaterThan(at(/attempt=1$/));
    expect(at(/^attempt=2 at=\S+$/)).toBeGreaterThan(at(/^step=save status=502/));
    expect(at(/^step=readback status=200$/)).toBeGreaterThan(at(/^attempt=2 at=/));
    expect(lastLine(r.stdout)).toMatch(PASS_LINE);
  });

  it('two failed attempts send one /fail and no success ping, and exit 1', () => {
    const r = synthRun({ plan: 'ff' });
    expect(r.status).toBe(1);
    expect(r.pings).toEqual([`${PING}/fail`]);
    expect(r.sleeps).toEqual(['7']);
    expect(r.verbs).toEqual(['inspect', 'run', 'rm', 'inspect', 'run', 'rm']);
    expect(r.stdout.match(/^step=save status=502 reason=unexpected_status$/gm), 'both attempts logged').toHaveLength(2);
    expect(lastLine(r.stdout)).toMatch(FAIL_LINE);
  });

  it('without --ping it runs the same journey and sends nothing, pass or fail', () => {
    for (const [plan, status, verdict] of [['p', 0, PASS_LINE], ['ff', 1, FAIL_LINE]] as const) {
      const r = synthRun({ plan, args: [] });
      expect(r.status, plan).toBe(status);
      expect(r.pings, `${plan}: a hand run says nothing about whether the schedule is alive`).toEqual([]);
      expect(r.curlArgv, `${plan}: curl was not called`).toEqual([]);
      expect(lastLine(r.stdout)).toMatch(verdict);
    }
  });

  it('ignores a BASE_URL in .env and in the environment: the origin is the literal', () => {
    const evil = 'https://evil.example.org';
    const r = synthRun({ plan: 'p', extraDotenv: `BASE_URL=${evil}\n`, env: { BASE_URL: evil } });
    expect(r.status).toBe(0);
    expect(r.dockerenv[0]).toBe('BASE_URL=https://makrai.org');
    expect(r.docker.join('\n')).not.toContain(evil);
  });

  it('with no .env it fails without a ping or a journey: the missing ping is the alarm', () => {
    const r = synthRun({ plan: 'p', dotenv: null });
    expect(r.status).toBe(1);
    expect(r.pings, 'no URL is known, so nothing is pinged').toEqual([]);
    expect(r.docker, 'it never held the lock, so it touched no container').toEqual([]);
    expect(r.stderr).toContain('cannot read');
    expect(lastLine(r.stdout)).toMatch(FAIL_LINE);
  });

  it('a journey that runs out of time is killed, is not a pass (124, or 137 when the kill was needed), and its container is removed', () => {
    // `timeout` kills the docker client, not the container: `docker rm -f` is what ends it. Plan h stops at
    // timeout's TERM (status 124); plan k ignores TERM, as node does as the container's PID 1, so the
    // kill after the grace period is needed (status 137).
    for (const [plan, status] of [['hh', 124], ['kk', 137]] as const) {
      const r = synthRun({ plan });
      expect(r.status, plan).toBe(status);
      expect(r.pings, plan).toEqual([`${PING}/fail`]);
      const runs = r.timeout.filter((t) => t.includes(' docker run '));
      expect(runs, plan).toHaveLength(2);
      for (const t of runs) expect(t).toMatch(/^--kill-after=10 120 docker run --rm --name makrai-synthetic /);
      expect(r.verbs, `${plan}: every run is followed by a removal, the last one by the exit handler`).toEqual(['inspect', 'run', 'rm', 'inspect', 'run', 'rm']);
      expect(r.docker.filter((l) => l.startsWith('rm ')).every((l) => l === 'rm -f makrai-synthetic')).toBe(true);
      expect(lastLine(r.stdout), plan).toMatch(FAIL_LINE);
    }
  }, 30_000);

  it.each([
    ['TERM', 'a kill or a shutdown'],
    ['HUP', 'a dropped ssh session'],
    ['INT', 'Ctrl-C'],
  ] as const)('a %s (%s) mid-run is a failure, never a pass: /fail, result=fail last, status 130, the container removed', (signal, _what) => {
    // The exit handler decides on the status it is entered with. Without `trap 'exit 130' HUP INT TERM` that
    // is the status of the last command, 0, and a run that was killed would send the success ping.
    const r = synthRun({ plan: 'h', signal });
    expect(r.status).toBe(130);
    expect(r.pings).toEqual([`${PING}/fail`]);
    expect(lastLine(r.stdout)).toMatch(FAIL_LINE);
    expect(r.verbs.at(-1), 'the container is removed').toBe('rm');
  }, 30_000);

  it('an unreachable Docker daemon is a /fail and a result line: the exit handler goes on after a failed docker call', () => {
    const r = synthRun({ plan: 'p', env: { STUB_DAEMON_DOWN: '1' } });
    expect(r.status).toBe(1);
    expect(r.pings).toEqual([`${PING}/fail`]);
    expect(r.stdout.match(/^step=image status=0 reason=no_web_container$/gm), 'inspect failed: no such container').toHaveLength(2);
    expect(r.stdout).not.toContain('docker_timeout');
    expect(lastLine(r.stdout)).toMatch(FAIL_LINE);
  });

  it('a wedged Docker daemon is a /fail and not silence: every call is bounded, the ping still goes out', () => {
    // Each call here is cut off after 1 s by the stand-in timeout; in production it is 30 s.
    const r = synthRun({ plan: 'p', env: { STUB_DAEMON_HANG: '1' } });
    expect(r.status).not.toBe(0);
    expect(r.pings).toEqual([`${PING}/fail`]);
    expect(r.verbs, 'inspect, the removal before the retry, inspect, the removal in the exit handler').toEqual(['inspect', 'rm', 'inspect', 'rm']);
    expect(r.stdout.match(/^step=image status=0 reason=docker_timeout$/gm), 'the daemon did not answer: its own reason').toHaveLength(2);
    expect(r.stdout).not.toContain('no_web_container');
    expect(lastLine(r.stdout)).toMatch(FAIL_LINE);
  }, 30_000);

  it('a hung first inspect is docker_timeout, and a second attempt that answers passes: the status is not carried over', () => {
    // A daemon that was wedged for the first attempt and answers for the second (the retry exists for this).
    // The first attempt's 124 must not leak into the second, or a healthy second attempt would be reported as
    // a timeout too.
    const r = synthRun({ plan: 'p', env: { STUB_INSPECT_HANG_FIRST: '1' } });
    expect(r.status).toBe(0);
    expect(r.stdout.match(/^step=image status=0 reason=docker_timeout$/gm), 'attempt 1: the daemon did not answer').toHaveLength(1);
    expect(r.stdout).not.toContain('no_web_container');
    expect(r.stdout).toMatch(/^attempt=2 at=\S+$/m);
    expect(r.stdout, 'attempt 2 ran the journey').toContain('step=readback status=200');
    expect(r.sleeps).toEqual(['7']);
    expect(r.verbs, 'inspect (hung), the removal before the retry, inspect, run, the removal in the exit handler').toEqual(['inspect', 'rm', 'inspect', 'run', 'rm']);
    expect(r.pings, 'one success ping').toEqual([PING]);
    expect(lastLine(r.stdout)).toMatch(PASS_LINE);
  }, 30_000);

  it('a hand run that is stopped while it waits for the lock removes nothing, and the run that holds the lock is untouched', () => {
    // Ctrl-C at a hand run that is waiting at 7 past used to run `docker rm -f makrai-synthetic` in the exit
    // handler, which killed the cron run's container: a false failure, and a /fail if it hit the second attempt.
    const r = synthPair();
    expect(r.b.stdout, 'the hand run says it is waiting, so it is not silent').toMatch(/^waiting for the lock at=\S+$/m);
    expect(r.b.status, 'stopped').toBe(130);
    expect(lastLine(r.b.stdout)).toMatch(FAIL_LINE);
    expect(r.who.filter((l) => l.startsWith('B ')), 'the waiting run made no docker call at all').toEqual([]);
    expect(r.killed, 'no container was removed under the run that holds the lock').toEqual([]);
    expect(r.a.status).toBe(0);
    expect(r.pings, 'the holder pinged success, once, and nothing else was sent').toEqual([PING]);
    expect(lastLine(r.a.stdout)).toMatch(PASS_LINE);
  }, 40_000);

  it.each([
    ['not an image ID', 'nginx:latest'],
    ['a short digest', 'sha256:abc'],
    ['an upper-case digest', `sha256:${'A'.repeat(64)}`],
    ['a tag with a digest', `ghcr.io/example/web@sha256:${'a'.repeat(64)}`],
  ])('refuses %s from docker inspect: no run, a failed attempt, /fail', (_label, image) => {
    const r = synthRun({ plan: 'p', env: { STUB_IMAGE: image } });
    expect(r.status).toBe(1);
    expect(r.verbs).not.toContain('run');
    expect(r.stdout.match(/^step=image status=0 reason=not_an_image_id$/gm)).toHaveLength(2);
    expect(r.pings).toEqual([`${PING}/fail`]);
  });

  it('with no web container it runs nothing and fails', () => {
    const r = synthRun({ plan: 'p', env: { STUB_NO_CONTAINER: '1' } });
    expect(r.status).toBe(1);
    expect(r.verbs).not.toContain('run');
    expect(r.stdout).toContain('step=image status=0 reason=no_web_container');
    expect(r.pings).toEqual([`${PING}/fail`]);
  });

  it('with root\'s copy of the journey missing it starts no container (a bind mount would create a directory there) and fails', () => {
    const r = synthRun({ plan: 'p', noJourney: true });
    expect(r.status).toBe(1);
    expect(r.verbs.filter((v) => v !== 'rm'), 'no inspect, no run').toEqual([]);
    expect(r.stderr).toContain('synthetic-journey.mjs is missing');
    expect(r.pings).toEqual([`${PING}/fail`]);
  });

  it('a hand run that holds the lock at 7 past delays the cron run; it does not fail it', () => {
    const r = synthRun({ plan: 'p', hold: 2 });
    expect(r.status, r.stderr).toBe(0);
    expect(r.stderr).not.toContain('still going');
    expect(r.pings, 'the cron run waited its turn and pinged success').toEqual([PING]);
    expect(r.ms, 'it did wait for the lock').toBeGreaterThan(1000);
    expect(lastLine(r.stdout)).toMatch(PASS_LINE);
  }, 30_000);

  it('a ping that cannot be sent is reported before the verdict, and does not change it: the log ends with result=', () => {
    // Root's crontab appends both streams to one log, so the verdict is last in the two together.
    for (const [plan, status, warning, verdict] of [
      ['p', 0, 'WARNING: the success ping could not be sent', PASS_LINE],
      ['ff', 1, 'the failure ping could not be sent', FAIL_LINE],
    ] as const) {
      const r = synthRun({ plan, merge: true, env: { STUB_CURL_RC: '22' } });
      expect(r.status, plan).toBe(status);
      const lines = r.stdout.trimEnd().split('\n');
      const said = lines.findIndex((l) => l.includes(warning));
      expect(said, `${plan}: the failed ping is reported`).toBeGreaterThan(-1);
      expect(lines.at(-1), `${plan}: nothing follows the verdict`).toMatch(verdict);
      expect(said).toBeLessThan(lines.length - 1);
    }
  });

  it('refuses an unknown argument before it does anything: exit 2, no ping, no docker', () => {
    const r = synthRun({ args: ['--bogus'] });
    expect(r.status).toBe(2);
    expect(r.stderr).toContain('usage: makrai-synthetic.sh [--ping]');
    expect(r.docker).toEqual([]);
    expect(r.pings).toEqual([]);
  });
});

const SITE_PROD = 'https://makrai.org';
const SITE_STAGING = 'https://staging.makrai.org';

/** Cases the origin file must be refused for. `site` is the file's bytes. */
const BAD_SITE_FILES: Array<[string, SynthOpts]> = [
  ['an origin that only starts with the allowed one', { site: 'https://makrai.org.evil.test\n' }],
  ['an origin that only ends with the allowed one', { site: 'https://evil-staging.makrai.org\n' }],
  ['another scheme', { site: 'http://makrai.org\n' }],
  ['a trailing slash', { site: 'https://makrai.org/\n' }],
  ['capital letters', { site: 'HTTPS://MAKRAI.ORG\n' }],
  ['a trailing space', { site: 'https://staging.makrai.org \n' }],
  ['a trailing space and no newline', { site: 'https://staging.makrai.org ' }],
  ['a leading space', { site: ' https://staging.makrai.org\n' }],
  ['a carriage return', { site: 'https://staging.makrai.org\r\n' }],
  ['two lines', { site: 'https://staging.makrai.org\nhttps://makrai.org\n' }],
  ['the same origin twice', { site: 'https://makrai.org\nhttps://makrai.org\n' }],
  ['a blank line after the origin', { site: 'https://makrai.org\n\n' }],
  ['an empty file', { site: '' }],
  ['a lone newline', { site: '\n' }],
  ['a mode that lets others write (0666)', { site: 'https://staging.makrai.org\n', siteMode: 0o666 }],
  ['a mode that lets others write (0646)', { site: 'https://staging.makrai.org\n', siteMode: 0o646 }],
  ['a mode that lets the group write (0664)', { site: 'https://staging.makrai.org\n', siteMode: 0o664 }],
  ['a mode that lets the group write (0620)', { site: 'https://staging.makrai.org\n', siteMode: 0o620 }],
  ['an owner other than root', { site: 'https://staging.makrai.org\n', env: { STUB_SITE_UID: '1000' } }],
  ['a symlink, even to a good file', { site: 'https://staging.makrai.org\n', siteKind: 'symlink' }],
  ['a directory', { site: 'https://staging.makrai.org\n', siteKind: 'dir' }],
];

/** The library's function on its own, with the same stand-ins and the same sandbox as the script's runs. */
function siteOrigin(o: SynthOpts): { status: number; stdout: string; stderr: string } {
  const box = synthBox(o);
  try {
    const r = spawnSync('bash', ['-c', '. "$1"; site_origin', '_', path.join(box.dirs.host, LIB)], { encoding: 'utf8', timeout: 20_000, cwd: box.dir, env: box.env });
    return { status: r.status ?? -1, stdout: r.stdout, stderr: r.stderr };
  } finally {
    rmSync(box.dir, { recursive: true, force: true });
  }
}

describe('site_origin in makrai-lib.sh: the host scripts take their origin from a root-owned file', () => {
  it('names the file, lets only MAKRAI_SITE_FILE move it, and never touches .env', () => {
    const src = text(LIB);
    const start = src.indexOf('\nsite_origin() {');
    expect(start, 'site_origin is defined').toBeGreaterThan(-1);
    const body = src.slice(start, src.indexOf('\n}\n', start) + 3);
    expect(body).toContain('${MAKRAI_SITE_FILE:-/etc/makrai/site-origin}');
    expect(body, 'the origin is not read through .env').not.toMatch(/read_env|load_env|\.env\b|MAKRAI_ENV_FILE/);
    expect(body).toContain('is not usable');
    expect(body, 'the two allowed origins, and no others').toContain(SITE_PROD);
    expect(body).toContain(SITE_STAGING);
    const active = body.split('\n').filter((l) => !l.trimStart().startsWith('#')).join('\n');
    expect([...new Set(active.match(/https:\/\/[a-z.]+/g))].sort(), 'in code, not comments').toEqual([SITE_PROD, SITE_STAGING].sort());
  });

  it('prints https://makrai.org when the file is absent: production needs no new step', () => {
    const r = siteOrigin({});
    expect(r).toEqual({ status: 0, stdout: `${SITE_PROD}\n`, stderr: '' });
  });

  it.each([
    ['the production origin', 'https://makrai.org\n', SITE_PROD],
    ['the staging origin', 'https://staging.makrai.org\n', SITE_STAGING],
    ['the staging origin with no final newline', 'https://staging.makrai.org', SITE_STAGING],
  ])('prints %s from a root-owned file nobody else can write', (_n, site, want) => {
    for (const siteMode of [0o644, 0o600, 0o640, 0o444]) {
      const r = siteOrigin({ site, siteMode });
      expect(r, `mode ${siteMode.toString(8)}`).toEqual({ status: 0, stdout: `${want}\n`, stderr: '' });
    }
  });

  it.each(BAD_SITE_FILES)('refuses %s: prints nothing, says so on stderr, returns 3', (_n, o) => {
    const r = siteOrigin(o);
    expect(r.status).toBe(3);
    expect(r.stdout).toBe('');
    expect(r.stderr).toMatch(/^makrai: site origin file \S+\/site-origin is not usable\n$/);
  });
});

describe('makrai-synthetic.sh: the origin file decides where the password goes', () => {
  it('with no file, signs in to https://makrai.org exactly as before', () => {
    const r = synthRun({ plan: 'p' });
    expect(r.status).toBe(0);
    expect(r.dockerenv[0]).toBe(`BASE_URL=${SITE_PROD}`);
    expect(lastLine(r.stdout)).toMatch(PASS_LINE);
    expect(r.pings).toEqual([PING]);
  });

  it('with a production file, the same', () => {
    const r = synthRun({ plan: 'p', site: 'https://makrai.org\n' });
    expect(r.status).toBe(0);
    expect(r.dockerenv[0]).toBe(`BASE_URL=${SITE_PROD}`);
  });

  it('with the staging file, signs in to https://staging.makrai.org and nowhere else', () => {
    const r = synthRun({ plan: 'p', site: 'https://staging.makrai.org\n' });
    expect(r.status).toBe(0);
    expect(r.dockerenv[0]).toBe(`BASE_URL=${SITE_STAGING}`);
    expect(r.docker.join('\n')).not.toContain(SITE_PROD);
    expect(lastLine(r.stdout)).toMatch(PASS_LINE);
  });

  it('a BASE_URL in .env or in the environment does not move the staging origin either', () => {
    const evil = 'https://evil.example.org';
    const r = synthRun({ plan: 'p', site: 'https://staging.makrai.org\n', extraDotenv: `BASE_URL=${evil}\n`, env: { BASE_URL: evil } });
    expect(r.dockerenv[0]).toBe(`BASE_URL=${SITE_STAGING}`);
    expect(r.docker.join('\n')).not.toContain(evil);
  });

  it.each(BAD_SITE_FILES)('with %s it stops before any request, any container, any ping and any use of .env', (_n, o) => {
    for (const args of [['--ping'], []]) {
      const r = synthRun({ ...o, plan: 'p', args });
      expect(r.status, `${args.join(' ') || 'by hand'}: exit status`).toBe(3);
      expect(r.stderr).toMatch(/^makrai: site origin file \S+\/site-origin is not usable$/m);
      expect(r.docker, 'no docker call: the password never left the script').toEqual([]);
      expect(r.dockerenv).toEqual([]);
      expect(r.curlArgv, 'curl was not called').toEqual([]);
      expect(r.pings, 'no ping: the origin is checked before .env, so no URL is known').toEqual([]);
      expect(r.stdout, 'no journey step ran').not.toMatch(/step=|run at=|result=/);
      expect(`${r.stdout}${r.stderr}`, 'the password is not echoed').not.toContain(SYNTH_ENV.SYNTHETIC_PASSWORD);
    }
  });

  it('checks the origin before it reads .env: a missing .env does not hide a bad origin file', () => {
    const r = synthRun({ plan: 'p', dotenv: null, site: 'https://makrai.org.evil.test\n' });
    expect(r.status).toBe(3);
    expect(r.stderr).toContain('is not usable');
    expect(r.stderr).not.toContain('cannot read');
  });
});

describe('the README and the runbook for the hourly synthetic journey (Task 20b)', () => {
  const README = readFileSync(path.join(HOST_DIR, 'README.md'), 'utf8');
  const DEPLOY = readFileSync('docs/runbooks/deployment.md', 'utf8');
  // Prose is hard-wrapped, so compare with whitespace collapsed.
  const flat = (t: string): string => t.replace(/\s+/g, ' ');
  const journey = (): string => section(README, '## Hourly synthetic journey (Task 20b)');
  // Pre-check A's write-if-absent line: it saves root's crontab as the rollback copy only when its hash is the
  // previous release's, which the agent hands over and the owner pastes in place of the placeholder.
  const SAVE_PREV = `[ -e /root/makrai-stage/crontab.root.prev ] || { [ "$(crontab -l | sha256sum | cut -d' ' -f1)" = '<previous release crontab.root sha256>' ] && crontab -l > /root/makrai-stage/crontab.root.prev; }`;
  /** What a reader runs in that section: fenced lines, `\` continuations joined into one command. */
  const commands = (): string[] => {
    const out: string[] = [];
    let pending = '';
    for (const line of fenced(journey())) {
      const t = line.trim();
      if (t.endsWith('\\')) {
        pending += `${t.slice(0, -1).trim()} `;
        continue;
      }
      out.push(pending + t);
      pending = '';
    }
    return out;
  };

  it('the install map lists the script and root\'s copy of the journey', () => {
    expect(README).toContain('| `ops/host/makrai-synthetic.sh` | `/usr/local/sbin/makrai-synthetic.sh` | root:root | 0755 |');
    expect(README).toMatch(/\| `scripts\/synthetic-journey\.mjs` \| `\/usr\/local\/lib\/makrai\/synthetic-journey\.mjs`[^|]*\| root:root \| 0644 \|/);
  });

  it('the root-jobs table has the hourly journey, with its log and its check', () => {
    expect(README).toContain('| 7 past every hour | `makrai-synthetic.sh --ping` | `synthetic.log` | `HC_SYNTHETIC_PING_URL` |');
    expect(flat(README)).toContain('Root runs five jobs from `crontab.root`');
  });

  it('names the seven keys the script needs, under what the scripts need on the host', () => {
    const needs = flat(section(README, '## What the scripts need on the host'));
    for (const key of SYNTH_KEYS) expect(needs, `${key} is not named`).toContain(`\`${key}\``);
    expect(needs).toContain('`BASE_URL` is not a key');
    expect(needs).toContain('letters and digits only');
    // The floor is 8, not 24: the pre-check and this sentence say the same number.
    expect(needs).toContain('and at least 8 of them');
    expect(needs).not.toContain('at least 24');
    expect(README, 'the pre-check once required 24').not.toContain('{24,}');
  });

  it('the install chain stages, hash-checks and installs makrai-lib.sh before the script: the script calls site_origin from it', () => {
    // Run with the library of an earlier release, the script exits 127 on `site_origin` before its exit handler
    // exists, so no ping is sent. Every command that installs the script therefore installs the library first.
    const sha = (f: string): string => createHash('sha256').update(readFileSync(f)).digest('hex');
    const chains = commands().filter((c) => c.includes('/usr/local/sbin/makrai-synthetic.sh') && c.includes('install -m 0755'));
    expect(chains, 'one chain installs the script').toHaveLength(1);
    const steps = chains[0].split(' && ');
    const at = (needle: string): number => steps.findIndex((x) => x.includes(needle));
    const stageLib = at('install -m 0600 ops/host/makrai-lib.sh /root/makrai-stage/makrai-lib.sh');
    const stageScript = at('install -m 0600 ops/host/makrai-synthetic.sh /root/makrai-stage/makrai-synthetic.sh');
    const check = at('sha256sum -c --strict');
    const installLib = at('install -m 0755 /root/makrai-stage/makrai-lib.sh /usr/local/bin/makrai-lib.sh');
    const installScript = at('install -m 0755 /root/makrai-stage/makrai-synthetic.sh /usr/local/sbin/makrai-synthetic.sh');
    for (const [name, i] of Object.entries({ stageLib, stageScript, check, installLib, installScript })) expect(i, name).toBeGreaterThan(-1);
    expect(stageLib, 'the library is staged').toBeLessThan(check);
    expect(stageScript).toBeLessThan(check);
    expect(check, 'nothing is installed before the hashes agree').toBeLessThan(installLib);
    expect(installLib, 'the library is installed before the script').toBeLessThan(installScript);
    expect(steps[check], 'the library is in the strict check, with its real sha256').toContain(`${sha(path.join(HOST_DIR, LIB))} /root/makrai-stage/makrai-lib.sh`);
    const hands = flat(section(README, '## What the scripts need on the host'));
    expect(hands, 'the needs paragraph says the script needs the library').toContain('and the current `/usr/local/bin/makrai-lib.sh` (the script calls its `site_origin`; the install chain installs the library first)');
    expect(flat(journey()), 'the chain\'s own text says it').toContain('The script needs this library');
    expect(flat(DEPLOY), 'deployment.md 7.4 says the reinstall includes the library').toContain('stages, hash-checks and installs the current `makrai-lib.sh` before the script');
  });

  it('the Rules say where the origin and the code come from, and the password\'s format', () => {
    const rules = flat(section(README, '## Rules'));
    expect(rules).toContain('the root-owned `/etc/makrai/site-origin` says so (`site_origin` in `makrai-lib.sh`), and the origin is never a `.env` key');
    expect(rules).toContain('root\'s copy in `/usr/local/lib/makrai`, with `--pull never`, in the image of the running web container');
    expect(rules).toContain('values by name (`-e NAME`), never in argv');
    expect(rules).toContain('`SYNTHETIC_PASSWORD` is letters and digits only: a `$` would break `load_env` under `set -u`, and with it the operator\'s backup jobs');
  });

  it('the pre-checks print counts and status only, and enforce the password format before anything is installed', () => {
    const cmds = commands();
    for (const c of [
      'sudo -u <operator> git -C /srv/makrai/app describe --tags --exact-match',
      'install -d -m 0700 /root/makrai-stage',
      'crontab -l | sha256sum',
      SAVE_PREV,
      'sha256sum < /root/makrai-stage/crontab.root.prev',
      "docker inspect --format '{{.Image}}' docker-nextjs-1 | grep -cE '^sha256:[0-9a-f]{64}$'",
      "stat -c '%U %a' /srv/makrai/app/.env",
      'for k in SYNTHETIC_EMAIL SYNTHETIC_PASSWORD SYNTHETIC_ORG_SLUG SYNTHETIC_PROJECT_ID SYNTHETIC_STAGE SYNTHETIC_QUESTION_ID HC_SYNTHETIC_PING_URL; do setenv_secret "$k"; done',
      "grep -cE '^(SYNTHETIC_EMAIL|SYNTHETIC_PASSWORD|SYNTHETIC_ORG_SLUG|SYNTHETIC_PROJECT_ID|SYNTHETIC_STAGE|SYNTHETIC_QUESTION_ID|HC_SYNTHETIC_PING_URL)=.' /srv/makrai/app/.env",
      "grep -cE '^SYNTHETIC_PASSWORD=[A-Za-z0-9]{8,}$' /srv/makrai/app/.env",
      "grep -cE '^HC_SYNTHETIC_PING_URL=https://hc-ping\\.com/[0-9a-f-]{36}$' /srv/makrai/app/.env",
      "sudo -u <operator> bash -c '. /usr/local/bin/makrai-lib.sh; load_env; echo ok'",
    ]) {
      expect(cmds, `the section does not run: ${c}`).toContain(c);
    }
    // The order is the safety of the rollback copy: the live hash is printed first, the copy is saved only if
    // absent and only when the live crontab is the previous release's, and the saved copy's hash is checked
    // on the very next line.
    const live = cmds.indexOf('crontab -l | sha256sum');
    const save = cmds.indexOf(SAVE_PREV);
    expect(live, 'the live hash is printed before the copy is saved').toBeLessThan(save);
    expect(cmds[save + 1], 'the saved copy is checked right after it is written').toBe('sha256sum < /root/makrai-stage/crontab.root.prev');
    // No command prints a value: the secrets come in at a hidden prompt, and every command that names the
    // file, directly or through $f, is a count (`grep -c`), the owner and mode (`stat -c`), or the strip.
    const STRIP = `f=/srv/makrai/app/.env; ( umask 077; grep -vE '^(SYNTHETIC_(EMAIL|PASSWORD|ORG_SLUG|PROJECT_ID|STAGE|QUESTION_ID|ASSESSMENT_ID)|HC_SYNTHETIC_PING_URL)=' "$f" > "$f.new" ) && cat "$f.new" > "$f" && shred -u "$f.new"`;
    const allowed = /^(grep -cE '[^']+' \/srv\/makrai\/app\/\.env|stat -c '%U %a' \/srv\/makrai\/app\/\.env)$/;
    const naming = cmds.filter((c) => /\.env\b|\$f\b|\$\{f\}/.test(c));
    expect(naming.length, 'the section runs commands that name .env').toBeGreaterThan(4);
    expect(naming.filter((c) => !allowed.test(c) && c !== STRIP), 'a command that could print a value').toEqual([]);
  });

  it('says what to do when a pre-check does not print what is expected, before anything is installed', () => {
    const doc = flat(journey());
    // Pre-check A: a crontab that is not the previous release's is a stop; the rollback copy is never overwritten.
    expect(doc).toContain('If either hash differs, or anything else prints, stop and show the diff');
    expect(doc).toContain('it is written only if absent');
    // ... and the saved copy must be the previous release's crontab, not one left by an abandoned window.
    expect(doc).toContain('the hash of root\'s crontab before it, the one the agent handed over from `<previous release tag>`, twice (the third line for the live crontab, the fifth for the saved copy)');
    expect(doc).toContain('the rollback would restore that older crontab');
    // A stop at Pre-check A leaves no wrong copy behind; after the chain the copy is never removed.
    expect(doc).toContain('and only if the live crontab is the previous release\'s (paste the handed-over hash in place of the placeholder): a drifted crontab is never saved');
    expect(doc).toContain('If the fifth line differs, or fails because nothing was saved, and the chain has not run, `rm -f /root/makrai-stage/crontab.root.prev`, fix the cause and run Pre-check A again. After the chain has run, never remove it: it is the rollback.');
    // Pre-check B runs after the values are in .env, so a bad value must be fixed or removed before leaving.
    expect(doc).toContain(
      'Anything else: stop. Correct the value with `setenv_secret <KEY>` and run Pre-check B again, or abandon the install: remove the seven keys with the strip command under Rollback, then `rm -f /root/makrai-stage/crontab.root.prev`, before leaving the window. Do not run the chain.',
    );
  });

  it('names the owner\'s own session (12.1) as the place for the pastes, and the four values the agent hands over', () => {
    const doc = flat(journey());
    expect(doc).toContain("the owner's own session (deployment.md 12.1)");
    expect(doc).not.toContain('(deployment.md 12.2)');
    expect(doc).toContain('the agent hands over four values');
    expect(doc).toContain('`<previous release tag>`');
    expect(doc).not.toContain('<the commit before>');
  });

  it('records the two daily checks beside the host check: Simple, period 1 day, grace 36 h', () => {
    const doc = flat(journey());
    expect(doc).toContain('`makrai-ci-audit` (`ci.yml`) and `makrai-image-scan` (`image-scan.yml`)');
    expect(doc).toContain('each is Simple, period 1 day, grace 36 h, not a cron time');
    expect(doc).toContain("GitHub's schedule is best-effort");
  });

  it('the install is one && chain: stage, compare strictly, install the staged copies, then the crontab', () => {
    const chains = commands().filter((c) => c.startsWith('cd /srv/makrai/app && '));
    expect(chains, 'one chain installs the journey').toHaveLength(1);
    const steps = chains[0].split(/\s*&&\s*/);
    const STAGE = '/root/makrai-stage';
    const staged = [`${STAGE}/makrai-lib.sh`, `${STAGE}/makrai-synthetic.sh`, `${STAGE}/synthetic-journey.mjs`, `${STAGE}/crontab.root`];
    expect(steps.slice(0, 6)).toEqual([
      'cd /srv/makrai/app',
      `install -d -m 0700 ${STAGE}`,
      `install -m 0600 ops/host/makrai-lib.sh ${staged[0]}`,
      `install -m 0600 ops/host/makrai-synthetic.sh ${staged[1]}`,
      `install -m 0600 scripts/synthetic-journey.mjs ${staged[2]}`,
      `install -m 0600 ops/host/crontab.root ${staged[3]}`,
    ]);
    // The library's hash is the file's own, pinned (a test below keeps it true); the other three are placeholders the owner fills in.
    const libLine = `${createHash('sha256').update(readFileSync(path.join(HOST_DIR, LIB))).digest('hex')} ${staged[0]}`;
    expect(steps[6], 'the library is compared first, with its real hash').toContain(`printf '%s  %s\\n' ${libLine} '<`);
    expect(compareProblems(steps[6].replace(libLine, '').replace(/printf '%s {2}%s\\n'\s+/, "printf '%s  %s\\n' "), staged.slice(1)), 'the compare').toEqual([]);
    expect(steps.slice(7)).toEqual([
      `install -m 0755 ${staged[0]} /usr/local/bin/makrai-lib.sh`,
      `install -m 0755 ${staged[1]} /usr/local/sbin/makrai-synthetic.sh`,
      `install -m 0644 ${staged[2]} /usr/local/lib/makrai/synthetic-journey.mjs`,
      '{ [ -e /var/log/makrai/synthetic.log ] || install -m 0600 /dev/null /var/log/makrai/synthetic.log; }',
      `crontab ${staged[3]}`,
    ]);
  });

  it('the post-check runs the journey once without --ping and then counts what it left', () => {
    const cmds = commands();
    for (const c of [
      '/usr/local/sbin/makrai-synthetic.sh >> /var/log/makrai/synthetic.log 2>&1; echo rc=$?',
      'tail -n 8 /var/log/makrai/synthetic.log',
      "stat -c '%a %U:%G %n' /usr/local/bin/makrai-lib.sh /usr/local/sbin/makrai-synthetic.sh /usr/local/lib/makrai/synthetic-journey.mjs /var/log/makrai/synthetic.log",
      "crontab -l | grep -c 'makrai-synthetic.sh --ping'",
      'docker ps -a --filter name=makrai-synthetic -q | wc -l',
    ]) {
      expect(cmds, `the post-check does not run: ${c}`).toContain(c);
    }
  });

  it('the rollback restores the saved crontab, removes the two files, and strips the keys without changing .env\'s owner', () => {
    const cmds = commands();
    expect(cmds).toContain('crontab /root/makrai-stage/crontab.root.prev');
    expect(cmds).toContain('rm -f /usr/local/sbin/makrai-synthetic.sh /usr/local/lib/makrai/synthetic-journey.mjs');
    // The rollback ends by checking itself: no line of root's crontab names the script any more.
    const rollback = cmds.indexOf('crontab /root/makrai-stage/crontab.root.prev');
    expect(cmds[rollback + 2]).toBe('crontab -l | grep -c makrai-synthetic');
    expect(flat(journey())).toContain('Expect `0`');
    const strip = cmds.filter((c) => /grep -vE/.test(c));
    expect(strip).toEqual([
      `f=/srv/makrai/app/.env; ( umask 077; grep -vE '^(SYNTHETIC_(EMAIL|PASSWORD|ORG_SLUG|PROJECT_ID|STAGE|QUESTION_ID|ASSESSMENT_ID)|HC_SYNTHETIC_PING_URL)=' "$f" > "$f.new" ) && cat "$f.new" > "$f" && shred -u "$f.new"`,
    ]);
    // As root, sed -i replaces the file and makes root its owner, which breaks the operator's jobs.
    expect(cmds.filter((c) => /\bsed\b[^|]*\s-i\b/.test(c))).toEqual([]);
    expect(flat(journey())).toContain('Never `sed -i` as root');
  });

  it('the rollback stops the host first, makes the new check and sets the secret in every state, and names what to revert', () => {
    // synthetic.yml is manual-only and its GitHub secret is deleted, so the host's rollback alone would leave
    // nothing running the journey on a schedule.
    const all = flat(journey());
    const rollback = all.slice(all.indexOf('**Rollback**'));
    const at = (s: string): number => rollback.indexOf(s);

    // The host job goes first, and its check is paused at once, so it does not alert on pings it no longer gets.
    expect(rollback).toContain('The host job goes first, so the host stops pinging before anything else changes');
    expect(rollback).not.toContain('so that a check never has two senders');
    expect(rollback).toContain("Right after `crontab /root/makrai-stage/crontab.root.prev` has run, pause the host's check");

    // GitHub's schedule is hours late or does not fire, so it cannot meet an hourly check. In every state of the
    // owner's steps, the restored secret points at a new check made for the rollback, with the daily GitHub
    // checks' tolerance, and never at the host's check, which keeps its own URL and its Cron 7 * * * * / 30 minute
    // setting. There is no state in which "the revert alone is enough": the old check is not made for it either.
    expect(rollback).toContain("Do this whether or not the owner's steps under **The check** are done");
    for (const exception of ['the revert alone is enough', 'are not done yet', 'still exists and points at the old check']) {
      expect(rollback, exception).not.toContain(exception);
    }
    expect(rollback).toContain("Never give the secret the URL of the host's check");
    expect(rollback).toContain('which keeps its own URL and its Cron `7 * * * *`, grace 30 minutes setting for the host job');
    expect(rollback).not.toContain('of the check the schedule should report to');
    expect(rollback).not.toContain('unless the restored secret is its URL');

    // The order: the crontab goes back, the host's check is paused, the new check exists, the secret is set, and only
    // then does the pull request that gives the schedule back merge.
    const order = [
      'crontab /root/makrai-stage/crontab.root.prev',
      "pause the host's check",
      'create the check `makrai-synthetic-gh` (Simple, period 1 day, grace 36 h, email on)',
      'set the GitHub secret `HC_SYNTHETIC_PING_URL` to that URL, with `gh secret set HC_SYNTHETIC_PING_URL -R <owner>/<repo>`, at its masked prompt, in a terminal outside the Claude app',
      'merge the pull request that gives the schedule back',
      'reverts commit c18fb6c (`ci: make the synthetic workflow manual-only`)',
    ];
    const found = order.map(at);
    expect(found.map((i, n) => `${order[n]}: ${i > -1 ? 'written' : 'MISSING'}`)).toEqual(order.map((s) => `${s}: written`));
    expect(found, 'in this order').toEqual([...found].sort((a, b) => a - b));
    expect(new Set(found).size, 'each at its own place').toBe(found.length);

    // What to revert: the one commit, not the whole pull request (which also lowered the password floor to {8,},
    // which the live password needs), with the wording of this README and of 7.4 rewritten in the same pull request.
    // Removing the host job is a hand-written pull request, not a revert of the one that added it (#57).
    expect(rollback).toContain('Revert that commit, not the whole of the pull request that carried it');
    expect(rollback).toContain('lowered the password floor of Pre-check B to `{8,}`, which the live password needs, and reverting it whole would undo that');
    expect(rollback).toContain('rewrites the wording of this README and of deployment.md 7.4 that says `synthetic.yml` is manual-only');
    expect(rollback).toContain('Removing the host job from the repository is a separate, hand-written pull request, not a `git revert` of #57');
    for (const file of ['ops/host/crontab.root', 'ops/host/makrai-synthetic.sh', '__tests__/lint/dead-man-switches.test.ts', '__tests__/lint/ops-host-scripts.test.ts', '__tests__/lint/service-parameters.test.ts']) {
      expect(rollback.slice(at('Removing the host job from the repository')), file).toContain(file);
    }
    expect(rollback).not.toContain('revert the change that made');
    expect(rollback).not.toContain('revert the change that added the host job');

    // The wording of the soak, when the workflow still ran the schedule.
    expect(rollback).not.toContain("GitHub's schedule was never removed");
    expect(rollback).not.toContain('before the workflow is made manual-only');
    expect(rollback).not.toContain('pause the new check');
  });

  it('names the host as the only sender, lists the owner\'s steps once the workflow is manual-only, and keeps hand runs away from 7 past', () => {
    const doc = flat(journey());
    // The state after the change that made synthetic.yml manual-only: the soak is over, the host is the only sender.
    expect(doc).toContain('`synthetic.yml` is manual-only and never pings');
    expect(doc).toContain('`gh workflow run synthetic.yml`');
    // The owner's steps, in order, right after the merge: the old check and the GitHub secret go, then the host's
    // check takes the name and the cron schedule, then a look at whether GitHub still schedules the workflow. The
    // name `makrai-synthetic` must be free before the rename.
    expect(doc).toContain('Right after the change that made `synthetic.yml` manual-only has merged, the owner finishes the move');
    const steps = [
      'delete the old `makrai-synthetic` check',
      'delete the GitHub secret `HC_SYNTHETIC_PING_URL`',
      'rename `makrai-synthetic-host` to `makrai-synthetic` (its URL does not change) and switch it to Cron `7 * * * *`, UTC, grace 30 minutes',
      '`gh run list -R <owner>/<repo> --workflow synthetic.yml --event schedule -L 1` shows no run created after the merge',
    ];
    const at = steps.map((s) => doc.indexOf(s));
    expect(at.map((i, n) => `${steps[n]}: ${i > -1 ? 'written' : 'MISSING'}`)).toEqual(steps.map((s) => `${s}: written`));
    expect(at, 'the steps are in order').toEqual([...at].sort((a, b) => a - b));
    // None of the soak's wording is left: no check named for the soak's settings, no sender on GitHub.
    for (const soak of [
      'During the soak',
      'The soak and the alert drill',
      'keeps pinging the old',
      'is made manual-only (Task 20b',
      "never the old check's",
      '`makrai-synthetic-host` (Simple, period 1 hour, grace 1 hour)',
    ]) {
      expect(doc, soak).not.toContain(soak);
    }
    // The alert drill stays, against the host.
    expect(doc).toContain('**The alert drill.**');
    expect(doc).toContain('Do not hand-run it between :05 and :12');
  });

  it('deployment.md 7.4 says where the journey runs, where to read it, what a swap at 7 past does, and the drift rule', () => {
    const at = DEPLOY.indexOf('### 7.4 Synthetic journey');
    expect(at, 'no 7.4').toBeGreaterThan(DEPLOY.indexOf('### 7.3 '));
    expect(at, '7.4 comes before section 8').toBeLessThan(DEPLOY.indexOf('## 8. Update / Redeployment Procedure'));
    const doc = flat(section(DEPLOY, '### 7.4 Synthetic journey'));
    expect(doc).toContain('`makrai-synthetic.sh --ping`');
    expect(doc).toContain('`/var/log/makrai/synthetic.log`');
    expect(doc).toContain('`HC_SYNTHETIC_PING_URL`');
    expect(doc).toContain('a swap at 7 past in D2 step 5 is absorbed by the retry');
    // The owner's own session, not the agent's -N window; and a retried run is longer than 8 lines.
    expect(doc).toContain("one session of the owner's own (12.1)");
    expect(doc).not.toContain('(12.2)');
    expect(doc).toContain('so `tail -n 8` shows it whole');
    expect(doc).toContain('`tail -n 14` covers it');
    expect(doc).toContain('Any change to `scripts/synthetic-journey.mjs` ships with a staged reinstall');
    // The check, after the workflow was made manual-only: the host is its only sender.
    expect(doc).toContain('`makrai-synthetic` (Cron `7 * * * *`, UTC, grace 30 minutes)');
    expect(doc).toContain('`.github/workflows/synthetic.yml` is manual-only and never pings');
    expect(doc).not.toContain('During the soak');
    expect(doc).not.toContain('the README says what it becomes');
    // If the hourly run is ever given back to GitHub, the secret is set before the revert merges, in every state of
    // the owner's steps, to a new check and never to this one.
    expect(doc).toContain("whatever the state of the owner's steps, the GitHub secret is set before the revert merges");
    expect(doc).toContain('a new check, `makrai-synthetic-gh` (Simple, period 1 day, grace 36 h, email on), never this one');
  });
});
