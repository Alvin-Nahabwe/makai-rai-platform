import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

/**
 * `ops/host/makrai-usage-report.sh` wraps `makrai-usage-report.sql` (D-431). These tests RUN THE SCRIPT with a
 * stand-in `docker`, so they show what the wrapper sends, what it refuses before it sends anything, and how it
 * prints what comes back. They cannot show that the real SQL answers as the canned JSON does: that is the
 * SQL's own test and the first run on the server.
 *
 * Every secret-shaped value below is a sentinel on a reserved example domain.
 */

const HOST = path.resolve('ops/host');
const SCRIPT = 'makrai-usage-report.sh';
const SQL = 'makrai-usage-report.sql';

const SALT = 'ab12'.repeat(8) + 'cd34'.repeat(8); // 64 lowercase hex
const PROJECT_ID = '0b9a3c5e-7d41-4f6a-9c2e-5a1d8e7f3b60';
const ORG_SLUG = 'synthetic-sentinel-org';
const EMAIL = 'synthetic-sentinel@example.test';
const EXCLUDED = ['objector-one', 'objector-two'];

const CANNED = {
  window: { since: '2026-09-01', until: '2026-11-30', timezone: 'Africa/Kampala', facilitated: ['2026-10-14'] },
  funnel: {
    created: 4,
    answered_any: 3,
    stage_started: { pre: 3, in: 1, post: 0 },
    stage_complete: { pre: 1, in: 0, post: 0 },
    review_started: 1,
    sealed: 1,
    document_issued: 0,
  },
  projects: [
    {
      project: 'a1b2c3d4e5f6',
      org: '0f9e8d7c6b5a',
      archived: false,
      created_on: '2026-10-14',
      development_stage: 'development',
      members: 3,
      savers: 2,
      saves: 31,
      withdrawals: 1,
      saves_per_answered: 1.4,
      status_mix: { done: 12, partly: 6, not_yet: 3, not_applicable: 1, gate: 1 },
      stages: {
        pre: { applies: true, answered: 22, recordable: 22, complete: true, first_save: '2026-10-14', last_save: '2026-10-21', active_minutes: 74.5, minutes_per_answered: 3.4 },
        in: { applies: true, answered: 3, recordable: 22, complete: false, first_save: '2026-10-22', last_save: '2026-10-22', active_minutes: 0, minutes_per_answered: 0 },
        post: { applies: false, answered: 0, recordable: 23, complete: false, first_save: null, last_save: null, active_minutes: 0, minutes_per_answered: null },
      },
      save_days: 5,
      save_days_outside_facilitated: 4,
      findings: 2,
      open_mitigations: 1,
      accepted_risks: 0,
      evidence: 3,
      reviews: 1,
      seals: 1,
      documents: 0,
      days_since_last_save: 39,
      stalled: true,
    },
    {
      project: '112233445566',
      org: '0f9e8d7c6b5a',
      archived: true,
      created_on: '2026-11-02',
      development_stage: null,
      members: 1,
      savers: 0,
      saves: 0,
      withdrawals: 0,
      saves_per_answered: null,
      status_mix: { done: 0, partly: 0, not_yet: 0, not_applicable: 0, gate: 0 },
      stages: {
        pre: { applies: true, answered: 0, recordable: 22, complete: false, first_save: null, last_save: null, active_minutes: 0, minutes_per_answered: null },
        in: { applies: true, answered: 0, recordable: 22, complete: false, first_save: null, last_save: null, active_minutes: 0, minutes_per_answered: null },
        post: { applies: true, answered: 0, recordable: 23, complete: false, first_save: null, last_save: null, active_minutes: 0, minutes_per_answered: null },
      },
      save_days: 0,
      save_days_outside_facilitated: 0,
      findings: 0,
      open_mitigations: 0,
      accepted_risks: 0,
      evidence: 0,
      reviews: 0,
      seals: 0,
      documents: 0,
      days_since_last_save: 28,
      stalled: true,
    },
  ],
};
const CANNED_LINE = JSON.stringify(CANNED);

const EMPTY = {
  window: { since: '2026-01-01', until: '2026-01-31', timezone: 'Africa/Kampala', facilitated: [] },
  funnel: { created: 0, answered_any: 0, stage_started: { pre: 0, in: 0, post: 0 }, stage_complete: { pre: 0, in: 0, post: 0 }, review_started: 0, sealed: 0, document_issued: 0 },
  projects: [],
};

