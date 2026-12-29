import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { FieldMap, FieldMapEntry, FieldSource } from '@/types/documents';
import { DOCUMENT_TYPES, type DocumentType } from '@/types/record';
import type { AreasFile, FieldRepoint, QuestionBankFile } from '@/types/content';
import { claimMatches, isClaim } from '@/lib/claims/pattern';
import { loadContent } from '@/lib/content/loader';
import { parseFieldMap } from '@/lib/documents/fieldMaps';

const PROJECT_FIELDS = ['fundingSource', 'datasetDescription', 'datasetSize', 'datasetType', 'country',
  'processesPersonalData', 'institution', 'department', 'aiSystemType', 'deploymentSector'] as const; // SRS 10.3.2, 10.3.3

/** The only labels the shared claims pattern may flag, each by field id and exact text. */
// MP-02's entry left with its label: it is now "Number of findings and mitigations", which holds no claim word.
const CLAIM_LABELS_ALLOWED: Array<{ documentType: DocumentType; fieldId: string; label: string; reason: string }> = [];

/**
 * Labels that differ from SRS 10.3. `baseline` entries are the seven notes the re-check stripped
 * (commit 307f6d8e, docs/content/fieldmaps/recheck-cw11.md): the 0.5.0 baseline already holds them. `final`
 * entries change a label after the baseline, which keeps the old one; the re-point test applies them with the
 * re-points, so it names every label by which the final maps differ from the baseline.
 */
const RULED_LABELS: Array<{ documentType: DocumentType; fieldId: string; in: 'baseline' | 'final'; from?: string; label: string }> = [
  { documentType: 'data_card', fieldId: 'DC-23', in: 'baseline', label: 'Could the dataset composition negatively affect future uses? Which bias checks were run, and their results' },
  { documentType: 'data_card', fieldId: 'DC-30', in: 'baseline', label: 'Data ownership and benefit-sharing' },
  { documentType: 'data_card', fieldId: 'DC-35', in: 'baseline', label: 'Personal or sensitive data, and de-identification' },
  { documentType: 'model_card', fieldId: 'MC-17', in: 'baseline', label: 'Evaluation data and how it differs from training data' },
  { documentType: 'model_card', fieldId: 'MC-20', in: 'baseline', label: "Fairness metrics with the team's own threshold" },
  { documentType: 'model_card', fieldId: 'MC-33', in: 'baseline', label: 'Environmental note: compute and energy' },
  { documentType: 'mitigation_plan', fieldId: 'MP-01', in: 'baseline', label: 'Stage, stage review name and the review\'s "Prepared for" note' },
  // SRS 7.5.3: forms of "fail" never appear in documents; AL-7 covers question texts only.
  { documentType: 'model_card', fieldId: 'MC-26', in: 'final', from: 'Known limitations and failure modes',
    label: 'Known limitations and conditions where the model should not be relied on' },
  { documentType: 'data_card', fieldId: 'DC-07', in: 'final', from: 'Is this a sample or complete collection? How was sampling done?',
    label: 'Is this a sample or complete collection? How was the sample chosen?' },
  { documentType: 'data_card', fieldId: 'DC-23', in: 'final', from: 'Could the dataset composition negatively affect future uses? Which bias checks were run, and their results',
    label: "Could the dataset's make-up harm future uses? Which bias checks were run, and what did they show?" },
  { documentType: 'data_card', fieldId: 'DC-31', in: 'final', from: 'Datasheet held by the team', label: 'Does the team keep its own datasheet? Where?' },
  { documentType: 'model_card', fieldId: 'MC-19', in: 'final', from: 'Disaggregated performance (subgroup x metric table)', label: 'Performance for each group' },
  { documentType: 'model_card', fieldId: 'MC-29', in: 'final', from: 'Model card held by the team', label: 'Does the team keep its own model card? Where?' },
  { documentType: 'mitigation_plan', fieldId: 'MP-01', in: 'final', from: 'Stage, stage review name and the review\'s "Prepared for" note', label: 'Stage and review' },
  { documentType: 'mitigation_plan', fieldId: 'MP-02', in: 'final',
    from: 'Counts (whole numbers): open findings; closed by mitigation; closed by accepted risk; mitigations planned, in progress, done, cancelled, overdue',
    label: 'Number of findings and mitigations' },
  { documentType: 'mitigation_plan', fieldId: 'MP-03', in: 'final',
    from: 'Open findings, each with source, risk area, title, description, date raised and its mitigations (what, owner, due date, status, overdue, control followed)',
    label: 'Open findings and their mitigations' },
  { documentType: 'mitigation_plan', fieldId: 'MP-06', in: 'final', from: 'Risks accepted: who accepted, why, date to look again', label: 'Accepted risks' },
  { documentType: 'mitigation_plan', fieldId: 'MP-05', in: 'final', from: 'Findings closed by a mitigation, with closure evidence or closure note',
    label: 'What the team recorded about each closed finding' },
  { documentType: 'mitigation_plan', fieldId: 'MP-08', in: 'final', from: 'Questions marked not applicable, with reason code and reason',
    label: 'Questions recorded as not applicable, and why' },
  // Step 0, R5: the field holds whether evaluations were reported, so its label no longer says concerns were looked for.
  { documentType: 'model_card', fieldId: 'MC-23', in: 'final', from: 'Fairness concerns identified', label: 'Fairness evaluations: what this record holds' },
  // The owner, 25 Dec 2026, on the 33 document corrections: "Both groups (Recommended)". Every new document prints the corrected words
  // and fields, whatever the seal's age. The MP-05 and MP-08 labels above, and the lists RULED_SECTIONS and RULED_SOURCES, have the same reason.
  { documentType: 'data_card', fieldId: 'DC-02', in: 'final', from: 'Creators', label: "Dataset creators, and the project's institution and department" },
  { documentType: 'data_card', fieldId: 'DC-03', in: 'final', from: 'Funding source', label: 'Project funding, and who paid for the dataset' },
  { documentType: 'data_card', fieldId: 'DC-09', in: 'final', from: 'Missing data: extent and patterns',
    label: 'What is known about missing data? Which data quality checks does the team report?' },
  { documentType: 'data_card', fieldId: 'DC-14', in: 'final', from: 'Geographic coverage', label: "The project's country, and the places the data covers" },
  { documentType: 'data_card', fieldId: 'DC-16', in: 'final', from: 'Informed consent: was consent obtained? How?', label: 'Informed consent or a recorded waiver' },
  { documentType: 'data_card', fieldId: 'DC-20', in: 'final', from: 'What quality checks were applied to labels?',
    label: 'What quality checks were applied to labels? Which bias types does the team report assessing?' },
  { documentType: 'data_card', fieldId: 'DC-21', in: 'final', from: 'Intended uses', label: "What problem is the project's system meant to solve?" },
  { documentType: 'data_card', fieldId: 'DC-26', in: 'final', from: 'Access controls and geographic restrictions',
    label: 'Rules for using, sharing, storing and keeping the data' },
  { documentType: 'model_card', fieldId: 'MC-10', in: 'final', from: 'Primary intended users', label: 'Intended users, others the system affects, and the sector' },
  { documentType: 'model_card', fieldId: 'MC-21', in: 'final', from: 'Does the model use or predict sensitive attributes?',
    label: 'Sensitive attributes and personal data: what the team reported' },
  { documentType: 'model_card', fieldId: 'MC-24', in: 'final', from: 'Bias mitigations applied', label: 'Mitigations marked done on findings of the in-processing stage' },
  { documentType: 'model_card', fieldId: 'MC-25', in: 'final', from: 'Risks the team accepted', label: 'Risks accepted on findings of the in-processing stage' },
  { documentType: 'mitigation_plan', fieldId: 'MP-04', in: 'final', from: 'Controls the framework suggests for each open finding',
    label: 'Controls the framework suggests for open findings' },
];

