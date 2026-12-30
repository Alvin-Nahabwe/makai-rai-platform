import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { build, outputsFor, readProperNames, TWO_LABEL_IDS, VocabularyError } from '../../scripts/vocabulary/generate.mjs';
import * as terms from '@/lib/vocabulary/terms';
import { VOCABULARY_IDS } from '@/lib/vocabulary/ids';
import { verbatim } from '@/lib/vocabulary/verbatim';

/**
 * data/vocabulary.json is the vocabulary, edited by hand. `node scripts/vocabulary/generate.mjs` checks it and writes
 * what is derived from it: lib/vocabulary/ids.ts, lib/vocabulary/terms.ts and the file's own `properNames` list. These
 * tests check the committed file against the rules the script enforces, and fail when a derived file is out of date.
 */

const read = (p: string) => readFileSync(p, 'utf8');
const COMMITTED = JSON.parse(read('data/vocabulary.json'));
const OUTPUTS = ['data/vocabulary.json', 'lib/vocabulary/ids.ts', 'lib/vocabulary/terms.ts'];
const SCRIPT = join(process.cwd(), 'scripts/vocabulary/generate.mjs');
type Concept = { id: string; term: string; definition: string | null; defineOnFirstUse: boolean; historical?: true;
  retired: Array<{ text: string; lint?: string }>; concept: string; group: string };
const byId = (id: string) => {
  const c = (COMMITTED.concepts as Concept[]).find((x) => x.id === id);
  if (!c) throw new Error(`no concept ${id}`);
  return c;
};

/** The terms of TWO_LABEL_IDS, in its order: two labels joined by "; ", each label shown on its own on a screen. */
const TWO_LABEL_TERMS = [
  'Decided by; Entered by',
  'Withdraw this finding; Reopen this finding',
  'Mitigations assigned to me; Mitigations to follow up',
];
/** The product terms a new reader would not know: the concepts with defineOnFirstUse true. */
const PLAN_DEFINE_ON_FIRST_USE = [
  'finding', 'mitigation', 'accepted-risk', 'exception', 'waiver', 'stage-review', 'seal', 'control', 'risk-area', 'fingerprint',
  'version-of-a-decision', 'stage-1', 'stage-2', 'stage-3', 'done', 'partly', 'not-yet', 'not-applicable',
  'does-not-apply', 'personal-data-question-scope-question', 'data-card', 'model-card', 'mitigation-plan', 'working-report',
  'owner', 'admin', 'assessor', 'reviewer', 'viewer',
];
const fails = (fn: () => unknown, ...needles: string[]) => {
  let err: unknown;
  try { fn(); } catch (e) { err = e; }
  expect(err).toBeInstanceOf(VocabularyError);
  for (const n of needles) expect((err as Error).message).toContain(n);
};

/** A valid concept; tests change one field at a time. */
const CONCEPT = () => ({
  id: 'dash', group: 'G', concept: 'Dash', term: 'dash', definition: 'A definition.', ownerDecision: false, defineOnFirstUse: false,
  retired: [{ text: 'foo', lint: 'review', why: 'w' }] as Array<Record<string, unknown>>,
});
type Patch = Record<string, unknown>;
const vocab = (...concepts: Patch[]) => ({ concepts: concepts.map((c) => ({ ...CONCEPT(), ...c })), properNames: [] });
const one = (patch: Patch) => build(vocab(patch), []);
const without = (key: string) => { const c: Record<string, unknown> = CONCEPT(); delete c[key]; return { concepts: [c], properNames: [] }; };

/** A copy of what the script reads, with the script itself, so a run writes into the copy and never into the repository. */
function tree(edit?: (root: string) => void) {
  const root = mkdtempSync(join(tmpdir(), 'vocab-'));
  const running = JSON.parse(read('data/content/index.json')).running;
  for (const f of ['scripts/vocabulary/generate.mjs', 'data/vocabulary.json', 'data/content/index.json', `data/content/${running}/assessmentAreas.json`, 'lib/vocabulary/ids.ts', 'lib/vocabulary/terms.ts']) {
    mkdirSync(dirname(join(root, f)), { recursive: true });
    cpSync(f, join(root, f));
  }
  edit?.(root);
  return root;
}
const snapshot = (root: string) => OUTPUTS.map((f) => (existsSync(join(root, f)) ? read(join(root, f)) : null));

