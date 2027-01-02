import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, chmodSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * The v0.6.0 operating text: `docs/runbooks/deployment.md` 8.5 (the owner's steps),
 * 9.5 (when to roll back), 12.2 (no agent connects to the production host), 12.6 (erasure on a
 * controller's written instruction), the one rule added to `ops/host/README.md`, and the ten ADRs
 * of the specification's section 9.7.
 *
 * Every test reads the text a person will copy, so a property cannot be edited away without a
 * red test. The two helpers `unset_env` and the synthetic-journey pause are also RUN here, on
 * scratch copies, because a runbook line that was never executed is a claim, not a check. What no
 * test here can prove is the order of events on the real host: steps 5 to 13 and
 * 9.5 are rehearsed on a local copy with the release images, and the owner runs the real thing.
 */

const DEPLOYMENT = 'docs/runbooks/deployment.md';
const HOST_README = 'ops/host/README.md';

const md = (): string => readFileSync(DEPLOYMENT, 'utf8');
const flat = (t: string): string => t.replace(/\s+/g, ' ');

/** From the heading line that starts with `heading` to the next `##` or `###` heading. */
function section(heading: string): string {
  const lines = md().split('\n');
  const at = lines.findIndex((l) => l.startsWith(heading));
  expect(at, `${DEPLOYMENT} should have a heading starting ${JSON.stringify(heading)}`).toBeGreaterThan(-1);
  const rest = lines.slice(at + 1);
  const end = rest.findIndex((l) => /^#{2,3} /.test(l));
  return [lines[at], ...(end === -1 ? rest : rest.slice(0, end))].join('\n');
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

/** A line that prints a container's or a file's environment by a route other than the allowed count forms. */
const printsEnvironment = (l: string): boolean =>
  /\bprintenv\b/.test(l) ||
  /(^|[\s;&|(])env\s*($|[|;&)'"])/.test(l) || // a bare `env` anywhere on the line, never `--env-file` or `set_env`
  /\bdocker inspect\b(?!.*(-f|--format)\b)/.test(l) ||
  /(^|[\s;&|(])env\s+-/.test(l) || // `env -u`, `env -0` and the like print the environment too
  /\{\{\s*json\s+\.(Config\s*)?\}\}/.test(l) || // a whole-object format carries .Config.Env
  /\.Config\.Env|\/environ\b|\bcontainer inspect\b/.test(l) ||
  /\bconfig\b(?! --images)/.test(l);

const s85 = (): string => section('### 8.5');
const s95 = (): string => section('### 9.5');

/** From the line 'Set these once per session:' to the heading '### 8.1': the once-per-session block of section 8. */
const sessionBlock = (): string => {
  const all = md();
  const from = all.indexOf('Set these once per session:');
  expect(from, 'the "Set these once per session" block should exist').toBeGreaterThan(-1);
  return all.slice(from, all.indexOf('### 8.1', from));
};

/** The list of erasures as deployment.md 12.6 and backup-restore.md 4.1a both write it: ids, codes and dates, no digest and no text. */
const LIST_COPY = `'copy (select "orgId", "targetTable", "targetId", "field", "erasureCode", "instructionReference", "at" from tombstones order by "at", "id") to stdout with (format csv, header)'`;

describe('deployment.md 8.5: the owner steps of the v0.6.0 deploy', () => {
  it("NFR-SEC-17: 8.5 lists the owner steps of SRS 13.8 in order, each marked as the owner's", () => {
    const ids = ['1.', '2.', '3.', '4.', '4a.', '4b.', '4c.', '4d.', '4f.', '5.', '6.', '7.', '8.', '9.', '10.', '11.', '11a.', '12.', '13.', '14.'];
    const at = ids.map((id) => s85().search(new RegExp(`^\\*\\*Step ${id.replace('.', '\\.')}\\*\\*`, 'm')));
    expect(at.every((i) => i > -1), JSON.stringify(at)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(flat(s85())).toContain("Every step here is the owner's, in the owner's own session (12.1), in a terminal outside any AI session");
  });

  it('NFR-SEC-14: each new secret is made on the host and checked by a count, never printed', () => {
    const code = fenced(s85()).map((l) => l.trim());
    const tokenLine = `( umask 077; printf 'REMINDER_JOB_TOKEN=%s\\n' "$(openssl rand -hex 32)" >> /srv/makrai/app/.env )`;
    const readLine = `read -rs -p 'HC_REMINDER_PING_URL: ' V && echo && ( umask 077; printf 'HC_REMINDER_PING_URL=%s\\n' "$V" >> /srv/makrai/app/.env ); unset V`;
    const newlineGuard = `[ "$(tail -c1 /srv/makrai/app/.env | wc -l)" = 1 ] || echo >> /srv/makrai/app/.env`;
    expect(code).toContain(tokenLine);
    expect(code).toContain(`grep -c '^REMINDER_JOB_TOKEN=[0-9a-f]\\{64\\}$' /srv/makrai/app/.env`);
    expect(code).toContain(readLine);
    expect(code).toContain(`grep -cE '^HC_REMINDER_PING_URL=https://hc-ping\\.com/[0-9a-f-]{36}$' /srv/makrai/app/.env`);
    // The one line that holds a pasted value is the read line, exactly; no other line may print or use $V.
    expect(code.filter((l) => /\$\{?V\b/.test(l))).toEqual([readLine]);
    const exempt = new Set([tokenLine, readLine, newlineGuard]);
    const printsValue = code.filter((l) => /\b(echo|cat|printf)\b.*\$\{?(V|REMINDER_JOB_TOKEN|HC_REMINDER_PING_URL)\b/.test(l) && !exempt.has(l));
    expect(printsValue).toEqual([]);
    expect(code.filter((l) => /grep\s+(?!-c)[^|]*(REMINDER_JOB_TOKEN|HC_REMINDER_PING_URL)/.test(l))).toEqual([]);
    // Every fenced line of 8.5 that names the server .env is one of these forms, so a new line that
    // prints the file (a tail, a cat, a sed that prints) cannot be added without this list changing.
    const forms: RegExp[] = [
      /^grep -cE? '[^']*' (\.\.\/\.env|\/srv\/makrai\/app\/\.env)$/,
      /^SLUG=\$\(sed -n 's\/\^SYNTHETIC_ORG_SLUG=\/\/p' \.\.\/\.env\)$/,
    ];
    const naming = code.filter((l) => l.includes('.env') && !exempt.has(l));
    expect(naming.filter((l) => !forms.some((f) => f.test(l)))).toEqual([]);
    // Nothing else in 8.5 can print the environment or the file by another route: no printenv, no bare env, no
    // docker inspect without a format, no compose config other than `config --images`.
    expect(code.filter(printsEnvironment)).toEqual([]);
    // 9.5 is copied on the same night; nothing there prints an environment either.
    expect(fenced(s95()).map((l) => l.trim()).filter(printsEnvironment), '9.5').toEqual([]);
    // The order: the newline guard before the token is appended; a hidden read after a clean slate. The token
    // is made under umask 077 inside a subshell, so no bare `umask 077` is left standing in the owner's shell.
    expect(code.indexOf(newlineGuard)).toBeGreaterThan(-1);
    expect(code.indexOf(tokenLine)).toBeGreaterThan(code.indexOf(newlineGuard)); // 64 lowercase hex under umask 077
    expect(code.filter((l) => /^umask\b/.test(l)), 'no bare umask persists in the owner shell').toEqual([]);
    expect(code.indexOf(readLine)).toBeGreaterThan(code.indexOf('unset_env HC_REMINDER_PING_URL'));
    expect(code.indexOf('unset_env HC_REMINDER_PING_URL')).toBeGreaterThan(-1);
  });

  it('NFR-SEC-14 NFR-PRIV-05: the owner role name and the synthetic slug are read into variables and never printed', () => {
    // Step 2 reads two values from the server .env to build a count; neither reaches the terminal.
    // The role name is not a secret, but the rule for the runbook is the same one it keeps for a
    // password: a value is read into a variable and used, not echoed.
    const code = [...fenced(s85()), ...fenced(sessionBlock())].map((l) => l.trim());
    expect(code).toContain(`PGU=$(sed -n 's/^POSTGRES_USER=//p' ../.env)`);
    const echoes = code.filter((l) => /\b(echo|cat|printf)\b[^|;&]*\$\{?(PGU|SLUG)\b/.test(l));
    expect(echoes).toEqual([]);
    // Step 2 prints three numbers: a count of each of projects, assessments and evidence, and no row.
    const step2Text = s85().split(/^\*\*Step 3\.\*\*/m)[0].split(/^\*\*Step 2\.\*\*/m)[1];
    expect(step2Text, 'step 2 is in 8.5').toBeDefined();
    const step2 = fenced(step2Text).join(' ');
    for (const t of ['projects', 'assessments', 'evidence']) expect(step2, t).toContain(`from ${t} `);
    expect((step2.match(/\bselect\b/gi) ?? []).length, 'one outer select, three counts, and the administrator count').toBe(5);
    expect((step2.match(/count\(\*\)/g) ?? []).length).toBe(4);
    expect(step2, 'the administrator count').toContain("select count(*) from users where role = 'admin';");
    expect(step2, 'an SQL error stops psql and leaves a non-zero status').toContain('-v ON_ERROR_STOP=1');
    expect(flat(step2Text), 'anything but the expected lines is a stop').toContain('Anything else is a stop, as a count above zero is');
    expect(step2).not.toMatch(/select\s+\*/i);
    expect(step2).not.toMatch(/\b(name|email|filename|description)\b/i);
  });

  it('NFR-SEC-14: the 8.5 environment denylist refuses the forms that print an environment and allows the forms 8.5 uses', () => {
    const refused = [
      'printenv',
      '$C exec -T nextjs printenv',
      'env',
      'env | sort',
      'x; env',
      '$C exec -T nextjs env',
      'docker exec docker-nextjs-1 env',
      'cat /proc/1/environ',
      'docker inspect docker-nextjs-1',
      "docker inspect -f '{{.Config.Env}}' docker-nextjs-1",
      'docker container inspect docker-nextjs-1',
      '$C config',
      "docker inspect --format '{{json .Config}}' docker-nextjs-1",
      "docker inspect -f '{{json .}}' docker-nextjs-1",
      '$C exec -T nextjs env -u PATH',
      '$C exec -T nextjs env -0',
    ];
    const allowed = [
      "docker inspect -f '{{.Image}}' docker-nextjs-1",
      '$C config --images',
      '$C --env-file ../.env -f docker-compose.prod.yml up -d --no-deps nextjs',
      "grep -c '^REMINDER_JOB_TOKEN=[0-9a-f]\\{64\\}$' /srv/makrai/app/.env",
      'unset_env ORG_LIMIT_PER_USER',
      'set_env WEB_IMAGE x',
      'time $C up -d --no-deps --wait --wait-timeout 120 nextjs',
    ];
    expect(refused.filter((l) => !printsEnvironment(l)), 'lines the denylist must refuse').toEqual([]);
    expect(allowed.filter(printsEnvironment), 'lines the denylist must allow').toEqual([]);
  });

  it('NFR-SEC-14: 8.5 step 8 removes the retired organisation limit and checks it is gone', () => {
    const code = fenced(s85()).map((l) => l.trim());
    expect(code).toContain('unset_env ORG_LIMIT_PER_USER');
    expect(code).toContain(`grep -cE '^ORG_LIMIT_PER_USER=' ../.env`);
  });

  it('FR-ORG-04 NFR-REL-07: the failed-migration recovery stays on v0.5.0 and resolves only the owner-check migration', () => {
    const t = flat(s85());
    expect(t).toContain('$C --profile tools run --rm --no-deps migrator npx prisma migrate resolve --rolled-back 20261030000000_v060_00_owner_check');
    const anchor = t.indexOf('If the migrator stops on the owner check');
    expect(anchor, 'the recovery paragraph starts with its anchor sentence').toBeGreaterThan(-1);
    expect(t.indexOf('migrate resolve')).toBeGreaterThan(anchor);
    // The name in the command is the first v0.6.0 migration the repository holds, so a rename fails here.
    expect(readdirSync('prisma/migrations').filter((d) => /_v060_/.test(d)).sort()[0]).toBe('20261030000000_v060_00_owner_check');
    expect(t).toMatch(/Do not run 8\.3 step 5/);
    expect(t.match(/migrate resolve --rolled-back/g)).toHaveLength(1);
    // Both aborts of the first file are the owner check: the organisation one and the administrator count.
    const recovery = t.slice(anchor);
    expect(recovery).toContain('N accounts hold the platform role admin');
    expect(recovery).toContain('has no owner once the platform administrator');
    // The give-up branch returns the checkout and .env to PREV with 9.2's first three commands, and checks 8.4's SAME.
    const giveUp = recovery.slice(recovery.indexOf('If the correction cannot be made in this window'));
    expect(giveUp, 'the give-up branch exists').toContain('If the correction cannot be made in this window');
    expect(giveUp).toContain('the first three commands of 9.2');
    for (const c of ['checkout --detach', 'set_env WEB_IMAGE', 'set_env MIGRATOR_IMAGE']) expect(giveUp, c).toContain(c);
    expect(giveUp).toContain('must print SAME');
    // If the check prints DIFFERENT the owner repeats the two set_env lines and does not leave the window until SAME.
    expect(giveUp).toContain('If it prints DIFFERENT, run the two `set_env` lines of 9.2 again with the PREV references written down in 8.2');
    expect(giveUp).toContain('Do not leave the window until it prints SAME or you have run 9.2 in full');
    expect(giveUp).toContain('the value without its `WEB_IMAGE=` or `MIGRATOR_IMAGE=` prefix');
    expect(giveUp).toContain('If it still prints DIFFERENT after the second try, stop: v0.5.0 keeps serving, run 9.2 in full, and do not start step 5 again until the cause is found');
    // Undoing step 6 is checked: after the restore line the pause count must be 0, a stop otherwise, before the check resumes.
    const undo = fenced(s85()).map((l) => l.trim());
    const undoAt = undo.findIndex((l) => l.startsWith('[ -s /root/makrai-stage/crontab.root.v060-pause ] && crontab /root/makrai-stage/crontab.root.v060-pause && rm -f'));
    expect(undoAt, 'step 7 has the guarded restore line that removes the files after it').toBeGreaterThan(-1);
    expect(undo[undoAt + 1], 'the pause count follows the restore').toBe("crontab -l | grep -c '^#v060-pause '");
    expect(giveUp).toContain('anything else is a stop before you resume the check');
    // On the later evening BACKUP is taken again after the resolve, because the first one holds the failed row.
    expect(giveUp).toContain('run the backup lines of 8.2 again and write the new file down as BACKUP, still before 8.3 step 4');
    expect(giveUp).toContain('P3009');
    expect(giveUp, 'on the later evening the failed row is resolved before 8.3 step 4').toContain('after 8.3 step 3 and before 8.3 step 4');
    // A promotion, never a deletion or a hand edit, for both messages; the administrator correction names its screen.
    expect(recovery).toContain('Never delete a project or edit rows by hand, for either message');
    expect(recovery).toContain('on the Admin > Users page of v0.5.0 (`/admin/users`), signed in as the administrator who keeps the role');
    expect(recovery).toContain('promote an existing member of that organisation');
    expect(t).toContain('step 7 names the correction, and the rehearsal confirms the screen');
    // The paragraph of step 2 stays wrapped.
    expect(md().split('\n').filter((l) => l.length > 110 && !l.startsWith('$') && !l.includes('```') && l.includes('step 7 names the correction'))).toEqual([]);
    expect(t).not.toContain('step 7 says how');
    // Any other migrator error: no resolve of another file, 9.2's first three commands, then 9.3 with BACKUP.
    const other = recovery.slice(recovery.indexOf('is not the owner check is not covered'));
    expect(other).toContain('Never resolve a file other than the owner check');
    expect(other).toContain('the first three commands of 9.2');
    expect(other).toContain('9.3 with BACKUP');
  });

  it('NFR-AVL-02: step 7 times the container swap', () => {
    expect(fenced(s85()).map((l) => l.trim())).toContain('time $C up -d --no-deps --wait --wait-timeout 120 nextjs');
  });

  it('NFR-MNT-02: step 4f tags only a candidate whose CI jobs finished within their limits', () => {
    expect(flat(s85())).toContain('the `verify` job within 15 minutes and the `test-e2e` job within 30 minutes');
  });

  it('NFR-REL-07: the v0.6.0 rollback page states the rule before and after the first real v1 record', () => {
    const t = flat(s95());
    expect(t).toContain('Before the first real v1 record');
    expect(t).toContain('After the first real v1 record: fix forward with v0.6.x');
    expect(t).toContain('cannot create or save assessments, accept invitations or delete an account');
    expect(fenced(s95()).map((l) => l.trim())).toContain(
      `$C exec -T postgres psql -U "$PGU" -d makrai -Atc 'select makrai_clear_consent_ip_addresses()'`,
    );
    expect(t).toMatch(/9\.2/);
    expect(t).toMatch(/9\.3/);
    // What makes a record real: the organisation, not a guess.
    expect(t).toContain('A real v1 record is any record in an organisation other than the synthetic one; the hourly journey and the step 13 smoke test are in the synthetic organisation');
    // After step 11 nothing is paused any more: both paths say to pause the journey again, with step 6's lines.
    const again = 'pause (it|the journey) again with the lines of 8\\.5 step 6 \\(they save the current crontab, because step 11 removed the saved copy\\) and pause the `makrai-synthetic` check';
    expect(t.match(new RegExp(again, 'g')), 'both the application rollback and the restore say it').toHaveLength(2);
    expect(t).not.toMatch(/leave both paused/);
    // A pause is written down (a paused dead-man check never alerts), and it comes back.
    expect(t.match(/and write down that it is paused/g), 'both pause sentences say to write it down').toHaveLength(2);
    // The way-back block sits under the 'After returning to v0.6.x' lead-in, not before it.
    const afterReturn = s95().slice(s95().indexOf('**After returning to v0.6.x.**'));
    expect(afterReturn.startsWith('**After returning to v0.6.x.**'), 'the lead-in exists').toBe(true);
    const code95 = fenced(afterReturn).map((l) => l.trim());
    const restoreAt = code95.findIndex((l) => l.startsWith('[ -s /root/makrai-stage/crontab.root.v060-pause ] && crontab /root/makrai-stage/crontab.root.v060-pause && rm -f /root/makrai-stage/crontab.root.v060-pause'));
    expect(restoreAt, '9.5 names the restore line that removes both files after the restore').toBeGreaterThan(-1);
    expect(code95[restoreAt + 1], 'the pause count follows it').toBe("crontab -l | grep -c '^#v060-pause '");
    expect(t).toContain('The last line must print `0`; anything else is a stop before you resume anything. Then resume the `makrai-synthetic` check.');
    expect(t).toContain('If 8.5 step 11 has not completed');
    expect(t).toContain('it never ran, or it ran and failed');
    expect(t).toContain('the return deploy is 8.5 again');
    expect(t).toContain('step 7\'s undo has already resumed the old journey, so run step 6\'s lines before the container swap');
    // After a database restore the seal step fails until v0.6.x is back, and 8.2's first line would block the return deploy.
    expect(t).toContain('a restore-test result that failed only in its seal step, read in your own terminal, counts as 8.2\'s line passing for this one deploy; any other failed field is a stop');
    expect(t).toContain('step 14\'s check runs the morning after the return');
    // The reminder job (step 12) is paused and resumed with the journey, and the restore test's seal step is expected to fail.
    expect(t).toContain('If step 12 has run, also pause the reminder job\'s cron line');
    expect(t).toContain('and the `makrai-reminders` check');
    expect(t).toContain('expect the 01:00 restore test\'s seal step to fail against the restored v0.5.0 schema');
    expect(t).toContain('resume the `makrai-reminders` check too');
  });

  // v0.5.0's account deletion removes memberships as makrai_app,
  // then fails on consent_records. 9.5 takes DELETE on memberships from makrai_app before the swap to v0.5.0 and gives it back right
  // after the swap back, so every window in between fails loudly in 0.6.0, never silently in v0.5.0; every restore checks it.
  it('NFR-REL-07: 9.5 revokes DELETE on memberships before the swap to v0.5.0, grants it right after the swap back, and every restore checks it', () => {
    const s = s95();
    const revoke = `$C exec -T postgres psql -U "$PGU" -d makrai -Atc 'REVOKE DELETE ON "memberships" FROM makrai_app'`;
    const grant = `$C exec -T postgres psql -U "$PGU" -d makrai -Atc 'GRANT DELETE ON "memberships" TO makrai_app'`;
    const check = `$C exec -T postgres psql -U "$PGU" -d makrai -c '\\dp memberships'`;
    const rollingBack = s.slice(s.indexOf('**Rolling back the application.**'), s.indexOf('**Restoring the database'));
    const afterSwapBack = s.slice(s.indexOf('**Right after the swap back to v0.6.x'), s.indexOf('**After returning to v0.6.x.**'));
    // The REVOKE runs while v0.6.0 still serves: its fenced line comes before the sentence that runs 9.2's swap.
    const code = fenced(rollingBack).map((l) => l.trim());
    expect(code, 'the REVOKE sits in the application rollback').toContain(revoke);
    expect(rollingBack.indexOf(revoke), 'the REVOKE comes before 9.2').toBeLessThan(rollingBack.indexOf('Then run 9.2'));
    expect(rollingBack.indexOf('Then run 9.2'), 'the rollback then runs 9.2').toBeGreaterThan(-1);
    expect(fenced(s).filter((l) => l.includes('REVOKE')), 'one REVOKE in 9.5').toHaveLength(1);
    // The GRANT and its check come right after the swap back, in the part before 'After returning to v0.6.x.'.
    expect(afterSwapBack.length, 'the part right after the swap back exists').toBeGreaterThan(0);
    const back = fenced(afterSwapBack).map((l) => l.trim());
    expect(back.indexOf(grant), 'the GRANT sits right after the swap back').toBeGreaterThan(-1);
    expect(back.indexOf(check), 'the privilege check follows the GRANT').toBe(back.indexOf(grant) + 1);
    expect(flat(afterSwapBack)).toContain('`makrai_app=rwd/makrai`');
    const t = flat(rollingBack);
    expect(t).toContain('loses every membership and keeps an active account');
    expect(t).toContain('deleting an account, removing a member and leaving an organisation');
    expect(t).toContain('0.6.0 refuses member removal and account deletion with 500 (42501), and removes nothing');
    // After any restore the privilege is checked and, if missing, granted: 9.3 and backup-restore.md.
    expect(flat(section('### 9.3'))).toContain('`makrai_app=rwd/makrai`');
    expect(fenced(section('### 9.3')).map((l) => l.trim())).toContain(check);
    const restore = readFileSync('docs/runbooks/backup-restore.md', 'utf8');
    expect(restore).toContain(`docker exec docker-postgres-1 psql -U "\${POSTGRES_USER}" -d "\${POSTGRES_DB}" -c '\\dp memberships'`);
    expect(flat(restore)).toContain('`makrai_app=rwd/makrai`');
  });
});

describe('deployment.md 8.5: the lines that change the host are the lines that were run here', () => {
  /** Runs a bash script in a scratch directory and asserts it exited 0; the output is never matched, only shown on failure. */
  function bash(script: string, cwd: string): void {
    const env = { PATH: process.env.PATH ?? '', NO_COLOR: '1' } as unknown as NodeJS.ProcessEnv; // Next's types make NODE_ENV required
    const r = spawnSync('bash', ['-c', script], { cwd, env, encoding: 'utf8' });
    expect(r.status, `${r.stderr}${r.error ?? ''}`).toBe(0);
  }

  it('FR-OPS-03 NFR-SEC-14: unset_env removes exactly the named key, nothing else, and keeps the file mode', () => {
    const fn = /^unset_env\(\) \{[\s\S]*?\}\s*$/m.exec(sessionBlock());
    expect(fn, 'the once-per-session block should define unset_env').not.toBeNull();
    const dir = mkdtempSync(join(tmpdir(), 'unset-env-'));
    try {
      const envFile = join(dir, '.env');
      writeFileSync(
        envFile,
        [
          'POSTGRES_USER=makrai',
          'ORG_LIMIT_PER_USER=5',
          'ORG_LIMIT_PER_USER_EXTRA=keep',
          '# ORG_LIMIT_PER_USER=kept comment',
          'SOME_OTHER_SETTING=true',
          'NEXTAUTH_SECRET=a=b=c',
          '',
        ].join('\n'),
      );
      chmodSync(envFile, 0o640);
      // The function names /srv/makrai/app/.env; the scratch copy stands in for it.
      const body = fn![0].split('/srv/makrai/app/.env').join(envFile);
      bash(`${body}\nunset_env ORG_LIMIT_PER_USER && unset_env SOME_OTHER_SETTING && unset_env NOT_THERE`, dir);
      expect(readFileSync(envFile, 'utf8')).toBe(
        ['POSTGRES_USER=makrai', 'ORG_LIMIT_PER_USER_EXTRA=keep', '# ORG_LIMIT_PER_USER=kept comment', 'NEXTAUTH_SECRET=a=b=c', ''].join('\n'),
      );
      expect(statSync(envFile).mode & 0o777).toBe(0o640);
      expect(readdirSync(dir).sort(), 'no .env.new is left behind').toEqual(['.env']);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("FR-OPS-01 NFR-AVL-03: the pause comments out exactly the synthetic journey's cron line, saves and restores only a non-empty crontab, and step 11 restores the saved crontab", () => {
    const code = fenced(s85()).map((l) => l.trim());
    const saved = '/root/makrai-stage/crontab.root.v060-pause';
    const paused = '/root/makrai-stage/crontab.root.v060-paused';
    const check = "crontab -l | grep -c '^#v060-pause '";
    const saveLine = `test -s ${saved} || { crontab -l > ${saved}.tmp && mv ${saved}.tmp ${saved}; }`;
    const restoreLine = `[ -s ${saved} ] && crontab ${saved}`;
    const pause = code.find((l) => l.startsWith('sed ') && l.includes('#v060-pause'));
    expect(pause, 'step 6 should pause the journey with a sed over the saved crontab').toBeDefined();
    // Step 6 saves root's crontab atomically and only when no non-empty copy exists, writes the paused crontab to a
    // file, and installs that file only when it holds exactly one commented line: an empty sed result never reaches `crontab`.
    expect(code).toContain(saveLine);
    expect(pause).toMatch(new RegExp(`${saved} > ${paused}$`));
    expect(code).toContain(`[ "$(grep -c '^#v060-pause ' ${paused})" = 1 ] && crontab ${paused}`);
    expect(code.filter((l) => /\| crontab -\s*$/.test(l)), 'no pipeline into `crontab -`').toEqual([]);
    expect(code).toContain(check);
    // Every line that installs the saved crontab runs only if the saved file is not empty, and a removal follows only a restore.
    const installs = code.filter((l) => new RegExp(`(^|&& |; )crontab ${saved}( |$)`).test(l));
    expect(installs.length, 'step 7 and step 11 restore the saved crontab').toBeGreaterThanOrEqual(2);
    expect(installs.filter((l) => !l.startsWith(`[ -s ${saved} ] && crontab ${saved}`))).toEqual([]);
    expect(code.filter((l) => l.includes(`rm -f ${saved}`) && l.includes(`crontab ${saved}`) && !l.includes(`crontab ${saved} && rm -f`))).toEqual([]);
    // Step 11 restores the exact saved crontab before the install chain, and removes both files after it.
    const step11 = fenced(s85().split(/^\*\*Step 11\.\*\*/m)[1].split(/^\*\*Step 11a\./m)[0]).map((l) => l.trim());
    expect(step11.indexOf(restoreLine), 'step 11 restores the saved crontab').toBeGreaterThan(-1);
    expect(step11.indexOf(`rm -f ${saved}`), 'step 11 removes the saved copy after the restore').toBeGreaterThan(step11.indexOf(restoreLine));
    expect(step11).toContain(`rm -f ${paused}`);
    expect(flat(s85())).toContain('Run the restore and the install chain together, outside the minutes :05 to :12');
    expect(flat(s85())).toContain('If the install or the hand run fails, pause the journey again with the lines of step 6 (the saved copy is still there), leave the check paused, and write down that it is paused');
    // The crontab line v0.5.0 shipped (step 6 runs on the previous release's live crontab, not on this release's file);
    // the sed must change that one line and no other.
    const v050 = [
      'MAILTO=""',
      '5 * * * * /usr/local/sbin/makrai-auditlog-ship.sh >> /var/log/makrai/auditlog-ship.log 2>&1',
      '7 * * * * /usr/local/sbin/makrai-synthetic.sh --ping >> /var/log/makrai/synthetic.log 2>&1',
      '0 2 * * * /usr/local/sbin/makrai-auditlog-reconcile.sh >> /var/log/makrai/auditlog-reconcile.log 2>&1',
      '30 2 * * * /usr/local/sbin/makrai-email-scan.sh --since -26h --ping >> /var/log/makrai/email-scan.log 2>&1',
      '',
    ].join('\n');
    const dir = mkdtempSync(join(tmpdir(), 'pause-'));
    const inDir = (l: string): string => l.split('/root/makrai-stage').join(dir);
    try {
      // Step 11's failure branch re-pauses from the saved v0.5.0 copy, which is right only while this release's root crontab
      // has the same lines as v0.5.0's. A new root line must come with 'remove the saved copy first, or re-save' in that branch.
      // 8.5 installs from the v0.6.0 checkout, so a root line added to ops/host/crontab.root later cannot change this
      // procedure. What can break it is the synthetic line the sed targets moving, or one of v0.5.0's lines going away:
      // step 11's failure branch re-pauses from the saved v0.5.0 copy, which still has to be a subset of the current file.
      const currentLines = readFileSync('ops/host/crontab.root', 'utf8').split('\n');
      const syntheticLines = (lines: string[]): string[] => lines.filter((l) => l.includes('makrai-synthetic.sh'));
      expect(
        syntheticLines(currentLines),
        'the synthetic journey line in ops/host/crontab.root is no longer byte-identical to v0.5.0\'s: the step 6 sed and step 11\'s failure branch are written against that line',
      ).toEqual(syntheticLines(v050.split('\n')));
      expect(
        v050.split('\n').filter((l) => l !== '' && !currentLines.includes(l)),
        'a line of v0.5.0\'s root crontab is missing from ops/host/crontab.root: step 11\'s failure branch restores that saved copy, so update it (remove the saved copy first, or re-save) and this fixture',
      ).toEqual([]);
      // Step 6 runs on v0.5.0's live crontab, and 9.5 runs the same lines on the crontab that step 11's install chain put
      // in place, which is this release's ops/host/crontab.root: the sed must change one line in each, so a move of the
      // 7-past line turns this red.
      for (const [label, source] of [['v0.5.0', v050], ['this release', readFileSync('ops/host/crontab.root', 'utf8')]] as const) {
        writeFileSync(join(dir, 'crontab.root.v060-pause'), source);
        bash(inDir(pause!), dir);
        const before = source.split('\n');
        const after = readFileSync(join(dir, 'crontab.root.v060-paused'), 'utf8').split('\n');
        expect(after, `${label}: same number of lines`).toHaveLength(before.length);
        const changed = before.map((l, i) => [l, after[i]]).filter(([a, b]) => a !== b);
        expect(changed, `${label}: exactly one line changed`).toHaveLength(1);
        expect(changed[0][0], label).toMatch(/^7 \* \* \* \* \/usr\/local\/sbin\/makrai-synthetic\.sh --ping /);
        expect(changed[0][1], label).toBe(`#v060-pause ${changed[0][0]}`);
        expect(after.filter((l) => l.startsWith('#v060-pause ')), label).toHaveLength(1);
        rmSync(join(dir, 'crontab.root.v060-paused'));
      }
      writeFileSync(join(dir, 'crontab.root.v060-pause'), v050);
      // The save line, run with a crontab that works: the saved file equals the live crontab and no temporary file is left.
      rmSync(join(dir, 'crontab.root.v060-pause'));
      writeFileSync(join(dir, 'live.cron'), v050);
      bash(`crontab() { cat live.cron; }\n${inDir(saveLine)}`, dir);
      expect(readFileSync(join(dir, 'crontab.root.v060-pause'), 'utf8')).toBe(v050);
      expect(readdirSync(dir).filter((f) => f.endsWith('.tmp'))).toEqual([]);
      // The save line, run with a `crontab -l` that fails: no saved file is left to be restored from later.
      rmSync(join(dir, 'crontab.root.v060-pause'));
      const failing = spawnSync('bash', ['-c', `crontab() { return 1; }\n${inDir(saveLine)}`], { cwd: dir });
      expect(failing.error).toBeUndefined();
      expect(failing.status, 'a failed save reports failure').toBe(1);
      expect(readdirSync(dir).filter((f) => f === 'crontab.root.v060-pause'), 'no saved file after a failed save').toEqual([]);
      // And when the saved file is empty or missing, the guarded restore installs nothing.
      writeFileSync(join(dir, 'crontab.root.v060-pause'), '');
      const restoreRun = spawnSync('bash', ['-c', `crontab() { echo INSTALLED > installed; }\n${inDir(restoreLine)}`], { cwd: dir });
      expect(restoreRun.error).toBeUndefined();
      expect(restoreRun.status, 'the restore guard refuses an empty saved file').toBe(1);
      expect(readdirSync(dir).includes('installed'), 'nothing was installed').toBe(false);
      // Nor does the install guard accept an empty paused crontab.
      rmSync(join(dir, 'crontab.root.v060-pause'), { force: true });
      rmSync(join(dir, 'crontab.root.v060-paused'), { force: true });
      const guard = spawnSync('bash', ['-c', `${inDir(pause!)}; [ "$(grep -c '^#v060-pause ' ${join(dir, 'crontab.root.v060-paused')})" = 1 ]`], { cwd: dir });
      expect(guard.error).toBeUndefined();
      expect(guard.status, 'the install guard refuses an empty paused crontab').toBe(1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('deployment.md 12.2 and ops/host/README.md: no agent connects to the production host', () => {
  it('NFR-SEC-17 NFR-PRIV-05: no runbook step lets an agent connect to the production host', () => {
    const all = md();
    expect(all).not.toContain('makrai-window.sock');
    expect(all).not.toMatch(/ControlMaster=yes/);
    expect(flat(all)).not.toMatch(/An (AI )?agent reaches the server/);
    expect(flat(all)).not.toMatch(/the agent can run it in a window/);
    const s122 = flat(section('### 12.2'));
    expect(s122).toContain('No agent connects to the production host, from v0.6.0 on (NFR-SEC-17)');
    expect(s122).toContain('the owner runs the access baseline below in their own session');
    // The record is host output: it lives where no agent reads it.
    expect(s122).toContain('kept outside any directory an AI session reads, never under `records/`');
    for (const v of ['MAKRAI_TEST_SEAMS', 'MAKRAI_CONTENT_ROOT', 'MAKRAI_TEST_IDLE_SECONDS']) expect(all).not.toContain(v);
    const rules = readFileSync(HOST_README, 'utf8').split('\n## Rules\n')[1];
    expect(flat(rules)).toContain('From v0.6.0 no agent connects to the host (deployment.md 12.2, NFR-SEC-17)');
    // The owner states only their own decision; not a number, and not whether a count is zero.
    expect(flat(all)).toContain('The owner runs the count outside any AI session and tells the release team only their own decision');
    expect(flat(all)).toContain('never a number or whether it is zero');
    expect(flat(all)).not.toContain('reports only whether it is zero');
  });

  it('NFR-SEC-17 NFR-PRIV-05: the host README makes the rotation the owner\'s alone, the hashes the owner\'s, and 8.5 cites headings that exist', () => {
    const readme = readFileSync(HOST_README, 'utf8');
    const rules = readme.split('\n## Rules\n')[1];
    // The Rules intro lists the test that checks the first rule.
    expect(rules.split('\n- ')[0]).toContain('__tests__/lint/runbook-v060.test.ts');
    // The banner at the top of the rotation section: not to be run until rewritten; the reads and the record are the owner's.
    const at = readme.indexOf('\n## Rotating the production secrets (Task 24)\n');
    expect(at, 'the rotation section exists').toBeGreaterThan(-1);
    const banner = flat(readme.slice(at, readme.indexOf('`makrai-rotate-secrets.sh` rotates', at)).replace(/^> ?/gm, ''));
    expect(banner).toContain('the rotation itself, from "Before the day" on, is not to be run until it is rewritten for the owner alone');
    // The install of the script is not under the ban: 8.5 step 11a runs it on deploy evening.
    expect(banner).toContain('"Installing it", which deployment.md 8.5 step 11a runs, is not affected');
    expect(banner).toContain('they are the owner\'s: the owner runs the reads');
    expect(banner).toContain('gives nothing a command printed to an AI session');
    expect(banner).toContain('The owner also writes the rotation record');
    // The rule: the owner computes the sha256 values on their own clone; an agent's value is a cross-check; "Report to the agent" too.
    const rule = flat(rules.split('\n- ')[1]);
    expect(rule).toContain('From v0.6.0 no agent connects to the host (deployment.md 12.2, NFR-SEC-17)');
    expect(rule).toContain('are computed by the owner, on their own clone of the repository, with the one line `git show <commit>:<path> | sha256sum`');
    expect(rule).toContain('a value an agent offers is a cross-check only');
    expect(rule).toContain('"tell the agent" or "Report to the agent"');
    // The synthetic install that 8.5 step 11 runs says to "report" and "show" output; wherever the README says it, it stays with the owner.
    expect(rule).toContain('Wherever this file says to report, show or hand over what a host command printed, the owner notes it and it stays with the owner.');
    // Every README heading that 8.5 sends the owner to is a heading line (or a bold lead-in) in that file, inside the
    // section 8.5 names it under, so a rename of one turns this red. "Installing it" also exists under another heading, so it
    // is looked for only inside the secret-rotation section.
    const cited: Array<{ name: string; parent: string | null }> = [
      { name: 'Hourly synthetic journey (Task 20b)', parent: null },
      { name: 'The check', parent: 'Hourly synthetic journey (Task 20b)' },
      { name: 'Installing from the checkout', parent: 'Install map' },
      { name: 'Rotating the production secrets (Task 24)', parent: null },
      { name: 'Installing it', parent: 'Rotating the production secrets (Task 24)' },
    ];
    const lines = readme.split('\n');
    const esc = (v: string): string => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    for (const { name, parent } of cited) {
      expect(flat(s85()), `8.5 cites "${name}"`).toContain(`"${name}"`);
      let span = lines;
      if (parent) {
        const from = lines.findIndex((l) => new RegExp(`^## ${esc(parent)}$`).test(l));
        expect(from, `ops/host/README.md has the section "${parent}" that holds "${name}"`).toBeGreaterThan(-1);
        const to = lines.findIndex((l, i) => i > from && l.startsWith('## '));
        span = lines.slice(from + 1, to === -1 ? undefined : to);
      }
      const isHeading = span.some((l) => new RegExp(`^${parent ? '#{3,4}' : '##'} ${esc(name)}$`).test(l) || new RegExp(`^\\*\\*${esc(name)}\\.?\\*\\*`).test(l));
      expect(isHeading, `ops/host/README.md has "${name}"${parent ? ` inside "${parent}"` : ' as a section'}`).toBe(true);
    }
  });

  it('NFR-SEC-17: the whole runbook gives an agent no shell, window, socket or step of its own', () => {
    // The property is "no step lets an agent connect", and the test above names three strings that
    // carried it. This one reads the other shape it could come back in: a sentence that hands a
    // step to an agent. Words that name the agent as a refused party are allowed (12.2 says so);
    // the sentences that follow are not.
    const prose = flat(md());
    for (const re of [
      /\b(the|an) (AI )?agent'?s? (runs|sends|holds|checks|re-runs|starts|compares|stops|reaches|connects|rides)\b/i,
      /agent'?s? `?\$SSH/i,
      /riding the owner's window/i,
    ]) {
      expect(prose.match(re), String(re)).toBeNull();
    }
  });
});

describe('deployment.md 12.6: erasure on a controller\'s written instruction', () => {
  it('FR-EVD-05: a request that comes from the person goes to the organisation the same day, and the owner is told to tell whoever received the text', () => {
    const s = section('### 12.6').replace(/\s+/g, ' ');
    expect(s).toContain('privacy@makrai.org');
    expect(s).toMatch(/pass it on to that organisation's owners the same day/i);
    // The person's own account, an invitation's address and the name of an organisation are MAK-AI's to answer (notice 9.3 to 9.5).
    expect(s).toMatch(/account name or email address, their address in an invitation, or the name of an organisation is MAK-AI's to answer/);
    expect(s).toMatch(/Answer it, and do not use the steps below/);
    expect(s.indexOf("is MAK-AI's to answer")).toBeLessThan(s.indexOf('That is not an instruction'));
    // The request is passed on before the steps that need the instruction begin.
    expect(s.indexOf('the same day')).toBeLessThan(s.indexOf('**Before.**'));
    expect(s).toMatch(/Copies that people downloaded or passed on\. Ask the owner to tell everyone who received one/);
  });

  it('FR-EVD-05 FR-REV-08 NFR-SEC-17: 12.6 runs each erasure procedure as the owner, outside any AI session, then VACUUM', () => {
    const s = section('### 12.6');
    const t = flat(s);
    const code = fenced(s).map((l) => l.trim());
    expect(t).toContain("Run only on the controller's written instruction, in the owner's own session (12.1), in a terminal outside any AI session");
    const psql = '$C exec -T postgres psql -U "$PGU" -d makrai';
    // The instruction reference and the erasure code are read once, at prompts, and reach psql as variables.
    const readRef = "read -r -p 'Instruction reference: ' REF";
    const readCode = "read -r -p 'Erasure code: ' CODE";
    const callHead = `${psql} -At -v ON_ERROR_STOP=1 -v "ref=$REF" -v "code=$CODE" <<'SQL'`;
    const countHead = `${psql} -At -v ON_ERROR_STOP=1 -v "ref=$REF" <<'SQL'`;
    const calls = [
      `select erase_evidence_bytes('<org id>', '<evidence id>', :'code', :'ref');`,
      `select erase_text_field('<org id>', '<table>', '<row id>', '<field>', :'code', :'ref');`,
      `select erase_typed_field('<org id>', '<document id>', '<field id>', :'code', :'ref');`,
    ];
    const vacuums = [
      `${psql} -Atc 'vacuum evidence_blobs, issued_documents'`,
      `${psql} -Atc 'vacuum <table>, issued_documents'`,
      `${psql} -Atc 'vacuum issued_documents, document_draft_fields'`,
    ];
    const vacuumAll = `${psql} -Atc 'vacuum'`;
    const countSql = `select count(*) from tombstones where "instructionReference" = :'ref';`;
    expect(code.indexOf(readRef), 'the reference is read once').toBeGreaterThan(-1);
    expect(code.indexOf(readCode), 'the code is read once').toBeGreaterThan(code.indexOf(readRef));
    calls.forEach((c, i) => {
      const at = code.indexOf(c);
      expect(at, c).toBeGreaterThan(code.indexOf(readCode));
      expect(code[at - 1], `${c}: its psql line`).toBe(callHead);
      expect(code[at + 1], `${c}: the heredoc ends`).toBe('SQL');
      expect(code.indexOf(vacuums[i]), vacuums[i]).toBeGreaterThan(at);
    });
    // After the last call, one database-wide VACUUM, so the old request digests in dead rows go too.
    expect(code.indexOf(vacuumAll), 'a database-wide VACUUM after the last call').toBeGreaterThan(code.indexOf(vacuums[2]));
    const countAt = code.indexOf(countSql);
    expect(countAt).toBeGreaterThan(-1);
    expect(code[countAt - 1]).toBe(countHead);
    expect(code[countAt + 1]).toBe('SQL');
    // No placeholder for the code or the reference is left in a call: they come from the prompts.
    expect(code.filter((l) => l.includes('<erasure code>') || l.includes('<instruction reference>'))).toEqual([]);
    // The lists for all versions print ids, numbers and field names. Every line that reads anything is named here, so
    // a step that prints a record field cannot be added without this list changing.
    const reads = code.filter((l) => /\bselect\b/i.test(l) && !/^select (erase_|count\(\*\) from tombstones)/i.test(l));
    const scope = (a: string) => `where ${a}."orgId" = :'org' and ${a}."findingId" = :'finding'`;
    expect(reads).toEqual([
      'select v."versionNumber", v."id" from decision_versions v',
      `select v."versionNumber", v."id", erase_text_field(v."orgId", 'decision_versions', v."id", :'field', :'code', :'ref') from decision_versions v`,
      'select d."kind", d."id" from item_decisions d',
      'select x.tbl, k.field, x.record, x.n, x.id',
      `select 'findings' as tbl, f."id" as id, f."id" as record, 1 as n, to_jsonb(f) as j from findings f where f."orgId" = :'org' and f."id" = :'finding'`,
      `union all select 'finding_events', e."id", e."findingId", e."findingSeq", to_jsonb(e) from finding_events e ${scope('e')}`,
      `union all select 'mitigation_versions', m."id", m."mitigationId", m."versionNumber", to_jsonb(m) from mitigation_versions m ${scope('m')}`,
      `union all select 'accepted_risks', a."id", a."findingId", a."findingSeq", to_jsonb(a) from accepted_risks a ${scope('a')}`,
      `union all select 'item_decisions', d."id", coalesce(d."findingId", d."id"), d."number", to_jsonb(d) from item_decisions d where d."orgId" = :'org' and (d."findingId" = :'finding' or exists (select 1 from finding_lines l where l."orgId" = d."orgId" and l."areaFindingId" = :'finding' and (l."id" = d."itemId" or (d."itemId" is null and d."findingId" is null and l."projectId" = d."projectId" and l."questionId" = d."questionId"))))`,
      `select v."id", erase_text_field(v."orgId", :'table', v."id", :'field', :'code', :'ref') from :"table" v`,
      `select x.tbl, k.field, to_char(x.made at time zone 'UTC', 'YYYY-MM-DD HH24:MI') as made, x.id from (`,
      `select 'evidence' as tbl, e."id" as id, e."uploadedAt" as made, jsonb_build_object('fileName', e."filename", 'url', e."url", 'label', e."label") as j from evidence e where e."orgId" = :'org' and (e."projectId" = :'project' or e."assessmentId" in (select a."id" from assessments a where a."orgId" = :'org' and a."projectId" = :'project'))`,
      `union all select 'stage_reviews', r."id", r."openedAt", jsonb_build_object('preparedFor', r."preparedFor") from stage_reviews r where r."orgId" = :'org' and r."projectId" = :'project'`,
      `docker compose --env-file ../.env -f docker-compose.prod.yml exec -T postgres psql -U "$(sed -n 's/^POSTGRES_USER=//p' ../.env)" -d makrai -v ON_ERROR_STOP=1 -c ${LIST_COPY} < /dev/null`,
    ]);
    const ofOneAnswer = `where v."orgId" = :'org' and v."projectId" = :'project' and v."questionId" = :'question' and to_jsonb(v) ->> :'field' <> ''`;
    expect(code.filter((l) => l.startsWith('where v."orgId" = :\'org\' and v.'))).toEqual([ofOneAnswer, ofOneAnswer]);
    const answer = `${psql} -At -v ON_ERROR_STOP=1 -v "org=$ORG" -v "project=$PROJECT" -v "question=$QUESTION" -v "field=$FIELD"`;
    const allVersions = [
      `${answer} <<'SQL'`,
      `${answer} -v "ref=$REF" -v "code=$CODE" <<'SQL'`,
      `${psql} -At -v ON_ERROR_STOP=1 -v "org=$ORG" -v "project=$PROJECT" -v "question=$QUESTION" <<'SQL'`,
      `${psql} -At -v ON_ERROR_STOP=1 -v "org=$ORG" -v "finding=$FINDING" <<'SQL'`,
      `${psql} -At -v ON_ERROR_STOP=1 -v "org=$ORG" -v "project=$PROJECT" <<'SQL'`,
      `${psql} -At -v ON_ERROR_STOP=1 -v "org=$ORG" -v "table=$TABLE" -v "field=$FIELD" -v "record=$RECORD" -v "ref=$REF" -v "code=$CODE" <<'SQL'`,
    ];
    // The commands in 12.6 that start with $C are the three calls, their three VACUUM lines, the database-wide one, the
    // count and the four for all versions. runbook-erasures.test.ts runs the SQL of those four and of 4.4b.
    expect(code.filter((l) => l.startsWith('$C')).sort()).toEqual([callHead, callHead, callHead, countHead, ...vacuums, vacuumAll, ...allVersions].sort());
    expect(t).toContain('valid; 1 field erased');
    expect(t).toContain('valid; 1 file erased');
    // The seal check is made by the organisation's owner, who is the controller; the platform owner has no membership.
    expect(t).toContain('"valid; N erased", where N counts every erasure made on that stage review');
    expect(t).toContain("ask the organisation's owner, who is the controller that gave the instruction, to open \"Check this seal\"");
    expect(t).toContain('the platform owner holds no membership');
    expect(t).not.toContain('in the app as the organisation');
    expect(t.replace(/\s+/g, ' ')).toContain('The requirement (NFR-PRIV-07) and the privacy notice say "about 31 days" and "about 43 days"');
  });

  it('FR-REV-08 D-580: the list for a finding covers every free text that erase_text_field erases on it', () => {
    // The newest migration that defines the function is the one in force.
    const sql = readdirSync('prisma/migrations', { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort()
      .map((d) => readFileSync(join('prisma/migrations', d, 'migration.sql'), 'utf8')).filter((text) => /FUNCTION\s+erase_text_field\s*\(/.test(text)).at(-1)!;
    const erasable = [...sql.matchAll(/^\s+\('(\w+)',\s+'(\w+)',\s+'(\w+)',\s+'\w+'\),?$/gm)].map((m) => ({ table: m[1]!, field: m[2]! }));
    expect(erasable).toHaveLength(19);
    // Every text of an answer is offered at the step's prompt.
    const prompt = fenced(section('### 12.6')).find((l) => l.startsWith("read -r -p 'Field, "))!;
    for (const e of erasable.filter((x) => x.table === 'decision_versions')) expect(prompt).toContain(e.field);
    /** The tables and the fields of one list: the statement that begins so, to its end. */
    const listOf = (start: string) => {
      const sql = fenced(section('### 12.6')).join('\n').split(start)[1]!.split(';')[0]!;
      return {
        tables: [...sql.matchAll(/select '(\w+)'(?: as tbl)?,/g)].map((m) => m[1]!).sort(),
        fields: [...sql.match(/unnest\(array\[([^\]]*)\]\)/)![1]!.matchAll(/'(\w+)'/g)].map((m) => m[1]!).sort(),
      };
    };
    const [finding, project] = [listOf('select x.tbl, k.field, x.record, x.n, x.id'), listOf('select x.tbl, k.field, to_char(')];
    expect(finding.tables).toEqual(['accepted_risks', 'finding_events', 'findings', 'item_decisions', 'mitigation_versions']);
    expect(project.tables).toEqual(['evidence', 'stage_reviews']);
    expect([...new Set(erasable.map((e) => e.table))].sort()).toEqual(['decision_versions', ...finding.tables, ...project.tables].sort());
    // The project list builds its own object for each table, so a field must be named there too.
    const built = [...section('### 12.6').matchAll(/select '(\w+)'(?: as tbl)?,[^\n]*?jsonb_build_object\(([^)]*)\)/g)].flatMap(([, table, keys]) => [...keys!.matchAll(/'(\w+)'/g)].map((k) => `${table}.${k[1]!}`));
    expect(built.sort()).toEqual(erasable.filter((e) => project.tables.includes(e.table)).map((e) => `${e.table}.${e.field}`).sort());
    for (const list of [finding, project]) expect([...new Set(erasable.filter((e) => list.tables.includes(e.table)).map((e) => e.field))].sort()).toEqual(list.fields);
  });

  it('D-581: a restore saves the list of erasures before the database is dropped and repeats them before the application starts', () => {
    const t = readFileSync('docs/runbooks/backup-restore.md', 'utf8');
    const at = (h: string) => {
      expect(t.split(h), `one heading ${h}`).toHaveLength(2);
      return t.indexOf(h);
    };
    const order = ['### 4.1a Save the list of erasures', '### 4.2 Drop and recreate the database', '### 4.3 Restore from the backup file',
      '### 4.4 Run database migrations', '### 4.4b Repeat the erasures', '### 4.5 Restart the application'].map(at);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    // Both places read the same columns in the same order, and 4.4b loads them in that order.
    expect(fenced(section('### 12.6')).join('\n')).toContain(LIST_COPY);
    expect(t.slice(order[0], order[1])).toContain(LIST_COPY);
    expect(t.slice(order[0], order[1])).toContain('>> /srv/makrai/erasures-before-restore.csv )'); // a second start keeps the first list
    const repeat = t.slice(order[4], order[5]);
    expect(repeat).toContain('create temp table listed (org text, tbl text, row_id text, field text, code text, ref text, at text);');
    expect(repeat).toContain("substr(w.field, 13)");
    expect('typedFields.'.length + 1).toBe(13);
    for (const f of ['erase_text_field', 'erase_typed_field', 'erase_evidence_bytes']) expect(repeat).toContain(`perform ${f}(`);
    // What the test database cannot show: the load of the file, the two counts the operator compares, the drafts query.
    expect(repeat).toContain("copy listed from stdin with (format csv);\nSQL\nsed -e '$a\\' /srv/makrai/erasures-before-restore.csv\nprintf '\\\\.\\n'\n");
    expect(repeat).toContain('loop\n    total := total + 1;\n    if exists (');
    expect(repeat).toContain('if n = 0 then\n      missing := missing + 1;');
    expect(repeat).toContain(`select "projectId", "documentType" from document_draft_fields where "orgId" = :'org' and "fieldValues" ->> :'field' <> '';`);
    expect(repeat).toContain('psql -q -1 -v ON_ERROR_STOP=1'); // one transaction: a failure repeats nothing
    expect(flat(section('### 9.3'))).toContain('4.1a saves the list of erasures before the database is dropped');
    expect(flat(section('### 9.3'))).toContain('its 4.4b repeats the erasures that BACKUP does not have');
  });

  it('D-582: a restore saves who lost access before the database is dropped and takes it away again before the application starts', () => {
    const t = readFileSync('docs/runbooks/backup-restore.md', 'utf8');
    const order = ['### 4.1b Save the list of access that was taken away', '### 4.2 Drop and recreate the database', '### 4.4b Repeat the erasures',
      '### 4.4c Take away the access that was taken away before', '### 4.5 Restart the application'].map((h) => {
      expect(t.split(h), `one heading ${h}`).toHaveLength(2);
      return t.indexOf(h);
    });
    expect(order).toEqual([...order].sort((a, b) => a - b));
    // runbook-access-after-restore.test.ts runs the commands of both steps; the address and the name are the application's own.
    const identity = readFileSync('lib/data/identity.ts', 'utf8');
    expect(identity).toContain('deleted-${');
    expect(identity).toContain("DELETED_USER_NAME = 'Deleted user'");
    expect(flat(section('### 9.3'))).toContain('Its 4.1b and 4.4c do the same for the accounts, memberships, roles and invitations that ended since BACKUP was taken');
  });

  it('NFR-MNT-06: the check after a restore asks the address that reads the database, not one that answers without it', () => {
    // `/` answers 307 with the database stopped; `/api/health` answers 503 (app/api/health/route.ts).
    const t = readFileSync('docs/runbooks/backup-restore.md', 'utf8');
    const step = t.slice(t.indexOf('### 4.6 Verify the restore'), t.indexOf('## 5. Off-site copy'));
    const asked = fenced(step).filter((l) => l.startsWith('curl'));
    expect(asked).toEqual(['curl -s -o /dev/null -w "%{http_code}\\n" https://makrai.org/api/health']);
    expect(flat(step)).toContain('The first line must be `200`.');
  });

  it('FR-EVD-05 FR-REV-08: the argument names and order of 12.6 equal the functions the migrations define', () => {
    // The three calls are copied by hand into a runbook; the functions are defined in SQL. If a migration
    // changes an argument list, or the erasure code and the instruction reference swap places
    // (the functions accept any non-empty text for both), the owner's copy-paste would be wrong on the
    // night, so the runbook's placeholders are compared, in order, with the migration's parameter names.
    // erase_typed_field is compared once its migration exists.
    const defs = new Map<string, string[]>();
    let mentionsTyped = false;
    // Directories only (migration_lock.toml sits beside them); a directory without migration.sql throws.
    for (const dir of readdirSync('prisma/migrations', { withFileTypes: true }).filter((d) => d.isDirectory())) {
      const sql = readFileSync(join('prisma/migrations', dir.name, 'migration.sql'), 'utf8');
      const code = sql.split('\n').filter((l) => !l.trimStart().startsWith('--')).join('\n');
      if (/erase_typed_field/.test(code)) mentionsTyped = true;
      // Read the definitions from `code`, not `sql`: a commented-out old CREATE FUNCTION must not replace a live signature.
      for (const m of code.matchAll(/CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+(?:public\.)?"?(erase_\w+)"?\s*\(([^)]*)\)/gi)) {
        defs.set(m[1], m[2].split(',').map((p) => p.trim().split(/\s+/)[0]));
      }
    }
    expect(defs.get('erase_evidence_bytes')).toEqual(['org_id', 'evidence_id', 'erasure_code', 'instruction_reference']);
    expect(defs.get('erase_text_field')).toEqual(['org_id', 'target_table', 'target_id', 'field', 'erasure_code', 'instruction_reference']);
    // A migration that uses erase_typed_field without a definition this test can read must not pass silently.
    if (mentionsTyped) expect(defs.has('erase_typed_field'), 'a migration names erase_typed_field but no definition was read').toBe(true);
    const code = fenced(section('### 12.6')).map((l) => l.trim());
    // A placeholder of the call names its parameter; the code and the reference are the psql variables of 12.6.
    const paramOf = (placeholder: string): string =>
      ({ table: 'target_table', 'row id': 'target_id', ":'code'": 'erasure_code', ":'ref'": 'instruction_reference' })[placeholder] ?? placeholder.replace(/ /g, '_');
    for (const [name, params] of defs) {
      const call = code.find((l) => l.includes(`select ${name}(`));
      expect(call, `12.6 calls ${name}`).toBeDefined();
      const args = /\(([^)]*)\)/.exec(call!.slice(call!.indexOf(`${name}(`)));
      const placeholders = args![1].split(',').map((a) => a.trim().replace(/^'<|>'$/g, ''));
      expect(placeholders.map(paramOf), `${name}: arguments in 12.6`).toEqual(params);
    }
  });
});

describe('docs/adr: the ten accepted section 9.7 decisions', () => {
  it('NFR-MNT-06: one accepted ADR per accepted section 9.7 candidate, each indexed', () => {
    const map: Record<string, string> = {
      '0011': 'C1',
      '0012': 'C2',
      '0013': 'C3',
      '0014': 'C5',
      '0015': 'C6',
      '0016': 'C7',
      '0017': 'C8',
      '0018': 'C9',
      '0019': 'C10',
      '0020': 'C11',
    };
    const files = readdirSync('docs/adr').filter((f) => /^00(1[1-9]|20)-/.test(f));
    expect(files.map((f) => f.slice(0, 4)).sort()).toEqual(Object.keys(map));
    const index = readFileSync('docs/adr/README.md', 'utf8');
    for (const f of files) {
      const t = readFileSync(`docs/adr/${f}`, 'utf8');
      expect(t, f).toMatch(/\*\*Status:\*\* Accepted/);
      for (const h of ['## Context', '## Decision', '## Consequences', '## Alternatives rejected', '## References']) expect(t, `${f} ${h}`).toContain(h);
      expect(t, f).toContain(`SRS 9.7 ADR-${map[f.slice(0, 4)]}`);
      expect(index, f).toContain(`[${f.slice(0, 4)}](${f})`);
    }
    expect(readdirSync('docs/adr').some((f) => /ADR-C4|public-verification/.test(f))).toBe(false);
  });

  it('NFR-MNT-06 NFR-SEC-17: ADR-0021 records no AI access to production, ADR-0010 and the index say it is superseded in part, ADR-0012 notes the operator exception', () => {
    const adr = readFileSync('docs/adr/0021-no-agent-access-to-production.md', 'utf8');
    expect(adr).toMatch(/\*\*Status:\*\* Accepted/);
    for (const h of ['## Context', '## Decision', '## Consequences', '## Alternatives rejected', '## References']) expect(adr, h).toContain(h);
    expect(adr).toContain('**Supersedes in part:** ADR-0010');
    expect(flat(adr)).toContain('From v0.6.0 no AI session reaches the production host or its data');
    expect(flat(adr)).toContain('NFR-SEC-17');
    const index = readFileSync('docs/adr/README.md', 'utf8');
    expect(index).toContain('[0021](0021-no-agent-access-to-production.md)');
    expect(index.split('\n').find((l) => l.includes('[0010]')), 'the index row of ADR-0010').toContain('Superseded in part by ADR-0021');
    expect(readFileSync('docs/adr/0010-break-glass-and-integrity-log.md', 'utf8').split('\n').find((l) => l.startsWith('**Status:**'))).toContain('Superseded in part by ADR-0021');
    // ADR-0012 states "refuse UPDATE, DELETE and TRUNCATE for every role" as section 9.7 does; the operator exception is noted.
    expect(flat(readFileSync('docs/adr/0012-append-only-version-tables.md', 'utf8'))).toContain(
      'One exception, set by SRS 5.6 and 9.5 step 6: the operator functions owned by makrai_operator_fn may null erased text, salts and file bytes and set requestDigest to erased; they delete no version row.',
    );
  });
});
