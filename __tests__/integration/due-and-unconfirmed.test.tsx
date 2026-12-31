import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DUE_COPY } from '@/lib/question/confirm/copy';
import { renderToStaticMarkup } from 'react-dom/server';
import { questionsInStage, runningContent } from '@/lib/content/loader';
import { loadProjectOverview } from '@/lib/data/projects';
import { loadProjectRoutes } from '@/lib/project/routes';
import { loadStageEnd } from '@/lib/question/stageEnd';
import { loadStagePage } from '@/lib/question/stagePage';
import type { Stage } from '@/types/record';
import { decode } from '../helpers/markup';
import { resetDb, testDb } from '../helpers/db';
import { useFixtureContent as publishFixtureContent } from '../helpers/content';
import { answer, BOXES, gate, stageIs } from '../helpers/itemSave';
import { addEvidence, addProject, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

vi.mock('next/navigation', async (original) => ({
  ...(await original<typeof import('next/navigation')>()), useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => '/x',
}));
const { StageWorkspace } = await import('@/app/(authenticated)/orgs/[slug]/projects/[id]/stages/[stage]/page');
const { StageEnd } = await import('@/components/question/StageEnd');
const { ProjectPage } = await import('@/components/project/ProjectPage');

/** Which unanswered questions a project has to answer by now, and which answers the record does not back yet (FR-PRJ-02, FR-CNT-05), on content whose questions have types. */
let fx: OrgFixture;
let p: { id: string };
beforeEach(async () => { await resetDb(); await publishFixtureContent('0.0.8-fixture'); fx = await buildOrg(); p = await addProject(fx); });
const [PRE, IN, POST] = ['pre-processing', 'in-processing', 'post-processing'] as const;
const who = () => fx.members.owner.userId;
const page = async (stage: Stage) => (await loadStagePage(ctxFor(fx, 'owner'), who(), p.id, stage))!;
const atEnd = async (stage: Stage) => (await loadStageEnd(ctxFor(fx, 'owner'), who(), p.id, stage))!;
const text = (html: string): string => decode(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ');
const stageText = async (stage: Stage) => text(renderToStaticMarkup(<StageWorkspace data={await page(stage)} show="all" shown={null} />));
const endText = async (stage: Stage) => {
  const { page: d, ...rest } = await atEnd(stage);
  return text(renderToStaticMarkup(
    <StageEnd orgSlug={fx.org.slug} projectId={p.id} projectName="P" stage={stage} takenAt={rest.takenAt} rows={d.rows} marks={d.marks} summary={rest.summary} applies={rest.applies}
      canWrite={rest.canWrite} hasQuestion={rest.hasQuestion} sealStep={d.sealStep} toConfirm={d.toConfirm} />));
};
const collecting = (dataCollectionStarted: boolean) => testDb.projectMetadata.update({ where: { orgId_projectId: { orgId: fx.org.id, projectId: p.id } }, data: { dataCollectionStarted } });
/** The questions of a stage that are due at one of `points`, or that have none and are must-haves. */
const due = (stage: Stage, points: string[]) => questionsInStage(runningContent(), stage).filter((q) => q.type !== 'gate')
  .filter((q) => (q.due === undefined ? q.tier === 'must-have' : points.includes(q.due)));
const ids = (xs: ReadonlyArray<{ questionId: string }>) => xs.map((x) => x.questionId);

describe('questions that should be answered by now', () => {
  it('are counted in words that fit one, some and all', () => {
    expect([[1, 1], [1, 4], [2, 4], [4, 4]].map(([n, all]) => DUE_COPY.ofThem(n, all))).toEqual([
      ' It should be answered by now.', ' 1 of them should be answered by now.', ' 2 of them should be answered by now.', ' All of them should be answered by now.',
    ]);
  });
  it('are those whose point has passed: the must-haves in one list, the others in a second', async () => {
    await stageIs(fx, p.id, 'development');
    const d = await page(PRE);
    const all = due(PRE, ['before_data']);
    expect(all.length).toBeGreaterThan(3);
    expect(ids(d.mustHaves)).toEqual(all.filter((q) => q.tier === 'must-have').map((q) => q.id));
    expect(ids(d.alsoDue!)).toEqual(all.filter((q) => q.tier !== 'must-have').map((q) => q.id));
    await stageIs(fx, p.id, 'testing');
    expect((await page(IN)).mustHaves.length + (await page(IN)).alsoDue!.length).toBe(due(IN, ['before_data', 'before_use']).length);
  });

  it('leave the lists with any answer and come back when it is withdrawn', async () => {
    await stageIs(fx, p.id, 'development');
    const [first] = (await page(PRE)).alsoDue!;
    await answer(fx, p.id, first.questionId, { status: 'not_yet' });
    expect(ids((await page(PRE)).alsoDue!)).not.toContain(first.questionId);
    await answer(fx, p.id, first.questionId, { status: 'withdrawn' });
    expect(ids((await page(PRE)).alsoDue!)).toContain(first.questionId);
  });

  it('leave out what the personal data answer switches off', async () => {
    await stageIs(fx, p.id, 'development');
    const listed = async () => { const d = await page(PRE); return ids([...d.mustHaves, ...d.alsoDue!]); };
    expect(await listed()).toContain('Q-PP-14');
    await gate(fx, p.id, 'no');
    expect(await listed()).toContain('Q-PP-01');
    expect(await listed()).not.toContain('Q-PP-14');
  });

  it('are the same on the stage page and at the end of the stage', async () => {
    await stageIs(fx, p.id, 'testing');
    for (const st of [PRE, IN, POST]) {
      const own = (await atEnd(st)).summary.mustHaves.find((m) => m.stage === st);
      expect([ids(own?.questions ?? []), ids(own?.others ?? [])], st).toEqual([ids((await page(st)).mustHaves), ids((await page(st)).alsoDue!)]);
    }
  });

  it('are named on both screens, the others folded with their number', async () => {
    await stageIs(fx, p.id, 'development');
    const n = (await page(PRE)).alsoDue!.length;
    for (const t of [await stageText(PRE), await endText(PRE)]) {
      expect(t).toContain('Must-have questions that should be answered by now');
      expect(t).toContain(`${n} more questions should be answered by now`);
    }
  });

  it('are named on the project page where the project has not reached their stage, and counted where it has', async () => {
    await stageIs(fx, p.id, 'concept');
    const overview = async () => (await loadProjectOverview(ctxFor(fx, 'owner'), { orgSlug: fx.org.slug, projectId: p.id, today: '2026-12-30' }))!;
    const inStage = async (stage: typeof PRE | typeof IN | typeof POST) => { const d = await page(stage); return [...ids(d.mustHaves), ...ids(d.alsoDue!)]; };
    expect((await overview()).due).toEqual({ [PRE]: await inStage(PRE), [IN]: [], [POST]: [] });
    await collecting(true);
    const early = due(POST, ['before_data']).filter((q) => q.due !== undefined).map((q) => q.id);
    expect(early).toEqual(['Q-PO-22']);
    const d = await overview();
    const now = await inStage(PRE);
    expect(now.length).toBeGreaterThan(5);
    expect(d.due).toEqual({ [PRE]: now, [IN]: [], [POST]: early });
    const html = renderToStaticMarkup(<ProjectPage data={d} routes={await loadProjectRoutes(ctxFor(fx, 'owner'), { orgSlug: fx.org.slug, projectId: p.id })} />);
    const [before, plate] = [html.slice(0, html.indexOf(`id="${POST}"`)), html.slice(html.indexOf(`id="${POST}"`))];
    const words = 'One question here should be answered already:';
    expect(text(before)).toContain(`questions have no decision. ${now.length} of them should be answered by now.`);
    expect(text(plate)).not.toContain('should be answered by now');
    expect(text(before)).not.toContain('These questions should be answered already:');
    expect(text(plate)).toContain(words);
    expect(text(before)).not.toContain(words);
    expect(plate).toContain(`/stages/${POST}/questions/${early[0]}"`);
    expect(ids((await page(POST)).mustHaves).concat(ids((await page(POST)).alsoDue!))).toEqual(early);
    expect((await atEnd(POST)).summary.mustHaves.find((m) => m.stage === POST)?.others?.map((q) => q.questionId)).toEqual(early);
    expect(ids((await page(IN)).mustHaves).concat(ids((await page(IN)).alsoDue!))).toEqual([]);
    await answer(fx, p.id, early[0], { status: 'done' });
    expect((await overview()).due![POST]).toEqual([]);
  });

  it('are all of them while the form gives no stage, and the project page says why', async () => {
    const overview = async () => (await loadProjectOverview(ctxFor(fx, 'owner'), { orgSlug: fx.org.slug, projectId: p.id, today: '2026-12-30' }))!;
    const said = async () => text(renderToStaticMarkup(<ProjectPage data={await overview()} routes={await loadProjectRoutes(ctxFor(fx, 'owner'), { orgSlug: fx.org.slug, projectId: p.id })} />));
    expect((await page(POST)).mustHaves.length + (await page(POST)).alsoDue!.length).toBe(due(POST, ['before_data', 'before_use', 'in_use']).length);
    expect(await said()).toContain('Your project form gives no development stage, so no question is kept back as not due yet.');
    await stageIs(fx, p.id, 'concept');
    expect(await said()).not.toContain('gives no development stage');
  });
});

describe('answers to confirm', () => {
  it('are a "Yes" with no result, a "Yes" behind a rule with no record, and an exception with no letter', async () => {
    await stageIs(fx, p.id, 'testing');
    await gate(fx, p.id, 'yes');
    await answer(fx, p.id, 'Q-PP-05', { status: 'done' });
    await answer(fx, p.id, 'Q-PP-04', { status: 'partly' });
    await answer(fx, p.id, 'Q-PP-21', { status: 'done' });
    await answer(fx, p.id, 'Q-PP-14', { status: 'partly' }, { extra: { exception: BOXES } });
    await answer(fx, p.id, 'Q-PP-10', { status: 'done', result: 'none' });
    const why = async () => Object.fromEntries((await page(PRE)).toConfirm!.map((c) => [c.questionId, c.why]));
    expect(await why()).toEqual({ 'Q-PP-05': 'result', 'Q-PP-21': 'record', 'Q-PP-14': 'letter' });
    const t = await endText(PRE);
    expect(t).toContain('To confirm');
    for (const words of ['No result is recorded.', 'No record is linked.', 'No letter is linked for the exception or the waiver.']) expect(t).toContain(words);
    expect(await stageText(PRE)).toContain('no letter linked');

    const e = await addEvidence(fx, p.id, { kind: 'file' });
    await answer(fx, p.id, 'Q-PP-05', { status: 'done', result: 'none' });
    await answer(fx, p.id, 'Q-PP-21', { status: 'done' }, { extra: { evidenceIds: [e.id] } });
    await answer(fx, p.id, 'Q-PP-14', { status: 'partly' }, { extra: { evidenceIds: [e.id], exception: { ...BOXES, evidenceId: e.id } } });
    expect(await why()).toEqual({});
    expect(await endText(PRE)).not.toContain('To confirm');
  });

  it('name an exception for a part, which leaves the question open, as well', async () => {
    await stageIs(fx, p.id, 'testing');
    await gate(fx, p.id, 'yes');
    await answer(fx, p.id, 'Q-PP-14', { status: 'partly' }, { extra: { exception: { ...BOXES, covers: 'part' } } });
    expect((await page(PRE)).toConfirm!.map((c) => [c.questionId, c.why])).toEqual([['Q-PP-14', 'letter']]);
  });

  it('are none on a question that the personal data answer switches off', async () => {
    await stageIs(fx, p.id, 'testing');
    await gate(fx, p.id, 'yes');
    await answer(fx, p.id, 'Q-PP-14', { status: 'done' });
    expect((await page(PRE)).toConfirm!.map((c) => c.questionId)).toEqual(['Q-PP-14']);
    await gate(fx, p.id, 'no');
    expect((await page(PRE)).toConfirm!).toEqual([]);
  });
});
