import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { OrgRole } from '@prisma/client';
import type { Identity } from '@/lib/auth/identity';
import { addMitigation, listFindings, reopenFinding, updateMitigation, withdrawFinding, acceptRisk } from '@/lib/data/findings';
import { myMitigations, projectFollowUp } from '@/lib/data/followup';
import { readWorkingReport } from '@/lib/data/workingReport';
import { workingReportPages } from '@/lib/documents/workingReport';
import { loadProjectOverview, stageView } from '@/lib/data/projects';
import { loadProjectRoutes } from '@/lib/project/routes';
import { FINDING_ITEMS_COPY } from '@/lib/findings/items/copy';
import { selectOpenMitigations } from '@/lib/followup/rules';
import { systemContext } from '@/lib/data/tenant';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import { formRequestOf } from '@/lib/findings/formRequest';
import { loadFindingPage, loadFindingsPage } from '@/lib/findings/pageData';
import { changesSince } from '@/lib/home/queries';
import { loadHome } from '@/lib/home/load';
import { loadQuestionOpenWork } from '@/lib/question/openWork';
import { loadStagePage } from '@/lib/question/stagePage';
import { decode } from '@/__tests__/helpers/markup';
import { resetDb, testDb } from '../helpers/db';
import { useFixtureContent } from '../helpers/content';
import { answer } from '../helpers/itemSave';
import { addFinding, addProject, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

vi.mock('next/navigation', async (original) => ({
  ...(await original<typeof import('next/navigation')>()), useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => '/x',
}));
const { FindingsPageView } = await import('@/components/findings/FindingsPageView');
const { FindingPageView } = await import('@/components/findings/FindingPageView');
const { HomeView } = await import('@/components/home/HomeView');
const { ProjectPage } = await import('@/components/project/ProjectPage');
const { StageWorkspace } = await import('@/app/(authenticated)/orgs/[slug]/projects/[id]/stages/[stage]/page');

/**
 * A project that holds findings of every kind (FR-FND-01, FR-FUP-01): one from each earlier version of the questions, one raised by hand and
 * open items of four types. Every page, list, document and job has to read it. The area PP-03 has all of them, because the same questions
 * stood in it before findings had types.
 */
const stage = 'pre-processing' as const;
const TODAY = '2026-12-30';
const switchContent = useFixtureContent;
let fx: OrgFixture;
let p: { id: string };
const actor = (role: OrgRole) => ({ userId: fx.members[role].userId, role });
const identity = (role: OrgRole): Identity => ({ userId: fx.members[role].userId, email: fx.members[role].email, name: fx.members[role].name, platformRole: 'assessor', mustChangePassword: false });
const text = (html: string): string => decode(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ');

async function build() {
  await switchContent('0.0.1-fixture');
  await answer(fx, p.id, 'Q-PP-09', { status: 'partly' });
  await switchContent('0.0.3-fixture');
  await answer(fx, p.id, 'Q-PP-01', { status: 'not_yet' });
  await switchContent('0.0.8-fixture');
  await addFinding(fx, p.id, { stage, source: 'team', riskArea: 'PP-05' });
  await answer(fx, p.id, 'Q-PP-04', { status: 'done', result: 'concern' });
  await answer(fx, p.id, 'Q-PP-05', { status: 'not_yet' });
  await answer(fx, p.id, 'Q-PP-11', { status: 'partly' });
  await answer(fx, p.id, 'Q-PP-06', { status: 'partly' });
  await answer(fx, p.id, 'Q-PP-21', { status: 'not_yet' });
}
const itemFinding = (type: string) => testDb.finding.findFirstOrThrow({ where: { projectId: p.id, source: 'item', type } });
const act = async (findingId: string, over: Record<string, unknown> = {}) => (await addMitigation(ctxFor(fx, 'owner'), actor('owner'), {
  requestId: randomUUID(), projectId: p.id, findingId, what: 'Look again at the records.', ownerUserId: fx.members.assessor.userId, dueDate: '2026-12-01',
  status: 'planned', followsControl: null, closureNote: null, cancelReason: null, evidenceIds: [], ...over,
} as never, randomUUID().replace(/-/g, '').padEnd(64, '0'))).value;

beforeEach(async () => { await resetDb(); await useFixtureContent('0.0.8-fixture'); fx = await buildOrg(); p = await addProject(fx); await build(); });

/** What a list calls each finding of open items here. */
const TITLES = async () => (await listFindings(ctxFor(fx, 'viewer'), p.id)).filter((f) => f.source === 'item').map((f) => [f.items!.type, f.area!.name, f.items!.list.map((i) => i.questionId)]);

describe('lists and pages', () => {
  it('gives every finding a state, and each item its own', async () => {
    const all = await listFindings(ctxFor(fx, 'viewer'), p.id);
    expect(all.map((f) => [f.source, f.state])).toEqual([['shortfall', 'open'], ['area', 'open'], ['team', 'open'], ...Array(4).fill(['item', 'open'])]);
    expect((await TITLES()).map(([type, , ids]) => [type, ids])).toEqual([['concern', ['Q-PP-04']], ['unknown', ['Q-PP-05', 'Q-PP-11']], ['general', ['Q-PP-06']], ['required', ['Q-PP-21']]]);
    for (const f of all.filter((x) => x.source === 'item')) for (const i of f.items!.list) expect(i).toMatchObject({ state: { state: 'open' }, raisedBy: 1 });
  });

  it.each(['owner', 'assessor', 'reviewer', 'viewer'] as const)('draws the findings page, each finding, the home page and the stage page for the role %s', async (role) => {
    const ctx = ctxFor(fx, role);
    const page = await loadFindingsPage(ctx, identity(role), { projectId: p.id, stage: null, raise: null });
    const list = text(renderToStaticMarkup(<FindingsPageView data={page} />));
    const items = (await listFindings(ctx, p.id)).filter((f) => f.source === 'item');
    for (const f of items) {
      const data = await loadFindingPage(ctx, identity(role), { projectId: p.id, findingId: f.id });
      const request = formRequestOf({}, { controls: data.controls, canMitigate: data.canMitigate, open: data.detail.state === 'open', coverage: data.controlCoverage });
      const html = text(renderToStaticMarkup(<FindingPageView data={data} request={request} />));
      expect(html).toContain(data.title);
      expect(list).toContain(data.title);
      for (const i of f.items!.list) expect(html).toContain(i.sentence);
      // Its answers and decisions close and open it, never a person.
      expect(data).toMatchObject({ canAccept: false, canReopen: false, canWithdraw: false, closeByDecision: null });
    }
    const home = await loadHome(ctx, { userId: fx.members[role].userId, name: fx.members[role].name }, { orgSlug: fx.org.slug, welcome: false, today: TODAY, now: new Date() });
    expect(text(renderToStaticMarkup(<HomeView data={home} />)).length).toBeGreaterThan(100);
    const data = await loadStagePage(ctx, fx.members[role].userId, p.id, stage);
    expect(text(renderToStaticMarkup(<StageWorkspace data={data!} show="all" shown={null} />)).length).toBeGreaterThan(100);
  });

  it('names a problem by its own sentence and every other by its area and what is the matter', async () => {
    const titles = await Promise.all(['concern', 'unknown', 'general', 'required'].map(async (type) =>
      (await loadFindingPage(ctxFor(fx, 'viewer'), identity('viewer'), { projectId: p.id, findingId: (await itemFinding(type)).id })).title));
    const area = (await TITLES())[1][1];
    expect(titles).toEqual([expect.stringMatching(/Q-PP-04|\.$/), `${area}: not examined, or no clear result`, `${area}: not finished`, expect.stringMatching(/: not settled yet$/)]);
  });

  it('names a question that is over in its own words, and not by what was open', async () => {
    await answer(fx, p.id, 'Q-PP-11', { status: 'done', result: 'none' });
    const f = (await listFindings(ctxFor(fx, 'viewer'), p.id)).find((x) => x.items?.type === 'unknown')!;
    const { runningContent } = await import('@/lib/content/loader');
    const own = (id: string) => runningContent().questions.get(id)!;
    expect(new Map(f.items!.list.map((i) => [i.questionId, i.sentence]))).toEqual(new Map([['Q-PP-05', own('Q-PP-05').findingSentences!.unknown], ['Q-PP-11', own('Q-PP-11').text]]));
    // A problem is what its finding is called by, before and after.
    await answer(fx, p.id, 'Q-PP-04', { status: 'done', result: 'none' });
    expect((await listFindings(ctxFor(fx, 'viewer'), p.id)).find((x) => x.items?.type === 'concern')!.items!.list[0]).toMatchObject({ state: { state: 'settled' }, sentence: own('Q-PP-04').findingSentences!.concern });
  });

  it('counts each finding once on every surface', async () => {
    const ctx = ctxFor(fx, 'viewer');
    expect((await projectFollowUp(ctx, p.id, TODAY)).counts[stage]).toEqual({ openFindings: 7, openQuestions: 7, overdueMitigations: 0 });
    expect((await stageView(ctx, p.id, TODAY))[stage]).toMatchObject({ openFindings: 7, openFindingsWithoutMitigation: 7, acceptedRisks: 0 });
    // Raised by hand only: the others came with answers, which have a line of their own.
    const { groups } = await changesSince(ctx, { since: new Date('2026-01-01T00:00:00Z'), excludeUserId: null, limitGroups: 50 });
    expect(groups.filter((g) => g.kind === 'finding').map((g) => g.count)).toEqual([1, 1]);
  });

  it('says the same number of open findings and of the questions in them on every page', async () => {
    const [ctx, who] = [ctxFor(fx, 'owner'), identity('owner')];
    // Two questions in one finding, one of them settled since: one question less, and the same number of findings.
    await answer(fx, p.id, 'Q-PP-11', { status: 'done', result: 'none' });
    const list = await loadFindingsPage(ctx, who, { projectId: p.id, stage: null, raise: null });
    expect(list.openCount).toEqual({ findings: 7, questions: 6 });
    expect((await stageView(ctx, p.id, TODAY))[stage]).toMatchObject({ openFindings: 7, openQuestions: 6 });
    expect((await loadStagePage(ctx, who.userId, p.id, stage))!.followUp).toEqual({ openFindings: 7, openQuestions: 6, overdueMitigations: 0 });
    const stagePage = text(renderToStaticMarkup(<StageWorkspace data={(await loadStagePage(ctx, who.userId, p.id, stage))!} show="all" shown={null} />));
    const home = await loadHome(ctx, { userId: who.userId, name: 'Owner' }, { orgSlug: fx.org.slug, welcome: false, today: TODAY, now: new Date() });
    const project = (await loadProjectOverview(ctx, { orgSlug: fx.org.slug, projectId: p.id, today: TODAY }))!;
    const projectPage = text(renderToStaticMarkup(<ProjectPage data={project} routes={await loadProjectRoutes(ctx, { orgSlug: fx.org.slug, projectId: p.id })} />));
    for (const page of [stagePage, text(renderToStaticMarkup(<HomeView data={home} />)), projectPage]) {
      expect(page).toMatch(/7 open findings\s?(\(7 of them with no open mitigation\))?\s?, about 6 questions/);
      expect(page).toContain(FINDING_ITEMS_COPY.list.counting);
    }
  });

  it('lists a question\'s open work while its item is open and not after', async () => {
    const work = async () => (await loadQuestionOpenWork(ctxFor(fx, 'viewer'), { projectId: p.id, stage, questionId: 'Q-PP-05', today: TODAY })).findings.map((f) => f.findingId);
    expect(await work()).toEqual([(await itemFinding('unknown')).id]);
    await answer(fx, p.id, 'Q-PP-05', { status: 'done', result: 'none' });
    // The finding is open still, for the other question.
    expect((await listFindings(ctxFor(fx, 'viewer'), p.id)).find((f) => f.items?.type === 'unknown')!.state).toBe('open');
    expect(await work()).toEqual([]);
  });
});

describe('actions and the follow-up of them', () => {
  it('keeps an action in the lists and in the job\'s rows when nothing is open any more, and lets it only be ended', async () => {
    const f = await itemFinding('required');
    const m = await act(f.id);
    const lane = async () => systemContext(fx.org.id, 'reminders', async (l) => selectOpenMitigations(await l.followUpRows(), () => true, TODAY).map((x) => [x.mitigationId, x.overdue]));
    const mine = async () => (await myMitigations(ctxFor(fx, 'assessor'), fx.members.assessor.userId, TODAY)).map((x) => x.mitigationId);
    expect([await lane(), await mine()]).toEqual([[[m.mitigationId, true]], [m.mitigationId]]);
    await answer(fx, p.id, 'Q-PP-21', { status: 'done' });
    expect((await listFindings(ctxFor(fx, 'viewer'), p.id)).find((x) => x.id === f.id)!.state).toBe('settled');
    expect([await lane(), await mine()]).toEqual([[[m.mitigationId, true]], [m.mitigationId]]);
    const [item] = await myMitigations(ctxFor(fx, 'assessor'), fx.members.assessor.userId, TODAY);
    expect(item).toMatchObject({ stands: 'nothing_open' });
    expect(item.movedTo).toBeUndefined();

    const settledBy = await testDb.decisionVersion.findFirstOrThrow({ where: { projectId: p.id, questionId: 'Q-PP-21', versionNumber: 2 } });
    await expect(act(f.id)).rejects.toMatchObject({ status: 409, code: 'finding_not_open', extra: { current: { state: 'settled', by: { userId: fx.members.owner.userId }, at: settledBy.receivedAt.toISOString() } } });
    const change = (over: Record<string, unknown>, base = 1) => updateMitigation(ctxFor(fx, 'owner'), actor('owner'), {
      requestId: randomUUID(), projectId: p.id, findingId: f.id, mitigationId: m.mitigationId, baseVersionNumber: base, changeNote: 'Changed.', what: 'Look again at the records.',
      ownerUserId: fx.members.assessor.userId, dueDate: '2026-12-01', status: 'planned', followsControl: null, closureNote: null, cancelReason: null, evidenceIds: [], ...over,
    } as never, randomUUID().replace(/-/g, '').padEnd(64, '0'));
    await expect(change({ dueDate: '2027-01-15' })).rejects.toMatchObject({ status: 422 });
    await change({ status: 'done', closureNote: 'Done.' });
    expect([await lane(), await mine()]).toEqual([[], []]);
  });

  it('closes nothing when an action is done', async () => {
    const f = await itemFinding('unknown');
    await act(f.id, { status: 'done', closureNote: 'Done.' });
    expect((await listFindings(ctxFor(fx, 'viewer'), p.id)).find((x) => x.id === f.id)!.state).toBe('open');
  });

  it('refuses to accept, close, open again or withdraw the finding as a whole', async () => {
    const f = await itemFinding('general');
    const refused = { status: 409, code: 'finding_follows_items', message: FINDINGS_COPY.failures.followsItems };
    const at = { requestId: randomUUID(), projectId: p.id, findingId: f.id };
    const D = 'd'.repeat(64);
    await expect(acceptRisk(ctxFor(fx, 'owner'), actor('owner'), { ...at, mode: 'accept', acceptedBy: { kind: 'outside_role', role: 'ethics_committee' }, reason: 'We accept it.', lookAgainOn: null, lookAgainNote: null }, D)).rejects.toMatchObject(refused);
    await expect(reopenFinding(ctxFor(fx, 'owner'), actor('owner'), { ...at, eventCode: null, reason: 'Open again.' } as never, D)).rejects.toMatchObject(refused);
    await expect(withdrawFinding(ctxFor(fx, 'owner'), actor('owner'), { ...at, eventCode: null, reason: 'By mistake.' } as never, D)).rejects.toMatchObject(refused);
    expect(await testDb.acceptedRisk.count() + await testDb.findingEvent.count()).toBe(0);
  });
});

it('reads and prints a working report that lists every question that is open', async () => {
  const { record, summary } = await readWorkingReport(ctxFor(fx, 'admin'), actor('admin'), p.id);
  expect(JSON.stringify(workingReportPages(record, 'all')).length).toBeGreaterThan(200);
  const words = JSON.stringify(summary);
  for (const [, area] of await TITLES()) expect(words).toContain(area);
});
