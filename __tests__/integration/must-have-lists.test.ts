import { randomUUID } from 'node:crypto';
import { renderToStaticMarkup } from 'react-dom/server';
import type { OrgRole } from '@prisma/client';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { OrgContext } from '@/lib/data/tenant';
import { saveDecision } from '@/lib/data/decisions';
import { issueDocument, previewDocument } from '@/lib/data/documents';
import { checkSeal } from '@/lib/data/seals';
import { requestDigest } from '@/lib/data/idempotency';
import { loadContent, questionsInStage } from '@/lib/content/loader';
import type { SaveDecisionRequest } from '@/types/api';
import { STAGES, type Stage } from '@/types/record';
import { resetDb, testDb } from '../helpers/db';
import { publishOnly } from '../helpers/publishedContent';
import { addDecision, addProject, addStageReview, buildOrg, ctxFor, type FixtureDecision, type OrgFixture } from '../helpers/recordFixture';
import { sealFixture } from '../helpers/sealFixture';

/**
 * The must-have questions with no answer, from saved rows to the drawn pages, on the real content bundle (5.3.0 running): the
 * stage page, the end-of-stage screen and the working report are the route's own page functions, so a page that forgets to
 * hand the list on fails here. Only the session is stood in for. Also what a withdrawn answer counts as on the project page.
 */
vi.unmock('@/lib/content/root');
// These lists belong to content without types of findings, so 5.3.0 runs here whatever the repository runs.
vi.mock('@/lib/content/loader', async (original) => {
  const real = await original<typeof import('@/lib/content/loader')>();
  return { ...real, runningContent: () => real.loadContent('5.3.0') };
});
vi.mock('next/navigation', async (original) => ({
  ...(await original<typeof import('next/navigation')>()), useRouter: () => ({ push() {}, refresh() {} }), usePathname: () => '/x',
}));
const viewer = vi.hoisted(() => ({ ctx: null as unknown, userId: '' }));
vi.mock('@/lib/auth/identity', () => ({ requireIdentity: async () => ({ userId: viewer.userId }) }));
vi.mock('@/lib/auth/context', () => ({ requireOrgContextFor: async () => viewer.ctx as OrgContext }));

const StagePage = (await import('@/app/(authenticated)/orgs/[slug]/projects/[id]/stages/[stage]/page')).default;
const StageEndPage = (await import('@/app/(authenticated)/orgs/[slug]/projects/[id]/stages/[stage]/end/page')).default;
const ReportPage = (await import('@/app/(authenticated)/orgs/[slug]/projects/[id]/report/page')).default;
const FindingsPage = (await import('@/app/(authenticated)/orgs/[slug]/projects/[id]/findings/page')).default;
const { composeWorkingReport } = await import('@/lib/documents/render/workingReport');
const { readWorkingReport } = await import('@/lib/data/workingReport');
const { loadProjectOverview } = await import('@/lib/data/projects');
const { hasOpenWork } = await import('@/components/project/firstUse');
const { eatDate } = await import('@/lib/followup/overdue');

const CV = 'fv_5_3_0';
const content = loadContent('5.3.0');
const mustHaves = (st: Stage): string[] => questionsInStage(content, st).filter((q) => q.tier === 'must-have').map((q) => q.id);
const GATE = [...content.questions.values()].find((q) => q.type === 'gate')!.id;
const decidedByGate = [...content.questions.values()].filter((q) => q.condition !== undefined).map((q) => q.id);

let restore: () => Promise<void>;
beforeAll(async () => { restore = await publishOnly('5.3.0'); });
afterAll(() => restore());

let fx: OrgFixture;
let project: { id: string };
beforeEach(async () => {
  await resetDb();
  fx = await buildOrg();
  project = await addProject(fx);
  as('assessor');
});
const as = (role: OrgRole): void => { viewer.ctx = ctxFor(fx, role); viewer.userId = fx.members[role].userId; };
const decide = (questionId: string, over: Partial<FixtureDecision> = {}) =>
  addDecision(fx, project.id, { stage: content.questions.get(questionId)!.stage, questionId, contentVersionId: CV, ...over });
const withdraw = (questionId: string) => decide(questionId, { status: 'withdrawn', withdrawalCode: 'duplicate' });
const developmentStage = (v: 'concept' | 'development') => testDb.projectMetadata.create({ data: { orgId: fx.org.id, projectId: project.id, developmentStage: v } });

const at = (stage: Stage) => ({ params: Promise.resolve({ slug: fx.org.slug, id: project.id, stage }), searchParams: Promise.resolve({}) });
const stageHtml = async (st: Stage): Promise<string> => renderToStaticMarkup(await StagePage(at(st)));
const endHtml = async (st: Stage): Promise<string> => renderToStaticMarkup(await StageEndPage(at(st)));
const reportHtml = async (): Promise<string> =>
  renderToStaticMarkup(await ReportPage({ params: Promise.resolve({ slug: fx.org.slug, id: project.id }), searchParams: Promise.resolve({}) }));
