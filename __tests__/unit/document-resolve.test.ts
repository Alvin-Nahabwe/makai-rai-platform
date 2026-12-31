import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import type { DecisionVersionRow, OutsideRole, ScopeAnswer, Stage, StoredDecisionStatus } from '@/types/record';
import { STAGES } from '@/types/record';
import type { ContentRef, EvidenceItemView, UserRef } from '@/types/api';
import type { FieldMap, FieldMapEntry } from '@/types/documents';
import type { LoadedContent } from '@/types/content';
import { loadContent, runningContent } from '@/lib/content/loader';
import { loadFieldMap } from '@/lib/documents/fieldMaps';
import { notApplicablePrints } from '@/lib/documents/notApplicablePrints';
import {
  NOT_RECORDED, NOT_RECORDED_AT_ISSUE, NO_EVIDENCE, PROJECT_MARK, SOURCE_RESOLVERS, TYPED_MARK, resolveFields,
  type DocumentSnapshot, type SealedDecision, type SealedStage,
} from '@/lib/documents/resolve';
import { formatFingerprint } from '@/lib/seal/format';
import { claimMatches } from '@/lib/claims/pattern';

// The cases about names give areas and controls another name in the running content than in the content a seal was made on, or add
// one that only the running content holds; one case gives a listed version (`renamedVersion`) other names than the rest. Every other
// case reads the fixture as it is.
const running = vi.hoisted(() => ({
  renamedAreas: [] as string[], renamedControls: [] as string[], addedAreas: [] as string[], addedControls: [] as string[],
  approved: false, renamedTo: 'Renamed in running content', renamedVersion: null as string | null, versionName: 'Named by the other seal',
}));
vi.mock('@/lib/content/loader', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/content/loader')>();
  const renamed = <T extends { name: string }>(all: ReadonlyMap<string, T>): Map<string, T> => new Map([...all].map(([id, x]) => [id, { ...x, name: running.versionName }]));
  /** A version's content, with other names when it is the renamed one, whether it is read alone or in the list of versions. */
  const ofVersion = (c: LoadedContent): LoadedContent => (c.semver === running.renamedVersion ? { ...c, areas: renamed(c.areas), controls: renamed(c.controls) } : c);
  return {
    ...actual,
    loadContent: (semver: string) => ofVersion(actual.loadContent(semver)),
    listedContents: () => actual.listedContents().map(ofVersion),
    runningContent: () => {
      const c = actual.runningContent();
      const { renamedAreas, renamedControls, addedAreas, addedControls, approved } = running;
      if (!approved && [renamedAreas, renamedControls, addedAreas, addedControls].every((ids) => ids.length === 0)) return c;
      // Copies only: the loader's own content, which a seal on this version reads, keeps its names.
      const named = <T extends { id: string; name: string }>(all: ReadonlyMap<string, T>, ids: string[]): Map<string, T> => {
        const out = new Map(all);
        for (const id of ids) out.set(id, { ...(all.get(id) ?? ([...all.values()][0] as T)), id, name: running.renamedTo });
        return out;
      };
      return {
        ...c, areas: named(c.areas, [...renamedAreas, ...addedAreas]), controls: named(c.controls, [...renamedControls, ...addedControls]),
        controlSuggestionsApproved: approved || c.controlSuggestionsApproved,
      };
    },
  };
});

const content: LoadedContent = loadContent('0.0.1-fixture');
const dataCardMap: FieldMap = loadFieldMap('data_card');
const modelCardMap: FieldMap = loadFieldMap('model_card');
const CV: ContentRef = { contentVersionId: 'cv1', semver: '0.0.1-fixture', contentHash: 'h' };
const FINGERPRINT = 'c0ffee00'.repeat(8);
const entry: FieldMapEntry = { fieldId: 'X-01', label: 'X', section: 'S', sources: [], typedAddition: false };

const user = (name: string): UserRef => ({ userId: `u-${name}`, name, formerMember: false });
const file = (id: string): EvidenceItemView => ({
  id, kind: 'file', fileName: `${id}-protocol.pdf`, mimeType: 'application/pdf', byteSize: 100, sha256: 'ab'.repeat(32), url: null, label: null,
  uploadedBy: null, uploadedAt: '2026-10-30T09:00:00.000Z', erased: null,
});

interface Spec {
  v?: number; status?: StoredDecisionStatus | null; reason?: string | null; reasonCode?: string | null; scopeAnswer?: ScopeAnswer | null;
  decidedBy?: { kind: 'outside_role'; role: OutsideRole } | { kind: 'member'; name: string }; enteredBy?: string;
  evidence?: EvidenceItemView[]; ticked?: string[]; reasonErased?: { erasedOn: string } | null; declared?: string;
}
const decision = (s: Spec): Spec => s;
const stemOf = (id: string) => (content.questions.get(id) as { text: string }).text;
const optionsOf = (id: string) => [...((content.questions.get(id) as { options?: readonly string[] }).options ?? [])];

function sealedDecision(qid: string, s: Spec): SealedDecision {
  const v = s.v ?? 1;
  const declared = s.declared ?? '2026-10-12';
  const row: DecisionVersionRow = {
    id: `dv-${qid}-${v}`, orgId: 'o', projectId: 'p', stage: (content.questions.get(qid) as { stage: Stage }).stage, questionId: qid, contentVersionId: 'cv1',
    versionNumber: v, baseVersionNumber: null, status: s.status === undefined ? 'done' : s.status, scopeAnswer: s.scopeAnswer ?? null,
    optionsInPlace: s.ticked ?? [], reasonCode: s.reasonCode ?? null, reason: s.reason === undefined ? 'A reason.' : s.reason, reasonSalt: null, partCodes: null, answerCode: null, partTexts: null, partTextsSalt: null,
    decidedByUserId: s.decidedBy?.kind === 'member' ? `u-${s.decidedBy.name}` : null, decidedByRole: s.decidedBy?.kind === 'outside_role' ? s.decidedBy.role : null,
    declaredOn: new Date(`${declared.length === 4 ? `${declared}-01-01` : declared.length === 7 ? `${declared}-01` : declared}T00:00:00Z`),
    declaredPrecision: declared.length === 4 ? 'year' : declared.length === 7 ? 'month' : 'day', withdrawalCode: null,
    enteredById: 'u-enterer', enteredByRole: 'assessor', receivedAt: new Date('2026-10-30T09:00:00Z'), requestId: 'r', requestDigest: 'd', evidenceIds: (s.evidence ?? []).map((e) => e.id),
  };
  return {
    row, content: CV, enteredBy: user(s.enteredBy ?? 'Amina N.'),
    decidedBy: s.decidedBy === undefined ? { kind: 'member', user: user('Amina N.') } : s.decidedBy.kind === 'member' ? { kind: 'member', user: user(s.decidedBy.name) } : s.decidedBy,
    evidence: s.evidence ?? [], reasonErased: s.reasonErased ?? null,
  };
}

function sealedStage(stage: Stage, n: number, decisions: Map<string, SealedDecision>): SealedStage {
  return {
    stage,
    seal: {
      kind: 'sealed', sealId: `seal-${stage}`, sealNumber: n, reviewId: `review-${stage}`, reviewName: `${stage[0].toUpperCase()}${stage.slice(1)} review 1`,
      fingerprint: FINGERPRINT, sealedAt: '2026-11-01T09:30:15.000Z', sealedBy: user('Sealer S.'), sealedByRole: 'owner', enteredByPeople: 2,
    },
    preparedFor: null, manifest: {} as never, decisions, derived: new Map(), lines: [], findings: [],
  };
}

function snapshot(decisions: Record<string, Spec>, over: { project?: Partial<DocumentSnapshot['project']> & { metadata?: Record<string, string | null> }; reviewStage?: Stage; sealed?: Stage[]; erasures?: Partial<DocumentSnapshot['erasures']> } = {}): DocumentSnapshot {
  const sealed = over.sealed ?? [...STAGES];
  const byStage = new Map<Stage, Map<string, SealedDecision>>(STAGES.map((s) => [s, new Map()]));
  for (const [qid, s] of Object.entries(decisions)) {
    const d = sealedDecision(qid, s);
    byStage.get(d.row.stage)?.set(qid, d);
  }
  const stages = Object.fromEntries(STAGES.map((s, i) => [s, sealed.includes(s) ? sealedStage(s, i + 1, byStage.get(s) as Map<string, SealedDecision>) : null])) as DocumentSnapshot['stages'];
  const reviewStage = over.reviewStage ?? 'pre-processing';
  return {
    provenance: { kind: 'sealed' }, documentType: 'data_card', reviewStage, chosen: stages[reviewStage] as SealedStage, stages, contents: new Map([['cv1', content]]),
    project: { name: 'Project', description: null, ...over.project, metadata: over.project?.metadata ?? {} }, organisationName: 'Org', today: '2026-11-05',
    erasures: { evidence: new Map(), findings: new Map(), mitigation_versions: new Map(), accepted_risks: new Map(), stage_reviews: new Map(), ...over.erasures },
  };
}
const snapWith = (decisions: Record<string, Spec>, project?: { metadata?: Record<string, string | null> }) => snapshot(decisions, { project });
const snapshotWith = (decisions: Record<string, Spec>, erasures: Partial<DocumentSnapshot['erasures']>) => snapshot(decisions, { erasures });
const snapIpOnly = () => snapshot({}, { reviewStage: 'in-processing', sealed: ['in-processing'] });

type Resolved = ReturnType<typeof resolveFields>;
const text = (r: Resolved, id: string): string | null => (r.fields.find((f) => f.fieldId === id) as { text: string | null }).text;
const provenance = (r: Resolved, id: string): string => (r.fields.find((f) => f.fieldId === id) as { provenance: string }).provenance;
const part = <K extends keyof typeof SOURCE_RESOLVERS>(kind: K, source: Parameters<(typeof SOURCE_RESOLVERS)[K]>[0], snap: DocumentSnapshot, e: FieldMapEntry = entry, seen = new Map<string, string>()) =>
  (SOURCE_RESOLVERS[kind] as unknown as (s: unknown, snap: DocumentSnapshot, t: Record<string, string>, e: FieldMapEntry, seen: Map<string, string>) => { text: string | null; sources: Array<{ sourceTable: string; sourceId: string; field: string | null }> })(source, snap, {}, e, seen);

