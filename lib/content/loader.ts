import { type CONTENT_BUNDLE_FILES, hashBundleFiles } from '@/lib/content/bundleHash';
import type { DevelopmentStage } from '@prisma/client';
import { readContentBytes, readContentIndex } from '@/lib/content/root';
import { SEMVER_RE } from '@/lib/content/semver';
import { AppError } from '@/lib/http/errors';
import type {
  ContentArea, ContentControl, ContentDescriptions, ContentIndexFile, ContentModule, ContentQuestion, ContentSemver, DocumentHelpFile, LoadedContent,
  LoadedQuestion, QuestionType, ReasonCodeEntry,
} from '@/types/content';
import { DOCUMENT_TYPES, type ScopeAnswer, type Stage } from '@/types/record';

/**
 * Load a content version and look up its questions, areas, controls and reason codes (FR-CNT-01 to 04, 06, 07).
 *
 * The only way a version's files reach the product. Bytes come from `lib/content/root` and nowhere else, so the
 * build trace stays literal and a test can swap in the fixture bundle. Nothing
 * here touches the file system or builds a path: the version name is checked first, and `root` checks the
 * file name again.
 */

type BundleFile = (typeof CONTENT_BUNDLE_FILES)[number];
type Read = (file: BundleFile) => Uint8Array;
type Json = Record<string, unknown>;

/** Stage order of the question bank (7.1.6): a stage's questions are numbered from 0 in this walk. */
const STAGES: readonly Stage[] = ['pre-processing', 'in-processing', 'post-processing'];
/** The one value a condition may carry: the question applies unless the gate answer is "no". */
const CONDITION_VALUE = 'yes' as const satisfies ScopeAnswer;
/** Every `QuestionType`, typed as a record so a type added to or removed from it fails the build. */
const QUESTION_TYPES = { 'likert-5': true, checklist: true, gate: true } as const satisfies Record<QuestionType, true>;
/** The `DevelopmentStage` enum's values; typed as a record so a value added to or removed from the enum fails the build. */
const DEVELOPMENT_STAGE_SET = { concept: true, development: true, testing: true, deployed: true, retired: true } as const satisfies Record<DevelopmentStage, true>;
const DEVELOPMENT_STAGES = Object.keys(DEVELOPMENT_STAGE_SET) as DevelopmentStage[];
const REASON_STATUSES = ['not_applicable', 'not_yet'] as const satisfies readonly ReasonCodeEntry['status'][];

const cache = new Map<ContentSemver, LoadedContent>();

const isRecord = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Freezes plain objects, lists and the objects held in maps, all the way down, so one caller cannot change what
 * every request reads. A frozen `Map` still accepts `set`; the maps are typed `ReadonlyMap`, which stops that.
 */
function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const inner of value instanceof Map ? value.values() : Object.values(value)) deepFreeze(inner);
  }
  return value;
}

/**
 * Builds the loaded form of a version from a reader of its five hashed files. Pure: it reads nothing but
 * through `read`, each file at most once, so the hash describes the very bytes that were parsed. The loader
 * calls it with the content root's reader; the content check (`lib/content/validate.ts`, scripts and tests
 * only) calls it over any directory, so there is one parser of a version.
 *
 * It checks the structure the product relies on and nothing about wording: text that is not UTF-8 or not JSON,
 * a file of the wrong shape, a stage missing or extra, a repeated or missing id, a module without a
 * title, a question without text or of a type outside `QuestionType`, a reason code with an unknown status,
 * a documentHelp.json missing one of the three document types or carrying another key, and a question whose
 * condition has a value other than "yes" or does not name a gate question all throw,
 * naming the version and what is wrong. A version that cannot be read whole is a defect of the deployment, never
 * something to serve in part, and a failed build is not cached. The rules about content (lengths, sign-offs,
 * `meta.version`, which control an area lists) are the content check's, not the loader's.
 *
 * The result is frozen, because it is shared by every request of the process.
 */