/** A page's words without its markup: a defined term sits in its own element inside a sentence. */
const wordsOf = (html: string): string => html.replace(/<[^>]*>/g, '');
const findingsHtml = async (): Promise<string> =>
  renderToStaticMarkup(await FindingsPage({ params: Promise.resolve({ slug: fx.org.slug, id: project.id }), searchParams: Promise.resolve({}) }));
const pdfText = async (): Promise<string> => {
  const { record, content: running } = await readWorkingReport(viewer.ctx as OrgContext, { userId: viewer.userId, role: 'assessor' }, project.id);
  return composeWorkingReport(record, running, 'summary').pages[0].plainText;
};
/** The listed questions of a page, by stage, read from its links. */
const listed = (h: string): Partial<Record<Stage, string[]>> => Object.fromEntries(
  [...h.matchAll(/<ul[^>]*data-must-haves="([^"]*)"[^>]*>([\s\S]*?)<\/ul>/g)].map((m) => [m[1], [...m[2].matchAll(/href="[^"]*\/questions\/([^"]+)"/g)].map((x) => x[1])]),
);
/** The same from the PDF's plain text: the codes of the lines under each heading that names must-have questions. */
const listedInPdf = (text: string): string[][] =>
  text.split('\n\n').filter((b) => b.startsWith('Must-have questions with no answer: ')).map((b) => b.split('\n').slice(1).filter((l) => l !== '').map((l) => l.split(' ')[0]));

/** Every surface of a stage against one expectation. */
async function expectEverywhere(st: Stage, ids: readonly string[]): Promise<void> {
  const want = ids.length === 0 ? undefined : ids;
  expect(listed(await stageHtml(st))[st], `stage page ${st}`).toEqual(want);
  expect(listed(await endHtml(st))[st], `end screen ${st}`).toEqual(want);
  expect(listed(await reportHtml())[st], `report ${st}`).toEqual(want);
}

describe('the must-have lists on the pages themselves', () => {
  it('a new project: every must-have of every stage, on each page and in the PDF; neither screen says nothing is open', async () => {
    for (const st of STAGES) {
      await expectEverywhere(st, mustHaves(st));
      expect(wordsOf(await endHtml(st))).not.toContain('This stage has no open finding.');
    }
    expect(wordsOf(await reportHtml())).not.toContain('No finding is open.');
    expect(listedInPdf(await pdfText())).toEqual(STAGES.map(mustHaves));
  });

  it('an answered must-have leaves the list and a withdrawn one comes back', async () => {
    const [first, second] = mustHaves('pre-processing');
    await decide(first);
    await decide(second, { status: 'partly' });
    await expectEverywhere('pre-processing', mustHaves('pre-processing').slice(2));
    await withdraw(first);
    const want = mustHaves('pre-processing').filter((id) => id !== second);
    await expectEverywhere('pre-processing', want);
    expect(listedInPdf(await pdfText())[0]).toEqual(want);
  });

  it('the personal data answer: No leaves its two questions out, a withdrawn No brings them back', async () => {
    await decide(GATE, { status: null, scopeAnswer: 'no' });
    const without = mustHaves('pre-processing').filter((id) => !decidedByGate.includes(id));
    expect(without).toHaveLength(mustHaves('pre-processing').length - 2);
    await expectEverywhere('pre-processing', without);
    expect(listedInPdf(await pdfText())[0]).toEqual(without);
    await withdraw(GATE);
    await expectEverywhere('pre-processing', mustHaves('pre-processing'));
    expect(listedInPdf(await pdfText())[0]).toEqual(mustHaves('pre-processing'));
  });

  it('a stage that does not apply to the project yet has no list, also when it holds an answer', async () => {
    await developmentStage('concept');
    await decide(mustHaves('post-processing')[0]);
    await expectEverywhere('pre-processing', mustHaves('pre-processing'));
    for (const st of ['in-processing', 'post-processing'] as const) {
      await expectEverywhere(st, []);
      expect(await stageHtml(st)).not.toContain('must-haves');
      expect(await endHtml(st)).not.toContain('must-haves');
      expect(await endHtml(st)).toContain('<p>By its development status, this project has not reached this stage yet.</p>');
      expect(wordsOf(await endHtml(st))).not.toContain('This stage has no open finding.');
    }
    expect(listedInPdf(await pdfText())).toEqual([mustHaves('pre-processing')]);
  });

  it('every must-have answered and good practice not: no list, and both screens say in the same words that nothing is open', async () => {
    for (const st of STAGES) for (const id of mustHaves(st)) await decide(id);
    for (const st of STAGES) {
      await expectEverywhere(st, []);
      expect(wordsOf(await endHtml(st))).toContain('This stage has no open finding.');
    }
    expect(wordsOf(await reportHtml())).toContain('No finding is open.');
    expect(await pdfText()).toContain('\nNo finding is open.\n');
  });

  it('a person who may only read sees the same lists, and an archived project still shows them', async () => {
    as('viewer');
    await expectEverywhere('in-processing', mustHaves('in-processing'));
    await testDb.project.update({ where: { id: project.id }, data: { archivedAt: new Date() } });
    await expectEverywhere('in-processing', mustHaves('in-processing'));
  });
});

