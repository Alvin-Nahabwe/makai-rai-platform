import { randomUUID } from 'node:crypto';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Identity } from '@/lib/auth/identity';
import { FindingPageView } from '@/components/findings/FindingPageView';
import { StageEnd } from '@/components/question/StageEnd';
import { runningContent } from '@/lib/content/loader';
import { signOffPayload } from '@/lib/content/signoffs';
import { draftSnapshot, previewDocument, readDraftRecord } from '@/lib/data/documents';
import { addMitigation } from '@/lib/data/findings';
import { loadFieldMap } from '@/lib/documents/fieldMaps';
import { requestDigest } from '@/lib/data/idempotency';
import { withOrg } from '@/lib/data/tenant';
import { summaryPage } from '@/lib/documents/render/summaryPage';
import { resolveFields } from '@/lib/documents/resolve';
import { CONTROLS_AFTER_APPROVAL } from '@/lib/documents/copy';
import { buildWorkingReportSummary, couldSuggest } from '@/lib/documents/workingReport';
import { loadFindingPage } from '@/lib/findings/pageData';
import { loadStageEnd } from '@/lib/question/stageEnd';
import { useFixtureContent as publishFixtureContent } from '../helpers/content';
import { resetDb } from '../helpers/db';
import { answer, itemsOf } from '../helpers/itemSave';
import { addProject, addStageReview, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';
import { sealFixture } from '../helpers/sealFixture';

vi.mock('next/navigation', async (original) => ({ ...(await original<typeof import('next/navigation')>()), useRouter: () => ({ refresh() {} }), usePathname: () => '/x' }));
const switched = vi.hoisted(() => ({ off: false }));
vi.mock('@/lib/content/suggestions', async (original) => {
  const real = await original<typeof import('@/lib/content/suggestions')>();
  return { ...real, controlSuggestionsOn: (c: Parameters<typeof real.controlSuggestionsOn>[0]) => !switched.off && real.controlSuggestionsOn(c) };
});
const { loadQuestionPanel } = await import('@/lib/question/panel');
const { loadStagePage } = await import('@/lib/question/stagePage');
const { QuestionPanelRegions } = await import('@/app/(authenticated)/orgs/[slug]/projects/[id]/stages/[stage]/questions/[questionId]/page');

vi.setConfig({ testTimeout: 90_000 });

/** IP-01, the area of the question, lists C-13, C-14 and C-15. The question names C-15 for a problem that its check finds. */
const Q = 'Q-IP-04';
const stage = 'in-processing' as const;
let fx: OrgFixture;
let p: string;
const owner = () => ({ userId: fx.members.owner.userId, role: 'owner' as const });
const identity = () => ({ userId: fx.members.owner.userId } as Identity);
const cards = (html: string) => [...html.matchAll(/data-control="(C-\d\d)"/g)].map((m) => m[1]);
/** The finding that an answer to a question opened last. */
const findingOf = async (q = Q) => (await itemsOf(fx, p)).filter((i) => i.questionId === q && i.state.state === 'open').at(-1)!.findingId;
const pageOfFinding = async (q = Q) => {
  const data = await loadFindingPage(ctxFor(fx, 'owner'), identity(), { projectId: p, findingId: await findingOf(q) });
  return { offered: data.controls.map((c) => c.id), cards: cards(renderToStaticMarkup(<FindingPageView data={data} />)) };
};
const both = (ids: string[]) => ({ offered: ids, cards: ids });
const onQuestionPage = async () => {
  const panel = await loadQuestionPanel(ctxFor(fx, 'owner'), { ...identity(), name: fx.members.owner.name } as Identity, { projectId: p, stage, questionId: Q });
  const list = (await loadStagePage(ctxFor(fx, 'owner'), fx.members.owner.userId, p, stage))!;
  return cards(renderToStaticMarkup(<QuestionPanelRegions data={panel} stage={list} />)).sort();
};
const reportOf = async () => buildWorkingReportSummary(await withOrg(ctxFor(fx, 'owner'), (tx) => readDraftRecord(tx, p, owner()), { isolationLevel: 'RepeatableRead' }), runningContent());
const inReport = async () => (await reportOf()).nextSteps.flatMap((g) => [...g.items.map((i) => [i.questionId, i.controls.map((c) => c.id)] as const), [g.section, g.controls.map((c) => c.id)] as const]);
const mitigate = async (followsControl: string) => {
  const b = { requestId: randomUUID(), what: 'Weigh the groups', ownerUserId: fx.members.assessor.userId, dueDate: '2099-12-31', status: 'planned' as const, followsControl, closureNote: null, cancelReason: null, evidenceIds: [] };
  return addMitigation(ctxFor(fx, 'owner'), owner(), { ...b, projectId: p, findingId: await findingOf() }, requestDigest({ path: { id: p }, body: b }));
};

beforeEach(async () => {
  await resetDb();
  await publishFixtureContent('0.0.8-fixture');
  fx = await buildOrg({ label: 'cfp' });
  p = (await addProject(fx)).id;
});

describe('a control that its question names for a problem that the check finds (FR-SUG-01)', () => {
  it('is offered for the problem alone, and the controls for making the check until then', async () => {
    expect(await onQuestionPage()).not.toContain('C-15');
    await answer(fx, p, Q, { status: 'not_yet' });
    expect(await pageOfFinding()).toEqual(both(['C-13', 'C-14']));
    expect(await onQuestionPage()).not.toContain('C-15');
    expect(await inReport()).toContainEqual(['unknown', ['C-13', 'C-14']]);
    await expect(mitigate('C-15')).rejects.toMatchObject({ status: 422 });

    await answer(fx, p, Q, { status: 'done', result: 'concern' });
    expect(await pageOfFinding()).toEqual(both(['C-15']));
    // The page of the question also says how to make the check again.
    expect(await onQuestionPage()).toEqual(expect.arrayContaining(['C-13', 'C-14', 'C-15']));
    expect(await inReport()).toEqual([[Q, ['C-15']], ['concern', []]]);
    await expect(mitigate('C-13')).rejects.toMatchObject({ status: 422 });
    expect((await mitigate('C-15')).value.followsControl).toBe('C-15');
  });

  it('stays on the page of the question while the problem is open, whatever is answered later, and goes with it', async () => {
    await answer(fx, p, Q, { status: 'done', result: 'concern' });
    for (const next of [{ status: 'not_yet' }, { status: 'done', result: 'too_little' }, { status: 'partly' }] as const) {
      await answer(fx, p, Q, next);
      expect(await onQuestionPage(), JSON.stringify(next)).toContain('C-15');
    }
    await answer(fx, p, Q, { status: 'done', result: 'none' });
    expect(await onQuestionPage()).not.toContain('C-15');
  });

  it('stands with its problem in the plan, on page 1 of the working report and at the end of the stage, and a problem without one says nothing of controls', async () => {
    await answer(fx, p, Q, { status: 'done', result: 'concern' });
    await answer(fx, p, 'Q-IP-14', { status: 'done', result: 'concern' });
    expect(await pageOfFinding('Q-IP-14')).toEqual(both([]));
    const review = await addStageReview(fx, p, { stage });
    const seal = await sealFixture(fx, review.id, { projectId: p });
    const { text } = await previewDocument(ctxFor(fx, 'owner'), owner(), { projectId: p, reviewId: review.id, sealId: seal.id, documentType: 'mitigation_plan', typedFields: {} });
    const open = text.slice(text.indexOf('MP-03 '), text.indexOf('MP-14 '));
    expect(open.match(/^Controls: .*$/gm)).toEqual([`Controls: C-15 ${runningContent().controls.get('C-15')!.name}`]);
    expect(open).not.toContain('No control covers');
    const page = summaryPage(await reportOf(), { organisationName: 'Org', projectName: 'P' }).plainText;
    expect(page.split(runningContent().controls.get('C-15')!.name)).toHaveLength(2);
    expect(page).not.toContain('No control covers');
    const { page: at, ...end } = (await loadStageEnd(ctxFor(fx, 'owner'), fx.members.owner.userId, p, stage))!;
    const list = [...renderToStaticMarkup(<StageEnd {...end} orgSlug={fx.org.slug} projectId={p} projectName="P" stage={stage} rows={at.rows} marks={at.marks} sealStep={{ kind: 'hidden' }} />).matchAll(/data-control="true">([^<]+)</g)].map((m) => m[1]);
    expect(list.filter((x) => x.endsWith('(C-15)'))).toHaveLength(1);
  });

  it('is announced while controls are not shown yet, and a problem without one announces nothing', async () => {
    const later = async () => {
      const record = await withOrg(ctxFor(fx, 'owner'), (tx) => readDraftRecord(tx, p, owner()), { isolationLevel: 'RepeatableRead' });
      const map = loadFieldMap('mitigation_plan');
      const plan = resolveFields(map, draftSnapshot(record, 'mitigation_plan', stage), {}).fields.map((f) => f.text ?? '').join('\n');
      return [couldSuggest(buildWorkingReportSummary(record, runningContent()).nextSteps), plan.includes(CONTROLS_AFTER_APPROVAL)];
    };
    switched.off = true;
    try {
      await answer(fx, p, 'Q-IP-14', { status: 'done', result: 'concern' });
      expect(await later()).toEqual([false, false]);
      await answer(fx, p, Q, { status: 'done', result: 'concern' });
      expect(await later()).toEqual([true, true]);
    } finally { switched.off = false; }
  });

  it('is signed with the rest of the mapping', () => {
    const { questions } = signOffPayload(runningContent(), 'risk-mapping') as { questions: Array<{ id: string; controlsForProblem?: string[] }> };
    expect(questions.filter((q) => q.controlsForProblem !== undefined)).toEqual([expect.objectContaining({ id: Q, controlsForProblem: ['C-15'] })]);
  });
});