/** Sections that differ from SRS 10.3 (the owner, 25 Dec 2026, as above): each field by id, with the baseline's section and the new one. */
const RULED_SECTIONS: Array<{ documentType: DocumentType; fieldId: string; from: string; section: string }> = [
  ...['MP-03', 'MP-04', 'MP-06'].map((fieldId) => ({ documentType: 'mitigation_plan' as const, fieldId,
    from: 'Remaining risks: open findings and accepted risks', section: 'Open findings and accepted risks' })),
  { documentType: 'mitigation_plan', fieldId: 'MP-05', from: 'Findings closed by a mitigation', section: 'Findings closed by a mitigation or a changed decision' },
  ...['MP-07', 'MP-08'].map((fieldId) => ({ documentType: 'mitigation_plan' as const, fieldId,
    from: 'Gaps the reader should know about', section: 'Questions left unanswered or recorded as not applicable' })),
  // The owner, 29 December 2026 ("Use the reader's (Recommended)"): "sign-off" can read as an approval of the content.
  ...['DC-31', 'DC-32', 'DC-33', 'DC-34'].map((fieldId) => ({ documentType: 'data_card' as const, fieldId, from: 'Record and sign-off', section: 'Stage record and seal' })),
  ...['MC-29', 'MC-30', 'MC-31', 'MC-32'].map((fieldId) => ({ documentType: 'model_card' as const, fieldId, from: 'Record and sign-off', section: 'Stage record and seal' })),
  ...['MP-09', 'MP-10'].map((fieldId) => ({ documentType: 'mitigation_plan' as const, fieldId, from: 'Notes and sign-off', section: 'Notes and stage seal' })),
];

/**
 * Sources that differ from the re-pointed baseline (the owner, 25 Dec 2026, as above): the whole list of each field, old and new. An
 * answer's status prints beside its text; Q-PP-23 moves from DC-19 to DC-20 and Q-IP-15 from MC-24 to MC-19, each to the field its
 * question is about.
 */
const RULED_SOURCES: Array<{ documentType: DocumentType; fieldId: string; from: FieldSource[]; sources: FieldSource[] }> = [
  { documentType: 'data_card', fieldId: 'DC-19',
    from: [{ kind: 'record', questionId: 'Q-PP-12', parts: ['reason'] }, { kind: 'record', questionId: 'Q-PP-23', parts: ['status', 'reason'] }],
    sources: [{ kind: 'record', questionId: 'Q-PP-12', parts: ['reason'] }] },
  { documentType: 'data_card', fieldId: 'DC-20',
    from: [{ kind: 'record', questionId: 'Q-PP-12', parts: ['status', 'evidence'] }, { kind: 'record_option', questionId: 'Q-PP-17', option: 'Labeling bias' }],
    sources: [{ kind: 'record', questionId: 'Q-PP-12', parts: ['status', 'evidence'] }, { kind: 'record', questionId: 'Q-PP-23', parts: ['status', 'reason', 'evidence'] },
      { kind: 'record_option', questionId: 'Q-PP-17', option: 'Labeling bias' }] },
  { documentType: 'data_card', fieldId: 'DC-21',
    from: [{ kind: 'record', questionId: 'Q-PP-02', parts: ['reason'] }], sources: [{ kind: 'record', questionId: 'Q-PP-02', parts: ['status', 'reason'] }] },
  { documentType: 'model_card', fieldId: 'MC-09',
    from: [{ kind: 'record', questionId: 'Q-PP-02', parts: ['reason'] }], sources: [{ kind: 'record', questionId: 'Q-PP-02', parts: ['status', 'reason'] }] },
  { documentType: 'model_card', fieldId: 'MC-10',
    from: [{ kind: 'record', questionId: 'Q-PP-03', parts: ['reason'] }, { kind: 'project', field: 'deploymentSector' }],
    sources: [{ kind: 'record', questionId: 'Q-PP-03', parts: ['status', 'reason'] }, { kind: 'project', field: 'deploymentSector' }] },
  { documentType: 'model_card', fieldId: 'MC-12',
    from: [{ kind: 'typed' }, { kind: 'record', questionId: 'Q-PP-08', parts: ['evidence'] }],
    sources: [{ kind: 'typed' }, { kind: 'record', questionId: 'Q-PP-08', parts: ['status', 'evidence'] }] },
  { documentType: 'model_card', fieldId: 'MC-18',
    from: [{ kind: 'typed' }, { kind: 'record', questionId: 'Q-IP-03', parts: ['status', 'evidence'] },
      { kind: 'record_option', questionId: 'Q-IP-13', option: 'AUC-ROC curve analysis' }],
    sources: [{ kind: 'typed' }, { kind: 'record', questionId: 'Q-IP-03', parts: ['status', 'evidence'] },
      { kind: 'record_option', questionId: 'Q-IP-13', option: 'AUC-ROC curve analysis', status: true }] },
  { documentType: 'model_card', fieldId: 'MC-19',
    from: [{ kind: 'typed' }, { kind: 'record', questionId: 'Q-IP-04', parts: ['status', 'evidence'] }],
    sources: [{ kind: 'typed' }, { kind: 'record', questionId: 'Q-IP-04', parts: ['status', 'evidence'] }, { kind: 'record', questionId: 'Q-IP-15', parts: ['status', 'reason'] }] },
  { documentType: 'model_card', fieldId: 'MC-20',
    from: [{ kind: 'typed' }, { kind: 'record', questionId: 'Q-IP-06', parts: ['reason', 'options'] }],
    sources: [{ kind: 'typed' }, { kind: 'record', questionId: 'Q-IP-06', parts: ['status', 'reason', 'options'] }] },
  { documentType: 'model_card', fieldId: 'MC-24',
    from: [{ kind: 'mitigations', stage: 'in-processing', filter: 'done' }, { kind: 'record', questionId: 'Q-IP-15', parts: ['status', 'reason'] }],
    sources: [{ kind: 'mitigations', stage: 'in-processing', filter: 'done' }] },
];