const PUBLISHED_V3 = JSON.stringify([
  { kind: 'privacy', version: '2', sha256: 'x' },
  { kind: 'privacy', version: '3', sha256: 'y' },
]);
const PUBLISHED_V2 = JSON.stringify([
  { kind: 'privacy', version: '1', sha256: 'x' },
  { kind: 'privacy', version: '2', sha256: 'y' },
  { kind: 'terms', version: '3', sha256: 'z' },
]);

type Run = {
  status: number;
  stdout: string;
  stderr: string;
  /** One entry per docker call: its argument vector. */
  argv: string[][];
  stdin: string;
  leftovers: string[];
};

type Opts = {
  args?: string[];
  /** Lines of .env. Default: the full set, valid. */
  env?: Record<string, string | undefined>;
  published?: string | null;
  /** What the stand-in prints as the JSON line. */
  json?: string;
  /** The stand-in prints psql's command tags as well, even when run quiet. */
  alwaysNoisy?: boolean;
  dockerFails?: boolean;
  /** 'missing': MAKRAI_ENV_FILE names a file that does not exist. */
  envFile?: 'missing';
};

function run(o: Opts = {}): Run {
  const dir = mkdtempSync(path.join(tmpdir(), 'usage-report-'));
  try {
    const host = path.join(dir, 'host');
    const bin = path.join(dir, 'bin');
    const rec = path.join(dir, 'rec');
    const tmp = path.join(dir, 'tmp');
    const app = path.join(dir, 'app');
    for (const d of [host, bin, rec, tmp, path.join(app, 'data', 'legal')]) mkdirSync(d, { recursive: true });

    copyFileSync(path.join(HOST, SCRIPT), path.join(host, SCRIPT));
    chmodSync(path.join(host, SCRIPT), 0o755);
    copyFileSync(path.join(HOST, SQL), path.join(host, SQL));
    copyFileSync(path.join(HOST, 'makrai-lib.sh'), path.join(host, 'makrai-lib.sh'));

    const published = o.published === undefined ? PUBLISHED_V3 : o.published;
    if (published !== null) writeFileSync(path.join(app, 'data', 'legal', 'published.json'), published);

    const envMap: Record<string, string | undefined> = {
      POSTGRES_USER: 'owner_role',
      POSTGRES_DB: 'app_db',
      USAGE_REPORT_SALT: SALT,
      USAGE_REPORT_EXCLUDE_ORGS: EXCLUDED.join(','),
      SYNTHETIC_PROJECT_ID: PROJECT_ID,
      SYNTHETIC_ORG_SLUG: ORG_SLUG,
      SYNTHETIC_EMAIL: EMAIL,
      ...o.env,
    };
    const envFile = path.join(dir, 'env');
    writeFileSync(envFile, Object.entries(envMap).filter(([, v]) => v !== undefined).map(([k, v]) => `${k}=${v}`).join('\n') + '\n');

    // The stand-in records argv and stdin. Run without -q it prints psql's command tags around the JSON, as
    // the real psql does with -At (BEGIN, DO, the row, ROLLBACK); run with -q it prints the JSON line alone.
    writeFileSync(path.join(dir, 'json'), (o.json ?? CANNED_LINE) + '\n');
    writeFileSync(
      path.join(bin, 'docker'),
      `#!/usr/bin/env bash
{ echo CALL; printf '%s\\n' "$@"; } >> "$REC/docker"
cat > "$REC/stdin"
if [ -n "\${STUB_FAIL:-}" ]; then echo "ERROR: stand-in failure" >&2; exit 3; fi
quiet=
for a in "$@"; do [ "$a" = -q ] && quiet=1; done
if [ -z "$quiet" ] || [ -n "\${STUB_NOISY:-}" ]; then printf 'BEGIN\\nDO\\n'; fi
cat "$STUB_JSON"
if [ -z "$quiet" ] || [ -n "\${STUB_NOISY:-}" ]; then printf 'ROLLBACK\\n'; fi
`,
    );
    chmodSync(path.join(bin, 'docker'), 0o755);

    const env: NodeJS.ProcessEnv = {
      NODE_ENV: 'test',
      PATH: `${bin}:/usr/local/bin:/usr/bin:/bin`,
      HOME: dir,
      TMPDIR: tmp,
      REC: rec,
      STUB_JSON: path.join(dir, 'json'),
      MAKRAI_ENV_FILE: o.envFile === 'missing' ? path.join(dir, 'no-such-env') : envFile,
      MAKRAI_APP_DIR: app,
    };
    if (o.alwaysNoisy) env.STUB_NOISY = '1';
    if (o.dockerFails) env.STUB_FAIL = '1';

    const r = spawnSync('bash', [path.join(host, SCRIPT), ...(o.args ?? [])], { env, encoding: 'utf8', timeout: 60_000, cwd: dir });
    const read = (f: string): string => (existsSync(path.join(rec, f)) ? readFileSync(path.join(rec, f), 'utf8') : '');
    const argv: string[][] = [];
    for (const line of read('docker').split('\n')) {
      if (line === 'CALL') argv.push([]);
      else if (line !== '') argv[argv.length - 1].push(line);
    }
    return { status: r.status ?? -1, stdout: r.stdout, stderr: r.stderr, argv, stdin: read('stdin'), leftovers: readdirSync(tmp) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const SECRETS = [SALT, PROJECT_ID, ORG_SLUG, EMAIL, ...EXCLUDED];
function expectNoSecret(r: Run): void {
  for (const text of [r.stdout, r.stderr]) for (const s of SECRETS) expect(text, 'a secret reached the output').not.toContain(s);
}

describe('makrai-usage-report.sh: what it sends to psql', () => {
  it('calls docker once, with the owner account, quiet, read-only transaction on stdin, and no secret in argv', () => {
    const r = run();
    expect(r.status, r.stderr).toBe(0);
    expect(r.argv).toHaveLength(1);
    const a = r.argv[0];
    expect(a.slice(0, 5)).toEqual(['exec', '-i', 'docker-postgres-1', 'psql', '-X']);
    expect(a).toContain('-q');
    expect(a).toContain('-At');
    expect(a).toEqual(expect.arrayContaining(['-U', 'owner_role', '-d', 'app_db', '-v', 'ON_ERROR_STOP=1']));
    const joined = a.join('\n');
    for (const s of SECRETS) expect(joined, 'a secret reached argv').not.toContain(s);
    expect(joined).not.toContain('example.test');
  });

  it('puts BEGIN TRANSACTION READ ONLY first, then the \\set lines, then the SQL file, and ROLLBACK last', () => {
    const r = run({ args: ['--since', '2026-09-01', '--until', '2026-11-30', '--facilitated', '2026-10-14,2026-10-15', '--stalled-days', '21'] });
    expect(r.status, r.stderr).toBe(0);
    const lines = r.stdin.split('\n');
    expect(lines[0]).toBe('BEGIN TRANSACTION READ ONLY;');
    expect(r.stdin.trimEnd().split('\n').pop()).toBe('ROLLBACK;');
    const sql = readFileSync(path.join(HOST, SQL), 'utf8');
    expect(r.stdin).toContain(sql);
    const setLines = lines.filter((l) => l.startsWith('\\set '));
    expect(setLines).toEqual(
      expect.arrayContaining([
        "\\set since '2026-09-01'",
        "\\set until '2026-11-30'",
        "\\set facilitated '2026-10-14,2026-10-15'",
        "\\set stalled_days '21'",
        `\\set salt '${SALT}'`,
        `\\set synthetic_project_id '${PROJECT_ID}'`,
        `\\set synthetic_org_slug '${ORG_SLUG}'`,
        `\\set synthetic_email '${EMAIL}'`,
        `\\set exclude_orgs '${EXCLUDED.join(',')}'`,
      ]),
    );
    expect(setLines).toHaveLength(9);
    // Every \set comes before the SQL file, and the transaction is open before any of them.
    const lastSet = lines.lastIndexOf(setLines[setLines.length - 1]);
    expect(lastSet).toBeLessThan(lines.indexOf(sql.split('\n')[0]));
    expect(r.stdin.indexOf(sql)).toBeGreaterThan(r.stdin.indexOf('\\set salt'));
  });

  it('uses the defaults: until today in Africa/Kampala, since 90 days before, stalled after 14 days; empty optional keys become empty values', () => {
    const r = run({ env: { SYNTHETIC_PROJECT_ID: '', SYNTHETIC_ORG_SLUG: '', SYNTHETIC_EMAIL: '', USAGE_REPORT_EXCLUDE_ORGS: undefined } });
    expect(r.status, r.stderr).toBe(0);
    const today = spawnSync('date', ['+%F'], { env: { NODE_ENV: 'test', TZ: 'Africa/Kampala', PATH: '/usr/bin:/bin' }, encoding: 'utf8' }).stdout.trim();
    const since = spawnSync('date', ['-d', `${today} -90 days`, '+%F'], { env: { NODE_ENV: 'test', PATH: '/usr/bin:/bin' }, encoding: 'utf8' }).stdout.trim();
    expect(r.stdin).toContain(`\\set until '${today}'`);
    expect(r.stdin).toContain(`\\set since '${since}'`);
    expect(r.stdin).toContain("\\set stalled_days '14'");
    expect(r.stdin).toContain("\\set facilitated ''");
    expect(r.stdin).toContain("\\set synthetic_project_id ''");
    expect(r.stdin).toContain("\\set synthetic_org_slug ''");
    expect(r.stdin).toContain("\\set synthetic_email ''");
    expect(r.stdin).toContain("\\set exclude_orgs ''");
  });

  it('defaults --since to 90 days before a given --until', () => {
    const r = run({ args: ['--until', '2026-11-30'] });
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdin).toContain("\\set since '2026-09-01'");
  });

  it('leaves nothing behind in TMPDIR after a run that succeeds', () => {
    expect(run().leftovers).toEqual([]);
  });
});

describe('makrai-usage-report.sh: output', () => {
  it('--json prints the stand-in JSON line unchanged, and nothing else (psql ran quiet, so no command tags)', () => {
    const r = run({ args: ['--json'] });
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toBe(CANNED_LINE + '\n');
    expectNoSecret(r);
  });

  it('refuses if more than the one JSON line comes back (a psql that was not quiet), and prints none of it', () => {
    for (const args of [[], ['--json']]) {
      const r = run({ args, alwaysNoisy: true });
      expect(r.status).toBe(3);
      expect(r.stdout).toBe('');
      expect(r.stderr).toMatch(/exactly one/i);
    }
  });

  it('refuses if the one line is not a JSON object', () => {
    const r = run({ json: 'BEGIN' });
    expect(r.status).toBe(3);
    expect(r.stdout).toBe('');
  });

  it('text mode prints the funnel and one line per project, "-" for null, and no brace', () => {
    const r = run();
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).not.toContain('{');
    expect(r.stdout).not.toContain('}');
    expect(r.stdout).not.toContain('null');
    expect(r.stdout).not.toContain('None');
    expect(r.stdout).toContain('2026-09-01');
    expect(r.stdout).toContain('2026-11-30');
    expect(r.stdout).toContain('2026-10-14');
    for (const label of ['created', 'answered_any', 'review_started', 'sealed', 'document_issued']) expect(r.stdout).toContain(label);
    const first = r.stdout.split('\n').filter((l) => l.includes('a1b2c3d4e5f6'));
    const second = r.stdout.split('\n').filter((l) => l.includes('112233445566'));
    expect(first).toHaveLength(1);
    expect(second).toHaveLength(1);
    // The project with no saves: its ratio and its stage minutes per answered question print as "-".
    expect(second[0]).toMatch(/saves_per_answered=-(\s|$)/);
    expect(second[0]).toMatch(/dev_stage=-(\s|$)/);
    expect(second[0]).toMatch(/min_per_answered=pre:-\s+in:-\s+post:-/);
    expect(first[0]).toMatch(/saves_per_answered=1\.4(\s|$)/);
    expect(first[0]).toMatch(/min_per_answered=pre:3\.4\s+in:0\s+post:-/);
    expect(first[0]).toMatch(/stalled=yes/);
    expect(second[0]).toMatch(/archived=yes/);
    // Each stage part ends with its first and last save date, or "-" when it has none.
    expect(first[0]).toContain('pre=22/22 done 2026-10-14..2026-10-21 ');
    expect(first[0]).toContain('in=3/22 2026-10-22..2026-10-22 ');
    expect(first[0]).toContain('post=0/23 (n/a) - ');
    expect(second[0]).toContain('pre=0/22 - ');
    expect(second[0]).toContain('post=0/23 - ');
    expectNoSecret(r);
  });

  it('prints zeros and no project lines for a window with no projects, and exits 0', () => {
    const r = run({ json: JSON.stringify(EMPTY) });
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).not.toContain('{');
    expect(r.stdout).toMatch(/created\s+0/);
    expect(r.stdout).toMatch(/Projects\s*\(0\)/);
  });
});

