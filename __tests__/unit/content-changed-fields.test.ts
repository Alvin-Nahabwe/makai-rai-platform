import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { buildLoadedContent, loadContent } from '@/lib/content/loader';
import { signOffHash, signOffPayload } from '@/lib/content/signoffs';
import { checkChanges } from '@/lib/content/changeRules';
import { validateContentVersion } from '@/lib/content/validate';
import { withFieldMaps } from '@/lib/documents/fieldMaps';
import { renderTextTables } from '@/scripts/content/render-tables';
import type { LoadedQuestion } from '@/types/content';

/**
 * The fields that say what changed since earlier versions and which controls do not fit a question: `askedOtherwise`,
 * `optionsBefore` and `controlsNotSuggested`. Each case is a copy of content 5.3.0 named 5.4.0, beside the published versions.
 */

type Json = Record<string, any>;   // eslint-disable-line @typescript-eslint/no-explicit-any -- the files are edited as plain JSON
const REAL = join(process.cwd(), 'data', 'content');
const PROPOSAL = join(process.cwd(), 'docs', 'content', 'question-set-5.3.0', 'proposal.json');
const EARLIER = ['5.0.0', '5.1.0', '5.2.0', '5.2.1', '5.3.0'];
const roots: string[] = [];
afterAll(() => { for (const r of roots) rmSync(r, { recursive: true, force: true }); });
const json = (p: string): Json => JSON.parse(readFileSync(p, 'utf8'));
const write = (p: string, v: unknown) => writeFileSync(p, `${JSON.stringify(v, null, 2)}\n`);
const questionsOf = (bank: Json): Json[] => Object.values(bank.stages as Json).flatMap((s: Json) => s.modules.flatMap((m: Json) => m.questions));

type Edit = Record<string, (q: Json) => void>;
/** `next` edits 5.4.0's questions by id; with `last`, 5.3.0's are edited too, as if it had been published so. */
function copy(next: Edit, last?: Edit): string {
  const root = mkdtempSync(join(tmpdir(), 'cnt-changed-'));
  roots.push(root);
  const make = (semver: string, edits: Edit) => {
    cpSync(join(REAL, '5.3.0'), join(root, semver), { recursive: true });
    for (const f of ['questionBank.json', 'assessmentAreas.json']) {
      const v = json(join(root, semver, f));
      v.meta.version = semver;
      if (f === 'questionBank.json') for (const [id, edit] of Object.entries(edits)) edit(questionsOf(v).find((q) => q.id === id)!);
      write(join(root, semver, f), v);
    }
    return join(root, semver);
  };
  for (const v of EARLIER) if (v !== '5.3.0' || last === undefined) symlinkSync(join(REAL, v), join(root, v));
  if (last !== undefined) make('5.3.0', last);
  write(join(root, 'index.json'), { running: '5.3.0', versions: [...EARLIER, '5.4.0'] });
  return make('5.4.0', next);
}
/** The copies are content from before findings had types, under a number that asks for them (`TYPED_FINDINGS_FROM`); that is not what is tested here. */
const typesAside = (problems: string[]): string[] => problems.filter((p) => !/has no findingSentences|has no due point/.test(p));
const check = (next: Edit, last?: Edit) => typesAside(validateContentVersion(copy(next, last), { baselineDir: 'data', proposalFile: PROPOSAL, completeness: false }));
const set = (over: Json) => (q: Json) => { Object.assign(q, over); };
const Q = 'Q-PP-04';
const CHECKLIST = 'Q-IP-06';
const GATE = 'Q-PP-GATE-SENSITIVE';
const real = (v: string) => buildLoadedContent(v as never, (f) => readFileSync(join(REAL, v, f)));