/** The template version of all three maps (step 0, R5). The 0.5.0 baseline keeps its own. */
const TEMPLATE_VERSION = '5.1.0';

/**
 * The sentences a findings part prints of its own (step 0, R5): `preface` before the findings, `noneText` in place of "None". The
 * baseline has none; the re-point test adds these, so a sentence on any other field, or other words here, fails it.
 */
const RULED_FINDINGS_TEXTS: Array<{ documentType: DocumentType; fieldId: string; preface: string; noneText: string }> = [
  { documentType: 'model_card', fieldId: 'MC-23',
    preface: "This record shows whether the team reported doing fairness evaluations. Findings raised from the team's answers do not show what an evaluation found.",
    noneText: 'No open or closed finding is listed here.' },
  { documentType: 'data_card', fieldId: 'DC-23',
    preface: "Findings raised from the team's answers show where a practice was not reported as done. They do not show what a check found.",
    noneText: 'No finding is listed here.' },
];

/**
 * sha256 of the 0.5.0 baseline files as the re-check (docs/content/fieldmaps/recheck-cw11.md) and commit
 * 307f6d8e left them. The re-point test trusts the baseline, so an edit to it must show up as a change here.
 */
const BASELINE_SHA256: Record<DocumentType, string> = {
  data_card: 'd45ba51301e8439c9d06aba2c1432a3737f0fcef11d2925f5fdae85ac0ff4714',
  model_card: 'd3008816671162969b061e77b5289ceb67cf5c96f38e4451971d575e5dde36b4',
  mitigation_plan: '119ef834a2eb3050627d47cd389a7d8095ed274fcad20a48a9bf2e612cae5451',
};

// The nine source forms of `FieldSource` and the values each may hold (SRS 10.3.1).
const KINDS = ['record', 'record_option', 'findings', 'mitigations', 'accepted_risks', 'project', 'typed', 'meta', 'mapping'];
const PARTS = ['status', 'reason', 'options', 'evidence', 'scope'];
const STAGES = ['pre-processing', 'in-processing', 'post-processing', 'review'];
const FINDING_FILTERS = ['all', 'open', 'open_and_closed', 'closed_by_mitigation', 'counts'];
const MITIGATION_FILTERS = ['current', 'done', 'counts'];
const META_ITEMS = ['seals', 'deciders', 'no_decision', 'not_applicable', 'review'];

const read = (path: string): string => readFileSync(join(process.cwd(), path), 'utf8');
const readMap = (t: DocumentType): FieldMap => JSON.parse(read(`data/fieldmaps/${t}.json`)) as FieldMap;
const readBaseline = (t: DocumentType): FieldMap => JSON.parse(read(baselinePath(t))) as FieldMap;
const baselinePath = (t: DocumentType): string => `__tests__/fixtures/fieldmaps/0.5.0/${t}.json`;
const FIXTURE_BANK = '__tests__/fixtures/content/0.0.1-fixture/questionBank.json';
const FIXTURE_AREAS = '__tests__/fixtures/content/0.0.1-fixture/assessmentAreas.json';
const RELEASE_BANK = 'data/content/5.0.0/questionBank.json';
const REPOINTS = 'docs/content/fieldmaps/repoints-5.0.0.json';
// The approved proposal.
const PROPOSAL = 'docs/content/question-set-5.0.0/proposal.json';

type RecordSource = Extract<FieldSource, { kind: 'record' }>;

const namesQuestion = (s: FieldSource, questionId: string): boolean =>
  (s.kind === 'record' || s.kind === 'record_option') && s.questionId === questionId;

/** Joins record sources that read the same question into the first of them, parts merged in order of first use. */
const joinRecordSources = (sources: FieldSource[]): FieldSource[] => {
  const out: FieldSource[] = [];
  for (const s of sources) {
    if (s.kind !== 'record') { out.push(s); continue; }
    const kept = out.find((o): o is RecordSource => o.kind === 'record' && o.questionId === s.questionId);
    if (kept) kept.parts = [...kept.parts, ...s.parts.filter((p) => !kept.parts.includes(p))];
    else out.push({ ...s, parts: [...s.parts] });
  }
  return out;
};

/**
 * The re-point rule: a re-point to a question replaces `questionId: from` by `to` (parts and option kept), then
 * joins two record sources of one question into one; `typed_only` removes the sources naming `from` and appends
 * a typed source unless one remains.
 */