describe('record fields', () => {
  it('FR-DOC-02: a decided record field prints its reason with "Q-PP-12 v1", and an empty licence prints Not recorded', () => {
    const r = resolveFields(dataCardMap, snapWith({ 'Q-PP-12': decision({ v: 1, status: 'done', reason: 'Two coders labelled every visit.' }) }), {});
    expect(text(r, 'DC-19')).toContain('Two coders labelled every visit.');
    expect(provenance(r, 'DC-19')).toContain(decisionSource('Q-PP-12', 1));
    expect(provenance(r, 'DC-19')).toContain(decidedByLine('Amina N.', '12 Oct 2026'));
    expect(text(r, 'DC-25')).toBe(null);
    expect(r.notRecordedFields).toContain('DC-25');
  });

  it('FR-DOC-02 (D7, D9): an outside-role decision names the member and the role, and no evidence prints the line', () => {
    const r = resolveFields(dataCardMap, snapWith({ 'Q-PP-13': decision({ v: 1, status: 'done', decidedBy: { kind: 'outside_role', role: 'ethics_committee' }, enteredBy: 'Amina N.', evidence: [] }) }), {});
    expect(text(r, 'DC-16')).toContain(outsideRoleLine('Amina N.', 'Ethics committee'));
    expect(text(r, 'DC-16')).toContain(NO_EVIDENCE);
  });

  it('D2: not applicable prints the code label and the reason', () => {
    const r = resolveFields(dataCardMap, snapWith({ 'Q-PP-18': decision({ v: 1, status: 'not_applicable', reasonCode: 'na_no_personal_data', reason: 'Whole register used.' }) }), {});
    expect(text(r, 'DC-07')).toMatch(/Not applicable \(.+\)\. Reason: 'Whole register used\.'/);
    expect(text(r, 'DC-07')).toContain('No personal data is involved');
    expect(text(r, 'DC-07')).toContain(stemOf('Q-PP-18'));
    expect(text(r, 'DC-07')).toContain(NO_EVIDENCE);
  });

  it('answer cost: a decision with reason null prints no Reason line, whatever its status; an erased reason keeps its line', () => {
    for (const status of ['done', 'partly'] as const) {
      const r = resolveFields(dataCardMap, snapWith({ 'Q-PP-12': decision({ v: 1, status, reason: null }) }), {});
      expect(text(r, 'DC-19')).not.toContain('Reason');
      expect(text(r, 'DC-19')).not.toContain('Not recorded');
    }
    const na = resolveFields(dataCardMap, snapWith({ 'Q-PP-18': decision({ v: 1, status: 'not_applicable', reasonCode: 'na_no_personal_data', reason: null }) }), {});
    expect(text(na, 'DC-07')).toContain('Not applicable (No personal data is involved).');
    expect(text(na, 'DC-07')).not.toContain('Reason');
    const gone = resolveFields(dataCardMap, snapWith({ 'Q-PP-18': decision({ v: 1, status: 'not_applicable', reasonCode: 'na_no_personal_data', reason: null, reasonErased: { erasedOn: '2026-11-04' } }) }), {});
    expect(text(gone, 'DC-07')).toContain(`Reason: ${docTextErasedLine('2026-11-04')}`);
  });

  it('D4: a question feeding a second field of one document prints See <first field id>, and the first field prints the whole decision', () => {
    const r = resolveFields(dataCardMap, snapWith({ 'Q-PP-08': decision({ v: 1, status: 'done', reason: 'From the clinic register.', evidence: [file('ev-3')] }) }), {});
    expect(text(r, 'DC-01')).toContain('From the clinic register.');
    expect(text(r, 'DC-01')).toContain(file('ev-3').fileName!);
    expect(text(r, 'DC-11')).toContain('See DC-01');
    expect(text(r, 'DC-11')).not.toContain(file('ev-3').fileName!);
  });

  it('D4 (round 10): Q-PP-12 feeds DC-19 and DC-20, so DC-19 holds its stem, status, reason and evidence and DC-20 reads See DC-19', () => {
    const r = resolveFields(dataCardMap, snapWith({ 'Q-PP-12': decision({ v: 1, status: 'partly', reason: 'Two coders labelled every visit.', evidence: [file('ev-9')] }) }), {});
    expect(text(r, 'DC-19')).toContain(stemOf('Q-PP-12'));
    expect(text(r, 'DC-19')).toMatch(/Status: Partly/);
    expect(text(r, 'DC-19')).toContain('Two coders labelled every visit.');
    expect(text(r, 'DC-19')).toContain(file('ev-9').fileName!);
    expect(text(r, 'DC-20')?.startsWith('See DC-19')).toBe(true);
    expect(text(r, 'DC-20')).not.toMatch(/Status:|Evidence:/);
    expect(r.sources).toEqual(expect.arrayContaining([{ sourceTable: 'decision_versions', sourceId: 'dv-Q-PP-12-1', field: 'reason' }, { sourceTable: 'evidence', sourceId: 'ev-9', field: null }]));
    expect(r.sources.filter((s) => s.sourceId === 'dv-Q-PP-12-1')).toHaveLength(1);
    expect(r.sources.filter((s) => s.sourceId === 'ev-9' && s.field === null)).toHaveLength(1);
  });

  it('D4 (round 10): Q-PP-16 feeds DC-09, DC-17 and DC-29, so DC-09 lists every option as Ticked or Not ticked and the other two read See DC-09', () => {
    const ticked = ['Missing data analysis', 'Data lineage/provenance tracking'];
    const r = resolveFields(dataCardMap, snapWith({ 'Q-PP-16': decision({ v: 1, status: 'done', reason: 'Two checks run.', ticked }) }), {});
    expect(optionsOf('Q-PP-16').length).toBeGreaterThan(ticked.length);
    for (const o of optionsOf('Q-PP-16')) expect(text(r, 'DC-09')).toContain(`${o}: ${ticked.includes(o) ? 'Ticked' : 'Not ticked'}`);
    expect(text(r, 'DC-17')).toContain('See DC-09');
    expect(text(r, 'DC-29')).toContain('See DC-09');
  });

  it('D4 and D9 (R11-19): a question that feeds one field prints the parts its map names and always an evidence line: the list, or "Evidence: none attached"', () => {
    const r = resolveFields(dataCardMap, snapWith({
      'Q-PP-18': decision({ v: 1, status: 'done', reason: 'Whole register used.', evidence: [] }), 'Q-PP-13': decision({ v: 1, status: 'done', reason: 'Consent forms kept.', evidence: [] }),
    }), {});
    expect(text(r, 'DC-07')).toContain('Whole register used.');
    expect(text(r, 'DC-07')).toContain(NO_EVIDENCE);
    expect(text(r, 'DC-16')).toContain(NO_EVIDENCE);
    const withFile = resolveFields(dataCardMap, snapWith({ 'Q-PP-18': decision({ v: 1, status: 'done', reason: 'Whole register used.', evidence: [file('ev-4')] }) }), {});
    expect(text(withFile, 'DC-07')).toContain(file('ev-4').fileName!);
    expect(text(withFile, 'DC-07')).not.toContain(NO_EVIDENCE);
    expect(withFile.sources).toEqual(expect.arrayContaining([{ sourceTable: 'evidence', sourceId: 'ev-4', field: null }]));
  });

  it('D4 and D9 (R12-11): a record_option extract and an options-only record extract of a question that feeds one field always end with an evidence line: the list, or "Evidence: none attached"', () => {
    const feeds = (q: string) => modelCardMap.fields.filter((f) => f.sources.some((s) => 'questionId' in s && s.questionId === q)).map((f) => f.fieldId);
    expect(feeds('Q-IP-13')).toEqual(['MC-18']);
    expect(feeds('Q-IP-06')).toEqual(['MC-20']);
    const opt = 'AUC-ROC curve analysis';
    const optionPart = (snap: DocumentSnapshot) => part('record_option', { kind: 'record_option', questionId: 'Q-IP-13', option: opt }, snap, { ...entry, fieldId: 'MC-18' });
    const bare = optionPart(snapWith({ 'Q-IP-13': decision({ v: 1, status: 'done', reason: 'Curve plotted.', ticked: [opt], evidence: [] }) }));
    expect(bare.text).toContain(`${opt}: Ticked`);
    expect(bare.text).toContain('Curve plotted.');
    expect(bare.text).toContain(NO_EVIDENCE);
    const withFile = optionPart(snapWith({ 'Q-IP-13': decision({ v: 1, status: 'done', reason: 'Curve plotted.', ticked: [], evidence: [file('ev-5')] }) }));
    expect(withFile.text).toContain(`${opt}: Not ticked`);
    expect(withFile.text).toContain(file('ev-5').fileName!);
    expect(withFile.text).not.toContain(NO_EVIDENCE);
    expect(withFile.sources).toEqual(expect.arrayContaining([{ sourceTable: 'evidence', sourceId: 'ev-5', field: null }]));
    expect(optionPart(snapWith({})).text).toBeNull();
    const optionsOnly = (snap: DocumentSnapshot) => part('record', { kind: 'record', questionId: 'Q-IP-06', parts: ['options'] }, snap, { ...entry, fieldId: 'MC-20' });
    expect(optionsOnly(snapWith({ 'Q-IP-06': decision({ v: 1, status: 'done', reason: 'x', ticked: ['Predictive Parity'], evidence: [] }) })).text).toContain(NO_EVIDENCE);
    expect(optionsOnly(snapWith({ 'Q-IP-06': decision({ v: 1, status: 'done', reason: 'x', ticked: [], evidence: [file('ev-6')] }) })).text).toContain(file('ev-6').fileName!);
    const whole = resolveFields(modelCardMap, snapWith({ 'Q-IP-13': decision({ v: 1, status: 'done', reason: 'Curve plotted.', ticked: [opt], evidence: [] }) }), {});
    expect(text(whole, 'MC-18')).toContain(NO_EVIDENCE);
  });

  it('FR-DOC-02 (D1 and D3 before D4, R11-20): a later field of a question with no decision reads Not recorded, and one whose stage was never sealed reads Not recorded at the time of issue, never See', () => {
    const later = (qid: string, firstId: string, fieldId: string, snap: DocumentSnapshot) =>
      part('record', { kind: 'record', questionId: qid, parts: ['reason'] }, snap, { ...entry, fieldId }, new Map([[qid, firstId]]));
    expect(later('Q-PP-12', 'DC-19', 'DC-20', snapWith({})).text).toBeNull();
    expect(later('Q-PO-01', 'MC-28', 'MC-29', snapIpOnly()).text).toBe(NOT_RECORDED_AT_ISSUE);
    const r = resolveFields(dataCardMap, snapWith({}), {});
    expect(text(r, 'DC-20') ?? '').not.toMatch(/^See /);
    expect(r.notRecordedFields).toEqual(expect.arrayContaining(['DC-19', 'DC-20']));
  });

  it('FR-DOC-02 (B38): a gate question prints "Scope answer: <Yes, No or Not sure>" in its first field, and its second field reads See', () => {
    const r = resolveFields(dataCardMap, snapWith({ 'Q-PP-GATE-SENSITIVE': decision({ v: 1, status: null, scopeAnswer: 'not_sure', reason: 'Not yet checked.' }) }), {});
    expect(text(r, 'DC-16')).toContain(personalDataAnswerLine('Not sure'));
    expect(text(r, 'DC-16')).toContain('Not yet checked.');
    expect(text(r, 'DC-35')).toContain('See DC-16');
    for (const [answer, word] of [['yes', 'Yes'], ['no', 'No']] as const) {
      const one = resolveFields(dataCardMap, snapWith({ 'Q-PP-GATE-SENSITIVE': decision({ v: 1, status: null, scopeAnswer: answer, reason: 'x' }) }), {});
      expect(text(one, 'DC-16')).toContain(`Answer to the personal data question: ${word}`);
    }
  });

  it('FR-DOC-02 FR-REV-08: an erased reason prints Erased on <date>, never the old text', () => {
    const r = resolveFields(dataCardMap, snapWith({ 'Q-PP-08': decision({ v: 1, status: 'done', reason: null, reasonErased: { erasedOn: '2026-11-04' } }) }), {});
    expect(text(r, 'DC-01')).toContain(docTextErasedLine('2026-11-04'));
  });

  it('FR-DOC-02 FR-REV-08: every printed record field and evidence file is a source row', () => {
    const r = resolveFields(dataCardMap, snapWith({ 'Q-PP-13': decision({ v: 1, status: 'done', reason: 'x', evidence: [file('ev-1')] }) }), {});
    expect(r.sources).toEqual(expect.arrayContaining([
      { sourceTable: 'decision_versions', sourceId: 'dv-Q-PP-13-1', field: 'reason' },
      { sourceTable: 'evidence', sourceId: 'ev-1', field: null },
    ]));
  });

  it('FR-DOC-05 (D3): a field from a stage never sealed reads Not recorded at the time of issue', () => {
    const r = resolveFields(modelCardMap, snapIpOnly(), {});
    expect(text(r, 'MC-28')).toBe(NOT_RECORDED_AT_ISSUE);
    expect(r.sealIds).toEqual(['seal-in-processing']);
  });

  it('FR-DOC-05: the seals a document used are the chosen seal first, then the other sealed stages it read in STAGES order', () => {
    const r = resolveFields(modelCardMap, snapshot({}, { reviewStage: 'in-processing' }), {});
    expect(r.sealIds).toEqual(['seal-in-processing', 'seal-pre-processing', 'seal-post-processing']);
  });
});

