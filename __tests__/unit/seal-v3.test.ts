import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { canonicalManifestBytes, fingerprintHex, saltedDigestHex } from '@/lib/integrity/canonical.mjs';
import {
  FORMAT_V2, FORMAT_V3, checkSealRows, formatHasLines, formatHasParts, manifestFromRows, planFromManifest, trustedManifest,
  type ManifestPlan, type SealSourceRows, type TombstoneRow,
} from '@/lib/integrity/sealCheck.mjs';
import { sealFormatFor } from '@/lib/seal/manifest';
import type { LoadedContent } from '@/types/content';
import type { SealManifestV3 } from '@/types/seal';
import { partTextsJson } from '@/lib/decision/partTexts';

/** The third seal format: the second's manifest plus the parts of each answer. Rows in `row_to_json` form, from a `/1` vector's shapes. */

type Row = Record<string, unknown>;
type Rows = { -readonly [K in keyof SealSourceRows]: Row[] };
const v1 = JSON.parse(readFileSync('docs/formats/seal-1-vectors/04-reopened-finding.json', 'utf8')) as { rows: Record<string, Row[]> };
const SALT = Buffer.from('partTextsSalt-16');
const version = (questionId: string, status: string | null, parts: { codes: Row | null; texts: string | null }, extra: Row = {}): Row => ({
  ...v1.rows.decision_versions[0], id: `dv-${questionId}`, questionId, versionNumber: 1, baseVersionNumber: null, status, contentVersionId: 'fv_fixture_0_0_1',
  reasonCode: status === 'not_yet' ? 'ny_planned_later' : null, receivedAt: '2026-11-02T08:11:00+00:00',
  partCodes: parts.codes, partTexts: parts.texts, partTextsSalt: `\\x${SALT.toString('hex')}`, answerCode: null, ...extra,
});
const TEXTS = partTextsJson({ threshold: '5 points', missing: 'recordings' })!;
/** One question for each line of the format's table. */
const QUESTIONS: Record<string, Row> = {
  'Q-PP-07': version('Q-PP-07', 'done', { codes: { result: 'too_little', basis: 'record' }, texts: TEXTS }),
  'Q-PP-08': version('Q-PP-08', 'partly', { codes: { result: 'none' }, texts: null }),
  'Q-PP-09': version('Q-PP-09', 'done', { codes: {}, texts: null }),
  'Q-PP-10': version('Q-PP-10', 'not_yet', { codes: null, texts: null }),
  'Q-PP-11': version('Q-PP-11', 'withdrawn', { codes: null, texts: null }, { partTextsSalt: null }),
};
const rowsOf = (over: Record<string, Row> = {}): Rows => ({
  seals: v1.rows.seals.map((s) => ({ ...s, id: 'sl-3' })), stage_reviews: v1.rows.stage_reviews, framework_versions: v1.rows.framework_versions,
  decision_versions: Object.entries(QUESTIONS).map(([q, r]) => ({ ...r, ...over[q] })),
  decision_evidence: [], evidence: [], findings: [], finding_lines: [], finding_events: [], mitigation_versions: [], mitigation_evidence: [], accepted_risks: [], item_decisions: [], project_facts: [], action_confirmations: [],
});
const plan = (format: ManifestPlan['format'] = FORMAT_V3): ManifestPlan => ({
  sealId: 'sl-3', format, lines: [], ...(format === FORMAT_V3 && { items: [], answers: [] }),
  questions: [...Object.keys(QUESTIONS).map((question) => ({ question, derivedFrom: null, version: `dv-${question}` })), { question: 'Q-PP-12', derivedFrom: null, version: null }],
  ids: { decisionVersions: Object.keys(QUESTIONS).map((q) => `dv-${q}`), evidence: [], findings: [], findingEvents: [], mitigationVersions: [], acceptedRisks: [], ...(format === FORMAT_V3 && { items: [], history: [], itemDecisions: [], facts: [], confirmations: [] }) },
});
const digest = (json: string) => saltedDigestHex(SALT, 'partTexts', json);
const sealOf = (rows: Rows, p = plan(), tombstones: TombstoneRow[] = []) => {
  const bytes = canonicalManifestBytes(manifestFromRows(rows, p, tombstones));
  return { sealId: 'sl-3', manifestBytes: bytes, fingerprint: fingerprintHex(bytes) };
};
const tombstone = (d: string): TombstoneRow => ({ id: 't-1', targetTable: 'decision_versions', targetId: 'dv-Q-PP-07', field: 'partTexts', digest: d, at: '2026-12-01T10:00:00+00:00' });
const partsIn = (m: unknown) => Object.fromEntries((m as SealManifestV3).decisions.map((d) => [d.question, 'parts' in d ? d.parts : 'no key']));