const applyRepoints = (map: FieldMap, repoints: FieldRepoint[]): FieldMap => {
  const out = structuredClone(map);
  for (const r of repoints) {
    const field = out.fields.find((f) => f.fieldId === r.fieldId);
    if (!field) throw new Error(`${r.documentType}: re-point names ${r.fieldId}, which the baseline lacks`);
    if (r.to === 'typed_only') {
      field.sources = field.sources.filter((s) => !namesQuestion(s, r.from));
      if (!field.sources.some((s) => s.kind === 'typed')) field.sources.push({ kind: 'typed' });
    } else {
      const to = r.to;
      field.sources = joinRecordSources(field.sources.map((s) => (namesQuestion(s, r.from) ? { ...s, questionId: to } as FieldSource : s)));
    }
  }
  return out;
};

/** Applies the `final` label changes of one document type; each must find its old label in the baseline. */
const applyLabelRulings = (map: FieldMap, t: DocumentType): FieldMap => {
  const out = structuredClone(map);
  for (const r of RULED_LABELS.filter((x) => x.documentType === t && x.in === 'final')) {
    const field = out.fields.find((f) => f.fieldId === r.fieldId);
    if (!field || field.label !== r.from) throw new Error(`${t} ${r.fieldId}: the baseline label is not ${JSON.stringify(r.from)}`);
    field.label = r.label;
  }
  return out;
};

/** Sets the ruled template version and adds the ruled sentences of one document type, each to its field's one findings source. */
const applyTextRulings = (map: FieldMap, t: DocumentType): FieldMap => {
  const out = structuredClone(map);
  out.templateVersion = TEMPLATE_VERSION;
  for (const r of RULED_FINDINGS_TEXTS.filter((x) => x.documentType === t)) {
    const found = out.fields.find((f) => f.fieldId === r.fieldId)?.sources.filter((s) => s.kind === 'findings') ?? [];
    if (found.length !== 1) throw new Error(`${t} ${r.fieldId}: ${found.length} findings sources in the baseline, not one`);
    Object.assign(found[0], { preface: r.preface, noneText: r.noneText });
  }
  return out;
};

/** Applies the ruled sections and sources of one document type; each must find the old value it names. */
const applySectionAndSourceRulings = (map: FieldMap, t: DocumentType): FieldMap => {
  const out = structuredClone(map);
  const fieldOf = (fieldId: string): FieldMapEntry => {
    const field = out.fields.find((f) => f.fieldId === fieldId);
    if (!field) throw new Error(`${t}: a ruling names ${fieldId}, which the baseline lacks`);
    return field;
  };
  for (const r of RULED_SECTIONS.filter((x) => x.documentType === t)) {
    expect(fieldOf(r.fieldId).section, `${r.fieldId} section before the ruling`).toBe(r.from);
    fieldOf(r.fieldId).section = r.section;
  }
  for (const r of RULED_SOURCES.filter((x) => x.documentType === t)) {
    expect(fieldOf(r.fieldId).sources, `${r.fieldId} sources before the ruling`).toEqual(r.from);
    fieldOf(r.fieldId).sources = structuredClone(r.sources);
  }
  return out;
};

/** Every record and record_option source holds a question of `bankPath`, of a type that fits its parts or option. */
const expectRecordSourcesIn = (bankPath: string): void => {
  const bank = JSON.parse(read(bankPath)) as QuestionBankFile;
  const byId = new Map(
    Object.values(bank.stages).flatMap((st) => st.modules.flatMap((m) => m.questions.map((q) => [q.id, q] as const))),
  );
  const total = Object.values(bank.stages).reduce((n, st) => n + st.modules.reduce((m, mod) => m + mod.questions.length, 0), 0);
  expect(byId.size, `a question id repeats in ${bankPath}`).toBe(total);
  for (const t of DOCUMENT_TYPES) {
    for (const s of allSources(readMap(t))) {
      if (s.kind !== 'record' && s.kind !== 'record_option') continue;
      const q = byId.get(s.questionId);
      expect(q, `${t}: ${s.questionId} is in ${bankPath}`).toBeDefined();
      if (s.kind === 'record') {
        if (s.parts.includes('scope')) expect(q!.type, `${t} ${s.questionId} scope`).toBe('gate');
        if (s.parts.includes('options')) expect(q!.type, `${t} ${s.questionId} options`).toBe('checklist');
      } else {
        expect(q!.type, `${t} ${s.questionId} option`).toBe('checklist');
        expect(q!.options, `${t} ${s.questionId}`).toContain(s.option);
      }
    }
  }
};

/** Collapses runs of equal values; a value that comes back after another one stays in the list twice, so a split section shows. */
const distinctInOrder = (xs: string[]): string[] => xs.filter((x, i) => i === 0 || x !== xs[i - 1]);

/**
 * The rule of SRS 10.3.7 as the SRS generator applied it: a field counts as typed only when its kinds are
 * only `typed` (a `typedAddition: true` field has `typed` among its kinds); otherwise as the first of
 * record, findings, project, meta that it has. The flag moves no count (a field with other kinds keeps its
 * bucket), so the typed-additions assertion below is what pins it.
 */
const countKinds = (map: FieldMap): { total: number; record: number; findings: number; project: number; meta: number; typedOnly: number } => {
  const c = { total: 0, record: 0, findings: 0, project: 0, meta: 0, typedOnly: 0 };
  for (const f of map.fields) {
    const kinds = new Set<string>();
    for (const s of f.sources) {
      if (s.kind === 'record' || s.kind === 'record_option') kinds.add('record');
      else if (s.kind === 'findings' || s.kind === 'mitigations' || s.kind === 'accepted_risks' || s.kind === 'mapping') kinds.add('findings');
      else if (s.kind === 'project') kinds.add('project');
      else if (s.kind === 'meta') kinds.add('meta');
      else if (s.kind === 'typed') kinds.add('typed'); // any other kind is rejected by the source-forms test
    }
    if (f.typedAddition) kinds.add('typed');
    c.total += 1;
    if (kinds.size === 1 && kinds.has('typed')) c.typedOnly += 1;
    else if (kinds.has('record')) c.record += 1;
    else if (kinds.has('findings')) c.findings += 1;
    else if (kinds.has('project')) c.project += 1;
    else if (kinds.has('meta')) c.meta += 1;
  }
  return c;
};

const ids = (prefix: string, from: number, to: number): string[] =>
  Array.from({ length: to - from + 1 }, (_, i) => `${prefix}-${String(from + i).padStart(2, '0')}`);