export function buildLoadedContent(semver: ContentSemver, read: Read): LoadedContent {
  const fail = (what: string, cause?: unknown): never => {
    throw new Error(`content ${semver}: ${what}`, cause === undefined ? undefined : { cause });
  };
  const bytes = new Map<BundleFile, Uint8Array>();
  const once: Read = (file) => {
    let b = bytes.get(file);
    if (b === undefined) {
      b = read(file);
      bytes.set(file, b);
    }
    return b;
  };
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const parse = (file: BundleFile): unknown => {
    const raw = once(file);
    try {
      return JSON.parse(decoder.decode(raw));
    } catch (e) {
      return fail(`${file} is not valid UTF-8 JSON`, e);
    }
  };
  const record = (v: unknown, where: string): Json => (isRecord(v) ? v : fail(`${where} is not an object`));
  const list = (v: unknown, where: string): unknown[] => (Array.isArray(v) ? v : fail(`${where} is not a list`));
  const idOf = (item: Json, where: string): string =>
    typeof item.id === 'string' && item.id !== '' ? item.id : fail(`${where} has no id`);
  const byId = <T>(items: readonly unknown[], where: string): Map<string, T> => {
    const out = new Map<string, T>();
    for (const item of items) {
      const id = idOf(record(item, where), where);
      if (out.has(id)) fail(`${where} id ${id} appears twice`);
      out.set(id, item as T);
    }
    return out;
  };

  const contentHash = hashBundleFiles(once);

  const stages = record(record(parse('questionBank.json'), 'questionBank.json').stages, 'questionBank.json stages');
  for (const key of Object.keys(stages)) if (!STAGES.includes(key as Stage)) fail(`questionBank.json has an unknown stage ${key}`);
  const questions: LoadedQuestion[] = [];
  const moduleIds = new Set<string>();
  const textOf = (v: unknown): string | null => (typeof v === 'string' ? v : null);
  const modules: Array<ContentDescriptions['modules'][number]> = [];
  for (const stage of STAGES) {
    if (!Object.hasOwn(stages, stage)) fail(`questionBank.json has no stage ${stage}`);
    let order = 0;
    for (const m of list(record(stages[stage], `stage ${stage}`).modules, `stage ${stage} modules`)) {
      const mod = record(m, `stage ${stage} module`) as unknown as ContentModule & Json;
      const moduleId = idOf(mod, `stage ${stage} module`);
      if (moduleIds.has(moduleId)) fail(`module id ${moduleId} appears twice`);
      moduleIds.add(moduleId);
      if (typeof mod.title !== 'string') fail(`module ${moduleId} has no title`);
      modules.push({ id: moduleId, title: mod.title, description: textOf(mod.description), momentsOfBias: mod.momentsOfBias ?? null });
      for (const q of list(mod.questions, `module ${moduleId} questions`)) {
        const qid = idOf(record(q, `module ${moduleId} question`), `module ${moduleId} question`);
        const { text, type } = q as Json;
        if (typeof text !== 'string') fail(`question ${qid} has no text`);
        if (typeof type !== 'string' || !Object.hasOwn(QUESTION_TYPES, type)) fail(`question ${qid} has an unknown type`);
        questions.push({ ...(q as ContentQuestion), stage, moduleId, moduleTitle: mod.title, order: order++ });
      }
    }
  }
  const questionMap = byId<LoadedQuestion>(questions, 'question');
  for (const q of questions) {
    if (q.condition === undefined) continue;
    const cond: unknown = q.condition;
    if (!isRecord(cond) || cond.value !== CONDITION_VALUE) fail(`question ${q.id} has a condition whose value is not "${CONDITION_VALUE}"`);
    const gate = questionMap.get(q.condition.questionId);
    if (gate === undefined || gate.type !== 'gate') fail(`question ${q.id} has a condition on ${String(q.condition.questionId)}, which is not a gate question`);
  }

  const areaFile = record(parse('assessmentAreas.json'), 'assessmentAreas.json');
  const areas = byId<ContentArea>(list(areaFile.areas, 'assessmentAreas.json areas'), 'area');
  const controls = byId<ContentControl>(list(areaFile.controls, 'assessmentAreas.json controls'), 'control');

  const codes = list(record(parse('reasonCodes.json'), 'reasonCodes.json').codes, 'reasonCodes.json codes');
  const seenCodes = new Set<string>();
  for (const c of codes) {
    const entry = record(c, 'reasonCodes.json code');
    if (typeof entry.code !== 'string' || entry.code === '') fail('a reason code has no code');
    if (seenCodes.has(entry.code as string)) fail(`reason code ${entry.code as string} appears twice`);
    seenCodes.add(entry.code as string);
    if (typeof entry.status !== 'string' || !(REASON_STATUSES as readonly string[]).includes(entry.status)) fail(`reason code ${entry.code as string} has an unknown status`);
  }

  const documentHelp = record(parse('documentHelp.json'), 'documentHelp.json');
  for (const type of DOCUMENT_TYPES) if (!Object.hasOwn(documentHelp, type)) fail(`documentHelp.json has no ${type}`);
  for (const [type, line] of Object.entries(documentHelp)) {
    if (!(DOCUMENT_TYPES as readonly string[]).includes(type)) fail(`documentHelp.json has an unknown key ${type}`);
    if (typeof line !== 'string') fail(`documentHelp.json ${type} is not text`);
  }

  const config = record(parse('projectConfig.json'), 'projectConfig.json');
  // A misspelt switch would load as absent and silently leave G6/G7 off, ignoring the expert sign-off it stands for,
  // so an unknown key fails the load, named.
  for (const key of Object.keys(config)) if (!PROJECT_CONFIG_KEYS.includes(key)) fail(`projectConfig.json has an unknown key ${key}`);
  let stageApplicability: LoadedContent['stageApplicability'] = null;
  if (Object.hasOwn(config, 'stageApplicability')) {
    const table = record(config.stageApplicability, 'projectConfig.json stageApplicability');
    for (const key of Object.keys(table)) if (!(DEVELOPMENT_STAGES as string[]).includes(key)) fail(`projectConfig.json stageApplicability has an unknown development stage ${key}`);
    const out = {} as Record<DevelopmentStage, readonly Stage[]>;
    for (const d of DEVELOPMENT_STAGES) {
      if (!Object.hasOwn(table, d)) fail(`projectConfig.json stageApplicability has no development stage ${d}`);
      const applies = list(table[d], `projectConfig.json stageApplicability ${d}`);
      if (applies.length === 0) fail(`projectConfig.json stageApplicability ${d} is empty`);
      for (const s of applies) {
        if (!STAGES.includes(s as Stage)) fail(`projectConfig.json stageApplicability ${d} has an unknown stage ${JSON.stringify(s)}`);
      }
      if (new Set(applies).size !== applies.length) fail(`projectConfig.json stageApplicability ${d} repeats a stage`);
      out[d as DevelopmentStage] = applies as Stage[];
    }
    stageApplicability = out;
  }
  if (Object.hasOwn(config, 'controlSuggestionsApproved') && config.controlSuggestionsApproved !== true) {
    fail('projectConfig.json controlSuggestionsApproved is not true (leave it out to keep controls hidden)');
  }

  return deepFreeze({
    semver,
    contentHash,
    questions: questionMap,
    areas,
    controls,
    reasonCodes: codes as ReasonCodeEntry[],
    documentHelp: documentHelp as DocumentHelpFile,
    descriptions: {
      platform: textOf(config.description),
      stages: STAGES.map((stage) => {
        const s = isRecord(areaFile.stages) && isRecord(areaFile.stages[stage]) ? areaFile.stages[stage] : {};
        return { stage, label: textOf(s.label), description: textOf(s.description) };
      }),
      modules,
    },
    stageApplicability,
    controlSuggestionsApproved: config.controlSuggestionsApproved === true,
  });
}