describe('the third seal format', () => {
  it('has the lines of the second, and the parts of its own', () => {
    expect([formatHasLines('makrai.seal/1'), formatHasLines(FORMAT_V2), formatHasLines(FORMAT_V3)]).toEqual([false, true, true]);
    expect([formatHasParts('makrai.seal/1'), formatHasParts(FORMAT_V2), formatHasParts(FORMAT_V3)]).toEqual([false, false, true]);
  });
  it('writes the codes as they are and the texts as one fingerprint, for every kind of answer', () => {
    const m = manifestFromRows(rowsOf(), plan());
    expect(m.format).toBe(FORMAT_V3);
    expect(partsIn(m)).toEqual({
      'Q-PP-07': { codes: { basis: 'record', result: 'too_little' }, texts: { d: digest(TEXTS) } },
      'Q-PP-08': { codes: { result: 'none' }, texts: null },
      'Q-PP-09': { codes: {}, texts: null },
      'Q-PP-10': null,
      'Q-PP-11': 'no key',
      'Q-PP-12': 'no key',
    });
    expect(planFromManifest(m)).toEqual({ ...plan(), ids: { ...plan().ids } });
    expect(Buffer.from(canonicalManifestBytes(m)).toString('utf8')).not.toMatch(/recordings|points/);
  });
  it('checks against its rows', () => {
    expect(checkSealRows({ ...sealOf(rowsOf()), rows: rowsOf(), tombstones: [] })).toEqual({ kind: 'valid', erasedFields: 0, erasedFiles: 0, erasedOn: null, clockWarnings: [] });
  });
  it.each<[string, Record<string, Row>, string]>([
    ['another code', { 'Q-PP-07': { partCodes: { result: 'none', basis: 'record' } } }, 'decisions[Q-PP-07].parts.codes.result'],
    ['a code gone', { 'Q-PP-07': { partCodes: { basis: 'record' } } }, 'decisions[Q-PP-07].parts.codes'],
    ['a code added to an empty set', { 'Q-PP-09': { partCodes: { result: 'none' } } }, 'decisions[Q-PP-09].parts.codes'],
    ['another text', { 'Q-PP-07': { partTexts: TEXTS.replace('5', '6') } }, 'decisions[Q-PP-07].parts.texts'],
    ['another salt', { 'Q-PP-07': { partTextsSalt: '\\x00' } }, 'decisions[Q-PP-07].parts.texts'],
    ['a text without its salt', { 'Q-PP-07': { partTextsSalt: null } }, 'decisions[Q-PP-07].parts.texts'],
    ['a text gone with no record of an erasure', { 'Q-PP-07': { partTexts: null } }, 'decisions[Q-PP-07].parts.texts'],
    ['a text where there was none', { 'Q-PP-08': { partTexts: TEXTS } }, 'decisions[Q-PP-08].parts.texts'],
    ['the whole set gone', { 'Q-PP-08': { partCodes: null } }, 'decisions[Q-PP-08].parts'],
    ['a set where there was none', { 'Q-PP-10': { partCodes: {} } }, 'decisions[Q-PP-10].parts'],
    ['a text beside no set at all', { 'Q-PP-10': { partTexts: TEXTS } }, 'decisions[Q-PP-10].parts'],
    ['a code that is no text', { 'Q-PP-08': { partCodes: { result: 1 } } }, 'decisions[Q-PP-08].parts.codes'],
    ['a list for the codes', { 'Q-PP-08': { partCodes: ['none'] } }, 'decisions[Q-PP-08].parts.codes'],
  ])('%s in the row is a difference, and the check names where', (_what, over, at) => {
    expect(checkSealRows({ ...sealOf(rowsOf()), rows: rowsOf(over), tombstones: [] })).toEqual({ kind: 'mismatch', firstDifference: at });
  });
  it('texts erased after sealing read as erased, and only with the tombstone of that text', () => {
    const erased = rowsOf({ 'Q-PP-07': { partTexts: null, partTextsSalt: null } });
    expect(checkSealRows({ ...sealOf(rowsOf()), rows: erased, tombstones: [tombstone(digest(TEXTS))] })).toMatchObject({ kind: 'valid', erasedFields: 1, erasedOn: '2026-12-01' });
    expect(checkSealRows({ ...sealOf(rowsOf()), rows: erased, tombstones: [tombstone(digest('{}'))] })).toEqual({ kind: 'mismatch', firstDifference: 'decisions[Q-PP-07].parts.texts' });
  });
  it('texts erased before sealing are sealed by the fingerprint the erasure kept', () => {
    const erased = rowsOf({ 'Q-PP-07': { partTexts: null, partTextsSalt: null } });
    const t = [tombstone(digest(TEXTS))];
    expect(partsIn(manifestFromRows(erased, plan(), t))['Q-PP-07']).toEqual({ codes: { basis: 'record', result: 'too_little' }, texts: { d: digest(TEXTS) } });
    expect(checkSealRows({ ...sealOf(erased, plan(), t), rows: erased, tombstones: t })).toMatchObject({ kind: 'valid', erasedFields: 1 });
  });
  it('the builder refuses codes the database would refuse', () => {
    for (const partCodes of [['none'], { result: 1 }, { result: null }, 'none']) {
      expect(() => manifestFromRows(rowsOf({ 'Q-PP-08': { partCodes } }), plan())).toThrow(/partCodes/);
    }
  });
  it('a manifest with malformed parts is not one of this format', () => {
    const m = manifestFromRows(rowsOf(), plan()) as SealManifestV3;
    const first = m.decisions.findIndex((d) => d.question === 'Q-PP-07');
    const none = m.decisions.findIndex((d) => d.question === 'Q-PP-12');
    const outcome = (at: number, change: (d: Row) => void) => {
      const copy = structuredClone(m) as unknown as { decisions: Row[] };
      change(copy.decisions[at]!);
      const bytes = canonicalManifestBytes(copy as never);
      return trustedManifest({ sealId: 'sl-3', manifestBytes: bytes, fingerprint: fingerprintHex(bytes) });
    };
    expect(outcome(first, () => {}).kind).toBe('trusted');
    const bad = [undefined, [], 'x', {}, { codes: {} }, { codes: {}, texts: 'x' }, { codes: [], texts: null }, { codes: { result: 1 }, texts: null }, { codes: {}, texts: null, more: 1 }];
    for (const parts of bad) {
      expect(outcome(first, (d) => { if (parts === undefined) delete d.parts; else d.parts = parts; }), JSON.stringify(parts)).toEqual({ kind: 'mismatch', firstDifference: 'format' });
    }
    expect(outcome(none, (d) => { d.parts = null; })).toEqual({ kind: 'mismatch', firstDifference: 'format' });
  });
});