describe('project, typed and meta fields', () => {
  it('FR-DOC-02: a project field carries its mark; FR-DOC-03: a typed value carries its mark and an empty one is Not recorded', () => {
    const r = resolveFields(dataCardMap, snapWith({}, { metadata: { fundingSource: 'GIZ' } }), { 'DC-25': 'CC BY 4.0' });
    expect(text(r, 'DC-03')).toContain('GIZ');
    expect(text(r, 'DC-03')).toContain(PROJECT_MARK);
    expect(text(r, 'DC-25')).toContain('CC BY 4.0');
    expect(text(r, 'DC-25')).toContain(TYPED_MARK);
    expect(r.typedFieldIds).toEqual(expect.arrayContaining(['DC-25', 'DC-27']));
    expect(text(r, 'DC-27')).toBeNull();
  });

  it('FR-DOC-03: a typed addition prints after the record or project text, each with its own mark', () => {
    const r = resolveFields(dataCardMap, snapWith({}, { metadata: { fundingSource: 'GIZ' } }), { 'DC-03': 'plus a small grant' });
    const t = text(r, 'DC-03') as string;
    expect(t.indexOf('GIZ')).toBeLessThan(t.indexOf('plus a small grant'));
    expect(t.split(PROJECT_MARK)).toHaveLength(2);
    expect(t.split(TYPED_MARK)).toHaveLength(2);
    expect(r.typedFieldIds).toContain('DC-03');
  });

  it('FR-DOC-02 (round 10): a project value of other prints its companion text, and Other when the companion is empty', () => {
    const meta = { aiSystemType: 'other', aiSystemTypeOther: 'Triage chatbot', deploymentSector: 'other', deploymentSectorOther: 'Fisheries', datasetType: 'other', datasetTypeOther: 'Drone footage' };
    const m = resolveFields(modelCardMap, snapWith({}, { metadata: meta }), {});
    const d = resolveFields(dataCardMap, snapWith({}, { metadata: meta }), {});
    expect(text(m, 'MC-03')).toContain('Triage chatbot');
    expect(text(m, 'MC-10')).toContain('Fisheries');
    expect(text(d, 'DC-06')).toContain('Drone footage');
    for (const t of [text(m, 'MC-03'), text(m, 'MC-10'), text(d, 'DC-06')]) expect(t).not.toContain('other');
    const bare = resolveFields(modelCardMap, snapWith({}, { metadata: { aiSystemType: 'other', aiSystemTypeOther: null } }), {});
    expect(text(bare, 'MC-03')).toMatch(/^Other/);
    expect(text(resolveFields(modelCardMap, snapWith({}, { metadata: { aiSystemType: 'classification' } }), {}), 'MC-03')).toBe(`Classification\n${PROJECT_MARK}`);
  });

  it('FR-DOC-02 (round 10): a dataset size band prints its words, never the enum value', () => {
    const words: Array<[string, string]> = [['small_lt1k', 'Under 1,000 records'], ['medium_1k_100k', '1,000 to 99,999 records'], ['large_100k_1m', '100,000 to 1 million records'], ['very_large_gt1m', 'Over 1 million records'], ['unknown', 'Not known']];
    for (const [band, word] of words) {
      const p = part('project', { kind: 'project', field: 'datasetSize' }, snapWith({}, { metadata: { datasetSize: band } }));
      expect(p.text).toContain(word);
      expect(p.text).toContain(PROJECT_MARK);
      expect(p.text).not.toContain(band);
    }
    expect(part('project', { kind: 'project', field: 'datasetSize' }, snapWith({}, { metadata: { datasetSize: null } })).text).toBeNull();
  });

  it('FR-DOC-02 (round 10): processesPersonalData prints Yes or No, never true or false', () => {
    const p = (v: string | null) => part('project', { kind: 'project', field: 'processesPersonalData' }, snapWith({}, { metadata: { processesPersonalData: v } }));
    expect(p('true').text).toMatch(/^Yes\b/);
    expect(p('false').text).toMatch(/^No\b/);
    expect(`${p('true').text}${p('false').text}`).not.toMatch(/true|false/);
    expect(p(null).text).toBeNull();
  });

  it('FR-DOC-02: the project name and description are fields a map may name', () => {
    const snap = snapshot({}, { project: { name: 'Malaria triage', description: 'A study.' } });
    expect(part('project', { kind: 'project', field: 'name' }, snap).text).toContain('Malaria triage');
    expect(part('project', { kind: 'project', field: 'description' }, snap).text).toContain('A study.');
  });

  it('FR-DOC-03 (D5, MC-18): a typed metric prints as typed, with its mark', () => {
    const r = resolveFields(modelCardMap, snapWith({}), { 'MC-18': 'accuracy 0.81' });
    expect(text(r, 'MC-18')).toContain('accuracy 0.81');
    expect(text(r, 'MC-18')).toContain(TYPED_MARK);
  });

  it('FR-DOC-03 (CG-10): the ethics review reads its sub-fields and prints each state', () => {
    const at = (typed: Record<string, string>) => text(resolveFields(dataCardMap, snapWith({}), typed), 'DC-15');
    expect(at({ 'DC-15:state': 'approved', 'DC-15:committee': 'MakREC', 'DC-15:reference': 'REC-1', 'DC-15:date': '2026-03-02' })).toContain('Approved (committee: MakREC; reference: REC-1; date: 2 Mar 2026)');
    expect(at({ 'DC-15:state': 'approved', 'DC-15:date': 'in March' })).toContain('date: in March)');
    expect(at({ 'DC-15:state': 'submitted' })).toContain('Submitted, awaiting decision');
    expect(at({ 'DC-15:state': 'not_required', 'DC-15:why': 'No people', 'DC-15:decidedBy': 'Supervisor' })).toContain('Not required (why: No people; decided by: Supervisor)');
    expect(at({ 'DC-15:state': 'approved', 'DC-15:committee': 'MakREC' })).toContain(`reference: ${NOT_RECORDED}`);
    expect(at({})).toBeNull();
    expect(at({ 'DC-15:state': 'approved' })).toContain(TYPED_MARK);
  });

  it('FR-DOC-02 (meta): the seals field names who sealed and how many people entered the decisions; the fingerprint is in groups of four', () => {
    const r = resolveFields(dataCardMap, snapWith({}), {});
    expect(text(r, 'DC-33')).toContain('sealed');
    expect(text(r, 'DC-33')).toMatch(/entered by \d+ (person|people)/);
    expect(text(r, 'DC-33')).toContain(formatFingerprint(FINGERPRINT, 'full'));
  });

  it('FR-DOC-05 (meta): the seals field lists only the seals the document used, the chosen one first', () => {
    const r = resolveFields(modelCardMap, snapIpOnly(), {});
    const t = text(r, 'MC-31') as string;
    expect(t.match(/Fingerprint/g)).toHaveLength(1);
    expect(t).toContain('In-processing review 1');
    expect(r.sealIds).toEqual(['seal-in-processing']);
  });

  it('FR-DOC-02 (meta): the deciders field lists the distinct deciders of the extracts the document prints', () => {
    const r = resolveFields(dataCardMap, snapWith({
      'Q-PP-08': decision({ v: 1, decidedBy: { kind: 'member', name: 'Amina N.' } }), 'Q-IP-01': decision({ v: 1, decidedBy: { kind: 'outside_role', role: 'supervisor' } }),
      'Q-PP-13': decision({ v: 1, decidedBy: { kind: 'member', name: 'Amina N.' } }),
    }), {});
    const t = text(r, 'DC-32') as string;
    expect(t.match(/Amina N\./g)).toHaveLength(1);
    expect(t).not.toContain('Supervisor');   // Q-IP-01 feeds no data card field, so its decider is not printed
    expect(text(resolveFields(dataCardMap, snapWith({}), {}), 'DC-32')).toBeNull();
  });
});

describe('findings, mitigations and accepted risks', () => {
  function withFindings(): DocumentSnapshot {
    const snap = snapshot({}, { reviewStage: 'in-processing' });
    const stage = snap.stages['in-processing'] as SealedStage;
    const base = { projectId: 'p', stage: 'in-processing' as const, raisedBy: user('Amina N.'), raisedAt: '2026-10-01T00:00:00.000Z', openMitigations: 0, hasNoMitigation: true, overdueMitigations: 0, decisionVersionId: null, questionId: null };
    const mitigation = (status: 'done' | 'planned') => ({
      id: `mv-${status}`, findingId: 'f1', mitigationId: 'm1', versionNumber: 1, baseVersionNumber: null, what: 'Reweight the sample.', changeNote: null, owner: user('Joan K.'),
      dueDate: '2026-12-01', status, kind: 'action' as const, followsControl: null, closureNote: status === 'done' ? 'Checked on the held-out set.' : null,
      closureDecisionVersionId: null, cancelReason: null, enteredBy: user('Joan K.'), enteredByRole: 'assessor' as const, findingSeq: 2, receivedAt: '2026-10-02T00:00:00.000Z', evidence: [], erasedFields: [],
    });
    (stage as { findings: unknown }).findings = [
      { finding: { ...base, id: 'f1', source: 'team', riskArea: 'IP-01', title: 'Subgroup gap', description: 'Recall is lower for children.', state: 'closed_mitigation' }, mitigations: [mitigation('done')], acceptedRisk: null, events: [] },
      { finding: { ...base, id: 'f2', source: 'team', riskArea: 'IP-09', title: 'Elsewhere', description: 'Other area.', state: 'open' }, mitigations: [mitigation('planned')], acceptedRisk: null, events: [] },
      { finding: { ...base, id: 'f3', source: 'team', riskArea: 'IP-02', title: 'Residual', description: 'Accepted for now.', state: 'closed_accepted_risk' }, mitigations: [], events: [],
        acceptedRisk: { id: 'ar1', findingId: 'f3', acceptedBy: { kind: 'outside_role', role: 'supervisor' }, accepterRole: null, reason: 'Low impact.', lookAgainNote: null, lookAgainOn: '2027-01-15', enteredBy: user('Joan K.'), enteredByRole: 'owner', findingSeq: 3, receivedAt: '2026-10-03T00:00:00.000Z', erasedFields: [] } },
    ];
    return snap;
  }

  it('FR-DOC-02 (10.3.1): findings print their source, risk area, title, description and state, only for the map\'s risk areas', () => {
    const r = resolveFields(modelCardMap, withFindings(), {});
    const t = text(r, 'MC-23') as string;
    expect(t).toContain('Subgroup gap');
    expect(t).toContain('Recall is lower for children.');
    expect(t).toContain('Raised by the team');
    expect(t).toContain('IP-01');
    expect(t).toMatch(/Closed by a mitigation/);
    expect(t).toContain('Residual');
    expect(t).not.toContain('Elsewhere');
    expect(r.sources).toEqual(expect.arrayContaining([{ sourceTable: 'findings', sourceId: 'f1', field: 'title' }, { sourceTable: 'findings', sourceId: 'f1', field: 'description' }]));
  });

  it('FR-DOC-02: mitigations marked done print what, owner, due date and the closure note; accepted risks print who, why and the date to look again', () => {
    const r = resolveFields(modelCardMap, withFindings(), {});
    const m = text(r, 'MC-24') as string;
    expect(m).toContain('Reweight the sample.');
    expect(m).toContain('Joan K.');
    expect(m).toContain('1 Dec 2026');
    expect(m).toContain('Checked on the held-out set.');
    expect(r.sources).toEqual(expect.arrayContaining([{ sourceTable: 'mitigation_versions', sourceId: 'mv-done', field: 'what' }, { sourceTable: 'mitigation_versions', sourceId: 'mv-done', field: 'closureNote' }]));
    const a = text(r, 'MC-25') as string;
    expect(a).toContain('Low impact.');
    expect(a).toContain('15 Jan 2027');
    expect(a).toContain(outsideRoleLine('Joan K.', 'Supervisor'));
    expect(r.sources).toEqual(expect.arrayContaining([{ sourceTable: 'accepted_risks', sourceId: 'ar1', field: 'reason' }]));
  });

  it('FR-DOC-02 (7.5.8): an empty list prints None', () => {
    const r = resolveFields(modelCardMap, snapshot({}, { reviewStage: 'in-processing' }), {});
    expect(text(r, 'MC-23')).toBe("This record shows whether the team reported doing fairness evaluations. Findings raised from the team's answers do not show what an evaluation found.\nNo open or closed finding is listed here.");
    expect(text(r, 'MC-25')).toBe('None');
  });
});