describe('the lists raise nothing, block nothing and change no seal', () => {
  it('a stage with unanswered must-haves can be sealed, no finding is raised, and the sealed stage still lists them', async () => {
    const [answered, ...open] = mustHaves('pre-processing');
    await decide(answered);
    await expectEverywhere('pre-processing', open);
    const review = await addStageReview(fx, project.id, { stage: 'pre-processing' });
    const seal = await sealFixture(fx, review.id, { projectId: project.id });
    const manifest = async () => Buffer.from((await testDb.seal.findUniqueOrThrow({ where: { id: seal.id } })).manifest).toString('utf8');
    const sealed = await manifest();
    await expectEverywhere('pre-processing', open);
    expect(sealed).toContain(answered);
    expect(sealed).not.toMatch(/must.?haves/i);   // the seal's own bytes know nothing of the list
    expect(await manifest()).toBe(sealed);
    expect(await checkSeal(ctxFor(fx, 'viewer'), seal.id)).toMatchObject({ kind: 'valid' });
    expect(await testDb.finding.count({ where: { projectId: project.id } })).toBe(0);
  });

  it('with must-haves unanswered the findings page shows no finding, and a data card is still issued from the sealed stage', async () => {
    const [answered, ...open] = mustHaves('pre-processing');
    await decide(answered);
    const review = await addStageReview(fx, project.id, { stage: 'pre-processing' });
    const sealId = (await sealFixture(fx, review.id, { projectId: project.id })).id;
    await expectEverywhere('pre-processing', open);
    expect(await findingsHtml()).not.toMatch(/href="[^"]*\/findings\/[0-9a-f-]{36}/);
    const body = { requestId: randomUUID(), documentType: 'data_card' as const, sealId, typedFields: {} };
    const admin = { userId: fx.members.admin.userId, role: 'admin' as const };
    const digest = requestDigest({ path: { id: project.id, reviewId: review.id }, body });
    const { value } = await issueDocument(ctxFor(fx, 'admin'), admin, { ...body, projectId: project.id, reviewId: review.id }, digest);
    const issued = await testDb.issuedDocument.findUniqueOrThrow({ where: { id: value.id } });
    expect(issued.plainText).not.toMatch(/Must-have questions with no/);
    expect(await testDb.finding.count({ where: { projectId: project.id } })).toBe(0);
  });

  it('a must-have saved as Not yet with a reason leaves the list, and the findings page shows its question', async () => {
    const [id, ...rest] = mustHaves('pre-processing');
    const b: SaveDecisionRequest = {
      requestId: randomUUID(), stage: 'pre-processing', questionId: id, baseVersionNumber: null, status: 'not_yet', scopeAnswer: null,
      optionsInPlace: [], reasonCode: 'ny_planned_later', reason: 'Planned for the next round', decidedBy: { kind: 'member', userId: viewer.userId },
      declaredDate: '2026-11-20', evidenceIds: [],
    };
    expect(await testDb.finding.count({ where: { projectId: project.id } })).toBe(0);
    await saveDecision(viewer.ctx as OrgContext, { userId: viewer.userId, role: 'assessor' }, { ...b, projectId: project.id }, requestDigest({ path: { id: project.id }, body: b }));
    await expectEverywhere('pre-processing', rest);
    expect(listedInPdf(await pdfText())[0]).toEqual(rest);
    const [finding] = await testDb.finding.findMany({ where: { projectId: project.id }, include: { lines: true } });
    expect(finding.lines.map((l) => l.questionId)).toEqual([id]);
    expect(await findingsHtml()).toMatch(/href="[^"]*\/findings\/[0-9a-f-]{36}/);
  });

  it('the mitigation plan still names every question with no decision, good practice too', async () => {
    const all = questionsInStage(content, 'in-processing');
    const open = [all.find((q) => q.tier === 'must-have')!, ...all.filter((q) => q.tier !== 'must-have').slice(0, 2)];
    for (const q of all) if (!open.includes(q)) await decide(q.id);
    await expectEverywhere('in-processing', [open[0].id]);
    const review = await addStageReview(fx, project.id, { stage: 'in-processing' });
    const sealId = (await sealFixture(fx, review.id, { projectId: project.id })).id;
    const admin = { userId: fx.members.admin.userId, role: 'admin' as const };
    const { text } = await previewDocument(ctxFor(fx, 'admin'), admin, { projectId: project.id, reviewId: review.id, sealId, documentType: 'mitigation_plan', typedFields: {} });
    const block = text.slice(text.indexOf('Questions of this stage with no decision'));
    expect(text).toContain('Questions of this stage with no decision');
    expect(all.filter((q) => block.includes(q.text)).map((q) => q.id).sort()).toEqual(open.map((q) => q.id).sort());
  });

  it('one must-have left among many answers is the only entry of its stage, and neither screen says nothing is open', async () => {
    const [missing] = mustHaves('in-processing');
    for (const st of STAGES) for (const id of mustHaves(st)) if (id !== missing) await decide(id);
    for (const { id } of questionsInStage(content, 'in-processing')) if (id !== missing && !mustHaves('in-processing').includes(id)) await decide(id);
    await expectEverywhere('in-processing', [missing]);
    expect(wordsOf(await endHtml('in-processing'))).not.toContain('This stage has no open finding.');
    expect(wordsOf(await endHtml('pre-processing'))).toContain('This stage has no open finding.');
    expect(wordsOf(await reportHtml())).not.toContain('No finding is open.');
    expect(listedInPdf(await pdfText())).toEqual([[missing]]);
  });

  it('with all 20 answered, each of the four answers used, nothing is listed; withdrawing one lists it and both sentences go', async () => {
    await decide(GATE, { status: null, scopeAnswer: 'yes' });
    for (const st of STAGES) await expectEverywhere(st, mustHaves(st));   // Yes, and nothing else answered: all 20
    const answers = [{ status: 'done' }, { status: 'partly' }, { status: 'not_yet', reasonCode: 'ny_planned_later' }, { status: 'not_applicable', reasonCode: 'na_other' }] as const;
    const all = STAGES.flatMap(mustHaves);
    expect(all).toHaveLength(20);
    for (const [i, id] of all.entries()) await decide(id, answers[i % 4]);
    for (const st of STAGES) await expectEverywhere(st, []);
    for (const id of all) await decide(id);
    expect(wordsOf(await endHtml('post-processing'))).toContain('This stage has no open finding.');
    expect(wordsOf(await reportHtml())).toContain('No finding is open.');
    const [gone] = mustHaves('post-processing');
    await withdraw(gone);
    await expectEverywhere('post-processing', [gone]);
    expect(listedInPdf(await pdfText())).toEqual([[gone]]);
    expect(wordsOf(await endHtml('post-processing'))).not.toContain('This stage has no open finding.');
    expect(wordsOf(await reportHtml())).not.toContain('No finding is open.');
    expect(await pdfText()).not.toContain('No finding is open.');
  });

  it('a good-practice answer in a stage that does not apply yet brings no list there either', async () => {
    await developmentStage('development');
    await decide(questionsInStage(content, 'post-processing').find((q) => q.tier !== 'must-have' && q.type !== 'gate')!.id);
    await expectEverywhere('post-processing', []);
    expect(listedInPdf(await pdfText())).toEqual([mustHaves('pre-processing'), mustHaves('in-processing')]);
  });

  it('with the personal data question answered "Not sure" its two questions are listed and the gate is not', async () => {
    await decide(GATE, { status: null, scopeAnswer: 'not_sure' });
    await expectEverywhere('pre-processing', mustHaves('pre-processing'));
    expect(mustHaves('pre-processing')).toEqual(expect.arrayContaining(decidedByGate));
    expect(mustHaves('pre-processing')).not.toContain(GATE);
  });
});

describe('the project page, unchanged by the lists: what a withdrawn must-have counts as', () => {
  it('a withdrawn must-have counts as a question with no decision, so its stage still has open work', async () => {
    const today = eatDate(new Date());
    const counts = async () => (await loadProjectOverview(viewer.ctx as OrgContext, { orgSlug: fx.org.slug, projectId: project.id, today }))!.counts['in-processing'];
    const all = questionsInStage(content, 'in-processing').map((q) => q.id);
    for (const id of all) await decide(id);
    expect((await counts()).noDecision).toBe(0);
    expect(hasOpenWork(await counts())).toBe(false);   // everything answered: the page says nothing is open here
    await withdraw(mustHaves('in-processing')[0]);
    expect((await counts()).noDecision).toBe(1);
    expect(hasOpenWork(await counts())).toBe(true);
  });
});
