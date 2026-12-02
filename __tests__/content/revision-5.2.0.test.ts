/**
 * Content 5.2.0 (per-question wording) is 5.1.0 plus the changes in `docs/content/question-set-5.2.0/changes.json`, with
 * `meta.version` 5.2.0. The owner signed all seven batches (`data/content/5.2.0/signoffs.json`, 25 Nov 2026); it ran until
 * 5.2.1 was signed and switched on (28 Nov 2026); 5.2.1 ran until 5.3.0 was signed and switched on (1 Dec 2026).
 *
 * `changes.json` is the single source, in the row format of 5.1.0's: `{ row, id, file, field, from, to, decision, final }`.
 * A field may be a path inside the holder (`answerLabels.done`); `from` is the 5.1.0 value, or null where 5.1.0 has none;
 * `to`/`final` null removes the field (the reason prompt of a question that gets answer prompts).
 *
 * The three stages are drafted one at a time. List a stage in DRAFTED_STAGES when its content lands; the checks that need
 * wording run for the listed stages, and the whole-version checks run once all three are listed. No failing test is committed:
 * with the list empty only the two checks that hold for any 5.2.0 (equals 5.1.0 plus the rows; no mapping change) and the
 * completeness check run.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { buildLoadedContent } from '@/lib/content/loader';
import { sentenceCount, validateContentVersion } from '@/lib/content/validate';
import { practiceChanged } from '@/lib/question/answerWords';
import { rewordedQuestionIds } from '@/lib/question/reworded';
import type { DecisionVersionView } from '@/types/api';
import { STAGES, type Stage } from '@/types/record';
import { compareWithBase, loadContentFrom } from '../../scripts/content/question-words.mjs';

import { withApprovedCopy } from './helpers/draft-proposal';

const OLD = 'data/content/5.1.0';
const OLDER = 'data/content/5.0.0';
const NEW = 'data/content/5.2.0';
const CHANGES_FILE = 'docs/content/question-set-5.2.0/changes.json';
const PROPOSAL_FILE = 'docs/content/question-set-5.2.0/proposal.json';
const FILES = ['assessmentAreas.json', 'projectConfig.json', 'questionBank.json', 'reasonCodes.json', 'documentHelp.json'] as const;
type FileName = (typeof FILES)[number];
const KEYS = ['done', 'partly', 'not_yet', 'not_applicable'] as const;
const GATE = 'Q-PP-GATE-SENSITIVE';

/** The stages whose 5.2.0 content is drafted. The stage dispatches add to it. */
const DRAFTED_STAGES: readonly Stage[] = ['pre-processing', 'in-processing', 'post-processing'];

interface Change { row: string; id: string; file: FileName; field: string; from: unknown; to: unknown; decision: 'pending' | 'accept' | 'edit' | 'decline'; final: unknown }
type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any -- walks arbitrary content JSON

const read = (dir: string, f: string): Json => JSON.parse(readFileSync(`${dir}/${f}`, 'utf8'));
const readBundle = (dir: string): Record<FileName, Json> => Object.fromEntries(FILES.map((f) => [f, read(dir, f)])) as Record<FileName, Json>;
const changes = JSON.parse(readFileSync(CHANGES_FILE, 'utf8')) as Change[];
const questionsOf = (bank: Json): Json[] => Object.values(bank.stages as Record<string, Json>).flatMap((s) => s.modules.flatMap((m: Json) => m.questions));
const stageQuestions = (bank: Json, stage: Stage): Json[] => (bank.stages[stage].modules as Json[]).flatMap((m) => m.questions);
const points = (s: string): number => [...s].length;

