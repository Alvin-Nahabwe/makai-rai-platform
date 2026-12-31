import { randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { OrgRole } from '@prisma/client';
import type { Identity } from '@/lib/auth/identity';
import { addMitigation, listFindings } from '@/lib/data/findings';
import { loadFindingsPage, type FindingsPageData } from '@/lib/findings/pageData';
import { eatDate } from '@/lib/followup/overdue';
import { formatDay } from '@/lib/format/dates';
import type { Stage } from '@/types/record';
import { decode } from '@/__tests__/helpers/markup';
import { firstUseProblems } from '../helpers/firstUseMarkup';
import { resetDb } from '../helpers/db';
import { useFixtureContent as publishFixtureContent } from '../helpers/content';
import { answer, BOXES, decide, stageIs } from '../helpers/itemSave';
import { addFinding, addProject, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

vi.mock('next/navigation', async (original) => ({
  ...(await original<typeof import('next/navigation')>()), useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => '/x',
}));
const { FindingsPageView } = await import('@/components/findings/FindingsPageView');

/** The findings page of a project with a finding in every section (FR-FND-01), as its team gets there. The project is in testing. */
let fx: OrgFixture;
let p: { id: string };
let empty: { id: string };
let done: { id: string };
const identity = (role: OrgRole): Identity => ({ userId: fx.members[role].userId, email: fx.members[role].email, name: fx.members[role].name, platformRole: 'assessor', mustChangePassword: false });
const load = (over: { stage?: Stage; role?: OrgRole; projectId?: string } = {}) =>
  loadFindingsPage(ctxFor(fx, over.role ?? 'owner'), identity(over.role ?? 'owner'), { projectId: over.projectId ?? p.id, stage: over.stage ?? null, raise: null });
const markup = (d: FindingsPageData) => renderToStaticMarkup(<FindingsPageView data={d} />);
const text = (html: string): string => decode(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ');
/** The page's text under each of its second headings. */
const parts = (html: string) => Object.fromEntries(html.split(/<h2 id="s-/).slice(1).map((x) => [x.slice(0, x.indexOf('"')), text(x.slice(x.indexOf('>') + 1))]));

beforeAll(async () => {
  await resetDb();
  await publishFixtureContent('0.0.3-fixture');
  fx = await buildOrg();
  p = await addProject(fx); empty = await addProject(fx); done = await addProject(fx);
  await answer(fx, p.id, 'Q-PP-10', { status: 'partly' });
  await answer(fx, p.id, 'Q-PP-15', { status: 'not_yet' });
  await answer(fx, p.id, 'Q-PP-02', { status: 'not_yet' });
  await answer(fx, p.id, 'Q-PP-02', { status: 'done' });
  await publishFixtureContent('0.0.8-fixture');
  await stageIs(fx, p.id, 'testing');
  await answer(fx, p.id, 'Q-PP-15', { status: 'partly' });
  await answer(fx, p.id, 'Q-PP-05', { status: 'done', result: 'concern' });
  await answer(fx, p.id, 'Q-PP-21', { status: 'not_yet' });
  await answer(fx, p.id, 'Q-PP-14', { status: 'partly' }, { extra: { exception: { ...BOXES, lastDay: '2099-12-31', noLastDay: false } } });
  await answer(fx, p.id, 'Q-PP-13', { status: 'partly' }, { extra: { exception: { ...BOXES, covers: 'part' } } });
  await answer(fx, p.id, 'Q-IP-21', { status: 'not_yet' });
  await answer(fx, p.id, 'Q-PP-09', { status: 'not_yet' });
  await answer(fx, p.id, 'Q-PO-03', { status: 'not_yet' });
  await answer(fx, p.id, 'Q-IP-05', { status: 'not_yet' });
  await decide(fx, p.id, 'Q-IP-05', 'accepted');
  await answer(fx, p.id, 'Q-IP-07', { status: 'not_yet' });
  await decide(fx, p.id, 'Q-IP-07', 'not_examining');
  await answer(fx, p.id, 'Q-PP-07', { status: 'not_yet' });
  await answer(fx, p.id, 'Q-PP-07', { status: 'done', result: 'none' });
  await addFinding(fx, p.id, { stage: 'pre-processing', source: 'team', riskArea: 'PP-05' });
  await answer(fx, done.id, 'Q-PP-07', { status: 'not_yet' });
  await answer(fx, done.id, 'Q-PP-07', { status: 'done', result: 'none' });
});

describe('the findings page, sorted by what is the matter', () => {
  it('shows open work first, then what somebody decided or what is not due, then what is closed', async () => {
    expect((await load()).sections?.map((s) => [s.key, s.items.length])).toEqual([
      ['concern', 1], ['required', 1], ['not_in_place', 1], ['unknown', 1], ['general', 1], ['before', 2], ['team', 1], ['accepted', 1], ['not_examining', 1], ['later', 1], ['closed', 1],
    ]);
  });
  it('names a problem by its sentence, and says where, when it was found and that nothing is planned', async () => {
    expect(parts(markup(await load())).concern).toMatch(/^Problems found \(1\) A check found each of these\. .*Must-have · [^·]+ · Pre-processing · Found on \d+ \w+ \d{4} · No open mitigation/);
  });
  it('says before a line that its question is under an exception, or only partly, and puts the open ones first', async () => {
    const t = parts(markup(await load())).required;
    expect(t).toContain('Under an exception until 31 Dec 2099: ');
    expect(t).toContain('Still open. An exception does not, or may not, cover everything: ');
    expect(t.indexOf('Still open.')).toBeLessThan(t.indexOf('Under an exception until'));
    expect(t).toContain('You cannot accept these as a risk.');
  });
  it('names a question decided inside an open finding under the decision, with a link to that finding', async () => {
    const html = markup(await load());
    const required = (await load()).sections!.find((s) => s.key === 'required')!.items[0];
    expect(parts(html).exception).toContain(`1 more question decided like this is inside an open finding: ${required.title}`);
    expect(html.slice(html.indexOf('id="s-exception"'))).toContain(`/findings/${required.id}"`);
  });
  it('says when a question that is not due will count', async () => { expect(parts(markup(await load())).later).toContain('Counts as open once the system is in use'); });
  it('says until when a risk is accepted, once for a finding with one question', async () => {
    const t = parts(markup(await load())).accepted;
    expect(t).toContain('Accepted as a risk until 30 Jun 2099');
    expect(t.match(/until 30 Jun 2099/g)).toHaveLength(1);
  });
  it('links the line of an earlier finding whose question moved to the finding it stands on now', async () => {
    const d = await load();
    const general = d.sections!.find((s) => s.key === 'general')!.items[0];
    expect(parts(markup(d)).before).toContain(`Moved to a newer finding: ${general.title}`);
    expect(markup(d)).toMatch(new RegExp(`findings/${general.id}"[^>]*><bdi>[^<]*</bdi></a></span>`));
  });
  it('puts an earlier finding that can be closed first, with its button', async () => {
    const t = parts(markup(await load())).before;
    expect(t.indexOf('Ready to close')).toBeGreaterThan(-1);
    expect(t.indexOf('Ready to close')).toBeLessThan(t.indexOf('Not ready yet'));
    expect(t).toContain('Close finding');
  });
  it('counts the open findings and the open questions, each question once and where it stands now', async () => {
    // Problem, consent (2 of 3 open), history, data quality, reported issues, the earlier one with one question left, the closable one with none, the team's.
    expect((await load()).openCount).toEqual({ findings: 8, questions: 7 });
    expect(text(markup(await load()))).toContain('8 open findings, 7 open questions.');
  });
  it('shows no button that acts on a row beside "Close finding"', async () => {
    const html = markup(await load());
    expect(html).not.toContain('?add=1');
    expect(html).not.toContain('?accept=1');
  });
  it('keeps to one stage', async () => {
    const d = await load({ stage: 'post-processing' });
    expect(d.sections?.map((s) => s.key)).toEqual(['later']);
    expect(text(markup(d))).toContain('Nothing is open now.');
  });
  it('explains each term where it is first used', async () => {
    // The answer beside a line of an earlier finding is that question's own word, as it was before.
    expect(firstUseProblems(markup(await load())).filter((x) => x.text !== 'Done' && x.text !== 'Partly')).toEqual([]);
  });
  it('says what the page is for while there is no finding, and that nothing is open once all are closed', async () => {
    expect(text(markup(await load({ projectId: empty.id })))).toContain('No findings yet. One can appear here when');
    const t = text(markup(await load({ projectId: done.id })));
    // How to close one is said while one is open.
    expect([text(markup(await load())), t].map((x) => x.includes('Open a finding to see what closes it.'))).toEqual([true, false]);
    // Only a project that holds an older finding has a number that could be compared with an older one.
    expect([text(markup(await load())), t].map((x) => x.includes('so their number cannot be compared'))).toEqual([true, false]);
    expect(t).toContain('Nothing is open now.');
    expect(t).toContain('Closed (1)');
  });
  it('with only a finding that a person raised, says nothing of answering a question or of older numbers', async () => {
    const raised = await addProject(fx);
    await addFinding(fx, raised.id, { stage: 'pre-processing', source: 'team', riskArea: 'PP-05' });
    const t = text(markup(await load({ projectId: raised.id })));
    expect(t).toContain('1 open finding.');
    expect(t).toContain('Open a finding to see what closes it.');
    expect(t).not.toContain('answer the question again');
    expect(t).not.toContain('so their number cannot be compared');
  });
  it('says that work is done while the question has not been answered again', async () => {
    const [f] = (await listFindings(ctxFor(fx, 'owner'), p.id)).filter((x) => x.riskArea === 'IP-06');
    const b = { requestId: randomUUID(), what: 'Keep a log.', ownerUserId: fx.members.owner.userId, dueDate: '2099-01-01', status: 'done' as const, followsControl: null, closureNote: 'Kept in the repository.', cancelReason: null, evidenceIds: [] };
    await addMitigation(ctxFor(fx, 'owner'), { userId: fx.members.owner.userId, role: 'owner' }, { ...b, projectId: p.id, findingId: f.id }, 'digest');
    expect(parts(markup(await load())).not_in_place).toContain('A mitigation is done, but the finding is still open: it needs a new answer');
  });
});

describe('decisions to check again', () => {
  const soon = (n: number) => eatDate(new Date(Date.now() + n * 86_400_000));
  it('lists what ends soon above what somebody decided, each with its end and a link to its finding', async () => {
    const q = await addProject(fx);
    await stageIs(fx, q.id, 'testing');
    await answer(fx, q.id, 'Q-IP-05', { status: 'not_yet' });
    await decide(fx, q.id, 'Q-IP-05', 'accepted', { lastDay: soon(5) });
    await answer(fx, q.id, 'Q-PP-14', { status: 'partly' }, { extra: { exception: { ...BOXES, lastDay: soon(3), noLastDay: false } } });
    const d = await load({ projectId: q.id });
    expect(d.toCheck.map((x) => [x.kind, x.until])).toEqual([['exception', soon(3)], ['accepted', soon(5)]]);
    const html = markup(d);
    const again = parts(html).again;
    expect(again).toMatch(/^Decisions to check again Accepted risk/);
    expect(again).toContain('Ending soon, or just ended Each of these ends within 30 days, or ended in the last 30.');
    expect(again).toContain(`Under an exception until ${formatDay(soon(3))}`);
    expect(again).toContain(`Accepted as a risk until ${formatDay(soon(5))}`);
    expect(html.slice(html.indexOf('id="s-again"'), html.indexOf('id="s-accepted"'))).toContain(`/findings/${d.toCheck[0].findingId}"`);
    expect(html.indexOf('id="s-again"')).toBeLessThan(html.indexOf('id="s-accepted"'));
    expect((await load({ projectId: q.id, stage: 'in-processing' })).toCheck.map((x) => x.kind)).toEqual(['accepted']);
  });
  it('says how one ended that nobody ended', async () => {
    const q = await addProject(fx);
    await stageIs(fx, q.id, 'testing');
    await answer(fx, q.id, 'Q-IP-07', { status: 'not_yet' });
    await decide(fx, q.id, 'Q-IP-07', 'not_examining');
    await stageIs(fx, q.id, 'deployed');
    expect(parts(markup(await load({ projectId: q.id }))).again)
      .toContain(`The decision not to examine it ended on ${formatDay(soon(0))}, when your project form said that the system is in use.`);
  });
  it('has no such section while nothing ends', async () => { expect(parts(markup(await load())).again).toBeUndefined(); });
});
