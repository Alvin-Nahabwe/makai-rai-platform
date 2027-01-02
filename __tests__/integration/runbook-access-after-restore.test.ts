import { spawnSync } from 'node:child_process';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { OrgRole, User } from '@prisma/client';
import { extractCommandBlocks } from '../../scripts/runbook-commands.mjs';
import { resetDb, testDb } from '../helpers/db';
import { captureLogs, scanLines } from '../helpers/logCapture';
import { buildOrg, buildPlatformAdmin, type FixtureAccount, type OrgFixture } from '../helpers/recordFixture';
import { stubAcceptanceRows } from '../helpers/legalStub';
import { callRoute, sessionAs } from '../helpers/routeDriver';
import { authorizeCredentials } from '../../lib/auth/credentials';
import { hashInvitationToken } from '../../lib/data/invitationToken';
import { DELETED_USER_NAME } from '../../lib/data/identity';
import { invitationByToken } from '../../lib/data/preauth';

vi.mock('next/server', async (real) => ({ ...(await real<object>()), after: () => {} })); // no notice email
vi.mock('next/headers', () => ({ cookies: async () => ({ set: () => {} }) }));
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

/**
 * backup-restore.md 4.1b saves who lost access, and 4.4c takes it away again after a restore. The commands
 * are read out of the runbook and run by bash, with the real psql in the slot's container; the only changes are the
 * directory /srv/makrai and the container's name, and `journalctl` prints the lines the application logged in the test.
 *
 * The application takes the access away through its own routes; what it leaves is what the repeat must leave. A restore is
 * played by putting back the users, memberships and invitations of before. The events stay, because they take no delete;
 * no command of 4.4c reads them.
 */

const CONTAINER = process.env.E2E_DB_CONTAINER;
const RESTORE = readFileSync('docs/runbooks/backup-restore.md', 'utf8');
const REASON = 'Repeated after a backup was restored';
/** A line of lib/http/supportReference.ts: an event with `at` and no `timestamp`. */
const FAILED_REQUEST = '{"event":"REQUEST_FAILED","at":"2026-12-25T00:00:01.000Z"}';
/** The command block under `heading` that holds `marker`. */
function command(heading: string, marker: string): string {
  const from = RESTORE.indexOf(`\n### ${heading} `);
  expect(from, `a section ${heading}`).toBeGreaterThan(-1);
  const section = RESTORE.slice(from, RESTORE.indexOf('\n### ', from + 1));
  const found = extractCommandBlocks(section, 'section').filter((b) => b.text.includes(marker));
  expect(found, `one command of ${heading} with ${marker}`).toHaveLength(1);
  return found[0]!.text;
}

let dir: string;
const list = () => path.join(dir, 'access-before-restore.csv');
function run(text: string, input = ''): { status: number | null; out: string; err: string } {
  if (!CONTAINER) throw new Error('runbook-access-after-restore: E2E_DB_CONTAINER is not set, so psql has no database to reach');
  const r = spawnSync('bash', ['-c', text.replaceAll('/srv/makrai', dir)], {
    encoding: 'utf8', input, timeout: 100_000,
    env: { NODE_ENV: 'test', PATH: `${dir}/bin:/usr/local/bin:/usr/bin:/bin`, HOME: dir, E2E_DB_CONTAINER: CONTAINER },
  });
  return { status: r.status, out: r.stdout, err: r.stderr };
}
const ok = (r: ReturnType<typeof run>) => { expect(r.status, r.err).toBe(0); return r.out; };
const save = () => ok(run(command('4.1b', 'from organisation_events e')));
const repeat = () => ok(run(command('4.4c', 'create temp table listed')));
/** The list made from the log: the first command asks for the time, the second reads the journal. */
const saveFromLog = () => run(`${command('4.1b', 'read -r -p')}\n${command('4.1b', 'journalctl')}`, '2026-12-25 00:00\n');
const lines = () => readFileSync(list(), 'utf8').trim().split('\n').slice(1).sort();