describe('askedOtherwise in the content check', () => {
  const label = (q: Json) => { q.answerLabels = { ...q.answerLabels, done: 'All of it, compared' }; };
  const entry = (over: Json = {}) => ({ in: EARLIER, answers: ['done'], changed: ['answerLabels.done'], ...over });
  const withEntry = (e: Json | Json[], edit = label) => check({ [Q]: (q) => { edit(q); q.askedOtherwise = [e].flat(); } });

  it('a copy without the fields, and one whose entry names every version that had the earlier text, pass', () => {
    expect(check({})).toEqual([]);
    expect(withEntry(entry())).toEqual([]);
  });

  it.each([
    ['is not a list', 'x', 'askedOtherwise is not a list with an entry'],
    ['is empty', [], 'askedOtherwise is not a list with an entry'],
    ['has an unknown key', [entry({ note: 'x' })], 'askedOtherwise[0] has "note"'],
    ['names no version', [entry({ in: [] })], 'askedOtherwise[0].in is not a list of different content versions'],
    ['names an answer that is none', [entry({ answers: ['yes'] })], 'askedOtherwise[0].answers is not a list of different answers'],
    ['names an answer twice', [entry({ answers: ['done', 'done'] })], 'askedOtherwise[0].answers is not a list of different answers'],
    ['names a text that is none', [entry({ changed: ['gapSentence'] })], 'askedOtherwise[0].changed is not a list of different texts of the question'],
  ])('refuses a value that %s', (_what, value, problem) => {
    expect(check({ [Q]: (q) => { label(q); q.askedOtherwise = value; } }).join('\n')).toContain(`question ${Q}: ${problem}`);
  });

  it('refuses a version that is not listed or not earlier, and a text that is the same in a version it names', () => {
    expect(withEntry(entry({ in: [...EARLIER, '4.9.0', '5.4.0'] }))).toEqual([
      `5.4.0: question ${Q}: askedOtherwise names 4.9.0, which is not an earlier version listed in index.json`,
      `5.4.0: question ${Q}: askedOtherwise names 5.4.0, which is not an earlier version listed in index.json`,
    ]);
    expect(withEntry(entry({ in: ['5.3.0'], changed: ['answerLabels.partly'] })).join('\n')).toContain(`question ${Q}: askedOtherwise says answerLabels.partly changed since 5.3.0, but it is the same text`);
  });

  it('refuses an entry that leaves out a version with the very text of one it names', () => {
    expect(withEntry(entry({ in: ['5.3.0'] })).join('\n')).toMatch(/question Q-PP-04: askedOtherwise names 5\.3\.0 for answerLabels\.done, and 5\.2\.1 has the same text but is not named/);
  });

  it('refuses a new question text that no entry names since the version before, and any entry on the gate', () => {
    const stem = (q: Json) => { q.text = 'Have you checked something else for each group?'; };
    expect(check({ [Q]: stem }).join('\n')).toContain(`question ${Q}: its text differs from 5.3.0, but no askedOtherwise entry says so`);
    const forDone = check({ [Q]: (q) => { stem(q); q.askedOtherwise = [{ in: EARLIER, answers: ['done'], changed: ['text'] }]; } }).join('\n');
    expect(forDone).toContain(`question ${Q}: its text differs from 5.3.0, but no askedOtherwise entry says so for partly, not_yet, not_applicable`);
    expect(check({ [GATE]: set({ askedOtherwise: [{ in: ['5.3.0'], changed: ['text'] }] }) }).join('\n')).toContain(`question ${GATE}: a gate carries no askedOtherwise`);
  });

  it('refuses a new question text whose entry leaves out an earlier version with yet another text', () => {
    // 5.0.0 asked this in words of its own, so neither 5.3.0's text nor the new one speaks for it.
    const older = EARLIER.filter((v) => real(v).questions.get(Q)?.text !== real('5.3.0').questions.get(Q)!.text);
    const stem = (names: string[]) => (q: Json) => { q.text = 'Have you checked something else for each group?'; q.askedOtherwise = [{ in: names, changed: ['text'] }]; };
    // The approved proposal's own check of the text is not this rule's.
    const said = (names: string[]) => check({ [Q]: stem(names) }).filter((p) => p.includes('askedOtherwise'));
    expect(older.length).toBeGreaterThan(0);
    expect(said(EARLIER.filter((v) => !older.includes(v)))).toEqual(older.map((v) => `5.4.0: question ${Q}: its text differs from ${v}, but no askedOtherwise entry says so`));
    expect(said(EARLIER)).toEqual([]);
  });

  it('compares a question the version before left out with the newest version that holds it', () => {
    const held = real('5.3.0');
    const without = { ...held, questions: new Map([...held.questions].filter(([id]) => id !== Q)) };
    const problems: string[] = [];
    const back = { ...held.questions.get(Q)!, text: 'Have you checked something else for each group?' };
    checkChanges([back], [real('5.2.1'), without], (p) => problems.push(p));
    expect(problems).toContain(`question ${Q}: its text differs from 5.2.1, but no askedOtherwise entry says so`);
  });

  it('refuses to make a question need use that a version with findings by type asks of everybody', () => {
    const typed = loadContent('0.0.8-fixture');
    const said = (now: Json, earlier: ReturnType<typeof real>[]): string[] => { const out: string[] = []; checkChanges([now as LoadedQuestion], earlier, (p) => out.push(p)); return out.filter((p) => p.includes('needsUse')); };
    const [everybody, ofUsers] = [typed.questions.get('Q-IP-04')!, typed.questions.get('Q-PO-21')!];
    expect([everybody.needsUse, ofUsers.needsUse]).toEqual([undefined, true]);
    expect(said({ ...everybody, needsUse: true }, [typed])).toEqual(['question Q-IP-04: has needsUse, and 0.0.8-fixture asks it of every project; projects that said that nobody uses the system would lose it without anybody\'s act, so give the question an identifier of its own']);
    // Kept, taken away, or given before any project could make the statement.
    expect([said(ofUsers, [typed]), said({ ...ofUsers, needsUse: undefined }, [typed]), said({ ...everybody, needsUse: true }, [real('5.3.0')])]).toEqual([[], [], []]);
  });

  it('refuses a version checked with no earlier one listed: nothing could be compared', () => {
    const problems: string[] = [];
    checkChanges([...real('5.3.0').questions.values()], [], (p) => problems.push(p));
    expect(problems).toEqual(['index.json lists no earlier version, so what changed since one cannot be checked']);
  });

  it('keeps what the version before marks, unless the text is again the one it marked', () => {
    const last: Edit = { [Q]: (q) => { label(q); q.askedOtherwise = [entry({ in: EARLIER.slice(0, 4) })]; } };
    expect(check({ [Q]: label }, last).join('\n')).toContain(`question ${Q}: 5.3.0 marks answerLabels.done as changed since 5.2.1 for done; this version does not`);
    expect(check({ [Q]: (q) => { label(q); q.askedOtherwise = [entry({ in: EARLIER.slice(0, 4) })]; } }, last)).toEqual([]);
    // The label goes back to the one 5.2.0 and 5.2.1 had: those need no mark, and 5.3.0's own answers now do.
    const back = real('5.2.1').questions.get(Q)!.answerLabels!.done;
    const problems = check({ [Q]: (q) => { q.answerLabels = { ...q.answerLabels, done: back }; } }, last).join('\n');
    expect(problems).not.toContain('since 5.2.1');
  });
});

