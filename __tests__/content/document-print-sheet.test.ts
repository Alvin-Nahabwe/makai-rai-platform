import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { claimMatches } from '@/lib/claims/pattern';
import { buildLoadedContent } from '@/lib/content/loader';
import { signOffHash, signOffPayload, type SignOffPayload } from '@/lib/content/signoffs';
import { withFieldMaps } from '@/lib/documents/fieldMaps';
import { resolveFields, type DocumentSnapshot, type SnapshotStage } from '@/lib/documents/resolve';
import type { CoverageFieldSource } from '@/scripts/content/coverage';
import { describeSource, renderTextTables, sourceWords } from '@/scripts/content/render-tables';
import type { AnswerPart, LoadedContent, LoadedQuestion, QuestionBankFile } from '@/types/content';
import type { FieldMap, FieldSource } from '@/types/documents';
import { DOCUMENT_TYPES, STAGES, type DocumentType } from '@/types/record';

// The test setup points the loader at the fixtures; a document made from a seal of 5.4.0 loads the version itself.
vi.mock('@/lib/content/loader', async (original) => {
  const real = await original<typeof import('@/lib/content/loader')>();
  return { ...real, loadContent: (v: string) => real.buildLoadedContent(v, (f) => readFileSync(join('data', 'content', v, f))) };
});

/** The field maps that a content version has of its own (FR-DOC-01), and the sheets a person signs for it. */
const VERSION = '5.4.0';
const SHEETS = join('docs', 'content', 'findings-5.4.0');
const own = (t: DocumentType, v = VERSION): Buffer => readFileSync(join('data', 'content', v, 'fieldmaps', `${t}.json`));
const mapOf = (t: DocumentType, v = VERSION): FieldMap => JSON.parse(own(t, v).toString('utf8')) as FieldMap;
const frozen = (t: DocumentType): FieldMap => JSON.parse(readFileSync(join('data', 'fieldmaps', `${t}.json`), 'utf8')) as FieldMap;
/** The committed content itself: the test setup points `loadContent` at the fixtures. */
const content: LoadedContent = withFieldMaps(buildLoadedContent(VERSION, (f) => readFileSync(join('data', 'content', VERSION, f))), (t) => own(t));
const withOwnMaps = readdirSync(join('data', 'content'), { withFileTypes: true }).filter((d) => d.isDirectory() && readdirSync(join('data', 'content', d.name)).includes('fieldmaps')).map((d) => d.name);

/** What a field reads, in the short words of the question set's sheet. */
const words = (f: { sources: readonly FieldSource[] }): string => f.sources.map((x) => describeSource(x as CoverageFieldSource)).join('; ');
/** Every place where two sets of maps are not the same: the field, and what changed in it. */
function differences(a: (t: DocumentType) => FieldMap, b: (t: DocumentType) => FieldMap): string[] {
  return DOCUMENT_TYPES.flatMap((t) => {
    const [x, y] = [a(t), b(t)];
    const out: string[] = [];
    for (const k of ['documentType', 'homeStage', 'templateVersion'] as const) if (x[k] !== y[k]) out.push(`${t} ${k}: ${x[k]} -> ${y[k]}`);
    if (x.fields.map((f) => f.fieldId).filter((id) => y.fields.some((g) => g.fieldId === id)).join() !== y.fields.map((f) => f.fieldId).filter((id) => x.fields.some((g) => g.fieldId === id)).join()) out.push(`${t}: another order`);
    for (const f of x.fields) {
      const g = y.fields.find((e) => e.fieldId === f.fieldId);
      if (g === undefined) { out.push(`${f.fieldId}: gone`); continue; }
      for (const k of ['label', 'section', 'typedAddition', 'sources'] as const) if (JSON.stringify(f[k]) !== JSON.stringify(g[k])) out.push(`${f.fieldId} ${k}: ${k === 'sources' ? `${words(f)} -> ${words(g)}` : `${f[k]} -> ${g[k]}`}`);
    }
    return [...out, ...y.fields.filter((g) => !x.fields.some((f) => f.fieldId === g.fieldId)).map((g) => `${g.fieldId}: new, ${g.label}: ${words(g)}`)];
  });
}