let admin: FixtureAccount;
let fx: OrgFixture;
let other: OrgFixture;
const id = (role: OrgRole, of = fx) => of.members[role].userId;
const body = (more: object = {}) => ({ requestId: randomUUID(), ...more });
const MEMBER = 'app/api/v1/orgs/[slug]/members/[userId]/route.ts';
async function as(actor: string, file: string, method: 'POST' | 'DELETE' | 'PATCH', a: { params?: Record<string, string>; body: unknown }, of = fx) {
  sessionAs(actor);
  const r = await callRoute(file, method, { slug: of.org.slug, ...a });
  expect(r.status, `${method} ${file}`).toBeLessThan(400);
  expect(r.headers.get('location') ?? '').not.toMatch(/error=|\/login/);
}
const deleteOwnAccount = (m: FixtureAccount) => as(m.userId, 'app/api/users/me/route.ts', 'DELETE', { body: { password: m.password, phrase: 'DELETE MY ACCOUNT' } });
const remove = (by: OrgRole, who: string, of = fx) => as(id(by, of), MEMBER, 'DELETE', { params: { userId: who }, body: body() }, of);
const setRole = (by: OrgRole, who: string, role: OrgRole) => as(id(by), MEMBER, 'PATCH', { params: { userId: who }, body: body({ role }) });
const leave = (who: string, of = fx) => as(who, 'app/api/v1/orgs/[slug]/members/leave/route.ts', 'POST', { body: body() }, of);
async function setActive(who: string, active: boolean) {
  await as(admin.userId, 'app/api/admin/users/[id]/role/route.ts', 'POST', { params: { id: who }, body: new URLSearchParams({ active: String(active), requestId: randomUUID(), requestReference: 'REQ-1' }) });
  expect((await testDb.user.findUniqueOrThrow({ where: { id: who } })).isActive).toBe(active);
}
async function invite(email: string, role: OrgRole = 'admin', of = fx): Promise<{ id: string; token: string }> {
  const token = randomBytes(32).toString('hex');
  const row = await testDb.invitation.create({ data: { orgId: of.org.id, email, role, tokenHash: hashInvitationToken(token), invitedById: id('owner', of), expiresAt: new Date(Date.now() + 6 * 86_400_000) } });
  return { id: row.id, token };
}
const accept = (who: string, token: string) => as(who, 'app/api/v1/invitations/[token]/route.ts', 'POST', { params: { token }, body: body() });
async function person(label: string, of = fx, role: OrgRole = 'viewer'): Promise<FixtureAccount> {
  const { passwordHash } = await testDb.user.findUniqueOrThrow({ where: { id: id('viewer') } });
  const email = `${label}-${randomUUID().slice(0, 8)}@fixture.test`;
  const u = await testDb.user.create({ data: { email, name: `Fixture ${label}`, passwordHash } });
  await testDb.consentRecord.createMany({ data: stubAcceptanceRows(u.id) });
  await testDb.membership.create({ data: { orgId: of.org.id, userId: u.id, role } });
  return { userId: u.id, email, name: u.name, password: fx.members.viewer.password };
}

/** Who can do what: everything a restore gives back and the repeat must take away, without times. */
async function access() {
  const users = await testDb.user.findMany({ orderBy: { id: 'asc' }, select: { id: true, email: true, name: true, isActive: true, role: true } });
  const memberships = await testDb.membership.findMany({ orderBy: [{ orgId: 'asc' }, { userId: 'asc' }], select: { orgId: true, userId: true, role: true, status: true } });
  const open = await testDb.invitation.findMany({ where: { status: 'pending' }, orderBy: { id: 'asc' }, select: { id: true } });
  return { users, memberships, open };
}
type Backup = { users: User[]; memberships: Awaited<ReturnType<typeof testDb.membership.findMany>>; pending: string[] };
const backup = async (): Promise<Backup> => ({ users: await testDb.user.findMany(), memberships: await testDb.membership.findMany(),
  pending: (await testDb.invitation.findMany({ where: { status: 'pending' } })).map((i) => i.id) });