/** Field ids grouped by consecutive section, in file order. */
const fieldsBySection = (map: FieldMap): Array<[string, string[]]> => {
  const out: Array<[string, string[]]> = [];
  for (const f of map.fields) {
    const last = out[out.length - 1];
    if (last && last[0] === f.section) last[1].push(f.fieldId);
    else out.push([f.section, [f.fieldId]]);
  }
  return out;
};

const allSources = (map: FieldMap): FieldSource[] => map.fields.flatMap((f: FieldMapEntry) => f.sources);

describe('CW-11 field maps: structure', () => {
  it('CW-11 FR-DOC-01: one file per document type, homeStage as 10.3 headings', () => {
    for (const t of DOCUMENT_TYPES) expect(readMap(t).documentType).toBe(t);
    expect(readMap('data_card').homeStage).toBe('pre-processing');
    expect(readMap('model_card').homeStage).toBe('in-processing');
    expect(readMap('mitigation_plan').homeStage).toBe('review');
  });

  it('CW-11 FR-DOC-02: every field has at least one source and a unique id', () => {
    for (const t of DOCUMENT_TYPES) {
      const { fields } = readMap(t);
      expect(fields.length, t).toBeGreaterThan(0);
      for (const f of fields) expect(f.sources.length, `${t} ${f.fieldId}`).toBeGreaterThan(0);
      expect(new Set(fields.map((f) => f.fieldId)).size, t).toBe(fields.length);
    }
  });

  it('CW-11 FR-DOC-02: every field and source has exactly the keys and values of the contract form', () => {
    const keysOf = (o: object, required: string[], optional: string[], where: string): void => {
      const keys = Object.keys(o);
      expect(required.filter((k) => !keys.includes(k)), `${where} missing keys`).toEqual([]);
      expect(keys.filter((k) => !required.includes(k) && !optional.includes(k)), `${where} extra keys`).toEqual([]);
    };
    const text = (v: unknown, where: string): void => {
      expect(typeof v === 'string' && v.trim().length > 0, `${where} is a non-empty string`).toBe(true);
    };
    const areaIds = new Set((JSON.parse(read(FIXTURE_AREAS)) as AreasFile).areas.map((a) => a.id));
    for (const t of DOCUMENT_TYPES) {
      const map = readMap(t);
      keysOf(map, ['documentType', 'homeStage', 'templateVersion', 'fields'], [], t);
      expect(map.templateVersion, `${t} templateVersion`).toBe(TEMPLATE_VERSION); // Assumed: the SRS fixes no value
      for (const f of map.fields) {
        const at = `${t} ${f.fieldId}`;
        keysOf(f, ['fieldId', 'label', 'section', 'sources', 'typedAddition'], [], at);
        text(f.fieldId, `${at} fieldId`); text(f.label, `${at} label`); text(f.section, `${at} section`);
        expect(typeof f.typedAddition, `${at} typedAddition`).toBe('boolean');
        expect(Array.isArray(f.sources), `${at} sources is an array`).toBe(true);
        for (const s of f.sources) {
          expect(KINDS, `${at} kind ${String(s.kind)}`).toContain(s.kind);
          switch (s.kind) {
            case 'record':
              keysOf(s, ['kind', 'questionId', 'parts'], [], at); text(s.questionId, `${at} questionId`);
              expect(Array.isArray(s.parts) && s.parts.length > 0, `${at} parts is a non-empty array`).toBe(true);
              expect(new Set(s.parts).size, `${at} parts repeat`).toBe(s.parts.length);
              for (const p of s.parts) expect(PARTS, `${at} part ${String(p)}`).toContain(p);
              break;
            case 'record_option':
              keysOf(s, ['kind', 'questionId', 'option'], ['status'], at); text(s.questionId, `${at} questionId`); text(s.option, `${at} option`);
              if ('status' in s) expect(s.status, `${at} status`).toBe(true);
              break;
            case 'findings':
              keysOf(s, ['kind', 'stage', 'filter'], ['areas', 'preface', 'noneText'], at);
              if ('preface' in s) text(s.preface, `${at} preface`);
              if ('noneText' in s) text(s.noneText, `${at} noneText`);
              expect(STAGES, `${at} stage`).toContain(s.stage); expect(FINDING_FILTERS, `${at} filter`).toContain(s.filter);
              if ('areas' in s) {
                expect(Array.isArray(s.areas) && (s.areas as unknown[]).length > 0, `${at} areas is a non-empty array`).toBe(true);
                for (const a of s.areas ?? []) {
                  text(a, `${at} area`);
                  expect(areaIds.has(a), `${at} area ${a} is a risk area of the fixture bundle`).toBe(true);
                }
              }
              break;
            case 'mitigations':
              keysOf(s, ['kind', 'stage', 'filter'], [], at);
              expect(STAGES, `${at} stage`).toContain(s.stage); expect(MITIGATION_FILTERS, `${at} filter`).toContain(s.filter);
              break;
            case 'accepted_risks':
              keysOf(s, ['kind', 'stage'], [], at); expect(STAGES, `${at} stage`).toContain(s.stage);
              break;
            case 'project':
              keysOf(s, ['kind', 'field'], [], at); text(s.field, `${at} field`);
              break;
            case 'typed':
              keysOf(s, ['kind'], ['structured'], at);
              if ('structured' in s) expect(s.structured, `${at} structured`).toBe('ethics_approval');
              break;
            case 'meta':
              keysOf(s, ['kind', 'item'], [], at); expect(META_ITEMS, `${at} item`).toContain(s.item);
              break;
            case 'mapping':
              keysOf(s, ['kind'], [], at);
              break;
          }
        }
      }
    }
  });

  it('CW-11 FR-DOC-02: project fields are the ten 10.3 names and exist on ProjectMetadata', () => {
    const schema = read('prisma/schema.prisma');
    const model = /model ProjectMetadata \{([\s\S]*?)\n\}/.exec(schema);
    expect(model, 'model ProjectMetadata in prisma/schema.prisma').not.toBeNull();
    const columns = new Set(
      model![1].split('\n').map((l) => l.trim().split(/\s+/)[0]).filter((n) => /^[a-z][A-Za-z0-9]*$/.test(n)),
    );
    const used = new Set<string>();
    for (const t of DOCUMENT_TYPES) {
      for (const s of allSources(readMap(t))) {
        if (s.kind !== 'project') continue;
        expect((PROJECT_FIELDS as readonly string[]).includes(s.field), `${t}: ${s.field}`).toBe(true);
        expect(columns.has(s.field), `ProjectMetadata.${s.field}`).toBe(true);
        used.add(s.field);
      }
    }
    // All ten names are read by some map; none is dropped or renamed.
    expect([...used].sort()).toEqual([...PROJECT_FIELDS].sort());
  });

  it('CW-11 FR-DOC-05: record sources carry no stage field', () => {
    for (const t of DOCUMENT_TYPES) {
      for (const s of allSources(readMap(t))) {
        if (s.kind === 'record') expect(Object.keys(s).sort(), `${t} ${s.questionId}`).toEqual(['kind', 'parts', 'questionId']);
        if (s.kind === 'record_option') expect(Object.keys(s).filter((k) => k !== 'status').sort(), `${t} ${s.questionId}`).toEqual(['kind', 'option', 'questionId']);
      }
    }
    // MC-18 alone asks an option source for the answer's status (the owner, 25 Dec 2026).
    const withStatus = DOCUMENT_TYPES.flatMap((t) => readMap(t).fields.filter((f) => f.sources.some((s) => s.kind === 'record_option' && s.status === true)).map((f) => f.fieldId));
    expect(withStatus).toEqual(['MC-18']);
  });

  it('CW-11: record parts are valid for the question type in the fixture bundle', () => {
    expectRecordSourcesIn(FIXTURE_BANK);
  });

  it('CW-11b: every record source is a question of the release bundle, of a type that fits', () => {
    // The fixture bundle still holds the ids the approved set merges away, so only this case sees a map that reads one.
    expectRecordSourcesIn(RELEASE_BANK);
  });
});