/** Every key projectConfig.json may hold: the six descriptive ones every bundle carries, and the two switches (`stageApplicability`, `controlSuggestionsApproved`). */
const PROJECT_CONFIG_KEYS: readonly string[] = [
  'projectName', 'version', 'institution', 'description', 'principlesSource', 'principlesSourceUrl', 'stageApplicability', 'controlSuggestionsApproved',
];

const refused = (): AppError => new AppError(500, 'unknown_content_version');
const isSemver = (v: unknown): v is ContentSemver => typeof v === 'string' && SEMVER_RE.test(v);

/**
 * The shape of `index.json`: an object whose `running` is a string and whose `versions` is a list of strings (a list,
 * not a string: `'5.0.0-rc1'.includes('5.0.0')` is true). A file that is not, or that is not JSON at all (`readIndex`),
 * is a defect of the deployment, so it is a plain Error that names the file. `toResponse` (lib/http/toResponse.ts)
 * logs it and answers 500 `internal_error` with a support reference, the same reference as its REQUEST_FAILED log line.
 * `unknown_content_version` is for a well-formed index that does not list the name asked for.
 */
function checkedIndex(raw: unknown): ContentIndexFile {
  if (!isRecord(raw)) throw new Error('content index.json: not an object');
  if (typeof raw.running !== 'string') throw new Error('content index.json: running is not a string');
  if (!Array.isArray(raw.versions) || raw.versions.some((v) => typeof v !== 'string')) {
    throw new Error('content index.json: versions is not a list of strings');
  }
  if (raw.fieldMaps !== undefined) {
    if (!isRecord(raw.fieldMaps)) throw new Error('content index.json: fieldMaps is not an object');
    for (const [semver, hash] of Object.entries(raw.fieldMaps)) {
      if (!raw.versions.includes(semver)) throw new Error(`content index.json: fieldMaps names ${semver}, which versions does not list`);
      if (hash !== null && !(typeof hash === 'string' && /^[0-9a-f]{64}$/.test(hash))) throw new Error(`content index.json: fieldMaps ${semver} is neither a hash nor null`);
    }
  }
  return raw as unknown as ContentIndexFile;
}

/**
 * `index.json`, read and checked. `readContentIndex` parses the file itself (`lib/content/root.ts`), so a truncated
 * or hand-broken file arrives as a bare `SyntaxError` that names no file; only that error is renamed, with the parse
 * error kept as its cause. Any other error (the file missing or unreadable) passes through unchanged.
 */
