import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { checkWindow, decisionsToCheck } from '@/lib/data/decisionsToCheck';
import { eatDate } from '@/lib/followup/overdue';
import { DECIDE_COPY } from '@/lib/findings/items/form/copy';
import { selectOpenMitigations } from '@/lib/followup/rules';
import { reopenFinding } from '@/lib/data/findings';
import { requestDigest } from '@/lib/data/idempotency';
import { markerFor, MARKER_PATTERN } from '../helpers/markers';
import { resetDb, testDb } from '../helpers/db';
import { useFixtureContent as publishFixtureContent } from '../helpers/content';
import { answer, BOXES, decide, decideOnFinding, end, gate, stageIs } from '../helpers/itemSave';
import { captureLogs } from '../helpers/logCapture';
import { withTriggersDisabled } from '../helpers/triggers';
import { addFinding, addMitigationVersion, addProject, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

vi.mock('@/lib/email/send', () => ({ sendEmail: vi.fn() }));
vi.mock('@/lib/followup/rules', async (load) => { const real = await load<typeof import('@/lib/followup/rules')>(); return { ...real, selectOpenMitigations: vi.fn(real.selectOpenMitigations) }; });
import { sendEmail } from '@/lib/email/send';
import { runReminders } from '@/lib/reminders/job';

/**
 * The mail to the owners and admins 30 days before the last day of a decision about findings (FR-FND-05, NFR-PRIV-02), sent by the reminder
 * run. The transport is mocked in every case: no mail leaves this file.
 */
const SAFEGUARD = 'Q-PO-03';
const SAFEGUARD_2 = 'Q-PO-08';
const EXAMINATION = 'Q-IP-14';
const RULE = 'Q-PP-21';
const DUTY = 'Q-PP-13';
const DAY = 86_400_000;
const START = Date.now();
/** The day `n` days from today, as people in East Africa count it. */
const day = (n: number): string => eatDate(new Date(START + n * DAY));
/** The moment `time` (East Africa Time) of the day `n` days from today. */
const at = (n: number, time = '12:00'): Date => new Date(`${day(n)}T${time}:00.000+03:00`);
type Sent = { to: string; from: string; subject: string; html: string; text: string };
const send = vi.mocked(sendEmail);
const sent = (): Sent[] => send.mock.calls.map((c) => c[0] as Sent);
const log = () => testDb.endNoticeLog.findMany({ orderBy: [{ userId: 'asc' }, { lastDay: 'asc' }, { attempt: 'asc' }, { at: 'asc' }] });
/** One run at `now`; the application's clock says the same, the database's keeps its own. */
async function run(now: Date, o?: Parameters<typeof runReminders>[1]) {
  vi.useFakeTimers({ toFake: ['Date'], now });
  try { return await runReminders(now, o); } finally { vi.useRealTimers(); }
}

let fx: OrgFixture;
const savedEnv = { from: process.env.EMAIL_FROM_ADDRESS, key: process.env.RESEND_API_KEY };
beforeEach(async () => {
  await resetDb();
  await publishFixtureContent('0.0.8-fixture');
  fx = await buildOrg();
  send.mockReset(); send.mockResolvedValue({ id: 'test-message' });
  process.env.EMAIL_FROM_ADDRESS = 'reminders@fixture.test';
  process.env.RESEND_API_KEY = 'placeholder-not-a-key';   // only its presence is checked: sendEmail is mocked
});
afterEach(() => {
  vi.useRealTimers();
  for (const [name, v] of [['EMAIL_FROM_ADDRESS', savedEnv.from], ['RESEND_API_KEY', savedEnv.key]] as const) if (v === undefined) delete process.env[name]; else process.env[name] = v;
});
const emailOf = async (role: 'owner' | 'admin' | 'assessor') => (await testDb.user.findUniqueOrThrow({ where: { id: fx.members[role].userId } })).email;
/** The addresses of the notices, sorted. */
const to = () => sent().map((m) => m.to).sort();
const leads = async () => [await emailOf('owner'), await emailOf('admin')].sort();

/** A project with a question open and its risk accepted until the day `n` days from today. */
async function accepted(n: number, questions: string[] = [SAFEGUARD]) {
  const p = await addProject(fx);
  await stageIs(fx, p.id, 'testing');
  for (const q of questions) { await answer(fx, p.id, q, { status: 'not_yet' }); await decide(fx, p.id, q, 'accepted', { lastDay: day(n) }); }
  return p;
}

describe('who gets it, when and what it says', () => {
  it('goes to every owner and admin 30 days before, with the project, the number, the day and the link, and nothing of the finding', async () => {
    const p = await accepted(40, [SAFEGUARD, SAFEGUARD_2]);
    expect(await run(at(9))).toMatchObject({ attempted: 0 });
    expect(await run(at(10))).toMatchObject({ attempted: 2, sent: 2, failed: 0, optedOut: 0 });
    expect(to()).toEqual(await leads());
    const { name } = await testDb.project.findUniqueOrThrow({ where: { id: p.id } });
    const [m] = sent();
    expect(m.subject).toContain(name);
    expect(m.text).toContain('is the last day of 2 decisions on your list of findings:');
    expect(m.text).toMatch(new RegExp(`/orgs/${fx.org.slug}/projects/${p.id}/findings$`, 'm'));
    expect(m.from).toBe('reminders@fixture.test');
    // What a person typed about the finding, who decided, and what the question asks stay out.
    const kept = await testDb.itemDecision.findFirstOrThrow({ where: { projectId: p.id } });
    const typed = Object.values(JSON.parse(kept.texts ?? '{}') as Record<string, string>).filter((x) => x.length > 3);
    expect(typed.length).toBeGreaterThan(0);
    for (const secret of [...typed, fx.members.owner.name, SAFEGUARD, DECIDE_COPY.heading.accepted]) expect(`${m.subject}\n${m.text}\n${m.html}`).not.toContain(secret);
  });

  it('NFR-PRIV-02: with a marker in the project\'s name, the reasons of the answers and every typed box of an acceptance, a decision not to examine and an exception, only the name\'s marker is in the mail', async () => {
    const [name, reason, wait] = ['projectName', 'answerReason', 'goOnWithout'].map((field, i) => markerFor(field, i + 1));
    const p = await addProject(fx, { name });
    await stageIs(fx, p.id, 'testing');
    await answer(fx, p.id, SAFEGUARD, { status: 'not_yet' }, { reason });
    await decide(fx, p.id, SAFEGUARD, 'accepted', { lastDay: day(40), reason: markerFor('decisionReason', 8), inCharge: markerFor('inCharge', 4), onBehalfOf: markerFor('onBehalfOf', 5), reference: markerFor('reference', 6) });
    await answer(fx, p.id, EXAMINATION, { status: 'not_yet' }, { reason });
    await decide(fx, p.id, EXAMINATION, 'not_examining', { lastDay: day(40), reason: markerFor('decisionReason', 9), goOnWithout: wait, bringBack: markerFor('bringBack', 7) });
    await answer(fx, p.id, RULE, { status: 'not_yet' }, { reason });
    await decide(fx, p.id, RULE, 'exception', { lastDay: day(40), noLastDay: false, body: markerFor('body', 10), coverage: markerFor('coverage', 11), reference: markerFor('exceptionReference', 12) });
    await run(at(10));
    expect(sent()).toHaveLength(2);
    // The markers are in the record: a mail that leaked a box would show one.
    const stored = JSON.stringify(await testDb.itemDecision.findMany({ where: { projectId: p.id } })).match(MARKER_PATTERN) ?? [];
    expect(new Set(stored).size).toBe(10);
    for (const m of sent()) for (const part of [m.subject, m.text, m.html]) expect(new Set(part.match(MARKER_PATTERN)), part).toEqual(new Set([name]));
  });

  it('comes once: a second run and the days after send nothing more', async () => {
    await accepted(40);
    await run(at(10)); await run(at(10, '13:00')); await run(at(11)); await run(at(40));
    expect(sent()).toHaveLength(2);
    expect((await log()).map((r) => [r.attempt, r.outcome])).toEqual([[1, 'claimed'], [1, 'sent'], [1, 'claimed'], [1, 'sent']]);
  });

  it('begins at 06:00 in East Africa', async () => {
    await accepted(40);
    await run(at(10, '05:59'));
    expect(sent()).toHaveLength(0);
    await run(at(10, '06:00'));
    expect(sent()).toHaveLength(2);
  });

  it('makes up for missed nights until the last day, and not after it', async () => {
    await accepted(40);
    await run(at(41));
    expect(sent()).toHaveLength(0);
    await run(at(40, '23:59'));
    expect(sent()).toHaveLength(2);
  });

  it('counts one mail for each project and day', async () => {
    const p = await accepted(40);
    await answer(fx, p.id, SAFEGUARD_2, { status: 'not_yet' });
    await decide(fx, p.id, SAFEGUARD_2, 'accepted', { lastDay: day(41) });
    await accepted(40);
    await run(at(11));
    expect(sent()).toHaveLength(6);
    for (const m of sent()) expect(m.text).toContain('is the last day of 1 decision on your list of findings:');
    expect(new Set(sent().map((m) => `${m.to} ${m.subject}`)).size).toBe(6);
  });

  it('is not sent where fewer than 30 days were left when it was decided', async () => {
    const late = await accepted(29);
    const inTime = await accepted(30);
    await run(at(0, '23:00'));
    expect(sent().map((m) => [m.text.includes(late.id), m.text.includes(inTime.id)])).toEqual([[false, true], [false, true]]);
  });

  it('counts exceptions and decisions to go on without a check too', async () => {
    const p = await addProject(fx);
    await stageIs(fx, p.id, 'development');
    await answer(fx, p.id, RULE, { status: 'partly' }, { extra: { exception: { ...BOXES, lastDay: day(40), noLastDay: false } } });
    await answer(fx, p.id, EXAMINATION, { status: 'not_yet' });
    await decide(fx, p.id, EXAMINATION, 'not_examining', { lastDay: day(40) });
    await run(at(10));
    expect(sent().map((m) => m.text.includes('2 decisions on your list of findings'))).toEqual([true, true]);
  });

  it('counts the acceptance of a finding as a whole', async () => {
    const p = await addProject(fx);
    await stageIs(fx, p.id, 'testing');
    const f = await addFinding(fx, p.id, { stage: 'pre-processing', source: 'team' });
    await decideOnFinding(fx, p.id, f.id, { lastDay: day(40) });
    await run(at(10));
    expect(sent()).toHaveLength(2);
  });
});

describe('what sends none', () => {
  const reopened = (projectId: string, findingId: string) => {
    const b = { requestId: crypto.randomUUID(), reason: 'The clinic asked for it.', eventCode: null };
    return reopenFinding(ctxFor(fx, 'owner'), { userId: fx.members.owner.userId, role: 'owner' }, { ...b, projectId, findingId }, requestDigest(b));
  };
  it.each<[string, (p: string) => Promise<unknown>]>([
    ['the project is archived', (p) => testDb.project.update({ where: { id: p }, data: { archivedAt: new Date() } })],
    ['the question was answered well since', (p) => answer(fx, p, SAFEGUARD, { status: 'done' })],
    ['a person ended the decision', async (p) => end(fx, p, (await testDb.itemDecision.findFirstOrThrow({ where: { projectId: p } })).id)],
    ['it was replaced by one that ends later', (p) => decide(fx, p, SAFEGUARD, 'accepted', { lastDay: day(90) })],
  ])('%s', async (_why, change) => {
    const p = await accepted(40);
    await change(p.id);
    await run(at(10));
    expect(sent()).toEqual([]);
  });

  it.each<[string, (p: string, finding: string) => Promise<unknown>]>([
    ['was opened again', reopened],
    ['is not accepted any more', async (p, finding) => end(fx, p, (await testDb.itemDecision.findFirstOrThrow({ where: { findingId: finding } })).id)],
  ])('a finding accepted as a whole that %s', async (_why, change) => {
    const p = await addProject(fx);
    await stageIs(fx, p.id, 'testing');
    const f = await addFinding(fx, p.id, { stage: 'pre-processing', source: 'team' });
    await decideOnFinding(fx, p.id, f.id, { lastDay: day(40) });
    await change(p.id, f.id);
    await run(at(10));
    expect(sent()).toEqual([]);
  });

  it('an exception without a last day, and an acceptance that ends only with first use', async () => {
    const p = await addProject(fx);
    await stageIs(fx, p.id, 'testing');
    await answer(fx, p.id, RULE, { status: 'partly' }, { extra: { exception: BOXES } });
    for (const n of [0, 30, 300]) await run(at(n));
    expect(sent()).toEqual([]);
  });

  it('content without types, whatever its older acceptances say', async () => {
    await publishFixtureContent('0.0.3-fixture');
    const p = await addProject(fx);
    await addFinding(fx, p.id, { stage: 'pre-processing', source: 'team' });
    await run(at(10));
    expect(sent()).toEqual([]);
  });
});

describe('the reader', () => {
  it('who turned reminder mails off gets none, which is written down once, and gets it after turning them on again', async () => {
    await accepted(40);
    const admin = (reminderEmails: boolean) => testDb.user.update({ where: { id: fx.members.admin.userId }, data: { reminderEmails } });
    await admin(false);
    expect(await run(at(10))).toMatchObject({ sent: 1, optedOut: 1 });
    expect(await run(at(11))).toMatchObject({ attempted: 0, optedOut: 0 });
    expect(to()).toEqual([await emailOf('owner')]);
    await admin(true);
    expect(await run(at(12))).toMatchObject({ sent: 1, optedOut: 0 });
    expect(await run(at(13))).toMatchObject({ attempted: 0, optedOut: 0 });
    expect(to()).toEqual(await leads());
    expect((await log()).filter((r) => r.userId === fx.members.admin.userId).map((r) => r.outcome)).toEqual(['opted_out', 'claimed', 'sent']);
  });

  it('is an owner or admin at the time of the run: a role taken away, a membership that ended and a closed account get none, a new admin does', async () => {
    await accepted(40);
    const member = (role: 'owner' | 'admin' | 'assessor') => ({ orgId: fx.org.id, userId: fx.members[role].userId });
    await testDb.membership.updateMany({ where: member('admin'), data: { role: 'viewer' } });
    await testDb.membership.updateMany({ where: member('assessor'), data: { role: 'admin' } });
    await run(at(10));
    expect(to()).toEqual([await emailOf('owner'), await emailOf('assessor')].sort());

    send.mockClear();
    await accepted(50);
    await testDb.membership.updateMany({ where: member('assessor'), data: { status: 'suspended' as never } }).catch(() => testDb.membership.deleteMany({ where: member('assessor') }));
    await testDb.user.update({ where: { id: fx.members.owner.userId }, data: { isActive: false } });
    await run(at(20));
    expect(sent()).toEqual([]);
  });

  it('with two organisations hears of each apart, with its own name and link', async () => {
    const mine = fx;
    await accepted(40);
    fx = await buildOrg();
    await accepted(40);
    await testDb.membership.create({ data: { orgId: fx.org.id, userId: mine.members.owner.userId, role: 'admin' } });
    await run(at(10));
    fx = mine;
    const owner = await emailOf('owner');
    const links = sent().filter((m) => m.to === owner).map((m) => m.text.match(/\/orgs\/([^/]+)\//)![1]);
    expect(new Set(links).size).toBe(2);
    expect(sent()).toHaveLength(5);
  });
});

describe('a send that fails, and two runs', () => {
  it('is tried four times, then once a day until it arrives, one person at a time', async () => {
    // The database's clock writes the time of a row, so the four tries are today's.
    await accepted(30);
    const owner = await emailOf('owner');
    const mine = () => sent().filter((m) => m.to === owner).length;
    send.mockImplementation(async (m) => { if (m.to === owner) throw new Error('refused'); return { id: 'x' }; });
    for (let n = 0; n < 6; n += 1) await run(at(0));
    expect([mine(), sent().length]).toEqual([4, 5]);
    const failed = (await log()).filter((r) => r.userId === fx.members.owner.userId && r.outcome === 'failed');
    expect(failed.map((r) => [r.attempt, r.failureCode])).toEqual([1, 2, 3, 4].map((a) => [a, 'transport_error']));

    await run(at(1));
    expect(mine()).toBe(5);
    await withTriggersDisabled('end_notice_log', async () => { await testDb.$executeRaw`UPDATE end_notice_log SET at = ${at(1)} WHERE attempt = 5`; });
    await run(at(1, '15:00'));
    expect(mine()).toBe(5);
    send.mockResolvedValue({ id: 'x' }); send.mockImplementation(async () => ({ id: 'x' }));
    expect(await run(at(2))).toMatchObject({ sent: 1 });
    expect(await run(at(3))).toMatchObject({ attempted: 0 });
  });

  it('sends one mail each when two runs start together', async () => {
    await accepted(40);
    vi.useFakeTimers({ toFake: ['Date'], now: at(10) });
    await Promise.all([runReminders(at(10)), runReminders(at(10))]);
    expect(sent()).toHaveLength(2);
  });

  it('goes out although a reminder of the same run could not be recorded, and the run says that it failed', async () => {
    await accepted(40);
    const p = await addProject(fx);
    const f = await addFinding(fx, p.id, { stage: 'pre-processing', source: 'team' });
    await addMitigationVersion(fx, f.id, { status: 'planned', owner: 'assessor', dueDate: day(10) });
    send.mockImplementation(async (m) => { if (m.subject.startsWith('A mitigation')) throw new Error('refused'); return { id: 'x' }; });
    expect(await run(at(10))).toMatchObject({ attempted: 3, sent: 2, failed: 1 });
  });

  it('goes out although the reminders of the same run could not be worked out, and the run says that it failed', async () => {
    await accepted(40);
    vi.mocked(selectOpenMitigations).mockImplementationOnce(() => { throw new Error('unreadable'); });
    await expect(run(at(10))).rejects.toThrow('1 step(s) failed');
    expect(sent()).toHaveLength(2);
  });

  it('is not sent to a person for whom another run wrote its claim first', async () => {
    const p = await accepted(40);
    const all = [fx.members.owner.userId, fx.members.admin.userId].sort();
    send.mockImplementationOnce(async () => {
      await testDb.endNoticeLog.create({ data: { orgId: fx.org.id, projectId: p.id, lastDay: new Date(`${day(40)}T00:00:00.000Z`), userId: all[1], attempt: 1, outcome: 'claimed', failureCode: null } });
      return { id: 'x' };
    });
    expect(await run(at(10))).toMatchObject({ attempted: 1, sent: 1 });
    expect(sent()).toHaveLength(1);
  });

  it('logs counts only', async () => {
    const p = await accepted(40);
    const { lines } = await captureLogs(() => run(at(10)));
    const all = lines.join('\n');
    expect(all).toContain('"sent":2');
    for (const x of [p.id, await emailOf('owner'), fx.org.slug, fx.members.owner.userId]) expect(all).not.toContain(x);
  });
});

describe('one count', () => {
  it('is the number that the findings page lists for the same day', async () => {
    const p = await addProject(fx);
    await stageIs(fx, p.id, 'development');
    await gate(fx, p.id, 'yes');
    const lastDay = day(40);
    for (const q of [SAFEGUARD, SAFEGUARD_2, 'Q-PO-05', 'Q-PO-14', 'Q-PO-09']) { await answer(fx, p.id, q, { status: 'not_yet' }); await decide(fx, p.id, q, 'accepted', { lastDay }); }
    await answer(fx, p.id, DUTY, { status: 'not_yet' }, { extra: { exception: { ...BOXES, lastDay, noLastDay: false } } });
    await answer(fx, p.id, RULE, { status: 'partly' }, { extra: { exception: { ...BOXES, covers: 'part', lastDay, noLastDay: false } } });
    await answer(fx, p.id, EXAMINATION, { status: 'not_yet' });
    await decide(fx, p.id, EXAMINATION, 'not_examining', { lastDay });
    // One answered, one ended, one replaced, one that a "No" to personal data takes off the list, and one that first use ends.
    await answer(fx, p.id, SAFEGUARD, { status: 'done' });
    await end(fx, p.id, (await testDb.itemDecision.findFirstOrThrow({ where: { projectId: p.id, questionId: SAFEGUARD_2 } })).id);
    await decide(fx, p.id, 'Q-PO-05', 'accepted', { lastDay: day(41) });
    const check = async () => {
      vi.useFakeTimers({ toFake: ['Date'], now: at(10) });
      try { return (await decisionsToCheck(ctxFor(fx, 'owner'), { projectId: p.id, ...checkWindow(at(10)) })).filter((d) => d.until === lastDay).length; } finally { vi.useRealTimers(); }
    };
    const told = async (): Promise<number> => {
      await withTriggersDisabled('end_notice_log', () => testDb.endNoticeLog.deleteMany({}));
      send.mockClear();
      await run(at(10));
      return Number(sent().find((m) => m.text.includes(p.id) && m.subject.includes(String(Number(lastDay.slice(8)))))?.subject.match(/^\d+/)?.[0] ?? 0);
    };
    expect([await told(), await check()]).toEqual([5, 5]);
    await gate(fx, p.id, 'no');
    expect([await told(), await check()]).toEqual([4, 4]);
    await stageIs(fx, p.id, 'deployed');
    expect([await told(), await check()]).toEqual([3, 3]);
  });
});