describe('step 0, R5: the map check on the sentences of a findings source', () => {
  const parse = (source: object) => () => parseFieldMap({
    documentType: 'data_card', homeStage: 'pre-processing', templateVersion: TEMPLATE_VERSION,
    fields: [{ fieldId: 'DC-99', label: 'A field', section: 'Section', sources: [source], typedAddition: false }],
  }, loadContent('0.0.1-fixture'));
  const FINDINGS = { kind: 'findings', stage: 'review', filter: 'open' };
  // One valid source of every kind but findings: each parses as it is, so a refusal below is about the added key.
  const OTHERS = [
    { kind: 'record', questionId: 'Q-PP-12', parts: ['reason'] },
    { kind: 'record_option', questionId: 'Q-PP-16',
      option: Object.values((JSON.parse(read(FIXTURE_BANK)) as QuestionBankFile).stages).flatMap((st) => st.modules.flatMap((m) => m.questions)).find((q) => q.id === 'Q-PP-16')?.options?.[0] },
    { kind: 'mitigations', stage: 'review', filter: 'done' }, { kind: 'accepted_risks', stage: 'review' }, { kind: 'project', field: 'country' },
    { kind: 'typed' }, { kind: 'meta', item: 'seals' }, { kind: 'mapping' },
  ];

  it('preface and noneText parse on a findings source that lists findings, together or alone', () => {
    for (const filter of FINDING_FILTERS.filter((f) => f !== 'counts')) {
      expect(parse({ ...FINDINGS, filter, preface: 'A sentence.', noneText: 'No finding.' }), filter).not.toThrow();
    }
    expect(parse({ ...FINDINGS, preface: 'A sentence.' })).not.toThrow();
    expect(parse({ ...FINDINGS, noneText: 'No finding.' })).not.toThrow();
  });

  it('either key on a source of any other kind is refused, naming the field and the key', () => {
    expect([...OTHERS.map((s) => s.kind), 'findings'].sort()).toEqual([...KINDS].sort());
    for (const source of OTHERS) {
      expect(parse(source), source.kind).not.toThrow();
      for (const key of ['preface', 'noneText']) expect(parse({ ...source, [key]: 'A sentence.' }), `${source.kind} ${key}`).toThrow(new RegExp(`DC-99.*${key}`));
    }
  });

  it('either key on a counts source is refused, naming the field and the key', () => {
    expect(parse({ ...FINDINGS, filter: 'counts' })).not.toThrow();
    for (const key of ['preface', 'noneText']) expect(parse({ ...FINDINGS, filter: 'counts', [key]: 'A sentence.' }), key).toThrow(new RegExp(`DC-99.*${key}`));
  });

  it('a value that is not a non-empty string is refused, naming the field and the key', () => {
    for (const key of ['preface', 'noneText']) {
      for (const value of ['', '  ', null, 5, ['A sentence.']]) {
        expect(parse({ ...FINDINGS, [key]: value }), `${key} ${JSON.stringify(value)}`).toThrow(new RegExp(`DC-99.*${key}`));
      }
    }
  });

  it('a misspelt or misplaced key on MC-23 is refused, naming the field and the key; the map as committed parses', () => {
    type Loose = { fieldId: string; sources: Array<Record<string, unknown>> } & Record<string, unknown>;
    const altered = (change: (entry: Loose, source: Record<string, unknown>) => void) => () => {
      const map = structuredClone(readMap('model_card'));
      const entry = map.fields.find((f) => f.fieldId === 'MC-23') as unknown as Loose;
      change(entry, entry.sources[0]);
      return parseFieldMap(map, loadContent('0.0.1-fixture'));
    };
    /** Moves the value of `from` to the key `to` of the same source. */
    const renamed = (from: string, to: string) => altered((_, source) => { source[to] = source[from]; delete source[from]; });
    expect(altered(() => {})).not.toThrow();
    expect(renamed('noneText', 'nonetext')).toThrow('field map MC-23: a findings source has no key "nonetext"');
    expect(renamed('noneText', 'none_text')).toThrow('field map MC-23: a findings source has no key "none_text"');
    expect(renamed('preface', 'prefaces')).toThrow('field map MC-23: a findings source has no key "prefaces"');
    expect(renamed('areas', 'area')).toThrow('field map MC-23: a findings source has no key "area"');
    expect(altered((entry, source) => { entry.noneText = source.noneText; delete source.noneText; })).toThrow('field map MC-23: a field has no key "noneText"');
  });

  it('a key that no type has is refused on a source of every kind and on the field', () => {
    // `constructor` is a name every object inherits, so a check that reads inherited names would let it pass.
    for (const key of ['extra', 'constructor']) {
      for (const source of [...OTHERS, FINDINGS]) {
        expect(parse({ ...source, [key]: 'x' }), `${source.kind} ${key}`).toThrow(`field map DC-99: a ${source.kind} source has no key "${key}"`);
      }
      const entry = { fieldId: 'DC-99', label: 'A field', section: 'Section', sources: [FINDINGS], typedAddition: false, [key]: 'x' };
      expect(() => parseFieldMap({ documentType: 'data_card', homeStage: 'pre-processing', templateVersion: TEMPLATE_VERSION, fields: [entry] }, loadContent('0.0.1-fixture')), key)
        .toThrow(`field map DC-99: a field has no key "${key}"`);
    }
  });
});