describe('makrai-usage-report.sh: flags that try to escape or are wrong (exit 2, nothing sent)', () => {
  const bad: [string, string[]][] = [
    ['a quote in --since', ['--since', "2026-01-01'; drop"]],
    ['a quote in --until', ['--until', "2026-01-01'"]],
    ['an impossible --facilitated date', ['--facilitated', '2026-13-40']],
    ['a calendar-impossible date', ['--since', '2026-02-30']],
    ['one bad date in a facilitated list', ['--facilitated', '2026-10-14,nope']],
    ['an empty facilitated entry', ['--facilitated', '2026-10-14,']],
    ['a negative --stalled-days', ['--stalled-days', '-1']],
    ['a non-numeric --stalled-days', ['--stalled-days', 'abc']],
    ['an unknown flag', ['--bogus']],
    ['a positional argument', ['extra']],
    ['--since after --until', ['--since', '2026-12-01', '--until', '2026-11-01']],
    ['--since with no value', ['--since']],
    ['an empty --until', ['--until', '']],
  ];
  for (const [name, args] of bad) {
    it(`${name}`, () => {
      const r = run({ args });
      expect(r.status, `${r.stdout}${r.stderr}`).toBe(2);
      expect(r.argv, 'psql must not be reached').toEqual([]);
      expect(r.stdout).toBe('');
      expect(r.stderr).toMatch(/usage: makrai-usage-report\.sh/);
      expect(r.stderr).not.toContain('drop');
      expect(r.stderr).not.toContain('2026-13-40');
    });
  }
});