/** What the layouts of 5.4.0 changed. */
const CHANGED: string[] = [
  'data_card templateVersion: 5.1.0 -> 5.4.0',
  'DC-02 sources: typed; project: institution; project: department -> typed; project: institution, called "The project\'s institution"; project: department, called "The project\'s department"',
  'DC-04 label: What do the instances represent? -> What does one record in the dataset stand for?',
  'DC-04 typedAddition: true -> false',
  'DC-04 sources: project: datasetDescription -> typed',
  'DC-05 label: Total instance count -> How many records does the dataset hold?',
  'DC-05 sources: typed; project: datasetSize -> typed; project: datasetSize, called "Size on the project form"',
  'DC-07 label: Is this a sample or complete collection? How was the sample chosen? -> Is this a sample or a full collection, how was it gathered, and who could be left out?',
  "DC-09 sources: Q-PP-16 option 'Missing data analysis' -> Q-PP-16 status, reason, options, evidence",
  'DC-11 sources: Q-PP-08 reason, evidence -> typed; Q-PP-08 reason, evidence',
  'DC-35 sources: Q-PP-GATE-SENSITIVE scope; project: processesPersonalData; Q-PP-14 status, reason -> Q-PP-GATE-SENSITIVE scope; project: processesPersonalData, called "The system uses personal data"; Q-PP-14 status, reason',
  'DC-17 sources: typed; Q-PP-14 status, reason; Q-PP-16 options -> typed',
  'DC-19 label: How were labels assigned? By whom? -> How were labels assigned and by whom, and how were they checked?',
  'DC-19 sources: Q-PP-12 reason -> Q-PP-12 status, reason, evidence',
  'DC-20 label: What quality checks were applied to labels? Which bias types does the team report assessing? -> What did experts say about the quality and relevance of the data?',
  "DC-20 sources: Q-PP-12 status, evidence; Q-PP-23 status, reason, evidence; Q-PP-17 option 'Labeling bias' -> Q-PP-23 status, reason, evidence",
  'DC-23 sources: Q-PP-09 status, reason; Q-PP-19 status, reason; Q-PP-22 status, reason; Q-PP-17 options; findings (pre-processing, all, PP-02, PP-03, PP-04, PP-05, PP-07) -> Q-PP-09 status, reason; Q-PP-19 status, reason; Q-PP-22 status, reason; Q-PP-17 status, reason, options, evidence',
  'DC-29 typedAddition: true -> false',
  "DC-29 sources: Q-PP-21 reason; Q-PP-16 option 'Data lineage/provenance tracking' -> typed; Q-PP-21 reason",
  'DC-32 label: Decisions above were made by -> Named by the team as deciding the answers above',
  'DC-34 label: Next review date -> When will this dataset and its card be reviewed next?',
  'DC-36: new, What is open in the pre-processing stage, and what the team decided: open questions and decisions (pre-processing, card)',
  'DC-37: new, Risks accepted on findings of the pre-processing stage: open questions and decisions (pre-processing, accepted)',
  'DC-38: new, Mitigations marked done on findings of the pre-processing stage: mitigations (pre-processing, done)',
  'model_card templateVersion: 5.1.0 -> 5.4.0',
  'MC-05 label: Framework -> Software framework',
  'MC-07 label: Date -> Date the model was developed',
  'MC-10 sources: Q-PP-03 status, reason; project: deploymentSector -> Q-PP-03 status, reason; project: targetPopulation, called "Who the system is for"; project: deploymentSector, called "Sector"',
  'MC-13 sources: typed; project: datasetSize -> typed; project: datasetSize, called "Size on the project form"',
  'MC-15 sources: Q-PP-09 status, reason; project: country -> typed; Q-PP-09 status, reason; project: country, called "The project\'s country"',
  "MC-22 label: Potential consequences of model errors -> Do the model's errors harm some groups more than others?",
  'MC-23 sources: findings (in-processing, open_and_closed, IP-01, IP-02, IP-04) -> results of Q-IP-04, Q-IP-06, Q-IP-15, Q-IP-19',
  'MC-25 sources: accepted risks (in-processing) -> open questions and decisions (in-processing, accepted)',
  'MC-27 label: Deployment recommendations -> What people were told about use and limits, and recommendations for use',
  'MC-28 label: Monitoring requirements and retraining triggers -> How the model is monitored in use, and what triggers retraining',
  'MC-30 label: Decisions above were made by -> Named by the team as deciding the answers above',
  'MC-32 label: Next review date -> When will this model and its card be reviewed next?',
  'MC-35: new, Is it written down how to train the model again?: Q-IP-10 status',
  'MC-36: new, Is it written down how someone else can run the system?: Q-PO-10 status',
  'MC-34: new, What is open about how this model was built and tested, and what the team decided: open questions and decisions (in-processing, card)',
  'mitigation_plan templateVersion: 5.1.0 -> 5.4.0',
  'MP-01 sources: meta: review -> meta: review; open questions and decisions (review, facts)',
  'MP-02 label: Number of findings and mitigations -> In numbers',
  'MP-02 sources: findings (review, counts); mitigations (review, counts) -> open questions and decisions (review, numbers); mitigations (review, counts)',
  'MP-03 section: Open findings and accepted risks -> What is open',
  'MP-03 sources: findings (review, open); mitigations (review, current) -> open questions and decisions (review, open)',
  'MP-04: gone',
  'MP-06 section: Open findings and accepted risks -> What the team decided',
  'MP-06 sources: accepted risks (review) -> open questions and decisions (review, accepted)',
  'MP-05 label: What the team recorded about each closed finding -> Closed findings',
  'MP-05 section: Findings closed by a mitigation or a changed decision -> Not due yet, closed or not applicable',
  'MP-05 sources: findings (review, closed_by_mitigation); mitigations (review, done) -> open questions and decisions (review, closed)',
  'MP-07 label: Questions of this stage with no decision -> Other questions of this stage with no answer',
  'MP-07 section: Questions left unanswered or recorded as not applicable -> Not due yet, closed or not applicable',
  'MP-07 sources: meta: no_decision -> open questions and decisions (review, unanswered)',
  'MP-08 section: Questions left unanswered or recorded as not applicable -> Not due yet, closed or not applicable',
  'MP-08 sources: meta: not_applicable -> open questions and decisions (review, not_applicable)',
  'MP-14: new, Questions that should be answered by now: open questions and decisions (review, due)',
  'MP-12: new, Exceptions and waivers: open questions and decisions (review, exceptions)',
  'MP-16: new, Checks that the team decided not to make: open questions and decisions (review, not_examining)',
  'MP-13: new, What cannot be found out any more: open questions and decisions (review, limits)',
  'MP-15: new, To confirm: open questions and decisions (review, to_confirm)',
  'MP-11: new, Answered, but not due yet: open questions and decisions (review, later)',
];

