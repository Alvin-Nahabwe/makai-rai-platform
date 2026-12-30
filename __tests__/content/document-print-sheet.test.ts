import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { claimMatches } from '@/lib/claims/pattern';
import { buildLoadedContent } from '@/lib/content/loader';
import { signOffHash, signOffPayload, type SignOffPayload } from '@/lib/content/signoffs';
import { withFieldMaps } from '@/lib/documents/fieldMaps';
import { resolveFields, type DocumentSnapshot, type SnapshotStage } from '@/lib/documents/resolve';
import { renderTextTables, sourceWords } from '@/scripts/content/render-tables';
import type { LoadedContent, QuestionBankFile } from '@/types/content';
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
      for (const k of ['label', 'section', 'typedAddition', 'sources'] as const) if (JSON.stringify(f[k]) !== JSON.stringify(g[k])) out.push(`${f.fieldId} ${k}: ${JSON.stringify(f[k])} -> ${JSON.stringify(g[k])}`);
    }
    return [...out, ...y.fields.filter((g) => !x.fields.some((f) => f.fieldId === g.fieldId)).map((g) => `${g.fieldId}: new`)];
  });
}

describe('the maps of a version from 5.4.0 on', () => {
  it('differ from the shared ones only where this list says so', () => {
    expect(withOwnMaps).toEqual([VERSION]);
    expect(differences(frozen, mapOf)).toEqual([]);
    // The list is worth nothing if a change does not reach it.
    const changed = (t: DocumentType): FieldMap => { const m = mapOf(t); if (t === 'data_card') m.fields = m.fields.filter((f) => f.fieldId !== 'DC-16'); return m; };
    expect(differences(frozen, changed)).toEqual(['DC-16: gone']);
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

/** A sealed record in which every question is answered, the way the documents read one. */
function everything(t: DocumentType): DocumentSnapshot {
  const user = { userId: 'u', name: 'Amina N.', formerMember: false };
  const stages = Object.fromEntries(STAGES.map((stage, i) => [stage, {
    stage, preparedFor: null, manifest: { content: { semver: VERSION }, format: 'makrai.seal/2', decisions: [] }, lines: [], findings: [], derived: new Map(),
    decisions: new Map([...content.questions.values()].filter((q) => q.stage === stage).map((q) => [q.id, {
      row: { id: `dv-${q.id}`, stage, questionId: q.id, contentVersionId: 'cv', versionNumber: 1, status: q.type === 'gate' ? null : 'done', scopeAnswer: q.type === 'gate' ? 'yes' : null, optionsInPlace: [], reasonCode: null,
        reason: `REASON ${q.id}`, partCodes: null, partTexts: null, declaredOn: null, declaredPrecision: null, evidenceIds: [] },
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
    expect(rows).toHaveLength(32);
    for (const t of DOCUMENT_TYPES) {
      const map = mapOf(t);
      const printed = resolveFields(map, everything(t), {}).fields;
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

  it('is in words: no name that only the code uses', () => {
    // The last column is the signed value itself, as the software holds it.
    const sheet = renderTextTables(content, VERSION)['other-content']!.split('## What each document prints')[1].split('\n').map((l) => l.split(' | ').slice(0, -1).join(' | ')).join('\n');
    for (const code of ['fundingSource', 'open_and_closed', 'closed_by_mitigation', 'aiSystemType', 'record_option', '(scope)', 'no_decision', 'ethics_approval']) expect(sheet, code).not.toContain(code);
    expect(sheet).toContain('the controls that the framework suggests for each open finding');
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