function holder(bundle: Record<FileName, Json>, c: Change): Json {
  if (c.file === 'questionBank.json') return questionsOf(bundle[c.file]).find((q) => q.id === c.id);
  if (c.file === 'reasonCodes.json') return bundle[c.file].codes.find((r: Json) => r.code === c.id);
  if (c.file === 'documentHelp.json') return bundle[c.file];
  if (c.file === 'assessmentAreas.json') return c.id === 'meta' ? bundle[c.file].meta : bundle[c.file].areas.find((a: Json) => a.id === c.id);
  return bundle[c.file];
}
/** `a.b[0].c` as the steps ["a", "b", 0, "c"]. */
const steps = (field: string): Array<string | number> => [...field.matchAll(/([^.[\]]+)|\[(\d+)\]/g)].map((m) => (m[2] !== undefined ? Number(m[2]) : m[1]));
function get(o: Json, field: string): unknown { return steps(field).reduce((x, k) => x?.[k], o); }
function put(o: Json, field: string, v: unknown): void {
  const s = steps(field);
  const last = s.pop() as string | number;
  const parent = s.reduce((x, k, i) => (x[k] ??= typeof (s[i + 1] ?? last) === 'number' ? [] : {}), o);
  if (v === null) delete parent[last];
  else parent[last] = v;
}
const valueOf = (c: Change): unknown => (c.decision === 'decline' ? c.from : c.final);
/** A document-help row's value lives under the document type key. */
const current = (c: Change, h: Json): unknown => (c.file === 'documentHelp.json' ? h?.[c.id] : get(h, c.field));

/** 5.1.0 with the rows applied and meta.version 5.2.0. */
function expected(): Record<FileName, Json> {
  const b = readBundle(OLD);
  for (const c of changes) {
    const h = holder(b, c);
    expect(h, `${c.row} ${c.id}: nothing at that place`).toBeDefined();
    if (c.file === 'documentHelp.json') h[c.id] = valueOf(c);
    else put(h, c.field, valueOf(c));
  }
  b['questionBank.json'].meta.version = '5.2.0';
  b['assessmentAreas.json'].meta.version = '5.2.0';
  return b;
}

/** The document types a question's reason text feeds, from the field maps (a `record` source with the part `reason`). */
function fieldFeeding(): Map<string, Set<string>> {
  const feeds = new Map<string, Set<string>>();
  for (const doc of ['data_card', 'model_card', 'mitigation_plan']) {
    const map = JSON.parse(readFileSync(`data/fieldmaps/${doc}.json`, 'utf8')) as { fields: Array<{ sources: Json[] }> };
    for (const f of map.fields) for (const s of f.sources) {
      if (s.kind === 'record' && s.parts.includes('reason')) feeds.set(s.questionId, (feeds.get(s.questionId) ?? new Set()).add(doc));
    }
  }
  return feeds;
}
const DOC_NAME: Record<string, string> = { data_card: 'data card', model_card: 'model card', mitigation_plan: 'mitigation plan' };