describe('the maps of a version from 5.4.0 on', () => {
  it('differ from the shared ones only where this list says so', () => {
    expect(withOwnMaps).toEqual([VERSION]);
    expect(differences(frozen, mapOf)).toEqual(CHANGED);
    // The list is worth nothing if a change does not reach it.
    const changed = (t: DocumentType): FieldMap => { const m = mapOf(t); if (t === 'data_card') m.fields = m.fields.filter((f) => f.fieldId !== 'DC-16'); return m; };
    expect(differences(frozen, changed).filter((d) => !CHANGED.includes(d))).toEqual(['DC-16: gone']);
  });

  it.each(withOwnMaps)('%s keeps the rules of every map', (v) => {
    const printed: Array<{ questionId: string; option: string }> = [];
    for (const t of DOCUMENT_TYPES) for (const f of mapOf(t, v).fields) {
      const at = `${t} ${f.fieldId}`;
      const shared = frozen(t).fields.find((g) => g.fieldId === f.fieldId);
      // FR-PUB-01. A label or section that the shared map already has was judged there.
      if (shared?.label !== f.label) expect(claimMatches(f.label), `${at}: ${f.label}`).toEqual([]);
      if (shared?.section !== f.section) expect(claimMatches(f.section), `${at}: ${f.section}`).toEqual([]);
      const records = f.sources.flatMap((s) => (s.kind === 'record' ? [s.questionId] : []));
      expect(new Set(records).size, `${at} reads one question through two sources`).toBe(records.length);
      expect(f.sources.length, `${at} has a source`).toBeGreaterThan(0);
      for (const s of f.sources) if (s.kind === 'record_option') printed.push(s);
    }
    // A document prints an option from the version its answer was given under, by the one name the map holds.
    const { versions } = JSON.parse(readFileSync(join('data', 'content', 'index.json'), 'utf8')) as { versions: string[] };
    for (const w of versions) {
      const bank = JSON.parse(readFileSync(join('data', 'content', w, 'questionBank.json'), 'utf8')) as QuestionBankFile;
      const questions = Object.values(bank.stages).flatMap((s) => s.modules.flatMap((m) => m.questions));
      for (const p of printed) {
        const before = questions.find((q) => q.id === p.questionId)?.optionsBefore ?? {};
        expect(Object.entries(before).some(([now, old]) => now === p.option || old.includes(p.option)), `${w}: ${p.option} of ${p.questionId}`).toBe(false);
      }
    }
  });
});

