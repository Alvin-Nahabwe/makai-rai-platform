import { randomUUID } from 'node:crypto';
import { beforeEach, expect, it, vi } from 'vitest';
import type { OrgRole } from '@prisma/client';
import type { SaveDecisionRequest } from '@/types/api';
import type { Identity } from '@/lib/auth/identity';
import { requestDigest } from '@/lib/data/idempotency';
import { saveDecision } from '@/lib/data/decisions';
import { loadQuestionPanel } from '@/lib/question/panel';
import { resetDb, testDb } from '../helpers/db';
import { useFixtureContent } from '../helpers/content';
import { addProject, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

/**
 * Ruling T8-R3: the owner's F12 sentence names a retired area by its name alone inside the quotes, never with "(no longer in the
 * framework)". A retired area cannot be built from the fixtures (only 0.0.3-fixture uses area findings, and its questions' primary
 * areas must exist), so the area name lookup is wrapped to report the area as retired; the name it returns is the real one.
 */
vi.mock('@/lib/data/findings', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/data/findings')>();
  return {
    ...real,
    areaFindingNameIn: async (...a: Parameters<typeof real.areaFindingNameIn>) => ({ ...(await real.areaFindingNameIn(...a)), retired: true }),
  };
});

const stage = 'pre-processing' as const;
let fx: OrgFixture;
let project: { id: string };

beforeEach(async () => {
  await resetDb();
  await useFixtureContent('0.0.3-fixture');
  fx = await buildOrg();
  project = await addProject(fx);
});

async function decide(questionId: string, role: OrgRole = 'assessor') {
  const b: SaveDecisionRequest = {
    requestId: randomUUID(), stage, questionId, baseVersionNumber: null, status: 'partly', scopeAnswer: null, optionsInPlace: [],
    reasonCode: null, reason: 'Fixture reason', decidedBy: { kind: 'member', userId: fx.members[role].userId }, declaredDate: '2026-11-20', evidenceIds: [],
  };
  return saveDecision(ctxFor(fx, role), { userId: fx.members[role].userId, role }, { ...b, projectId: project.id }, requestDigest({ path: { id: project.id }, body: b }));
}

it('T8-R3: a retired area is named by its name alone in the form\'s consequence data', async () => {
  await decide('Q-PP-04');
  expect(await testDb.finding.count({ where: { projectId: project.id, source: 'area', riskArea: 'PP-03' } })).toBe(1);
  const panel = await loadQuestionPanel(ctxFor(fx, 'assessor'), { userId: fx.members.assessor.userId } as Identity, { projectId: project.id, stage, questionId: 'Q-PP-04' });
  expect(panel.consequence).toEqual({ kind: 'area', areaName: 'Historical & Societal Bias' });
});
