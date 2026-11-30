import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { canonicalManifestBytes, fingerprintHex } from '@/lib/integrity/canonical.mjs';
import {
  FORMAT_V2, checkSealRows, manifestFromRows, manifestIds, planFromManifest, trustedManifest, type ManifestPlan, type SealSourceRows,
} from '@/lib/integrity/sealCheck.mjs';
import type { SealManifestV2 } from '@/types/seal';
import { stripAnsi } from '@/__tests__/helpers/spawnText';

/**
 * `makrai.seal/2` (findings release design §6.8, ruling PR-3): `/1`'s manifest plus `lines`, each line naming its area finding,
 * question and raising decision version, and the raising versions among the named decision versions. Rows are built here in
 * `row_to_json` form from the `/1` vector 04's shapes.
 */

type Row = Record<string, unknown>;
const ORG = '7c1e2f4a-0b3d-4e5f-8a9b-1c2d3e4f5a6b';
const PROJECT = 'b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e';
const STAGE = 'pre-processing';
const v1 = JSON.parse(readFileSync('docs/formats/seal-1-vectors/04-reopened-finding.json', 'utf8')) as { rows: Record<string, Row[]> };
/** A salt and a request id fixed by the row's id, so every call builds the same rows. */
const salt = (id: string) => `\\x${Buffer.from(id.padEnd(16, '.').slice(0, 16)).toString('hex')}`;
const requestOf = (id: string) => `00000000-0000-4000-8000-${Buffer.from(id.padEnd(6, '.').slice(0, 6)).toString('hex')}`;
const version = (id: string, questionId: string, versionNumber: number, status: string | null, extra: Row = {}): Row => ({
  ...v1.rows.decision_versions[0], id, questionId, versionNumber, baseVersionNumber: versionNumber > 1 ? versionNumber - 1 : null, status,
  contentVersionId: 'fv_fixture_0_0_1', reason: `Reason ${id}.`, reasonSalt: salt(id), reasonCode: status === 'not_yet' ? 'ny_planned_later' : null,
  receivedAt: `2026-11-02T08:${String(10 + versionNumber).padStart(2, '0')}:00+00:00`, requestId: requestOf(id),
  ...extra,
});
const areaFinding = (id: string, riskArea: string): Row => ({
  ...v1.rows.findings[0], id, source: 'area', questionId: null, decisionVersionId: null, riskArea, title: null, titleSalt: null, description: null,
  descriptionSalt: null, requestId: requestOf(id),
});
const line = (id: string, areaFindingId: string, questionId: string, decisionVersionId: string): Row => ({
  id, orgId: ORG, projectId: PROJECT, stage: STAGE, areaFindingId, questionId, decisionVersionId, linkedAt: '2026-11-02T08:30:00+00:00',
});

type Rows = { -readonly [K in keyof SealSourceRows]: Row[] };

/** An area finding of PP-03 with a line raised at Q-PP-04 v1 (now Done at v2) and one at Q-PP-05 v1 (still Not yet). */
function areaRows(): Rows {
  return {
    seals: v1.rows.seals.map((s) => ({ ...s, id: 'sl-a' })),
    stage_reviews: v1.rows.stage_reviews,
    framework_versions: v1.rows.framework_versions,
    decision_versions: [
      version('dv-04-1', 'Q-PP-04', 1, 'partly'), version('dv-04-2', 'Q-PP-04', 2, 'done'), version('dv-05-1', 'Q-PP-05', 1, 'not_yet'),
    ],
    decision_evidence: [], evidence: [],
    findings: [areaFinding('fa-1', 'PP-03')],
    finding_lines: [line('ln-2', 'fa-1', 'Q-PP-05', 'dv-05-1'), line('ln-1', 'fa-1', 'Q-PP-04', 'dv-04-1')],
    finding_events: [], mitigation_versions: [], mitigation_evidence: [], accepted_risks: [],
  };
}
const areaPlan = (): ManifestPlan => ({
  sealId: 'sl-a', format: FORMAT_V2,
  questions: [{ question: 'Q-PP-04', derivedFrom: null, version: 'dv-04-2' }, { question: 'Q-PP-05', derivedFrom: null, version: 'dv-05-1' }],
  lines: [{ id: 'ln-1', current: 'dv-04-2', gate: null }, { id: 'ln-2', current: 'dv-05-1', gate: null }],
  ids: { decisionVersions: ['dv-04-1', 'dv-04-2', 'dv-05-1'], evidence: [], findings: ['fa-1'], findingEvents: [], mitigationVersions: [], acceptedRisks: [] },
});
const sealOf = (rows: Rows, plan: ManifestPlan) => {
  const bytes = canonicalManifestBytes(manifestFromRows(rows, plan));
  return { bytes, fingerprint: fingerprintHex(bytes) };
};
const check = (rows: Rows, s: { bytes: Uint8Array; fingerprint: string }) =>
  checkSealRows({ sealId: 'sl-a', manifestBytes: s.bytes, fingerprint: s.fingerprint, rows, tombstones: [] });

