/**
 * The generator of __tests__/fixtures/seal-1-v0.12.0.json (findings release Task 6, Review Focus 1; review ⚠️ 1). It must run AT
 * COMMIT 4a9d1671 (v0.12.0 plus the Postgres digest bump), never at a later commit: the fixture pins what v0.12.0's own code sealed
 * and rendered, so a run at HEAD would pin HEAD against itself. It is not a test here (its name does not match vitest's include).
 *
 * To reproduce, from this worktree, with the throwaway test database up (scripts' test-database runner, ruling P72):
 *   git archive 4a9d1671 | tar -x -C <empty dir>; ln -s <this worktree>/node_modules <empty dir>/node_modules
 *   cp __tests__/fixtures/seal-1-v0.12.0.generate.ts <empty dir>/__tests__/integration/zz-seal1-gen.test.ts
 *   (in <empty dir>, with the runner's database variables) T6_OUT=<file> npx vitest run __tests__/integration/zz-seal1-gen.test.ts
 * then replace every users.passwordHash in <file> with 'fixture-no-login' and add the `note` key, as the committed file has.
 * The ids, names and times differ on every run; what the pin compares is HEAD against the outputs the file records.
 */
import { createHash, randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import type { OrgRole } from '@prisma/client';
import type { DocumentType, Stage } from '@/types/record';
import type { SaveDecisionRequest } from '@/types/api';
import { requestDigest } from '@/lib/data/idempotency';
import { saveDecision } from '@/lib/data/decisions';
import { acceptRisk, closeByDecision } from '@/lib/data/findings';
import { withOrg } from '@/lib/data/tenant';
import { previewDocument, readDocumentSnapshot } from '@/lib/data/documents';
import { resolveFields } from '@/lib/documents/resolve';
import { loadFieldMap } from '@/lib/documents/fieldMaps';
import { RENDERERS } from '@/lib/documents/render';
import { resetDb, testDb } from '../helpers/db';
import { useFixtureContent } from '../helpers/content';
import { addAcceptedRisk, addDecision, addFinding, addFindingEvent, addMitigationVersion, addProject, addStageReview, buildOrg, ctxFor } from '../helpers/recordFixture';
import { sealFixture } from '../helpers/sealFixture';
import { pdfPageRuns } from '../helpers/pdfText';

const OUT = process.env.T6_OUT as string;

it('writes the v0.12.0 seal-1 fixture', async () => {
  await resetDb();
  const { contentVersionId: cv } = await useFixtureContent('0.0.1-fixture');
  const fx = await buildOrg({ label: 'seal1' });
  const p = (await addProject(fx)).id;
  const actor = (role: OrgRole) => ({ userId: fx.members[role].userId, role });
  const D = createHash('sha256').update('t6').digest('hex');
  const decide = async (stage: Stage, questionId: string, status: 'not_yet' | 'done') => {
    const base = await testDb.decisionVersion.count({ where: { projectId: p, questionId } });
    const b: SaveDecisionRequest = {
      requestId: randomUUID(), stage, questionId, baseVersionNumber: base === 0 ? null : base, status, scopeAnswer: null, optionsInPlace: [],
      reasonCode: status === 'not_yet' ? 'ny_planned_later' : null, reason: `Reason for ${questionId} ${status}`,
      decidedBy: { kind: 'member', userId: fx.members.assessor.userId }, declaredDate: '2026-11-20', evidenceIds: [],
    };
    return (await saveDecision(ctxFor(fx, 'assessor'), actor('assessor'), { ...b, projectId: p }, requestDigest({ path: { id: p }, body: b }))).value;
  };
  const shortfall = (questionId: string) => testDb.finding.findFirstOrThrow({ where: { projectId: p, questionId, source: 'shortfall' } });

  // Pre-processing.
  await decide('pre-processing', 'Q-PP-01', 'not_yet');
  const f1 = await shortfall('Q-PP-01');
  await addMitigationVersion(fx, f1.id, { status: 'planned', owner: 'assessor', dueDate: '2099-01-01', followsControl: 'C-01' });
  await addMitigationVersion(fx, f1.id, { status: 'in_progress', owner: 'admin', dueDate: '2020-01-01' });
  await decide('pre-processing', 'Q-PP-02', 'not_yet');
  const f2 = await shortfall('Q-PP-02');
  const done2 = await decide('pre-processing', 'Q-PP-02', 'done');
  await closeByDecision(ctxFor(fx, 'assessor'), actor('assessor'), { requestId: randomUUID(), decisionVersionId: done2.id, projectId: p, findingId: f2.id }, D);
  await decide('pre-processing', 'Q-PP-03', 'not_yet');
  const f3 = await shortfall('Q-PP-03');
  await acceptRisk(ctxFor(fx, 'owner'), actor('owner'), {
    requestId: randomUUID(), mode: 'accept', acceptedBy: { kind: 'member', userId: fx.members.owner.userId }, reason: 'Out of budget this year',
    lookAgainOn: '2099-06-01', lookAgainNote: null, projectId: p, findingId: f3.id,
  }, D);
  await decide('pre-processing', 'Q-PP-04', 'not_yet');
  const f4 = await shortfall('Q-PP-04');
  await addMitigationVersion(fx, f4.id, { status: 'done', owner: 'assessor', dueDate: '2026-11-01' });
  const t1 = await addFinding(fx, p, { stage: 'pre-processing', source: 'team', riskArea: 'PP-02' });
  await addMitigationVersion(fx, t1.id, { status: 'planned', owner: 'assessor', dueDate: '2099-02-01' });
  const t2 = await addFinding(fx, p, { stage: 'pre-processing', source: 'team' });
  await addAcceptedRisk(fx, t2.id, { acceptedBy: { kind: 'outside_role', role: 'ethics_committee' } });
  const t3 = await addFinding(fx, p, { stage: 'pre-processing', source: 'team', riskArea: 'PP-03' });
  await addFindingEvent(fx, t3.id, { kind: 'withdrawn' });
  await addDecision(fx, p, { stage: 'pre-processing', questionId: 'Q-PP-GATE-SENSITIVE', contentVersionId: cv, scopeAnswer: 'no' });
  await decide('pre-processing', 'Q-PP-05', 'done');
  // In-processing.
  await decide('in-processing', 'Q-IP-01', 'not_yet');
  const t4 = await addFinding(fx, p, { stage: 'in-processing', source: 'team', riskArea: 'IP-01' });
  await addMitigationVersion(fx, t4.id, { status: 'done', owner: 'assessor', dueDate: '2026-11-02' });
  const t5 = await addFinding(fx, p, { stage: 'in-processing', source: 'team', riskArea: 'IP-02' });
  await addAcceptedRisk(fx, t5.id, { acceptedBy: { kind: 'outside_role', role: 'ethics_committee' } });

  const pp = (await addStageReview(fx, p, { stage: 'pre-processing' })).id;
  const ip = (await addStageReview(fx, p, { stage: 'in-processing' })).id;
  const ppSeal = await sealFixture(fx, pp, { projectId: p });
  const ipSeal = await sealFixture(fx, ip, { projectId: p });
  // After sealing: a save the seals must not read.
  await decide('pre-processing', 'Q-PP-06', 'not_yet');

  const docs: Array<{ documentType: DocumentType; reviewId: string; sealId: string }> = [
    { documentType: 'mitigation_plan', reviewId: pp, sealId: ppSeal.id },
    { documentType: 'data_card', reviewId: pp, sealId: ppSeal.id },
    { documentType: 'model_card', reviewId: ip, sealId: ipSeal.id },
    { documentType: 'mitigation_plan', reviewId: ip, sealId: ipSeal.id },
  ];
  const STAMP = '2026-11-03T10:42:07.000Z';
  const outputs = [];
  for (const d of docs) {
    const snap = await withOrg(ctxFor(fx, 'admin'), (tx) => readDocumentSnapshot(tx, { projectId: p, ...d }), { isolationLevel: 'RepeatableRead' });
    const map = loadFieldMap(d.documentType);
    const resolved = resolveFields(map, snap, {});
    const seals = resolved.sealIds.map((id) => {
      const s = (['pre-processing', 'in-processing', 'post-processing'] as const).map((x) => snap.stages[x]).find((x) => x?.seal.sealId === id)!;
      return { sealId: id, sealNumber: s.seal.sealNumber, reviewId: s.seal.reviewId, reviewName: s.seal.reviewName, fingerprint: s.seal.fingerprint };
    });
    const rendered = await RENDERERS[d.documentType]!({ map, fields: resolved.fields, stamp: { kind: 'issued', issuedAt: STAMP, seals }, organisationName: snap.organisationName, projectName: snap.project.name });
    const preview = await previewDocument(ctxFor(fx, 'admin'), actor('admin'), { projectId: p, reviewId: d.reviewId, sealId: d.sealId, documentType: d.documentType, typedFields: {} });
    outputs.push({ ...d, resolved, plainText: rendered.plainText, pages: pdfPageRuns(rendered.pdf), previewText: preview.text });
  }

  const tables = (await testDb.$queryRaw<{ t: string }[]>`
    SELECT tablename AS t FROM pg_tables WHERE schemaname = 'public' AND tablename NOT IN ('_prisma_migrations', 'framework_versions', 'integrity_log') ORDER BY 1`).map((r) => r.t);
  const rows: Record<string, unknown[]> = {};
  for (const t of tables) {
    const r = await testDb.$queryRawUnsafe<{ r: unknown }[]>(`SELECT row_to_json(x) AS r FROM "${t}" x`);
    if (r.length > 0) rows[t] = r.map((x) => x.r);
  }
  writeFileSync(OUT, `${JSON.stringify({
    builtAt: '4a9d1671', stamp: STAMP, orgId: fx.org.id, projectId: p,
    seals: [{ id: ppSeal.id, fingerprint: ppSeal.fingerprint, reviewId: pp }, { id: ipSeal.id, fingerprint: ipSeal.fingerprint, reviewId: ip }],
    members: Object.fromEntries((['owner', 'admin', 'assessor', 'reviewer', 'viewer'] as const).map((r) => [r, fx.members[r].userId])),
    outputs, rows,
  }, null, 1)}\n`);
}, 120_000);