describe('gaps, gate-derived questions and erasure lines', () => {
  const gone = (fields: string[], on = '2026-11-04'): ReadonlyMap<string, string> => new Map(fields.map((f) => [f, on]));
  const link = (over: Partial<EvidenceItemView>): EvidenceItemView => ({ ...file('ev-l'), kind: 'link', fileName: null, sha256: null, url: 'https://example.org/a', label: 'Portal', ...over });

  it('FR-CNT-04 (SRS 7.5.6): a question the seal records as not applicable because the gate said no prints "Not applicable (scope answer: no)", is not counted as not recorded, and later fields read See', () => {
    const snap = snapWith({ 'Q-PP-GATE-SENSITIVE': decision({ v: 2, status: null, scopeAnswer: 'no', reason: 'x' }) });
    (snap.stages['pre-processing'] as unknown as { derived: Map<string, string> }).derived = new Map([['Q-PP-13', 'dv-Q-PP-GATE-SENSITIVE-2'], ['Q-PP-14', 'dv-Q-PP-GATE-SENSITIVE-2']]);
    const r = resolveFields(dataCardMap, snap, {});
    expect(text(r, 'DC-16')).toContain(GATE_DERIVED_NA);
    expect(provenance(r, 'DC-16')).toContain(fromQuestion('Q-PP-GATE-SENSITIVE', 2));
    expect(text(r, 'DC-35')).toContain(GATE_DERIVED_NA);
    expect(r.notRecordedFields).not.toContain('DC-16');
    expect(text(r, 'DC-17')).toContain('See DC-35');   // Q-PP-14 is first printed under DC-35
  });

  it('FR-DOC-08 (H3): in a field with several sources, an undecided record source beside a value prints "No decision is recorded for question <id>." in its place and the field counts', () => {
    const r = resolveFields(dataCardMap, snapWith({ 'Q-PP-GATE-SENSITIVE': decision({ v: 1, status: null, scopeAnswer: 'yes', reason: 'Checked.' }) }), {});
    const lines = (text(r, 'DC-16') as string).split('\n');
    expect(lines).toContain(noDecisionLine('Q-PP-13'));
    expect(lines.indexOf(personalDataAnswerLine('Yes'))).toBeLessThan(lines.indexOf(noDecisionLine('Q-PP-13')));   // the gate part first, as the map orders its sources
    expect(r.notRecordedFields).toContain('DC-16');
    const decided = resolveFields(dataCardMap, snapWith({ 'Q-PP-GATE-SENSITIVE': decision({ v: 1, status: null, scopeAnswer: 'yes' }), 'Q-PP-13': decision({ v: 1, reason: 'Consent kept.' }) }), {});
    expect(text(decided, 'DC-16')).not.toContain(noDecisionLine('Q-PP-13'));
    expect(decided.notRecordedFields).not.toContain('DC-16');
  });

  it('FR-REV-08 (SRS 7.5.6, H6): an erased link address or label reads "Text erased on <date> on the organisation\'s instruction.", an erased file name "File name erased"', () => {
    const line = docTextErasedLine('2026-11-04');
    const erasures = { evidence: new Map([['ev-l', gone(['url', 'label'])], ['ev-f', gone(['fileName'])]]) };
    const items = [link({ url: null, label: null }), { ...file('ev-f'), fileName: null }];
    const r = resolveFields(dataCardMap, snapshotWith({ 'Q-PP-13': decision({ v: 1, evidence: items }) }, erasures), {});
    const t = text(r, 'DC-16') as string;
    expect(t).toContain(`link ${line} ${line}`);
    expect(t).toContain(evidenceFileLine('File name erased', 'abab abab ... abab'));
    expect(t).not.toMatch(/undefined|null/);
  });

  it("FR-REV-08 (SRS 7.5.6, H6): an erased file prints its name, the date and \"Its fingerprint is kept, so seals that include it can still be checked.\"", () => {
    const erasedFile = { ...file('ev-f'), erased: { erasedOn: '2026-11-04' } };
    const r = resolveFields(dataCardMap, snapWith({ 'Q-PP-13': decision({ v: 1, evidence: [erasedFile] }) }), {});
    expect(text(r, 'DC-16')).toContain(fileErasedLine('ev-f-protocol.pdf', '2026-11-04'));
  });

  it('FR-REV-08 (H6): a link or file whose text is null with no tombstone is a broken row and throws, naming the row', () => {
    const missing = link({ url: null });
    expect(() => resolveFields(dataCardMap, snapWith({ 'Q-PP-13': decision({ v: 1, evidence: [missing] }) }), {})).toThrow(/evidence ev-l has no url/);
  });

  it('FR-REV-08 (H7): mitigation closure evidence is read the way a decision\'s is', () => {
    const snap = snapshot({}, { reviewStage: 'in-processing' });
    (snap.stages['in-processing'] as { findings: unknown }).findings = [{
      finding: { id: 'f1', projectId: 'p', stage: 'in-processing', source: 'team', questionId: null, decisionVersionId: null, riskArea: 'IP-01', title: 'T', description: 'D',
        raisedBy: user('A'), raisedAt: '2026-10-01T00:00:00.000Z', state: 'closed_mitigation', openMitigations: 0, hasNoMitigation: true, overdueMitigations: 0 },
      mitigations: [{ id: 'mv1', findingId: 'f1', mitigationId: 'm', versionNumber: 1, baseVersionNumber: null, what: 'Act', changeNote: null, owner: user('J'), dueDate: '2026-12-01', status: 'done', kind: 'action',
        followsControl: null, closureNote: null, closureDecisionVersionId: null, cancelReason: null, enteredBy: user('J'), enteredByRole: 'assessor', findingSeq: 2, receivedAt: '2026-10-02T00:00:00.000Z',
        evidence: [{ ...file('ev-f'), erased: { erasedOn: '2026-11-04' } }, link({})], erasedFields: [] }], acceptedRisk: null, events: [],
    }];
    const t = text(resolveFields(modelCardMap, snap, {}), 'MC-24') as string;
    expect(t).toContain(fileErasedLine('ev-f-protocol.pdf', '2026-11-04'));
    expect(t).toContain("link 'Portal' https://example.org/a");
  });

  it('FR-REV-08 (H1, M7, M8): erased finding, mitigation and risk text reads the SRS line; a null with no tombstone throws', () => {
    const snap = snapshot({}, { reviewStage: 'in-processing', erasures: {
      findings: new Map([['f1', gone(['title', 'description'])]]), accepted_risks: new Map([['ar1', gone(['reason', 'lookAgainNote'])]]),
    } });
    const base = { projectId: 'p', stage: 'in-processing', questionId: null, decisionVersionId: null, riskArea: 'IP-01', raisedBy: user('A'), raisedAt: '2026-10-01T00:00:00.000Z', openMitigations: 0, hasNoMitigation: true, overdueMitigations: 0 };
    const risk = { id: 'ar1', findingId: 'f1', acceptedBy: { kind: 'member', user: user('J') }, accepterRole: 'owner', reason: null, lookAgainNote: null, lookAgainOn: null, enteredBy: user('J'), enteredByRole: 'owner', findingSeq: 3, receivedAt: '2026-10-03T00:00:00.000Z', erasedFields: ['reason', 'lookAgainNote'] };
    (snap.stages['in-processing'] as { findings: unknown }).findings = [{ finding: { ...base, id: 'f1', source: 'team', title: null, description: null, state: 'closed_accepted_risk' }, mitigations: [], acceptedRisk: risk, events: [] }];
    const r = resolveFields(modelCardMap, snap, {});
    const erased = docTextErasedLine('2026-11-04');
    expect(text(r, 'MC-23')).toContain(`1. ${erased}`);
    expect(text(r, 'MC-23')).toContain(`Description: ${erased}`);
    expect(text(r, 'MC-25')).toContain(`Reason: ${erased}`);
    expect(text(r, 'MC-25')).toContain(`Notes from the last check: ${erased}`);
        const noTombstone = snapshot({}, { reviewStage: 'in-processing' });
    (noTombstone.stages['in-processing'] as { findings: unknown }).findings = [{ finding: { ...base, id: 'f9', source: 'team', title: null, description: 'D', state: 'open' }, mitigations: [], acceptedRisk: null, events: [] }];
    expect(() => resolveFields(modelCardMap, noTombstone, {})).toThrow(/findings f9 has no title and no tombstone/);
  });

  it('M1 M2 M3: an unknown reason code, a missing own content and an unknown status throw, naming what is missing', () => {
    expect(() => resolveFields(dataCardMap, snapWith({ 'Q-PP-18': decision({ v: 1, status: 'not_applicable', reasonCode: 'na_unknown', reason: 'x' }) }), {})).toThrow(/reason code na_unknown/);
    expect(() => resolveFields(dataCardMap, snapWith({ 'Q-PP-18': decision({ v: 1, status: 'not_applicable', reasonCode: null, reason: 'x' }) }), {})).toThrow(/reason code null/);
    expect(() => resolveFields(dataCardMap, snapWith({ 'Q-PP-12': decision({ v: 1, status: 'weird' as never }) }), {})).toThrow(/no word for status "weird"/);
  });

  it('M6: the deciders field includes the decider of an extract that prints only its scope answer or only its evidence', () => {
    const r = resolveFields(modelCardMap, snapWith({ 'Q-PP-GATE-SENSITIVE': decision({ v: 1, status: null, scopeAnswer: 'yes', decidedBy: { kind: 'member', name: 'Gate Person' } }) }), {});
    expect(text(r, 'MC-30')).toContain('Gate Person');
  });
});