describe('CW-11 field maps: transcription of SRS 10.3', () => {
  it('CW-11 FR-DOC-02: field ids and order equal SRS 10.3', () => {
    expect(readMap('data_card').fields.map((f) => f.fieldId)).toEqual([
      'DC-01', 'DC-02', 'DC-03', 'DC-04', 'DC-05', 'DC-06', 'DC-07', 'DC-08', 'DC-09', 'DC-10', 'DC-11', 'DC-12', 'DC-13',
      'DC-14', 'DC-15', 'DC-16', 'DC-35', 'DC-17', 'DC-18', 'DC-19', 'DC-20', 'DC-21', 'DC-22', 'DC-23', 'DC-24', 'DC-25',
      'DC-26', 'DC-27', 'DC-28', 'DC-29', 'DC-30', 'DC-31', 'DC-32', 'DC-33', 'DC-34']);
    expect(readMap('model_card').fields.map((f) => f.fieldId)).toEqual([
      'MC-01', 'MC-02', 'MC-03', 'MC-04', 'MC-05', 'MC-06', 'MC-07', 'MC-08', 'MC-09', 'MC-10', 'MC-11', 'MC-12', 'MC-13',
      'MC-14', 'MC-15', 'MC-16', 'MC-17', 'MC-18', 'MC-19', 'MC-20', 'MC-21', 'MC-22', 'MC-23', 'MC-24', 'MC-25', 'MC-26',
      'MC-27', 'MC-28', 'MC-33', 'MC-29', 'MC-30', 'MC-31', 'MC-32']);
    expect(readMap('mitigation_plan').fields.map((f) => f.fieldId)).toEqual([
      'MP-01', 'MP-02', 'MP-03', 'MP-04', 'MP-06', 'MP-05', 'MP-07', 'MP-08', 'MP-09', 'MP-10']);
  });

  it('CW-11 FR-DOC-02: sections in 10.3 order', () => {
    expect(distinctInOrder(readMap('data_card').fields.map((f) => f.section))).toEqual(['Motivation', 'Composition',
      'Collection process', 'Preprocessing and labelling', 'Uses and restrictions', 'Distribution and maintenance', 'Stage record and seal']);
    expect(distinctInOrder(readMap('model_card').fields.map((f) => f.section))).toEqual(['Model details', 'Intended use',
      'Training and evaluation data', 'Performance', 'Ethical considerations', 'Limitations and recommendations',
      'Environmental impact', 'Stage record and seal']);
    expect(distinctInOrder(readMap('mitigation_plan').fields.map((f) => f.section))).toEqual(['Scope',
      'Open findings and accepted risks', 'Findings closed by a mitigation or a changed decision',
      'Questions left unanswered or recorded as not applicable', 'Notes and stage seal']);
  });

  it('CW-11 FR-DOC-02: each field sits in the section 10.3 gives it', () => {
    // The order test above cannot see one field moved into the section next to its own; this one can.
    expect(fieldsBySection(readMap('data_card'))).toEqual([
      ['Motivation', ids('DC', 1, 3)], ['Composition', ids('DC', 4, 10)],
      ['Collection process', [...ids('DC', 11, 16), 'DC-35']], ['Preprocessing and labelling', ids('DC', 17, 20)],
      ['Uses and restrictions', ids('DC', 21, 23)], ['Distribution and maintenance', ids('DC', 24, 30)],
      ['Stage record and seal', ids('DC', 31, 34)]]);
    expect(fieldsBySection(readMap('model_card'))).toEqual([
      ['Model details', ids('MC', 1, 8)], ['Intended use', ids('MC', 9, 11)], ['Training and evaluation data', ids('MC', 12, 17)],
      ['Performance', ids('MC', 18, 20)], ['Ethical considerations', ids('MC', 21, 25)],
      ['Limitations and recommendations', ids('MC', 26, 28)], ['Environmental impact', ['MC-33']],
      ['Stage record and seal', ids('MC', 29, 32)]]);
    expect(fieldsBySection(readMap('mitigation_plan'))).toEqual([
      ['Scope', ids('MP', 1, 2)], ['Open findings and accepted risks', ['MP-03', 'MP-04', 'MP-06']],
      ['Findings closed by a mitigation or a changed decision', ['MP-05']], ['Questions left unanswered or recorded as not applicable', ids('MP', 7, 8)],
      ['Notes and stage seal', ids('MP', 9, 10)]]);
  });

  it('CW-11b FR-DOC-02: kind counts of the final maps, re-derived from the approved set (SRS 10.3.7, line 4285)', () => {
    // SRS 10.3.7 gives data card 35/15/0/6/2/12 for v0.5.0; the DC-31 re-point to typed only moves one field from record to typed only.
    expect(countKinds(readMap('data_card'))).toEqual({ total: 35, record: 14, findings: 0, project: 6, meta: 2, typedOnly: 13 });
    // MC-24 keeps finished mitigations only (the owner, 25 Dec 2026), so one model card field moves from record to findings.
    expect(countKinds(readMap('model_card'))).toEqual({ total: 33, record: 18, findings: 3, project: 2, meta: 2, typedOnly: 8 });
    expect(countKinds(readMap('mitigation_plan'))).toEqual({ total: 10, record: 0, findings: 5, project: 0, meta: 4, typedOnly: 1 });
  });

  it('CW-11 FR-DOC-02: the fields that allow a typed addition are those 10.3 marks', () => {
    const marked = (t: DocumentType): string[] => readMap(t).fields.filter((f) => f.typedAddition).map((f) => f.fieldId);
    expect(marked('data_card')).toEqual(['DC-03', 'DC-04', 'DC-06', 'DC-09', 'DC-14', 'DC-23', 'DC-29']);
    expect(marked('model_card')).toEqual(['MC-03', 'MC-27']);
    expect(marked('mitigation_plan')).toEqual([]);
  });

  it('CW-11 FR-PUB-01: no field label or section matches the claims pattern, except the allowed labels', () => {
    for (const t of DOCUMENT_TYPES) {
      for (const f of readMap(t).fields) {
        const allowed = CLAIM_LABELS_ALLOWED.some((a) => a.documentType === t && a.fieldId === f.fieldId && a.label === f.label);
        if (!allowed) expect(claimMatches(f.label), `${t} ${f.fieldId}: ${f.label}`).toEqual([]);
        expect(claimMatches(f.section), `${t} ${f.fieldId} section: ${f.section}`).toEqual([]);
      }
    }
  });

  it('CW-11 FR-PUB-01: each allowed label is in its map word for word and does match the pattern', () => {
    // An entry that no longer matches its field, or no longer needs allowing, fails here instead of allowing nothing.
    for (const a of CLAIM_LABELS_ALLOWED) {
      expect(readMap(a.documentType).fields.find((f) => f.fieldId === a.fieldId)?.label, `${a.fieldId}`).toBe(a.label);
      expect(isClaim(a.label), `${a.fieldId} still needs allowing`).toBe(true);
      expect(a.reason.length, `${a.fieldId} reason`).toBeGreaterThan(0);
    }
  });

  it('CW-11: the baseline holds the seven ruled label strips, and the 0.5.0 baseline files are unchanged', () => {
    for (const r of RULED_LABELS.filter((x) => x.in === 'baseline')) {
      expect(readBaseline(r.documentType).fields.find((f) => f.fieldId === r.fieldId)?.label, r.fieldId).toBe(r.label);
    }
    for (const t of DOCUMENT_TYPES) {
      expect(createHash('sha256').update(readFileSync(join(process.cwd(), baselinePath(t)))).digest('hex'), t).toBe(BASELINE_SHA256[t]);
    }
  });
});

