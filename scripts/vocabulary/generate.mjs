// Checks the vocabulary and writes what is derived from it.
//
//   node scripts/vocabulary/generate.mjs
//
// data/vocabulary.json is the vocabulary, and a person edits it by hand. This command reads it, checks every concept
// against the rules below, and writes three files: lib/vocabulary/ids.ts, lib/vocabulary/terms.ts, and
// data/vocabulary.json itself, with its `properNames` list rebuilt from the resource titles of the running content
// (data/content/<running>/assessmentAreas.json) and the whole file in one written form (two-space JSON, LF, a final
// newline). Run it after every edit to the vocabulary or to the running content's resources;
// __tests__/unit/vocabulary-generate.test.ts fails while a committed file differs from a fresh run.
//
// It takes no argument. Exit codes: 0 written; 2 for an argument, an unreadable file or a broken rule, with a message
// `vocabulary: <reason>` that names the concept id. Nothing is written on 2.
//
// The file is `{ "concepts": [...], "properNames": [...] }`. Each concept is
//   { id, group, concept, term, definition, ownerDecision, defineOnFirstUse, historical?, retired }
// and the rules are:
//   - id: kebab case (`^[a-z0-9]+(-[a-z0-9]+)*$`), unique in the file;
//   - group, concept, term: non-empty texts; a term holds no `(`, `"` or `:`, and a `;` only where the concept is one of
//     TWO_LABEL_IDS, the three terms that are two labels joined by "; ";
//   - definition: a non-empty text of at most 20 words, or null; a concept with defineOnFirstUse true needs a text;
//   - ownerDecision, defineOnFirstUse: booleans; historical: absent or true (a concept kept for records that predate
//     a change; Help leaves it out);
//   - retired: a list of the texts the term replaces, each `text` non-empty and unique within the concept, and each
//     with its lint rule: { text, "lint": "phrase", "pattern": "<regex source>", "caseSensitive": <boolean> } or
//     { text, "lint": "review", "why": "<reason>" }.
// A phrase pattern never names a code point (no `\u` or `\x` escape, no character outside printable ASCII), because
// __tests__/unit/font-subsets.test.ts reads every .ts, .tsx, .css, .json and .md file under app/, components/, lib/ and
// data/, outside __tests__, as page copy. The lint shows a template hole (`${…}`), or a masked proper name, to a
// pattern as one format character, so "before a hole" is written `(?=\p{Cf})`. A pattern must compile with the `u`
// flag. A key not named here is an error; so is a missing required one.

import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = fileURLToPath(new URL('../..', import.meta.url));
const VOCABULARY_PATH = 'data/vocabulary.json';
const IDS_PATH = 'lib/vocabulary/ids.ts';
const TERMS_PATH = 'lib/vocabulary/terms.ts';
const BANNER = `// Derived from ${VOCABULARY_PATH}; do not edit by hand. Command: node scripts/vocabulary/generate.mjs`;
const ID_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const MAX_DEFINITION_WORDS = 20;
const FILE_KEYS = ['concepts', 'properNames'];
const CONCEPT_KEYS = ['id', 'group', 'concept', 'term', 'definition', 'ownerDecision', 'defineOnFirstUse', 'historical', 'retired'];
/** Characters a term never holds: they would put a usage note in it. */
const NOT_IN_A_TERM = ['(', '"', ':'];
/** The concepts whose term is two labels joined by "; ", each label shown on its own on a screen. */
export const TWO_LABEL_IDS = ['decided-by-entered-by', 'withdraw-reopen-a-finding', 'follow-up-list'];
const REQUIRED_KEYS = ['id', 'group', 'concept', 'term', 'definition', 'ownerDecision', 'defineOnFirstUse', 'retired'];

/**
 * @typedef {{ text: string, lint: 'phrase', pattern: string, caseSensitive: boolean } | { text: string, lint: 'review', why: string }} RetiredItem
 * @typedef {{ id: string, group: string, concept: string, term: string, definition: string | null, ownerDecision: boolean,
 *   defineOnFirstUse: boolean, historical?: true, retired: RetiredItem[] }} Concept
 * @typedef {{ text: string, source: string }} ProperName
 */

/** A broken rule or an unreadable file. The command line turns it into exit code 2. */
export class VocabularyError extends Error {
  /** @param {string} message */
  constructor(message) {
    super(message);
    this.name = 'VocabularyError';
  }
}

const isPlainObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const reason = (error) => (error.code === 'ENOENT' ? 'no such file' : error.code === 'EISDIR' ? 'is a directory' : error.message);

