/**
 * Content 5.2.1 is drafted from 5.1.0's text, not from 5.2.0's (Task 7; ruling P6). It is 5.1.0 plus the rows in
 * `docs/content/question-set-5.2.1/changes.json`, with `meta.version` 5.2.1, in the row format of 5.2.0's:
 * `{ row, id, file, field, from, to, decision, final }`. A field may be a path inside the holder (`answerLabels.done`); `from`
 * is the 5.1.0 value, or null where 5.1.0 has none; `to`/`final` null removes the field (the reason prompt of a question that
 * gets answer prompts). The owner signed all seven batches (`data/content/5.2.1/signoffs.json`, 28 Nov 2026: "Sign all seven
 * (Recommended)"); it ran until 5.3.0 was signed and switched on (1 Dec 2026).
 *
 * From 5.2.1 the approved proposal gives each question's `practiceSameAs` (D-426, ruling P90). The committed proposal says
 * 'approved' since the owner signed, so the content check reads it as committed.
 *
 * The three stages are drafted one at a time. A stage dispatch adds its stage to DRAFTED_STAGES; the checks that need wording
 * run for the listed stages, and the whole-version checks run once all three are listed.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { validateContentVersion } from '@/lib/content/validate';
import { practiceChanged } from '@/lib/question/answerWords';
import { STAGES, type Stage } from '@/types/record';
import { compareWithBase, loadContentFrom } from '../../scripts/content/question-words.mjs';


const OLDER = 'data/content/5.0.0';
const OLD = 'data/content/5.1.0';
const PREVIOUS = 'data/content/5.2.0';
const NEW = 'data/content/5.2.1';
const CHANGES_FILE = 'docs/content/question-set-5.2.1/changes.json';
const PROPOSAL_FILE = 'docs/content/question-set-5.2.1/proposal.json';
const OLD_PROPOSAL_FILE = 'docs/content/question-set-5.1.0/proposal.json';
const FILES = ['assessmentAreas.json', 'projectConfig.json', 'questionBank.json', 'reasonCodes.json', 'documentHelp.json'] as const;
type FileName = (typeof FILES)[number];
const KEYS = ['done', 'partly', 'not_yet', 'not_applicable'] as const;
const GATE = 'Q-PP-GATE-SENSITIVE';

/** The stages whose 5.2.1 wording is drafted. Each stage dispatch adds its own. */
const DRAFTED_STAGES: readonly Stage[] = ['pre-processing', 'in-processing', 'post-processing'];

/**
 * The owner's Partly label for every stage ("Partly, some of it in place", sitting of 25 Nov 2026), except where a question's
 * practice needs its own object to read alone; each departure is listed in that stage's sitting file under "For your decision".
 */
const PARTLY = 'Partly, some of it in place';
const PARTLY_DEPARTURES: ReadonlyMap<string, string> = new Map([
  // Ruling P98: a "Which ...?" stem gets labels that answer which, starting from the owner's accepted 5.2.0 labels.
  ['Q-PP-16', 'Some of the checks our data needs'],
  ['Q-PP-17', 'Some of the types that fit'],
  ['Q-IP-06', 'Some of the measures that fit'],
  ['Q-IP-13', 'Some of the methods our model needs'],
  ['Q-PO-11', 'Some of the measures our setting needs'],
]);

/**
 * The owner's Not applicable labels that do not follow the "No … applies" pattern. Ruling P97: Q-PO-01 carries the label the
 * owner kept at the 5.2.0 sitting ("Keep as drafted (Recommended)"), which keeps 5.1.0's "never ... outside the study".
 */
const NOT_APPLICABLE_DEPARTURES: ReadonlyMap<string, string> = new Map([
  ['Q-PO-01', 'It will never be used outside the study'],
]);

/**
 * Proposal reasons rewritten because the reworded stem made 5.1.0's reason false (post-processing round-1 review: Q-PO-05
 * described the old "harmful outputs" stem; Q-PO-22 justified keeping the old stem by its allow-list entry).
 */