describe('CW-11b field maps: the approved re-point list', () => {
  const repoints = JSON.parse(read(REPOINTS)) as FieldRepoint[];

  it('CW-11b FR-DOC-02: final maps equal the baseline with the approved re-points and the ruled labels, and nothing else', () => {
    for (const t of DOCUMENT_TYPES) {
      expect(readMap(t), t).toEqual(applySectionAndSourceRulings(
        applyTextRulings(applyLabelRulings(applyRepoints(readBaseline(t), repoints.filter((r) => r.documentType === t)), t), t), t));
    }
  });

  it.skipIf(!existsSync(join(process.cwd(), PROPOSAL)))('CW-11b: the re-point list equals the repoints of the approved proposal', () => {
    // Runs only when the proposal file exists; before that the copy was checked against bf3cb90d by hand.
    expect(repoints).toEqual((JSON.parse(read(PROPOSAL)) as { repoints: FieldRepoint[] }).repoints);
  });

  it('CW-11b: no re-point names a field or a from-question the baseline lacks', () => {
    expect(repoints.length, 'the approved list is empty').toBeGreaterThan(0);
    for (const r of repoints) {
      expect(DOCUMENT_TYPES, `${r.fieldId} documentType`).toContain(r.documentType);
      const field = readBaseline(r.documentType).fields.find((f) => f.fieldId === r.fieldId);
      expect(field, `${r.documentType} ${r.fieldId} is in the baseline`).toBeDefined();
      expect(field!.sources.some((s) => namesQuestion(s, r.from)), `${r.fieldId} reads ${r.from} in the baseline`).toBe(true);
    }
  });

  it('CW-11b: no field reads one question through two record sources', () => {
    for (const t of DOCUMENT_TYPES) {
      for (const f of readMap(t).fields) {
        const qs = f.sources.flatMap((s) => (s.kind === 'record' ? [s.questionId] : []));
        expect(new Set(qs).size, `${t} ${f.fieldId}: ${qs.join(', ')}`).toBe(qs.length);
      }
    }
  });
});

describe('an option a document prints is never a renamed one', () => {
  // A document prints an option from the version its answer was given under, by the one name the map holds.
  const printed = DOCUMENT_TYPES.flatMap((type) => (JSON.parse(readFileSync(join('data', 'fieldmaps', `${type}.json`), 'utf8')) as FieldMap).fields
    .flatMap((f) => f.sources).flatMap((x) => (x.kind === 'record_option' ? [{ questionId: x.questionId, option: x.option }] : [])));
  const versions = (JSON.parse(readFileSync(join('data', 'content', 'index.json'), 'utf8')) as { versions: string[] }).versions;
  const questions = (v: string) => Object.values((JSON.parse(readFileSync(join('data', 'content', v, 'questionBank.json'), 'utf8')) as QuestionBankFile).stages)
    .flatMap((st) => st.modules.flatMap((m) => m.questions));
  const renamed = (qs: ReadonlyArray<{ id: string; optionsBefore?: Readonly<Record<string, readonly string[]>> }>) =>
    printed.filter((x) => Object.entries(qs.find((q) => q.id === x.questionId)?.optionsBefore ?? {}).some(([now, before]) => now === x.option || before.includes(x.option)));

  it('in no listed content version', () => {
    expect(printed.length).toBeGreaterThan(0);
    for (const v of versions) expect(renamed(questions(v)), v).toEqual([]);
    const { questionId, option } = printed[0];
    expect(renamed([{ id: questionId, optionsBefore: { 'Another name': [option] } }])).toEqual([printed[0]]);
    expect(renamed([{ id: questionId, optionsBefore: { [option]: ['An older name'] } }])).toEqual([printed[0]]);
  });
});