async function restore(b: Backup): Promise<void> {
  await testDb.membership.deleteMany();
  await testDb.user.updateMany({ data: { role: 'assessor' } }); // the database allows one platform administrator at a time
  for (const u of b.users) await testDb.user.update({ where: { id: u.id }, data: u });
  await testDb.membership.createMany({ data: b.memberships });
  await testDb.invitation.updateMany({ where: { id: { in: b.pending } }, data: { status: 'pending', acceptedAt: null } });
}
const fingerprint = (passwordHash: string) => createHash('sha256').update(passwordHash).digest('hex');
/** The list's lines about passwords: one for each account of the old database, a blocked one included. */
const passwordLines = async () => (await testDb.user.findMany()).map((u) => `password,"",${u.id},${fingerprint(u.passwordHash)}`);
const NEW_PASSWORD = 'Quiet-Harbour-71';
const changePassword = (m: FixtureAccount) => as(m.userId, 'app/api/users/me/password/route.ts', 'POST', { body: { currentPassword: m.password, newPassword: NEW_PASSWORD } });
async function resetPassword(m: FixtureAccount) {
  const token = randomBytes(32).toString('hex');
  await testDb.passwordResetToken.create({ data: { userId: m.userId, tokenHash: hashInvitationToken(token), expiresAt: new Date(Date.now() + 60_000) } });
  const r = await callRoute('app/api/password-reset/complete/route.ts', 'POST', { slug: '', body: { token, newPassword: NEW_PASSWORD } });
  expect(r.status).toBe(204);
}
const signIn = (a: { email: string; password: string }) => authorizeCredentials(a, new Request('http://localhost/api/auth/callback/credentials', { method: 'POST' }));
const repeated = () => testDb.organisationEvent.findMany({ where: { OR: [{ reason: REASON }, { requestReference: REASON }] }, orderBy: [{ action: 'asc' }, { targetUserId: 'asc' }] });