describe('the earlier formats beside it', () => {
  it('a seal of the second format has no parts, whatever the rows hold, and reads rows of a backup without the columns', () => {
    const old = rowsOf();
    for (const r of old.decision_versions) for (const k of ['partCodes', 'partTexts', 'partTextsSalt']) delete r[k];
    const s = sealOf(old, plan(FORMAT_V2));
    expect(sealOf(rowsOf(), plan(FORMAT_V2)).fingerprint).toBe(s.fingerprint);
    expect(Buffer.from(s.manifestBytes).toString('utf8')).not.toContain('"parts"');
    expect(checkSealRows({ ...s, rows: rowsOf(), tombstones: [] }).kind).toBe('valid');
    expect(checkSealRows({ ...s, rows: old, tombstones: [] }).kind).toBe('valid');
  });
  it('parts in a manifest that says it is of the second format are not of that format', () => {
    const m = { ...(manifestFromRows(rowsOf(), plan()) as unknown as Row), format: FORMAT_V2 };
    const bytes = canonicalManifestBytes(m as never);
    expect(checkSealRows({ sealId: 'sl-3', manifestBytes: bytes, fingerprint: fingerprintHex(bytes), rows: rowsOf(), tombstones: [] })).toMatchObject({ kind: 'mismatch' });
  });
});

it('content that asks for parts in any one stage gives the third format, and content that asks for none the second', () => {
  const content = (...parts: Array<object[] | undefined>) => ({ questions: new Map(parts.map((answerParts, n) => [`Q-${n}`, answerParts === undefined ? {} : { answerParts }])) }) as unknown as LoadedContent;
  expect(sealFormatFor(content(undefined, undefined))).toBe(FORMAT_V2);
  expect(sealFormatFor(content([{}], undefined))).toBe(FORMAT_V3);
  expect(sealFormatFor(content(undefined, [{}]))).toBe(FORMAT_V3);
});

/** Every line outside the check itself that names a format, and why it may. A reader asks `formatHasLines` or `formatHasParts`. */
const NAMES_A_FORMAT: Record<string, string> = {
  'lib/integrity/sealCheck.d.mts': 'the types of the constants',
  'lib/seal/manifest.ts': 'the one place that chooses the format of a new seal',
  'types/seal.ts': 'the types of the manifests',
};
it('no other file names a format, so a later format is not read as an earlier one', () => {
  const named = ['lib', 'app', 'components', 'scripts', 'ops', 'prisma', 'e2e', 'types'].filter((root) => existsSync(root)).flatMap((root) => readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile() && /\.(ts|tsx|mts|mjs|js|sh|sql|prisma)$/.test(f.name)).map((f) => join(f.parentPath, f.name)))
    .filter((f) => f !== join('lib', 'integrity', 'sealCheck.mjs') && /FORMAT_V\d|makrai\.seal\/\d/.test(readFileSync(f, 'utf8')));
  expect(named.sort()).toEqual(Object.keys(NAMES_A_FORMAT).sort());
});
