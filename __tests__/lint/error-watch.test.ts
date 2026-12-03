import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';

/**
 * `ops/host/makrai-error-watch.sh` (D-430) counts the `APP_ERROR` lines the web container
 * printed since the last run and pings the healthchecks check `makrai-errors`: a success ping
 * when there are none, `/fail` with a short summary body when there are some. The failure the
 * tests are really about is a watcher that goes quiet: a journal it could not read must never
 * look like "no errors", and a window must neither repeat a line nor skip one.
 *
 * THESE TESTS RUN THE SCRIPT, with `journalctl`, `curl` and the clock (`date +%s`) replaced by
 * stand-ins on PATH. They show what the script does with the answers it is given. They cannot
 * show that the real journal holds the tag it is told to read, or that healthchecks accepts the
 * body: step 4 of runbook 7.5 does that on the host (it prints a few lines of the tag, and runs the
 * script once).
 */

const HOST = path.resolve('ops/host');
const SCRIPT = 'makrai-error-watch.sh';
const PING = 'https://hc.example.test/ping-sentinel-errors';
const NOW = 1_800_000_000;

const SERVER = 'APP_ERROR kind=server route=/orgs/[orgId]/projects type=render digest=1a2b3c name=TypeError';
const CLIENT = 'APP_ERROR kind=client route=/:x name=ChunkLoadError digest=none';

type Call = { argv: string[]; config: string; body: string | null; bodyMode: string | null };
type Run = {
  status: number;
  stdout: string;
  stderr: string;
  journalctl: string[][];
  curl: Call[];
  /** What is left in TMPDIR after the script exited. */
  leftovers: string[];
};
type Opts = {
  args?: string[];
  /** Fake `date +%s`. */
  now?: number;
  /** Journal lines, all logged a minute before `now`. */
  lines?: string[];
  /** Journal lines with their own time. */
  records?: { at: number; line: string }[];
  journalFails?: boolean;
  curlFails?: boolean;
  /** Use the real read_env against a one-line env file, instead of the stand-in. */
  realLib?: boolean;
  /** Text for a --file fixture; adds `--file <path>` to the arguments. */
  fileText?: string;
  /** Commands replaced on PATH by a stand-in that runs this shell text. */
  stubs?: Record<string, string>;
  /** Run while another process holds the script's lock (the state file's name plus `.lock`). */
  holdLock?: boolean;
};

type Box = { dir: string; state: string; lastError: string; run: (o?: Opts) => Run };

