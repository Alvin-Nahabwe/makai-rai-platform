import { randomUUID } from 'node:crypto';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NotNeeded } from '@/components/question/BesideAnswer';
import type { Identity } from '@/lib/auth/identity';
import { questionsInStage, runningContent } from '@/lib/content/loader';
import { documentStatuses } from '@/lib/data/documentStatus';
import { draftSnapshot, issueDocument, listDocuments, previewDocument, readDraftRecord } from '@/lib/data/documents';
import { requestDigest } from '@/lib/data/idempotency';
import { formOnUse, questionsNotAsked } from '@/lib/data/needsUse';
import { loadProjectOverview, stageView } from '@/lib/data/projects';
import { changedSinceSeal, sealPreview } from '@/lib/data/reviews';
import { withOrg } from '@/lib/data/tenant';
import { loadFieldMap, loadFieldMapOf } from '@/lib/documents/fieldMaps';
import { resolveFields } from '@/lib/documents/resolve';
import { buildWorkingReportSummary } from '@/lib/documents/workingReport';
import { eatDate } from '@/lib/followup/overdue';
import { loadHome } from '@/lib/home/load';
import { loadProjectRoutes } from '@/lib/project/routes';
import { questionsNeedingUse } from '@/lib/question/needsUse';
import { loadNextUnanswered } from '@/lib/question/nextUnanswered';
import { loadQuestionPanel } from '@/lib/question/panel';
import { nextApplyingId } from '@/lib/question/route';
import { PROJECT_FORM_COPY } from '@/lib/project/form/copy';
import { USE_COPY } from '@/lib/question/use/copy';
import { loadStagePage } from '@/lib/question/stagePage';
import { notAskedInSeal } from '@/lib/seal/needsUse';
import { loadShellProject } from '@/lib/shell/project';
import { stageStateLine } from '@/lib/shell/project/copy';
import { STATUS_MARK_COPY } from '@/lib/ui/copy';
import type { SealManifest } from '@/types/seal';
import { sessionFor } from '../helpers/authSession';
import { useFixtureContent as publishFixtureContent } from '../helpers/content';
import { resetDb, testDb } from '../helpers/db';
import { answer, decide, end, gate, itemsOf, stageIs, statesUse } from '../helpers/itemSave';
import { addFinding, addProject, addStageReview, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';
import { callRoute, sessionAs } from '../helpers/routeDriver';
import { sealFixture } from '../helpers/sealFixture';

vi.mock('next/navigation', async (orig) => ({ ...(await orig<typeof import('next/navigation')>()), useRouter: () => ({ push() {}, refresh() {}, prefetch() {} }), usePathname: () => '/', useSearchParams: () => new URLSearchParams() }));
vi.mock('next/headers', () => ({ headers: async () => new Headers({ 'x-pathname': '/orgs/x/dashboard' }), cookies: async () => ({ get: () => undefined, getAll: () => [] }) }));
vi.setConfig({ testTimeout: 90_000 });

/**
 * FR-CNT-04, FR-PRJ-01: a project says that nobody has used its system and nobody will. The questions that need a user, and on which nothing
 * was ever recorded, are then not asked, and every page, count and document says so with that reason.
 */
const POST = 'post-processing' as const;
/** One of the questions that need a user. It has a due point, so that every list can name it. */
const Q = 'Q-PO-21';
let fx: OrgFixture;
let p: string;
const owner = () => ({ userId: fx.members.owner.userId, role: 'owner' as const });
const who = () => ({ userId: fx.members.owner.userId, name: fx.members.owner.name } as Identity);
const needing = () => questionsNeedingUse(runningContent()).filter((id) => runningContent().questions.get(id)!.stage === POST);
const notAsked = async () => [...(await withOrg(ctxFor(fx, 'owner'), (tx) => questionsNotAsked(tx, [p]))).get(p) ?? []].sort();
const record = () => withOrg(ctxFor(fx, 'owner'), (tx) => readDraftRecord(tx, p, owner()), { isolationLevel: 'RepeatableRead' });
const planText = async () => {
  const fields = resolveFields(loadFieldMap('mitigation_plan'), draftSnapshot(await record(), 'mitigation_plan', POST), {}).fields;
  return fields.map((f) => f.text ?? '').join('\n');
};

/** What each surface says of `questionId`: 'asked', or the reason why it is not. Nothing here writes, but for the review that a preview needs. */
async function saidOf(questionId: string): Promise<Record<string, string>> {
  const [ctx, today] = [ctxFor(fx, 'owner'), eatDate(new Date())];
  const at = { orgSlug: fx.org.slug, projectId: p };
  const stage = (await loadStagePage(ctx, who().userId, p, POST))!;
  const routes = await loadProjectRoutes(ctx, at);
  const overview = (await loadProjectOverview(ctx, { ...at, today }))!;
  const home = await loadHome(ctx, { userId: who().userId, name: fx.members.owner.name }, { orgSlug: fx.org.slug, welcome: false, today, now: new Date() });
  if (home.variant !== 'recorder' || home.focus === null) throw new Error('Home shows no project');
  const panel = await loadQuestionPanel(ctx, who(), { projectId: p, stage: POST, questionId });
  const review = await testDb.stageReview.findFirst({ where: { projectId: p, stage: POST } }) ?? await addStageReview(fx, p, { stage: POST });
  const before = await sealPreview(ctx, owner(), review.id);
  const page = buildWorkingReportSummary(await record(), runningContent());
  const reason = (kind: string): string => (kind === 'no_use' ? 'nobody' : kind === 'does_not_apply' || kind === 'not_applicable_by_gate' ? 'personal data' : 'asked');
  const word = (asked: boolean): string => (asked ? 'asked' : 'nobody');
  const all = [...stage.mustHaves, ...(stage.alsoDue ?? [])].map((x) => x.questionId);
  const own = page.doesNotApply.find((x) => x.questionId === questionId);
  const plan = await planText();
  return {
    'stage page: the row': reason(stage.rows.find((r) => r.questionId === questionId)!.kind),
    'stage page: the mark': reason(stage.marks[questionId]),
    'stage page: what is due': word(all.includes(questionId)),
    'project page: the mark': reason(routes[POST].stops.find((s) => s.id === questionId)!.kind),
    'project page: no decision': word(routes[POST].noDecision.some((q) => q.id === questionId)),
    'project page: what is due': word(overview.due![POST].includes(questionId)),
    'home: the mark': reason(home.focus.stages.find((x) => x.stage === POST)!.stops.find((s) => s.id === questionId)!.kind),
    'question page': panel.notAsked === true ? 'nobody' : 'asked',
    'before a seal: no decision': word(before.noDecision.includes(questionId)),
    'before a seal: not asked': word(!(before.notAsked ?? []).includes(questionId)),
    'report: does not apply': own === undefined ? 'asked' : own.why.includes('nobody has used the system') ? 'nobody' : own.why,
    'report: what is due': word([...page.mustHaves].some((s) => [...s.questions, ...(s.others ?? [])].some((q) => q.questionId === questionId))),
    'plan: does not apply': new RegExp(`^${questionId}: .*nobody has used the system`, 'm').test(plan) ? 'nobody' : 'asked',
  };
}
/** Each surface that counts, as the number of questions of the stage with no answer. */
async function counts(): Promise<Record<string, number>> {
  const [ctx, today] = [ctxFor(fx, 'owner'), eatDate(new Date())];
  sessionFor(fx.members.owner.userId);
  const stage = (await stageView(ctx, p, today))[POST];
  return {
    'project page': stage.noDecision, 'project page: the rest': stage.questions - stage.notApplicableByGate - Object.values(stage.byStatus).reduce((a, b) => a + b, 0),
    menu: (await loadShellProject(who(), { slug: fx.org.slug, id: p }))!.stages.find((x) => x.stage === POST)!.noDecision,
    'project page: the list': (await loadProjectRoutes(ctx, { orgSlug: fx.org.slug, projectId: p }))[POST].noDecision.length,
    'stage page': (await loadStagePage(ctx, who().userId, p, POST))!.rows.filter((r) => r.kind === 'none').length,
    'before a seal': (await sealPreview(ctx, owner(), (await testDb.stageReview.findFirst({ where: { projectId: p, stage: POST } }) ?? await addStageReview(fx, p, { stage: POST })).id)).noDecision.length,
  };
}
const every = (said: Record<string, unknown>, value: unknown) => Object.fromEntries(Object.keys(said).map((k) => [k, value]));

beforeEach(async () => {
  await resetDb(); await publishFixtureContent('0.0.8-fixture');
  fx = await buildOrg(); p = (await addProject(fx)).id;
  // Every due point has passed for a retired system, so that what is due shows. It was tested first: one that was retired from the start was used.
  await stageIs(fx, p, 'testing'); await stageIs(fx, p, 'retired');
});

describe('nobody has used the system and nobody will', () => {
  it('does not make a stage without an answer look started in the menu', async () => {
    const inMenu = async () => { const s = (await loadShellProject(who(), { slug: fx.org.slug, id: p }))!.stages.find((x) => x.stage === POST)!; return stageStateLine(s, false); };
    expect(await inMenu()).toBe('No decisions');
    await statesUse(fx, p, 'nobody');
    expect(await inMenu()).toBe('No decisions');
    await answer(fx, p, 'Q-PO-03', { status: 'not_yet' });
    expect(await inMenu()).toMatch(/^\d+ questions · \d+ with no decision$/);
  });

  it('is counted in the menu only for the stage that holds the questions', async () => {
    await statesUse(fx, p, 'nobody');
    await answer(fx, p, 'Q-IP-01', { status: 'not_yet' });
    const stages = (await loadShellProject(who(), { slug: fx.org.slug, id: p }))!.stages;
    expect(stages.map((s) => [s.stage, stageStateLine(s, false) === 'No decisions'])).toEqual([['pre-processing', true], ['in-processing', false], [POST, true]]);
  });

  it('leaves a question that needs a user unasked on every surface, with that reason, also in a project that uses personal data', async () => {
    await gate(fx, p, 'yes');
    const asked = await saidOf(Q);
    // The one surface that lists only what is not asked says the same as the others when it is silent.
    expect(asked).toEqual(every(asked, 'asked'));
    await statesUse(fx, p, 'nobody');
    const said = await saidOf(Q);
    expect(said).toEqual(every(said, 'nobody'));
    const other = await saidOf('Q-PO-03');
    expect(other).toEqual(every(other, 'asked'));
  });

  it('is counted alike everywhere, and Next passes over such a question', async () => {
    const all = questionsInStage(runningContent(), POST).length;
    const before = await counts();
    expect(before).toEqual(every(before, all));
    await statesUse(fx, p, 'nobody');
    const after = await counts();
    expect(after).toEqual(every(after, all - needing().length));
    const order = questionsInStage(runningContent(), POST).map((q) => q.id);
    const [previous, next] = [order[order.indexOf(Q) - 1], order.slice(order.indexOf(Q) + 1).find((id) => !needing().includes(id))];
    expect(needing()).not.toContain(previous);
    expect(await loadNextUnanswered(ctxFor(fx, 'owner'), p, POST, previous)).toBe(next);
    expect((await loadQuestionPanel(ctxFor(fx, 'owner'), who(), { projectId: p, stage: POST, questionId: previous })).position.nextId).toBe(next);
    expect(nextApplyingId((await loadStagePage(ctxFor(fx, 'owner'), who().userId, p, POST))!.rows, previous)).toBe(next);
  });

  it.each([['yes'], ['undecided'], [null]] as const)('has no effect as "%s"', async (use) => {
    await statesUse(fx, p, use);
    expect(await notAsked()).toEqual([]);
  });

  it('has no effect once the form has said "Deployed", also after it says something else', async () => {
    await stageIs(fx, p, 'deployed'); await stageIs(fx, p, 'retired'); await statesUse(fx, p, 'nobody');
    expect(await notAsked()).toEqual([]);
    const said = await saidOf(Q);
    expect(said).toEqual(every(said, 'asked'));
  });

  it('has no effect for a system that was retired before the platform kept its stages', async () => {
    const old = (await addProject(fx)).id;
    await stageIs(fx, old, 'retired'); await statesUse(fx, old, 'nobody');
    expect((await withOrg(ctxFor(fx, 'owner'), (tx) => questionsNotAsked(tx, [old]))).get(old) ?? new Set()).toEqual(new Set());
    const review = await addStageReview(fx, old, { stage: POST });
    expect(notAskedInSeal(await manifestOf((await sealFixture(fx, review.id, { projectId: old })).id))).toEqual(new Set());
  });

  it('takes one of the three answers and nothing else', async () => {
    sessionAs(fx.members.owner.userId);
    const said = async (useOfSystem: unknown) => (await callRoute('app/api/v1/orgs/[slug]/projects/[id]/route.ts', 'PATCH', { slug: fx.org.slug, params: { id: p }, body: { requestId: randomUUID(), useOfSystem } })).status;
    expect([await said('maybe'), await said(true), await said('undecided')]).toEqual([422, 422, 200]);
  });

  it('is worked out for each project from its own records', async () => {
    const other = (await addProject(fx)).id;
    await stageIs(fx, other, 'testing');
    await answer(fx, other, Q, { status: 'done' });
    await statesUse(fx, p, 'nobody'); await statesUse(fx, other, 'nobody');
    const of = await withOrg(ctxFor(fx, 'owner'), (tx) => questionsNotAsked(tx, [p, other]));
    expect([of.get(p)!.has(Q), of.get(other)!.has(Q)]).toEqual([true, false]);
    expect(of.get(other)!.size).toBe(needing().length - 1);
  });

  it('counts for a system that a person says was retired without ever being in use', async () => {
    const DETAILS = 'app/api/v1/orgs/[slug]/projects/[id]/route.ts';
    const never = (await addProject(fx)).id;
    sessionAs(fx.members.owner.userId);
    expect((await callRoute(DETAILS, 'PATCH', { slug: fx.org.slug, params: { id: never }, body: { requestId: randomUUID(), developmentStage: 'retired', useOfSystem: 'nobody' } })).status).toBe(200);
    expect([...(await withOrg(ctxFor(fx, 'owner'), (tx) => questionsNotAsked(tx, [never]))).get(never)!].sort()).toEqual(needing().sort());
  });

  it('is asked by the form only under questions that depend on it, with whether the system was in use before', async () => {
    const asked = (id: string | null) => withOrg(ctxFor(fx, 'owner'), (tx) => formOnUse(tx, id));
    expect([await asked(null), await asked(p)]).toEqual([{ everInUse: false }, { everInUse: false }]);
    await stageIs(fx, p, 'deployed'); await stageIs(fx, p, 'testing');
    expect(await asked(p)).toEqual({ everInUse: true });
    await publishFixtureContent('0.0.7-fixture');
    expect([await asked(null), await asked(p)]).toEqual([undefined, undefined]);
  });

  it('tells the form which of its questions were answered "Not yet", by their current answer', async () => {
    const listed = () => withOrg(ctxFor(fx, 'owner'), async (tx) => (await formOnUse(tx, p))?.notYet?.map((q) => q.id));
    expect(await listed()).toBeUndefined();
    const [a, b, c] = needing();
    await answer(fx, p, a, { status: 'not_yet' }); await answer(fx, p, b, { status: 'done' }); await answer(fx, p, c, { status: 'not_yet' });
    await answer(fx, p, 'Q-PO-03', { status: 'not_yet' });
    expect(await listed()).toEqual([a, c]);
    await answer(fx, p, a, { status: 'not_applicable' }); await answer(fx, p, c, { status: 'withdrawn' }); await answer(fx, p, b, { status: 'not_yet' });
    expect(await listed()).toEqual([b]);
    // Another project's answers are its own, and the page draws the list.
    const other = (await addProject(fx)).id;
    expect(await withOrg(ctxFor(fx, 'owner'), (tx) => formOnUse(tx, other))).toEqual({ everInUse: false });
    await stageIs(fx, p, 'testing'); await statesUse(fx, p, 'nobody');
    sessionFor(fx.members.owner.userId);
    const { default: Edit } = await import('@/app/(authenticated)/orgs/[slug]/projects/[id]/edit/page');
    expect(renderToStaticMarkup(await Edit({ params: Promise.resolve({ slug: fx.org.slug, id: p }) }))).toMatch(new RegExp(`<div id="useOfSystem-not-yet"[^]*?href="/orgs/[^/"]*/projects/${p}/stages/${POST}/questions/${b}"`));
  });

  it('is asked on the page for changing a project, and named on the page of each question it sets aside', async () => {
    sessionFor(fx.members.owner.userId);
    const { default: Edit } = await import('@/app/(authenticated)/orgs/[slug]/projects/[id]/edit/page');
    expect(renderToStaticMarkup(await Edit({ params: Promise.resolve({ slug: fx.org.slug, id: p }) }))).toContain('id="useOfSystem"');
    await statesUse(fx, p, 'nobody');
    await stageIs(fx, p, 'deployed'); await stageIs(fx, p, 'testing');
    const again = renderToStaticMarkup(await Edit({ params: Promise.resolve({ slug: fx.org.slug, id: p }) }));
    expect(again).toMatch(/<option value="nobody" selected="">/);
    expect(again).toContain(PROJECT_FORM_COPY.preview.noEffect.replaceAll('"', '&quot;'));
    p = (await addProject(fx)).id; await stageIs(fx, p, 'testing'); await statesUse(fx, p, 'nobody');
    const { default: Question } = await import('@/app/(authenticated)/orgs/[slug]/projects/[id]/stages/[stage]/questions/[questionId]/page');
    const says = async (questionId: string) => renderToStaticMarkup(await Question({ params: Promise.resolve({ slug: fx.org.slug, id: p, stage: POST, questionId }), searchParams: Promise.resolve({}) })).includes('data-not-needed');
    for (const q of questionsInStage(runningContent(), POST)) expect([q.id, await says(q.id)]).toEqual([q.id, needing().includes(q.id)]);
    sessionFor(fx.members.viewer.userId);
    expect(renderToStaticMarkup(await Question({ params: Promise.resolve({ slug: fx.org.slug, id: p, stage: POST, questionId: Q }), searchParams: Promise.resolve({}) }))).toContain(USE_COPY.notNeeded(false));
  });

  it('comes and goes with the statement, and an update of it alone is kept as a fact', async () => {
    for (const [use, n] of [['nobody', needing().length], ['yes', 0], ['nobody', needing().length]] as const) {
      await statesUse(fx, p, use);
      expect(await notAsked()).toHaveLength(n);
    }
    expect((await testDb.projectFact.findMany({ where: { projectId: p, fact: 'use_of_system' }, orderBy: { number: 'asc' } })).map((f) => f.value)).toEqual(['nobody', 'yes', 'nobody']);
  });

  it('takes an answer to such a question, which then counts', async () => {
    await statesUse(fx, p, 'nobody');
    await answer(fx, p, Q, { status: 'not_yet' });
    const said = await saidOf(Q);
    expect(said['stage page: the row']).toBe('asked');
    expect((await itemsOf(fx, p)).some((i) => i.questionId === Q && i.state.state === 'open')).toBe(true);
    expect(await notAsked()).not.toContain(Q);
  });
});

/** Each way to record something on the question, one of each kind. */
const RECORDS: ReadonlyArray<readonly [string, () => Promise<unknown>]> = [
  ['an answer', () => answer(fx, p, Q, { status: 'done' })],
  ['an answer "Not yet", which opens a finding', () => answer(fx, p, Q, { status: 'not_yet' })],
  ['an answer that was withdrawn', async () => { await answer(fx, p, Q, { status: 'done' }); await answer(fx, p, Q, { status: 'withdrawn' }); }],
  ['a finding that a person raised on it', () => addFinding(fx, p, { stage: POST, source: 'team', questionId: Q })],
  ['a record that it cannot be found out', () => decide(fx, p, Q, 'cannot_establish')],
  ['such a record that was ended', async () => { const d = await decide(fx, p, Q, 'cannot_establish'); await end(fx, p, idOf(d)); }],
];
const manifestOf = async (sealId: string) => JSON.parse(Buffer.from((await testDb.seal.findUniqueOrThrow({ where: { id: sealId } })).manifest).toString('utf8')) as SealManifest;
const idOf = (d: unknown): string => { const v = (d as { value: { id: string } | Array<{ id: string }> }).value; return Array.isArray(v) ? v[0].id : v.id; };

describe('a question on which something was recorded stays asked', () => {
  it.each(RECORDS)('%s: by the rows of the project and by its seal alike', async (_name, make) => {
    await make();
    await statesUse(fx, p, 'nobody');
    expect(await notAsked()).toEqual(needing().filter((id) => id !== Q).sort());
    const review = await addStageReview(fx, p, { stage: POST });
    const seal = await sealFixture(fx, review.id, { projectId: p });
    expect([...notAskedInSeal(await manifestOf(seal.id))].sort()).toEqual(await notAsked());
  });
  it('and the seal of another stage names none of them', async () => {
    await statesUse(fx, p, 'nobody');
    const review = await addStageReview(fx, p, { stage: 'in-processing' });
    expect([...notAskedInSeal(await manifestOf((await sealFixture(fx, review.id, { projectId: p })).id))]).toEqual([]);
  });
});

describe('a document', () => {
  it('names the day of its seal and the statement with the person who made it, whatever the form says later', async () => {
    sessionAs(fx.members.admin.userId);
    const saved = await callRoute('app/api/v1/orgs/[slug]/projects/[id]/route.ts', 'PATCH', { slug: fx.org.slug, params: { id: p }, body: { requestId: randomUUID(), useOfSystem: 'nobody' } });
    expect(saved.status).toBe(200);
    const review = await addStageReview(fx, p, { stage: POST });
    const seal = await sealFixture(fx, review.id, { projectId: p });
    await statesUse(fx, p, 'yes');
    const { text } = await previewDocument(ctxFor(fx, 'owner'), owner(), { projectId: p, reviewId: review.id, sealId: seal.id, documentType: 'mitigation_plan', typedFields: {} });
    expect(text).toMatch(new RegExp(`^${Q}: .*Does not apply: when this stage was sealed on \\d+ \\w+ \\d{4}, the project form said that nobody has used the system and nobody will\\.`, 'm'));
    expect(text).toMatch(/Use: nobody has used the system and nobody will, stated on \d+ \w+ \d{4} by Fixture /);
  });

  it('prints each of the three answers, and nothing where none was given', async () => {
    const line = async () => /Use: [^\n]*?\./.exec(await planText())?.[0] ?? null;
    expect(await line()).toBeNull();
    for (const [use, words] of [['yes', 'somebody has used the system or will'], ['undecided', 'the team has not decided yet whether anybody will use the system'], ['nobody', 'nobody has used the system and nobody will']] as const) {
      await statesUse(fx, p, use);
      expect(await line()).toBe(`Use: ${words}.`);
    }
  });

  it('says that the stage was not asked in a draft', async () => {
    await statesUse(fx, p, 'nobody');
    expect(await planText()).toMatch(new RegExp(`^${Q}: .*Does not apply: the project form says that nobody has used the system and nobody will\\.`, 'm'));
  });
});

describe('the fields of a document that print a question or list what has no answer', () => {
  const field = async (type: 'model_card' | 'mitigation_plan', of: 'in-processing' | typeof POST, layout: string, id: string) =>
    resolveFields(loadFieldMapOf(type, layout), draftSnapshot(await record(), type, of), {}).fields.find((f) => f.fieldId === id)!.text ?? '';

  it('the model card says it in the place of the answer', async () => {
    const monitored = () => field('model_card', 'in-processing', '0.0.8-fixture', 'MC-28');
    expect(await monitored()).not.toContain('nobody will');
    await statesUse(fx, p, 'nobody');
    expect(await monitored()).toContain('Does not apply: the project form says that nobody has used the system and nobody will.');
  });

  it('a second field that prints the same question points to the first', async () => {
    await statesUse(fx, p, 'nobody');
    const map = loadFieldMapOf('model_card', '0.0.8-fixture');
    const again = { ...map, fields: [...map.fields, { ...map.fields.find((f) => f.fieldId === 'MC-28')!, fieldId: 'MC-99' }] };
    const text = resolveFields(again, draftSnapshot(await record(), 'model_card', 'in-processing'), {}).fields.find((f) => f.fieldId === 'MC-99')!.text ?? '';
    expect(text).toContain('See MC-28');
    expect(text).not.toContain('nobody will');
  });

  it.each([['retired'], ['testing']] as const)('the plan names each once, as not asked, and counts it nowhere, for a system in the stage "%s"', async (stage) => {
    p = (await addProject(fx)).id;
    await stageIs(fx, p, 'testing');
    if (stage === 'retired') await stageIs(fx, p, 'retired');
    const all = questionsInStage(runningContent(), POST);
    const ofUsers = all.filter((x) => needing().includes(x.id));
    const checks = (of: typeof all) => of.filter((x) => x.answerParts?.some((a) => a.id === 'result')).length;
    const [waits, checked] = [ofUsers.filter((x) => x.due !== undefined || x.tier === 'must-have').length, checks(ofUsers)];
    expect([waits > 0, checked > 0]).toEqual([true, true]);
    const read = async () => {
      const plan = await planText();
      const n = (what: RegExp) => Number(what.exec(plan)?.[1] ?? 0);
      return { waits: n(/(\d+) questions? that should be answered by now/) + n(/(\d+) questions? (?:is|are) not due yet/), checks: n(/Of the (\d+) questions? in this stage that asks? what a check showed/), named: ofUsers.map((x) => plan.split(x.id).length - 1) };
    };
    const before = await read();
    expect(before.checks).toBe(checks(all));
    await statesUse(fx, p, 'nobody');
    expect(await read()).toEqual({ waits: before.waits - waits, checks: before.checks - checked, named: ofUsers.map(() => 1) });
  });

  it('the list of questions with no decision leaves them out', async () => {
    const listed = async () => { const text = await field('mitigation_plan', POST, '0.0.1-fixture', 'MP-07'); return [Q, 'Q-PO-03'].map((q) => text.includes(`${q}: `)); };
    expect(await listed()).toEqual([true, true]);
    await statesUse(fx, p, 'nobody');
    expect(await listed()).toEqual([false, true]);
  });
});

describe('after a stage was sealed', () => {
  /** A seal of the stage and of the one before it, and the documents made from them. */
  const setUp = async () => {
    const make = async (stage: 'post-processing' | 'in-processing' | 'pre-processing') => { const r = await addStageReview(fx, p, { stage }); return { reviewId: r.id, sealId: (await sealFixture(fx, r.id, { projectId: p })).id }; };
    const issue = async (s: { reviewId: string; sealId: string }, documentType: 'mitigation_plan' | 'model_card') => {
      const a = { projectId: p, ...s, documentType, typedFields: {}, requestId: randomUUID() };
      return (await issueDocument(ctxFor(fx, 'owner'), owner(), a, requestDigest({ path: { id: p, reviewId: s.reviewId }, body: { ...a } }))).value.id;
    };
    const post = await make(POST);
    return { review: post.reviewId, plan: await issue(post, 'mitigation_plan'), card: await issue(await make('in-processing'), 'model_card') };
  };
  const stale = async (id: string) => (await documentStatuses(ctxFor(fx, 'owner'), p, await listDocuments(ctxFor(fx, 'owner'), { projectId: p }))).get(id)!.statesChanged;
  const changed = async (review: string) => (await changedSinceSeal(ctxFor(fx, 'owner'), review))?.changedQuestions ?? [];

  it('a new statement marks the documents that tell of it, and names the questions on the review', async () => {
    const s = await setUp();
    expect([await stale(s.plan), await stale(s.card), await changed(s.review)]).toEqual([false, false, []]);
    await statesUse(fx, p, 'nobody');
    expect([await stale(s.plan), await stale(s.card)]).toEqual([true, true]);
    expect(await changed(s.review)).toEqual([...needing()].sort());
  });

  it('a question that needs a user only in a later version is no change of the sealed stage', async () => {
    const s = await setUp();
    const sealed = needing();
    await publishFixtureContent('0.0.9-fixture');
    expect(needing()).toEqual(expect.arrayContaining([...sealed, 'Q-PO-02']));
    const before = await changed(s.review);
    await statesUse(fx, p, 'nobody');
    expect((await changed(s.review)).filter((id) => !before.includes(id)).sort()).toEqual([...sealed].sort());
  });

  it('a question that is no longer in the questions is not named, whatever the statement says', async () => {
    const s = await setUp();
    await publishFixtureContent('0.0.9-fixture');
    const { questions } = runningContent() as unknown as { questions: Map<string, unknown> };
    const gone = questions.get(Q);
    questions.delete(Q);
    try {
      await statesUse(fx, p, 'nobody');
      const named = await changed(s.review);
      expect(named).toContain('Q-PO-01');
      expect(named).not.toContain(Q);
    } finally { questions.set(Q, gone); }
  });

  it('a statement that a seal holds goes with the seal, and taking it back is a change', async () => {
    await statesUse(fx, p, 'nobody');
    const s = await setUp();
    expect([await stale(s.plan), await stale(s.card), await changed(s.review)]).toEqual([false, false, []]);
    // The system comes into use. The form still holds the statement, which does not count any more.
    await stageIs(fx, p, 'deployed');
    expect([await stale(s.plan), await changed(s.review)]).toEqual([true, [...needing()].sort()]);
    await answer(fx, p, Q, { status: 'done' });
    expect(await changed(s.review)).toEqual([...needing()].sort());
  });
});

it('the page of such a question says to each reader what holds for them, and still takes an answer', () => {
  const said = (canWrite: boolean) => renderToStaticMarkup(<NotNeeded canWrite={canWrite} projectHref="/p" />).replace(/<[^>]+>/g, '');
  expect(said(true)).toBe('The project form says that nobody has used the system and nobody will. So you do not need to answer this question. If you do, your answer counts. See the project page');
  expect(said(false)).toBe('The project form says that nobody has used the system and nobody will. So the team does not need to answer this question. See the project page');
});

it('the words beside the mark name the statement and not the personal data question', () => {
  expect(STATUS_MARK_COPY.no_use).toContain('nobody uses the system');
  expect(STATUS_MARK_COPY.no_use).not.toContain('personal data');
});
