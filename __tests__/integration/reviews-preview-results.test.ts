import { beforeEach, describe, expect, it } from 'vitest';
import { sealPreview } from '@/lib/data/reviews';
import type { Actor } from '@/types/record';
import { testDb, resetDb } from '../helpers/db';
import { useFixtureContent as runOn, type FixtureSemver } from '../helpers/content';
import { addDecision, addProject, addStageReview, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

/** FR-REV-02: what the review of a stage says of the checks its answers report, on the fixtures whose Q-IP-04 asks what the comparison showed. Kept apart from reviews-preview.test.ts, a protected file. */

let fx: OrgFixture;
let project: { id: string };
const running = async (semver: FixtureSemver) => (await runOn(semver)).contentVersionId;
const start = async (semver: FixtureSemver) => {
  const version = await running(semver);
  fx = await buildOrg();
  project = await addProject(fx);
  return version;
};
const results = async (stage: 'in-processing' | 'pre-processing' = 'in-processing') => {
  const review = await testDb.stageReview.findFirst({ where: { projectId: project.id, stage } }) ?? await addStageReview(fx, project.id, { stage });
  return (await sealPreview(ctxFor(fx, 'owner'), { userId: fx.members.owner.userId, role: 'owner' } satisfies Actor, review.id)).results;
};
const answer = (contentVersionId: string, status: 'done' | 'partly' | 'not_yet', partCodes?: Record<string, string>) =>
  addDecision(fx, project.id, { stage: 'in-processing', questionId: 'Q-IP-04', contentVersionId, by: 'assessor', declaredDate: '2026-12-20', status, ...(partCodes !== undefined && { partCodes }) });

beforeEach(resetDb);

describe('sealPreview: results', () => {
  it('counts a concern under "Yes" and under "Partly", and neither of the other two results', async () => {
    const v = await start('0.0.5-fixture');
    expect(await results()).toEqual({ concern: 0, missing: 0 });
    await answer(v, 'done', { result: 'concern' });
    expect(await results()).toEqual({ concern: 1, missing: 0 });
    await answer(v, 'partly', { result: 'concern' });
    expect(await results()).toEqual({ concern: 1, missing: 0 });
    await answer(v, 'done', { result: 'too_little' });
    expect(await results()).toEqual({ concern: 0, missing: 0 });
  });

  it('counts an answer without a result, also one from before the question asked, and no "Not yet"', async () => {
    const before = await start('0.0.3-fixture');
    await answer(before, 'done');
    expect(await results()).toBeUndefined();
    const now = await running('0.0.5-fixture');
    expect(await results()).toEqual({ concern: 0, missing: 1 });
    await answer(now, 'done', {});
    expect(await results()).toEqual({ concern: 0, missing: 1 });
    await answer(now, 'not_yet');
    expect(await results()).toEqual({ concern: 0, missing: 0 });
  });
});
