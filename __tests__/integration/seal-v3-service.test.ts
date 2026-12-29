import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import Ajv from 'ajv';
import { beforeEach, describe, expect, it } from 'vitest';
import type { SaveDecisionRequest } from '@/types/api';
import type { AnswerParts, Stage } from '@/types/record';
import type { SealManifestV3 } from '@/types/seal';
import { saveDecision } from '@/lib/data/decisions';
import { requestDigest } from '@/lib/data/idempotency';
import { sealStageReview } from '@/lib/data/seals';
import { SEAL_SOURCE_SQL, checkSealRows, type SealSourceRows, type TombstoneRow } from '@/lib/integrity/sealCheck.mjs';
import { resetDb, testDb } from '../helpers/db';
import { useFixtureContent as publishFixture, type FixtureSemver } from '../helpers/content';
import { addProject, addStageReview, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

/** Seals made by the service under content that asks for parts, read back and checked against the database's own rows. */
let fx: OrgFixture;
let projectId: string;

beforeEach(async () => { await resetDb(); });
async function start(content: FixtureSemver) {
  await publishFixture(content);
  fx = await buildOrg({ label: 'seal3' });
  projectId = (await addProject(fx)).id;
}
async function decide(questionId: string, stage: Stage, parts?: AnswerParts, over: Partial<SaveDecisionRequest> = {}) {
  const b: SaveDecisionRequest = {
    requestId: randomUUID(), stage, questionId, baseVersionNumber: null, status: 'done', scopeAnswer: null, optionsInPlace: [], reasonCode: null, reason: 'Checked.',
    decidedBy: { kind: 'member', userId: fx.members.assessor.userId }, declaredDate: '2026-11-20', evidenceIds: [], ...(parts && { parts }), ...over,
  };
  await saveDecision(ctxFor(fx, 'assessor'), { userId: fx.members.assessor.userId, role: 'assessor' }, { ...b, projectId }, requestDigest({ path: { id: projectId }, body: b }));
}
async function seal(stage: Stage) {
  const { id: reviewId } = await addStageReview(fx, projectId, { stage });
  const out = await sealStageReview(ctxFor(fx, 'reviewer'), { userId: fx.members.reviewer.userId, role: 'reviewer' }, { requestId: randomUUID(), projectId, reviewId }, createHash('sha256').update(randomUUID()).digest('hex'));
  const row = await testDb.seal.findUniqueOrThrow({ where: { id: out.value.id } });
  return { row, manifest: JSON.parse(Buffer.from(row.manifest).toString('utf8')) as SealManifestV3 };
}
async function check(row: { id: string; manifest: Uint8Array; fingerprint: string }) {
  const all = await testDb.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`SET LOCAL TIME ZONE 'UTC'`);
    return Object.fromEntries(await Promise.all(Object.entries(SEAL_SOURCE_SQL).map(async ([t, sql]) => [t, (await tx.$queryRawUnsafe<{ r: unknown }[]>(sql, fx.org.id)).map((x) => x.r)])));
  });
  const { tombstones, ...rows } = all;
  return checkSealRows({ sealId: row.id, manifestBytes: row.manifest, fingerprint: row.fingerprint, rows: rows as unknown as SealSourceRows, tombstones: tombstones as TombstoneRow[] });
}

describe('a seal under content that asks for parts', () => {
  it('FR-REV-03 FR-REV-06: holds the codes, the texts as one digest, passes the published schema and checks against the rows', async () => {
    await start('0.0.5-fixture');
    // The second text starts with a mark that a line break would take if the stored JSON were normalised.
    await decide('Q-IP-04', 'in-processing', { codes: { result: 'too_little' }, texts: { missing: 'Too few recordings.\n\u0301', threshold: '5 points' } });
    await decide('Q-IP-01', 'in-processing');
    const { row, manifest } = await seal('in-processing');
    expect([row.format, manifest.format]).toEqual(['makrai.seal/3', 'makrai.seal/3']);
    const entry = (q: string) => manifest.decisions.find((d) => d.question === q)!;
    expect(entry('Q-IP-04')).toMatchObject({ parts: { codes: { result: 'too_little' }, texts: { d: expect.stringMatching(/^[0-9a-f]{64}$/) } } });
    expect(entry('Q-IP-01')).toMatchObject({ parts: null });
    expect(entry('Q-IP-05')).not.toHaveProperty('parts');
    expect(Buffer.from(row.manifest).toString('utf8')).not.toMatch(/recordings|5 points/);
    // The installed validator does not know the dialect the file names; every keyword the file uses means the same in the one it knows.
    const { $schema: _dialect, ...schema } = JSON.parse(readFileSync('docs/formats/seal-3.schema.json', 'utf8')) as Record<string, unknown>;
    const validate = new Ajv({ allErrors: true }).compile(schema);
    expect(validate(manifest), JSON.stringify(validate.errors)).toBe(true);
    expect(await check(row)).toMatchObject({ kind: 'valid', erasedFields: 0 });
  });
  it('FR-REV-08: the texts erased from the database afterwards leave the seal valid, and it says that a field was erased', async () => {
    await start('0.0.5-fixture');
    await decide('Q-IP-04', 'in-processing', { codes: { result: 'too_little' }, texts: { missing: 'Too few recordings.\n\u0301' } });
    const { row } = await seal('in-processing');
    const [v] = await testDb.decisionVersion.findMany({ where: { projectId } });
    await testDb.$executeRawUnsafe(`SELECT erase_text_field($1, 'decision_versions', $2, 'partTexts', 'ER-1', 'INSTR-1')`, fx.org.id, v!.id);
    expect(await testDb.decisionVersion.findUniqueOrThrow({ where: { id: v!.id } })).toMatchObject({ partTexts: null, partTextsSalt: null, partCodes: { result: 'too_little' }, reason: 'Checked.' });
    expect(await check(row)).toMatchObject({ kind: 'valid', erasedFields: 1 });
  });
  it('a stage without a single part gets the same format, so one content version has one', async () => {
    await start('0.0.4-fixture');
    await decide('Q-PP-01', 'pre-processing');
    const { row, manifest } = await seal('pre-processing');
    expect(row.format).toBe('makrai.seal/3');
    expect(manifest.decisions.flatMap((d) => ('parts' in d ? [d.parts] : []))).toEqual([null]);
    expect(await check(row)).toMatchObject({ kind: 'valid' });
  });
  it('content without parts keeps the second format', async () => {
    await start('0.0.3-fixture');
    await decide('Q-PP-01', 'pre-processing');
    const { row, manifest } = await seal('pre-processing');
    expect(row.format).toBe('makrai.seal/2');
    expect(JSON.stringify(manifest)).not.toContain('"parts"');
  });
});
