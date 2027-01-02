import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Identity } from '@/lib/auth/identity';
import { runningContent } from '@/lib/content/loader';
import { sealPreview } from '@/lib/data/reviews';
import { loadProjectOverview, stageView } from '@/lib/data/projects';
import { eatDate } from '@/lib/followup/overdue';
import { loadHome } from '@/lib/home/load';
import { loadProjectRoutes } from '@/lib/project/routes';
import { loadNextUnanswered } from '@/lib/question/nextUnanswered';
import { loadQuestionPanel } from '@/lib/question/panel';
import { loadStagePage } from '@/lib/question/stagePage';
import { switchedOff } from '@/lib/question/switchedOff';
import { SCOPE_COPY } from '@/lib/question/scope/copy';
import { loadShellProject } from '@/lib/shell/project';
import { sessionFor } from '../helpers/authSession';
import { resetDb, testDb } from '../helpers/db';
import { useFixtureContent as publishFixtureContent } from '../helpers/content';
import { answer, decide, gate, itemsOf, stageIs } from '../helpers/itemSave';
import { addProject, addStageReview, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

/**
 * FR-CNT-04: every page, count and save gives the same verdict on a question that depends on the personal data answer. A "No" switches it
 * off, unless the project's form says that personal data is used; an empty form contradicts nothing.
 */
vi.mock('next/headers', () => ({ headers: async () => new Headers({ 'x-pathname': '/orgs/x/dashboard' }) }));
const PRE = 'pre-processing' as const;
const [CONSENT, CODED] = ['Q-PP-13', 'Q-PP-14'];
let fx: OrgFixture;
let p: string;
const formSays = (processesPersonalData: boolean | null) => testDb.projectMetadata.updateMany({ where: { projectId: p }, data: { processesPersonalData } });
const refused = (run: Promise<unknown>): Promise<boolean> => run.then(() => false, (e: { code?: string; status?: number }) => { if (e.status !== 409 && e.status !== 422) throw e; return true; });

/** Whether each surface asks the consent question. Nothing here writes. */
async function asks(): Promise<Record<string, boolean>> {
  const [ctx, today] = [ctxFor(fx, 'owner'), eatDate(new Date())];
  const who = { userId: fx.members.owner.userId, name: fx.members.owner.name } as Identity;
  const at = { orgSlug: fx.org.slug, projectId: p };
  const ids = [...runningContent().questions.values()].filter((q) => q.stage === PRE).length;
  const panel = (questionId: string) => loadQuestionPanel(ctx, who, { projectId: p, stage: PRE, questionId });
  const [own, stage, routes, counts, overview, home, shell] = [
    await panel(CONSENT), (await loadStagePage(ctx, who.userId, p, PRE))!, await loadProjectRoutes(ctx, at), await stageView(ctx, p, today),
    (await loadProjectOverview(ctx, { ...at, today }))!, await loadHome(ctx, { userId: who.userId, name: fx.members.owner.name }, { orgSlug: fx.org.slug, welcome: false, today, now: new Date() }), await (async () => { sessionFor(fx.members.owner.userId); return loadShellProject(who, { slug: fx.org.slug, id: p }); })(),
  ];
  if (home.variant !== 'recorder' || home.focus === null) throw new Error('Home shows no project');
  const homeStage = home.focus.stages.find((x) => x.stage === PRE)!;
  const open = await sealPreview(ctx, { userId: who.userId, role: 'owner' }, (await addStageReview(fx, p, { stage: PRE })).id);
  return {
    'question page: the form': !switchedOff(own),
    'question page: Next': (await panel('Q-PP-GATE-SENSITIVE')).position.nextId === CONSENT,
    'the question after a save': (await loadNextUnanswered(ctx, p, PRE, 'Q-PP-12')) === CONSENT,
    'stage page: the row': stage.rows.find((r) => r.questionId === CONSENT)!.kind !== 'not_applicable_by_gate',
    'stage page: the mark': stage.marks[CONSENT] !== 'does_not_apply',
    'project page: the mark': routes[PRE].stops.find((s) => s.id === CONSENT)!.kind !== 'does_not_apply',
    'project page: no decision': routes[PRE].noDecision.some((q) => q.id === CONSENT),
    'project page: what is due': overview.due![PRE].includes(CONSENT),
    'stage page: what is due': [...stage.mustHaves, ...(stage.alsoDue ?? [])].some((q) => q.questionId === CONSENT),
    'counts: no decision': counts[PRE].noDecision === ids - 1,
    'menu: no decision': shell!.stages.find((x) => x.stage === PRE)!.noDecision === ids - 1,
    'home: the mark': homeStage.stops.find((s) => s.id === CONSENT)!.kind !== 'does_not_apply',
    'before a seal: no decision': open.noDecision.includes(CONSENT),
  };
}

beforeEach(async () => { await resetDb(); await publishFixtureContent('0.0.8-fixture'); fx = await buildOrg(); p = (await addProject(fx)).id; await stageIs(fx, p, 'testing'); });

describe.each([['personal data is used', true, true], ['no personal data', false, false], ['nothing', null, false]] as const)('the form says %s', (_says, form, asked) => {
  it(`"No" to the personal data question ${asked ? 'switches nothing off' : 'switches the consent questions off'}, on every surface`, async () => {
    await formSays(form);
    await gate(fx, p, 'no');
    const said = await asks();
    expect(said).toEqual(Object.fromEntries(Object.keys(said).map((k) => [k, asked])));
    expect(await refused(answer(fx, p, CONSENT, { status: 'not_yet' }))).toBe(!asked);
    expect(await refused(decide(fx, p, CODED, 'cannot_establish'))).toBe(!asked);
    expect((await itemsOf(fx, p)).filter((i) => i.state.state === 'open').map((i) => i.questionId)).toEqual(asked ? [CONSENT] : []);
  });
  it('"Yes" asks them', async () => {
    await formSays(form);
    await gate(fx, p, 'yes');
    const said = await asks();
    expect(said).toEqual(Object.fromEntries(Object.keys(said).map((k) => [k, true])));
  });
});

it('the personal data question keeps its own answer on the pages while the form contradicts it', async () => {
  await formSays(true);
  await gate(fx, p, 'no');
  const ctx = ctxFor(fx, 'owner');
  const id = 'Q-PP-GATE-SENSITIVE';
  const stage = (await loadStagePage(ctx, fx.members.owner.userId, p, PRE))!;
  const route = (await loadProjectRoutes(ctx, { orgSlug: fx.org.slug, projectId: p }))[PRE].stops.find((s) => s.id === id)!;
  expect([stage.scopeAnswer, stage.marks[id], route.kind, route.scopeAnswer]).toEqual(['no', 'scope_answered', 'scope_answered', 'no']);
});

it.each([[true, true], [false, false], [null, false]] as const)('the question pages say why a question is asked although the answer is "No": the form says %s', async (form, said) => {
  await formSays(form);
  await gate(fx, p, 'no');
  const of = async (questionId: string) => loadQuestionPanel(ctxFor(fx, 'owner'), { userId: fx.members.owner.userId } as Identity, { projectId: p, stage: PRE, questionId });
  expect([(await of(CONSENT)).stillAsked, (await of('Q-PP-GATE-SENSITIVE')).stillAsked, (await of('Q-PP-12')).stillAsked]).toEqual([said, said, false]);
  expect((await loadProjectOverview(ctxFor(fx, 'owner'), { orgSlug: fx.org.slug, projectId: p, today: eatDate(new Date()) }))!.stillAsked === true).toBe(said);
  // What the form says before a "No" is saved. Only that question's own page has the sentences.
  expect((await of('Q-PP-GATE-SENSITIVE')).scopeWords).toEqual({ ...SCOPE_COPY.saving, no: said ? SCOPE_COPY.savingNoAgainstForm : SCOPE_COPY.saving.no });
  expect(await of(CONSENT)).not.toHaveProperty('scopeWords');
});

it('content without typed findings follows the answer alone, whatever the form says', async () => {
  await publishFixtureContent('0.0.3-fixture');
  await formSays(true);
  await gate(fx, p, 'no');
  expect((await loadQuestionPanel(ctxFor(fx, 'owner'), { userId: fx.members.owner.userId } as Identity, { projectId: p, stage: PRE, questionId: CONSENT })).stillAsked).toBe(false);
  expect(await refused(answer(fx, p, CONSENT, { status: 'not_yet' }))).toBe(true);
  expect((await loadStagePage(ctxFor(fx, 'owner'), fx.members.owner.userId, p, PRE))!.marks[CONSENT]).toBe('does_not_apply');
});