const REASONS_REWRITTEN: ReadonlySet<string> = new Set(['Q-PO-05', 'Q-PO-22']);

/**
 * Ruling P98 (27 Nov 2026): the questions whose stem asks "Which ...?" answer which, not "Yes, we ...". Each stage's fix adds
 * its own; their Done label does not start "Yes" and their Not yet label says none is done yet.
 */
const ANSWERS_WHICH: ReadonlySet<string> = new Set(['Q-PP-16', 'Q-PP-17', 'Q-IP-06', 'Q-IP-13', 'Q-PO-11']);

/**
 * The stages fixed after the round-1 review (ruling P101: one stage at a time). For these, the owner's answer "Ask, except
 * printed ones (Recommended)" (27 Nov 2026) holds: the Done prompt of a question whose text prints in no document asks where
 * the work is recorded; and ruling P100: no Not applicable prompt names another answer.
 */
const FIXED_STAGES: readonly Stage[] = ['pre-processing', 'in-processing', 'post-processing'];

/**
 * Done prompts that cannot ask where the work is recorded and keep every 5.1.0 element within 200 code points; each is in its
 * stage's sitting file under "For your decision" with the options, never trimmed (owner's answer, 27 Nov 2026). Q-PO-06 left
 * the set in the post-processing round-2 fix: "Link the record." asks for it within its 5.1.0 length (review A, I-2).
 */
const WHERE_FOR_DECISION: ReadonlySet<string> = new Set(['Q-IP-04']);

/**
 * The owner's allowances past "never longer", each a question and the words it may exceed its own 5.1.0 text by. Each is the
 * owner's answer, 28 Nov 2026:
 * - Q-PO-06, post-processing item 15 part 2, "The where-ask, allow 1 word (Recommended)": 100 of 99.
 * - Q-PP-24, post-sitting return 1, "Allow your prompt (+2 words) (Recommended)": 132 of 130.
 * - Q-IP-14, post-sitting return 2, "Allow your stem (+1 word) (Recommended)": 94 of 93.
 * - Q-PO-11, post-sitting return 3, "Allow your stem (+1 word) (Recommended)": 120 of 119.
 * - Q-PO-15, post-sitting return 4, "Allow your stem (+5 words) (Recommended)": 131 of 126.
 */
const LONGER_ALLOWED: ReadonlyMap<string, number> = new Map([['Q-PO-06', 1], ['Q-PP-24', 2], ['Q-IP-14', 1], ['Q-PO-11', 1], ['Q-PO-15', 5]]);

interface Change { row: string; id: string; file: FileName; field: string; from: unknown; to: unknown; decision: 'pending' | 'accept' | 'edit' | 'decline'; final: unknown }
type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any -- walks arbitrary content JSON

const read = (dir: string, f: string): Json => JSON.parse(readFileSync(`${dir}/${f}`, 'utf8'));
const readBundle = (dir: string): Record<FileName, Json> => Object.fromEntries(FILES.map((f) => [f, read(dir, f)])) as Record<FileName, Json>;
const changes = JSON.parse(readFileSync(CHANGES_FILE, 'utf8')) as Change[];
const questionsOf = (bank: Json): Json[] => Object.values(bank.stages as Record<string, Json>).flatMap((s) => s.modules.flatMap((m: Json) => m.questions));
const stageQuestions = (bank: Json, stage: Stage): Json[] => (bank.stages[stage].modules as Json[]).flatMap((m) => m.questions);
const byId = (dir: string): Map<string, Json> => new Map(questionsOf(read(dir, 'questionBank.json')).map((q) => [q.id, q]));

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
const current = (c: Change, h: Json): unknown => (c.file === 'documentHelp.json' ? h?.[c.id] : get(h, c.field));