/** The content reference a decision entry seals, as the `/1` vector's framework row gives it (ruling T6-R4: a line seals its raising version's). */
const fv01 = v1.rows.framework_versions.find((r) => r.id === 'fv_fixture_0_0_1') as Row;
const CONTENT_01 = { semver: fv01.semver, contentHash: fv01.contentHash };

describe('makrai.seal/2 (design §6.8, PR-3)', () => {
  it('names every line, sorted by id, and each line\'s raising version among the decision versions', () => {
    const m = manifestFromRows(areaRows(), areaPlan()) as SealManifestV2;
    expect(m.format).toBe('makrai.seal/2');
    // Ruling T6-R1: each line carries its status at sealing and the inputs of that status the manifest does not otherwise seal.
    expect(m.lines).toEqual([
      {
        id: 'ln-1', areaFindingId: 'fa-1', questionId: 'Q-PP-04', decisionVersionId: 'dv-04-1', raisingNumber: 1, raisingContent: CONTENT_01,
        current: { id: 'dv-04-2', status: 'done', baseNumber: 1 }, gate: null, status: 'in_place',
      },
      {
        id: 'ln-2', areaFindingId: 'fa-1', questionId: 'Q-PP-05', decisionVersionId: 'dv-05-1', raisingNumber: 1, raisingContent: CONTENT_01,
        current: { id: 'dv-05-1', status: 'not_yet', baseNumber: null }, gate: null, status: 'short',
      },
    ]);
    // The raising version of Q-PP-04 is not its current version: it is named through its line, not as a decision entry.
    expect(m.decisions.map((d) => ('id' in d ? d.id : null))).toEqual(['dv-04-2', 'dv-05-1']);
    expect(manifestIds(m).decisionVersions).toEqual(['dv-04-1', 'dv-04-2', 'dv-05-1']);
    expect(m.findings[0]).toMatchObject({ id: 'fa-1', source: 'area', question: null, decisionVersion: null, riskArea: 'PP-03', title: null, description: null, state: 'open' });
    expect(planFromManifest(m)).toEqual(areaPlan());
  });

  it('a /2 seal verifies against its rows, and still verifies after later saves and lines in that area (AC 7)', () => {
    const s = sealOf(areaRows(), areaPlan());
    expect(trustedManifest({ sealId: 'sl-a', manifestBytes: s.bytes, fingerprint: s.fingerprint }).kind).toBe('trusted');
    expect(check(areaRows(), s)).toEqual({ kind: 'valid', erasedFields: 0, erasedFiles: 0, erasedOn: null, clockWarnings: [] });
    const later = areaRows();
    later.decision_versions.push(version('dv-05-2', 'Q-PP-05', 2, 'done'), version('dv-06-1', 'Q-PP-06', 1, 'partly'));
    later.finding_lines.push(line('ln-3', 'fa-1', 'Q-PP-06', 'dv-06-1'));
    expect(check(later, s)).toMatchObject({ kind: 'valid', clockWarnings: [] });
  });

  it('a line whose raising version is missing, of another question, or whose row changed reads as a mismatch at that line (S1)', () => {
    const s = sealOf(areaRows(), areaPlan());
    const gone = areaRows();
    gone.decision_versions.splice(0, 1);
    expect(check(gone, s)).toEqual({ kind: 'mismatch', firstDifference: 'lines[ln-1].decisionVersionId' });
    const moved = areaRows();
    moved.decision_versions[0] = { ...moved.decision_versions[0], questionId: 'Q-PP-09' };
    expect(check(moved, s)).toEqual({ kind: 'mismatch', firstDifference: 'lines[ln-1].decisionVersionId' });
    const relinked = areaRows();
    relinked.finding_lines[1] = { ...relinked.finding_lines[1], questionId: 'Q-PP-07' };
    // Its current version is no longer of its question, the first key the walk reaches (its raising version is not either).
    expect(check(relinked, s)).toEqual({ kind: 'mismatch', firstDifference: 'lines[ln-1].current' });
    const elsewhere = areaRows();
    elsewhere.finding_lines[1] = { ...elsewhere.finding_lines[1], areaFindingId: 'fa-9' };
    expect(check(elsewhere, s)).toEqual({ kind: 'mismatch', firstDifference: 'lines[ln-1].areaFindingId' });
    const lost = areaRows();
    lost.finding_lines.splice(1, 1);
    expect(check(lost, s)).toEqual({ kind: 'mismatch', firstDifference: 'lines[ln-1]' });
  });

  it('T6-R1: a changed raising version number or base of the current version makes the check fail, though no decision entry seals it', () => {
    const s = sealOf(areaRows(), areaPlan());
    const renumbered = areaRows();
    renumbered.decision_versions[0] = { ...renumbered.decision_versions[0], versionNumber: 7 };
    expect(check(renumbered, s)).toEqual({ kind: 'mismatch', firstDifference: 'lines[ln-1].raisingNumber' });
    const rebased = areaRows();
    rebased.decision_versions[1] = { ...rebased.decision_versions[1], baseVersionNumber: 9 };
    expect(check(rebased, s)).toEqual({ kind: 'mismatch', firstDifference: 'lines[ln-1].current.baseNumber' });
    // Ruling T6-R4: the content the raising version was saved under words the line, so it is sealed too.
    const recontented = areaRows();
    recontented.decision_versions[0] = { ...recontented.decision_versions[0], contentVersionId: 'fv_fixture_0_0_2' };
    expect(check(recontented, s)).toEqual({ kind: 'mismatch', firstDifference: 'lines[ln-1].raisingContent.contentHash' });
  });

  it('T6-R1: the reviewer\'s probe on vector 02 (a withdrawn line) now fails the check: the withdrawal\'s base or the raising number changed', () => {
    const v = JSON.parse(readFileSync('docs/formats/seal-2-vectors/02-withdrawn-line-and-gate.json', 'utf8')) as { rows: Rows; plan: ManifestPlan; manifestBase64: string; fingerprint: string };
    const frozen = { bytes: new Uint8Array(Buffer.from(v.manifestBase64, 'base64')), fingerprint: v.fingerprint };
    const at = (rows: Rows) => checkSealRows({ sealId: v.plan.sealId, manifestBytes: frozen.bytes, fingerprint: frozen.fingerprint, rows, tombstones: [] });
    expect(at(v.rows).kind).toBe('valid');
    const edit = (id: string, change: Row): Rows => ({ ...v.rows, decision_versions: v.rows.decision_versions.map((r) => (r.id === id ? { ...r, ...change } : r)) });
    expect(at(edit('dv-05-2', { baseVersionNumber: 9 }))).toMatchObject({ kind: 'mismatch', firstDifference: expect.stringMatching(/^lines\[ln-3\]\.current\.baseNumber$/) });
    expect(at(edit('dv-05-1', { versionNumber: 7 }))).toMatchObject({ kind: 'mismatch', firstDifference: expect.stringMatching(/^lines\[ln-3\]\.raisingNumber$/) });
    // T6-R4, the probe extended: the raising version's content changed under the seal.
    expect(at(edit('dv-05-1', { contentVersionId: 'fv_fixture_0_0_2' }))).toMatchObject({ kind: 'mismatch', firstDifference: 'lines[ln-3].raisingContent.contentHash' });
  });

  it('the builder refuses a plan whose line it cannot read, and a line whose raising version is of another question', () => {
    const noLine = areaRows();
    noLine.finding_lines.splice(0, 1);
    expect(() => manifestFromRows(noLine, areaPlan())).toThrow(TypeError);
    const moved = areaRows();
    moved.decision_versions[0] = { ...moved.decision_versions[0], questionId: 'Q-PP-09' };
    expect(() => manifestFromRows(moved, areaPlan())).toThrow(TypeError);
  });

  it('a /2 manifest with no line still carries `lines: []`, and a /1 plan still gives /1 bytes with no `lines` key', () => {
    const rows = { ...areaRows(), findings: [], finding_lines: [] };
    const plan = { ...areaPlan(), lines: [], ids: { ...areaPlan().ids, decisionVersions: ['dv-04-2', 'dv-05-1'], findings: [] } };
    expect((manifestFromRows(rows, plan) as SealManifestV2).lines).toEqual([]);
    const v104 = JSON.parse(readFileSync('docs/formats/seal-1-vectors/04-reopened-finding.json', 'utf8')) as { rows: SealSourceRows; plan: ManifestPlan; manifestBase64: string };
    const m1 = manifestFromRows(v104.rows, v104.plan);
    expect(m1.format).toBe('makrai.seal/1');
    expect(Object.hasOwn(m1, 'lines')).toBe(false);
    expect(Buffer.from(canonicalManifestBytes(m1)).toString('base64')).toBe(v104.manifestBase64);
  });

  it('stored /2 bytes without a readable `lines` list, or /1 bytes with one, are not a readable manifest (S2)', () => {
    const m = manifestFromRows(areaRows(), areaPlan()) as SealManifestV2;
    const gate = (x: unknown) => {
      const bytes = new TextEncoder().encode(JSON.stringify(x));
      return trustedManifest({ sealId: 'sl-a', manifestBytes: bytes, fingerprint: fingerprintHex(bytes) });
    };
    expect(gate(m).kind).toBe('trusted');
    expect(gate({ ...m, lines: undefined })).toEqual({ kind: 'mismatch', firstDifference: 'format' });
    expect(gate({ ...m, lines: [{ id: 'ln-1' }] })).toEqual({ kind: 'mismatch', firstDifference: 'format' });
    expect(gate({ ...m, lines: [m.lines[0], m.lines[0]] })).toEqual({ kind: 'mismatch', firstDifference: 'format' });
    expect(gate({ ...m, format: 'makrai.seal/1' })).toEqual({ kind: 'mismatch', firstDifference: 'format' });
    expect(gate({ ...m, format: 'makrai.seal/3' })).toEqual({ kind: 'mismatch', firstDifference: 'format' });
  });
});