/** Every box of a question filled in, as an answer stores it. */
function parts(q: LoadedQuestion): { partCodes: Record<string, string> | null; partTexts: string | null } {
  const asked = (q.answerParts ?? []).filter((p) => p.id !== 'missing');
  if (asked.length === 0) return { partCodes: null, partTexts: null };
  const of = (type: string, value: (p: AnswerPart) => string): Record<string, string> => Object.fromEntries(asked.filter((p) => p.type === type).map((p) => [p.id, value(p)]));
  return { partCodes: of('choice', (p) => p.choices![0].code), partTexts: JSON.stringify(of('text', (p) => (p.id === 'groups' ? `groups of ${q.id}\t20\t0.8` : `${p.id} of ${q.id}`))) };
}
/** A field that shows the open questions of a stage reads a seal's list of them, which this record has none of; `document-plan` and `document-cards` test those. */
const withoutLists = (m: FieldMap): FieldMap => ({ ...m, fields: m.fields.filter((f) => !f.sources.some((x) => x.kind === 'stage')) });

/** A sealed record in which every question is answered, the way the documents read one. */
function everything(t: DocumentType): DocumentSnapshot {
  const user = { userId: 'u', name: 'Amina N.', formerMember: false };
  const stages = Object.fromEntries(STAGES.map((stage, i) => [stage, {
    stage, preparedFor: null, manifest: { content: { semver: VERSION }, format: 'makrai.seal/2', decisions: [] }, lines: [], findings: [], derived: new Map(),
    decisions: new Map([...content.questions.values()].filter((q) => q.stage === stage).map((q) => [q.id, {
      row: { id: `dv-${q.id}`, stage, questionId: q.id, contentVersionId: 'cv', versionNumber: 1, status: q.type === 'gate' ? null : 'done', scopeAnswer: q.type === 'gate' ? 'yes' : null, optionsInPlace: [], reasonCode: null,
        reason: `REASON ${q.id}`, ...parts(q), declaredOn: null, declaredPrecision: null, receivedAt: new Date('2027-01-04T09:00:00.000Z'), evidenceIds: [] },
      content: { contentVersionId: 'cv', semver: VERSION, contentHash: 'h' }, enteredBy: user, decidedBy: { kind: 'member', user }, evidence: [], reasonErased: null, partTextsErased: null,
    }])),
    seal: { kind: 'sealed', sealId: `s-${stage}`, sealNumber: i + 1, reviewId: 'r', reviewName: 'R', fingerprint: 'ab'.repeat(32), sealedAt: '2027-01-05T09:00:00.000Z', sealedBy: user, sealedByRole: 'owner', enteredByPeople: 1 },
  }])) as unknown as Record<string, SnapshotStage>;
  const chosen = t === 'data_card' ? 'pre-processing' : 'in-processing';
  return { provenance: { kind: 'sealed' }, documentType: t, reviewStage: chosen, chosen: stages[chosen], stages, contents: new Map([['cv', content]]), project: { name: 'P', description: null, metadata: {} }, organisationName: 'O', today: '2027-01-06',
    erasures: { evidence: new Map(), findings: new Map(), mitigation_versions: new Map(), accepted_risks: new Map(), stage_reviews: new Map() } } as unknown as DocumentSnapshot;
}