describe('makrai-usage-report.sh: refuses before psql runs', () => {
  const noSend = (r: Run): void => {
    expect(r.argv, 'psql must not be reached').toEqual([]);
    expect(r.stdout).toBe('');
    expectNoSecret(r);
  };

  it('exits 3 with no salt', () => {
    const r = run({ env: { USAGE_REPORT_SALT: undefined } });
    expect(r.status).toBe(3);
    expect(r.stderr).toMatch(/USAGE_REPORT_SALT/);
    noSend(r);
  });

  it('exits 3 with an empty salt', () => {
    const r = run({ env: { USAGE_REPORT_SALT: '' } });
    expect(r.status).toBe(3);
    noSend(r);
  });

  it('exits 3 with a 31-character salt, and accepts 32', () => {
    const short = 'a'.repeat(31);
    const r = run({ env: { USAGE_REPORT_SALT: short } });
    expect(r.status).toBe(3);
    expect(r.stderr).not.toContain(short);
    noSend(r);
    expect(run({ env: { USAGE_REPORT_SALT: 'a'.repeat(32) } }).status).toBe(0);
  });

  it('exits 3 with a salt that holds a quote, uppercase, or anything but hex, and does not echo it', () => {
    for (const salt of [`${'a'.repeat(32)}'; drop`, 'A'.repeat(40), 'g'.repeat(40), `"${'a'.repeat(40)}"x`]) {
      const r = run({ env: { USAGE_REPORT_SALT: salt } });
      expect(r.status, salt).toBe(3);
      expect(r.stderr).not.toContain(salt);
      expect(r.stderr).not.toContain('drop');
      noSend(r);
    }
  });

  it('exits 3 on a malformed synthetic id, slug or address, without echoing it', () => {
    const cases: Record<string, string> = {
      SYNTHETIC_PROJECT_ID: "not-a-uuid'; drop",
      SYNTHETIC_ORG_SLUG: "Bad Slug'; drop",
      SYNTHETIC_EMAIL: "x'; drop",
    };
    for (const [k, v] of Object.entries(cases)) {
      const r = run({ env: { [k]: v } });
      expect(r.status, k).toBe(3);
      expect(r.stderr).not.toContain(v);
      expect(r.stderr).not.toContain('drop');
      noSend(r);
    }
  });

  it('accepts empty synthetic values and an absent exclusion list', () => {
    const r = run({ env: { SYNTHETIC_PROJECT_ID: '', SYNTHETIC_ORG_SLUG: '', SYNTHETIC_EMAIL: '', USAGE_REPORT_EXCLUDE_ORGS: '' } });
    expect(r.status, r.stderr).toBe(0);
  });

  it('exits 3 on a bad slug in the exclusion list, without echoing it, and accepts spaces after commas', () => {
    for (const v of ["ok-one,Bad'; drop", 'ok-one,,ok-two', 'UPPER']) {
      const r = run({ env: { USAGE_REPORT_EXCLUDE_ORGS: v } });
      expect(r.status, v).toBe(3);
      expect(r.stderr).not.toContain(v);
      expect(r.stderr).not.toContain('drop');
      noSend(r);
    }
    const ok = run({ env: { USAGE_REPORT_EXCLUDE_ORGS: 'ok-one, ok-two' } });
    expect(ok.status, ok.stderr).toBe(0);
    expect(ok.stdin).toContain("\\set exclude_orgs 'ok-one,ok-two'");
  });

  it('exits 4 when published.json lists no privacy version 3 or later', () => {
    const r = run({ published: PUBLISHED_V2 });
    expect(r.status).toBe(4);
    expect(r.stderr).toMatch(/privacy/i);
    noSend(r);
  });

  it('exits 4 when published.json is missing or is not JSON', () => {
    for (const published of [null, 'not json', '{"kind":"privacy","version":"3"}']) {
      const r = run({ published });
      expect(r.status, String(published)).toBe(4);
      noSend(r);
    }
  });

  it('accepts privacy version 4 and a higher two-digit version', () => {
    for (const v of ['4', '10']) {
      const r = run({ published: JSON.stringify([{ kind: 'privacy', version: v, sha256: 'x' }]) });
      expect(r.status, r.stderr).toBe(0);
    }
  });

  it('exits 1 before psql runs when the .env cannot be read (the library says so)', () => {
    const r = run({ args: [], env: {}, published: PUBLISHED_V3, envFile: 'missing' });
    expect(r.status).toBe(1);
    noSend(r);
  });

  it('exits 3 when the database account is not in the .env', () => {
    const r = run({ env: { POSTGRES_USER: '' } });
    expect(r.status).toBe(3);
    noSend(r);
  });
});