/** @param {string} root @param {string} file */
function readJson(root, file) {
  try {
    return JSON.parse(readFileSync(join(root, file), 'utf8'));
  } catch (error) {
    throw new VocabularyError(`${file}: ${reason(error)}`);
  }
}

/** @param {Record<string, unknown>} object @param {string[]} allowed @param {string} where */
function onlyKeys(object, allowed, where) {
  for (const key of Object.keys(object)) {
    if (!allowed.includes(key)) throw new VocabularyError(`${where}: unknown key "${key}"`);
  }
}

/**
 * One entry per unique resource title of the running content, in file order.
 * @param {string} root
 * @returns {ProperName[]}
 */
export function readProperNames(root) {
  const indexFile = 'data/content/index.json';
  const index = readJson(root, indexFile);
  const running = isPlainObject(index) ? index.running : undefined;
  if (!isText(running)) throw new VocabularyError(`${indexFile}: "running" is not a version string`);
  const file = `data/content/${running}/assessmentAreas.json`;
  const areas = readJson(root, file);
  if (!isPlainObject(areas) || !Array.isArray(areas.controls)) throw new VocabularyError(`${file}: "controls" is not a list`);
  const names = [];
  const seen = new Set();
  areas.controls.forEach((control, i) => {
    if (!isPlainObject(control)) throw new VocabularyError(`${file}: controls[${i}] is not an object`);
    if (control.resources !== undefined && !Array.isArray(control.resources)) {
      throw new VocabularyError(`${file}: controls[${i}].resources is not a list`);
    }
    (control.resources ?? []).forEach((resource, j) => {
      if (!isPlainObject(resource) || !isText(resource.title)) throw new VocabularyError(`${file}: controls[${i}].resources[${j}] has no title`);
      if (seen.has(resource.title)) return;
      seen.add(resource.title);
      names.push({ text: resource.title, source: `${file}:controls[${i}].resources[${j}].title` });
    });
  });
  return names;
}

/** @param {Record<string, unknown>} item @param {string} where */
function checkRule(item, where) {
  if (item.lint === 'phrase') {
    onlyKeys(item, ['text', 'lint', 'pattern', 'caseSensitive'], `lint rule for ${where}`);
    if (typeof item.pattern !== 'string' || typeof item.caseSensitive !== 'boolean') {
      throw new VocabularyError(`lint rule for ${where}: a "phrase" rule needs a string "pattern" and a boolean "caseSensitive"`);
    }
    // An unescaped `\u` or `\x` (an even run of backslashes before it is literal backslashes), or any character
    // outside printable ASCII, names a code point; see the header.
    if (/(^|[^\\])(\\\\)*\\[ux]/.test(item.pattern) || /[^\x20-\x7e]/.test(item.pattern)) {
      throw new VocabularyError(`lint rule for ${where}: the pattern names a code point (a \\u or \\x escape, or a character outside printable ASCII)`);
    }
    try {
      new RegExp(item.pattern, 'u');
    } catch (error) {
      throw new VocabularyError(`lint rule for ${where}: the pattern does not compile with the u flag: ${reason(error)}`);
    }
    return;
  }
  if (item.lint === 'review') {
    onlyKeys(item, ['text', 'lint', 'why'], `lint rule for ${where}`);
    if (!isText(item.why)) throw new VocabularyError(`lint rule for ${where}: a "review" rule needs a "why"`);
    return;
  }
  throw new VocabularyError(`${where} has no lint rule: "lint" must be "phrase" or "review"`);
}