describe('content 5.2.0, the draft for the owner', () => {
  it('5.2.0 equals 5.1.0 plus changes.json: every difference is a row, and every row is a difference', () => {
    const want = expected();
    for (const f of FILES) expect(read(NEW, f), f).toEqual(want[f]);
    const old = readBundle(OLD);
    const keys = changes.map((c) => `${c.file}|${c.id}|${c.field}`);
    expect(keys.filter((k, i) => keys.indexOf(k) !== i), 'rows name one place each').toEqual([]);
    for (const c of changes) {
      expect(['pending', 'accept', 'edit', 'decline'], c.row).toContain(c.decision);
      expect(current(c, holder(old, c)) ?? null, `${c.row} ${c.id} ${c.field}: from is the 5.1.0 value`).toEqual(c.from);
      if (c.decision !== 'decline') expect(valueOf(c), `${c.row}: a row that changes nothing`).not.toEqual(c.from);
    }
  });

  it('5.2.0 changes no gaps, optionGapMap, options, area or control', () => {
    const was = questionsOf(read(OLD, 'questionBank.json'));
    const now = questionsOf(read(NEW, 'questionBank.json'));
    expect(now.map((q) => q.id)).toEqual(was.map((q) => q.id));
    now.forEach((q, i) => {
      for (const k of ['gaps', 'optionGapMap', 'options', 'type', 'principle', 'conditionOn']) expect(q[k], `${q.id} ${k}`).toEqual(was[i][k]);
    });
    const areas = (dir: string) => { const a = read(dir, 'assessmentAreas.json'); return { ...a, meta: { ...a.meta, version: undefined } }; };
    expect(areas(NEW)).toEqual(areas(OLD));
  });

  it('with completeness on, all seven batches are signed and nothing is left to report', () => {
    // The validator reads a proposal only when its status is 'approved'; a draft's says 'checked' (draft-proposal.ts).
    const problems = withApprovedCopy(PROPOSAL_FILE, (file) => validateContentVersion(NEW, { baselineDir: 'data', proposalFile: file, completeness: true }));
    expect(problems).toEqual([]);
  });

  it('index.json still lists 5.0.0, 5.1.0 and 5.2.0, and 5.3.0 runs', () => {
    const index = JSON.parse(readFileSync('data/content/index.json', 'utf8')) as { running: string; versions: string[] };
    expect(index.running).toBe('5.3.0');
    // Later versions are listed after them; revision-5.3.0.test.ts pins the whole list.
    expect(index.versions.slice(0, 3)).toEqual(['5.0.0', '5.1.0', '5.2.0']);
  });

  describe.each([...DRAFTED_STAGES])('the %s stage', (stage) => {
    const bank = read(NEW, 'questionBank.json');
    const qs = stageQuestions(bank, stage);
    const nonGate = qs.filter((q) => q.id !== GATE);

    it('every question has four different answer labels of 1 to 40 characters and four answer prompts of 1 to 200 characters in at most 2 sentences, and no reason prompt; the gate keeps its reason prompt and has neither', () => {
      for (const q of nonGate) {
        expect(Object.keys(q.answerLabels ?? {}).sort(), `${q.id} answerLabels`).toEqual([...KEYS].sort());
        expect(Object.keys(q.answerPrompts ?? {}).sort(), `${q.id} answerPrompts`).toEqual([...KEYS].sort());
        const labels = KEYS.map((k) => q.answerLabels[k] as string);
        expect(new Set(labels).size, `${q.id} labels are pairwise different`).toBe(4);
        for (const l of labels) { expect(points(l), `${q.id} label ${l}`).toBeGreaterThanOrEqual(1); expect(points(l), `${q.id} label ${l}`).toBeLessThanOrEqual(40); }
        for (const k of KEYS) {
          const p = q.answerPrompts[k] as string;
          expect(points(p), `${q.id} ${k} prompt`).toBeGreaterThanOrEqual(1);
          expect(points(p), `${q.id} ${k} prompt`).toBeLessThanOrEqual(200);
          expect(sentenceCount(p), `${q.id} ${k} prompt`).toBeLessThanOrEqual(2);
        }
        expect(q.reasonPrompt, `${q.id} has no reasonPrompt`).toBeUndefined();
      }
      for (const q of qs.filter((x) => x.id === GATE)) {
        expect(q.reasonPrompt, 'the gate keeps its reasonPrompt').toBeTypeOf('string');
        expect(q.answerLabels, 'the gate has no answerLabels').toBeUndefined();
        expect(q.answerPrompts, 'the gate has no answerPrompts').toBeUndefined();
      }
    });

    it('every question, the gate included, has practiceSameAs equal to ["5.0.0","5.1.0"] or ["5.1.0"] or []', () => {
      const older = new Map(questionsOf(read(OLDER, 'questionBank.json')).map((q) => [q.id, q]));
      const prev = new Map(questionsOf(read(OLD, 'questionBank.json')).map((q) => [q.id, q]));
      for (const q of qs) {
        expect([['5.0.0', '5.1.0'], ['5.1.0'], []], q.id).toContainEqual(q.practiceSameAs);
        // 5.0.0 is listed only where 5.1.0's expectedPractice is 5.0.0's (the practice 5.1.0 itself did not change).
        if ((q.practiceSameAs as string[]).includes('5.0.0')) expect(prev.get(q.id)?.expectedPractice, `${q.id} 5.0.0`).toBe(older.get(q.id)?.expectedPractice);
      }
    });

    it("the stage's field-feeding questions' prompts each name the document they print in", () => {
      const feeds = fieldFeeding();
      for (const q of nonGate.filter((x) => feeds.has(x.id))) {
        for (const doc of feeds.get(q.id) as Set<string>) for (const k of KEYS) {
          expect((q.answerPrompts[k] as string).toLowerCase(), `${q.id} ${k} prompt names the ${DOC_NAME[doc]}`).toContain(DOC_NAME[doc]);
        }
      }
    });

    it("no question of the stage is longer than its own 5.1.0 text (owner, 25 Nov 2026: never longer)", () => {
      const was = loadContentFrom(OLD) as { questions: Map<string, Json> };
      const now = loadContentFrom(NEW) as { questions: Map<string, Json> };
      const inStage = (r: { id: string }) => now.questions.get(r.id)?.stage === stage;
      expect(compareWithBase(now, was).filter((r: { id: string; longer: boolean }) => inStage(r) && r.longer).map((r: { id: string }) => r.id)).toEqual([]);
    });
  });

  const all = STAGES.every((s) => DRAFTED_STAGES.includes(s));
  it.runIf(all)('the 25 field-feeding questions are exactly the ones the field maps name', () => {
    expect(fieldFeeding().size).toBe(25);
  });
  it.runIf(all)('every non-gate question of 5.2.0 has answerLabels and answerPrompts', () => {
    const qs = questionsOf(read(NEW, 'questionBank.json'));
    expect(qs.filter((q) => q.id !== GATE && (q.answerLabels === undefined || q.answerPrompts === undefined)).map((q) => q.id)).toEqual([]);
  });
});

