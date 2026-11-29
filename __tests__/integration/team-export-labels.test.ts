import { beforeAll, describe, expect, it, vi } from 'vitest';
import { resetDb } from '../helpers/db';
import { FIXTURE_QUESTION_IDS, useFixtureContent } from '../helpers/content';
import { addDecision, addProject, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';
import { withOrg, type OrgContext } from '../../lib/data/tenant';
import type { LoadedContent, LoadedQuestion } from '../../types/content';

/**
 * Review finding tests I-2 (Task 6): the team export takes each decision version's `answerLabel` from the content version that
 * answer was saved under. The two fixture versions are given different labels here (the loader is wrapped, the files are not
 * changed), so an export that read the running version's, or one version's for all, would print the wrong label.
 */
const LABELS: Record<string, Record<'done' | 'partly' | 'not_yet' | 'not_applicable', string>> = {
  '0.0.1-fixture': { done: 'Yes, under the first wording', partly: 'Partly, under the first wording', not_yet: 'Not yet, first', not_applicable: 'Does not apply, first' },
  '0.0.2-fixture': { done: 'Yes, under the second wording', partly: 'Partly, under the second wording', not_yet: 'Not yet, second', not_applicable: 'Does not apply, second' },
};

vi.mock('@/lib/content/loader', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/content/loader')>();
  const labelled = (c: LoadedContent): LoadedContent => {
    const labels = LABELS[c.semver];
    if (labels === undefined) return c;
    const questions = new Map<string, LoadedQuestion>([...c.questions].map(([id, q]) => [id, q.type === 'gate' ? q : { ...q, answerLabels: labels }]));
    return { ...c, questions };
  };
  return { ...real, loadContent: (semver: string) => labelled(real.loadContent(semver)) };
});

const { readExportSnapshot } = await import('../../lib/data/export');

let fx: OrgFixture;
let ctx: OrgContext;
let projectId: string;
const Q = FIXTURE_QUESTION_IDS[0];

beforeAll(async () => {
  await resetDb();
  const first = await useFixtureContent('0.0.1-fixture');
  const second = await useFixtureContent('0.0.2-fixture');
  fx = await buildOrg({ label: 'explabel' });
  ctx = ctxFor(fx, 'admin');
  projectId = (await addProject(fx)).id;
  await addDecision(fx, projectId, { stage: 'pre-processing', questionId: Q, contentVersionId: first.contentVersionId, status: 'partly', by: 'assessor' });
  await addDecision(fx, projectId, { stage: 'pre-processing', questionId: Q, contentVersionId: second.contentVersionId, status: 'partly', by: 'assessor' });
  await addDecision(fx, projectId, { stage: 'pre-processing', questionId: Q, contentVersionId: second.contentVersionId, status: 'withdrawn', withdrawalCode: 'entered_in_error', by: 'assessor' });
});

describe('the export\'s answerLabel, from the version each answer was saved under', () => {
  it('tests I-2: two versions with different labels each give their own answers their own label; a withdrawal gives none', async () => {
    const json = await withOrg(ctx, (tx) => readExportSnapshot(tx, { projectId }), { isolationLevel: 'RepeatableRead' });
    const rows = json.projects[0].decisionVersions.map((r) => [r.versionNumber, r.status, r.answerLabel]).sort();
    expect(rows).toEqual([
      [1, 'partly', 'Partly, under the first wording'],
      [2, 'partly', 'Partly, under the second wording'],
      [3, 'withdrawn', null],
    ]);
  });
});