/** @param {unknown} value @returns {asserts value is Concept} */
function checkConcept(value) {
  if (!isPlainObject(value)) throw new VocabularyError('a concept must be an object');
  const c = /** @type {Record<string, any>} */ (value);
  const name = `concept "${c.id}"`;
  if (typeof c.id !== 'string' || !ID_PATTERN.test(c.id)) throw new VocabularyError(`${name}: the id is not kebab case`);
  onlyKeys(c, CONCEPT_KEYS, name);
  for (const key of REQUIRED_KEYS) if (!Object.hasOwn(c, key)) throw new VocabularyError(`${name}: "${key}" is missing`);
  for (const key of ['group', 'concept', 'term']) {
    if (!isText(c[key])) throw new VocabularyError(`${name}: ${key} must be a non-empty text`);
  }
  if (c.definition !== null) {
    if (!isText(c.definition)) throw new VocabularyError(`${name}: the definition must be a non-empty text or null`);
    const words = c.definition.trim().split(/\s+/).length;
    if (words > MAX_DEFINITION_WORDS) throw new VocabularyError(`${name}: the definition has ${words} words, over ${MAX_DEFINITION_WORDS}`);
  }
  const banned = NOT_IN_A_TERM.find((ch) => c.term.includes(ch));
  if (banned) throw new VocabularyError(`${name}: the term must not hold ${banned}`);
  if (c.term.includes(';') && !TWO_LABEL_IDS.includes(c.id)) {
    throw new VocabularyError(`${name}: the term holds ";", which only the terms of ${TWO_LABEL_IDS.join(', ')} may`);
  }
  for (const key of ['ownerDecision', 'defineOnFirstUse']) {
    if (typeof c[key] !== 'boolean') throw new VocabularyError(`${name}: ${key} must be true or false`);
  }
  if (c.defineOnFirstUse && c.definition === null) throw new VocabularyError(`${name}: defineOnFirstUse is true but there is no definition`);
  if (Object.hasOwn(c, 'historical') && c.historical !== true) throw new VocabularyError(`${name}: historical is either absent or true`);
  if (!Array.isArray(c.retired)) throw new VocabularyError(`${name}: retired must be a list`);
  const texts = new Set();
  for (const item of c.retired) {
    if (!isPlainObject(item)) throw new VocabularyError(`${name}: each retired item must be an object`);
    if (!isText(item.text)) throw new VocabularyError(`${name}: a retired item needs a non-empty text`);
    if (texts.has(item.text)) throw new VocabularyError(`${name}: "${item.text}" is retired twice`);
    texts.add(item.text);
    checkRule(item, `${c.id}: "${item.text}"`);
  }
}

/** @param {unknown} vocabulary @returns {Concept[]} */
function checkVocabulary(vocabulary) {
  if (!isPlainObject(vocabulary) || !Array.isArray(/** @type {any} */ (vocabulary).concepts)) {
    throw new VocabularyError('the vocabulary must be an object with a "concepts" list');
  }
  const v = /** @type {Record<string, any>} */ (vocabulary);
  onlyKeys(v, FILE_KEYS, 'the vocabulary');
  const ids = new Set();
  for (const concept of v.concepts) {
    checkConcept(concept);
    if (ids.has(concept.id)) throw new VocabularyError(`concept "${concept.id}": the id is used twice`);
    ids.add(concept.id);
  }
  return v.concepts;
}

/** @param {Concept[]} concepts */
function emitIds(concepts) {
  const ids = concepts.map((c) => `  ${JSON.stringify(c.id)},`).join('\n');
  return `${BANNER}\n\nexport const VOCABULARY_IDS = [\n${ids}\n] as const;\n\nexport type VocabularyId = (typeof VOCABULARY_IDS)[number];\n`;
}

/** @param {Concept[]} concepts */
function emitTerms(concepts) {
  const lines = concepts.map((c) => {
    const name = `TERM_${c.id.replace(/-/g, '_').toUpperCase()}`;
    return `export const ${name} = { id: ${JSON.stringify(c.id)}, term: ${JSON.stringify(c.term)}, definition: ${JSON.stringify(c.definition)}, defineOnFirstUse: ${c.defineOnFirstUse} } as const satisfies VocabularyEntry;`;
  });
  return `${BANNER}\n\nimport type { VocabularyEntry } from './types';\n\n${lines.join('\n')}\n`;
}

/**
 * Check a vocabulary and derive the three files from it. The concepts are written back as they are; `properNames`
 * replaces whatever list the vocabulary holds. Throws VocabularyError, naming the concept, when a rule is broken.
 * @param {unknown} vocabulary the parsed data/vocabulary.json
 * @param {ProperName[]} properNames
 * @returns {Record<string, string>} repository-relative path to file content
 */
export function build(vocabulary, properNames) {
  const concepts = checkVocabulary(vocabulary);
  return {
    [VOCABULARY_PATH]: `${JSON.stringify({ concepts, properNames }, null, 2)}\n`,
    [IDS_PATH]: emitIds(concepts),
    [TERMS_PATH]: emitTerms(concepts),
  };
}

/**
 * What the command would write for the repository at `root`.
 * @param {string} root
 */
export const outputsFor = (root) => build(readJson(root, VOCABULARY_PATH), readProperNames(root));

function main() {
  const args = process.argv.slice(2);
  if (args.length > 0) throw new VocabularyError(`the command takes no argument; got ${args.map((a) => JSON.stringify(a)).join(' ')}`);
  const outputs = outputsFor(REPO_ROOT);
  for (const [relative, content] of Object.entries(outputs)) {
    const target = join(REPO_ROOT, relative);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
}

if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  try {
    main();
  } catch (error) {
    if (!(error instanceof VocabularyError)) throw error;
    console.error(`vocabulary: ${error.message}`);
    process.exit(2);
  }
}