/** 5.1.0 with the rows applied and meta.version 5.2.1. */
function expected(): Record<FileName, Json> {
  const b = readBundle(OLD);
  for (const c of changes) {
    const h = holder(b, c);
    expect(h, `${c.row} ${c.id}: nothing at that place`).toBeDefined();
    if (c.file === 'documentHelp.json') h[c.id] = valueOf(c);
    else put(h, c.field, valueOf(c));
  }
  b['questionBank.json'].meta.version = '5.2.1';
  b['assessmentAreas.json'].meta.version = '5.2.1';
  return b;
}

/** The document types a question's reason text prints in, from the field maps (a `record` source with the part `reason`, or a `record_option` source, which prints the reason too). */
function fieldFeeding(): Map<string, Set<string>> {
  const feeds = new Map<string, Set<string>>();
  for (const doc of ['data_card', 'model_card', 'mitigation_plan']) {
    const map = JSON.parse(readFileSync(`data/fieldmaps/${doc}.json`, 'utf8')) as { fields: Array<{ sources: Json[] }> };
    for (const f of map.fields) for (const s of f.sources) {
      if ((s.kind === 'record' && s.parts.includes('reason')) || s.kind === 'record_option') feeds.set(s.questionId, (feeds.get(s.questionId) ?? new Set()).add(doc));
    }
  }
  return feeds;
}
const DOC_NAME: Record<string, string> = { data_card: 'data card', model_card: 'model card', mitigation_plan: 'mitigation plan' };

/**
 * The content check's problems for 5.2.1, its committed (approved) proposal read, with completeness on (the wording, length,
 * practiceSameAs and sign-off rules run only then). Every line counts.
 */
const problems = (): string[] =>
  validateContentVersion(NEW, { baselineDir: 'data', proposalFile: PROPOSAL_FILE, completeness: true });