describe('fix round 1: sources, Not yet, gaps and per-field dates', () => {
  const baseFinding = { projectId: 'p', stage: 'in-processing', questionId: null, decisionVersionId: null, raisedBy: user('A'), raisedAt: '2026-10-01T00:00:00.000Z', openMitigations: 0, hasNoMitigation: true, overdueMitigations: 0 };
  const risk = { id: 'ar1', findingId: 'f5', acceptedBy: { kind: 'member', user: user('J') }, accepterRole: 'owner', reason: 'Low.', lookAgainNote: null, lookAgainOn: null, enteredBy: user('J'), enteredByRole: 'owner', findingSeq: 3, receivedAt: '2026-10-03T00:00:00.000Z', erasedFields: [] };

  it('FR-REV-08 (F2, D13): an accepted risk on a finding no other field lists writes the finding\'s title as a source row, so erasing it reaches the model card', () => {
    const snap = snapshot({}, { reviewStage: 'in-processing' });
    (snap.stages['in-processing'] as { findings: unknown }).findings = [{ finding: { ...baseFinding, id: 'f5', source: 'team', riskArea: 'IP-05', title: 'Robustness gap', description: 'D', state: 'closed_accepted_risk' }, mitigations: [], acceptedRisk: risk, events: [] }];
    const r = resolveFields(modelCardMap, snap, {});
    expect(text(r, 'MC-23')).not.toContain('Robustness gap');   // IP-05 is not among MC-23's areas
    expect(text(r, 'MC-25')).toContain('Robustness gap');
    expect(r.sources).toContainEqual({ sourceTable: 'findings', sourceId: 'f5', field: 'title' });
  });

  it('FR-CNT-04 (F3, SRS 7.5.6): a Not yet decision prints Not yet (<label>) from its own content, and an unknown code throws', () => {
    const label = content.reasonCodes.find((c) => c.code === 'ny_awaiting_ethics')!;
    const r = resolveFields(dataCardMap, snapWith({ 'Q-PP-18': decision({ v: 1, status: 'not_yet', reasonCode: label.code, reason: 'Later.' }) }), {});
    expect(text(r, 'DC-07')).toContain(`Status: Not yet (${label.label})`);
    for (const code of ['ny_unknown', null]) {
      expect(() => resolveFields(dataCardMap, snapWith({ 'Q-PP-18': decision({ v: 1, status: 'not_yet', reasonCode: code as never, reason: 'x' }) }), {})).toThrow(/reason code/);
    }
  });

  it('FR-DOC-08 (F5): an empty project or typed part beside a value prints nothing and the field does not count; a multi-source field with no value prints Not recorded and counts', () => {
    const r = resolveFields(dataCardMap, snapWith({}, { metadata: { institution: 'Makerere', department: null } }), { 'DC-02': 'The MCH unit' });
    const lines = (text(r, 'DC-02') as string).split('\n');
    expect(lines).toEqual(['The MCH unit', TYPED_MARK, 'Makerere', PROJECT_MARK]);   // the empty department prints nothing
    expect(r.notRecordedFields).not.toContain('DC-02');
    const dc35 = resolveFields(dataCardMap, snapWith({}, { metadata: { processesPersonalData: null } }), {});
    expect((text(dc35, 'DC-35') as string).split('\n')).toContain(NOT_RECORDED);
    expect(dc35.notRecordedFields).toContain('DC-35');
    const full = resolveFields(dataCardMap, snapWith({}, { metadata: { institution: 'Makerere', department: 'CAI' } }), { 'DC-02': 'The MCH unit' });
    expect(full.notRecordedFields).not.toContain('DC-02');
  });

  it('FR-REV-08 (F7): each erased field prints its own erasure date', () => {
    const snap = snapshot({}, { reviewStage: 'in-processing', erasures: { findings: new Map([['f5', new Map([['title', '2026-01-10'], ['description', '2026-03-12']])]]) } });
    (snap.stages['in-processing'] as { findings: unknown }).findings = [{ finding: { ...baseFinding, id: 'f5', source: 'team', riskArea: 'IP-01', title: null, description: null, state: 'open' }, mitigations: [], acceptedRisk: null, events: [] }];
    const t = text(resolveFields(modelCardMap, snap, {}), 'MC-23') as string;
    expect(t).toContain(`1. ${docTextErasedLine('2026-01-10')}`);
    expect(t).toContain(docTextErasedLine('2026-03-12'));
  });
});

describe('erasure coverage and shortfall findings', () => {
  it('FR-REV-08 (D13): printed evidence has a source row for its bytes and for each text it prints, named as the column erase_text_field matches', () => {
    const link: EvidenceItemView = { ...file('ev-l'), kind: 'link', fileName: null, sha256: null, url: 'https://example.org/a', label: 'Portal' };
    const r = resolveFields(dataCardMap, snapWith({ 'Q-PP-13': decision({ v: 1, status: 'done', evidence: [file('ev-f'), link] }) }), {});
    for (const f of [null, 'fileName']) expect(r.sources).toContainEqual({ sourceTable: 'evidence', sourceId: 'ev-f', field: f });
    for (const f of [null, 'url', 'label']) expect(r.sources).toContainEqual({ sourceTable: 'evidence', sourceId: 'ev-l', field: f });
    expect(r.sources).not.toContainEqual({ sourceTable: 'evidence', sourceId: 'ev-f', field: 'url' });
  });

  it('FR-DOC-02: a shortfall finding, raised with no title, reads "Finding on <question>" and not "Erased"', () => {
    const snap = snapshot({}, { reviewStage: 'in-processing' });
    (snap.stages['in-processing'] as { findings: unknown }).findings = [{
      finding: { id: 'f9', projectId: 'p', stage: 'in-processing', source: 'shortfall', questionId: 'Q-IP-01', decisionVersionId: null, riskArea: 'IP-01', title: null, description: null,
        raisedBy: user('A'), raisedAt: '2026-10-01T00:00:00.000Z', state: 'open', openMitigations: 0, hasNoMitigation: true, overdueMitigations: 0 }, mitigations: [], acceptedRisk: null, events: [],
    }];
    const t = text(resolveFields(modelCardMap, snap, {}), 'MC-23') as string;
    expect(t).toContain(findingOnQuestion('Have you justified the choice of model architecture relative to the problem complexity and data availability?', 'Q-IP-01'));
    expect(t).not.toContain('Erased');
  });
});

describe('boundaries', () => {
  it('FR-DOC-02 (B37, R12-1): the project resolver takes its display words from lib/project/labels.ts and holds none of them', () => {
    const src = readFileSync('lib/documents/resolve.ts', 'utf8');
    expect(src).toMatch(/import\s*\{[^}]*\bDATASET_SIZE_WORDS\b[^}]*\}\s*from\s*'[^']*project\/labels'/);
    expect(src).toMatch(/import\s*\{[^}]*\bPERSONAL_DATA_WORDS\b[^}]*\}\s*from\s*'[^']*project\/labels'/);
    expect(src).not.toMatch(/Under 1,000|Over 1 million|1,000 to 99,999/);
    expect(existsSync('lib/project/labels.ts')).toBe(true);
  });

  it('FR-PUB-01 FR-DOC-02 (SRS 7.5.3): nothing the resolver prints for a decided data card holds a claim word, or a form of "fail"', () => {
    const decided = Object.fromEntries(['Q-PP-08', 'Q-PP-12', 'Q-PP-13', 'Q-PP-18', 'Q-PP-21'].map((q) => [q, decision({ v: 1, status: 'done', reason: 'A plain reason.', evidence: [file(`ev-${q}`)] })]));
    const r = resolveFields(dataCardMap, snapWith(decided, { metadata: { fundingSource: 'GIZ', datasetSize: 'unknown', processesPersonalData: 'true' } }), {});
    const all = r.fields.map((f) => `${f.text ?? ''}\n${f.provenance}`).join('\n');
    expect(claimMatches(all)).toEqual([]);
    expect(all).not.toMatch(/fail/i);
  });
});

describe('Step A: the form\'s print line agrees with the documents (fix round 1, tests I2 / silent I1)', () => {
  // For every pre-processing question of the fixture content: resolve both cards on a Not applicable decision with a reason of its
  // own, and compare where the reason actually prints with what lib/documents/notApplicablePrints.ts tells the form.
  it('each card prints a Not applicable reason exactly when notApplicablePrints says so, for every group', () => {
    const ids = [...content.questions.values()].filter((q) => q.type !== 'gate').map((q) => q.id);
    const seen = new Set<string>();
    for (const id of ids) {
      const reason = `Reason for ${id} only.`;
      const snap = snapWith({ [id]: decision({ v: 1, status: 'not_applicable', reasonCode: 'na_no_personal_data', reason }) });
      const printsIn = (map: FieldMap) => resolveFields(map, snap, {}).fields.some((f) => (f as { text: string | null }).text?.includes(reason) ?? false);
      const group = notApplicablePrints(dataCardMap, modelCardMap, id);
      seen.add(group);
      expect([printsIn(dataCardMap), printsIn(modelCardMap)], id).toEqual([group === 'data_card' || group === 'both', group === 'model_card' || group === 'both']);
    }
    expect(seen.size, `groups met: ${[...seen].join(', ')}`).toBeGreaterThanOrEqual(3);
  });
});

import { GATE_DERIVED_NA, decidedByLine, decisionSource, evidenceFileLine, fileErasedLine, findingOnQuestion, fromQuestion, noDecisionLine, outsideRoleLine, personalDataAnswerLine, docTextErasedLine } from '@/lib/documents/copy';

// Shared by the two blocks below: a plan's field map, a finding the team raised, and a stage sealed on a named content version.
const mitigationPlanMap: FieldMap = loadFieldMap('mitigation_plan');

const teamFinding = (stage: Stage, riskArea: string) => ({
  finding: {
    id: `f-${riskArea}`, projectId: 'p', stage, source: 'team' as const, questionId: null, decisionVersionId: null, riskArea, title: `Gap in ${riskArea}`,
    description: 'Recall is lower for children.', raisedBy: user('Amina N.'), raisedAt: '2026-10-01T00:00:00.000Z', state: 'open' as const,
    openMitigations: 0, hasNoMitigation: true, overdueMitigations: 0,
  },
  mitigations: [], acceptedRisk: null, events: [],
});
/** A stage sealed on `semver` whose one answer, `questionId`, is Partly, holding `findings`. */
const sealedOn = (semver: string, stage: Stage, questionId: string, ...findings: unknown[]): DocumentSnapshot => {
  const snap = snapshot({ [questionId]: decision({ status: 'partly' }) }, { reviewStage: stage });
  Object.assign(snap.stages[stage] as object, { findings, manifest: { content: { semver }, decisions: [] } });
  return snap;
};
/** The same rows read as a draft: every stage is present and none is sealed. */
const asDraft = (snap: DocumentSnapshot): DocumentSnapshot => {
  const stages = Object.fromEntries(STAGES.map((s) => [s, {
    ...snap.stages[s], seal: { kind: 'draft', key: `draft:${s}`, takenAt: '2026-11-19T14:05:09.000Z', enteredByPeople: 1, openReview: null, lastSealedReview: null },
  }])) as unknown as DocumentSnapshot['stages'];
  return { ...snap, stages, chosen: stages[snap.reviewStage] as DocumentSnapshot['chosen'],
    provenance: { kind: 'draft', takenAt: '2026-11-19T14:05:09.000Z', omittedAnswers: 0, recordedQuestionWords: new Map() } };
};
const SEAL_FORMATS = ['makrai.seal/1', 'makrai.seal/2'] as const;
/** `sealedOn`, in the given stored seal format. */
const sealedIn = (format: (typeof SEAL_FORMATS)[number], semver: string, stage: Stage, questionId: string, ...findings: unknown[]): DocumentSnapshot => {
  const snap = sealedOn(semver, stage, questionId, ...findings);
  Object.assign((snap.stages[stage] as { manifest: object }).manifest, { format });
  return snap;
};
/** Every line a document prints that starts with `start`, in field order. */
const printedLines = (fieldMap: FieldMap, documentType: DocumentSnapshot['documentType'], snap: DocumentSnapshot, start: string): string[] =>
  resolveFields(fieldMap, { ...snap, documentType }, {}).fields.flatMap((f) => (f.text ?? '').split('\n')).filter((l) => l.startsWith(start));
const AREA_CONTENT = '0.0.3-fixture';
/** Whether a content version has area findings: some question names its primary area. */
const hasAreaFindings = (c: LoadedContent) => [...c.questions.values()].some((q) => q.primaryArea !== undefined);