/**
 * M-6 (owner, 24 Nov 2026: "New labels, no false flag"): an answer saved under an earlier version shows no "good practice changed"
 * marker where the running question lists that version in `practiceSameAs`, and shows it where it does not. Run over the real
 * banks through the marker's own predicate (`practiceChanged`) and the stage filter (`rewordedQuestionIds`).
 */
describe('no false flag on answers saved under 5.0.0 and 5.1.0 (M-6)', () => {
  const load = (dir: string) => buildLoadedContent(dir.split('/').at(-1)!, (f) => readFileSync(`${dir}/${f}`));
  const running = load(NEW);
  const byVersion = new Map([['5.0.0', load(OLDER)], ['5.1.0', load(OLD)]]);
  const answeredUnder = (semver: string, ids: readonly string[]) =>
    new Map(ids.map((id) => [id, { status: 'done', content: { semver } } as unknown as DecisionVersionView]));

  it('M-6: every 5.2.0 question that lists 5.1.0 raises no marker for a 5.1.0 answer, nor the stage filter', () => {
    const was = byVersion.get('5.1.0')!;
    const listing = [...running.questions.values()].filter((q) => q.practiceSameAs?.includes('5.1.0')).map((q) => q.id);
    expect(listing).toHaveLength(67);
    for (const id of listing) expect(practiceChanged(was.questions.get(id), '5.1.0', running.questions.get(id)!), id).toBe(false);
    expect(rewordedQuestionIds(answeredUnder('5.1.0', listing), running, (v) => byVersion.get(v)!)).toEqual([]);
  });

  it('M-6: a 5.0.0 answer raises no marker where 5.0.0 is listed, and raises it where it is not and the practice reads differently', () => {
    const was = byVersion.get('5.0.0')!;
    const qs = [...running.questions.values()];
    const listing = qs.filter((q) => q.practiceSameAs?.includes('5.0.0')).map((q) => q.id);
    const notListing = qs.filter((q) => !q.practiceSameAs?.includes('5.0.0')).map((q) => q.id);
    expect(listing.length + notListing.length).toBe(67);
    expect(notListing.length).toBeGreaterThan(0);
    for (const id of listing) expect(practiceChanged(was.questions.get(id), '5.0.0', running.questions.get(id)!), id).toBe(false);
    const flagged = rewordedQuestionIds(answeredUnder('5.0.0', [...listing, ...notListing]), running, (v) => byVersion.get(v)!);
    // 5.2.0 rewrote every practice, so each question that does not list 5.0.0 reads differently from it and is flagged.
    expect(flagged).toEqual([...notListing].sort());
  });

  it('M-6: a question whose practiceSameAs is taken away raises the marker for the answers it used to cover', () => {
    const was = byVersion.get('5.1.0')!;
    const [first] = [...running.questions.values()];
    expect(practiceChanged(was.questions.get(first.id), '5.1.0', { ...first, practiceSameAs: [] })).toBe(true);
  });
});