describe('optionsBefore in the content check', () => {
  const options = real('5.3.0').questions.get(CHECKLIST)!.options!;
  const NEW = 'Equal outcomes across groups';
  /** Renames the first option, its mapping with it, and adds one option. */
  const rename = (over: Json = {}) => (q: Json) => {
    const { [options[0]]: areas, ...rest } = q.optionGapMap;
    Object.assign(q, { options: [NEW, ...options.slice(1), 'One more measure'], optionGapMap: { [NEW]: areas, ...rest }, optionsBefore: { [NEW]: [options[0]] }, ...over });
  };

  it('a renamed option with its earlier name, beside a new option, passes', () => {
    expect(check({ [CHECKLIST]: rename() })).toEqual([]);
  });

  it.each([
    ['no earlier names at all', { optionsBefore: undefined }, `option ${JSON.stringify(options[0])} of 5.3.0 is neither an option now nor an earlier name of one`],
    ['an earlier option neither kept nor named', { optionsBefore: { [NEW]: ['Something never offered'] } }, `option ${JSON.stringify(options[0])} of 5.3.0 is neither an option now nor an earlier name of one`],
    ['a name no earlier version had', { optionsBefore: { [NEW]: [options[0], 'Never offered'] } }, 'optionsBefore names "Never offered", which no earlier version offers'],
    ['a key that is no option', { optionsBefore: { [NEW]: [options[0]], Gone: ['x'] } }, 'optionsBefore key "Gone" is not one of its options'],
    ['an earlier name that is an option now', { optionsBefore: { [NEW]: [options[0], options[1]] } }, `optionsBefore names ${JSON.stringify(options[1])}, which is an option now`],
    ['an earlier name given to two options', { optionsBefore: { [NEW]: [options[0]], [options[1]]: [options[0]] } }, `optionsBefore names ${JSON.stringify(options[0])} twice`],
    ['a value that is no list of names', { optionsBefore: { [NEW]: [] } }, `optionsBefore[${JSON.stringify(NEW)}] is not a list of names`],
    ['an option twice', { options: [NEW, ...options.slice(1), options[1]] }, 'options holds an empty name or one name twice'],
  ])('refuses %s', (_what, over, problem) => {
    expect(check({ [CHECKLIST]: rename(over) }).join('\n')).toContain(`question ${CHECKLIST}: ${problem}`);
  });

  it('refuses the field on a question that is no checklist', () => {
    expect(check({ [Q]: set({ optionsBefore: {} }) }).join('\n')).toContain(`question ${Q}: only a checklist carries optionsBefore`);
  });
});