describe('content 5.2.1, the draft for the owner', () => {
  it('5.2.1 equals 5.1.0 plus changes.json: every difference is a row, and every row is a difference', () => {
    const want = expected();
    for (const f of FILES) expect(read(NEW, f), f).toEqual(want[f]);
    const old = readBundle(OLD);
    const keys = changes.map((c) => `${c.file}|${c.id}|${c.field}`);
    expect(keys.filter((k, i) => keys.indexOf(k) !== i), 'rows name one place each').toEqual([]);
    for (const c of changes) {
      expect(['pending', 'accept', 'edit', 'decline'], c.row).toContain(c.decision);
      if (c.decision === 'pending') expect(c.final, `${c.row} ${c.id}: a pending row carries its proposal as final`).toEqual(c.to);
      expect(current(c, holder(old, c)) ?? null, `${c.row} ${c.id} ${c.field}: from is the 5.1.0 value`).toEqual(c.from);
      if (c.decision !== 'decline') expect(valueOf(c), `${c.row} ${c.id} ${c.field}: a row that changes nothing`).not.toEqual(c.from);
    }
  });

  it("5.2.1 changes no gaps, optionGapMap, options, area or control, and holds the owner's seven sign-offs", () => {
    const was = questionsOf(read(OLD, 'questionBank.json'));
    const now = questionsOf(read(NEW, 'questionBank.json'));
    expect(now.map((q) => q.id)).toEqual(was.map((q) => q.id));
    now.forEach((q, i) => {
      for (const k of ['gaps', 'optionGapMap', 'options', 'type', 'principle', 'conditionOn']) expect(q[k], `${q.id} ${k}`).toEqual(was[i][k]);
    });
    const areas = (dir: string) => { const a = read(dir, 'assessmentAreas.json'); return { ...a, meta: { ...a.meta, version: undefined } }; };
    expect(areas(NEW)).toEqual(areas(OLD));
    // The owner's answer, 28 Nov 2026: "Sign all seven (Recommended)" (09:53 EAT). Each hash is rechecked by the content check.
    const records = (read(NEW, 'signoffs.json') as { records: Json[] }).records;
    expect(records.map((r) => r.batch)).toEqual([...STAGES, 'help-and-reason-codes', ...STAGES.map((s) => `question-set:${s}`)]);
    for (const r of records) expect([r.approver, r.at], r.batch).toEqual(['Product owner, MAK-AI', '2026-11-28T09:53:00+03:00']);
  });

  // Ruling T9-R5 (30 Nov 2026): the list begins with 5.0.0 to 5.2.1 in that order; a later version follows (5.3.0, which runs
  // since 1 Dec 2026; revision-5.3.0.test.ts pins the whole list).
  it('index.json begins with 5.0.0 to 5.2.1 in order, and 5.3.0 runs', () => {
    const index = JSON.parse(readFileSync('data/content/index.json', 'utf8')) as { running: string; versions: string[] };
    expect(index.running).toBe('5.3.0');
    expect(index.versions.slice(0, 4)).toEqual(['5.0.0', '5.1.0', '5.2.0', '5.2.1']);
  });

  it("the proposal is 5.1.0's approved set, status approved, changed only in the stems it rewords and the practiceSameAs it gives", () => {
    const was = JSON.parse(readFileSync(OLD_PROPOSAL_FILE, 'utf8')) as Json;
    const now = JSON.parse(readFileSync(PROPOSAL_FILE, 'utf8')) as Json;
    expect(now.status).toBe('approved');
    const strip = (p: Json) => ({
      ...p, status: undefined,
      actions: p.actions.map(({ practiceSameAs: _s, text: _t, action, ...a }: Json) => ({
        ...a, action: action === 'reword' ? 'keep' : action, reason: REASONS_REWRITTEN.has(a.id) ? undefined : a.reason,
      })),
      newQuestions: p.newQuestions.map(({ text: _t, ...n }: Json) => n),
    });
    expect(strip(now)).toEqual(strip(was));
  });

  describe.each([...DRAFTED_STAGES])('the %s stage', (stage) => {
    const bank = read(NEW, 'questionBank.json');
    const qs = stageQuestions(bank, stage);
    const ids = new Set(qs.map((q) => q.id));
    const nonGate = qs.filter((q) => q.id !== GATE);

    it('the content check names no question of the stage, and finds the proposal giving practiceSameAs', () => {
      const named = problems().filter((p) => [...ids].some((id) => new RegExp(`\\b${id}\\b`).test(p)) || /carries no practiceSameAs/.test(p));
      expect(named).toEqual([]);
    });

    it('every non-gate question has the four answer labels in the voice the owner ruled, and the gate keeps its reason prompt', () => {
      for (const q of nonGate) {
        expect(Object.keys(q.answerLabels ?? {}).sort(), `${q.id} answerLabels`).toEqual([...KEYS].sort());
        expect(Object.keys(q.answerPrompts ?? {}).sort(), `${q.id} answerPrompts`).toEqual([...KEYS].sort());
        expect(q.reasonPrompt, `${q.id} has no reasonPrompt`).toBeUndefined();
        if (ANSWERS_WHICH.has(q.id)) {
          expect(q.text, `${q.id} asks which`).toMatch(/^Which /);
          expect(q.answerLabels.done, `${q.id} done answers which`).not.toMatch(/^Yes\b/);
          expect(q.answerLabels.not_yet, `${q.id} not_yet answers which`).toMatch(/^No .+ yet$/);
        } else {
          expect(q.answerLabels.done, `${q.id} done`).toMatch(/^Yes, we /);
          expect(q.answerLabels.not_yet, `${q.id} not_yet`).toMatch(/^Not yet/);
        }
        expect(q.answerLabels.partly, `${q.id} partly`).toBe(PARTLY_DEPARTURES.get(q.id) ?? PARTLY);
        if (NOT_APPLICABLE_DEPARTURES.has(q.id)) expect(q.answerLabels.not_applicable, `${q.id} not_applicable`).toBe(NOT_APPLICABLE_DEPARTURES.get(q.id));
        else expect(q.answerLabels.not_applicable, `${q.id} not_applicable`).toMatch(/^No .+ applies$/);
      }
      for (const q of qs.filter((x) => x.id === GATE)) {
        expect(q.reasonPrompt, 'the gate keeps its reasonPrompt').toBeTypeOf('string');
        expect(q.answerLabels, 'the gate has no answerLabels').toBeUndefined();
        expect(q.answerPrompts, 'the gate has no answerPrompts').toBeUndefined();
      }
    });

    it('every question, the gate included, lists 5.1.0 and 5.2.0 in practiceSameAs, and 5.0.0 only where 5.1.0 kept its practice, as the proposal gives it', () => {
      const older = byId(OLDER);
      const prev = byId(OLD);
      const proposal = JSON.parse(readFileSync(PROPOSAL_FILE, 'utf8')) as Json;
      const given = new Map<string, unknown>(proposal.actions.filter((a: Json) => a.practiceSameAs !== undefined).map((a: Json) => [a.action === 'replace' ? a.newId : a.id, a.practiceSameAs]));
      for (const q of qs) {
        const same = prev.get(q.id)?.expectedPractice === older.get(q.id)?.expectedPractice;
        expect(q.practiceSameAs, q.id).toEqual(same ? ['5.0.0', '5.1.0', '5.2.0'] : ['5.1.0', '5.2.0']);
        expect(given.get(q.id), `${q.id}: the proposal gives the bank's value`).toEqual(q.practiceSameAs);
      }
    });

    it('an answer saved under 5.2.0 or 5.1.0 raises no "good practice changed" marker on a question of the stage', () => {
      const then = new Map([['5.2.0', byId(PREVIOUS)], ['5.1.0', byId(OLD)]]);
      for (const q of qs) for (const [semver, bankThen] of then) expect(practiceChanged(bankThen.get(q.id), semver, q), `${q.id} ${semver}`).toBe(false);
    });

    it('prompts of a question whose text prints in a document say where, except the Not applicable prompt, which carries no print note', () => {
      const feeds = fieldFeeding();
      for (const q of nonGate) {
        expect(q.answerPrompts.not_applicable, `${q.id} not_applicable`).not.toMatch(/print/i);
        for (const doc of feeds.get(q.id) ?? []) for (const k of KEYS.filter((x) => x !== 'not_applicable')) {
          expect((q.answerPrompts[k] as string).toLowerCase(), `${q.id} ${k} prompt names the ${DOC_NAME[doc]}`).toContain(DOC_NAME[doc]);
        }
      }
    });

    it.runIf(FIXED_STAGES.includes(stage))('a Done prompt asks where the work is recorded unless its text prints in a document, and no Not applicable prompt names another answer', () => {
      const feeds = fieldFeeding();
      for (const q of nonGate) {
        // Attaching or linking the file is itself saying where the record is (Q-IP-03: "attach the results file"; Q-PO-06: "Link the record.").
        if (!feeds.has(q.id) && !WHERE_FOR_DECISION.has(q.id)) expect(q.answerPrompts.done, `${q.id} done asks where it is recorded`).toMatch(/\b(keep|kept|written down|recorded|attach|[Ll]ink)\b/);
        expect(q.answerPrompts.not_applicable, `${q.id} not_applicable names no other answer`).not.toMatch(/\b(Done|Partly|Not yet)\b/);
      }
      // Ruling P99: a list that carries meaning keeps its items (the pilot asked for language bias).
      for (const q of nonGate.filter((x) => x.id === 'Q-IP-04')) expect(q.expectedPractice, 'Q-IP-04 keeps its five groups').toContain('sex, age group, district, language, or rural and urban');
    });

    it('no question of the stage is longer than its own 5.1.0 text (owner, 25 Nov 2026: never longer)', () => {
      const was = loadContentFrom(OLD) as { questions: Map<string, Json> };
      const now = loadContentFrom(NEW) as { questions: Map<string, Json> };
      const rows = compareWithBase(now, was).filter((r: { id: string }) => ids.has(r.id));
      expect(rows).toHaveLength(qs.length);
      const over = rows.filter((r: { longer: boolean }) => r.longer) as Array<{ id: string; words: number; baseWords: number }>;
      expect(over.filter((r) => r.words - r.baseWords > (LONGER_ALLOWED.get(r.id) ?? 0)).map((r) => r.id)).toEqual([]);
      for (const [id, by] of LONGER_ALLOWED) if (ids.has(id)) expect(over.find((r) => r.id === id)?.words, `${id} is the allowed ${by} word(s) over, no more`).toBe((over.find((r) => r.id === id)?.baseWords ?? 0) + by);
    });

    it('no stage text uses a dash, "e.g.", "(s)" or "&" (voice profile, banned moves)', () => {
      const texts = qs.flatMap((q) => [q.text, q.expectedPractice, q.whyAsked, q.reasonPrompt, ...(q.evidenceExamples ?? []),
        ...Object.values(q.answerLabels ?? {}), ...Object.values(q.answerPrompts ?? {})].filter((t): t is string => typeof t === 'string').map((t) => [q.id, t]));
      expect(texts.filter(([, t]) => /[–—]|\be\.g\.|\(s\)|&/.test(t))).toEqual([]);
    });
  });

  it.runIf(DRAFTED_STAGES.includes('pre-processing'))("pre-processing carries the owner's earlier labels (5.2.0 sitting, 25 Nov 2026)", () => {
    const q = byId(NEW);
    expect(q.get('Q-PP-08').answerLabels.not_applicable).toBe('No data source applies');
    expect(q.get('Q-PP-19').answerLabels.not_applicable).toBe('No check of past decisions applies');
    expect(q.get('Q-PP-13').answerLabels.not_applicable).toBe('No consent step applies');
    expect(q.get('Q-PP-05').answerLabels.done).toBe('Yes, we assessed it');
  });

  it.runIf(DRAFTED_STAGES.includes('in-processing'))("in-processing carries the owner's earlier decisions (5.2.0 sitting, 25 Nov 2026)", () => {
    const q = byId(NEW);
    expect(q.get('Q-IP-08').answerLabels.not_applicable).toBe('No test on other inputs applies');
    expect(q.get('Q-IP-22').answerLabels.done).toBe('Yes, we checked');
    // "Add it to Done too (Recommended)": the consent caution is on Q-IP-04's Done prompt as well as its Partly and Not yet prompts.
    for (const k of ['done', 'partly', 'not_yet'] as const) {
      expect(q.get('Q-IP-04').answerPrompts[k], `Q-IP-04 ${k}`).toMatch(/without consent \(Q-PP-13\)/);
    }
  });

  it.runIf(DRAFTED_STAGES.includes('in-processing'))('in-processing answers the round-2 review (28 Nov 2026)', () => {
    const q = byId(NEW);
    // Q-IP-08: the inputs listed are examples of what may differ in use, not the full set of tests (5.1.0: "Examples are").
    expect(q.get('Q-IP-08').expectedPractice).toContain('in the ways expected in use, for example added noise');
    // Q-IP-13: a record_option source prints the typed text with the option's tick (lib/documents/resolve.ts), so its prompts
    // say the text prints, and the Not yet text says no method is used yet, since no status line prints beside it.
    const ip13 = q.get('Q-IP-13').answerPrompts;
    for (const k of ['done', 'partly'] as const) expect(ip13[k], `Q-IP-13 ${k}`).toMatch(/This text and your AUC-ROC tick print in the model card\.$/);
    expect(ip13.not_yet, 'Q-IP-13 not_yet').toMatch(/^Write that no additional method is used yet\b.*This prints in the model card\.$/);
    // Its Done label is "Every method our model needs": work still to do belongs to Partly.
    expect(ip13.done, 'Q-IP-13 done').not.toMatch(/still to do/);
    // Not applicable prompts ask why, through the project's condition, not for the result the practice exists to find
    // (round-2 review B I-3); the old result-claim prompts must not return.
    const resultClaims = [/only meet inputs like its training data/, /time does not change/, /holds no feature/, /no simpler method could/,
      /no group of people could fare/, /has no limits to write down/, /one test split is enough/];
    for (const id of ['Q-IP-04', 'Q-IP-08', 'Q-IP-13', 'Q-IP-16', 'Q-IP-17', 'Q-IP-20', 'Q-IP-24']) {
      const na = q.get(id).answerPrompts.not_applicable as string;
      expect(na, `${id} not_applicable`).toMatch(/^Explain why /);
      for (const r of resultClaims) expect(na, `${id} not_applicable`).not.toMatch(r);
    }
  });

  it.runIf(DRAFTED_STAGES.includes('post-processing'))("post-processing carries the owner's earlier decisions (5.2.0 sitting, 25 Nov 2026)", () => {
    const now = byId(NEW);
    const was = byId(OLD);
    // "New stem (Recommended)" for Q-PO-22: its 5.1.0 stem ("Have you ensured compliance ...") is not kept.
    expect(now.get('Q-PO-22').text).not.toBe(was.get('Q-PO-22').text);
    // Its Not applicable label stands alone in the mitigation plan, which prints it without the stem (copy review row 1: "No such rule applies").
    expect(now.get('Q-PO-22').answerLabels.not_applicable).not.toMatch(/\bsuch\b/);
    // practiceSameAs (D9; the owner's 5.2.0 answer was "Keep D9 as is (Recommended)"): the three questions whose good practice
    // changed in 5.1.0 do not list 5.0.0, so an answer saved under 5.0.0 still raises the marker on them.
    for (const id of ['Q-PO-07', 'Q-PO-15', 'Q-PO-22']) expect(now.get(id).practiceSameAs, id).toEqual(['5.1.0', '5.2.0']);
    // Q-PO-01's Not applicable label: "Keep as drafted (Recommended)" kept this label (ruling P97).
    expect(now.get('Q-PO-01').answerLabels.not_applicable).toBe('It will never be used outside the study');
  });

  it.runIf(DRAFTED_STAGES.includes('post-processing'))('post-processing answers the round-1 review (28 Nov 2026)', () => {
    const q = byId(NEW);
    // 5.1.0's "If the system is not deployed yet, choose not yet" moves to the Not yet prompt, which names no other answer.
    for (const id of ['Q-PO-01', 'Q-PO-02', 'Q-PO-17']) {
      expect(q.get(id).answerPrompts.not_yet, `${id} not_yet`).toMatch(/^If your system is not in use yet, say when it will be\b/);
      expect(q.get(id).answerPrompts.not_applicable, `${id} not_applicable`).not.toMatch(/not in use yet/);
    }
    // Partly asks what is in place and what is missing.
    for (const id of ['Q-PO-08', 'Q-PO-13']) expect(q.get(id).answerPrompts.partly, `${id} partly`).toMatch(/\bmissing\b/);
    // Q-PO-22's stem asks for registrations as well as approvals, as its good practice does.
    expect(q.get('Q-PO-22').text).toContain('approvals and registrations');
    // Q-PO-07's stem: "it" is the output, not the users.
    expect(q.get('Q-PO-07').text).not.toMatch(/how confident they are/);
    // Q-PO-11's Done label is "Every measure our setting needs": a measure still to do belongs to Partly.
    expect(q.get('Q-PO-11').answerPrompts.done, 'Q-PO-11 done').not.toMatch(/still to do/);
    // Not applicable prompts ask why without a qualifier or a condition under which the practice still applies (ruling P100).
    const conditions = [/outside your team/, /outside the build team/, /beyond the study/, /only ever/, /only your own team/,
      /no group of people could fare/, /long enough/, /\bin one place\b/, /only one setting/, /changes no one's work/];
    // 5.1.0's "when" stays on the Not yet prompts that also carry the not-in-use note.
    for (const id of ['Q-PO-01', 'Q-PO-17']) expect(q.get(id).answerPrompts.not_yet, `${id} not_yet`).toMatch(/\band when\b/);
    for (const x of stageQuestions(read(NEW, 'questionBank.json'), 'post-processing')) for (const r of conditions) expect(x.answerPrompts.not_applicable, `${x.id} not_applicable`).not.toMatch(r);
  });

  it.runIf(DRAFTED_STAGES.includes('post-processing'))('post-processing answers the round-2 review (28 Nov 2026)', () => {
    const q = byId(NEW);
    // A prompt shows only once its answer is chosen, so the "not in use yet" condition must reach a team on the card itself:
    // the owner's 5.2.0 word "ever" in the Not applicable labels (review A, I-1); Q-PO-01 carries "never" (ruling P97).
    for (const id of ['Q-PO-02', 'Q-PO-17']) expect(q.get(id).answerLabels.not_applicable, `${id} not_applicable`).toMatch(/\bever applies$/);
    // Q-PO-03: a fully automated system "acts" with no person, so the prompt no longer offers that reason (review B, I-1).
    expect(q.get('Q-PO-03').answerPrompts.not_applicable).not.toMatch(/no one acts/);
    // Q-PO-06's Done prompt asks for the record and keeps who, role, how, languages and the check (review A, I-2).
    for (const part of ['who was trained', 'by role', 'how,', 'in which languages', 'how you checked', 'where it is recorded']) expect(q.get('Q-PO-06').answerPrompts.done).toContain(part);
  });

  /**
   * The owner's decisions of 28 Nov 2026 (the three sittings and their cross-stage items): the exact texts, each from the
   * owner's 5.2.0 text except Q-PO-06's and Q-PO-15's, which the sitting gave in quotation marks.
   */
  it("carries the owner's sitting decisions of 28 Nov 2026, text for text", () => {
    const q = byId(NEW);
    const stems: Array<[string, string]> = [
      ['Q-PP-16', 'Which listed data quality checks have you run?'],
      ['Q-PP-17', 'Which listed bias types have you assessed your data for?'],
      ['Q-PP-19', 'Have you checked whether past patterns in your data reflect discrimination or systemic inequity?'],
      ['Q-IP-06', 'Which fairness measures have you computed?'],
      ['Q-IP-13', 'Which other evaluation methods have you used?'],
      ['Q-IP-14', 'Have you checked whether pooling data across populations hides important differences between them?'],
      ['Q-PO-11', 'Which of these governance measures do you have in place?'],
      ['Q-PO-15', 'Have you told the people who decide on, run or rely on your system its intended use and limits?'],
    ];
    for (const [id, text] of stems) expect(q.get(id).text, `${id} stem`).toBe(text);
    const done: Array<[string, string]> = [
      ['Q-PP-13', 'Say how consent was obtained, in which languages and whether it covers AI and sharing, or the waiving committee and reference; this prints in the data card. Attach the blank form, never signed ones.'],
      ['Q-PP-24', "Name any missing perspectives, who now provides each by role, and where the list is kept. Record no one's gender, nationality or other personal details."],
      ['Q-IP-04', "Name the groups, why those, the smallest group's size and where results are; type them into the model card yourself. Collect no new sensitive attribute, such as ethnicity, without consent (Q-PP-13)."],
      ['Q-PO-06', 'Say who was trained, by role, how, in which languages, where it is recorded and how you checked it worked.'],
    ];
    for (const [id, text] of done) expect(q.get(id).answerPrompts.done, `${id} done prompt`).toBe(text);
    const na: Array<[string, string]> = [
      ['Q-PP-03', 'No list of those affected applies'],
      ['Q-IP-13', 'No other evaluation method applies'],
      ['Q-PO-03', 'No review by a person applies'],
      ['Q-PO-18', 'No flag or stop threshold applies'],
    ];
    for (const [id, text] of na) expect(q.get(id).answerLabels.not_applicable, `${id} not_applicable`).toBe(text);
    expect(q.get('Q-IP-09').answerLabels.done).toBe('Yes, we chose the simplest that works');
  });

  const all = STAGES.every((s) => DRAFTED_STAGES.includes(s));
  it.runIf(all)('with all three stages drafted, the content check finds nothing', () => {
    expect(problems()).toEqual([]);
  });
});
