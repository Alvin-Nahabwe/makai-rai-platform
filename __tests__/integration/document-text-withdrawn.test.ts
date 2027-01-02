import { randomUUID } from 'node:crypto';
import { expect, it, vi } from 'vitest';
import { formatUtcDay } from '@/lib/documents/copy';
import { resetDb } from '../helpers/db';
import { useFixtureContent as publishFixtureContent } from '../helpers/content';
import { addDecision, addProject, addStageReview, buildOrg } from '../helpers/recordFixture';
import { callRoute, sessionAs } from '../helpers/routeDriver';
import { sealFixture } from '../helpers/sealFixture';

vi.setConfig({ testTimeout: 90_000 });

it('FR-DOC-07 FR-DEC-08: the text copy of a withdrawn document says so in its first line, and no other copy changes', async () => {
  await resetDb();
  const { contentVersionId } = await publishFixtureContent('0.0.1-fixture');
  const fx = await buildOrg({ label: 'dtw' });
  const p = (await addProject(fx)).id;
  await addDecision(fx, p, { stage: 'pre-processing', questionId: 'Q-PP-12', contentVersionId, status: 'done', decidedBy: { kind: 'member', userId: fx.members.owner.userId } });
  const review = (await addStageReview(fx, p, { stage: 'pre-processing' })).id;
  const sealId = (await sealFixture(fx, review, { projectId: p })).id;
  sessionAs(fx.members.owner.userId);
  const { slug } = fx.org;
  const issue = async (): Promise<string> => {
    const r = await callRoute('app/api/v1/orgs/[slug]/projects/[id]/reviews/[reviewId]/documents/route.ts', 'POST', { slug, params: { id: p, reviewId: review }, body: { requestId: randomUUID(), documentType: 'data_card', sealId, typedFields: {} } });
    expect(r.status).toBe(201);
    return ((await r.json()) as { id: string }).id;
  };
  const text = async (documentId: string): Promise<string> => (await callRoute('app/api/v1/orgs/[slug]/documents/[documentId]/text/route.ts', 'GET', { slug, params: { documentId } })).text();
  const [gone, kept] = [await issue(), await issue()];
  const [before, other] = [await text(gone), await text(kept)];
  expect(before.startsWith('Copy of the data card issued on ')).toBe(true);
  const w = await callRoute('app/api/v1/orgs/[slug]/documents/[documentId]/withdrawal/route.ts', 'POST', { slug, params: { documentId: gone }, body: { requestId: randomUUID(), reason: 'A wrong count' } });
  expect(w.status).toBeLessThan(300);
  // The day as the list on screen gives it, and not the reason, which only the organisation reads.
  expect(await text(gone)).toBe(`This document was withdrawn on ${formatUtcDay(new Date().toISOString())}.\n${before}`);
  expect(await text(kept)).toBe(other);
});