describe('"What each document prints", the sheet that is signed', () => {
  const answers = (s: FieldSource): s is Extract<FieldSource, { kind: 'record' | 'record_option' }> => s.kind === 'record' || s.kind === 'record_option';
  const rows = DOCUMENT_TYPES.flatMap((t) => mapOf(t).fields.map((f) => ({ t, f }))).filter(({ f }) => f.sources.some(answers));

  it('says of every field that reads an answer what the document prints for it', () => {
    expect(rows).toHaveLength(33);
    for (const t of DOCUMENT_TYPES) {
      const map = mapOf(t);
      const printed = resolveFields(withoutLists(map), everything(t), {}).fields;
      for (const f of map.fields.filter((x) => x.sources.some(answers))) {
        const text = printed.find((p) => p.fieldId === f.fieldId)!.text!;
        for (const s of f.sources.filter(answers)) {
          const says = sourceWords(s, f, map, content);
          const stem = content.questions.get(s.questionId)!.text;
          const at = `${f.fieldId}, ${s.questionId}: "${says}"`;
          expect(says, at).toContain(stem);
          const see = /^only "(See [A-Z]{2}-\d\d)"/.exec(says)?.[1];
          if (see !== undefined) { expect(text.split('\n'), at).toContain(see); expect(text, at).not.toContain(stem); continue; }
          // The answer's own lines: from its question to the next question of the field, or the end.
          const from = text.indexOf(stem);
          expect(from, at).toBeGreaterThanOrEqual(0);
          const next = f.sources.filter(answers).map((o) => text.indexOf(content.questions.get(o.questionId)!.text, from + stem.length)).filter((i) => i > 0);
          const block = text.slice(from, next.length === 0 ? undefined : Math.min(...next));
          const whole = says.startsWith('the whole answer');
          const q = content.questions.get(s.questionId)!;
          for (const [line, word] of [[/^Status: /m, 'status'], [/^Reason: /m, 'reason'], [/: (Ticked|Not ticked)$/m, 'tick']] as const) {
            const expected = whole ? (word === 'tick' ? q.type === 'checklist' : q.type !== 'gate' || word === 'reason') : says.replace(stem, '').includes(word);
            expect(line.test(block), `${at}: ${word}`).toBe(expected);
          }
          expect(block, at).toMatch(/^Evidence: /m);
        }
      }
    }
  });

  it('prints every box of each question that a document reads, once, and only in documents that read it', () => {
    const seen = new Set<string>();
    for (const t of DOCUMENT_TYPES) {
      const whole = withoutLists(mapOf(t));
      const results = whole.fields.filter((f) => f.sources.some((x) => x.kind === 'results'));
      const map = { ...whole, fields: whole.fields.filter((f) => !results.includes(f)) };
      const text = resolveFields(map, everything(t), {}).fields.map((f) => f.text ?? '').join('\n');
      const read = new Set(map.fields.flatMap((f) => f.sources.flatMap((x) => (x.kind === 'record' || x.kind === 'record_option' ? [x.questionId] : []))));
      for (const q of content.questions.values()) for (const p of q.answerParts ?? []) if (p.id !== 'missing') {
        const line = p.type === 'choice' ? `${p.readingLabel}: ${p.choices![0].sentence}` : `${p.id} of ${q.id}${p.id === 'groups' ? ' (20 cases): 0.8' : ''}`;
        if (p.type === 'text' || p.id === 'result') {
          expect(text.split(line).length - 1, `${t}, ${q.id}, ${p.id}`).toBe(read.has(q.id) ? 1 : 0);
          if (read.has(q.id)) seen.add(`${q.id} ${p.id}`);
        }
      }
    }
    // The one list of results names four of them again, each with the field that holds the rest.
    const list = resolveFields(withoutLists(mapOf('model_card')), everything('model_card'), {}).fields.find((f) => f.fieldId === 'MC-23')!.text!;
    expect(list.match(/See MC-\d\d|is in MC-\d\d/g)).toHaveLength(4);
    // The 13 checks that no document prints ask for a result alone.
    const unread = [...content.questions.values()].filter((q) => q.answerParts?.some((p) => p.id === 'result') && !seen.has(`${q.id} result`));
    expect(unread).toHaveLength(13);
    for (const q of unread) expect(q.answerParts!.map((p) => p.id), q.id).toEqual(['result', 'missing']);
  });

  it('is in words: no name that only the code uses', () => {
    // The last column is the signed value itself, as the software holds it.
    const sheet = renderTextTables(content, VERSION)['other-content']!.split('## What each document prints')[1].split('\n').map((l) => l.split(' | ').slice(0, -1).join(' | ')).join('\n');
    for (const code of ['fundingSource', 'open_and_closed', 'closed_by_mitigation', 'aiSystemType', 'record_option', '(scope)', 'no_decision', 'ethics_approval']) expect(sheet, code).not.toContain(code);
    expect(sheet).toContain('what is open in the whole stage and what the team decided');
  });
});

describe('the sheets in the repository', () => {
  it('are what the content gives today', () => {
    const now = renderTextTables(content, VERSION);
    expect(readdirSync(join(SHEETS, 'texts')).sort()).toEqual(Object.keys(now).map((n) => `${n}.md`).sort());
    // Made again with: npx tsx scripts/content/render-tables.ts texts 5.4.0 docs/content/findings-5.4.0/texts
    for (const [name, text] of Object.entries(now)) expect(readFileSync(join(SHEETS, 'texts', `${name}.md`), 'utf8') === text, `${name}.md is out of date`).toBe(true);
  });

  it('and the sheets for the sitting name the hashes of today', () => {
    const files = readdirSync(SHEETS).filter((f) => /^SITTING-.*\.md$/.test(f));
    const named = files.flatMap((f) => [...readFileSync(join(SHEETS, f), 'utf8').matchAll(/^\| `([a-z:-]+)` \| `([0-9a-f]{64})` \|/gm)].map((m) => ({ f, batch: m[1], hash: m[2] })));
    expect(named.length).toBeGreaterThanOrEqual(files.length);
    for (const { f, batch, hash } of named) {
      if (batch.startsWith('question-set:')) continue;   // from the proposal, checked with it
      expect(hash, `${f}: ${batch}`).toBe(signOffHash(signOffPayload(content, batch as SignOffPayload['batch'])));
    }
  });
});