describe('the opening sentence of a findings field (step 0, R5)', () => {
  // Written out here, not read from the maps: a test that took its words from the map would accept any words.
  const MC23_PREFACE = "This record shows whether the team reported doing fairness evaluations. Findings raised from the team's answers do not show what an evaluation found.";
  const DC23_PREFACE = "Findings raised from the team's answers show where a practice was not reported as done. They do not show what a check found.";
  const MC23_NO_FINDING = 'No open or closed finding is listed here.';
  const DC23_NO_FINDING = 'No finding is listed here.';
  /** `snap` with one open team finding in each of `areas` of `stage`. */
  const withTeamFindings = (snap: DocumentSnapshot, stage: Stage, ...areas: string[]): DocumentSnapshot => {
    (snap.stages[stage] as { findings: unknown }).findings = areas.map((a) => teamFinding(stage, a));
    return snap;
  };
  const findingLines = (n: number, area: string): string =>
    `${n}. Gap in ${area}\nSource: Raised by the team\nRisk area: ${(content.areas.get(area) as { name: string }).name} (${area})\nDescription: Recall is lower for children.\nStatus: Open`;
  const card = (decisions: Record<string, Spec> = {}, sealed?: Stage[]) => snapshot(decisions, { reviewStage: sealed?.[0] ?? 'in-processing', sealed });
  const mc23 = (snap: DocumentSnapshot) => text(resolveFields(modelCardMap, snap, {}), 'MC-23');
  const dc23 = (snap: DocumentSnapshot) => text(resolveFields(dataCardMap, snap, {}), 'DC-23');

  it('A0-76: MC-23 with findings prints its preface, then the findings, and not the sentence for none; the same in a draft', () => {
    const whole = `${MC23_PREFACE}\n${findingLines(1, 'IP-01')}\n\n${findingLines(2, 'IP-04')}`;
    expect(mc23(withTeamFindings(card(), 'in-processing', 'IP-01', 'IP-04'))).toBe(whole);
    expect(mc23(asDraft(withTeamFindings(card(), 'in-processing', 'IP-01', 'IP-04')))).toBe(whole);
  });

  it('A0-24: MC-23 with no finding in its areas prints its preface, then the sentence for none, and no line "None"; the same in a draft', () => {
    // The one finding is in IP-05, which is not one of the field's areas.
    for (const snap of [withTeamFindings(card(), 'in-processing', 'IP-05'), asDraft(withTeamFindings(card(), 'in-processing', 'IP-05'))]) {
      expect(mc23(snap)).toBe(`${MC23_PREFACE}\n${MC23_NO_FINDING}`);
    }
    expect(modelCardMap.fields.find((f) => f.fieldId === 'MC-23')?.label).toBe('Fairness evaluations: what this record holds');
  });

  it('A0-24: MC-23 whose only finding is withdrawn prints its preface, then its sentence for none; the same in a draft', () => {
    const withdrawn = () => {
      const snap = withTeamFindings(card(), 'in-processing', 'IP-01');
      const stage = snap.stages['in-processing'] as unknown as { findings: Array<{ finding: { state: string } }> };
      stage.findings[0].finding.state = 'withdrawn';
      return snap;
    };
    for (const snap of [withdrawn(), asDraft(withdrawn())]) expect(mc23(snap)).toBe(`${MC23_PREFACE}\n${MC23_NO_FINDING}`);
  });

  /** An open finding as the product stores one raised from an answer: no title, no description and no risk area (`lib/data/findings.ts`). */
  const answerFinding = (stage: Stage, questionId: string) => {
    const f = teamFinding(stage, 'none');
    return { ...f, finding: { ...f.finding, id: `f-${questionId}`, source: 'shortfall' as const, questionId, decisionVersionId: `dv-${questionId}-1`, riskArea: null, title: null, description: null } };
  };
  const areasOf = (fieldMap: FieldMap, fieldId: string) =>
    fieldMap.fields.find((f) => f.fieldId === fieldId)?.sources.flatMap((s) => (s.kind === 'findings' ? s.areas ?? [] : [])) ?? [];
  const expectListedInPlan = (snap: DocumentSnapshot, questionId: string) => {
    const plan = text(resolveFields(mitigationPlanMap, { ...snap, documentType: 'mitigation_plan' }, {}), 'MP-03') as string;
    expect(plan.split('\n')[0]).toBe(`1. ${findingOnQuestion(stemOf(questionId), questionId)}`);
    expect(plan).toContain('\nStatus: Open');
  };
  const teamFindingWithNoArea = (stage: Stage) => {
    const f = teamFinding(stage, 'none');
    return { ...f, finding: { ...f.finding, riskArea: null, title: 'No area chosen' } };
  };
  /** The title of a finding on `questionId`, in the words of the area content. */
  const onAreaContent = (questionId: string) => findingOnQuestion((loadContent(AREA_CONTENT).questions.get(questionId) as { text: string }).text, questionId);
  /** DC-23 with Q-PP-09 alone answered, before its findings part. */
  const DC23_ANSWERS = [
    `${stemOf('Q-PP-09')}\nStatus: Partly\nReason: A reason.\n${NO_EVIDENCE}`, noDecisionLine('Q-PP-19'), noDecisionLine('Q-PP-22'), noDecisionLine('Q-PP-17'),
  ].join('\n');

  it('MC-23, a seal on content with no area findings: a finding raised from an answer about its areas is in the mitigation plan, and the field says only that it lists none', () => {
    expect(hasAreaFindings(content)).toBe(false);
    expect(content.questions.get('Q-IP-04')?.gaps.some((a) => areasOf(modelCardMap, 'MC-23').includes(a))).toBe(true);
    const snap = sealedOn('0.0.1-fixture', 'in-processing', 'Q-IP-04', answerFinding('in-processing', 'Q-IP-04'));
    expectListedInPlan(snap, 'Q-IP-04');
    expect(mc23(snap)).toBe(`${MC23_PREFACE}\n${MC23_NO_FINDING}`);
  });

  it('DC-23, a seal on content with no area findings: a finding raised from an answer about its areas is in the mitigation plan, and the field says only that it lists none', () => {
    expect(hasAreaFindings(content)).toBe(false);
    expect(content.questions.get('Q-PP-09')?.gaps.some((a) => areasOf(dataCardMap, 'DC-23').includes(a))).toBe(true);
    const snap = sealedOn('0.0.1-fixture', 'pre-processing', 'Q-PP-09', answerFinding('pre-processing', 'Q-PP-09'));
    expectListedInPlan(snap, 'Q-PP-09');
    expect(dc23(snap)).toBe(`${DC23_ANSWERS}\n${DC23_PREFACE}\n${DC23_NO_FINDING}`);
  });

  it('MC-23, a seal on content with area findings: a team finding with no risk area is not listed', () => {
    expect(hasAreaFindings(loadContent(AREA_CONTENT))).toBe(true);
    const printed = (...others: unknown[]) => mc23(sealedOn(AREA_CONTENT, 'in-processing', 'Q-IP-04', teamFindingWithNoArea('in-processing'), ...others));
    expect(printed()).toBe(`${MC23_PREFACE}\n${MC23_NO_FINDING}`);
    // The area layout is in force on this seal: beside it, a finding raised from an answer is listed, under its question's area.
    const both = printed(answerFinding('in-processing', 'Q-IP-04'));
    expect(both).toContain(`${MC23_PREFACE}\n1. ${onAreaContent('Q-IP-04')}\n`);
    expect(both).not.toContain('No area chosen');
  });

  it('DC-23, a seal on content with area findings: a team finding with no risk area is not listed', () => {
    expect(hasAreaFindings(loadContent(AREA_CONTENT))).toBe(true);
    const printed = (...others: unknown[]) => dc23(sealedOn(AREA_CONTENT, 'pre-processing', 'Q-PP-09', teamFindingWithNoArea('pre-processing'), ...others));
    expect(printed()).toBe(`${DC23_ANSWERS}\n${DC23_PREFACE}\n${DC23_NO_FINDING}`);
    const both = printed(answerFinding('pre-processing', 'Q-PP-09'));
    expect(both).toContain(`${DC23_PREFACE}\n1. ${onAreaContent('Q-PP-09')}\n`);
    expect(both).not.toContain('No area chosen');
  });

  it('A0-26: a "Not recorded" line stands alone in MC-23 and DC-23: a stage never sealed, and a draft with nothing recorded in the stage', () => {
    expect(mc23(card({}, ['pre-processing']))).toBe('Not recorded: this stage had no seal when the document was issued');
    expect(dc23(card({}, ['in-processing']))).toBe('Not recorded: this stage had no seal when the document was issued');
    expect(mc23(asDraft(card()))).toBe('Not recorded yet');
    expect(dc23(asDraft(card()))).toBe('Not recorded yet');
  });

  it('A0-26: a draft with one in-processing answer outside the field\'s risk areas prints the preface and the sentence for none', () => {
    // The fixture bank links Q-IP-07 to IP-03 alone; the field reads IP-01, IP-02 and IP-04.
    expect(mc23(asDraft(card({ 'Q-IP-07': decision({}) })))).toBe(`${MC23_PREFACE}\n${MC23_NO_FINDING}`);
  });

  it('A0-25: two projects whose answers differ only in the figures typed in a reason print the same MC-23', () => {
    const withFigures = (reason: string) => resolveFields(modelCardMap, card({ 'Q-IP-19': decision({ reason }) }), {});
    const [level, uneven] = [withFigures('11%, 12%, 12%'), withFigures('9%, 34%, 47%')];
    // The figures did reach the two cards, in the field that prints the reason.
    expect(text(level, 'MC-22')).toContain('11%, 12%, 12%');
    expect(text(uneven, 'MC-22')).toContain('9%, 34%, 47%');
    expect(text(level, 'MC-23')).toBe(`${MC23_PREFACE}\n${MC23_NO_FINDING}`);
    expect(text(uneven, 'MC-23')).toBe(text(level, 'MC-23'));
  });

  it('A0-78: DC-23 prints its four answers, then its preface, then the findings or the sentence for none', () => {
    const answers: Record<string, Spec> = {
      'Q-PP-09': decision({ reason: '9%, 34%, 47%' }), 'Q-PP-19': decision({ reason: 'Second.' }), 'Q-PP-22': decision({ reason: 'Third.' }),
      'Q-PP-17': decision({ ticked: [optionsOf('Q-PP-17')[0]] }),
    };
    const answered = (id: string, reason: string) => `${stemOf(id)}\nStatus: Done\nReason: ${reason}\n${NO_EVIDENCE}`;
    const four = [
      answered('Q-PP-09', '9%, 34%, 47%'), answered('Q-PP-19', 'Second.'), answered('Q-PP-22', 'Third.'),
      'See DC-20',   // DC-20 reads Q-PP-17 first, so it prints the ticked options
    ].join('\n');
    expect(dc23(snapWith(answers))).toBe(`${four}\n${DC23_PREFACE}\n${DC23_NO_FINDING}`);
    expect(dc23(withTeamFindings(snapWith(answers), 'pre-processing', 'PP-02'))).toBe(`${four}\n${DC23_PREFACE}\n${findingLines(1, 'PP-02')}`);
    expect(dc23(asDraft(snapWith(answers)))).toBe(`${four}\n${DC23_PREFACE}\n${DC23_NO_FINDING}`);
  });

  it('A0-27: the other fields that print None still print it, and only MC-23 and DC-23 carry a sentence of their own', () => {
    const model = resolveFields(modelCardMap, card({ 'Q-IP-15': decision({ reason: 'Reweighted.' }) }), {});
    // MC-24 lists finished mitigations alone, so an answer on mitigation techniques no longer prints under its "None" (the owner, 25 Dec 2026).
    expect(text(model, 'MC-24')).toBe('None');
    expect(text(model, 'MC-19')).toContain('Reason: Reweighted.');
    expect(text(model, 'MC-25')).toBe('None');
    const review = card();
    (review.chosen as { manifest: unknown }).manifest = { content: { semver: '0.0.1-fixture' }, decisions: [] };
    const plan = resolveFields(mitigationPlanMap, { ...review, documentType: 'mitigation_plan' }, {});
    expect(text(plan, 'MP-02')).toContain('Open findings: 0.');
    for (const id of ['MP-03', 'MP-05', 'MP-06', 'MP-07']) expect(text(plan, id), id).toBe('None');
    const carrying = [dataCardMap, modelCardMap, mitigationPlanMap].flatMap((m) => m.fields)
      .filter((f) => f.sources.some((s) => 'preface' in s || 'noneText' in s)).map((f) => f.fieldId);
    expect(carrying).toEqual(['DC-23', 'MC-23']);
  });

  it('a findings source with neither key prints what it printed before: None, or the findings alone', () => {
    const open = mitigationPlanMap.fields.find((f) => f.fieldId === 'MP-03')?.sources[0] as Parameters<typeof SOURCE_RESOLVERS.findings>[0];
    expect(open).toEqual({ kind: 'findings', stage: 'review', filter: 'open' });
    expect(part('findings', open, card()).text).toBe('None');
    expect(part('findings', open, withTeamFindings(card(), 'in-processing', 'IP-01')).text)
      .toBe(findingLines(1, 'IP-01').replace('\nStatus:', '\nRaised on: 1 Oct 2026\nStatus:'));
  });
});