describe('controlsNotSuggested in the content check', () => {
  const c = real('5.3.0');
  const q = [...c.questions.values()].find((x) => x.type !== 'gate' && x.noControlCovers !== true && (c.areas.get(x.primaryArea!)!.controls ?? []).length >= 2 && x.gaps.length > 1)!;
  const primary = c.areas.get(q.primaryArea!)!.controls!;
  const flagged = [...c.questions.values()].find((x) => x.noControlCovers === true)!;
  const elsewhere = [...c.controls.keys()].find((id) => !q.gaps.some((a) => c.areas.get(a)!.controls?.includes(id)))!;
  const problems = (id: string, v: unknown) => check({ [id]: set({ controlsNotSuggested: v }) }).join('\n');

  it('controls of the question\'s areas pass while its primary area keeps one', () => {
    expect(problems(q.id, primary.slice(1))).toBe('');
  });

  it('refuses a wrong shape, a repeat, a control of another area, and leaving the primary area none', () => {
    for (const v of ['C-01', [], [5]]) expect(problems(q.id, v), JSON.stringify(v)).toContain(`question ${q.id}: controlsNotSuggested is not a list of control ids`);
    expect(problems(q.id, [primary[0], primary[0]])).toContain(`question ${q.id}: controlsNotSuggested names ${primary[0]} twice`);
    expect(problems(q.id, [elsewhere])).toContain(`question ${q.id}: controlsNotSuggested names ${elsewhere}, which none of its risk areas lists`);
    expect(problems(q.id, primary)).toContain(`question ${q.id}: controlsNotSuggested leaves no control of ${q.primaryArea}, its primary area`);
  });

  it('refuses the field on the gate and beside noControlCovers', () => {
    expect(problems(GATE, primary)).toContain(`question ${GATE}: a gate carries no primaryArea, tier, gapSentence, noControlCovers, controlsNotSuggested or controlsForProblem`);
    expect(problems(flagged.id, primary)).toContain(`question ${flagged.id}: controlsNotSuggested beside noControlCovers, which suggests none`);
  });
});

