import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { randomUUID } from 'node:crypto';
import type { OrgRole } from '@prisma/client';
import type { Identity } from '@/lib/auth/identity';
import { addMitigation, listFindings } from '@/lib/data/findings';
import { loadFindingPage, type FindingPageData } from '@/lib/findings/pageData';
import { offersOf } from '@/components/findings/FindingQuestions';
import { decode } from '@/__tests__/helpers/markup';
import { firstUseProblems } from '../helpers/firstUseMarkup';
import { resetDb, testDb } from '../helpers/db';
import { useFixtureContent as publishFixtureContent } from '../helpers/content';
import { answer, BOXES, decide, decideOnFinding, end, stageIs } from '../helpers/itemSave';
import { addFinding, addProject, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

vi.mock('next/navigation', async (original) => ({
  ...(await original<typeof import('next/navigation')>()), useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => '/x',
}));
const { FindingPageView } = await import('@/components/findings/FindingPageView');

/** The page of one finding of open questions (FR-FND-01, FR-FND-05), from what the team saved. */
let fx: OrgFixture;
let p: string;
beforeAll(async () => { await resetDb(); fx = await buildOrg(); });
beforeEach(async () => { await publishFixtureContent('0.0.8-fixture'); p = (await addProject(fx)).id; await stageIs(fx, p, 'testing'); });

const identity = (role: OrgRole): Identity => ({ userId: fx.members[role].userId, email: fx.members[role].email, name: fx.members[role].name, platformRole: 'assessor', mustChangePassword: false });
async function load(at: { q?: string; id?: string }, role: OrgRole = 'owner'): Promise<FindingPageData> {
  const findingId = at.id ?? (await testDb.findingLine.findFirstOrThrow({ where: { projectId: p, questionId: at.q, type: { not: null } }, orderBy: { number: 'desc' } })).areaFindingId;
  return loadFindingPage(ctxFor(fx, role), identity(role), { projectId: p, findingId });
}
const markup = (d: FindingPageData) => renderToStaticMarkup(<FindingPageView data={d} />);
const text = (d: FindingPageData): string => decode(markup(d).replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').replace(/ ([.,:])/g, '$1');
const offers = (d: FindingPageData) => offersOf(d.items!).map((o) => o.kind);
const mitigate = async (findingId: string, status: 'done' | 'planned') => {
  const b = { requestId: randomUUID(), what: 'Keep a log.', ownerUserId: fx.members.owner.userId, dueDate: '2099-01-01', status, followsControl: null, closureNote: status === 'done' ? 'Kept in the repository.' : null, cancelReason: null, evidenceIds: [] };
  await addMitigation(ctxFor(fx, 'owner'), { userId: fx.members.owner.userId, role: 'owner' }, { ...b, projectId: p, findingId }, randomUUID());
};

describe('a question on the page of its finding', () => {
  it('says how it stands, what the team answered, since when it counts, and what settles it', async () => {
    await answer(fx, p, 'Q-IP-21', { status: 'not_yet' });
    const t = text(await load({ q: 'Q-IP-21' }));
    expect(t).toMatch(/What is in this finding .+ Open · Your team answered "[^"]+" on \d+ \w+ \d{4}\. It counts as open since \d+ \w+ \d{4}, when your project form gave the stage "Testing"\. This closes when the answer is "Yes"\./);
    expect(t).toContain('Answer again');
  });
  it('a problem: names it once, says when it was found, and that a later answer did not check it', async () => {
    await answer(fx, p, 'Q-PP-04', { status: 'done', result: 'concern' });
    await answer(fx, p, 'Q-PP-04', { status: 'not_yet' });
    const d = await load({ id: (await testDb.findingLine.findFirstOrThrow({ where: { projectId: p, type: 'concern' } })).areaFindingId });
    const t = text(d);
    expect(markup(d).split('finding-questions')[1].split('</ul>')[0]).not.toContain('<h3>');
    expect(t).toMatch(/Found on \d+ \w+ \d{4}\. Your team answered "[^"]+" on .+? Not checked again since\. This closes when a new check finds nothing/);
  });
  it('without a stage: says that every question counts as open, and where to give the stage', async () => {
    await stageIs(fx, p, null);
    await answer(fx, p, 'Q-PO-03', { status: 'not_yet' });
    expect(text(await load({ q: 'Q-PO-03' }))).toContain('Your project form gives no development stage, so every question counts as open.');
  });
  it('that is not due says when it will count', async () => {
    await answer(fx, p, 'Q-PO-03', { status: 'not_yet' });
    expect(text(await load({ q: 'Q-PO-03' }))).toContain('Counts as open once the system is in use · Your team answered');
  });
  it('whose answer was withdrawn stays, and says so', async () => {
    await answer(fx, p, 'Q-PP-21', { status: 'not_yet' });
    await answer(fx, p, 'Q-PP-21', { status: 'withdrawn' });
    expect(text(await load({ q: 'Q-PP-21' }))).toContain('The answer was withdrawn. The question stays here until it is answered again.');
  });
});

describe('a decision on the page', () => {
  it('that holds shows who carries it, for whom, why and until when, to a person who may decide nothing', async () => {
    await answer(fx, p, 'Q-IP-21', { status: 'not_yet' });
    await decide(fx, p, 'Q-IP-21', 'accepted', { reason: 'Checked by hand.', reference: 'M-7' });
    const d = await load({ q: 'Q-IP-21' }, 'viewer');
    const t = text(d);
    expect(t).toContain('Accepted as a risk until 30 Jun 2099');
    expect(t).toMatch(new RegExp(`Who is affected if it goes wrong Other people Accepted for them by Head of the clinic, on 1 Dec 2026 For whom The patients of the clinic Decided by ${fx.members.owner.name}, .*? on \\d+ \\w+ \\d{4} Why Checked by hand\\. Reference M-7`));
    expect(t).toContain('Only Owners and Admins can record a decision here.');
    expect(markup(d)).not.toContain('<button');
  });
  it('that ended says what it was and what ended it', async () => {
    await answer(fx, p, 'Q-PP-04', { status: 'done', result: 'concern' });
    await decide(fx, p, 'Q-PP-04', 'accepted');
    const standing = (await testDb.itemDecision.findFirstOrThrow({ where: { projectId: p } })).id;
    await answer(fx, p, 'Q-PP-04', { status: 'done', result: 'concern' }, { by: 'assessor', extra: { standing: { decisionId: standing, reply: 'not_sure' } } });
    expect(text(await load({ q: 'Q-PP-04' }))).toMatch(new RegExp(`It was accepted as a risk on .+?\\. That ended on .+?, when ${fx.members.assessor.name} answered that the problem is, or may be, worse than what was accepted\\.`));
  });
  it('that somebody ended by hand gives the reason', async () => {
    await answer(fx, p, 'Q-IP-21', { status: 'not_yet' });
    await decide(fx, p, 'Q-IP-21', 'accepted');
    await end(fx, p, (await testDb.itemDecision.findFirstOrThrow({ where: { projectId: p } })).id);
    expect(text(await load({ q: 'Q-IP-21' }))).toMatch(new RegExp(`${fx.members.owner.name} ended it on \\d+ \\w+ \\d{4}\\. It ends\\.`));
  });
  it('that waits for the stage says so, and can still be ended', async () => {
    await answer(fx, p, 'Q-PP-09', { status: 'not_yet' });
    await decide(fx, p, 'Q-PP-09', 'not_examining');
    await stageIs(fx, p, null);
    const d = await load({ q: 'Q-PP-09' });
    expect(text(d)).toContain('It does not count at the moment, because your project form gives no development stage.');
    expect(text(d)).toContain('End this decision:');
  });
  it('an exception for a part stands beside the open question, and says that no letter is linked', async () => {
    await answer(fx, p, 'Q-PP-21', { status: 'partly' }, { extra: { exception: { ...BOXES, covers: 'part' } } });
    const t = text(await load({ q: 'Q-PP-21' }));
    expect(t).toContain('Still open. An exception covers a part of it');
    expect(t).toContain('Covers everything still missing No, only a part');
    expect(t).toContain('No letter is linked. Only your team\'s word stands for this exception.');
  });
});

describe('what may be recorded instead', () => {
  it('follows the type of the finding', async () => {
    for (const [q, status] of [['Q-IP-21', 'not_yet'], ['Q-PP-09', 'not_yet'], ['Q-PP-21', 'not_yet'], ['Q-PO-22', 'not_yet']] as const) await answer(fx, p, q, { status });
    expect(offers(await load({ q: 'Q-IP-21' }))).toEqual(['accepted', 'no_longer_applies']);
    expect(offers(await load({ q: 'Q-PP-09' }))).toEqual(['not_examining', 'no_longer_applies']);
    expect(offers(await load({ q: 'Q-PP-21' }))).toEqual(['exception', 'no_longer_applies']);
    expect(offers(await load({ q: 'Q-PO-22' }))).toEqual(['no_longer_applies']);
    expect(text(await load({ q: 'Q-PO-22' }))).not.toContain('record it here');
  });
  it('an assessor may record an exception and nothing else', async () => {
    await answer(fx, p, 'Q-PP-21', { status: 'not_yet' });
    await answer(fx, p, 'Q-IP-21', { status: 'not_yet' });
    const d = await load({ q: 'Q-PP-21' }, 'assessor');
    expect(offers(d)).toEqual(['exception']);
    expect(text(d)).toContain('You can record an exception. Only Owners and Admins can record that a question no longer applies.');
    expect(offers(await load({ q: 'Q-IP-21' }, 'assessor'))).toEqual([]);
  });
  it('says before anybody types that a system in use cannot be left unexamined', async () => {
    await answer(fx, p, 'Q-PP-09', { status: 'not_yet' });
    await stageIs(fx, p, 'deployed');
    const d = await load({ q: 'Q-PP-09' });
    expect(offers(d)).toEqual(['no_longer_applies']);
    expect(text(d)).toContain('You cannot decide to go on without examining this: your project form says that the system is in use.');
  });
  it('offers nothing once everything is over, and keeps the settled question with its answer', async () => {
    await answer(fx, p, 'Q-IP-21', { status: 'not_yet' });
    await answer(fx, p, 'Q-IP-21', { status: 'done' });
    const d = await load({ q: 'Q-IP-21' });
    expect(offers(d)).toEqual([]);
    expect(d.takesWork).toBe(false);
    const t = text(d);
    expect(t).toContain('Answered since · Your team answered');
    expect(t).not.toContain('Record a decision instead');
    expect(t).not.toContain('Add a mitigation');
  });
  it('an archived project offers nothing and says that the days stand still', async () => {
    await answer(fx, p, 'Q-IP-21', { status: 'not_yet' });
    await testDb.project.update({ where: { id: p }, data: { archivedAt: new Date() } });
    const d = await load({ q: 'Q-IP-21' });
    expect(offers(d)).toEqual([]);
    expect(text(d)).toContain('While the project is archived no decision can be recorded, and no last day is reached.');
  });
});

describe('work and history', () => {
  it('a mitigation that is done says that the answer has not changed', async () => {
    await answer(fx, p, 'Q-IP-21', { status: 'not_yet' });
    await mitigate((await load({ q: 'Q-IP-21' })).detail.id, 'done');
    expect(text(await load({ q: 'Q-IP-21' }))).toMatch(/Done on \d+ \w+ \d{4}\. The answer still says "[^"]+"\. Answer again/);
  });
  it('work goes on while a risk is accepted, and can only be ended once nothing is open', async () => {
    await answer(fx, p, 'Q-IP-21', { status: 'not_yet' });
    const { id } = (await load({ q: 'Q-IP-21' })).detail;
    await mitigate(id, 'planned');
    await decide(fx, p, 'Q-IP-21', 'accepted');
    expect(text(await load({ id }))).toContain('Add a mitigation');
    await answer(fx, p, 'Q-IP-21', { status: 'done' });
    const t = text(await load({ id }));
    expect(t).toContain('No question of this finding is open any more. Mark the mitigation done, or cancel it.');
    expect(t).toContain('Update this mitigation');
    expect(t).not.toContain('Add a mitigation');
  });
  it('the history names who answered and who decided, in the order of time', async () => {
    await answer(fx, p, 'Q-IP-21', { status: 'not_yet' }, { by: 'assessor' });
    await decide(fx, p, 'Q-IP-21', 'accepted');
    await answer(fx, p, 'Q-IP-21', { status: 'done' }, { by: 'admin' });
    const t = text(await load({ q: 'Q-IP-21' })).split(' History ')[1];
    const at = [`${fx.members.assessor.name} answered`, `${fx.members.owner.name} accepted it as a risk until 30 Jun 2099:`, `${fx.members.admin.name} answered`].map((x) => t.indexOf(x));
    expect(at.every((x) => x >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });
  it('explains each term where it is first used', async () => {
    for (const q of ['Q-IP-21', 'Q-PP-09', 'Q-PP-21']) await answer(fx, p, q, { status: 'not_yet' });
    // The team's own answer is quoted in its question's words, and a control has a name of its own: neither is the page's use of a term.
    const quoted = (x: string) => x.includes('Your team answered') || /\(C-\d+\)$/.test(x);
    for (const q of ['Q-IP-21', 'Q-PP-09', 'Q-PP-21']) expect([q, firstUseProblems(markup(await load({ q }))).filter((x) => !quoted(x.text))]).toEqual([q, []]);
  });
});

describe('a finding from before findings had types', () => {
  const old = async (q: string, status: 'partly' | 'not_yet') => {
    await publishFixtureContent('0.0.3-fixture');
    await answer(fx, p, q, { status });
    await publishFixtureContent('0.0.8-fixture');
    return (await listFindings(ctxFor(fx, 'owner'), p)).find((f) => f.source === 'area')!.id;
  };
  it('says before the work what closing it does to a question that is still short', async () => {
    const id = await old('Q-PP-15', 'not_yet');
    const t = text(await load({ id }));
    expect(t).toContain('A question that is still answered "Not yet" or "Partly" is then listed again in a new finding.');
    expect(t).toContain('Accept as a risk');
  });
  it('cannot be accepted while it holds a rule-bound question, and says why', async () => {
    const id = await old('Q-PP-21', 'not_yet');
    const t = text(await load({ id }));
    expect(t).toContain('Such a question cannot be accepted as a risk.');
    expect(t).not.toContain('Accept as a risk');
  });
  it('that is accepted until a day shows the decision, takes work, and can be opened again', async () => {
    const id = await old('Q-PP-15', 'not_yet');
    await decideOnFinding(fx, p, id);
    const t = text(await load({ id }));
    expect(t).toContain('Accepted for them by Head of the clinic');
    expect(t).toContain('Accept it again');
    expect(t).toContain('Reopen this finding');
    expect(t).toContain('Add a mitigation');
    expect(t).toContain('accepted it as a risk until 30 Jun 2099: this finding');
  });
  it('whose questions have moved names the newer finding and offers nothing', async () => {
    const id = await old('Q-PP-15', 'not_yet');
    await answer(fx, p, 'Q-PP-15', { status: 'partly' });
    const d = await load({ id });
    expect(d.detail.state).toBe('moved');
    expect(markup(d)).toContain(`/findings/${d.movedTo[0].id}"`);
    expect(text(d)).not.toContain('Other ways to change this finding');
  });
  it('one raised by hand can be accepted in the same way', async () => {
    const f = await addFinding(fx, p, { stage: 'pre-processing', source: 'team', riskArea: 'PP-05' });
    expect(text(await load({ id: f.id }))).toContain('Accept as a risk');
    expect(text(await load({ id: f.id }))).not.toContain('is then listed again');
  });
});