function readIndex(): ContentIndexFile {
  let raw: unknown;
  try {
    raw = readContentIndex();
  } catch (e) {
    if (e instanceof SyntaxError) throw new Error('content index.json: not valid JSON', { cause: e });
    throw e;
  }
  return checkedIndex(raw);
}

/**
 * Whether a version has document field maps of its own, and the hash they must have: absent where it keeps the frozen maps, null
 * while the version is not released. The running version is released, so its maps without a hash are a defect of the deployment.
 */
export function ownFieldMaps(semver: ContentSemver): { hash: string | null } | null {
  const { fieldMaps, running } = readIndex();
  if (fieldMaps === undefined || !Object.hasOwn(fieldMaps, semver)) return null;
  const hash = fieldMaps[semver];
  if (hash === null && semver === running) throw new Error(`content index.json: the running version ${semver} has field maps without a hash`);
  return { hash };
}

/** A version that is a semver and is listed in the (already checked) index, built once per process. */
function loadListed(semver: ContentSemver, index: ContentIndexFile): LoadedContent {
  if (!isSemver(semver) || !index.versions.includes(semver)) throw refused();
  const cached = cache.get(semver);
  if (cached !== undefined) return cached;
  const loaded = buildLoadedContent(semver, (file) => readContentBytes(semver, file));
  cache.set(semver, loaded);
  return loaded;
}

/**
 * Any listed version, read once per process (the files cannot change under a running server, and a new
 * content version ships as a new deployment). `semver` may come from a database column or a request, so it is
 * checked against the semver pattern, which reads nothing, and then against the versions `index.json` lists;
 * anything else answers `unknown_content_version` (500: no caller can fix a version the product does not hold).
 * The message is the code alone, because a response carries it and the value is not ours to echo. A malformed
 * `index.json` is not that case: see `checkedIndex`.
 */
export function loadContent(semver: ContentSemver): LoadedContent {
  if (!isSemver(semver)) throw refused();
  return loadListed(semver, readIndex());
}

/**
 * Every content version this deployment lists, newest first (major, minor and patch compared as numbers, then the text): what a sealed
 * document reads to name an area its seal's content no longer holds. Each is loaded as `loadContent`
 * loads it.
 */
export function listedContents(): LoadedContent[] {
  const index = readIndex();
  const parts = (v: string) => (/^(\d+)\.(\d+)\.(\d+)/.exec(v) ?? []).slice(1, 4).map(Number);
  const newestFirst = [...index.versions].sort((a, b) => {
    const [x, y] = [parts(a), parts(b)];
    for (let i = 0; i < 3; i += 1) if (x[i] !== y[i]) return (y[i] ?? 0) - (x[i] ?? 0);
    return a < b ? 1 : a > b ? -1 : 0;
  });
  return newestFirst.map((v) => loadListed(v as ContentSemver, index));
}

/** The version `index.json` names as running; the file is read once per call, every save runs this. */
export function runningContent(): LoadedContent {
  const index = readIndex();
  return loadListed(index.running, index);
}

/** A stage's questions in module order, then file order; `order` runs 0, 1, 2, ... (7.1.6). Throws for a stage the content cannot have. */
export function questionsInStage(c: LoadedContent, stage: Stage): LoadedQuestion[] {
  // A stage cast from a URL segment or a column is a programming error; an empty list would show a researcher an empty stage.
  if (!STAGES.includes(stage)) throw new Error(`questionsInStage: unknown stage ${JSON.stringify(String(stage))}`);
  return [...c.questions.values()].filter((q) => q.stage === stage);
}

/**
 * The words of every main reason a listed version holds, by code: the running version's, else the newest's that has it. An answer
 * keeps the code it was saved with, so a page that names one reads this: the running version may offer it no more.
 */
export function reasonLabels(): Record<string, string> {
  const labels: Record<string, string> = {};
  for (const c of [runningContent(), ...listedContents()]) for (const r of c.reasonCodes) labels[r.code] ??= r.label;
  return labels;
}

/**
 * FR-CNT-04: a question with a `condition` on the gate applies when the gate's current scope answer is
 * `'yes'` or `'not_sure'`, and also while the gate has no answer (`null`): missing a consent question is worse
 * than answering one too many. So only a recorded `'yes'` or `'no'` is compared with the
 * condition; any other value a caller passes (`null`, `'not_sure'`, or an unset value that slipped past the
 * type) leaves the question showing. A question the content lacks never applies.
 */
export function questionApplies(c: LoadedContent, questionId: string, gate: ScopeAnswer | null): boolean {
  const q = c.questions.get(questionId);
  if (q === undefined) return false;
  if (q.condition === undefined) return true;
  if (gate !== 'yes' && gate !== 'no') return true;
  return gate === q.condition.value;
}