describe('the three fields are signed and printed', () => {
  const load = (dir: string) => withFieldMaps(buildLoadedContent('5.4.0' as never, (f) => readFileSync(join(dir, f))), (t) => readFileSync(join('data', 'fieldmaps', `${t}.json`)));
  const asked = [{ in: ['5.2.1', '5.3.0'], answers: ['done'], changed: ['text', 'answerPrompts.not_yet'] }, { in: ['5.0.0'], changed: ['answerLabels.done'] }];
  const plain = load(copy({}));
  const c = load(copy({ [Q]: set({ askedOtherwise: asked, controlsNotSuggested: ['C-03'] }), [CHECKLIST]: (q) => { q.optionsBefore = { [q.options[0]]: ['An older name'] }; } }));
  const BATCHES = ['pre-processing', 'in-processing', 'post-processing', 'help-and-reason-codes', 'question-set:pre-processing', 'question-set:in-processing', 'question-set:post-processing', 'risk-mapping'] as const;
  const of = (content: typeof c, batch: (typeof BATCHES)[number], id: string) => (signOffPayload(content, batch) as unknown as { questions: Json[] }).questions.find((q) => q.id === id)!;

  it('each enters one batch, and only for the question that has it', () => {
    expect(of(c, 'pre-processing', Q).askedOtherwise).toEqual(asked);
    expect(of(c, 'risk-mapping', Q).controlsNotSuggested).toEqual(['C-03']);
    expect(of(c, 'in-processing', CHECKLIST)).toMatchObject({ options: c.questions.get(CHECKLIST)!.options, optionsBefore: c.questions.get(CHECKLIST)!.optionsBefore });
    expect(BATCHES.filter((b) => signOffHash(signOffPayload(c, b)) !== signOffHash(signOffPayload(plain, b)))).toEqual(['pre-processing', 'in-processing', 'risk-mapping']);
    for (const b of ['pre-processing', 'risk-mapping'] as const) for (const k of ['askedOtherwise', 'options', 'optionsBefore', 'controlsNotSuggested']) expect(Object.hasOwn(of(c, b, 'Q-PP-05'), k), k).toBe(false);
  });

  it('every batch of every published version keeps the hash it was signed with', () => {
    let n = 0;
    for (const v of EARLIER) {
      const latest = new Map<string, Json>();
      for (const r of (json(join(REAL, v, 'signoffs.json')).records as Json[]).sort((a, b) => Date.parse(a.at) - Date.parse(b.at))) latest.set(r.batch, r);
      for (const [batch, r] of latest) { expect(signOffHash(signOffPayload(real(v), batch as never)), `${v} ${batch}`).toBe(r.sha256); n += 1; }
    }
    expect(n).toBe(36);
  });

  it('a value of the wrong shape is never signed', () => {
    const wrong = (over: object) => ({ ...c, questions: new Map([...c.questions, [Q, { ...c.questions.get(Q)!, ...over }]]) }) as unknown as typeof c;
    expect(() => signOffPayload(wrong({ askedOtherwise: 'x' }), 'pre-processing')).toThrow(`question ${Q} askedOtherwise is not a list of entries`);
    expect(() => signOffPayload(wrong({ askedOtherwise: [{ in: '5.3.0', changed: ['text'] }] }), 'pre-processing')).toThrow(`question ${Q} askedOtherwise is not a list of entries`);
    expect(() => signOffPayload(wrong({ optionsBefore: { a: 'b' } }), 'pre-processing')).toThrow(`question ${Q} optionsBefore is not a map of options to names`);
    expect(() => signOffPayload(wrong({ controlsNotSuggested: 'C-03' }), 'risk-mapping')).toThrow(`question ${Q} controlsNotSuggested is not a list of control ids`);
  });

  it('the sheet says each in words, a control by its name', () => {
    const tables = renderTextTables(c, '5.4.0');
    const section = (md: string, id: string) => md.split('\n## ').find((s) => s.startsWith(id))!;
    const pp = section(tables['pre-processing'], Q);
    expect(pp).toContain('| Marked as changed since 5.2.1, 5.3.0 | for an answer done: the question, the help for not_yet |');
    expect(pp).toContain('| Marked as changed since 5.0.0 | for every answer: the label of done |');
    expect(pp).toContain(`| Controls not suggested | C-03 ${c.controls.get('C-03')!.name} |`);
    const ip = section(tables['in-processing'], CHECKLIST);
    const [first, second] = c.questions.get(CHECKLIST)!.options!;
    expect(ip).toContain(`| Option 1 | ${first} (before: An older name) |`);
    expect(ip).toContain(`| Option 2 | ${second} |`);
    expect(section(tables['pre-processing'], 'Q-PP-05')).not.toMatch(/Marked as changed|Option \d|not suggested/);
  });
});