describe("MP-04 names a question's risk areas from the seal's own content (step 0, Task 7b)", () => {
  /** An open finding the team raised from Q-PP-09's page: it names the question and the given risk area, or none. */
  const raisedFromQuestion = (id: string, riskArea: string | null) => {
    const f = teamFinding('pre-processing', 'none');
    return { ...f, finding: { ...f.finding, id, questionId: 'Q-PP-09', riskArea, title: `Finding ${id}` } };
  };
  /** MP-04 of a pre-processing stage sealed on `semver` (in seal format `format`, when given), holding one finding with no risk area and one in PP-04. */
  const mp04SealedOn = (semver: string, format?: string): string => {
    const snap = sealedOn(semver, 'pre-processing', 'Q-PP-09', raisedFromQuestion('f-no-area', null), raisedFromQuestion('f-in-area', 'PP-04'));
    if (format !== undefined) Object.assign((snap.stages['pre-processing'] as { manifest: object }).manifest, { format });
    return text(resolveFields(mitigationPlanMap, { ...snap, documentType: 'mitigation_plan' }, {}), 'MP-04') as string;
  };
  const named = (c: LoadedContent, id: string) => `${(c.areas.get(id) as { name: string }).name} (${id})`;
  /** Runs `check` while the running content gives both of Q-PP-09's areas another name. */
  const withBothAreasRenamed = (check: () => void) => {
    running.renamedAreas = ['PP-02', 'PP-04'];
    try { check(); } finally { running.renamedAreas = []; }
  };

  it('a finding with no risk area lists its question\'s areas by the names of the content the seal was made on, not the running names', () => {
    const sealed = loadContent(AREA_CONTENT);
    expect(hasAreaFindings(sealed), 'the seal\'s content has the area layout').toBe(true);
    withBothAreasRenamed(() => {
      for (const id of ['PP-02', 'PP-04']) {
        expect(runningContent().areas.get(id)?.name).toBe(running.renamedTo);
        expect(sealed.areas.get(id)?.name).not.toBe(running.renamedTo);
      }
      const lines = mp04SealedOn(AREA_CONTENT, 'makrai.seal/2').split('\n');
      // The control: a finding in PP-04 already names it from the seal's content.
      expect(lines).toContain(`Risk area: ${named(sealed, 'PP-04')}`);
      // The case: the finding with no risk area names both of its question's areas the same way.
      expect(lines).toContain(`Risk areas of question Q-PP-09: ${named(sealed, 'PP-02')}; ${named(sealed, 'PP-04')}`);
      expect(lines.join('\n')).not.toContain(running.renamedTo);
    });
  });

  /** The plan of a pre-processing stage sealed on content with no area layout: one finding with no risk area and one in PP-04. */
  const planWithoutLayout = (format: (typeof SEAL_FORMATS)[number]) =>
    sealedIn(format, '0.0.1-fixture', 'pre-processing', 'Q-PP-09', raisedFromQuestion('f-no-area', null), raisedFromQuestion('f-in-area', 'PP-04'));
  /** The area lines of that plan, the findings list of MP-03 and the two forms of MP-04, with `name` giving each area's name. */
  const areaLines = (name: (id: string) => string) => [
    `Risk area: Not recorded`, `Risk area: ${name('PP-04')} (PP-04)`,
    `Risk areas of question Q-PP-09: ${name('PP-02')} (PP-02); ${name('PP-04')} (PP-04)`, `Risk area: ${name('PP-04')} (PP-04)`,
  ];
  const sealedName = (id: string) => (content.areas.get(id) as { name: string }).name;

  it.each(SEAL_FORMATS)('a %s seal on content with no area layout names the areas from the seal\'s content, not the running names, in both places (step 0, names N-1)', (format) => {
    expect(hasAreaFindings(content)).toBe(false);
    withBothAreasRenamed(() => {
      expect(runningContent().areas.get('PP-04')?.name).toBe(running.renamedTo);
      expect(printedLines(mitigationPlanMap, 'mitigation_plan', planWithoutLayout(format), 'Risk area')).toEqual(areaLines(sealedName));
    });
  });

  it.each(SEAL_FORMATS)('the same plan as a draft prints the running names in both places (%s rows)', (format) => {
    withBothAreasRenamed(() => {
      // A draft's MP-04 lists controls only once the running content's mapping is approved.
      running.approved = true;
      try {
        expect(printedLines(mitigationPlanMap, 'mitigation_plan', asDraft(planWithoutLayout(format)), 'Risk area')).toEqual(areaLines(() => running.renamedTo));
      } finally { running.approved = false; }
    });
  });
});

describe('the control a mitigation follows is named from the content its stage was sealed on (step 0, names)', () => {
  const following = (id: string, followsControl: string, status: 'planned' | 'done') => ({
    id: `mv-${id}`, findingId: `f-${id}`, mitigationId: `m-${id}`, versionNumber: 1, baseVersionNumber: null, what: 'Reweight the sample.', changeNote: null,
    owner: user('Joan K.'), dueDate: '2026-12-01', status, kind: 'action' as const, followsControl, closureNote: null, closureDecisionVersionId: null,
    cancelReason: null, enteredBy: user('Joan K.'), enteredByRole: 'assessor' as const, findingSeq: 2, receivedAt: '2026-10-02T00:00:00.000Z', evidence: [], erasedFields: [],
  });
  /** An open finding in `openArea` with a planned mitigation, and one in `doneArea` closed by a done one. */
  const withMitigations = (format: (typeof SEAL_FORMATS)[number], semver: string, openControl = 'C-01', doneControl = 'C-02', openArea = 'IP-01', doneArea = 'IP-02') => {
    const open = teamFinding('in-processing', openArea);
    const done = teamFinding('in-processing', doneArea);
    return sealedIn(format, semver, 'in-processing', 'Q-IP-04',
      { ...open, mitigations: [following(openArea, openControl, 'planned')] },
      { ...done, finding: { ...done.finding, state: 'closed_mitigation' as const }, mitigations: [following(doneArea, doneControl, 'done')] });
  };
  const planControls = (snap: DocumentSnapshot) => printedLines(mitigationPlanMap, 'mitigation_plan', snap, 'Control this mitigation follows: ');
  const cardControls = (snap: DocumentSnapshot) => printedLines(modelCardMap, 'model_card', snap, 'Control this mitigation follows: ');
  const followedLine = (id: string, name: string) => `Control this mitigation follows: ${id} ${name}`;
  const sealedName = (id: string) => (content.controls.get(id) as { name: string }).name;
  const whileRunningDiffers = (over: Partial<Pick<typeof running, 'renamedAreas' | 'renamedControls' | 'addedAreas' | 'addedControls'>>, check: () => void) => {
    Object.assign(running, over);
    try { check(); } finally { Object.assign(running, { renamedAreas: [], renamedControls: [], addedAreas: [], addedControls: [] }); }
  };

  it.each(SEAL_FORMATS)('N-2: a %s seal names the followed control from its own content, in the plan\'s open and done lists and on the model card', (format) => {
    whileRunningDiffers({ renamedControls: ['C-01', 'C-02'] }, () => {
      expect(runningContent().controls.get('C-01')?.name).toBe(running.renamedTo);
      const snap = withMitigations(format, '0.0.1-fixture');
      expect(planControls(snap)).toEqual([followedLine('C-01', sealedName('C-01')), followedLine('C-02', sealedName('C-02'))]);
      expect(cardControls(snap)).toEqual([followedLine('C-02', sealedName('C-02'))]);
    });
  });

  it.each(SEAL_FORMATS)('N-2: the same %s rows as a draft name the followed control from the running content', (format) => {
    whileRunningDiffers({ renamedControls: ['C-01', 'C-02'] }, () => {
      const snap = asDraft(withMitigations(format, '0.0.1-fixture'));
      expect(planControls(snap)).toEqual([followedLine('C-01', running.renamedTo), followedLine('C-02', running.renamedTo)]);
      expect(cardControls(snap)).toEqual([followedLine('C-02', running.renamedTo)]);
    });
  });

  it.each(SEAL_FORMATS)('N-3: under a %s seal, a control its content does not hold prints the running name, or the code alone when neither holds it', (format) => {
    whileRunningDiffers({ addedControls: ['C-99'] }, () => {
      expect(content.controls.has('C-99')).toBe(false);
      expect(planControls(withMitigations(format, '0.0.1-fixture', 'C-99', 'C-98'))).toEqual([followedLine('C-99', running.renamedTo), 'Control this mitigation follows: C-98']);
    });
  });

  it('N-3: under a first-format seal, an area its content does not hold prints the running name, or the code alone when neither holds it', () => {
    whileRunningDiffers({ addedAreas: ['IP-99'] }, () => {
      expect(content.areas.has('IP-99')).toBe(false);
      const snap = withMitigations('makrai.seal/1', '0.0.1-fixture', 'C-01', 'C-02', 'IP-99', 'IP-98');
      // MP-03's one open finding, then MP-04's line for it.
      expect(printedLines(mitigationPlanMap, 'mitigation_plan', snap, 'Risk area: ').slice(0, 1)).toEqual([`Risk area: ${running.renamedTo} (IP-99)`]);
      expect(printedLines(mitigationPlanMap, 'mitigation_plan', withMitigations('makrai.seal/1', '0.0.1-fixture', 'C-01', 'C-02', 'IP-98'), 'Risk area: ').slice(0, 1))
        .toEqual(['Risk area: IP-98']);
    });
  });

  it.each(SEAL_FORMATS)('N-1 N-2: with stages sealed on different versions (%s), a card names areas and controls from the seal of the stage it reads, not from the chosen one', (format) => {
    // The newest listed version, so that a name taken from the newest one instead of the seal's own shows as well.
    const OTHER = '0.0.3-fixture';
    /** `snap`, whose one named stage stays on 0.0.1-fixture, with `chosen` sealed on the other version and chosen for the document. */
    const chosenElsewhere = (snap: DocumentSnapshot, chosen: Stage): DocumentSnapshot => {
      Object.assign(snap.stages[chosen] as object, { manifest: { format, content: { semver: OTHER }, decisions: [] } });
      return { ...snap, reviewStage: chosen, chosen: snap.stages[chosen] as DocumentSnapshot['chosen'] };
    };
    const areaName = (id: string) => (content.areas.get(id) as { name: string }).name;
    running.renamedVersion = OTHER;
    try {
      expect(loadContent(OTHER).controls.get('C-02')?.name).toBe(running.versionName);
      const model = chosenElsewhere(withMitigations(format, '0.0.1-fixture'), 'pre-processing');
      expect(printedLines(modelCardMap, 'model_card', model, 'Risk area: ')).toEqual([`Risk area: ${areaName('IP-01')} (IP-01)`, `Risk area: ${areaName('IP-02')} (IP-02)`]);
      expect(cardControls(model)).toEqual([followedLine('C-02', sealedName('C-02'))]);
      const data = chosenElsewhere(sealedIn(format, '0.0.1-fixture', 'pre-processing', 'Q-PP-09', teamFinding('pre-processing', 'PP-02')), 'in-processing');
      expect(printedLines(dataCardMap, 'data_card', data, 'Risk area: ')).toEqual([`Risk area: ${areaName('PP-02')} (PP-02)`]);
    } finally { running.renamedVersion = null; }
  });

  it('N-3: a first-format seal on a version not listed here prints the running names; a second-format one is refused', () => {
    whileRunningDiffers({ renamedControls: ['C-02'], renamedAreas: ['IP-01'] }, () => {
      const snap = withMitigations('makrai.seal/1', '9.9.9');
      expect(cardControls(snap)).toEqual([followedLine('C-02', running.renamedTo)]);
      expect(printedLines(modelCardMap, 'model_card', snap, 'Risk area: ')[0]).toBe(`Risk area: ${running.renamedTo} (IP-01)`);
      expect(() => resolveFields(modelCardMap, { ...withMitigations('makrai.seal/2', '9.9.9'), documentType: 'model_card' }, {})).toThrow('unknown_content_version');
    });
  });
});

import { DRAFT_PROJECT_MARK } from '@/lib/documents/copy';