function withBox<T>(fn: (b: Box) => T): T {
  const dir = mkdtempSync(path.join(tmpdir(), 'error-watch-'));
  try {
    const host = path.join(dir, 'host');
    const bin = path.join(dir, 'bin');
    const rec = path.join(dir, 'rec');
    const tmp = path.join(dir, 'tmp');
    const stateDir = path.join(dir, 'state');
    for (const d of [host, bin, rec, tmp]) mkdirSync(d);
    mkdirSync(stateDir, { mode: 0o700 });
    copyFileSync(path.join(HOST, SCRIPT), path.join(host, SCRIPT));
    chmodSync(path.join(host, SCRIPT), 0o755);
    // The real library. Unless a test asks for the real read_env, only that one function is
    // replaced: it exports the check URL the way the reader would from the server .env.
    writeFileSync(path.join(host, 'makrai-lib.sh'), `. "${path.join(HOST, 'makrai-lib.sh')}"\nread_env() { export HC_ERRORS_PING_URL="$STUB_PING_URL"; }\n`);
    writeFileSync(path.join(host, 'makrai-lib.real.sh'), `. "${path.join(HOST, 'makrai-lib.sh')}"\n`);

    const stub = (name: string, body: string): void => {
      writeFileSync(path.join(bin, name), `#!/usr/bin/env bash\n${body}\n`);
      chmodSync(path.join(bin, name), 0o755);
    };
    // Only `date +%s` is replaced; every other use goes to the real date.
    stub('date', `if [ "$*" = "+%s" ]; then cat "$REC/now"; else exec /usr/bin/date "$@"; fi`);
    // Serves the records whose time is in [--since, --until], both ends inclusive, as journalctl
    // does for a window ("on or older than"), and refuses a --since after --until as it does.
    // Records have whole seconds, so `--until=@N.999999` takes everything up to second N.
    stub(
      'journalctl',
      `{ echo CALL; printf '%s\\n' "$@"; } >> "$REC/journalctl"
if [ -n "\${STUB_JOURNAL_FAIL:-}" ]; then echo "journalctl: stand-in failure" >&2; exit 1; fi
since=0 until=99999999999
for a in "$@"; do
  case "$a" in
    --since=@*) since=\${a#--since=@} ;;
    --until=@*) until=\${a#--until=@} ;;
  esac
done
since=\${since%%.*} until=\${until%%.*}
if [ "$since" -gt "$until" ]; then echo "--since= must be before --until=." >&2; exit 1; fi
[ -f "$REC/records" ] || exit 0
while IFS=$'\\t' read -r at line || [ -n "$at" ]; do
  if [ "$at" -ge "$since" ] && [ "$at" -le "$until" ]; then printf '%s\\n' "$line"; fi
done < "$REC/records"`,
    );
    // Keeps what it was given: its argument vector, its stdin config and the body file named in
    // that config (with the body file's mode), one set of files per call.
    stub(
      'curl',
      `n=$(cat "$REC/curl-n" 2>/dev/null || echo 0); n=$((n+1)); echo "$n" > "$REC/curl-n"
printf '%s\\n' "$@" > "$REC/curl-$n.argv"
cfg=$(cat)
printf '%s\\n' "$cfg" > "$REC/curl-$n.cfg"
body=$(printf '%s\\n' "$cfg" | sed -n 's/^data-binary = "@\\(.*\\)"$/\\1/p')
if [ -n "$body" ]; then cp "$body" "$REC/curl-$n.body"; stat -c %a "$body" > "$REC/curl-$n.mode"; fi
if [ -n "\${STUB_CURL_FAIL:-}" ]; then echo "curl: (22) stand-in failure" >&2; exit 22; fi`,
    );

    const box: Box = {
      dir,
      state: path.join(stateDir, 'error-watch.until'),
      lastError: path.join(stateDir, 'error-watch.until.last-error'),
      run: (o = {}) => {
        rmSync(rec, { recursive: true, force: true });
        mkdirSync(rec);
        writeFileSync(path.join(rec, 'now'), String(o.now ?? NOW));
        const records = [...(o.records ?? []), ...(o.lines ?? []).map((line) => ({ at: (o.now ?? NOW) - 60, line }))];
        if (records.length > 0) writeFileSync(path.join(rec, 'records'), records.map((r) => `${r.at}\t${r.line}`).join('\n') + '\n');
        const env: NodeJS.ProcessEnv = {
          NODE_ENV: 'test',
          PATH: `${bin}:/usr/local/bin:/usr/bin:/bin`,
          HOME: dir,
          TMPDIR: tmp,
          REC: rec,
          STUB_PING_URL: PING,
        };
        if (o.journalFails) env.STUB_JOURNAL_FAIL = '1';
        if (o.curlFails) env.STUB_CURL_FAIL = '1';
        const script = path.join(host, SCRIPT);
        if (o.realLib) {
          // The real read_env, against an env file the test writes (never the server's).
          copyFileSync(path.join(host, 'makrai-lib.real.sh'), path.join(host, 'makrai-lib.sh'));
          writeFileSync(path.join(dir, 'env'), `HC_ERRORS_PING_URL="${PING}"\n`);
          env.MAKRAI_ENV_FILE = path.join(dir, 'env');
        }
        const args = (o.args ?? []).map((a) => a.replace('{STATE}', box.state));
        // The script's default state is /var/lib/makrai/..., which a test must never touch: a run
        // that does not name a state (and is not a --file run, which has none) gets the box's own.
        if (!args.includes('--state') && o.fileText === undefined && !args.includes('--file')) args.push('--state', box.state);
        if (o.fileText !== undefined) {
          writeFileSync(path.join(dir, 'fixture.log'), o.fileText);
          args.push('--file', path.join(dir, 'fixture.log'));
        }
        for (const [name, body] of Object.entries(o.stubs ?? {})) stub(name, body);
        // Holding the lock: a parent takes it on fd 8, and the script (which inherits fd 8 and opens
        // its own fd 9 on the same file) finds the file already locked.
        const cmd = o.holdLock
          ? ['-c', 'exec 8>"$1"; flock -n 8 || exit 99; shift; exec "$@"', 'bash', `${box.state}.lock`, 'bash', script, ...args]
          : [script, ...args];
        const r = spawnSync('bash', cmd, { env, encoding: 'utf8', timeout: 60_000, cwd: dir });
        const read = (f: string): string | null => (existsSync(path.join(rec, f)) ? readFileSync(path.join(rec, f), 'utf8') : null);
        const curl: Call[] = [];
        for (let i = 1; existsSync(path.join(rec, `curl-${i}.argv`)); i++) {
          curl.push({
            argv: (read(`curl-${i}.argv`) ?? '').split('\n').filter(Boolean),
            config: read(`curl-${i}.cfg`) ?? '',
            body: read(`curl-${i}.body`),
            bodyMode: read(`curl-${i}.mode`)?.trim() ?? null,
          });
        }
        const journalctl: string[][] = [];
        for (const line of (read('journalctl') ?? '').split('\n')) {
          if (line === 'CALL') journalctl.push([]);
          else if (line !== '') journalctl[journalctl.length - 1].push(line);
        }
        return { status: r.status ?? -1, stdout: r.stdout, stderr: r.stderr, journalctl, curl, leftovers: readdirSync(tmp) };
      },
    };
    return fn(box);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const runOnce = (o: Opts = {}): Run => withBox((b) => b.run(o));

/** The summary lines of a body: everything after its first line that starts `<n>x `. */
const distinct = (body: string | null): string[] => (body ?? '').split('\n').filter((l) => /^\d+x /.test(l));

describe('makrai-error-watch.sh: what it sends', () => {
  it('sends a plain success ping, with no body, when the journal holds no APP_ERROR line', () => {
    const r = runOnce({
      args: ['--ping'],
      lines: ['{"event":"AUTH_LOGIN_FAILURE"}', 'GET /login 200', ' APP_ERROR kind=server indented', 'xAPP_ERROR kind=server prefixed', 'APP_ERROR'],
    });
    expect(r.status, r.stderr).toBe(0);
    expect(r.curl).toHaveLength(1);
    expect(r.curl[0].config).toBe(`url = "${PING}"\n`);
    expect(r.curl[0].body).toBeNull();
  });

  it('sends /fail with a body when there are lines: the count first, then each distinct summary with its count', () => {
    const r = runOnce({ args: ['--ping'], lines: [SERVER, 'GET /x 200', CLIENT, SERVER] });
    expect(r.status, r.stderr).toBe(1);
    expect(r.curl).toHaveLength(1);
    const { config, body } = r.curl[0];
    expect(config).toMatch(new RegExp(`^url = "${PING}/fail"\\ndata-binary = "@[^"]+"\\n$`));
    const lines = (body ?? '').split('\n');
    expect(lines[0]).toBe('3 APP_ERROR lines');
    expect(distinct(body)).toEqual([
      '2x kind=server route=/orgs/[orgId]/projects name=TypeError digest=1a2b3c',
      '1x kind=client route=/:x name=ChunkLoadError digest=none',
    ]);
  });

  it('reads the fields by key, so the server and client field orders both work and the server-only type= is left out', () => {
    const r = runOnce({
      args: ['--ping'],
      lines: [
        'APP_ERROR kind=server route=/a type=render digest=none name=Boom',
        'APP_ERROR kind=server route=/a type=action digest=none name=Boom',
        'APP_ERROR kind=client route=/a name=Boom digest=none',
        'APP_ERROR kind=client digest=zz9 route=/b name=Other',
      ],
    });
    expect(distinct(r.curl[0].body)).toEqual([
      '2x kind=server route=/a name=Boom digest=none',
      '1x kind=client route=/a name=Boom digest=none',
      '1x kind=client route=/b name=Other digest=zz9',
    ]);
  });

  it('names a missing field instead of dropping the line, and never passes a value outside the safe characters', () => {
    const r = runOnce({ args: ['--ping'], lines: ['APP_ERROR kind=client route=/x<script>"q name=N', 'APP_ERROR kind=server'] });
    const body = r.curl[0].body ?? '';
    expect(body.split('\n')[0]).toBe('2 APP_ERROR lines');
    expect(body).not.toMatch(/[<>"]/);
    expect(distinct(body).sort()).toEqual(['1x kind=client route=/x?script??q name=N digest=none', '1x kind=server route=? name=? digest=none'].sort());
  });

  it('writes "1 APP_ERROR line" for one line', () => {
    const r = runOnce({ args: ['--ping'], lines: [CLIENT] });
    expect((r.curl[0].body ?? '').split('\n')[0]).toBe('1 APP_ERROR line');
  });

  it('never lists more than 5 distinct lines in a body, and says how many it left out', () => {
    const many = ['APP_ERROR kind=client route=/r1 name=N digest=none'];
    for (let i = 1; i <= 8; i++) many.push(`APP_ERROR kind=client route=/r${i} name=N digest=none`);
    const r = runOnce({ args: ['--ping'], lines: many });
    const body = r.curl[0].body ?? '';
    expect(body.split('\n')[0]).toBe('9 APP_ERROR lines');
    expect(distinct(body)).toHaveLength(5);
    expect(distinct(body)[0]).toBe('2x kind=client route=/r1 name=N digest=none');
    expect(body).not.toContain('/r8');
    expect(body).toContain('(+3 more distinct)');
  });

  it('keeps the body file mode 600, and removes it afterwards', () => {
    const r = runOnce({ args: ['--ping'], lines: [SERVER] });
    expect(r.curl[0].bodyMode).toBe('600');
    expect(r.leftovers, 'the body file or its directory is still in TMPDIR').toEqual([]);
  });
});

describe('makrai-error-watch.sh: the ping URL is a secret', () => {
  it('never appears in the argument vector of any curl call, nor in stdout or stderr', () => {
    for (const lines of [[], [SERVER]]) {
      for (const curlFails of [false, true]) {
        const r = runOnce({ args: ['--ping'], lines, curlFails });
        expect(r.curl.length).toBeGreaterThan(0);
        for (const c of r.curl) expect(c.argv.join('\n')).not.toContain('ping-sentinel');
        expect(r.stdout + r.stderr).not.toContain('ping-sentinel');
        // It is on the stdin config, which is how the library hands it over.
        expect(r.curl[0].config).toContain(PING);
      }
    }
  });

  it('is read from HC_ERRORS_PING_URL by the real read_env', () => {
    const r = runOnce({ args: ['--ping'], lines: [], realLib: true });
    expect(r.status, r.stderr).toBe(0);
    expect(r.curl[0].config).toBe(`url = "${PING}"\n`);
  });
});

describe('makrai-error-watch.sh: a watcher that goes quiet', () => {
  it('sends no ping at all, and exits non-zero (not 0 and not 1), when the journal cannot be read', () => {
    const r = runOnce({ args: ['--ping'], journalFails: true, lines: [SERVER] });
    expect(r.curl, 'a ping was sent for a journal it could not read').toEqual([]);
    expect(r.status).not.toBe(0);
    expect(r.status).not.toBe(1);
    expect(r.stderr).toMatch(/journal/i);
  });

  it('does not move the window after a journal failure, so the next run covers the same span', () => {
    withBox((b) => {
      writeFileSync(b.state, '1799999000\n');
      b.run({ args: ['--ping', '--state', '{STATE}'], journalFails: true });
      expect(readFileSync(b.state, 'utf8')).toBe('1799999000\n');
    });
  });

  it('exits non-zero and leaves the window where it was when the ping cannot be delivered, so nothing is lost', () => {
    withBox((b) => {
      writeFileSync(b.state, '1799999000\n');
      const r = b.run({ args: ['--ping', '--state', '{STATE}'], lines: [SERVER], curlFails: true });
      expect(r.status).toBe(3);
      expect(readFileSync(b.state, 'utf8')).toBe('1799999000\n');
    });
  });

  it('refuses a state file that does not hold a time, and sends no ping', () => {
    withBox((b) => {
      writeFileSync(b.state, 'yesterday\n');
      const r = b.run({ args: ['--ping', '--state', '{STATE}'], lines: [SERVER] });
      expect(r.status).toBe(3);
      expect(r.curl).toEqual([]);
      expect(r.stderr).toMatch(/state/i);
    });
  });
});

describe('makrai-error-watch.sh: the window', () => {
  it('reads the nextjs container by its tag, once, to absolute times', () => {
    const r = runOnce({ args: ['--ping'] });
    expect(r.journalctl).toHaveLength(1);
    const argv = r.journalctl[0];
    expect(argv).toContain('CONTAINER_TAG=makrai/docker-nextjs-1');
    expect(argv).toContain('--no-pager');
    expect(argv.join(' ')).toContain('-o cat');
    // No state file: the last 10 minutes.
    expect(argv).toContain(`--since=@${NOW - 600}`);
    // Inclusive in journalctl, so the last second of the window is the one before NOW.
    expect(argv).toContain(`--until=@${NOW - 1}.999999`);
  });

  it('starts the second run where the first ended, and counts only the lines after it', () => {
    withBox((b) => {
      const records = [
        { at: NOW - 300, line: 'APP_ERROR kind=client route=/old name=A digest=none' },
        { at: NOW - 200, line: 'APP_ERROR kind=client route=/old name=A digest=none' },
        // Exactly at the first run's end: after it, so the second run counts it and the first does not.
        { at: NOW, line: 'APP_ERROR kind=client route=/edge name=B digest=none' },
        { at: NOW + 100, line: 'APP_ERROR kind=client route=/new name=C digest=none' },
      ];
      const first = b.run({ args: ['--ping', '--state', '{STATE}'], now: NOW, records });
      expect(first.curl[0].body?.split('\n')[0]).toBe('2 APP_ERROR lines');
      expect(distinct(first.curl[0].body)).toEqual(['2x kind=client route=/old name=A digest=none']);
      expect(readFileSync(b.state, 'utf8').trim()).toBe(String(NOW));

      const second = b.run({ args: ['--ping', '--state', '{STATE}'], now: NOW + 900, records });
      expect(second.journalctl[0]).toContain(`--since=@${NOW}`);
      expect(second.journalctl[0]).toContain(`--until=@${NOW + 899}.999999`);
      expect(second.curl[0].body?.split('\n')[0]).toBe('2 APP_ERROR lines');
      expect(distinct(second.curl[0].body).sort()).toEqual(['1x kind=client route=/edge name=B digest=none', '1x kind=client route=/new name=C digest=none']);
      expect(readFileSync(b.state, 'utf8').trim()).toBe(String(NOW + 900));

      // A third run, with nothing new, is quiet but the last line is under an hour old: the check
      // is held red (the 60-minute rule has its own tests below).
      const third = b.run({ args: ['--ping', '--state', '{STATE}'], now: NOW + 1800, records });
      expect(third.status, third.stderr).toBe(0);
      expect(third.curl[0].body?.split('\n')[0]).toBe('0 new APP_ERROR lines');

      // An hour after the second run's window, with nothing new: a plain success ping.
      const fourth = b.run({ args: ['--ping', '--state', '{STATE}'], now: NOW + 900 + 3600, records });
      expect(fourth.status, fourth.stderr).toBe(0);
      expect(fourth.curl[0].config).toBe(`url = "${PING}"\n`);
    });
  });

  it('does not move the window on a run without --ping, so a look by hand cannot swallow errors from the next cron run', () => {
    withBox((b) => {
      writeFileSync(b.state, '1799999000\n');
      const r = b.run({ args: ['--state', '{STATE}'], lines: [SERVER] });
      expect(r.curl).toEqual([]);
      expect(r.journalctl[0]).toContain('--since=@1799999000');
      expect(readFileSync(b.state, 'utf8')).toBe('1799999000\n');
      expect(r.stdout).toContain('1 APP_ERROR line');
      expect(statSync(b.state).isFile()).toBe(true);
    });
  });
});

describe('makrai-error-watch.sh: a state time the clock has not reached', () => {
  it.each([
    ['ahead of the clock', NOW + 500],
    ['equal to the clock', NOW],
  ])('falls back to the last 10 minutes, says so on stderr and moves on when the saved time is %s', (_label, saved) => {
    withBox((b) => {
      writeFileSync(b.state, `${saved}\n`);
      const r = b.run({ args: ['--ping', '--state', '{STATE}'], lines: [SERVER] });
      expect(r.status, r.stderr).toBe(1);
      expect(r.journalctl).toHaveLength(1);
      expect(r.journalctl[0]).toContain(`--since=@${NOW - 600}`);
      expect(r.stderr).toMatch(/not before now/);
      expect(r.stderr).toMatch(/last 10 minutes/);
      expect(r.curl).toHaveLength(1);
      // Delivered, so the window is healed: the next run starts at this run's end.
      expect(readFileSync(b.state, 'utf8').trim()).toBe(String(NOW));
    });
  });

  it('says nothing about the clock when the saved time is before now', () => {
    withBox((b) => {
      writeFileSync(b.state, `${NOW - 100}\n`);
      const r = b.run({ args: ['--ping', '--state', '{STATE}'] });
      expect(r.status, r.stderr).toBe(0);
      expect(r.stderr).toBe('');
    });
  });

  it('counts a line stamped in the last second before now once, and a line stamped now in the next run only', () => {
    withBox((b) => {
      const records = [
        { at: NOW - 1, line: 'APP_ERROR kind=client route=/last-second name=A digest=none' },
        { at: NOW, line: 'APP_ERROR kind=client route=/next-run name=B digest=none' },
      ];
      const first = b.run({ args: ['--ping', '--state', '{STATE}'], now: NOW, records });
      expect(distinct(first.curl[0].body)).toEqual(['1x kind=client route=/last-second name=A digest=none']);
      const second = b.run({ args: ['--ping', '--state', '{STATE}'], now: NOW + 600, records });
      expect(distinct(second.curl[0].body)).toEqual(['1x kind=client route=/next-run name=B digest=none']);
    });
  });
});

describe('makrai-error-watch.sh: arguments and --file', () => {
  it('reads a fixture with --file instead of the journal, and prints the summary', () => {
    const r = runOnce({ fileText: `${SERVER}\nnoise\n${CLIENT}\n${SERVER}\n` });
    expect(r.journalctl).toEqual([]);
    expect(r.status, r.stderr).toBe(1);
    expect(r.stdout).toContain('3 APP_ERROR lines');
    expect(r.stdout).toContain('2x kind=server route=/orgs/[orgId]/projects name=TypeError digest=1a2b3c');
  });

  it('exits 0 for a fixture with no APP_ERROR line', () => {
    const r = runOnce({ fileText: 'nothing to see\n' });
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toContain('0 APP_ERROR lines');
  });

  it('refuses a fixture together with a state file: a fixture has no times to hold a window against', () => {
    const r = runOnce({ args: ['--state', '{STATE}'], fileText: `${SERVER}\n` });
    expect(r.status).toBe(64);
    expect(r.curl).toEqual([]);
  });

  it('refuses an unknown flag, a flag with no value and a second --file', () => {
    expect(runOnce({ args: ['--nope'] }).status).toBe(64);
    expect(runOnce({ args: ['--state'] }).status).toBe(64);
    expect(runOnce({ args: ['--file'] }).status).toBe(64);
    expect(runOnce({ args: ['--file', '/dev/null', '--file', '/dev/null'] }).status).toBe(64);
  });

  it('exits 3 when the fixture cannot be read', () => {
    const r = runOnce({ args: ['--file', '/nonexistent/fixture.log'] });
    expect(r.status).toBe(3);
  });
});

describe('makrai-error-watch.sh: the check clears only after 60 minutes without errors', () => {
  const ERR = [{ at: NOW - 60, line: CLIENT }];
  const ping = (b: Box, now: number, records: { at: number; line: string }[] = []): Run => b.run({ args: ['--ping', '--state', '{STATE}'], now, records });
  const isFail = (c: Call): boolean => c.config.includes(`${PING}/fail`);

  it('keeps the check red with a quiet body for a clean run inside the hour, then sends the success ping once the hour has passed', () => {
    withBox((b) => {
      const first = ping(b, NOW, ERR);
      expect(first.status, first.stderr).toBe(1);
      expect(isFail(first.curl[0])).toBe(true);
      // Recorded: the window end of the run that saw a line, one line, mode 600.
      expect(readFileSync(b.lastError, 'utf8')).toBe(`${NOW}\n`);
      expect(statSync(b.lastError).mode & 0o777).toBe(0o600);

      const quiet = ping(b, NOW + 900);
      expect(quiet.status, quiet.stderr).toBe(0);
      expect(quiet.curl).toHaveLength(1);
      expect(isFail(quiet.curl[0]), 'a clean run inside the hour sent the success ping').toBe(true);
      const lines = (quiet.curl[0].body ?? '').split('\n');
      expect(lines[0]).toBe('0 new APP_ERROR lines');
      expect(quiet.curl[0].body).toContain('2027-01-15T08:00:00Z');
      expect(quiet.curl[0].body).toMatch(/clears after 60 minutes without/);
      // The window still moves on (the lines were counted), and the last-error time stays.
      expect(readFileSync(b.state, 'utf8').trim()).toBe(String(NOW + 900));
      expect(readFileSync(b.lastError, 'utf8')).toBe(`${NOW}\n`);
      expect(quiet.stdout).toContain('0 new APP_ERROR lines');

      const clear = ping(b, NOW + 3600);
      expect(clear.status, clear.stderr).toBe(0);
      expect(clear.curl[0].config).toBe(`url = "${PING}"\n`);
      expect(existsSync(b.lastError), 'the last-error file outlived the success ping').toBe(false);

      // A single later error: one /fail, and no success ping in between.
      const later = ping(b, NOW + 4500, [{ at: NOW + 4400, line: CLIENT }]);
      expect(later.curl).toHaveLength(1);
      expect(isFail(later.curl[0])).toBe(true);
      expect(later.curl[0].body?.split('\n')[0]).toBe('1 APP_ERROR line');
      expect(readFileSync(b.lastError, 'utf8')).toBe(`${NOW + 4500}\n`);
    });
  });

  it('holds the check red up to the last second of the hour and clears it on the first second after', () => {
    for (const [now, fail] of [[NOW + 3599, true], [NOW + 3600, false]] as const) {
      withBox((b) => {
        writeFileSync(b.state, `${NOW}\n`);
        writeFileSync(b.lastError, `${NOW}\n`, { mode: 0o600 });
        const r = ping(b, now);
        expect(r.status, r.stderr).toBe(0);
        expect(isFail(r.curl[0]), `at last error + ${now - NOW} s`).toBe(fail);
      });
    }
  });

  it('records the time with a new error inside the hour, so the hour restarts', () => {
    withBox((b) => {
      ping(b, NOW, ERR);
      ping(b, NOW + 1800, [{ at: NOW + 1700, line: CLIENT }]);
      expect(readFileSync(b.lastError, 'utf8')).toBe(`${NOW + 1800}\n`);
      // 3600 s after the first error but only 1800 s after the second: still red.
      const r = ping(b, NOW + 3600);
      expect(isFail(r.curl[0])).toBe(true);
    });
  });

  it('writes the last-error file only after a /fail ping was delivered, and never on a run without --ping', () => {
    withBox((b) => {
      const dry = b.run({ args: ['--state', '{STATE}'], records: ERR });
      expect(dry.status, dry.stderr).toBe(1);
      expect(existsSync(b.lastError)).toBe(false);
      const failed = b.run({ args: ['--ping', '--state', '{STATE}'], records: ERR, curlFails: true });
      expect(failed.status).toBe(3);
      expect(existsSync(b.lastError)).toBe(false);
      expect(readdirSync(path.dirname(b.state)).filter((f) => f.includes('.new.'))).toEqual([]);
    });
  });

  it('keeps the last-error file when the success ping cannot be delivered, so the next run tries again', () => {
    withBox((b) => {
      writeFileSync(b.state, `${NOW}\n`);
      writeFileSync(b.lastError, `${NOW - 4000}\n`, { mode: 0o600 });
      const r = b.run({ args: ['--ping', '--state', '{STATE}'], curlFails: true });
      expect(r.status).toBe(3);
      expect(existsSync(b.lastError)).toBe(true);
    });
  });

  it('shows the quiet body on a run by hand without --ping, and changes neither file', () => {
    withBox((b) => {
      writeFileSync(b.state, `${NOW - 300}\n`);
      writeFileSync(b.lastError, `${NOW - 300}\n`, { mode: 0o600 });
      const r = b.run({ args: ['--state', '{STATE}'] });
      expect(r.status, r.stderr).toBe(0);
      expect(r.curl).toEqual([]);
      expect(r.stdout).toContain('0 new APP_ERROR lines');
      expect(readFileSync(b.state, 'utf8')).toBe(`${NOW - 300}\n`);
      expect(readFileSync(b.lastError, 'utf8')).toBe(`${NOW - 300}\n`);
    });
  });

  it('counts the hour from now when the recorded time is after the clock, and says so', () => {
    withBox((b) => {
      writeFileSync(b.state, `${NOW - 300}\n`);
      writeFileSync(b.lastError, `${NOW + 5000}\n`, { mode: 0o600 });
      const r = b.run({ args: ['--ping', '--state', '{STATE}'] });
      expect(r.status, r.stderr).toBe(0);
      expect(r.stderr).toMatch(/after now/);
      expect(isFail(r.curl[0])).toBe(true);
      expect(r.curl[0].body).toContain('2027-01-15T08:00:00Z');
    });
  });

  it('refuses a last-error file that does not hold a time, and sends no ping', () => {
    withBox((b) => {
      writeFileSync(b.lastError, 'sometime\n', { mode: 0o600 });
      const r = b.run({ args: ['--ping', '--state', '{STATE}'] });
      expect(r.status).toBe(3);
      expect(r.curl).toEqual([]);
      expect(r.stderr).toMatch(/last-error/);
    });
  });
});

describe('makrai-error-watch.sh: two runs at once, and a fixture that pings', () => {
  it('exits without a ping, and says why, when another run holds the lock', () => {
    withBox((b) => {
      const r = b.run({ args: ['--ping', '--state', '{STATE}'], lines: [SERVER], holdLock: true });
      expect(r.status).toBe(3);
      expect(r.curl, 'a second run pinged while the first held the lock').toEqual([]);
      expect(r.journalctl).toEqual([]);
      expect(r.stderr).toMatch(/another run is in progress/);
      expect(existsSync(b.state)).toBe(false);
    });
  });

  it('runs normally when nothing holds the lock, and again after a run that left its lock file behind', () => {
    withBox((b) => {
      expect(b.run({ args: ['--ping', '--state', '{STATE}'] }).status).toBe(0);
      expect(existsSync(`${b.state}.lock`)).toBe(true);
      expect(b.run({ args: ['--ping', '--state', '{STATE}'], now: NOW + 600 }).status).toBe(0);
    });
  });

  it('refuses --file together with --ping: a fixture must not decide the production check', () => {
    const r = runOnce({ args: ['--ping'], fileText: 'nothing\n' });
    expect(r.status).toBe(64);
    expect(r.curl).toEqual([]);
  });
});

describe('makrai-error-watch.sh: failures it did not expect', () => {
  it('turns a stray exit status 1 into 3, so that 1 keeps meaning "errors found", and sends no ping', () => {
    // `wc` fails with status 1 where the script has no handler of its own for it.
    const r = runOnce({ args: ['--ping'], lines: [SERVER], stubs: { wc: 'exit 1' } });
    expect(r.status).toBe(3);
    expect(r.stderr).toMatch(/failed unexpectedly/);
    expect(r.curl).toEqual([]);
  });

  it('removes its working directory and the body after a ping that could not be delivered', () => {
    const r = runOnce({ args: ['--ping'], lines: [SERVER], curlFails: true });
    expect(r.status).toBe(3);
    expect(r.curl[0].body, 'the body was never written, so this proves nothing').not.toBeNull();
    expect(r.leftovers).toEqual([]);
  });
});

describe('ping_fail_body in makrai-lib.sh', () => {
  const lib = path.join(HOST, 'makrai-lib.sh');
  function call(opts: { url?: string; bodyMode?: number; missing?: boolean }): { status: number; stderr: string; curl: Call[] } {
    return withBox((b) => {
      const rec = path.join(b.dir, 'rec2');
      mkdirSync(rec);
      const bin = path.join(b.dir, 'bin');
      const body = path.join(b.dir, 'tmp', 'body');
      if (!opts.missing) {
        writeFileSync(body, '1 APP_ERROR line\n');
        chmodSync(body, opts.bodyMode ?? 0o600);
      }
      const r = spawnSync('bash', ['-c', `. "${lib}"; ping_fail_body HC_X_PING_URL "$1"`, 'bash', body], {
        env: { NODE_ENV: 'test', PATH: `${bin}:/usr/bin:/bin`, HOME: b.dir, REC: rec, ...(opts.url === undefined ? {} : { HC_X_PING_URL: opts.url }) },
        encoding: 'utf8',
      });
      const curl: Call[] = [];
      if (existsSync(path.join(rec, 'curl-1.argv'))) {
        curl.push({
          argv: readFileSync(path.join(rec, 'curl-1.argv'), 'utf8').split('\n').filter(Boolean),
          config: readFileSync(path.join(rec, 'curl-1.cfg'), 'utf8'),
          body: existsSync(path.join(rec, 'curl-1.body')) ? readFileSync(path.join(rec, 'curl-1.body'), 'utf8') : null,
          bodyMode: null,
        });
      }
      return { status: r.status ?? -1, stderr: r.stderr, curl };
    });
  }

  it('puts the URL with /fail and the body file on the stdin config, and nothing secret in argv', () => {
    const r = call({ url: PING });
    expect(r.status, r.stderr).toBe(0);
    expect(r.curl[0].config).toMatch(new RegExp(`^url = "${PING}/fail"\\ndata-binary = "@[^"]+/body"\\n$`));
    expect(r.curl[0].body).toBe('1 APP_ERROR line\n');
    expect(r.curl[0].argv.join('\n')).not.toContain('ping-sentinel');
  });

  it('returns 1 and sends nothing when the variable is unset, or holds a quote, a backslash or a space', () => {
    for (const url of [undefined, '', 'https://x.test/a"b', 'https://x.test/a\\b', 'https://x.test/a b']) {
      const r = call({ url });
      expect(r.status).toBe(1);
      expect(r.curl).toEqual([]);
    }
  });

  it('returns 1 and sends nothing for a body file that is not mode 600, or is missing', () => {
    expect(call({ url: PING, bodyMode: 0o644 }).status).toBe(1);
    expect(call({ url: PING, bodyMode: 0o644 }).curl).toEqual([]);
    expect(call({ url: PING, missing: true }).status).toBe(1);
    expect(call({ url: PING, missing: true }).curl).toEqual([]);
  });
});

describe('the host files', () => {
  it('has the script executable, in ops/host', () => {
    expect(statSync(path.join(HOST, SCRIPT)).mode & 0o755).toBe(0o755);
  });

  it('runs from root\'s crontab every 10 minutes, with --ping, into its own log', () => {
    const lines = readFileSync(path.join(HOST, 'crontab.root'), 'utf8').split('\n');
    expect(lines).toContain('*/10 * * * * /usr/local/sbin/makrai-error-watch.sh --ping >> /var/log/makrai/error-watch.log 2>&1');
  });

  it('installs root\'s two files from the stage, only after their real sha256 matches (as 9.9 does), in runbook 7.5 and the README', () => {
    const sha = (f: string): string => createHash('sha256').update(readFileSync(path.join(HOST, f))).digest('hex');
    for (const [name, text] of [
      ['README', readFileSync(path.join(HOST, 'README.md'), 'utf8')],
      ['runbook 7.5', readFileSync('docs/runbooks/deployment.md', 'utf8')],
    ] as const) {
      expect(text, `${name}: the library's sha256 is stale or missing`).toContain(`${sha('makrai-lib.sh')} /root/makrai-stage/makrai-lib.sh`);
      expect(text, `${name}: the script's sha256 is stale or missing`).toContain(`${sha(SCRIPT)} /root/makrai-stage/${SCRIPT}`);
      expect(text, name).toContain(`install -m 0600 /srv/makrai/app/ops/host/${SCRIPT} /root/makrai-stage/${SCRIPT}`);
      expect(text, name).toContain(`&& install -m 0755 /root/makrai-stage/${SCRIPT} /usr/local/sbin/${SCRIPT}`);
      expect(text, name).toContain('&& install -m 0755 /root/makrai-stage/makrai-lib.sh /usr/local/bin/makrai-lib.sh');
      // Never straight from the operator-writable checkout into root's paths.
      expect(text, name).not.toContain(`install -m 0755 ops/host/${SCRIPT} /usr/local/sbin/`);
      expect(text, name).not.toContain(`install -m 0755 /srv/makrai/app/ops/host/${SCRIPT}`);
    }
  });

  it('tells the reader to find a server error by the reference a person reports, or by the time and route of its line, not by a server line\'s digest', () => {
    const runbook = readFileSync('docs/runbooks/deployment.md', 'utf8');
    const section = runbook.slice(runbook.indexOf('### 7.5 Error watch'), runbook.indexOf('## 8. Update / Redeployment Procedure')).replace(/\s+/g, ' ');
    expect(section).toContain('Server lines print `digest=none`');
    expect(section).toContain('the reference a person reports');
    expect(section).toMatch(/time and route/);
    expect(section, 'the server example line must not carry a digest').not.toMatch(/APP_ERROR kind=server [^\n]*digest=[0-9a-f]{6,}/);
  });

  it('is described in the host README and in runbook 7.5', () => {
    const readme = readFileSync(path.join(HOST, 'README.md'), 'utf8');
    expect(readme).toContain('makrai-error-watch.sh --ping');
    expect(readme).toContain('HC_ERRORS_PING_URL');
    const runbook = readFileSync('docs/runbooks/deployment.md', 'utf8');
    expect(runbook).toMatch(/^### 7\.5 Error watch$/m);
    expect(runbook).toContain('makrai-errors');
  });
});