describe('the committed vocabulary', () => {
  it('118 concepts, ids unique, legal-name and the historical flag present', () => {
    const ids = (COMMITTED.concepts as Concept[]).map((c) => c.id);
    expect(ids).toHaveLength(118);
    expect(new Set(ids).size).toBe(118);
    expect(byId('legal-name').term).toBe('legal name');
    expect(byId('organisation-agreement').historical).toBe(true);
    expect(byId('organisation-agreement-record-of-signing').historical).toBe(true);
    expect((COMMITTED.concepts as Concept[]).filter((c) => c.historical).map((c) => c.id).sort())
      .toEqual(['data-protection-contact', 'organisation-agreement', 'organisation-agreement-record-of-signing']);
  });

  it('no committed concept carries `source`', () => {
    for (const c of COMMITTED.concepts as Array<Record<string, unknown>>) expect(Object.keys(c), String(c.id)).not.toContain('source');
  });

  it('the data-protection contact role is dropped: kept as historical, so Help leaves it out', () => {
    expect(byId('data-protection-contact').historical).toBe(true);
  });

  it('the storage consent term is the approved legal texts\' "consent to storage abroad"; the older name is retired', () => {
    const consent = byId('cross-border-storage-consent');
    expect(consent.term).toBe('consent to storage abroad');
    expect(consent.retired.map((r) => r.text)).toEqual(['cross-border storage consent', 'consent to store data in other countries']);
    expect(consent.definition).toBe('Your agreement that your account and records are stored and handled in the places the text describes.');
  });

  it('voice rule 12: a role word in a definition takes a capital (Owner)', () => {
    expect(byId('owner').definition).toBe('Can do everything, including making other members Owners and downloading all records.');
  });

  it('every retired item has a lint rule: a phrase with a pattern and a case flag, or a review with a why', () => {
    const items = (COMMITTED.concepts as Concept[]).flatMap((c) => c.retired.map((r) => ({ id: c.id, ...r }))) as
      Array<{ id: string; text: string; lint?: string; pattern?: unknown; caseSensitive?: unknown; why?: unknown }>;
    expect(items.length).toBeGreaterThan(0);
    for (const r of items) {
      const where = `${r.id}: ${r.text}`;
      expect(['phrase', 'review'], where).toContain(r.lint);
      if (r.lint === 'phrase') {
        expect(typeof r.pattern, where).toBe('string');
        expect(typeof r.caseSensitive, where).toBe('boolean');
      } else {
        expect(typeof r.why === 'string' && r.why.trim().length > 0, where).toBe(true);
      }
    }
  });

  it('definitions are at most 20 words', () => {
    for (const c of COMMITTED.concepts as Concept[]) {
      if (c.definition) expect(c.definition.split(/\s+/).length, c.id).toBeLessThanOrEqual(20);
    }
  });

  it('dashboard is Home; the stages keep their names', () => {
    expect(byId('dashboard').term).toBe('Home');
    expect(byId('dashboard').definition).toBe('Your starting page in this organisation: what is open and, for those who record decisions, the next step.');
    expect(byId('dashboard').retired.map((r) => r.text)).toEqual(['Dashboard']);
    expect(byId('stage-1').term).toBe('Pre-processing');
    expect(byId('stage-2').term).toBe('In-processing');
    expect(byId('stage-3').term).toBe('Post-processing');
  });

  it('no term carries a usage note: none holds ( " or :, and a ; only in the three terms that are two labels', () => {
    for (const c of COMMITTED.concepts as Concept[]) {
      expect(c.term, c.id).not.toMatch(/[(":]/);
      if (c.term.includes(';')) expect(TWO_LABEL_IDS, c.id).toContain(c.id);
    }
    expect(TWO_LABEL_IDS.map((id) => byId(id).term)).toEqual(TWO_LABEL_TERMS);
  });

  it('exactly the 29 concepts named in this test have defineOnFirstUse true; plain words have it false', () => {
    const listed: string[] = PLAN_DEFINE_ON_FIRST_USE;
    expect(listed).toHaveLength(29);
    const trues = (COMMITTED.concepts as Concept[]).filter((c) => c.defineOnFirstUse).map((c) => c.id).sort();
    expect(trues).toEqual([...listed].sort());
    for (const id of ['project', 'organisation', 'question', 'decision', 'member', 'team', 'download-all-records-team-export']) {
      expect(byId(id).defineOnFirstUse, id).toBe(false);
    }
    for (const id of listed) expect(byId(id).definition, id).not.toBeNull();
  });

  it('a plain word has a null definition and a concept may retire nothing', () => {
    expect(byId('team').definition).toBeNull();
    expect(byId('control-types').retired).toEqual([]);
    expect(byId('finding').retired.map((r) => r.text)).toEqual(['shortfall', 'issue']);
    expect((COMMITTED.concepts as Concept[]).filter((c) => c.definition === null)).toHaveLength(16);
    expect(byId('organisation-agreement-record-of-signing').definition).toBeNull();
  });

  it('the committed data/vocabulary.json, ids.ts and terms.ts equal a fresh run of the script', () => {
    const fresh = outputsFor(process.cwd());
    expect(Object.keys(fresh).sort()).toEqual([...OUTPUTS].sort());
    for (const f of OUTPUTS) expect(read(f), `${f} is out of date: run node scripts/vocabulary/generate.mjs`).toBe(fresh[f]);
    expect(VOCABULARY_IDS).toEqual(COMMITTED.concepts.map((c: Concept) => c.id));
    expect(terms.TERM_PERSONAL_DATA_QUESTION_SCOPE_QUESTION.id).toBe('personal-data-question-scope-question');
    expect(terms.TERM_FINDING).toEqual({ id: 'finding', term: 'finding', definition: byId('finding').definition, defineOnFirstUse: true });
  });

  it('properNames: one entry per unique resource title of the running content, first occurrence, file order', () => {
    const running = JSON.parse(read('data/content/index.json')).running;
    const file = `data/content/${running}/assessmentAreas.json`;
    const areas = JSON.parse(read(file));
    const titles: string[] = [];
    for (const c of areas.controls) for (const r of c.resources ?? []) if (!titles.includes(r.title)) titles.push(r.title);
    expect(COMMITTED.properNames.map((p: { text: string }) => p.text)).toEqual(titles);
    expect(COMMITTED.properNames.length).toBe(70);
    expect(COMMITTED.properNames[0].source).toBe(`${file}:controls[0].resources[0].title`);
  });

  it('the vocabulary file holds only concepts and properNames, no absolute path; the derived files say where they come from', () => {
    expect(Object.keys(COMMITTED)).toEqual(['concepts', 'properNames']);
    expect(JSON.stringify(COMMITTED)).not.toMatch(/\/home\/|[A-Za-z]:\\/);
    expect(read('data/vocabulary.json')).toMatch(/^\{\n {2}"concepts": \[/);
    expect(read('data/vocabulary.json').endsWith('}\n')).toBe(true);
    const banner = /^\/\/ Derived from data\/vocabulary\.json; do not edit by hand\. Command: node scripts\/vocabulary\/generate\.mjs\n/;
    expect(read('lib/vocabulary/ids.ts')).toMatch(banner);
    expect(read('lib/vocabulary/terms.ts')).toMatch(banner);
  });

  it('verbatim returns the text unchanged', () => {
    expect(verbatim('legal-text', 'Terms of Service — v1')).toBe('Terms of Service — v1');
    expect(verbatim('giz-credit', '')).toBe('');
  });
});

describe('build checks the vocabulary and derives the files', () => {
  it('is deterministic, writes LF only, and keeps the concepts as they are', () => {
    const v = vocab({}, { id: 'extra', historical: true });
    const a = build(v, [{ text: 'Name', source: 'x' }]);
    expect(build(v, [{ text: 'Name', source: 'x' }])).toEqual(a);
    for (const text of Object.values(a) as string[]) {
      expect(text.endsWith('\n')).toBe(true);
      expect(text).not.toContain('\r');
    }
    expect(JSON.parse(a['data/vocabulary.json'])).toEqual({ concepts: v.concepts, properNames: [{ text: 'Name', source: 'x' }] });
    expect(a['lib/vocabulary/ids.ts']).toContain('  "dash",\n  "extra",\n');
    expect(a['lib/vocabulary/terms.ts']).toContain('export const TERM_EXTRA = { id: "extra", term: "dash", definition: "A definition.", defineOnFirstUse: false } as const satisfies VocabularyEntry;');
  });

  it('the properNames the file holds are replaced, not kept', () => {
    const v = { ...vocab({}), properNames: [{ text: 'Stale', source: 'old' }] };
    expect(JSON.parse(build(v, [])['data/vocabulary.json']).properNames).toEqual([]);
  });

  it('a retired item with no lint rule fails, naming the id and the item', () => {
    fails(() => one({ retired: [{ text: 'foo' }] }), 'dash', 'foo');
  });

  it('a term that holds ( " or : fails, and so does a ; unless the concept is one of the three two-label terms', () => {
    for (const term of ['team (the people)', 'team "x"', 'team: x', 'team; group']) fails(() => one({ term }), 'dash', 'term');
    expect(TWO_LABEL_IDS).toHaveLength(3);
    for (const id of TWO_LABEL_IDS) {
      expect(Object.keys(one({ id, term: 'First label; Second label' }))).toHaveLength(3);
      fails(() => one({ id, term: 'First label; Second label (note)' }), id, 'term');
    }
    expect(Object.keys(one({ term: 'plain words, a dash - and a slash/too' }))).toHaveLength(3);
  });

  it('a defineOnFirstUse concept needs a non-empty definition', () => {
    fails(() => one({ definition: null, defineOnFirstUse: true }), 'dash');
    fails(() => one({ definition: '', defineOnFirstUse: true }), 'dash');
    expect(Object.keys(one({ defineOnFirstUse: true }))).toHaveLength(3);
  });

  it('a duplicate id fails, naming it', () => {
    fails(() => build(vocab({}, {}), []), 'dash');
  });

  it('an id that is not kebab case fails, naming the id', () => {
    for (const id of ['Bad_Id', 'a--b', '-a', '', 'a b']) fails(() => one({ id }), JSON.stringify(id).slice(1, -1));
    fails(() => one({ id: 7 }), '7');
  });

  it('an empty or missing group, concept or term fails, naming the id and the field', () => {
    for (const key of ['group', 'concept', 'term']) {
      fails(() => one({ [key]: '' }), 'dash', key);
      fails(() => one({ [key]: '  ' }), 'dash', key);
      fails(() => build(without(key), []), 'dash', key);
    }
  });

  it('a definition over 20 words, an empty one, or one that is not a text or null fails, naming the id', () => {
    const long = Array.from({ length: 21 }, (_, i) => `w${i}`).join(' ');
    fails(() => one({ definition: long }), 'dash', '21 words');
    expect(Object.keys(one({ definition: long.split(' ').slice(0, 20).join(' ') }))).toHaveLength(3);
    expect(JSON.parse(one({ definition: null })['data/vocabulary.json']).concepts[0].definition).toBeNull();
    for (const bad of ['', ' ', 7, {}]) fails(() => one({ definition: bad }), 'dash', 'definition');
    fails(() => build(without('definition'), []), 'dash', 'definition');
  });

  it('the flags have their types: ownerDecision and defineOnFirstUse are booleans, historical is only true', () => {
    for (const bad of ['true', 1, null]) {
      fails(() => one({ ownerDecision: bad }), 'dash', 'ownerDecision');
      fails(() => one({ defineOnFirstUse: bad }), 'dash', 'defineOnFirstUse');
    }
    fails(() => build(without('ownerDecision'), []), 'dash', 'ownerDecision');
    fails(() => build(without('defineOnFirstUse'), []), 'dash', 'defineOnFirstUse');
    for (const bad of [false, 'yes', 1]) fails(() => one({ historical: bad }), 'dash', 'historical');
    expect(Object.keys(one({ historical: true }))).toHaveLength(3);
  });

  it('retired is a list of objects, each with a non-empty text that no other item of the concept has', () => {
    for (const bad of [null, 'foo', {}]) fails(() => one({ retired: bad }), 'dash', 'retired');
    fails(() => build(without('retired'), []), 'dash', 'retired');
    for (const bad of [null, 'foo', []]) fails(() => one({ retired: [bad] }), 'dash');
    fails(() => one({ retired: [{ text: '', lint: 'review', why: 'w' }] }), 'dash', 'text');
    fails(() => one({ retired: [{ text: 'foo', lint: 'review', why: 'w' }, { text: 'foo', lint: 'review', why: 'x' }] }), 'dash', 'foo');
    expect(Object.keys(one({ retired: [] }))).toHaveLength(3);
  });

  it('a rule is a phrase with a string pattern and a boolean case flag, or a review with a why', () => {
    const rule = (r: Record<string, unknown>) => one({ retired: [{ text: 'foo', ...r }] });
    fails(() => rule({ lint: 'phrase', caseSensitive: false }), 'dash: "foo"', 'pattern');
    fails(() => rule({ lint: 'phrase', pattern: 'foo' }), 'dash: "foo"', 'caseSensitive');
    fails(() => rule({ lint: 'phrase', pattern: 'foo', caseSensitive: 'no' }), 'dash: "foo"', 'caseSensitive');
    fails(() => rule({ lint: 'review' }), 'dash: "foo"', 'why');
    fails(() => rule({ lint: 'review', why: ' ' }), 'dash: "foo"', 'why');
    fails(() => rule({ lint: 'ban', why: 'w' }), 'dash: "foo"', 'phrase', 'review');
    const ok = rule({ lint: 'phrase', pattern: '\\bfoo\\b', caseSensitive: true });
    expect(JSON.parse(ok['data/vocabulary.json']).concepts[0].retired).toEqual([{ text: 'foo', lint: 'phrase', pattern: '\\bfoo\\b', caseSensitive: true }]);
  });

  it('a concept called constructor, or an item called toString, finds no inherited property', () => {
    expect(Object.keys(one({ id: 'constructor', retired: [{ text: 'toString', lint: 'review', why: 'w' }] }))).toHaveLength(3);
    fails(() => one({ id: 'constructor', retired: [{ text: 'toString' }] }), 'constructor', 'toString');
  });

  it('a concept that carries `source` is refused as an unknown key', () => {
    for (const source of ['a record', '', 7]) fails(() => one({ source }), 'dash', 'unknown key "source"');
  });

  it('an unknown key fails naming it, at the top, in a concept and in a rule; a missing optional key is fine', () => {
    fails(() => build({ ...vocab({}), _generated: 'x' }, []), '_generated');
    fails(() => one({ defintion: 'x' }), 'dash', 'defintion');
    fails(() => one({ retired: [{ text: 'foo', lint: 'review', why: 'w', wyh: 'x' }] }), 'wyh');
    fails(() => one({ retired: [{ text: 'foo', lint: 'phrase', pattern: 'p', caseSensitive: true, why: 'x' }] }), 'why');
    expect(Object.keys(build({ concepts: [CONCEPT()] }, []))).toHaveLength(3);
  });

  it('a file that is not an object holding a list of concepts fails', () => {
    for (const bad of [null, [], 'a', {}, { concepts: null }, { concepts: {} }]) fails(() => build(bad, []), 'concepts');
    fails(() => build({ concepts: [null] }, []), 'concept');
  });

  it('a \\u or \\x escape, or a character outside printable ASCII, in a pattern fails naming the concept and the item', () => {
    const gen = (pattern: string) => one({ id: 'x', retired: [{ text: 'foo', lint: 'phrase', pattern, caseSensitive: false }] });
    for (const pattern of ['(?=\\u2060)', '\\u{2060}', '\\x41', '(?=⁠)', 'café', 'a\tb']) fails(() => gen(pattern), 'x: "foo"', 'code point');
    expect(JSON.parse(gen('(?=\\p{Cf})foo')['data/vocabulary.json']).concepts[0].retired[0]).toMatchObject({ pattern: '(?=\\p{Cf})foo' });
  });

  it('a pattern that does not compile with the u flag fails naming the concept and the item', () => {
    const gen = (pattern: string) => one({ id: 'x', retired: [{ text: 'foo', lint: 'phrase', pattern, caseSensitive: false }] });
    for (const pattern of ['\\-foo', '(foo', '\\p{Nope}']) fails(() => gen(pattern), 'x: "foo"', 'u flag');
  });

  it('a resource with no non-empty title fails; a missing or invalid content file fails naming the path', () => {
    const root = mkdtempSync(join(tmpdir(), 'vocab-'));
    try {
      mkdirSync(join(root, 'data/content/9.9.9'), { recursive: true });
      writeFileSync(join(root, 'data/content/index.json'), JSON.stringify({ running: '9.9.9' }));
      const areas = join(root, 'data/content/9.9.9/assessmentAreas.json');
      writeFileSync(areas, JSON.stringify({ controls: [{ id: 'C-1', resources: [{ title: 'Fine' }, { title: '' }] }] }));
      fails(() => readProperNames(root), 'controls[0].resources[1]');
      writeFileSync(areas, '{ not json');
      fails(() => readProperNames(root), 'assessmentAreas.json');
      rmSync(areas);
      fails(() => readProperNames(root), 'assessmentAreas.json');
      writeFileSync(areas, JSON.stringify({ controls: [{ id: 'C-1', resources: [{ title: 'Fine' }, { title: 'Fine' }] }] }));
      expect(readProperNames(root)).toEqual([{ text: 'Fine', source: 'data/content/9.9.9/assessmentAreas.json:controls[0].resources[0].title' }]);
      writeFileSync(areas, JSON.stringify({ controls: {} }));
      fails(() => readProperNames(root), 'assessmentAreas.json', '"controls" is not a list');
      writeFileSync(join(root, 'data/content/index.json'), JSON.stringify({ running: '' }));
      fails(() => readProperNames(root), 'data/content/index.json', '"running"');
    } finally { rmSync(root, { recursive: true, force: true }); }
  });
});

describe('the content files of the wrong shape', () => {
  const SHAPES: Array<[name: string, areas: unknown, needle: string]> = [
    ['areas is null', null, '"controls" is not a list'],
    ['a control is null', { controls: [null] }, 'controls[0] is not an object'],
    ['a control is a text', { controls: [{ resources: [] }, 'C-2'] }, 'controls[1] is not an object'],
    ['resources is an object', { controls: [{ resources: {} }] }, 'controls[0].resources is not a list'],
    ['resources is null', { controls: [{ resources: null }] }, 'controls[0].resources is not a list'],
    ['a resource is null', { controls: [{ resources: [{ title: 'Fine' }, null] }] }, 'controls[0].resources[1]'],
  ];
  const content = (areas: unknown, index: unknown) => (root: string) => {
    mkdirSync(join(root, 'data/content/9.9.9'), { recursive: true });
    writeFileSync(join(root, 'data/content/index.json'), JSON.stringify(index));
    writeFileSync(join(root, 'data/content/9.9.9/assessmentAreas.json'), JSON.stringify(areas));
  };

  it('readProperNames fails with a VocabularyError naming the path, one case per shape', () => {
    const cases = [...SHAPES.map(([name, areas, needle]) => ({ name, areas, index: { running: '9.9.9' }, needle })),
      { name: 'index.json is null', areas: { controls: [] }, index: null, needle: 'data/content/index.json' }];
    for (const { name, areas, index, needle } of cases) {
      const root = mkdtempSync(join(tmpdir(), 'vocab-'));
      try {
        content(areas, index)(root);
        try { fails(() => readProperNames(root), needle); } catch (e) { throw new Error(`${name}: ${(e as Error).message}`); }
      } finally { rmSync(root, { recursive: true, force: true }); }
    }
  });

  it('the command exits 2 with "vocabulary: <path>: <reason>", not a stack trace, and writes nothing', () => {
    for (const [name, areas] of SHAPES) {
      const root = tree((r) => {
        const running = JSON.parse(read(join(r, 'data/content/index.json'))).running;
        writeFileSync(join(r, `data/content/${running}/assessmentAreas.json`), JSON.stringify(areas));
        for (const f of OUTPUTS.slice(1)) writeFileSync(join(r, f), 'stale\n');
      });
      try {
        const before = snapshot(root);
        const r = spawnSync(process.execPath, [join(root, 'scripts/vocabulary/generate.mjs')], { encoding: 'utf8', cwd: root });
        expect(r.status, `${name}: ${r.stderr}`).toBe(2);
        expect(r.stderr, name).toMatch(/^vocabulary: data\/content\/[^:]+\/assessmentAreas\.json: /);
        expect(r.stderr, name).not.toContain('    at ');
        expect(snapshot(root), name).toEqual(before);
      } finally { rmSync(root, { recursive: true, force: true }); }
    }
  });
});

describe('the command', () => {
  const run = (root: string, args: string[] = [], script = join(root, 'scripts/vocabulary/generate.mjs')) =>
    spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', cwd: root });

  it('with no argument, exits 0 and writes the committed bytes', () => {
    const root = tree((r) => { for (const f of OUTPUTS.slice(1)) writeFileSync(join(r, f), 'stale\n'); });
    try {
      const r = run(root);
      expect(r.status, r.stderr).toBe(0);
      expect(snapshot(root)).toEqual(snapshot(process.cwd()));
    } finally { rmSync(root, { recursive: true, force: true }); }
  });

  it('rewrites data/vocabulary.json in its one written form', () => {
    const root = tree((r) => writeFileSync(join(r, 'data/vocabulary.json'), JSON.stringify(COMMITTED)));
    try {
      expect(run(root).status).toBe(0);
      expect(read(join(root, 'data/vocabulary.json'))).toBe(read('data/vocabulary.json'));
    } finally { rmSync(root, { recursive: true, force: true }); }
  });

  it('a vocabulary that breaks a rule exits 2 with a message naming the id; nothing is written', () => {
    const root = tree((r) => {
      const v = JSON.parse(read(join(r, 'data/vocabulary.json')));
      v.concepts[0].definition = Array.from({ length: 21 }, () => 'w').join(' ');
      writeFileSync(join(r, 'data/vocabulary.json'), JSON.stringify(v));
      for (const f of OUTPUTS.slice(1)) writeFileSync(join(r, f), 'stale\n');
    });
    try {
      const before = snapshot(root);
      const r = run(root);
      expect(r.status).toBe(2);
      expect(r.stderr).toMatch(/^vocabulary: .*concept "product"/);
      expect(r.stderr).not.toContain('    at ');
      expect(snapshot(root)).toEqual(before);
    } finally { rmSync(root, { recursive: true, force: true }); }
  });

  it('a term that breaks the term rule exits 2 with a message naming the id; nothing is written', () => {
    for (const term of ['team; group', 'team (the people)', 'team "x"', 'team: x']) {
      const root = tree((r) => {
        const v = JSON.parse(read(join(r, 'data/vocabulary.json')));
        v.concepts.find((c: Concept) => c.id === 'team').term = term;
        writeFileSync(join(r, 'data/vocabulary.json'), JSON.stringify(v));
        for (const f of OUTPUTS.slice(1)) writeFileSync(join(r, f), 'stale\n');
      });
      try {
        const before = snapshot(root);
        const r = run(root);
        expect(r.status, term).toBe(2);
        expect(r.stderr, term).toMatch(/^vocabulary: .*concept "team"/);
        expect(r.stderr).not.toContain('    at ');
        expect(snapshot(root)).toEqual(before);
      } finally { rmSync(root, { recursive: true, force: true }); }
    }
  });

  for (const args of [['--out-dir', '/x'], ['--frobnicate'], ['source.md'], ['']]) {
    it(`an argument (${JSON.stringify(args)}) exits 2, stderr names it, nothing is written`, () => {
      const root = tree();
      try {
        const before = snapshot(root);
        const r = run(root, args);
        expect(r.status).toBe(2);
        expect(r.stderr).toContain('takes no argument');
        if (args[0]) expect(r.stderr).toContain(args[0]);
        expect(snapshot(root)).toEqual(before);
      } finally { rmSync(root, { recursive: true, force: true }); }
    });
  }

  it('a missing or invalid data/vocabulary.json exits 2 with "vocabulary: data/vocabulary.json: <reason>", not a stack trace', () => {
    for (const edit of [(r: string) => rmSync(join(r, 'data/vocabulary.json')), (r: string) => writeFileSync(join(r, 'data/vocabulary.json'), '{ not json')]) {
      const root = tree(edit);
      try {
        const r = run(root);
        expect(r.status).toBe(2);
        expect(r.stderr).toMatch(/^vocabulary: data\/vocabulary\.json: /);
        expect(r.stderr).not.toContain('    at ');
      } finally { rmSync(root, { recursive: true, force: true }); }
    }
  });

  it('runs through a symlinked path (the entry-point check compares real paths)', () => {
    const root = tree((r) => symlinkSync(join(r, 'scripts/vocabulary/generate.mjs'), join(r, 'link.mjs')));
    try {
      const r = run(root, ['--frobnicate'], join(root, 'link.mjs'));
      expect(r.status).toBe(2);
      expect(r.stderr).toContain('--frobnicate');
    } finally { rmSync(root, { recursive: true, force: true }); }
  });

  it('importing the module when argv[1] names no file exits 0 and writes nothing', () => {
    const dir = mkdtempSync(join(tmpdir(), 'vocab-'));
    try {
      const r = spawnSync(process.execPath, ['-e', `import(${JSON.stringify(SCRIPT)})`, 'x'], { encoding: 'utf8', cwd: dir });
      expect(r.status, r.stderr).toBe(0);
      expect(readdirSync(dir)).toEqual([]);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});