describe('DC-35 when the project form and the personal data question differ (step 0, R7)', () => {
  // Written out here, not read from the copy module: a test that took its words from the code would accept any words.
  const DRAFT_SENTENCE = 'The project form and the personal data question give different answers.';
  const SEALED_SENTENCE = "These two answers differ. The project form's answer above is as it stood on the day this document was issued; the answer to the personal data question is the one sealed with the stage.";
  const toDraft = (snap: DocumentSnapshot): DocumentSnapshot => {
    const stages = Object.fromEntries(STAGES.map((s) => [s, {
      ...snap.stages[s], seal: { kind: 'draft', key: `draft:${s}`, takenAt: '2026-11-19T14:05:09.000Z', enteredByPeople: 1, openReview: null, lastSealedReview: null },
    }])) as unknown as DocumentSnapshot['stages'];
    return { ...snap, stages, chosen: stages[snap.reviewStage] as DocumentSnapshot['chosen'],
      provenance: { kind: 'draft', takenAt: '2026-11-19T14:05:09.000Z', omittedAnswers: 0, recordedQuestionWords: new Map() } };
  };
  // Another project value a data card field prints (DC-03), so that "once, in DC-35 only" has a second place the sentence could appear.
  const FUNDING = 'A research council grant';
  /** The record with the form's answer as stored ('true', 'false' or none) and the personal data question's answer, if any. */
  const record = (form: string | null, answer?: Spec, over: { sealed?: Stage[] } = {}): DocumentSnapshot => snapshot(
    answer === undefined ? {} : { 'Q-PP-GATE-SENSITIVE': answer },
    { project: { metadata: { fundingSource: FUNDING, ...(form === null ? {} : { processesPersonalData: form }) } }, sealed: over.sealed, reviewStage: over.sealed?.[0] },
  );
  const answered = (scopeAnswer: ScopeAnswer): Spec => decision({ v: 1, status: null, scopeAnswer, reason: 'x' });
  const withdrawn = decision({ v: 2, status: 'withdrawn', scopeAnswer: null, reason: null });
  const dc35 = (snap: DocumentSnapshot): string[] => (text(resolveFields(dataCardMap, snap, {}), 'DC-35') as string).split('\n');
  const everyLine = (snap: DocumentSnapshot): string[] => [dataCardMap, modelCardMap]
    .flatMap((map) => resolveFields(map, snap, {}).fields.flatMap((f) => (f.text ?? '').split('\n')));
  const sentences = (lines: string[]): string[] => lines.filter((l) => l === DRAFT_SENTENCE || l === SEALED_SENTENCE);

  it('A0-80: in a draft, Yes on the form and No to the question prints one added sentence after the form\'s statement, before the Q-PP-14 part', () => {
    expect(dc35(toDraft(record('true', answered('no'))))).toEqual(
      ['See DC-16', 'Yes', DRAFT_PROJECT_MARK, DRAFT_SENTENCE, noDecisionLine('Q-PP-14')]);
  });

  it('A0-80: in a draft, No on the form and Yes to the question prints the sentence too', () => {
    expect(dc35(toDraft(record('false', answered('yes'))))).toEqual(
      ['See DC-16', 'No', DRAFT_PROJECT_MARK, DRAFT_SENTENCE, noDecisionLine('Q-PP-14')]);
  });

  it('A0-80: from a seal, the sealed answer against a different present form prints the sealed sentence, once, in DC-35 only', () => {
    const snap = record('true', answered('no'));
    expect(dc35(snap)).toEqual(['See DC-16', 'Yes', PROJECT_MARK, SEALED_SENTENCE, noDecisionLine('Q-PP-14')]);
    expect(everyLine(snap)).toContain(FUNDING);
    expect(sentences(everyLine(snap))).toEqual([SEALED_SENTENCE]);
  });

  it.each([
    ['Yes on the form, answered Yes', 'true', answered('yes')],
    ['No on the form, answered No', 'false', answered('no')],
    ['Yes on the form, unanswered', 'true', undefined],
    ['Yes on the form, answered Not sure', 'true', answered('not_sure')],
    ['No on the form, answered Not sure', 'false', answered('not_sure')],
    ['the form not chosen, answered Yes', null, answered('yes')],
    ['Yes on the form, an answer of No withdrawn', 'true', withdrawn],
  ] as const)('A0-34: %s: no document prints either sentence, draft or sealed', (_name, form, answer) => {
    expect(sentences(everyLine(toDraft(record(form, answer))))).toEqual([]);
    expect(sentences(everyLine(record(form, answer)))).toEqual([]);
  });

  it('A0-80: a sealed document whose pre-processing stage was never sealed holds no sealed answer and prints neither sentence', () => {
    expect(sentences(everyLine(record('true', answered('no'), { sealed: ['in-processing'] })))).toEqual([]);
  });
});

/**
 * The document corrections the owner approved on 25 December 2026 ("Both groups (Recommended)"): an answer's status prints beside its own
 * text in the fields that held the text alone, and two answers print in the field their question is about.
 */
describe('an answer prints its status beside its text, in the field its question is about', () => {
  const STATUSES = [
    ['done', { status: 'done' }], ['partly', { status: 'partly' }], ['not_yet', { status: 'not_yet', reasonCode: 'ny_planned_later' }],
  ] as const;
  const CARDS = { data_card: dataCardMap, model_card: modelCardMap } as const;
  const linesOf = (documentType: keyof typeof CARDS, snap: DocumentSnapshot, fieldId: string): string[] =>
    (text(resolveFields(CARDS[documentType], { ...snap, documentType }, {}), fieldId) ?? 'null').split('\n');
  /** Each question whose status now prints, with the card and the field that print it. */
  const PRINTS = [
    ['data_card', 'DC-20', 'Q-PP-23'], ['data_card', 'DC-21', 'Q-PP-02'], ['model_card', 'MC-09', 'Q-PP-02'], ['model_card', 'MC-10', 'Q-PP-03'],
    ['model_card', 'MC-12', 'Q-PP-08'], ['model_card', 'MC-18', 'Q-IP-13'], ['model_card', 'MC-19', 'Q-IP-15'], ['model_card', 'MC-20', 'Q-IP-06'],
  ] as const;

  it.each(PRINTS)('%s %s: the status of %s stands on the line after its own question, sealed and draft', (card, fieldId, questionId) => {
    for (const [name, spec] of STATUSES) {
      const sealed = snapWith({ [questionId]: decision({ ...spec, reason: 'Our own words.' }) });
      for (const snap of [sealed, asDraft(sealed)]) {
        const lines = linesOf(card, snap, fieldId);
        const at = lines.indexOf(stemOf(questionId));
        expect(at, `${name}: the question stands in ${fieldId}`).toBeGreaterThan(-1);
        expect(lines[at + 1], name).toMatch(/^Status: /);
        expect(lines, name).not.toContain('None');
        expect(lines.filter((l) => l === stemOf(questionId)).length, name).toBe(1);
      }
    }
  });

  it.each(PRINTS)('%s %s: %s withdrawn or never answered prints no status', (card, fieldId, questionId) => {
    for (const decisions of [{}, { [questionId]: decision({ status: 'withdrawn', reason: null }) }]) {
      const lines = linesOf(card, snapWith(decisions), fieldId);
      expect(lines.some((l) => l.startsWith('Status: '))).toBe(false);
      expect(lines).not.toContain(stemOf(questionId));
    }
  });

  it('Q-PP-23 prints in DC-20 and Q-IP-15 in MC-19, and the fields that held them print nothing of them', () => {
    const snap = snapWith({ 'Q-PP-23': decision({ reason: 'Checked for skew.' }), 'Q-IP-15': decision({ reason: 'Reweighted.' }) });
    expect(linesOf('data_card', snap, 'DC-19')).toEqual(['null']);
    expect(linesOf('data_card', snap, 'DC-20')).toContain('Reason: Checked for skew.');
    expect(linesOf('model_card', snap, 'MC-24')).toEqual(['None']);
    expect(linesOf('model_card', snap, 'MC-19')).toContain('Reason: Reweighted.');
  });

  it('DC-20 prints all of Q-PP-23: its status, its reason and its evidence, or that none is attached', () => {
    for (const [evidence, line] of [[[file('ev-23')], /^Evidence: file ev-23/], [[], /^Evidence: none attached$/]] as const) {
      const sealed = snapWith({ 'Q-PP-23': decision({ status: 'partly', reason: 'Checked for skew.', evidence: [...evidence] }) });
      for (const snap of [sealed, asDraft(sealed)]) {
        const lines = linesOf('data_card', snap, 'DC-20');
        const at = lines.indexOf(stemOf('Q-PP-23'));
        expect(lines[at + 1]).toMatch(/^Status: /);
        expect(lines[at + 2]).toBe('Reason: Checked for skew.');
        expect(lines[at + 3]).toMatch(line);
      }
    }
  });

  it('MC-18 prints Q-IP-13 once: question, status, reason, the option and the evidence, for every answer', () => {
    const option = 'AUC-ROC curve analysis';
    const mc18 = (spec: Parameters<typeof decision>[0] | null, draft: boolean): string[] => {
      const sealed = snapWith({ 'Q-IP-03': decision({ status: 'done', reason: 'Measured.' }), ...(spec === null ? {} : { 'Q-IP-13': decision(spec) }) });
      const lines = linesOf('model_card', draft ? asDraft(sealed) : sealed, 'MC-18');
      expect(lines.slice(0, 3)).toEqual([stemOf('Q-IP-03'), expect.stringMatching(/^Status: /), 'Evidence: none attached']);
      return lines.slice(3);
    };
    for (const draft of [false, true]) {
      for (const [name, spec] of STATUSES) {
        for (const [evidence, line] of [[[file('ev-13')], /^Evidence: file ev-13/], [[], /^Evidence: none attached$/]] as const) {
          expect(mc18({ ...spec, reason: 'Curve plotted.', ticked: [option], evidence: [...evidence] }, draft), name)
            .toEqual([stemOf('Q-IP-13'), expect.stringMatching(/^Status: /), 'Reason: Curve plotted.', `${option}: Ticked`, expect.stringMatching(line)]);
        }
      }
      const na = mc18({ status: 'not_applicable', reasonCode: 'na_no_personal_data', reason: 'One threshold only.', evidence: [file('ev-13')] }, draft);
      expect(na).toEqual([stemOf('Q-IP-13'), expect.stringContaining("Reason: 'One threshold only.'"), `${option}: Not ticked`, expect.stringMatching(/^Evidence: file ev-13/)]);
      for (const none of [null, { status: 'withdrawn', reason: null } as const]) expect(mc18(none, draft)).toEqual([noDecisionLine('Q-IP-13')]);
    }
  });

  it('every "See" names an earlier field of the same document, and that field prints the question', () => {
    const everyQuestion = Object.fromEntries([...content.questions.values()].map((q) =>
      [q.id, q.type === 'gate' ? decision({ status: null, scopeAnswer: 'yes' }) : decision({ reason: `Reason for ${q.id} only.` })]));
    for (const documentType of ['data_card', 'model_card'] as const) {
      const map = CARDS[documentType];
      const fields = resolveFields(map, { ...snapWith(everyQuestion), documentType }, {}).fields;
      let pointers = 0;
      map.fields.forEach((f, i) => {
        const questions = new Set(f.sources.flatMap((s) => (s.kind === 'record' || s.kind === 'record_option' ? [s.questionId] : [])));
        const named = [...questions].flatMap((q) => {
          const first = map.fields.findIndex((g) => g.sources.some((s) => (s.kind === 'record' || s.kind === 'record_option') && s.questionId === q));
          return first < i ? [{ q, first }] : [];
        });
        const printed = (fields[i].text ?? '').split('\n').filter((l) => /^See (DC|MC)-\d\d$/.test(l));
        expect([...new Set(printed)].sort(), f.fieldId).toEqual([...new Set(named.map((n) => `See ${fields[n.first].fieldId}`))].sort());
        for (const n of named) expect(fields[n.first].text, `${fields[n.first].fieldId} holds ${n.q}`).toContain(stemOf(n.q));
        pointers += named.length;
      });
      expect(pointers, documentType).toBeGreaterThan(0);
    }
  });
});
