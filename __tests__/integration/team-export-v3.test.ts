import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import Ajv from 'ajv';
import type { SaveDecisionRequest } from '@/types/api';
import { requestDigest } from '@/lib/data/idempotency';
import { saveDecision } from '@/lib/data/decisions';
import { withOrg } from '@/lib/data/tenant';
import { readExportSnapshot } from '@/lib/data/export';
import { resetDb, testDb } from '../helpers/db';
import { useFixtureContent } from '../helpers/content';
import { addProject, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

/**
 * AC 11 (findings release design §6.8): the team export of an organisation holding area findings validates against
 * team-export-3.json, and carries each project's finding_lines rows as stored, and no other organisation's.
 */
let fx: OrgFixture;
let other: OrgFixture;

beforeEach(async () => {
  await resetDb();
  await useFixtureContent('0.0.3-fixture');
  fx = await buildOrg({ label: 'exp3' });
  other = await buildOrg({ label: 'exp3b' });
});

async function decide(org: OrgFixture, projectId: string, questionId: string) {
  const b: SaveDecisionRequest = {
    requestId: randomUUID(), stage: 'pre-processing', questionId, baseVersionNumber: null, status: 'not_yet', scopeAnswer: null, optionsInPlace: [],
    reasonCode: 'ny_planned_later', reason: 'Planned later', decidedBy: { kind: 'member', userId: org.members.assessor.userId }, declaredDate: '2026-11-20', evidenceIds: [],
  };
  await saveDecision(ctxFor(org, 'assessor'), { userId: org.members.assessor.userId, role: 'assessor' }, { ...b, projectId }, requestDigest({ path: { id: projectId }, body: b }));
}

describe('makrai.team-export/3', () => {
  it('AC 11: the team export validates against team-export-3.json and carries finding_lines', async () => {
    const p = (await addProject(fx)).id;
    await decide(fx, p, 'Q-PP-04');
    await decide(fx, p, 'Q-PP-05');
    const theirs = (await addProject(other)).id;
    await decide(other, theirs, 'Q-PP-04');
    const json = await withOrg(ctxFor(fx, 'admin'), (tx) => readExportSnapshot(tx, { projectId: null }), { isolationLevel: 'RepeatableRead' });
    const validate = new Ajv({ allErrors: true }).compile(JSON.parse(readFileSync('docs/formats/team-export-3.json', 'utf8')));
    expect(validate(json), JSON.stringify(validate.errors)).toBe(true);
    expect(json.format).toBe('makrai.team-export/3');
    const [project] = json.projects;
    const stored = await testDb.findingLine.findMany({ where: { projectId: p }, orderBy: { id: 'asc' } });
    expect(stored).toHaveLength(2);
    expect(project.findingLines).toEqual(stored.map((l) => ({ ...l, linkedAt: l.linkedAt.toISOString() })));
    expect(project.findings.map((f) => f.source)).toEqual(['area']);
    expect(json.projects.flatMap((x) => x.findingLines).every((l) => l.projectId === p)).toBe(true);
  });
});