describe('makrai-usage-report.sh: a psql or SQL failure', () => {
  it('exits 3, prints the path of the kept stderr file and not its content or any secret', () => {
    const r = run({ dockerFails: true });
    expect(r.status).toBe(3);
    expect(r.stdout).toBe('');
    expect(r.stderr).toMatch(/psql\.err/);
    // The directory is kept on purpose, so the operator can read the file: it holds the one stderr file.
    expect(r.leftovers).toHaveLength(1);
    expect(r.stderr).not.toContain('stand-in failure');
    expectNoSecret(r);
  });
});

describe('runbook 7.6: the command that adds the salt', () => {
  // The first fenced block under "### 7.6 Usage report", pointed at a temp file instead of the server's.
  const section = readFileSync('docs/runbooks/deployment.md', 'utf8').split('### 7.6 Usage report')[1].split(/\n## /)[0];
  const block = /```bash\n([^\n]*USAGE_REPORT_SALT[^\n]*)\n```/.exec(section)?.[1] ?? '';
  const SERVER_ENV = '/srv/makrai/app/.env';

  function apply(initial: string, times: number): string {
    const dir = mkdtempSync(path.join(tmpdir(), 'salt-cmd-'));
    try {
      const file = path.join(dir, 'env');
      writeFileSync(file, initial);
      expect(block, 'the block is found').toContain(SERVER_ENV);
      for (let i = 0; i < times; i++) {
        const r = spawnSync('bash', ['-c', block.replaceAll(SERVER_ENV, file)], { encoding: 'utf8' });
        expect(r.status, r.stderr).toBe(0);
      }
      return readFileSync(file, 'utf8');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
  const saltLines = (s: string) => s.split('\n').filter((l) => l.startsWith('USAGE_REPORT_SALT='));

  it('adds one salt, and a second run adds nothing', () => {
    const out = apply('A=1\n', 2);
    expect(saltLines(out)).toHaveLength(1);
    expect(saltLines(out)[0]).toMatch(/^USAGE_REPORT_SALT=[0-9a-f]{64}$/);
  });

  it('does not glue the key onto a last line that has no newline', () => {
    const out = apply('A=1', 1);
    expect(out.split('\n')[0]).toBe('A=1');
    expect(saltLines(out)).toHaveLength(1);
  });

  it('treats an empty USAGE_REPORT_SALT= line as not set', () => {
    const out = apply('USAGE_REPORT_SALT=\n', 1);
    expect(saltLines(out).filter((l) => /=[0-9a-f]{64}$/.test(l))).toHaveLength(1);
  });

  it('leaves an existing salt alone', () => {
    const existing = `USAGE_REPORT_SALT=${SALT}\n`;
    expect(apply(existing, 1)).toBe(existing);
  });

  it('leaves a salt wrapped in double or single quotes alone, instead of adding a second one that would win', () => {
    for (const quoted of [`"${SALT}"`, `'${SALT}'`]) {
      const existing = `A=1\nUSAGE_REPORT_SALT=${quoted}\n`;
      expect(apply(existing, 1), quoted).toBe(existing);
    }
  });

  it('tells the operator to delete an empty line', () => {
    expect(section).toMatch(/empty `USAGE_REPORT_SALT=` line/);
  });
});
