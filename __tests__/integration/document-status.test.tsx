import { randomUUID } from 'node:crypto';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { IssuedDocumentsList } from '@/components/documents/IssuedDocumentsList';
import { documentStatuses } from '@/lib/data/documentStatus';
import { issueDocument, listDocuments } from '@/lib/data/documents';
import { requestDigest } from '@/lib/data/idempotency';
import { DOCUMENTS_COPY } from '@/lib/documents/copy';
import type { DocumentType, Stage } from '@/types/record';
import { resetDb, testDb } from '../helpers/db';
import { useFixtureContent } from '../helpers/content';
import { clearSession, sessionFor } from '../helpers/authSession';
import { captureLogs } from '../helpers/logCapture';
import { addDecision, addFinding, addProject, addStageReview, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';
import { sealFixture } from '../helpers/sealFixture';
import { withTriggersDisabled } from '../helpers/triggers';

/** What the list of issued documents says about each: when the questions of its seals were approved, and whether its answers have changed since (FR-DOC-04). */
vi.setConfig({ testTimeout: 60_000 });
vi.mock('next/navigation', async (orig) => ({ ...(await orig<typeof import('next/navigation')>()), useRouter: () => ({ refresh() {} }) }));
vi.mock('next/headers', () => ({ headers: async () => new Headers({ 'x-pathname': '/orgs/x/documents' }) }));
const { default: DocumentsPage } = await import('@/app/(authenticated)/orgs/[slug]/projects/[id]/reviews/[reviewId]/documents/page');

const switchContent = useFixtureContent;
const L = DOCUMENTS_COPY.list;
const GATE = 'Q-PP-GATE-SENSITIVE';
let fx: OrgFixture;
let project: string;
let content: string;
const review: Partial<Record<Stage, string>> = {};
const seal: Partial<Record<Stage, string>> = {};

type Answer = Omit<Parameters<typeof addDecision>[2], 'contentVersionId' | 'stage'>;
const stageOf = (q: string): Stage => (q.startsWith('Q-PP') ? 'pre-processing' : q.startsWith('Q-IP') ? 'in-processing' : 'post-processing');
const answer = (a: Answer) => addDecision(fx, project, { stage: stageOf(a.questionId), contentVersionId: content, decidedBy: { kind: 'member', userId: fx.members.owner.userId }, declaredDate: '2026-12-01',
  ...(a.status !== 'not_yet' && a.scopeAnswer === undefined && a.status !== 'withdrawn' && a.status !== 'not_applicable' && ['Q-IP-04', 'Q-PP-18'].includes(a.questionId) && content === 'fv_fixture_0_0_5' && { partCodes: {} }), ...a });
async function sealStage(stage: Stage): Promise<string> {
  review[stage] ??= (await addStageReview(fx, project, { stage })).id;
  seal[stage] = (await sealFixture(fx, review[stage] as string, { projectId: project })).id;
  return seal[stage] as string;
}
async function issue(stage: Stage, documentType: DocumentType): Promise<string> {
  const a = { projectId: project, reviewId: review[stage] as string, sealId: seal[stage] as string, documentType, typedFields: {}, requestId: randomUUID() };
  const actor = { userId: fx.members.owner.userId, role: 'owner' as const };
  return (await issueDocument(ctxFor(fx, 'owner'), actor, a, requestDigest({ path: { id: project, reviewId: a.reviewId }, body: { ...a } }))).value.id;
}
const statuses = async () => documentStatuses(ctxFor(fx, 'owner'), project, await listDocuments(ctxFor(fx, 'owner'), { projectId: project }));
const changed = async (...ids: string[]): Promise<Array<boolean | null | undefined>> => { const s = await statuses(); return ids.map((id) => s.get(id)?.answersChanged); };

beforeEach(async () => {
  await resetDb();
  clearSession();
  for (const s of ['pre-processing', 'in-processing', 'post-processing'] as const) { delete review[s]; delete seal[s]; }
  content = (await switchContent('0.0.5-fixture')).contentVersionId;
  fx = await buildOrg();
  project = (await addProject(fx)).id;
  await answer({ questionId: GATE, scopeAnswer: 'yes' });
  for (const questionId of ['Q-PP-13', 'Q-PP-18', 'Q-IP-04', 'Q-IP-08', 'Q-IP-24']) await answer({ questionId, status: 'done' });
  await sealStage('pre-processing');
  await sealStage('in-processing');
});

describe('whether the answers of an issued document have changed since', () => {
  it('a new answer marks the documents that print its question and no other', async () => {
    const [model, data, plan, otherPlan] = [await issue('in-processing', 'model_card'), await issue('pre-processing', 'data_card'), await issue('in-processing', 'mitigation_plan'), await issue('pre-processing', 'mitigation_plan')];
    expect(await changed(model, data, plan, otherPlan)).toEqual([false, false, false, false]);
    await answer({ questionId: 'Q-IP-04', status: 'done', reason: 'Another reason.' });
    // A plan lists what is short, what does not apply and what nobody answered. A "Yes" that is "Yes" again is none of these.
    expect(await changed(model, data, plan, otherPlan)).toEqual([true, false, false, false]);
    await answer({ questionId: 'Q-PP-18', status: 'done' });
    expect(await changed(model, data, plan, otherPlan)).toEqual([true, true, false, false]);
  });

  it('a plan is marked when a question that it lists without an answer gets "Yes", and when a "Yes" is taken back', async () => {
    const [plan, otherPlan] = [await issue('in-processing', 'mitigation_plan'), await issue('pre-processing', 'mitigation_plan')];
    await answer({ questionId: 'Q-IP-19', status: 'done' });
    expect(await changed(plan, otherPlan)).toEqual([true, false]);
    await answer({ questionId: 'Q-IP-19', status: 'withdrawn', withdrawalCode: 'entered_in_error', reason: null });
    expect(await changed(plan)).toEqual([false]);
    await answer({ questionId: 'Q-PP-18', status: 'withdrawn', withdrawalCode: 'entered_in_error', reason: null });
    expect(await changed(otherPlan)).toEqual([true]);
  });

  it('a card is marked when a finding line that it prints comes, changes or goes, for a question that it prints nowhere else', async () => {
    const [model, data] = [await issue('in-processing', 'model_card'), await issue('pre-processing', 'data_card')];
    await answer({ questionId: 'Q-IP-14', status: 'done' });
    await answer({ questionId: 'Q-PP-04', status: 'done' });
    expect(await changed(model, data)).toEqual([false, false]);
    await answer({ questionId: 'Q-IP-14', status: 'partly' });
    expect(await changed(model, data)).toEqual([true, false]);
    await answer({ questionId: 'Q-PP-04', status: 'partly' });
    expect(await changed(model, data)).toEqual([true, true]);
    await sealStage('in-processing');
    const after = await issue('in-processing', 'model_card');
    expect(await changed(after)).toEqual([false]);
    await answer({ questionId: 'Q-IP-14', status: 'done' });
    expect(await changed(after)).toEqual([true]);
  });

  it('a card is marked when a "Yes" that had put a finding line in place is taken back, and not where no finding ever held the question', async () => {
    await addDecision(fx, project, { stage: 'in-processing', questionId: 'Q-IP-14', contentVersionId: content, status: 'partly', declaredDate: '2026-12-01', decidedBy: { kind: 'member', userId: fx.members.owner.userId } });
    const line = await testDb.decisionVersion.findFirstOrThrow({ where: { projectId: project, questionId: 'Q-IP-14' } });
    await addFinding(fx, project, { stage: 'in-processing', source: 'shortfall', questionId: 'Q-IP-14', decisionVersionId: line.id });
    for (const questionId of ['Q-IP-14', 'Q-PP-04']) await answer({ questionId, status: 'done' });
    for (const stage of ['in-processing', 'pre-processing'] as const) await sealStage(stage);
    const [model, data] = [await issue('in-processing', 'model_card'), await issue('pre-processing', 'data_card')];
    expect(await changed(model, data)).toEqual([false, false]);
    for (const questionId of ['Q-IP-14', 'Q-PP-04']) await answer({ questionId, status: 'withdrawn', withdrawalCode: 'entered_in_error' });
    expect(await changed(model, data)).toEqual([true, false]);
  });

  it('an answer of a question that no document prints marks none, and a plan only by what a plan lists', async () => {
    const [model, plan] = [await issue('in-processing', 'model_card'), await issue('in-processing', 'mitigation_plan')];
    await answer({ questionId: 'Q-IP-24', status: 'done', reason: 'Another reason.' });
    expect(await changed(model, plan)).toEqual([false, false]);
    await answer({ questionId: 'Q-IP-24', status: 'not_yet', reasonCode: 'ny_time' });
    expect(await changed(model, plan)).toEqual([false, true]);
  });

  it('a withdrawal and a first answer are changes; a first answer that was withdrawn again is none', async () => {
    const [model, second] = [await issue('in-processing', 'model_card'), await issue('in-processing', 'model_card')];
    await answer({ questionId: 'Q-IP-19', status: 'done' });
    expect(await changed(model, second)).toEqual([true, true]);
    await answer({ questionId: 'Q-IP-19', status: 'withdrawn', withdrawalCode: 'entered_in_error', reason: null });
    expect(await changed(model)).toEqual([false]);
    await answer({ questionId: 'Q-IP-08', status: 'withdrawn', withdrawalCode: 'entered_in_error', reason: null });
    expect(await changed(model)).toEqual([true]);
  });

  it('an answer that was withdrawn before the seal is no change while it stays withdrawn', async () => {
    await answer({ questionId: 'Q-IP-08', status: 'withdrawn', withdrawalCode: 'entered_in_error', reason: null });
    await sealStage('in-processing');
    const model = await issue('in-processing', 'model_card');
    expect(await changed(model)).toEqual([false]);
    await answer({ questionId: 'Q-IP-08', status: 'done' });
    expect(await changed(model)).toEqual([true]);
  });

  it('another answer to the personal data question is a change of the questions it switches off', async () => {
    const data = await issue('pre-processing', 'data_card');
    await answer({ questionId: GATE, scopeAnswer: 'no' });
    expect(await changed(data)).toEqual([true]);
    await sealStage('pre-processing');
    const after = await issue('pre-processing', 'data_card');
    expect(await changed(after)).toEqual([false]);
    // An answer that the "No" keeps out of the document changes nothing in it.
    await answer({ questionId: 'Q-PP-13', status: 'partly' });
    expect(await changed(after)).toEqual([false]);
  });

  it('a plan is marked when a line of it goes, and when the personal data answer adds or removes lines', async () => {
    await answer({ questionId: 'Q-IP-24', status: 'partly' });
    await sealStage('in-processing');
    const listed = await issue('in-processing', 'mitigation_plan');
    await answer({ questionId: 'Q-IP-24', status: 'done' });
    expect(await changed(listed)).toEqual([true]);

    const before = await issue('pre-processing', 'mitigation_plan');
    await answer({ questionId: GATE, scopeAnswer: 'no' });
    expect(await changed(before)).toEqual([true]);
    await sealStage('pre-processing');
    const after = await issue('pre-processing', 'mitigation_plan');
    expect(await changed(after)).toEqual([false]);
    await answer({ questionId: GATE, scopeAnswer: 'yes' });
    expect(await changed(after)).toEqual([true]);
  });

  it('a stage that was never sealed counts from the day of issue', async () => {
    await answer({ questionId: 'Q-PO-01', status: 'done', partCodes: {} });
    const model = await issue('in-processing', 'model_card');
    expect(await changed(model)).toEqual([false]);
    // The time of issue is kept to the whole second, so an answer in that second does not count: the document may already have it.
    await new Promise((r) => { setTimeout(r, 1100); });
    await answer({ questionId: 'Q-PO-01', status: 'partly', partCodes: {} });
    expect(await changed(model)).toEqual([true]);
  });

  it('an older seal is compared with today, and an erased reason is no change', async () => {
    await answer({ questionId: 'Q-IP-08', status: 'partly' });
    const old = await issue('in-processing', 'model_card');
    expect(await changed(old)).toEqual([true]);
    await sealStage('in-processing');
    const fresh = await issue('in-processing', 'model_card');
    const { id } = await testDb.decisionVersion.findFirstOrThrow({ where: { questionId: 'Q-IP-08' }, orderBy: { versionNumber: 'desc' } });
    await testDb.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SET LOCAL ROLE makrai_operator_fn');
      await tx.$executeRaw`SELECT erase_text_field(${fx.org.id}, 'decision_versions', ${id}, 'reason', 'PRIV-01', 'TEST-1')`;
    });
    expect(await changed(fresh)).toEqual([false]);
  });

  it('a seal that cannot be read gives no answer, and says so once in the log', async () => {
    const [model, data] = [await issue('in-processing', 'model_card'), await issue('pre-processing', 'data_card')];
    await withTriggersDisabled('seals', async () => { await testDb.$executeRaw`UPDATE seals SET manifest = 'x'::bytea WHERE id = ${seal['in-processing']}`; });
    const { result, lines } = await captureLogs(() => changed(model, data));
    expect(result).toEqual([null, false]);
    expect(lines.filter((l) => l.includes('SEAL_CHECK_FAILED'))).toHaveLength(1);
    // The page has logged the failure itself when it checked the seals.
    const again = await captureLogs(async () => documentStatuses(ctxFor(fx, 'owner'), project, await listDocuments(ctxFor(fx, 'owner'), { projectId: project }), new Set([seal['in-processing'] as string])));
    expect(again.lines.filter((l) => l.includes('SEAL_CHECK_FAILED'))).toEqual([]);
  });
});