describe('docs/formats/seal-2-vectors', () => {
  const DIR = 'docs/formats/seal-2-vectors';
  const names = () => readdirSync(DIR).filter((f) => f.endsWith('.json')).map((f) => f.replace(/\.json$/, '')).sort();

  it('the seal-2 vectors verify under plain node, a withdrawn line among them (PR-3)', () => {
    expect(names()).toEqual(['01-area-lines', '02-withdrawn-line-and-gate', '03-closed-by-decision-and-accepted', '04-no-lines', '05-withdrawn-then-gate-no']);
    for (const TZ of ['Africa/Nairobi', 'America/Los_Angeles']) {
      const env: NodeJS.ProcessEnv = { ...process.env, TZ, NO_COLOR: '1' };
      delete env.FORCE_COLOR;
      const out = stripAnsi(execFileSync('node', [`${DIR}/verify.mjs`], { env }).toString()).trim().split('\n');
      expect(out, TZ).toEqual(names().map((n) => `ok ${n}`));
    }
    const m = (name: string) => JSON.parse(Buffer.from((JSON.parse(readFileSync(join(DIR, `${name}.json`), 'utf8')) as { manifestBase64: string }).manifestBase64, 'base64').toString('utf8'));
    const w = m('02-withdrawn-line-and-gate');
    // The withdrawn line's question is a withdrawal whose base is the line's raising version; the raising version is named.
    const withdrawn = w.lines.find((l: { questionId: string }) => l.questionId === 'Q-PP-05');
    expect(w.decisions.find((d: { question: string }) => d.question === 'Q-PP-05')).toMatchObject({ none: true, withdrawal: expect.any(String) });
    expect(manifestIds(w).decisionVersions).toContain(withdrawn.decisionVersionId);
    expect(m('04-no-lines').lines).toEqual([]);
    expect(withdrawn.status).toBe('withdrawn');
    // Ruling T6-R1 with sfh L1: a question withdrawn and then left out by the gate reads withdrawn, as on screens (lineStatus).
    const g = m('05-withdrawn-then-gate-no');
    expect(g.decisions.find((d: { question: string }) => d.question === 'Q-PP-13')).toMatchObject({ derived: 'not_applicable_gate' });
    expect(g.lines).toEqual([expect.objectContaining({ questionId: 'Q-PP-13', current: expect.objectContaining({ status: 'withdrawn' }), gate: expect.objectContaining({ scopeAnswer: 'no' }), status: 'withdrawn' })]);
  });
});