beforeEach(async () => {
  await resetDb();
  dir = mkdtempSync(path.join(tmpdir(), 'access-after-restore-'));
  for (const d of ['app', 'bin']) mkdirSync(path.join(dir, d));
  writeFileSync(path.join(dir, 'app', '.env'), 'POSTGRES_USER=makrai\nPOSTGRES_DB=makrai_test\nWEB_IMAGE=web@sha256:0\n');
  writeFileSync(path.join(dir, 'bin', 'docker'), `#!/bin/bash\n[ "$1" = run ] && { [ -e ${dir}/no-node ] && exit 1; [[ " $* " = *" --entrypoint node web@sha256:0 -e "* ]] || exit 9; cd ${process.cwd()} && exec ${process.execPath} -e "\${@: -1}"; }\na=(); for x in "$@"; do [ "$x" = docker-postgres-1 ] && x=$E2E_DB_CONTAINER; a+=("$x"); done; exec /usr/bin/docker "\${a[@]}"\n`);
  writeFileSync(path.join(dir, 'bin', 'journalctl'), `#!/bin/bash\nprintf '%s\\n' "$*" > ${dir}/journalctl.args; cat ${dir}/app.log\n`);
  for (const f of ['docker', 'journalctl']) chmodSync(path.join(dir, 'bin', f), 0o755);
  admin = await buildPlatformAdmin();
  fx = await buildOrg();
  other = await buildOrg();
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

/** One of each way that access ends, and beside each somebody whose access must stay. */
async function takeAccessAway() {
  const p = { deleted: await person('deleted', fx, 'admin'), removed: await person('removed', fx, 'admin'), left: await person('left'), off: await person('off'), demoted: await person('demoted', fx, 'owner'),
    backOn: await person('back-on'), promoted: await person('promoted'), joinedAndRemoved: await person('joined', other) };
  await testDb.membership.create({ data: { orgId: other.org.id, userId: p.removed.userId, role: 'viewer' } }); // removed from fx only
  await testDb.membership.create({ data: { orgId: other.org.id, userId: p.deleted.userId, role: 'viewer' } });
  const inv = { revoked: await invite('nobody@fixture.test'), accepted: await invite(p.joinedAndRemoved.email), open: await invite('still-open@fixture.test') };
  const before = await backup();
  const { lines: log } = await captureLogs(async () => {
    await deleteOwnAccount(p.deleted);
    await remove('owner', p.removed.userId);
    await leave(p.left.userId);
    await setActive(p.off.userId, false);
    await setRole('owner', p.demoted.userId, 'viewer');
    await setActive(p.backOn.userId, false);
    await setActive(p.backOn.userId, true);
    await setRole('owner', p.promoted.userId, 'admin');
    await as(id('owner'), 'app/api/v1/orgs/[slug]/invitations/[invitationId]/revoke/route.ts', 'POST', { params: { invitationId: inv.revoked.id }, body: body() });
    await accept(p.joinedAndRemoved.userId, inv.accepted.token);
    await remove('owner', p.joinedAndRemoved.userId);
  });
  return { p, inv, before, log, after: await access() };
}

describe('backup-restore.md 4.1b and 4.4c: access that was taken away stays away after a restore (D-582)', () => {
  it('FR-EXP-03 FR-MEM-04 FR-MEM-05 FR-ORG-07: each account, membership, role and invitation is again as the application left it, and nobody else changes', async () => {
    const { p, inv, before, after } = await takeAccessAway();
    save();
    const file = readFileSync(list(), 'utf8');
    expect(lines()).toEqual([
      `administrator,"",${admin.userId},""`, `account_deleted,"",${p.deleted.userId},""`, `account_inactive,"",${p.off.userId},""`,
      `invitation_closed,${fx.org.id},${inv.accepted.id},""`, `invitation_closed,${fx.org.id},${inv.revoked.id},""`,
      ...[p.deleted, p.joinedAndRemoved, p.left, p.removed].map((x) => `member_gone,${fx.org.id},${x.userId},""`), `member_gone,${other.org.id},${p.deleted.userId},""`,
      ...after.memberships.map((m) => `member_role,${m.orgId},${m.userId},${m.role}`), ...await passwordLines(),
    ].sort());
    expect(statSync(list()).mode & 0o777).toBe(0o600);
    for (const u of before.users) for (const secret of [u.email, u.name, u.passwordHash]) expect(file).not.toContain(secret);

    await restore(before);
    expect(await signIn(p.deleted), 'the control: a restore alone lets the deleted account in').not.toBeNull();
    expect(await invitationByToken(inv.accepted.token), 'the control: and makes the used link work').not.toBeNull();
    const out = repeat();

    // The one difference: a promotion made after the backup is lost with the rest of what was done since.
    const expected = { ...after, memberships: after.memberships.map((m) => (m.userId === p.promoted.userId ? { ...m, role: 'viewer' as const } : m)) };
    expect(await access()).toEqual(expected);
    expect(await testDb.user.findUniqueOrThrow({ where: { id: p.deleted.userId } })).toMatchObject({ name: DELETED_USER_NAME, email: `deleted-${p.deleted.userId}@invalid`, isActive: false });
    for (const u of [p.deleted, p.off]) expect(await signIn(u)).toBeNull();
    // Every session ends: the counter lands far from any number that the old database had given out.
    for (const u of await testDb.user.findMany()) expect(u.sessionEpoch).toBeGreaterThanOrEqual(before.users.find((x) => x.id === u.id)!.sessionEpoch + 1000);
    expect(await invitationByToken(inv.accepted.token)).toBeNull();
    expect(await invitationByToken(inv.revoked.token)).toBeNull();
    expect(await invitationByToken(inv.open.token)).not.toBeNull();
    expect(out.trim().split('\n')).toEqual([`lines listed|${lines().length}`, 'accounts deleted again|1', 'accounts deactivated again|1', 'memberships ended again|4', 'roles lowered again|1', 'owners put back|0', 'invitations closed again|2', 'passwords blocked|0']);

    // Each change is in the organisation's own list, as the administrator's, so a former member is shown as one (FR-DEC-01).
    const events = await repeated();
    expect(events.map((e) => [e.orgId, e.action, e.targetUserId, e.actorId, e.actorRole, e.previousValue]).sort()).toEqual([
      ...[p.deleted, p.left, p.removed].map((x) => [fx.org.id, 'member_removed', x.userId, admin.userId, 'platform_admin', null]),
      [other.org.id, 'member_removed', p.deleted.userId, admin.userId, 'platform_admin', null],
      [fx.org.id, 'account_deactivated', p.off.userId, admin.userId, 'platform_admin', null],
      [fx.org.id, 'member_role_changed', p.demoted.userId, admin.userId, 'platform_admin', 'owner'],
    ].sort());
  });

  it('D-582: with no list, because the server is lost, one command still ends every session and closes every reset link', async () => {
    const before = await backup();
    const token = randomBytes(32).toString('hex');
    await testDb.passwordResetToken.create({ data: { userId: id('viewer'), tokenHash: hashInvitationToken(token), expiresAt: new Date(Date.now() + 60_000) } });
    expect(ok(run(command('4.4c', "-c 'update users"))).trim().split('\n')).toEqual([`UPDATE ${before.users.length}`, 'UPDATE 1']);
    expect((await callRoute('app/api/password-reset/complete/route.ts', 'POST', { slug: '', body: { token, newPassword: NEW_PASSWORD } })).status).not.toBe(204);
    const { users } = await backup();
    expect(users.map((u) => [u.id, u.sessionEpoch]).sort()).toEqual(before.users.map((u) => [u.id, u.sessionEpoch + 1000]).sort());
  });

  it.each(['the old database', 'the log'])('D-584: with a list from %s, a password that was changed or reset since the backup stops working, and only that one', async (from) => {
    const [changed, reset, wrong, same] = [await person('changed'), await person('reset'), await person('wrong'), await person('same')];
    const before = await backup();
    const { lines: log } = await captureLogs(async () => {
      await changePassword(changed);
      await resetPassword(reset);
      sessionAs(wrong.userId);
      expect((await callRoute('app/api/users/me/password/route.ts', 'POST', { slug: '', body: { currentPassword: 'not this one', newPassword: NEW_PASSWORD } })).status).toBe(400);
    });
    if (from === 'the log') { writeFileSync(path.join(dir, 'app.log'), log.join('\n') + '\n'); ok(saveFromLog()); } else save();
    await restore(before);
    expect(await signIn(changed), 'the control: a restore alone brings the old password back').not.toBeNull();
    const out = repeat();
    expect(out).toContain('passwords blocked|2');
    expect(out).not.toContain('administrator password');
    for (const p of [changed, reset]) for (const password of [p.password, NEW_PASSWORD]) expect(await signIn({ ...p, password })).toBeNull();
    for (const p of [wrong, same]) expect(await signIn(p)).not.toBeNull();
    // A second repeat finds nothing left to block, and "Forgot your password?" gives the person a new one.
    expect(repeat()).toContain('passwords blocked|0');
    await resetPassword(changed);
    expect(await signIn({ ...changed, password: NEW_PASSWORD })).not.toBeNull();
  });

  it('D-584: a second restore of the same backup does not bring back the password of somebody who was blocked after the first', async () => {
    const changed = await person('changed');
    const before = await backup();
    await changePassword(changed);
    save();
    await restore(before);
    expect(repeat()).toContain('passwords blocked|1');
    rmSync(list()); // a new restore needs a new list
    save();
    await restore(before);
    expect(repeat()).toContain('passwords blocked|1');
    expect(await signIn(changed)).toBeNull();
  });

  it('D-584: an administrator who took over since the backup is named once the handover is repeated, and gets a password', async () => {
    const heir = await person('heir');
    await testDb.membership.deleteMany({ where: { userId: heir.userId } }); // the platform administrator belongs to no organisation
    const handOver = () => testDb.$transaction([testDb.user.update({ where: { id: admin.userId }, data: { role: 'assessor' } }), testDb.user.update({ where: { id: heir.userId }, data: { role: 'admin' } })]);
    const before = await backup();
    await changePassword(heir);
    await handOver();
    save();
    await restore(before);
    const first = repeat();
    expect(first).toContain(`other administrator|${admin.userId}|${heir.userId}`);
    expect(first).toContain('passwords blocked|1');
    await handOver();
    expect(repeat()).toContain(`administrator password|${heir.userId}`);
    const password = /New password: (\S+)/.exec(ok(run(command('4.4c', 'bcryptjs'))))?.[1] ?? '';
    expect(await signIn({ ...heir, password })).not.toBeNull();
  });

  it('D-584: a reset link that the backup holds as unused stops working', async () => {
    const p = await person('link');
    save();
    const token = randomBytes(32).toString('hex');
    await testDb.passwordResetToken.create({ data: { userId: p.userId, tokenHash: hashInvitationToken(token), expiresAt: new Date(Date.now() + 60_000) } });
    repeat();
    expect((await callRoute('app/api/password-reset/complete/route.ts', 'POST', { slug: '', body: { token, newPassword: NEW_PASSWORD } })).status).not.toBe(204);
    expect(await signIn(p)).not.toBeNull();
  });

  it('D-584: a list with no word on passwords says so, and a complete one does not', async () => {
    writeFileSync(list(), `kind,org,id,value\nadministrator,"",${admin.userId},""\n`);
    expect(repeat()).toContain('passwords not checked');
    rmSync(list());
    save();
    expect(repeat()).not.toContain('passwords not checked');
    writeFileSync(list(), `kind,org,id,value\nfrom_log,"","",""\n`);
    expect(repeat()).not.toContain('passwords not checked');
  });

  it("D-584: the platform administrator's old password is reported and not blocked; one command gives the account a new one", async () => {
    const before = await backup();
    await changePassword(admin);
    save();
    await restore(before);
    const out = repeat();
    expect(out).toContain('passwords blocked|0');
    expect(out).toContain(`administrator password|${admin.userId}`);
    expect(await signIn(admin), 'nobody else can let the administrator in again').not.toBeNull();
    const printed = ok(run(command('4.4c', 'bcryptjs')));
    expect(printed).toContain('UPDATE 1');
    const password = /New password: (\S+)/.exec(printed)?.[1] ?? '';
    expect(password).toMatch(/^[0-9a-f]{24}$/);
    expect(await signIn(admin)).toBeNull();
    expect(await signIn({ ...admin, password })).not.toBeNull();
    expect((await testDb.user.findUniqueOrThrow({ where: { id: admin.userId } })).mustChangePassword).toBe(true);
    expect((await testDb.user.findUniqueOrThrow({ where: { id: id('owner') } })).passwordHash).toBe(before.users.find((u) => u.id === id('owner'))!.passwordHash);
  });

  it('D-584: a failed step leaves the administrator the password that works, and prints none', async () => {
    writeFileSync(path.join(dir, 'no-node'), '');
    const r = run(command('4.4c', 'bcryptjs'));
    expect(r.status).not.toBe(0);
    expect(r.out).not.toContain('New password');
    expect(await signIn(admin)).not.toBeNull();
  });

  it('D-582: a deleted account that an administrator reactivates still has no password', async () => {
    const p = await person('deleted');
    const before = await backup();
    await deleteOwnAccount(p);
    save();
    await restore(before);
    repeat();
    // The administrator was signed out as well and signs in again; the route driver's sessions always carry counter 0.
    await testDb.user.update({ where: { id: admin.userId }, data: { sessionEpoch: 0 } });
    await setActive(p.userId, true);
    expect(await signIn({ email: `deleted-${p.userId}@invalid`, password: p.password })).toBeNull();
    expect(await signIn(p)).toBeNull();
  });

  it('D-582: the first list is kept when section 4 is started again, and a second repeat changes nothing', async () => {
    const { before } = await takeAccessAway();
    save();
    const first = readFileSync(list(), 'utf8');
    await restore(before);
    save(); // the old database is gone by now: this one knows nothing of what was taken away
    expect(readFileSync(list(), 'utf8')).toBe(first);
    repeat();
    const [state, events] = [await access(), await testDb.organisationEvent.count()];
    expect(repeat()).toContain('memberships ended again|0');
    expect(await access()).toEqual(state);
    expect(await testDb.organisationEvent.count()).toBe(events);
  });

  it('D-582: somebody removed and then invited back keeps the membership', async () => {
    const p = await person('back');
    await remove('owner', p.userId);
    const { token } = await invite(p.email, 'viewer');
    await accept(p.userId, token);
    const before = await backup();
    save();
    await restore(before);
    repeat();
    expect(await testDb.membership.count({ where: { userId: p.userId, orgId: fx.org.id } })).toBe(1);
  });

  it('D-582: somebody removed before the backup and invited again can still use that invitation', async () => {
    const p = await person('again');
    await remove('owner', p.userId);
    const { token } = await invite(p.email, 'viewer');
    const before = await backup();
    save();
    await restore(before);
    expect(repeat()).toContain('invitations closed again|0');
    expect(await invitationByToken(token)).not.toBeNull();
  });

  it('FR-MEM-04: the owner who took over is owner again; an organisation left with no active owner is named', async () => {
    const heir = await person('heir');
    const ghost = await person('ghost', other);
    const before = await backup();
    await setRole('owner', heir.userId, 'owner');
    await as(id('owner', other), MEMBER, 'PATCH', { params: { userId: ghost.userId }, body: body({ role: 'owner' }) }, other);
    await setActive(ghost.userId, false);
    await leave(id('owner'));
    await testDb.user.update({ where: { id: id('owner', other) }, data: { isActive: false } }); // the other organisation's only owner
    save();
    await restore(before);
    const out = repeat();
    expect(await testDb.membership.findFirstOrThrow({ where: { orgId: fx.org.id, userId: heir.userId } })).toMatchObject({ role: 'owner' });
    expect(await testDb.membership.findFirstOrThrow({ where: { userId: ghost.userId } }), 'a deactivated owner is not put back').toMatchObject({ role: 'viewer' });
    expect(out).toContain('owners put back|1');
    expect(out.match(/^no active owner\|.*$/gm)).toEqual([`no active owner|${other.org.id}`]);
    expect((await repeated()).filter((e) => e.targetUserId === heir.userId).map((e) => [e.action, e.previousValue])).toEqual([['member_role_changed', 'viewer']]);
  });

  it('D-582: somebody who left and was invited back with a lower role does not get the higher one again', async () => {
    const [removed, left] = [await person('lower', fx, 'admin'), await person('was-owner', fx, 'owner')];
    const before = await backup();
    await remove('owner', removed.userId);
    await leave(left.userId);
    for (const p of [removed, left]) await accept(p.userId, (await invite(p.email, 'viewer')).token);
    save();
    await restore(before);
    expect(repeat()).toContain('roles lowered again|2');
    for (const p of [removed, left]) expect(await testDb.membership.findFirstOrThrow({ where: { userId: p.userId } })).toMatchObject({ role: 'viewer' });
  });

  it.each(['account_deleted', 'account_inactive'])('D-582: an account listed as %s that is the platform administrator in the backup is left alone and named', async (kind) => {
    // As an editor may leave it, with no line end after the last line.
    writeFileSync(list(), `kind,org,id,value\n${kind},"",${admin.userId},""`);
    const state = await access();
    expect(repeat()).toContain(`not repeated|${kind}|${admin.userId}`);
    expect(await access()).toEqual(state);
  });

  it('D-582: a backup with another platform administrator than the old database is reported', async () => {
    const now = randomUUID();
    writeFileSync(list(), `kind,org,id,value\nadministrator,"",${now},""\n`);
    expect(repeat()).toContain(`other administrator|${admin.userId}|${now}`);
    writeFileSync(list(), `kind,org,id,value\nadministrator,"",${admin.userId},""\n`);
    expect(repeat()).not.toContain('other administrator');
  });

  it.each([
    ['a role that does not exist', (v: string) => `kind,org,id,value\naccount_deleted,"",${v},""\nmember_role,${fx.org.id},${id('admin')},no-such-role\n`, 'no-such-role'],
    ['a kind that does not exist', (v: string) => `kind,org,id,value\naccount_deleted,"",${v},""\nmember_gnoe,${fx.org.id},${id('admin')},""\n`, 'violates check constraint'],
    ['no header, as an editor may leave it', (v: string) => `account_deleted,"",${v},""\n`, 'column name mismatch in header'],
  ])('D-582: a list with %s stops the step and changes nothing', async (_what, text, message) => {
    writeFileSync(list(), text(id('viewer')));
    const state = await access();
    const r = run(command('4.4c', 'create temp table listed'));
    expect(r.status).not.toBe(0);
    expect(r.err).toContain(message);
    expect(await access()).toEqual(state);
    expect(await repeated()).toEqual([]);
  });

  it('D-582: a backup with no active platform administrator stops the step with a reason', async () => {
    save();
    await testDb.user.update({ where: { id: admin.userId }, data: { isActive: false } });
    const r = run(command('4.4c', 'create temp table listed'));
    expect(r.status).not.toBe(0);
    expect(r.err).toContain('this backup has no active platform administrator');
  });

  it('D-582: with the old database lost, the list is made from the lines the application logged', async () => {
    const { p, inv, before, log, after } = await takeAccessAway();
    writeFileSync(path.join(dir, 'app.log'), ['> next start', '{"not":"an event"}', '[1,2]', FAILED_REQUEST, ...log].join('\n') + '\n');
    const made = saveFromLog();
    ok(made);
    expect(made.err).toContain(`${log.filter((l) => l.startsWith('{')).length + 1} log lines read, the first of 2026-12-25T00:00:01.000Z`);
    expect(statSync(list()).mode & 0o777).toBe(0o600);
    expect(readFileSync(path.join(dir, 'journalctl.args'), 'utf8')).toContain('--since 2026-12-25 00:00');
    expect(scanLines(lines(), { markers: true, emails: true })).toEqual([]);
    await restore(before);
    const out = repeat();
    const now = await access();
    expect(now.users).toEqual(after.users);
    expect(now.memberships).toEqual(after.memberships.map((m) => (m.userId === p.promoted.userId ? { ...m, role: 'viewer' } : m)));
    expect(await invitationByToken(inv.revoked.token)).toBeNull();
    // The log does not say which links were used, so all of them stop, and the organisation is named: its owner sends the open ones again.
    expect(await invitationByToken(inv.accepted.token)).toBeNull();
    expect(await invitationByToken(inv.open.token)).toBeNull();
    expect(out).toContain(`invitations to send again|${fx.org.id}|3`);
    expect(existsSync(list())).toBe(true);
  });

  it('D-582: with the list from the log, a link that was used since the backup gives nobody their old access back', async () => {
    const [deleted, demoted] = [await person('used-deleted', other), await person('used-demoted', other)];
    const links = [await invite(deleted.email), await invite(demoted.email), await invite('registered-since@fixture.test')];
    const before = await backup();
    const { lines: log } = await captureLogs(async () => {
      await accept(deleted.userId, links[0]!.token);
      await accept(demoted.userId, links[1]!.token);
      await deleteOwnAccount(deleted);
      await setRole('owner', demoted.userId, 'viewer');
    });
    writeFileSync(path.join(dir, 'app.log'), log.join('\n') + '\n');
    ok(saveFromLog());
    await restore(before);
    repeat();
    for (const l of links) expect(await invitationByToken(l.token)).toBeNull();
  });

  it('D-582: the log command keeps a list that is there, which holds more than the log can say', async () => {
    save();
    const first = readFileSync(list(), 'utf8');
    writeFileSync(path.join(dir, 'app.log'), `${FAILED_REQUEST}\n`);
    ok(saveFromLog());
    expect(readFileSync(list(), 'utf8')).toBe(first);
  });

  it('D-582: a journal that fails half way leaves no list', () => {
    writeFileSync(path.join(dir, 'app.log'), `${FAILED_REQUEST}\n`);
    writeFileSync(path.join(dir, 'bin', 'journalctl'), `#!/bin/bash\ncat ${dir}/app.log; exit 1\n`);
    expect(saveFromLog().status).not.toBe(0);
    expect(existsSync(list())).toBe(false);
  });

  it.each([['nothing', ''], ['no line of the application', '-- No entries --\n> next start\n']])('D-582: a log that holds %s stops the step and leaves no list', (_what, text) => {
    // journalctl exits 0 for an account that may not read the journal; an empty list would say that nobody lost access.
    writeFileSync(path.join(dir, 'app.log'), text);
    const r = saveFromLog();
    expect(r.status).not.toBe(0);
    expect(r.err).toContain('no line of the application in the log');
    expect(existsSync(list())).toBe(false);
  });
});