describe('the list of issued documents', () => {
  it('stands on the page of the review with both facts', async () => {
    await issue('in-processing', 'model_card');
    await answer({ questionId: 'Q-IP-04', status: 'done' });
    sessionFor(fx.members.owner.userId);
    const html = renderToStaticMarkup(await DocumentsPage({ params: Promise.resolve({ slug: fx.org.slug, id: project, reviewId: review['in-processing'] as string }) }));
    expect(html).toContain(L.answersChanged);
    expect(html).toContain(L.facts.approved);
  });

  const list = async (): Promise<string> => renderToStaticMarkup(<IssuedDocumentsList orgSlug="o" documents={await listDocuments(ctxFor(fx, 'owner'), { projectId: project })} statuses={await statuses()} latestSealNumber={1} canWithdraw={false} />);
  it('names the day the questions were approved, by stage where the seals differ, and never a version number', async () => {
    await issue('in-processing', 'model_card');
    expect(await list()).toContain('questions approved on</dt><dd>1 Oct 2026</dd>'.replace('1 Oct 2026', await dayOf('fv_fixture_0_0_5')));
    content = (await switchContent('0.0.6-fixture')).contentVersionId;
    await testDb.$executeRaw`UPDATE framework_versions SET "publishedAt" = '2027-01-14T09:00:00Z' WHERE id = ${content}`;
    await sealStage('in-processing');
    await issue('in-processing', 'model_card');
    const html = await list();
    expect(html).toContain('14 Jan 2027 (In-processing)');
    expect(html).not.toContain('fixture');
  });

  it('says that answers have changed beside a newer seal, and not on a withdrawn document', async () => {
    const id = await issue('in-processing', 'model_card');
    expect(await list()).not.toContain(L.answersChanged);
    await answer({ questionId: 'Q-IP-04', status: 'done' });
    const docs = await listDocuments(ctxFor(fx, 'owner'), { projectId: project });
    const html = (d: typeof docs, s: Awaited<ReturnType<typeof statuses>>) => renderToStaticMarkup(<IssuedDocumentsList orgSlug="o" documents={d} statuses={s} latestSealNumber={2} canWithdraw={false} />);
    const now = await statuses();
    for (const line of [L.olderSeal, L.answersChanged]) expect(html(docs, now)).toContain(line);
    expect(html([{ ...docs[0], withdrawn: { on: '2026-12-30', reason: 'Wrong model.' } }], now)).not.toContain(L.answersChanged);
    expect(html(docs, new Map([[id, { ...now.get(id)!, answersChanged: null }]]))).toContain(L.answersUnknown.replace('\'', '&#x27;'));
  });
});

it('is worked out for 60 documents within half a second', async () => {
  for (const q of ['Q-PP-02', 'Q-PP-03', 'Q-PP-08', 'Q-IP-01', 'Q-IP-02', 'Q-IP-19']) await answer({ questionId: q, status: 'done' });
  await sealStage('pre-processing');
  await sealStage('in-processing');
  const id = await issue('in-processing', 'model_card');
  const [view] = (await listDocuments(ctxFor(fx, 'owner'), { projectId: project })).filter((d) => d.id === id);
  const many = Array.from({ length: 60 }, (_, i) => ({ ...view, id: `${id}-${i}` }));
  await documentStatuses(ctxFor(fx, 'owner'), project, many);
  const from = performance.now();
  expect((await documentStatuses(ctxFor(fx, 'owner'), project, many)).size).toBe(60);
  expect(performance.now() - from).toBeLessThan(500);
});

const dayOf = async (id: string): Promise<string> => {
  const { publishedAt } = await testDb.frameworkVersion.findUniqueOrThrow({ where: { id } });
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(publishedAt);
};
