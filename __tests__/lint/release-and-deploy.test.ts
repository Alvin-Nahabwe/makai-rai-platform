import { afterAll, describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { load as loadYaml } from 'js-yaml';

/**
 * Releases are built in CI and deployed by digest.
 *
 * The production host used to build its own image from a checkout
 * (`docker compose up -d --build`), so what ran was whatever the host's cache,
 * registry and network produced that minute, and no digest said which commit it
 * was. Now `release.yml` builds the `runner` and `migrator` targets on a tag,
 * pushes them to ghcr.io and writes both digests into the release body; the
 * compose file takes each image reference from the environment and has no
 * `build:`; `image-scan.yml` scans those digests, and the third-party ones,
 * every day.
 *
 * Five obligations ride on the workflows, and each has a test below:
 *   P1  only the release job can write packages and contents, bar one named exception
 *       (ci.yml#security-txt-renewal).
 *   P2  every action is pinned by commit SHA.
 *   P3  a release builds only when the tag equals package.json's version and the
 *       tagged commit is on main.
 *   P4  the server's pull credential (owner step, no code here).
 *   P5  Compose refuses to start without an image reference.
 *
 * Two ways of reading a workflow, each used where it is right. What the YAML
 * MEANS (who may write, which events start the workflow) is read from the
 * parsed document with `js-yaml`, an exact devDependency: quoting, flow style,
 * anchors, aliases and a value on the next line are all the parser's problem,
 * not a regular expression's. What the text SAYS (the shell inside a `run:`, a
 * pinned `uses:` line, a digest that must not appear even in a comment) is read
 * from the file's lines, as `dependency-surveillance` and `ci-env-completeness`
 * read ci.yml. Every line-based parse is asserted non-empty, and comment lines
 * are removed first except where a comment is the thing being forbidden.
 *
 * Where a workflow step is plain shell with a decision in it (the tag check, the
 * main check, the image list), the step's own script is run here against a
 * scratch repository, so the test proves what the line does and not only that it
 * is there. What no test can prove is the registry round trip and Trivy's own
 * verdict; the first release run and the first scan run are that proof.
 */

const REPO_ROOT = join(__dirname, '../..');
const WORKFLOWS_DIR = '.github/workflows';
const CI = `${WORKFLOWS_DIR}/ci.yml`;
const RELEASE = `${WORKFLOWS_DIR}/release.yml`;
const IMAGE_SCAN = `${WORKFLOWS_DIR}/image-scan.yml`;
const POSTGRES_IGNORE = '.github/trivy/postgres.trivyignore.yaml';
const COMPOSE = 'docker/docker-compose.prod.yml';
const DOCKERFILE = 'docker/Dockerfile';
const DEPLOYMENT = 'docs/runbooks/deployment.md';
const BACKUP_RESTORE = 'docs/runbooks/backup-restore.md';
const TROUBLESHOOTING = 'docs/runbooks/troubleshooting.md';

function read(rel: string): string {
  expect(existsSync(join(REPO_ROOT, rel)), `${rel} should exist`).toBe(true);
  return readFileSync(join(REPO_ROOT, rel), 'utf8');
}

/** The file's lines with comment-only lines removed. */
function withoutComments(src: string): string[] {
  return src.split('\n').filter((l) => !/^\s*#/.test(l));
}

/** The lines nested under `lines[at]`: blank, or indented deeper than it. */
function nestedUnder(lines: string[], at: number): string[] {
  const indent = lines[at].match(/^ */)![0].length;
  const out: string[] = [];
  for (let i = at + 1; i < lines.length; i += 1) {
    if (lines[i].trim() !== '' && lines[i].match(/^ */)![0].length <= indent) break;
    out.push(lines[i]);
  }
  return out;
}

/** The body of the top-level (column 0) key `key`, or undefined. */
function topLevel(lines: string[], key: string): string[] | undefined {
  const at = lines.findIndex((l) => new RegExp(`^${key}:`).test(l));
  return at === -1 ? undefined : nestedUnder(lines, at);
}

/** `key: value` lines at exactly `indent` spaces, as a map. Quotes are removed. */
function mapAt(lines: string[], indent: number): Record<string, string> {
  const out: Record<string, string> = {};
  for (const l of lines) {
    const m = new RegExp(`^ {${indent}}([A-Za-z0-9_-]+):\\s*(.*)$`).exec(l);
    if (m) out[m[1]] = m[2].replace(/\s+#.*$/, '').trim().replace(/^(['"])(.*)\1$/, '$2');
  }
  return out;
}

/**
 * A job or service header at two spaces: any YAML-valid id (upper case, a leading
 * underscore) and a trailing comment. A header this misses would fold that job's
 * lines into the previous job, which is how a write grant could hide.
 */
const JOB_HEADER = /^ {2}([A-Za-z_][A-Za-z0-9_-]*):\s*(#.*)?$/;

interface Step {
  name: string;
  uses: string | undefined;
  cond: string | undefined;
  env: Record<string, string>;
  withs: Record<string, string>;
  /** The `run:` script, dedented. Empty for a `uses:` step. */
  run: string;
}

interface Job {
  id: string;
  needs: string[];
  steps: Step[];
}

interface Workflow {
  file: string;
  lines: string[];
  env: Record<string, string>;
  jobs: Job[];
}

function parseStep(chunk: string[]): Step {
  // `      - name: X` is a key at column 8 like the rest of the step.
  const lines = chunk.map((l, i) => (i === 0 ? l.replace(/^( {6})- /, '$1  ') : l));
  const keys = mapAt(lines, 8);
  const sub = (key: string): string[] => {
    const at = lines.findIndex((l) => new RegExp(`^ {8}${key}:\\s*$`).test(l));
    return at === -1 ? [] : nestedUnder(lines, at);
  };
  let run = '';
  const runAt = lines.findIndex((l) => /^ {8}run:/.test(l));
  if (runAt > -1) {
    const inline = lines[runAt].replace(/^ {8}run:\s*/, '').trim();
    if (/^[|>][-+]?$/.test(inline)) {
      run = nestedUnder(lines, runAt)
        .map((l) => l.replace(/^ {10}/, ''))
        .join('\n')
        .trim();
    } else {
      run = inline;
    }
  }
  return { name: keys.name ?? '', uses: keys.uses, cond: keys.if, env: mapAt(sub('env'), 10), withs: mapAt(sub('with'), 10), run };
}

function parseJob(id: string, body: string[]): Job {
  const needsRaw = mapAt(body, 4).needs ?? '';
  const needs = needsRaw.replace(/^\[|\]$/g, '').split(',').map((s) => s.trim()).filter(Boolean);
  const stepsAt = body.findIndex((l) => /^ {4}steps:\s*$/.test(l));
  const chunks: string[][] = [];
  for (const l of stepsAt === -1 ? [] : nestedUnder(body, stepsAt)) {
    if (/^ {6}- /.test(l)) chunks.push([l]);
    else if (chunks.length > 0) chunks[chunks.length - 1].push(l);
  }
  return { id, needs, steps: chunks.map(parseStep) };
}

function parseWorkflow(file: string): Workflow {
  return parseWorkflowText(file, read(file));
}

function parseWorkflowText(file: string, source: string): Workflow {
  const lines = withoutComments(source);
  const jobsBody = topLevel(lines, 'jobs');
  expect(jobsBody, `${file} should have a jobs: block`).toBeDefined();
  const jobs: Job[] = [];
  let current: { id: string; body: string[] } | undefined;
  const raw: { id: string; body: string[] }[] = [];
  for (const l of jobsBody!) {
    const header = JOB_HEADER.exec(l);
    if (header) {
      current = { id: header[1], body: [] };
      raw.push(current);
    } else if (current) {
      current.body.push(l);
    }
  }
  for (const r of raw) jobs.push(parseJob(r.id, r.body));
  expect(jobs.length, `parsed no jobs from ${file} -- the parser, not the workflow, is wrong`).toBeGreaterThan(0);
  return {
    file,
    lines,
    env: mapAt(topLevel(lines, 'env') ?? [], 2),
    jobs,
  };
}

function jobOf(w: Workflow, id: string): Job {
  const found = w.jobs.find((j) => j.id === id);
  expect(found, `${w.file} should have a \`${id}\` job`).toBeDefined();
  return found!;
}

function stepRunning(job: Job, pattern: RegExp, what: string): Step {
  const found = job.steps.find((s) => pattern.test(s.run));
  expect(found, `${job.id} should have a step that ${what}`).toBeDefined();
  return found!;
}

// ---------------------------------------------------------------------------
// Structure read from the parsed YAML, not from its text
//
// The permissions audit and the exact trigger checks run on `yaml.load`, which
// resolves quoting, `key :`, flow style, anchors and aliases, merge keys and a
// value on the next line, and throws on a duplicate key. Reading permissions
// from the text with regular expressions missed fifteen valid spellings; a parse
// cannot miss a spelling the parser accepts. One known difference remains between
// js-yaml and GitHub's parser (YamlDotNet, YAML 1.1):
// GitHub also ends a line at U+0085, U+2028 and U+2029, so one of those inside a
// comment would start a line that js-yaml never sees. FOREIGN_BREAK refuses them.
const FOREIGN_BREAK = /[\u0085\u2028\u2029]/;

type Doc = Record<string, unknown>;

function isMapping(value: unknown): value is Doc {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** One workflow file as parsed YAML. Throws (failing the test) if it is not valid YAML. */
function loadDoc(file: string): Doc {
  const doc = loadYaml(read(file), { filename: file });
  expect(isMapping(doc), `${file} should parse to a mapping`).toBe(true);
  return doc as Doc;
}

/** The jobs of a parsed workflow, by id. */
function jobsOf(doc: Doc): Record<string, Doc> {
  expect(isMapping(doc.jobs), 'a workflow has a jobs mapping').toBe(true);
  const jobs = doc.jobs as Doc;
  for (const [id, job] of Object.entries(jobs)) expect(isMapping(job), `job ${id} should be a mapping`).toBe(true);
  return jobs as Record<string, Doc>;
}

/**
 * The permission scopes this project accepts. Anything else is a problem, including a real GitHub scope
 * not listed here (GitHub's schema also has artifact-metadata and vulnerability-alerts): adding one is a decision.
 */
const PERMISSION_SCOPES = new Set([
  'actions', 'attestations', 'checks', 'contents', 'deployments', 'discussions', 'id-token', 'issues', 'models',
  'packages', 'pages', 'pull-requests', 'repository-projects', 'security-events', 'statuses',
]);
const PERMISSION_LEVELS = new Set(['read', 'write', 'none']);

/**
 * What one `permissions:` value grants. `writes` is true for a write that is
 * certain AND for anything this function cannot classify, so an unknown shape
 * fails closed: it is reported both as a problem and as a writer.
 */
function classifyPermissions(value: unknown): { writes: boolean; problems: string[] } {
  if (typeof value === 'string') {
    if (value === 'read-all') return { writes: false, problems: [] };
    if (value === 'write-all') return { writes: true, problems: [] };
    return { writes: true, problems: [`unknown permissions value ${JSON.stringify(value)}`] };
  }
  if (!isMapping(value)) {
    return { writes: true, problems: [`permissions is ${value === null ? 'empty' : typeof value}, not a mapping or read-all/write-all`] };
  }
  const problems: string[] = [];
  let writes = false;
  for (const [scope, level] of Object.entries(value)) {
    if (!PERMISSION_SCOPES.has(scope)) problems.push(`unknown permission scope ${JSON.stringify(scope)}`);
    if (typeof level !== 'string' || !PERMISSION_LEVELS.has(level)) {
      problems.push(`${scope}: ${JSON.stringify(level)} is not one of read, write, none`);
      writes = true;
    } else if (level === 'write') {
      writes = true;
    }
  }
  return { writes, problems };
}

/**
 * The one writer P1 admits besides release.yml#release: the scheduled job that renews
 * security.txt's `Expires` and opens a PR. It is a name, a pair of scopes and a condition, all three
 * at once, in one workflow file. It is deliberately not a category: the same job in another file, a
 * different job id with the same grant, a wider or narrower grant, or a missing or different
 * condition is a writer like any other.
 */
const NAMED_WRITER = {
  file: CI,
  job: 'security-txt-renewal',
  condition: "github.event_name == 'schedule'",
  grants: JSON.stringify([['contents', 'write'], ['pull-requests', 'write']]),
};

function isNamedWriter(file: string, id: string, job: Doc): boolean {
  if (file !== NAMED_WRITER.file || id !== NAMED_WRITER.job || job.if !== NAMED_WRITER.condition) return false;
  if (!isMapping(job.permissions)) return false;
  const granted = Object.entries(job.permissions).sort(([a], [b]) => a.localeCompare(b));
  return JSON.stringify(granted) === NAMED_WRITER.grants;
}

/**
 * What a parsed workflow grants that P1 forbids. `writers` are the places that
 * can write: the workflow level, or a job with its own `permissions:` (a job
 * that inherits a writing workflow level is covered by that entry), except the
 * one NAMED_WRITER, which is not listed but is still checked for problems. `problems`
 * are a missing top-level `permissions`, a value that is not a known shape, an
 * unknown scope or level, YAML that does not parse, and any U+0085, U+2028 or
 * U+2029 (FOREIGN_BREAK), which GitHub reads as a line break and js-yaml does not.
 */
function permissionAudit(file: string, text: string): { writers: string[]; problems: string[] } {
  if (FOREIGN_BREAK.test(text)) {
    return { writers: [], problems: [`${file}: holds U+0085, U+2028 or U+2029, which GitHub reads as a line break`] };
  }
  let doc: unknown;
  try {
    doc = loadYaml(text, { filename: file });
  } catch (error) {
    return { writers: [], problems: [`${file}: not valid YAML: ${(error as Error).message.split('\n')[0]}`] };
  }
  if (!isMapping(doc) || !isMapping(doc.jobs)) return { writers: [], problems: [`${file}: no jobs mapping`] };
  const writers: string[] = [];
  const problems: string[] = [];
  const check = (where: string, value: unknown, named = false) => {
    const result = classifyPermissions(value);
    if (result.writes && !named) writers.push(where);
    problems.push(...result.problems.map((p) => `${where}: ${p}`));
  };
  if (!('permissions' in doc)) problems.push(`${file}: no top-level permissions`);
  else check(`${file} (workflow level)`, doc.permissions);
  for (const [id, job] of Object.entries(doc.jobs)) {
    if (!isMapping(job)) problems.push(`${file}#${id}: a job that is not a mapping`);
    else if ('permissions' in job) check(`${file}#${id}`, job.permissions, isNamedWriter(file, id, job));
  }
  return { writers, problems };
}

/** Every `uses:` value in `file`, comments after the value kept. */
function usesIn(file: string): string[] {
  return withoutComments(read(file)).flatMap((l) => {
    const m = /^\s*(?:-\s+)?uses:\s*(.+?)\s*$/.exec(l);
    return m ? [m[1]] : [];
  });
}

/** Workflow files, so a workflow added later is checked the moment it exists. */
function workflowFiles(): string[] {
  return readdirSync(join(REPO_ROOT, WORKFLOWS_DIR))
    .filter((f) => /\.ya?ml$/.test(f))
    .map((f) => `${WORKFLOWS_DIR}/${f}`);
}

// ---------------------------------------------------------------------------
// Running a step's own script

const scratch: string[] = [];
afterAll(() => {
  for (const dir of scratch) rmSync(dir, { recursive: true, force: true });
});

function tempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), `t18-${prefix}-`));
  scratch.push(dir);
  return dir;
}

/** What GitHub runs for `run:` with the default shell on Linux. */
function runScript(script: string, cwd: string, env: Record<string, string>, extraPath?: string) {
  const result = spawnSync('bash', ['--noprofile', '--norc', '-eo', 'pipefail', '-c', script], {
    cwd,
    encoding: 'utf8',
    env: envOf({ PATH: `${extraPath ? `${extraPath}:` : ''}${process.env.PATH ?? ''}`, HOME: cwd, LC_ALL: 'C', ...env }),
  });
  return { status: result.status, out: `${result.stdout}${result.stderr}` };
}

function git(cwd: string, ...args: string[]): string {
  const result = spawnSync('git', args, {
    cwd,
    encoding: 'utf8',
    env: envOf({
      PATH: process.env.PATH ?? '',
      HOME: cwd,
      GIT_AUTHOR_NAME: 'test',
      GIT_AUTHOR_EMAIL: 'test@example.invalid',
      GIT_COMMITTER_NAME: 'test',
      GIT_COMMITTER_EMAIL: 'test@example.invalid',
    }),
  });
  if (result.status !== 0) throw new Error(`git ${args.join(' ')}: ${result.stderr}`);
  return result.stdout.trim();
}

/** `spawnSync` wants a full `ProcessEnv`; a scratch environment is deliberately small. */
const envOf = (vars: Record<string, string>) => vars as NodeJS.ProcessEnv;

const SHA256 = (c: string) => `sha256:${c.repeat(64)}`;

// ---------------------------------------------------------------------------

describe('release.yml', () => {
  const load = () => parseWorkflow(RELEASE);

  it('release builds on version tags only', () => {
    const on = loadDoc(RELEASE).on as Doc;
    expect(Object.keys(on), 'the only trigger is a push').toEqual(['push']);
    expect(Object.keys(on.push as Doc), 'a push of a tag, not of a branch').toEqual(['tags']);
    // Exactly this one pattern: a second one (`v*`, `**`) would start the workflow for tags it
    // was not meant to see, and the gate below would be the only thing refusing them.
    const patterns = (on.push as Doc).tags;
    expect(patterns, 'the tag filter is exactly one plain-version pattern').toEqual(['v[0-9]+.[0-9]+.[0-9]+']);

    // GitHub's filter syntax, for the subset used here: `.` is a literal dot,
    // `+` repeats the character or class before it, `[0-9]` is a class.
    const matches = (name: string) =>
      (patterns as string[]).some((p) => new RegExp(`^${p.replace(/[.\\^$|(){}*]/g, '\\$&')}$`).test(name));
    for (const ok of ['v0.2.0', 'v1.20.300']) expect(matches(ok), `${ok} should start a release`).toBe(true);
    for (const bad of ['v0.2', 'v0.2.0.1', 'v0.2.0-rc1', 'v0.2.x', '0.2.0', 'vv0.2.0', 'release-v0.2.0', 'v0.2.0/x']) {
      expect(matches(bad), `${bad} should not start a release`).toBe(false);
    }
  });

  it('release refuses a tag that differs from package.json', () => {
    const w = load();
    const gate = jobOf(w, 'gate');
    const step = stepRunning(gate, /GITHUB_REF_NAME#v/, 'compares the tag with package.json');
    expect(step.run).toContain(
      'test "${GITHUB_REF_NAME#v}" = "$(node -p "require(\'./package.json\').version")"',
    );

    const dir = tempDir('version');
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'x', version: '0.2.0' }));
    const at = (tag: string) => runScript(step.run, dir, { GITHUB_REF_NAME: tag });
    expect(at('v0.2.0').status, 'the matching tag passes').toBe(0);
    for (const tag of ['v0.2.1', 'v0.3.0', 'v0.1.0', 'v0.2.0-rc1', '0.2.0x']) {
      const r = at(tag);
      expect(r.status, `${tag} must not pass: ${r.out}`).not.toBe(0);
    }
  });

  it('release accepts only a plain vX.Y.Z tag, whatever the trigger lets through', () => {
    const w = load();
    const step = stepRunning(jobOf(w, 'gate'), /\^v\[0-9\]/, 'checks the shape of the tag');
    const dir = tempDir('shape');
    expect(runScript(step.run, dir, { GITHUB_REF_NAME: 'v10.20.30' }).status).toBe(0);
    for (const tag of ['v1.2', 'v1.2.3-rc1', 'v1.2.3;id', 'v1.2.3$(id)', 'v1.2.3 ', 'x1.2.3', 'v1.2.3\nv1.2.3']) {
      expect(runScript(step.run, dir, { GITHUB_REF_NAME: tag }).status, JSON.stringify(tag)).not.toBe(0);
    }
  });

  it('release refuses a commit not on main', () => {
    const w = load();
    const gate = jobOf(w, 'gate');
    const step = stepRunning(gate, /merge-base --is-ancestor/, 'checks the commit is on main');
    expect(step.run).toContain('git merge-base --is-ancestor "$GITHUB_SHA" origin/main');

    // The check reads origin/main, so the checkout must have fetched it: a
    // shallow clone has no history to walk and the check cannot pass honestly.
    const checkout = gate.steps.find((s) => s.uses?.startsWith('actions/checkout@'));
    expect(checkout?.withs['fetch-depth'], 'the gate must fetch full history').toBe('0');

    const dir = tempDir('main');
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'commit', '-q', '--allow-empty', '-m', 'one');
    const first = git(dir, 'rev-parse', 'HEAD');
    git(dir, 'commit', '-q', '--allow-empty', '-m', 'two');
    const tip = git(dir, 'rev-parse', 'HEAD');
    git(dir, 'update-ref', 'refs/remotes/origin/main', tip);
    git(dir, 'checkout', '-q', '-b', 'side', first);
    git(dir, 'commit', '-q', '--allow-empty', '-m', 'side');
    const side = git(dir, 'rev-parse', 'HEAD');

    const at = (sha: string) => runScript(step.run, dir, { GITHUB_SHA: sha });
    expect(at(tip).status, 'main\'s tip passes').toBe(0);
    expect(at(first).status, 'an earlier commit of main passes').toBe(0);
    const refused = at(side);
    expect(refused.status, `a commit only on a branch must not pass: ${refused.out}`).not.toBe(0);

    // Fail closed when there is no origin/main to compare with.
    git(dir, 'update-ref', '-d', 'refs/remotes/origin/main');
    expect(at(tip).status, 'no origin/main means no release').not.toBe(0);
  });

  it('release does not rebuild a tag that already has a release', () => {
    const w = load();
    const step = stepRunning(jobOf(w, 'gate'), /gh release view/, 'looks for an existing release');
    const dir = tempDir('exists');
    const bin = join(dir, 'bin');
    mkdirSync(bin);
    writeFileSync(join(bin, 'gh'), '#!/bin/sh\n[ -f "$FAKE_RELEASE_BODY" ] && exit 0\necho "release not found" >&2\nexit 1\n');
    chmodSync(join(bin, 'gh'), 0o755);
    const body = join(dir, 'body.md');
    writeFileSync(body, 'web: x\n');
    const env = { GITHUB_REF_NAME: 'v0.2.0', GITHUB_REPOSITORY: 'owner/repo', GH_TOKEN: 'unused', FAKE_RELEASE_BODY: body };
    expect(runScript(step.run, dir, env, bin).status, 'a tag with a release is refused').not.toBe(0);
    expect(runScript(step.run, dir, { ...env, FAKE_RELEASE_BODY: join(dir, 'absent') }, bin).status).toBe(0);
  });

  it('release checks everything before it builds or pushes anything', () => {
    const w = load();
    const gate = jobOf(w, 'gate');
    const release = jobOf(w, 'release');
    expect(release.needs, 'the release job must wait for the gate').toContain('gate');
    expect(
      gate.steps.filter((s) => /\bdocker\b/.test(s.run) || s.uses?.startsWith('docker/')),
      'the gate builds and pushes nothing',
    ).toEqual([]);
    expect(w.jobs.map((j) => j.id).sort(), 'three jobs: the gate, the release cases and the release').toEqual(['candidate', 'gate', 'release']);
  });

  it('release publishes nothing when a test fails on the tagged commit with the release cases on', () => {
    const w = load();
    const candidate = jobOf(w, 'candidate');
    // A job with no `if:` runs only when every job it needs succeeded, so a failed shard stops the release.
    expect(jobOf(w, 'release').needs).toEqual(['gate', 'candidate']);
    expect(candidate.needs).toEqual(['gate']);
    const jobs = jobsOf(loadDoc(RELEASE)) as Record<string, Doc>;
    for (const id of ['candidate', 'release']) expect('if' in jobs[id], `${id} has no condition of its own`).toBe(false);
    expect(jobs.candidate['continue-on-error']).toBeUndefined();
    expect(jobs.candidate.permissions, 'it can write nothing').toEqual({ contents: 'read' });

    const steps = jobs.candidate.steps as { name: string; run?: string; env?: Record<string, string>; 'continue-on-error'?: unknown }[];
    expect(steps.every((s) => s['continue-on-error'] === undefined)).toBe(true);
    const tests = steps.filter((s) => /\bvitest\b/.test(s.run ?? ''));
    expect(tests).toHaveLength(1);

    // The same tests, database and shards as CI's unit job: the switch is the one difference.
    const unit = jobsOf(loadDoc(`${WORKFLOWS_DIR}/ci.yml`)).unit as Doc & { steps: typeof steps };
    for (const key of ['strategy', 'services', 'env', 'timeout-minutes']) expect(jobs.candidate[key], key).toEqual(unit[key]);
    const names = (list: typeof steps) => list.map((s) => s.name);
    expect(names(steps)).toEqual(names(unit.steps));
    const own = ['Checkout', tests[0].name];
    expect(steps.filter((s) => !own.includes(s.name))).toEqual(unit.steps.filter((s) => !own.includes(s.name)));
    // This file keeps expressions out of its scripts, so the shard reaches the command as a variable.
    const { RELEASE_CANDIDATE, SHARD, ...rest } = tests[0].env ?? {};
    const inCi = unit.steps.find((s) => s.name === tests[0].name);
    expect(RELEASE_CANDIDATE).toBe('1');
    expect(rest).toEqual(inCi?.env);
    expect(tests[0].run?.replace('"$SHARD"', SHARD)).toBe(inCi?.run);
  });

  it('only the release job can write packages and contents, bar the one named exception (P1)', () => {
    const doc = loadDoc(RELEASE);
    const jobs = jobsOf(doc);
    expect(doc.permissions, 'the workflow default is read-only').toEqual({ contents: 'read' });
    expect(jobs.gate.permissions, 'the gate states its own read-only permissions').toEqual({ contents: 'read' });
    expect(jobs.release.permissions, 'the release job writes what it publishes, and nothing else').toEqual({
      contents: 'write',
      packages: 'write',
    });

    // And across every workflow in the repository, on the parsed YAML: this is the one job that can
    // write (the named renewal job is the exception, pinned in its own describe below, and does not
    // appear here), every workflow has a top-level permissions, and every value is a shape GitHub defines.
    const writers: string[] = [];
    const problems: string[] = [];
    for (const file of workflowFiles()) {
      const audit = permissionAudit(file, read(file));
      writers.push(...audit.writers);
      problems.push(...audit.problems);
    }
    expect(problems).toEqual([]);
    expect(writers).toEqual([`${RELEASE}#release`]);
  });

  it('builds the runner and migrator targets and publishes both digests', () => {
    const w = load();
    const release = jobOf(w, 'release');
    const build = stepRunning(release, /docker build/, 'builds the images');
    const dockerfile = read(DOCKERFILE);
    for (const target of ['runner', 'migrator']) {
      expect(build.run, `release.yml should build the ${target} target`).toMatch(new RegExp(`\\b${target}\\b`));
      expect(dockerfile, `${DOCKERFILE} should have a ${target} stage`).toMatch(
        new RegExp(`^FROM\\s+\\S+\\s+AS\\s+${target}\\s*$`, 'mi'),
      );
    }
    expect(build.run).toContain('--target "$target"');

    // Image names: ghcr.io/<owner, lowercased>/makrai-web and makrai-migrator.
    const names = stepRunning(release, /OWNER,,/, 'lowercases the repository owner');
    expect(names.env.OWNER).toBe('${{ github.repository_owner }}');
    expect(names.run).toContain('ghcr.io/${owner_lc}/makrai-web');
    expect(names.run).toContain('ghcr.io/${owner_lc}/makrai-migrator');

    // The digest is read back from the registry and shape-checked before use.
    expect(build.run).toMatch(/imagetools inspect/);
    expect(build.run).toMatch(/\^sha256:\[0-9a-f\]\{64\}\$/);

    const create = stepRunning(release, /gh release create/, 'creates the release');
    expect(create.run).toContain('--verify-tag');
    expect(create.run).toMatch(/web: %s/);
    expect(create.run).toMatch(/migrator: %s/);
    expect(create.env.GH_TOKEN).toBe('${{ github.token }}');
    expect(
      release.steps.findIndex((s) => s === create),
      'the release is created after the images are pushed',
    ).toBeGreaterThan(release.steps.findIndex((s) => s === build));
  });

  it('logs in to ghcr.io with the job token, on stdin, and logs out again', () => {
    const w = load();
    const release = jobOf(w, 'release');
    const login = stepRunning(release, /docker login ghcr\.io/, 'logs in to ghcr.io');
    expect(login.run).toContain('--password-stdin');
    expect(login.env.REGISTRY_TOKEN).toBe('${{ github.token }}');
    expect(login.run, 'the token never travels in argv').not.toMatch(/-p\b|--password(?!-stdin)/);
    const logout = stepRunning(release, /docker logout ghcr\.io/, 'logs out of ghcr.io');
    expect(logout.cond, 'it runs even when an earlier step failed').toBe('always()');
  });

  it('package.json holds a plain X.Y.Z that package-lock.json agrees with', () => {
    const pkg = JSON.parse(read('package.json')) as { version: string };
    const lock = JSON.parse(read('package-lock.json')) as { version: string; packages: Record<string, { version?: string }> };
    expect(pkg.version, 'a release tag is vX.Y.Z, so the version must be X.Y.Z').toMatch(/^\d+\.\d+\.\d+$/);
    // 0.2.0 is the first release; every later deploy bumps from there (runbook section 8).
    const [major, minor] = pkg.version.split('.').map(Number);
    expect(major > 0 || minor >= 2, 'the first release is 0.2.0, so the version is not below it').toBe(true);
    expect(lock.version).toBe(pkg.version);
    expect(lock.packages[''].version).toBe(pkg.version);
  });
});

describe('the release job\'s steps, run against stand-ins for docker and gh', () => {
  const web = `ghcr.io/example-owner/makrai-web@${SHA256('a')}`;
  const migrator = `ghcr.io/example-owner/makrai-migrator@${SHA256('b')}`;
  const release = () => jobOf(parseWorkflow(RELEASE), 'release');

  function standIns(): { dir: string; bin: string; log: string; outputs: string } {
    const dir = tempDir('release-job');
    const bin = join(dir, 'bin');
    mkdirSync(bin);
    return { dir, bin, log: join(dir, 'calls.log'), outputs: join(dir, 'github-output') };
  }

  it('names the images with the owner lowercased, and refuses an odd owner', () => {
    const step = stepRunning(release(), /OWNER,,/, 'names the images');
    const { dir, outputs } = standIns();
    const r = runScript(step.run, dir, { OWNER: 'Example-Owner', GITHUB_OUTPUT: outputs });
    expect(r.status, r.out).toBe(0);
    expect(readFileSync(outputs, 'utf8').trim().split('\n')).toEqual([
      'web=ghcr.io/example-owner/makrai-web',
      'migrator=ghcr.io/example-owner/makrai-migrator',
    ]);
    for (const odd of ['', '-x', 'x-', 'a b', 'a/b', 'a;id']) {
      expect(runScript(step.run, dir, { OWNER: odd, GITHUB_OUTPUT: join(dir, 'o2') }).status, JSON.stringify(odd)).not.toBe(0);
    }
  });

  function buildWith(digestOf: (image: 'web' | 'migrator') => string) {
    const step = stepRunning(release(), /docker build/, 'builds the images');
    const { dir, bin, log, outputs } = standIns();
    writeFileSync(
      join(bin, 'docker'),
      [
        '#!/bin/bash',
        'printf \'%s\\n\' "$*" >> "$FAKE_LOG"',
        'if [ "$1 $2 $3" = "buildx imagetools inspect" ]; then printf \'"%s"\' "$(printf \'%s\' "$4" | sed -e "s/^.*makrai-web:.*$/$FAKE_WEB_DIGEST/" -e "s/^.*makrai-migrator:.*$/$FAKE_MIGRATOR_DIGEST/")"; fi',
        'exit 0',
      ].join('\n'),
    );
    chmodSync(join(bin, 'docker'), 0o755);
    const r = runScript(
      step.run,
      dir,
      {
        WEB_REPO: 'ghcr.io/example-owner/makrai-web',
        MIGRATOR_REPO: 'ghcr.io/example-owner/makrai-migrator',
        SOURCE: 'https://example.invalid/example-owner/example-repo',
        GITHUB_REF_NAME: 'v0.2.0',
        GITHUB_SHA: 'f'.repeat(40),
        GITHUB_OUTPUT: outputs,
        FAKE_LOG: log,
        FAKE_WEB_DIGEST: digestOf('web'),
        FAKE_MIGRATOR_DIGEST: digestOf('migrator'),
      },
      bin,
    );
    return {
      status: r.status,
      out: r.out,
      calls: existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter(Boolean) : [],
      outputs: existsSync(outputs) ? readFileSync(outputs, 'utf8').split('\n').filter(Boolean) : [],
    };
  }

  it('builds migrator then runner, pushes each, and records name@digest from the registry', () => {
    const r = buildWith((image) => (image === 'web' ? SHA256('a') : SHA256('b')));
    expect(r.status, r.out).toBe(0);
    expect(r.outputs).toEqual([`migrator=${migrator}`, `web=${web}`]);
    const builds = r.calls.filter((c) => c.startsWith('build '));
    expect(builds).toHaveLength(2);
    expect(builds[0]).toContain('--target migrator');
    expect(builds[0]).toContain('--tag ghcr.io/example-owner/makrai-migrator:v0.2.0');
    expect(builds[1]).toContain('--target runner');
    expect(builds[1]).toContain('--tag ghcr.io/example-owner/makrai-web:v0.2.0');
    for (const b of builds) {
      expect(b).toContain('--file docker/Dockerfile');
      expect(b).toContain(`org.opencontainers.image.revision=${'f'.repeat(40)}`);
      expect(b).toContain('org.opencontainers.image.version=0.2.0');
      expect(b.endsWith(' .'), 'the context is the repository root').toBe(true);
    }
    expect(r.calls.filter((c) => c.startsWith('push '))).toEqual([
      'push ghcr.io/example-owner/makrai-migrator:v0.2.0',
      'push ghcr.io/example-owner/makrai-web:v0.2.0',
    ]);
  });

  it('writes no reference for an image whose digest cannot be read', () => {
    for (const bad of ['', 'latest', 'sha256:abc', `sha256:${'g'.repeat(64)}`, `${SHA256('a')}0`]) {
      const r = buildWith((image) => (image === 'web' ? bad : SHA256('b')));
      expect(r.status, `web digest ${JSON.stringify(bad)}`).not.toBe(0);
      expect(r.outputs.some((o) => o.startsWith('web=')), 'no web reference after a bad digest').toBe(false);
    }
  });

  it('creates the release with exactly the web and migrator lines, and reads them back', () => {
    const step = stepRunning(release(), /gh release create/, 'creates the release');
    const { dir, bin, log } = standIns();
    const temp = join(dir, 'runner-temp');
    mkdirSync(temp);
    // Stands in for GitHub: `create` stores the notes file, `view` hands them back.
    writeFileSync(
      join(bin, 'gh'),
      [
        '#!/bin/bash',
        'printf \'%s\\n\' "$*" >> "$FAKE_LOG"',
        'if [ "$1" = "api" ]; then printf \'%s\\n\' "$FAKE_TAG_SHA"; fi',
        'if [ "$1 $2" = "release create" ]; then while [ $# -gt 0 ]; do [ "$1" = "--notes-file" ] && cp "$2" "$FAKE_STORE"; shift; done; fi',
        'if [ "$1 $2" = "release view" ]; then cat "$FAKE_STORE"; fi',
        'exit 0',
      ].join('\n'),
    );
    chmodSync(join(bin, 'gh'), 0o755);
    const store = join(dir, 'stored-notes');
    const env = {
      GH_TOKEN: 'unused',
      GITHUB_REF_NAME: 'v0.2.0',
      GITHUB_REPOSITORY: 'example-owner/example-repo',
      GITHUB_SHA: 'f'.repeat(40),
      RUNNER_TEMP: temp,
      WEB_REF: web,
      MIGRATOR_REF: migrator,
      FAKE_LOG: log,
      FAKE_STORE: store,
      FAKE_TAG_SHA: 'f'.repeat(40),
    };
    const r = runScript(step.run, dir, env, bin);
    expect(r.status, r.out).toBe(0);
    expect(readFileSync(store, 'utf8')).toBe(`web: ${web}\nmigrator: ${migrator}\n`);
    const create = readFileSync(log, 'utf8').split('\n').find((c) => c.startsWith('release create'))!;
    expect(create).toContain('release create v0.2.0');
    expect(create).toContain('--verify-tag');

    expect(readFileSync(log, 'utf8')).toContain('api repos/example-owner/example-repo/commits/v0.2.0 --jq .sha');

    const bad = runScript(step.run, dir, { ...env, MIGRATOR_REF: 'ghcr.io/example-owner/makrai-migrator:v0.2.0' }, bin);
    expect(bad.status, 'a body that does not carry two digests is not a release').not.toBe(0);
  });

  it('refuses to publish when the tag no longer points at the commit that was built', () => {
    const step = stepRunning(release(), /gh release create/, 'creates the release');
    const { dir, bin, log } = standIns();
    const temp = join(dir, 'runner-temp');
    mkdirSync(temp);
    writeFileSync(
      join(bin, 'gh'),
      [
        '#!/bin/bash',
        'printf \'%s\\n\' "$*" >> "$FAKE_LOG"',
        'if [ "$1" = "api" ]; then printf \'%s\\n\' "$FAKE_TAG_SHA"; fi',
        'exit 0',
      ].join('\n'),
    );
    chmodSync(join(bin, 'gh'), 0o755);
    const env = {
      GH_TOKEN: 'unused',
      GITHUB_REF_NAME: 'v0.2.0',
      GITHUB_REPOSITORY: 'example-owner/example-repo',
      GITHUB_SHA: 'f'.repeat(40),
      RUNNER_TEMP: temp,
      WEB_REF: web,
      MIGRATOR_REF: migrator,
      FAKE_LOG: log,
    };
    for (const moved of ['e'.repeat(40), '', 'f'.repeat(39)]) {
      const r = runScript(step.run, dir, { ...env, FAKE_TAG_SHA: moved }, bin);
      expect(r.status, `a tag at ${JSON.stringify(moved)} must stop the release: ${r.out}`).not.toBe(0);
    }
    expect(readFileSync(log, 'utf8'), 'nothing was published').not.toContain('release create');
    // The check sits before the publish in the script, not after it.
    expect(step.run.indexOf('commits/$GITHUB_REF_NAME')).toBeGreaterThan(-1);
    expect(step.run.indexOf('commits/$GITHUB_REF_NAME')).toBeLessThan(step.run.indexOf('gh release create'));
  });
});

describe('no workflow holds a line break GitHub reads and these checks do not', () => {
  // The pin and run-script checks split lines at LF (js-yaml: LF or CR), never at U+0085, U+2028 or U+2029.
  it('finds none of U+0085, U+2028, U+2029 in any workflow', () => {
    for (const file of workflowFiles()) {
      expect(FOREIGN_BREAK.test(read(file)), `${file}: holds U+0085, U+2028 or U+2029`).toBe(false);
    }
  });

  it.each([['U+0085', '\u0085'], ['U+2028', '\u2028'], ['U+2029', '\u2029']])(
    'the permissions audit refuses a hidden line after %s',
    (_name, ch) => {
      const text = `name: x\non: push\npermissions:\n  contents: read # note${ch}  packages: write\njobs:\n  a:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo\n`;
      const result = permissionAudit('fixture.yml', text);
      expect(result.problems.length, 'a hidden line must be a problem').toBeGreaterThan(0);
    },
  );
});

describe('every action is pinned by SHA (P2)', () => {
  // A full commit SHA, then the version it stands for, so a reader and Dependabot can see it.
  const PINNED = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_./-]+@[0-9a-f]{40}\s+#\s*v\d+\.\d+\.\d+\S*$/;
  const unpinned = (file: string) => usesIn(file).filter((u) => !PINNED.test(u) && !/^\.\//.test(u));

  it('covers ci.yml, release.yml and image-scan.yml, and any workflow added later', () => {
    const files = workflowFiles();
    expect(files, 'discovery should reach all three workflows').toEqual(expect.arrayContaining([CI, RELEASE, IMAGE_SCAN]));
    for (const file of files) {
      expect(usesIn(file).length, `${file}: no uses: line found`).toBeGreaterThan(0);
      expect(unpinned(file), `${file}: actions not pinned by 40-hex SHA with a # vX.Y.Z comment`).toEqual([]);
    }
  });

  it('accepts a SHA with a version comment and nothing looser', () => {
    const sha = 'a'.repeat(40);
    expect(PINNED.test(`actions/checkout@${sha} # v7.0.1`)).toBe(true);
    for (const loose of [
      'actions/checkout@v7',
      `actions/checkout@${sha}`,
      `actions/checkout@${'a'.repeat(39)} # v7.0.1`,
      `actions/checkout@${sha.toUpperCase()} # v7.0.1`,
      `actions/checkout@${sha} # latest`,
      `docker://alpine@${SHA256('a')}`,
    ]) {
      expect(PINNED.test(loose), loose).toBe(false);
    }
  });
});

describe('the permissions audit (P1) fails closed', () => {
  // Every case is a whole workflow file, read by the same function that audits the repository's own.
  const READ = 'permissions:\n  contents: read';
  const STEPS = '    runs-on: ubuntu-latest\n    steps:\n      - run: echo\n';
  const JOB_A = `  a:\n${STEPS}`;
  const audit = (top: string, jobs: string = JOB_A) =>
    permissionAudit('fixture.yml', `name: x\non: push\n${top}\njobs:\n${jobs}`);
  const withJob = (header: string, ...body: string[]) => `${JOB_A}${header}\n${body.join('\n')}${body.length ? '\n' : ''}`;

  it('passes a workflow that only reads, and the forms that grant nothing', () => {
    expect(audit(READ)).toEqual({ writers: [], problems: [] });
    expect(audit(READ, `  a:\n    permissions:\n      contents: read\n      packages: read\n${STEPS}`)).toEqual({ writers: [], problems: [] });
    expect(audit('permissions: read-all')).toEqual({ writers: [], problems: [] });
    expect(audit('permissions: {}')).toEqual({ writers: [], problems: [] });
    expect(audit(READ, `  a:\n    permissions: {}\n${STEPS}`)).toEqual({ writers: [], problems: [] });
    expect(audit(READ, `  a:\n    permissions:\n      contents: none\n${STEPS}`)).toEqual({ writers: [], problems: [] });
  });

  it('does not take text that merely looks like a grant for one', () => {
    // `permissions:` inside a run script is script text, and a reusable-workflow job that inherits read is read.
    const script = `  a:\n    runs-on: ubuntu-latest\n    steps:\n      - run: |\n          echo hi\n          permissions: write-all\n`;
    expect(audit(READ, script)).toEqual({ writers: [], problems: [] });
    expect(audit(READ, `  r:\n    uses: ./.github/workflows/other.yml\n`)).toEqual({ writers: [], problems: [] });
  });

  // The shapes a text scan misses and a parse does not. The first six are the plain ones; the next
  // five are the earlier survivors; the last ten are the ones found afterwards.
  it.each([
    ['write-all at workflow level', 'permissions: write-all', JOB_A, ['fixture.yml (workflow level)']],
    ['a flow map with write at workflow level', 'permissions: { contents: write }', JOB_A, ['fixture.yml (workflow level)']],
    ['a block entry at workflow level', 'permissions:\n  packages: write', JOB_A, ['fixture.yml (workflow level)']],
    ['write-all on a job', READ, `  a:\n    permissions: write-all\n${STEPS}`, ['fixture.yml#a']],
    ['a flow map with write on a job', READ, `  a:\n    permissions: { contents: write, packages: write }\n${STEPS}`, ['fixture.yml#a']],
    ['a block entry on a job', READ, `  a:\n    permissions:\n      contents: write\n${STEPS}`, ['fixture.yml#a']],
    ['an upper-case job id', READ, withJob('  Publish:', '    permissions: write-all', STEPS.trimEnd()), ['fixture.yml#Publish']],
    ['a job header with a trailing comment', READ, withJob('  publish: # pushes things', '    permissions: write-all', STEPS.trimEnd()), ['fixture.yml#publish']],
    ['a job id with a leading underscore', READ, withJob('  _tidy:', '    permissions:', '      contents: write', STEPS.trimEnd()), ['fixture.yml#_tidy']],
    ['a top-level block indented four spaces', 'permissions:\n    contents: write', JOB_A, ['fixture.yml (workflow level)']],
    ['a job block indented eight spaces', READ, `  a:\n    permissions:\n        contents: read\n        packages: write\n${STEPS}`, ['fixture.yml#a']],
    ['a quoted scope key', READ, `  a:\n    permissions:\n      "packages": write\n${STEPS}`, ['fixture.yml#a']],
    ['a quoted permissions key', READ, `  a:\n    "permissions": write-all\n${STEPS}`, ['fixture.yml#a']],
    ['a space before the colon of permissions', READ, `  a:\n    permissions : write-all\n${STEPS}`, ['fixture.yml#a']],
    ['a space before the colon of a scope', READ, `  a:\n    permissions:\n      packages : write\n${STEPS}`, ['fixture.yml#a']],
    ['a job written in flow style on its header line', READ, `${JOB_A}  fl: {runs-on: ubuntu-latest, permissions: write-all, steps: [{run: echo}]}\n`, ['fixture.yml#fl']],
    ['a flow-map job body on the line after the header', READ, `${JOB_A}  nx:\n    {runs-on: ubuntu-latest, permissions: write-all, steps: [{run: echo}]}\n`, ['fixture.yml#nx']],
    ['a job that is an alias of a writing job', READ, `  rel: &rel\n    permissions:\n      contents: write\n      packages: write\n${STEPS}  tidy: *rel\n`, ['fixture.yml#rel', 'fixture.yml#tidy']],
    ['a value on the line after its key', READ, `  a:\n    permissions:\n      packages:\n        write\n${STEPS}`, ['fixture.yml#a']],
    ['an anchored value', READ, `  a:\n    permissions:\n      packages: &w write\n${STEPS}`, ['fixture.yml#a']],
    ['an explicit key', READ, `  a:\n    ? permissions\n    : write-all\n${STEPS}`, ['fixture.yml#a']],
    ['a quoted job id', READ, withJob('  "x":', '    permissions: write-all', STEPS.trimEnd()), ['fixture.yml#x']],
    ['a multi-line flow map', READ, `  a:\n    permissions: {\n      contents: read,\n      packages: write\n    }\n${STEPS}`, ['fixture.yml#a']],
    ['a merge key that brings in a write', READ, `  base: &base\n    permissions: write-all\n${STEPS}  m:\n    <<: *base\n`, ['fixture.yml#base', 'fixture.yml#m']],
  ])('finds the writer behind %s', (_what, top, jobs, where) => {
    expect(audit(top, jobs).writers.sort()).toEqual(where);
  });

  it.each([
    ['no top-level permissions', '', JOB_A, /no top-level permissions/],
    ['an empty permissions block', READ, `  a:\n    permissions:\n${STEPS}`, /empty, not a mapping/],
    ['an unknown scalar', READ, `  a:\n    permissions: admin\n${STEPS}`, /unknown permissions value "admin"/],
    ['an unknown scope', READ, `  a:\n    permissions: { contnts: read }\n${STEPS}`, /unknown permission scope "contnts"/],
    ['a level that is not read, write or none', READ, `  a:\n    permissions: { contents: Write }\n${STEPS}`, /not one of read, write, none/],
    ['a list', READ, `  a:\n    permissions: [contents]\n${STEPS}`, /not a mapping/],
    ['a duplicate key', READ, `  a:\n    permissions:\n      contents: read\n    permissions: write-all\n${STEPS}`, /not valid YAML/],
    ['YAML that does not parse', READ, `  a: [\n`, /not valid YAML/],
  ])('reports %s as a problem', (_what, top, jobs, pattern) => {
    expect(audit(top, jobs).problems.join('\n')).toMatch(pattern);
  });

  it('treats a value it cannot classify as a writer as well as a problem', () => {
    for (const bad of ['permissions: admin', 'permissions: [contents]', 'permissions: { contents: Write }']) {
      const { writers, problems } = audit(READ, `  a:\n    ${bad}\n${STEPS}`);
      expect(writers, bad).toEqual(['fixture.yml#a']);
      expect(problems.length, bad).toBeGreaterThan(0);
    }
  });
});

describe('the one named exception to P1: ci.yml#security-txt-renewal', () => {
  // A scheduled job renews security.txt's `Expires` and opens a PR, which needs `contents: write`
  // (to push the branch) and `pull-requests: write` (to open the PR). The exception is a name, a pair of
  // scopes and a condition, all three at once, in ci.yml and nowhere else. It is not a category: a second
  // writer, a wider grant, a missing condition or the same job in another file is still refused.
  const READ = 'permissions:\n  contents: read';
  const STEPS = '    runs-on: ubuntu-latest\n    steps:\n      - run: echo\n';
  const SCHEDULED = `    if: github.event_name == 'schedule'\n`;
  const GRANT = `    permissions:\n      contents: write\n      pull-requests: write\n`;
  const doc = (jobs: string) => `name: x\non: push\n${READ}\njobs:\n${jobs}`;
  const renewal = (opts: { id?: string; cond?: string; grant?: string } = {}) =>
    `  ${opts.id ?? 'security-txt-renewal'}:\n${opts.cond ?? SCHEDULED}${opts.grant ?? GRANT}${STEPS}`;
  const writers = (file: string, jobs: string) => permissionAudit(file, doc(jobs));

  it('admits exactly that job, in ci.yml, with exactly those two scopes, behind the schedule condition', () => {
    expect(permissionAudit(CI, doc(renewal()))).toEqual({ writers: [], problems: [] });
  });

  it('is still found when the condition is written as a flow mapping or another quoting of the same string', () => {
    const quoted = renewal({ cond: `    if: "github.event_name == 'schedule'"\n` });
    expect(permissionAudit(CI, doc(quoted))).toEqual({ writers: [], problems: [] });
    const flow = renewal({ grant: `    permissions: { contents: write, pull-requests: write }\n` });
    expect(permissionAudit(CI, doc(flow))).toEqual({ writers: [], problems: [] });
  });

  it('refuses a wider grant: any scope beside the two, including a read or a none', () => {
    for (const extra of ['packages: write', 'id-token: write', 'issues: write', 'actions: write', 'packages: read', 'issues: none']) {
      const grant = `${GRANT}      ${extra}\n`;
      expect(writers(CI, renewal({ grant })).writers, extra).toEqual([`${CI}#security-txt-renewal`]);
    }
  });

  it('refuses a narrower or different pair: pull-requests alone, contents alone, or write-all', () => {
    for (const grant of [
      `    permissions:\n      pull-requests: write\n`,
      `    permissions:\n      contents: write\n`,
      `    permissions:\n      contents: read\n      pull-requests: write\n`,
      `    permissions: write-all\n`,
    ]) {
      expect(writers(CI, renewal({ grant })).writers, grant).toEqual([`${CI}#security-txt-renewal`]);
    }
  });

  it('refuses the job without its schedule condition, or with another one', () => {
    for (const cond of [
      '',
      `    if: github.event_name == 'push'\n`,
      `    if: always()\n`,
      `    if: github.event_name == 'schedule' || true\n`,
      `    if: github.event_name != 'schedule'\n`,
      `    if: github.event_name == 'schedule' || github.event_name == 'pull_request'\n`,
      `    if: true\n`,
    ]) {
      expect(writers(CI, renewal({ cond })).writers, JSON.stringify(cond)).toEqual([`${CI}#security-txt-renewal`]);
    }
  });

  it('refuses any other job with the same grant, even behind the same condition', () => {
    for (const id of ['verify', 'security-txt-renewal2', 'Security-txt-renewal', 'renew', 'test-e2e']) {
      expect(writers(CI, renewal({ id })).writers, id).toEqual([`${CI}#${id}`]);
    }
  });

  it('refuses the same job in any other workflow file', () => {
    for (const file of [RELEASE, IMAGE_SCAN, `${WORKFLOWS_DIR}/other.yml`, 'fixture.yml']) {
      expect(writers(file, renewal()).writers, file).toEqual([`${file}#security-txt-renewal`]);
    }
  });

  it('does not extend to the workflow level: a write there is still a writer in ci.yml', () => {
    const text = `name: x\non: push\npermissions:\n  contents: write\n  pull-requests: write\njobs:\n${renewal()}`;
    expect(permissionAudit(CI, text).writers).toEqual([`${CI} (workflow level)`]);
  });

  it('leaves every other writer in ci.yml refused, with the exception present beside it', () => {
    const other = `  publish:\n${GRANT}${STEPS}`;
    expect(writers(CI, renewal() + other).writers).toEqual([`${CI}#publish`]);
    const alias = `${renewal()}  tidy: *rel\n`.replace('  security-txt-renewal:', '  security-txt-renewal: &rel');
    expect(writers(CI, alias).writers, 'an alias of the excepted job is a different job').toEqual([`${CI}#tidy`]);
  });

  it('is reported as a problem, not hidden, when the excepted job carries an unknown scope or level', () => {
    const odd = renewal({ grant: `    permissions: { contents: write, pull-requests: write, contnts: read }\n` });
    const r = writers(CI, odd);
    expect(r.writers).toEqual([`${CI}#security-txt-renewal`]);
    expect(r.problems.join('\n')).toMatch(/unknown permission scope "contnts"/);
  });

  it("is what ci.yml actually contains: the repository's own audit finds the job, with that grant, and no other writer", () => {
    const job = (loadDoc(CI).jobs as Doc)['security-txt-renewal'] as Doc;
    expect(job.permissions).toEqual({ contents: 'write', 'pull-requests': 'write' });
    expect(job.if).toBe("github.event_name == 'schedule'");
    const audit = permissionAudit(CI, read(CI));
    expect(audit).toEqual({ writers: [], problems: [] });
  });
});

describe('no workflow script interpolates an expression', () => {
  // `${{ ... }}` inside a `run:` is pasted into the shell text before it runs, so
  // a tag name, a branch name or an input containing `$(...)` runs as code. A tag
  // name may hold `$`, `;`, backticks and parentheses. Values reach the shell
  // through `env:` and are read as variables.
  it.each([RELEASE, IMAGE_SCAN])('%s keeps expressions out of run: scripts', (file) => {
    const w = parseWorkflow(file);
    const steps = w.jobs.flatMap((j) => j.steps.filter((s) => s.run !== ''));
    expect(steps.length, `${file}: no run: step parsed`).toBeGreaterThan(2);
    expect(steps.filter((s) => s.run.includes('${{')).map((s) => s.name)).toEqual([]);
  });
});

describe('production compose runs images by reference only (P5)', () => {
  const lines = withoutComments(read(COMPOSE));
  const servicesBody = topLevel(lines, 'services')!;

  /** Each service's lines, by name. */
  const services: Record<string, string[]> = {};
  let current: string | undefined;
  for (const l of servicesBody) {
    const header = JOB_HEADER.exec(l);
    if (header) {
      current = header[1];
      services[current] = [];
    } else if (current) {
      services[current].push(l);
    }
  }
  const imageOf = (name: string) => /^ {4}image:\s*(.+?)\s*$/m.exec(services[name].join('\n'))?.[1];

  it('names the web and migrator images by required variable, with no build:', () => {
    expect(Object.keys(services).sort()).toEqual(['migrator', 'nextjs', 'nginx', 'postgres']);
    expect(imageOf('nextjs')).toMatch(/^\$\{WEB_IMAGE:\?set WEB_IMAGE to ghcr\.io\/<owner>\/makrai-web@sha256:[^}]*\}$/);
    expect(imageOf('migrator')).toMatch(
      /^\$\{MIGRATOR_IMAGE:\?set MIGRATOR_IMAGE to ghcr\.io\/<owner>\/makrai-migrator@sha256:[^}]*\}$/,
    );
    for (const [name, body] of Object.entries(services)) {
      expect(body.some((l) => /^ {4}build:/.test(l)), `${name} must not build on the host`).toBe(false);
      expect(imageOf(name), `${name} needs an image:`).toBeDefined();
    }
    expect(lines.some((l) => /^\s*build:/.test(l)), 'no build: anywhere in the production compose file').toBe(false);
  });

  it('keeps the two third-party images pinned by digest', () => {
    for (const name of ['postgres', 'nginx']) {
      expect(imageOf(name), `${name} stays pinned`).toMatch(/@sha256:[0-9a-f]{64}$/);
    }
  });

  const compose = spawnSync('docker', ['compose', 'version'], { encoding: 'utf8' });
  const run = (env: Record<string, string>, ...args: string[]) =>
    spawnSync('docker', ['compose', '-f', COMPOSE, ...args], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      env: envOf({ PATH: process.env.PATH ?? '', HOME: tmpdir(), ...env }),
    });

  // `config` only reads the file: no daemon, no pull, no build.
  it.skipIf(compose.status !== 0)('Compose stops without WEB_IMAGE or MIGRATOR_IMAGE, and runs the references it is given', () => {
    const web = `ghcr.io/example-owner/makrai-web@${SHA256('a')}`;
    const migrator = `ghcr.io/example-owner/makrai-migrator@${SHA256('b')}`;

    const none = run({}, 'config', '-q');
    expect(none.status, 'no image reference, no start').not.toBe(0);
    // Compose names whichever of the two variables it meets first, and the order is not fixed.
    expect(none.stderr).toMatch(/required variable (WEB|MIGRATOR)_IMAGE is missing a value: set (WEB|MIGRATOR)_IMAGE to ghcr\.io/);

    const onlyMigrator = run({ MIGRATOR_IMAGE: migrator }, 'config', '-q');
    expect(onlyMigrator.status, 'the web image needs its own reference').not.toBe(0);
    expect(onlyMigrator.stderr).toMatch(/WEB_IMAGE/);

    const onlyWeb = run({ WEB_IMAGE: web }, 'config', '-q');
    expect(onlyWeb.status, 'the migrator needs its own reference').not.toBe(0);
    expect(onlyWeb.stderr).toMatch(/MIGRATOR_IMAGE/);

    const empty = run({ WEB_IMAGE: '', MIGRATOR_IMAGE: migrator }, 'config', '-q');
    expect(empty.status, 'an empty value is no reference').not.toBe(0);

    const both = run({ WEB_IMAGE: web, MIGRATOR_IMAGE: migrator }, '--profile', 'tools', 'config', '--images');
    expect(both.status, both.stderr).toBe(0);
    const images = both.stdout.trim().split('\n');
    expect(images).toContain(web);
    expect(images).toContain(migrator);
  });
});

describe('image-scan.yml', () => {
  const load = () => {
    const w = parseWorkflow(IMAGE_SCAN);
    return { w, scan: jobOf(w, 'scan'), text: w.lines.join('\n') };
  };

  it('runs daily and on demand, and on nothing else', () => {
    const on = loadDoc(IMAGE_SCAN).on as Doc;
    expect(Object.keys(on).sort()).toEqual(['schedule', 'workflow_dispatch']);
    // The whole schedule is one cron entry. A second entry, in any spelling, would run the scan and
    // its ping at other times.
    expect(on.schedule).toEqual([{ cron: '47 4 * * *' }]);
    const dispatch = on.workflow_dispatch as Doc;
    expect(Object.keys(dispatch)).toEqual(['inputs']);
    const inputs = dispatch.inputs as Doc;
    expect(Object.keys(inputs), 'one input').toEqual(['scanners']);
    expect((inputs.scanners as Doc).default).toBe('vuln');
  });

  it('only reads: the scan job adds packages: read and nothing more (P1)', () => {
    const doc = loadDoc(IMAGE_SCAN);
    expect(doc.permissions).toEqual({ contents: 'read' });
    expect(jobsOf(doc).scan.permissions).toEqual({ contents: 'read', packages: 'read' });
  });

  it('image scan fails on fixable criticals and pings its check', () => {
    const { scan, text } = load();
    const step = stepRunning(scan, /docker run/, 'runs Trivy');
    expect(step.run).toContain('"$TRIVY_IMAGE"');
    // The flags, in this order and with nothing between them (`CRITICAL,HIGH` fails this).
    expect(step.run).toContain('--severity CRITICAL --ignore-unfixed --exit-code 1');
    expect(step.run, 'the secret call, with its flags in this order').toContain('--scanners secret --severity HIGH,CRITICAL --exit-code 1');
    expect(step.run, 'the vulnerability call takes its own list, not $SCANNERS whole').toMatch(/--scanners "\$\{?(?!SCANNERS\b)[A-Za-z_]+\}?"/);
    expect(step.run, 'the scan must not be turned into a pass').not.toMatch(/\|\|\s*true|--exit-code\s+0/);
    expect(text, 'no step may continue on error').not.toMatch(/continue-on-error/);
    // Every image is scanned and a failure is remembered, then the step exits non-zero.
    expect(step.run).toMatch(/exit "\$rc"/);

    const ping = scan.steps[scan.steps.length - 1];
    expect(ping.name, 'the ping is the last step').toMatch(/dead-man/i);
    expect(ping.cond, 'it reports a failed run too, and only a scheduled one').toBe("always() && github.event_name == 'schedule'");
    expect(ping.env.HC_URL).toBe('${{ secrets.HC_IMAGESCAN_PING_URL }}');
    expect(ping.env.JOB_STATUS).toBe('${{ job.status }}');
    expect(ping.run).toContain('"$HC_URL/fail"');
    expect(ping.run).toMatch(/curl -fsS -m 10 --retry 3 -o \/dev\/null "\$url"/);

    // And the ping's own script, run with a stand-in curl that logs what it was asked to fetch.
    const dir = tempDir('ping');
    const bin = join(dir, 'bin');
    mkdirSync(bin);
    writeFileSync(join(bin, 'curl'), '#!/bin/bash\nprintf \'%s\\n\' "$*" >> "$FAKE_LOG"\n');
    chmodSync(join(bin, 'curl'), 0o755);
    const pingFor = (jobStatus: string) => {
      const log = join(dir, `curl-${jobStatus || 'empty'}.log`);
      const r = runScript(ping.run, dir, { HC_URL: 'https://hc.example.invalid/check', JOB_STATUS: jobStatus, FAKE_LOG: log }, bin);
      return { status: r.status, calls: existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter(Boolean) : [] };
    };
    const flags = '-fsS -m 10 --retry 3 -o /dev/null';
    expect(pingFor('success')).toEqual({ status: 0, calls: [`${flags} https://hc.example.invalid/check`] });
    for (const bad of ['failure', 'cancelled', 'skipped', '']) {
      expect(pingFor(bad), `a ${JSON.stringify(bad)} run reports /fail, and only once`).toEqual({
        status: 0,
        calls: [`${flags} https://hc.example.invalid/check/fail`],
      });
    }
  });

  it('pins Trivy by digest, from a release, and uses neither of its actions', () => {
    const { w } = load();
    expect(w.env.TRIVY_IMAGE).toMatch(/^ghcr\.io\/aquasecurity\/trivy:\d+\.\d+\.\d+@sha256:[0-9a-f]{64}$/);
    // trivy-action and setup-trivy had every version tag rewritten on 2026-03-19
    // (GHSA-69fq-xp46-6x23); a digest is the one reference that cannot be moved.
    expect(usesIn(IMAGE_SCAN).filter((u) => /trivy/i.test(u))).toEqual([]);
  });

  it('reads the postgres and nginx digests from the compose file at run time (D-13)', () => {
    const { w, scan } = load();
    // Absence is checked on the raw file, comments included: a digest pasted into a comment is a
    // second copy that goes stale, and only the compose file may hold the postgres and nginx digests.
    // (Presence checks, elsewhere, read the file without its comments.)
    const raw = read(IMAGE_SCAN);
    const digests = raw.match(/sha256:[0-9a-f]{64}/g) ?? [];
    expect(digests, 'Trivy is the only digest the workflow may carry').toEqual([w.env.TRIVY_IMAGE.split('@')[1]]);
    expect(raw.split('\n').filter((l) => /(postgres|nginx)/i.test(l) && /@sha256:/.test(l))).toEqual([]);

    const compose = read(COMPOSE);
    const pinned = [...compose.matchAll(/^\s*image:\s*(\S+@sha256:[0-9a-f]{64})/gm)].map((m) => m[1]);
    expect(pinned.length, 'the compose file should still pin postgres and nginx').toBeGreaterThanOrEqual(2);
    for (const ref of pinned) expect(raw).not.toContain(ref.split('@')[1]);

    const collect = stepRunning(scan, /docker-compose\.prod\.yml/, 'reads the compose file');
    expect(collect.run).toContain('docker/docker-compose.prod.yml');
  });

  it('offers the registry login to ghcr.io images only, as a Docker config file', () => {
    const { scan, text } = load();
    // Trivy's own credential settings reach every registry it contacts, the vulnerability
    // database's mirror (mirror.gcr.io) included. They are not used anywhere.
    expect(text).not.toMatch(/TRIVY_(USERNAME|PASSWORD|REGISTRY_TOKEN)/);

    const login = stepRunning(scan, /docker login ghcr\.io/, 'logs in to ghcr.io');
    expect(login.run).toContain('--password-stdin');
    expect(login.env.REGISTRY_TOKEN).toBe('${{ github.token }}');
    expect(login.run, 'the token never travels in argv').not.toMatch(/-p\b|--password(?!-stdin)/);
    const logout = stepRunning(scan, /docker logout ghcr\.io/, 'logs out of ghcr.io');
    expect(logout.cond).toBe('always()');

    const step = stepRunning(scan, /docker run/, 'runs Trivy');
    expect(step.env, 'the scan step holds no credential of its own').toEqual({});
    expect(step.run).not.toMatch(/--username|--password|(^|\s)(-e|--env)\s/m);
    // The only hand-over is the mounted config file, and only in the ghcr.io branch.
    expect(step.run.match(/config\.json/g)).toHaveLength(2);
    expect(step.run).toMatch(
      /case "\$ref" in\s+ghcr\.io\/\*\)[^;]*\$HOME\/\.docker\/config\.json:\/root\/\.docker\/config\.json:ro[^;]*;;/,
    );

    const order = scan.steps.map((s) => s.name);
    expect(order.indexOf(login.name), 'login before the scan').toBeLessThan(order.indexOf(step.name));
    expect(order.indexOf(step.name), 'logout after the scan').toBeLessThan(order.indexOf(logout.name));
  });

  it('checks out without keeping the token, and validates the scanners input', () => {
    const { w, scan } = load();
    const checkout = scan.steps.find((s) => s.uses?.startsWith('actions/checkout@'));
    expect(checkout?.withs['persist-credentials']).toBe('false');

    const check = stepRunning(scan, /Trivy scanners|SCANNERS/, 'checks the scanners input');
    const dir = tempDir('scanners');
    const with_ = (v: string) => runScript(check.run, dir, { SCANNERS: v });
    for (const ok of ['vuln', 'vuln,secret', 'vuln,secret,misconfig,license']) expect(with_(ok).status, ok).toBe(0);
    for (const bad of ['', 'vuln;id', '$(id)', 'vuln,', 'all', 'vuln secret', '--exit-code=0', 'vuln\nsecret']) {
      expect(with_(bad).status, JSON.stringify(bad)).not.toBe(0);
    }
    expect(w.env.SCANNERS).toBe("${{ inputs.scanners || 'vuln' }}");
    const at = (n: string) => scan.steps.findIndex((s) => s.name === n);
    expect(at(check.name), 'the check step exists').toBeGreaterThanOrEqual(0);
    expect(at(check.name), 'the scanners input is checked before the images are scanned').toBeLessThan(at('Scan the images with Trivy'));
  });

  // The postgres exception file and how it is read, here for the scan loop's tests too.
  const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
  const iso = (d: Date) => d.toISOString().slice(0, 10);

  /** The five reasons OpenVEX allows for a product being "not_affected" by a vulnerability. */
  const JUSTIFICATIONS = [
    'component_not_present',
    'vulnerable_code_not_present',
    'vulnerable_code_not_in_execute_path',
    'vulnerable_code_cannot_be_controlled_by_adversary',
    'inline_mitigations_already_exist',
  ];

  interface IgnoreEntry {
    id: string;
    paths: string[];
    statement: string;
    justification: string | undefined;
    added: Date | undefined;
  }

  interface EntryComments {
    added: string | undefined;
    justification: string | undefined;
  }

  /**
   * What the comment block directly above each `- id:` line says: the date in `# Added: yyyy-mm-dd` and
   * the justification in `# Disposition: not-affected (<justification>)`. A line that is neither blank
   * nor a comment ends the block, so a comment above one entry is never read for the next.
   */
  function entryComments(text: string): Record<string, EntryComments> {
    const out: Record<string, EntryComments> = {};
    let added: string | undefined;
    let justification: string | undefined;
    for (const line of text.split('\n')) {
      const addedLine = /^\s*#\s*Added:\s*(\S+)\s*$/.exec(line);
      const dispositionLine = /^\s*#\s*Disposition:\s*not-affected\s*\(([^)\s]*)\)/.exec(line);
      const entry = /^\s*-\s*id:\s*(\S+)/.exec(line);
      if (addedLine) added = addedLine[1];
      else if (dispositionLine) justification = dispositionLine[1];
      else if (entry) {
        out[entry[1]] = { added, justification };
        added = undefined;
        justification = undefined;
      } else if (line.trim() !== '' && !/^\s*#/.test(line)) {
        added = undefined;
        justification = undefined;
      }
    }
    return out;
  }

  /** What is wrong with an ignore file, and its entries. The checks the real file and the fixtures share. */
  function auditIgnoreFile(text: string): { entries: IgnoreEntry[]; problems: string[] } {
    const problems: string[] = [];
    if (FOREIGN_BREAK.test(text)) return { entries: [], problems: ['holds U+0085, U+2028 or U+2029'] };
    if (/sha256:/.test(text)) problems.push('names a digest, which only the compose file may hold (D-13)');
    let doc: unknown;
    try {
      doc = loadYaml(text);
    } catch (error) {
      return { entries: [], problems: [`not valid YAML: ${(error as Error).message.split('\n')[0]}`] };
    }
    if (!isMapping(doc)) return { entries: [], problems: ['not a mapping'] };
    if (Object.keys(doc).join() !== 'vulnerabilities') {
      problems.push(`top-level keys are ${Object.keys(doc).join(', ') || 'none'}, not vulnerabilities alone`);
    }
    const list = doc.vulnerabilities;
    if (!Array.isArray(list) || list.length === 0) return { entries: [], problems: [...problems, 'no vulnerabilities list'] };

    const commentsById = entryComments(text);
    const entries: IgnoreEntry[] = [];
    list.forEach((raw: unknown, i: number) => {
      const where = `entry ${i + 1}`;
      if (!isMapping(raw)) return void problems.push(`${where}: not a mapping`);
      // expired_at is let through here only so that it gets its own message below, and not two.
      const extra = Object.keys(raw).filter((k) => !['id', 'paths', 'statement', 'expired_at'].includes(k));
      if (extra.length > 0) problems.push(`${where}: keys this project does not accept: ${extra.join(', ')}`);

      const { id, paths, statement } = raw;
      if (typeof id !== 'string' || !/^CVE-\d{4}-\d{4,}$/.test(id)) problems.push(`${where}: id is not a CVE id`);
      const scoped =
        Array.isArray(paths) &&
        paths.length > 0 &&
        paths.every((p) => typeof p === 'string' && p !== '' && !p.startsWith('/') && !/[*?[\]{}]/.test(p));
      if (!scoped) problems.push(`${where}: paths must name files, relative to the image root, without wildcards`);
      if (typeof statement !== 'string' || statement.trim().length < 40) {
        problems.push(`${where}: no statement saying why`);
      } else {
        if (!/^Not affected\./.test(statement)) problems.push(`${where}: statement does not start "Not affected."`);
        if (!/Re-assess when/.test(statement)) problems.push(`${where}: statement has no "Re-assess when", saying what ends the entry`);
      }
      // A disposition of not-affected holds while its evidence does; the statement says what ends it.
      // Any expired_at, quoted or not, is a patch-window exception, which this file does not hold.
      if ('expired_at' in raw) {
        problems.push(`${where}: carries expired_at; an entry here is a not-affected disposition and has no expiry`);
      }

      const comments = typeof id === 'string' ? commentsById[id] : undefined;
      const addedText = comments?.added;
      const added = addedText !== undefined && ISO_DAY.test(addedText) ? new Date(`${addedText}T00:00:00Z`) : undefined;
      if (added === undefined || Number.isNaN(added.getTime()) || iso(added) !== addedText) {
        problems.push(`${where}: no valid "# Added: yyyy-mm-dd" comment directly above it`);
      }
      const justification = comments?.justification;
      if (justification === undefined || !JUSTIFICATIONS.includes(justification)) {
        problems.push(`${where}: no "# Disposition: not-affected (<justification>)" comment directly above it`);
      }
      entries.push({
        id: String(id),
        paths: Array.isArray(paths) ? paths.map(String) : [],
        statement: String(statement),
        justification,
        added,
      });
    });
    return { entries, problems };
  }

  describe('the postgres exception file', () => {
    // The one vulnerability disposition the daily scan carries:
    // CVE-2025-68121 in gosu, the Go helper of the pinned postgres image, recorded as not affected. Every
    // entry must name the file it applies to, carry its date and its OpenVEX justification directly above
    // it, say "Not affected." and when to re-assess, and have no `expired_at`: it holds while its evidence
    // does, and is deleted once the scan stops reporting the CVE.
    it('holds one not-affected, path-scoped entry, with no expiry', () => {
      const text = read(POSTGRES_IGNORE);
      const { entries, problems } = auditIgnoreFile(text);
      expect(problems).toEqual([]);
      // A second disposition is a decision: it comes with an edit to this line.
      expect(entries.map((e) => e.id)).toEqual(['CVE-2025-68121']);
      // Widening the scope to another file of the image is a decision too.
      expect(entries[0].paths).toEqual(['usr/local/bin/gosu']);
      expect(entries[0].added && iso(entries[0].added)).toBe('2026-10-21');
      expect(entries[0].justification).toBe('vulnerable_code_not_present');
      const raw = (loadYaml(text) as { vulnerabilities: Doc[] }).vulnerabilities[0];
      expect(raw).not.toHaveProperty('expired_at');
    });

    it('says why: a version match, no TLS code in the binary, and when to look again', () => {
      const [entry] = auditIgnoreFile(read(POSTGRES_IGNORE)).entries;
      expect(entry.statement).toMatch(/^Not affected\./);
      expect(entry.statement).toMatch(/gosu 1\.20 \(go1\.24\.6\)/);
      // The file wraps this line in source; the folded scalar joins the pieces with a space.
      expect(entry.statement).toMatch(/no\s+crypto\/tls/);
      expect(entry.statement).toMatch(/no TLS connections/);
      expect(entry.statement).toMatch(/Re-assess when/);
    });

    it('is pointed at from the postgres pin in the compose file, with how to tell the entry still holds', () => {
      const lines = read(COMPOSE).split('\n');
      const from = lines.findIndex((l) => /^ {2}postgres:\s*$/.test(l));
      expect(from, 'the compose file has a postgres service').toBeGreaterThanOrEqual(0);
      const next = lines.findIndex((l, i) => i > from && /^ {0,2}\S/.test(l));
      const block = lines.slice(from, next === -1 ? lines.length : next).join('\n');
      expect(block).toContain(POSTGRES_IGNORE);
      expect(block).toMatch(/gosu[\s\S]*--version/);
    });

    describe('refuses', () => {
      const statement = 'Not affected. No TLS code in this helper. Re-assess when its version changes.';
      const good = [
        'vulnerabilities:',
        '  # Added: 2026-10-21',
        '  # Disposition: not-affected (vulnerable_code_not_present)',
        '  - id: CVE-2025-68121',
        '    paths:',
        '      - usr/local/bin/gosu',
        `    statement: ${statement}`,
        '',
      ].join('\n');
      const swap = (from: string, to: string) => {
        expect(good, `fixture should hold ${from}`).toContain(from);
        return good.replace(from, to);
      };

      it('accepts the shape it expects, so that the refusals below mean something', () => {
        expect(auditIgnoreFile(good).problems).toEqual([]);
      });

      it.each(JUSTIFICATIONS)('accepts the OpenVEX justification %s', (justification) => {
        expect(auditIgnoreFile(swap('vulnerable_code_not_present', justification)).problems).toEqual([]);
      });

      it.each([
        ['an expiry', `${good}    expired_at: 2026-10-28\n`, /carries expired_at/],
        ['a quoted expiry', `${good}    expired_at: "2026-10-28"\n`, /carries expired_at/],
        ['no added date', swap('  # Added: 2026-10-21\n', ''), /no valid "# Added/],
        ['an added date that is not a date', swap('2026-10-21', '2026-13-45'), /no valid "# Added/],
        ['no disposition', swap('  # Disposition: not-affected (vulnerable_code_not_present)\n', ''), /no "# Disposition/],
        ['a justification OpenVEX does not have', swap('vulnerable_code_not_present', 'looks_fine'), /no "# Disposition/],
        ['a disposition that is not not-affected', swap('not-affected (vulnerable_code_not_present)', 'in-window'), /no "# Disposition/],
        ['a statement that does not start "Not affected."', swap('Not affected. ', ''), /statement does not start "Not affected\."/],
        ['a statement that does not say when to re-assess', swap(' Re-assess when its version changes.', ''), /statement has no "Re-assess when"/],
        [
          'a second entry that has no added date of its own',
          `${good}  # Disposition: not-affected (component_not_present)\n  - id: CVE-2025-00001\n    paths:\n      - usr/bin/other\n    statement: ${statement}\n`,
          /entry 2: no valid "# Added/,
        ],
        ['no paths', swap('    paths:\n      - usr/local/bin/gosu\n', ''), /paths must name files/],
        ['an empty paths list', swap('      - usr/local/bin/gosu\n', '').replace('paths:\n', 'paths: []\n'), /paths must name files/],
        ['a wildcard path', swap('usr/local/bin/gosu', '"**/gosu"'), /paths must name files/],
        ['a path from the filesystem root', swap('usr/local/bin/gosu', '/usr/local/bin/gosu'), /paths must name files/],
        ['no statement', swap(`    statement: ${statement}\n`, ''), /no statement/],
        ['a bare word as the statement', swap(statement, 'accepted'), /no statement/],
        ['an id that is not a CVE id', swap('CVE-2025-68121', 'everything'), /not a CVE id/],
        ['an ignore of another kind', `${good}misconfigurations:\n  - id: AVD-DS-0002\n`, /not vulnerabilities alone/],
        ['a PURL list it has not been asked for', swap('    statement:', '    purls:\n      - pkg:golang/stdlib\n    statement:'), /keys this project does not accept: purls/],
        ['a digest', `${good}# pinned at sha256:${'a'.repeat(64)}\n`, /names a digest/],
        ['YAML that does not parse', 'vulnerabilities: [\n', /not valid YAML/],
      ])('%s', (_what, text, pattern) => {
        expect(auditIgnoreFile(text).problems.join('\n')).toMatch(pattern);
      });
    });
  });

  describe('the scan loop', () => {
    const web = `ghcr.io/example-owner/makrai-web@${SHA256('a')}`;
    const migrator = `ghcr.io/example-owner/makrai-migrator@${SHA256('b')}`;
    const postgres = `postgres:16-alpine@${SHA256('c')}`;
    const nginx = `nginx:1.31-alpine@${SHA256('d')}`;

    /**
     * The stand-in `docker`. It records each call, fails for the references in FAKE_DOCKER_FAIL, and
     * otherwise gives the verdict Trivy gives for FAKE_FINDINGS[ref], the fixable CRITICALs found in that
     * image, under the flags and the ignore file the call carries: exit 1 for any finding the ignore file
     * does not cover, when `--exit-code 1` is there. A call whose `--scanners` is exactly `secret` reads
     * FAKE_SECRETS[ref] instead (JSON like FAKE_FINDINGS, each `{ rule, severity }`), keeps the findings
     * whose severity is in the call's comma-separated `--severity`, ignores any `--ignorefile`, and exits 1
     * if any remain when `--exit-code 1` is there. Real Trivy would apply an `--ignorefile` to secret
     * findings by rule id; the model ignores it because no secret call may carry one (test 2 forbids it). Its model of the ignore file is Trivy's documented
     * one: an entry covers a finding with its id at one of its paths, and is dropped once its
     * `expired_at` is before now. What no stand-in can show is Trivy itself; the first scan is that proof.
     */
    const TRIVY_MODEL = [
      '#!/usr/bin/env node',
      "const fs = require('fs');",
      'const args = process.argv.slice(2);',
      "fs.appendFileSync(process.env.FAKE_DOCKER_LOG, args.join(' ') + '\\n');",
      'const ref = args[args.length - 1];',
      "if ((process.env.FAKE_DOCKER_FAIL || '').split(' ').filter(Boolean).some((f) => ref.endsWith(f))) process.exit(1);",
      "if (args[args.indexOf('--scanners') + 1] === 'secret') {",
      "  const wanted = args[args.indexOf('--severity') + 1].split(',');",
      "  const kept = (JSON.parse(process.env.FAKE_SECRETS || '{}')[ref] || []).filter((s) => wanted.includes(s.severity));",
      "  process.exit(kept.length > 0 && args[args.indexOf('--exit-code') + 1] === '1' ? 1 : 0);",
      '}',
      "const findings = JSON.parse(process.env.FAKE_FINDINGS || '{}')[ref] || [];",
      "const at = args.indexOf('--ignorefile');",
      'let entries = [];',
      'if (at !== -1) {',
      '  const inside = args[at + 1];',
      "  const mount = args.filter((a, i) => args[i - 1] === '--volume').map((v) => v.split(':')).find((m) => m[1] === inside);",
      "  if (!mount) { console.error('the ignore file is not mounted'); process.exit(1); }",
      "  const doc = require(process.env.JS_YAML).load(fs.readFileSync(mount[0], 'utf8'));",
      '  const now = new Date(process.env.FAKE_NOW);',
      '  entries = doc.vulnerabilities.filter((e) => !(e.expired_at && e.expired_at < now));',
      '}',
      'const open = findings.filter((f) => !entries.some((e) => e.id === f.id && (!e.paths || e.paths.includes(f.path))));',
      "process.exit(open.length > 0 && args[args.indexOf('--exit-code') + 1] === '1' ? 1 : 0);",
      '',
    ].join('\n');

    interface Finding {
      id: string;
      path: string;
    }

    /** The day the exception was added, which is a day it applies on. */
    const exemptDay = () => iso(auditIgnoreFile(read(POSTGRES_IGNORE)).entries[0].added!);

    /** The excepted finding, as the exception file names it. */
    const exempted = (): Finding => {
      const [entry] = auditIgnoreFile(read(POSTGRES_IGNORE)).entries;
      return { id: entry.id, path: entry.paths[0] };
    };

    /** Runs the scan step with the stand-in `docker`. `failing` names references that fail outright. */
    function scanWith(
      failing: string[],
      opts: {
        images?: string[];
        findings?: Record<string, Finding[]>;
        now?: string;
        scanners?: string;
        secrets?: Record<string, { rule: string; severity: string }[]>;
      } = {},
    ): { status: number | null; stdout: string; calls: string[]; home: string } {
      const { scan } = load();
      const step = stepRunning(scan, /docker run/, 'runs Trivy');
      const dir = tempDir('loop');
      const bin = join(dir, 'bin');
      mkdirSync(bin);
      writeFileSync(join(bin, 'docker'), TRIVY_MODEL);
      chmodSync(join(bin, 'docker'), 0o755);
      const temp = join(dir, 'runner-temp');
      mkdirSync(temp);
      writeFileSync(join(temp, 'images.txt'), (opts.images ?? [web, migrator, postgres, nginx]).join('\n') + '\n');
      const log = join(dir, 'docker.log');
      const r = runScript(
        step.run,
        dir,
        {
          RUNNER_TEMP: temp,
          TRIVY_IMAGE: load().w.env.TRIVY_IMAGE,
          SCANNERS: opts.scanners ?? 'vuln',
          // The step runs in the checked-out workspace, where the exception file is.
          GITHUB_WORKSPACE: REPO_ROOT,
          JS_YAML: join(REPO_ROOT, 'node_modules/js-yaml'),
          FAKE_DOCKER_LOG: log,
          FAKE_DOCKER_FAIL: failing.join(' '),
          FAKE_FINDINGS: JSON.stringify(opts.findings ?? {}),
          FAKE_SECRETS: JSON.stringify(opts.secrets ?? {}),
          FAKE_NOW: opts.now ?? exemptDay(),
        },
        bin,
      );
      return {
        status: r.status,
        stdout: r.out,
        calls: existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter(Boolean) : [],
        home: dir,
      };
    }

    describe('the secret check (D-344)', () => {
      const HIGH = { rule: 'private-key', severity: 'HIGH' };
      const CRIT = { rule: 'aws-access-key-id', severity: 'CRITICAL' };
      const MED = { rule: 'slack-web-hook', severity: 'MEDIUM' };
      const SECRET_FLAGS = '--scanners secret --severity HIGH,CRITICAL --exit-code 1 ';
      const VULN_FLAGS = '--severity CRITICAL --ignore-unfixed --exit-code 1 ';
      const isSecret = (c: string) => c.includes('--scanners secret ');
      const escapeRe = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

      it('with vuln alone (the daily scan), makes one call per image and no secret call', () => {
        const r = scanWith([]);
        expect(r.status).toBe(0);
        expect(r.calls).toHaveLength(4);
        expect(r.calls.filter(isSecret)).toHaveLength(0);
      });

      it('with vuln,secret, scans each image for vulnerabilities and then for secrets, with the exact flags', () => {
        const r = scanWith([], { scanners: 'vuln,secret' });
        expect(r.status).toBe(0);
        expect(r.calls.map((c) => c.split(' ').pop())).toEqual([web, web, migrator, migrator, postgres, postgres, nginx, nginx]);
        r.calls.forEach((c, i) => {
          if (i % 2 === 0) {
            expect(c).toContain('--scanners vuln ');
            expect(c).toContain(VULN_FLAGS);
          } else {
            expect(c).toContain(SECRET_FLAGS);
            expect(c, 'no ignore file, no unfixed filter, no allow file').not.toMatch(
              /--ignorefile|trivyignore|--ignore-unfixed|--secret-config|--exit-code 0|--skip-/,
            );
          }
        });
        expect(
          r.calls.filter((c) => c.includes('--ignorefile')).map((c) => c.split(' ').pop()),
          'only the postgres vulnerability call',
        ).toEqual([postgres]);
      });

      it('mounts the Docker config on both calls for the ghcr.io images and on none for the others', () => {
        const r = scanWith([], { scanners: 'vuln,secret' });
        const mount = `${r.home}/.docker/config.json:/root/.docker/config.json:ro`;
        for (const c of r.calls) expect(c.includes(mount), c.split(' ').pop()).toBe(c.split(' ').pop()!.startsWith('ghcr.io/'));
        expect(r.calls.filter((c) => c.includes('config.json'))).toHaveLength(4);
      });

      it('fails the run for a HIGH or CRITICAL secret in any one image, says which, and still scans the rest', () => {
        for (const bad of [web, migrator, postgres, nginx])
          for (const s of [HIGH, CRIT]) {
            const r = scanWith([], { scanners: 'vuln,secret', secrets: { [bad]: [s] } });
            expect(r.status, `${s.severity} secret in ${bad}`).not.toBe(0);
            expect(r.calls).toHaveLength(8);
            expect(r.stdout).toMatch(new RegExp(`::error::${escapeRe(bad)}.*HIGH or CRITICAL secret`));
          }
      });

      it('lets a secret rated below HIGH pass, as the owner chose', () => {
        expect(scanWith([], { scanners: 'vuln,secret', secrets: { [web]: [MED] } }).status).toBe(0);
      });

      it('gives the first call every scanner but secret, wherever secret stands in the input', () => {
        const first = (s: string) => scanWith([], { scanners: s }).calls.find((c) => !isSecret(c))!;
        expect(first('secret,vuln')).toContain('--scanners vuln ');
        expect(first('misconfig,secret,license')).toContain('--scanners misconfig,license ');
        expect(first('vuln,secret,misconfig,license')).toContain('--scanners vuln,misconfig,license ');
      });

      it('with secret alone, makes only the secret call', () => {
        const r = scanWith([], { scanners: 'secret' });
        expect(r.status).toBe(0);
        expect(r.calls).toHaveLength(4);
        expect(r.calls.every((c) => c.includes(SECRET_FLAGS))).toBe(true);
      });

      it('fails the run when a secret call cannot run, and scans the rest', () => {
        const r = scanWith([nginx], { scanners: 'secret' });
        expect(r.status).not.toBe(0);
        expect(r.calls).toHaveLength(4);
        expect(r.stdout).toContain(`::error::${nginx} has a HIGH or CRITICAL secret, or could not be scanned`);
      });

      it('fails closed, with no scan, when no scanner is named', () => {
        const r = scanWith([], { scanners: ',' });
        expect(r.status).not.toBe(0);
        expect(r.calls).toHaveLength(0);
      });
    });

    it('passes when every image is clean, and scans all four', () => {
      const r = scanWith([]);
      expect(r.status).toBe(0);
      expect(r.calls.map((c) => c.split(' ').pop())).toEqual([web, migrator, postgres, nginx]);
    });

    it('fails the run if any one image fails, whichever it is, after scanning the rest', () => {
      for (const bad of [web, migrator, postgres, nginx]) {
        const r = scanWith([bad]);
        expect(r.status, `${bad} failing must fail the step`).not.toBe(0);
        expect(r.calls, 'the other images are still scanned').toHaveLength(4);
      }
    });

    it('mounts the Docker config for the ghcr.io images and for no other', () => {
      const r = scanWith([]);
      const mount = `${r.home}/.docker/config.json:/root/.docker/config.json:ro`;
      for (const call of r.calls) {
        const ref = call.split(' ').pop()!;
        expect(call.includes(mount), ref).toBe(ref.startsWith('ghcr.io/'));
        expect(call, 'no credential flag or variable in any call').not.toMatch(/--username|--password|(^|\s)-e\s|TRIVY_/);
      }
      expect(r.calls.filter((c) => c.includes('config.json'))).toHaveLength(2);
      for (const call of r.calls) {
        expect(call, 'the exact flags, on every image').toContain('--severity CRITICAL --ignore-unfixed --exit-code 1 ');
      }
    });

    describe('the exception for the postgres image', () => {
      /** The container-side path of the ignore file in a call, and the host path mounted there, read-only. */
      function ignoreFileOf(call: string): { inside: string; host: string } | undefined {
        const tokens = call.split(' ');
        const at = tokens.indexOf('--ignorefile');
        if (at === -1) return undefined;
        const inside = tokens[at + 1];
        const mount = tokens.filter((t, i) => tokens[i - 1] === '--volume').map((v) => v.split(':')).find((m) => m[1] === inside);
        expect(mount, `${inside} should be mounted`).toBeDefined();
        expect(mount![2], 'read-only').toBe('ro');
        return { inside, host: mount![0] };
      }

      it('hands the file to the postgres image alone, read-only, and to no other', () => {
        const r = scanWith([]);
        expect(r.calls).toHaveLength(4);
        for (const call of r.calls) {
          const ref = call.split(' ').pop()!;
          const file = ignoreFileOf(call);
          if (ref.startsWith('postgres:')) {
            expect(file?.host, 'the file in the checkout').toBe(`${REPO_ROOT}/${POSTGRES_IGNORE}`);
          } else {
            expect(file, `${ref} gets no ignore file`).toBeUndefined();
            expect(call, `${ref} mounts nothing of the exception`).not.toContain('trivyignore');
          }
        }
        expect(r.calls.filter((c) => c.includes('--ignorefile'))).toHaveLength(1);
      });

      it('goes by the name the compose file gives, so a name that merely holds postgres gets nothing', () => {
        const others = [
          `ghcr.io/example-owner/postgres-tools@${SHA256('e')}`,
          `mypostgres:16@${SHA256('f')}`,
          `docker.io/library/postgres:16@${SHA256('1')}`,
          `registry.example.invalid/postgres:16@${SHA256('2')}`,
          // Names that only start with "postgres": the case arm must keep its colon.
          `postgres-exporter:0.15@${SHA256('3')}`,
          `postgrest/postgrest:v12@${SHA256('4')}`,
        ];
        const r = scanWith([], { images: [...others, postgres] });
        expect(r.calls.filter((c) => c.includes('--ignorefile')).map((c) => c.split(' ').pop())).toEqual([postgres]);
      });

      it('keeps the exact flags on the postgres call, with nothing that turns a finding into a pass', () => {
        const call = scanWith([]).calls.find((c) => c.endsWith(postgres))!;
        expect(call).toContain('--severity CRITICAL --ignore-unfixed --exit-code 1 ');
        expect(call).not.toMatch(/--exit-code 0|--ignore-policy|--skip-|--severity (?!CRITICAL )/);
      });

      it('lets the postgres image pass with the excepted CVE at the excepted path, and nothing else', () => {
        const r = scanWith([], { findings: { [postgres]: [exempted()] } });
        expect(r.status).toBe(0);
      });

      it('still fails the run for a different CRITICAL in the postgres image, and scans the rest', () => {
        const r = scanWith([], { findings: { [postgres]: [exempted(), { id: 'CVE-2099-0001', path: exempted().path }] } });
        expect(r.status).not.toBe(0);
        expect(r.calls, 'the other images are still scanned').toHaveLength(4);
      });

      it('still fails the run for the excepted CVE anywhere but the excepted path', () => {
        const r = scanWith([], { findings: { [postgres]: [{ id: exempted().id, path: 'usr/local/bin/other' }] } });
        expect(r.status).not.toBe(0);
      });

      it.each([
        ['a release image', web],
        ['the other release image', migrator],
        ['nginx', nginx],
      ])('still fails the run for the excepted CVE in %s', (_what, ref) => {
        const r = scanWith([], { findings: { [ref]: [exempted()] } });
        expect(r.status).not.toBe(0);
      });

      it('applies on any day: it has no expiry', () => {
        const findings = { [postgres]: [exempted()] };
        for (const now of ['2026-10-21', '2026-10-22', '2099-01-01']) {
          expect(scanWith([], { findings, now }).status, now).toBe(0);
        }
      });
    });
  });

  describe('the list of images to scan', () => {
    const collectStep = () => stepRunning(load().scan, /docker-compose\.prod\.yml/, 'collects the images');
    const web = `ghcr.io/example-owner/makrai-web@${SHA256('a')}`;
    const migrator = `ghcr.io/example-owner/makrai-migrator@${SHA256('b')}`;
    const good = `web: ${web}\nmigrator: ${migrator}\n`;

    /** Runs the step in a scratch checkout holding the real compose file, with a stand-in `gh`. */
    function collectWith(body: string | undefined): { status: number | null; out: string; images: string[] } {
      const dir = tempDir('collect');
      mkdirSync(join(dir, 'docker'));
      writeFileSync(join(dir, COMPOSE), read(COMPOSE));
      const bin = join(dir, 'bin');
      mkdirSync(bin);
      writeFileSync(
        join(bin, 'gh'),
        '#!/bin/sh\n[ -f "$FAKE_RELEASE_BODY" ] || { echo "release not found" >&2; exit 1; }\ncat "$FAKE_RELEASE_BODY"\n',
      );
      chmodSync(join(bin, 'gh'), 0o755);
      const bodyFile = join(dir, 'body.md');
      if (body !== undefined) writeFileSync(bodyFile, body);
      const temp = join(dir, 'runner-temp');
      mkdirSync(temp);
      const r = runScript(
        collectStep().run,
        dir,
        {
          GH_TOKEN: 'unused',
          GITHUB_REPOSITORY: 'Example-Owner/example-repo',
          OWNER: 'Example-Owner',
          RUNNER_TEMP: temp,
          FAKE_RELEASE_BODY: bodyFile,
        },
        bin,
      );
      const list = join(temp, 'images.txt');
      return { ...r, images: existsSync(list) ? readFileSync(list, 'utf8').split('\n').filter(Boolean) : [] };
    }

    it('is the latest release\'s two digests plus every digest the compose file pins', () => {
      const r = collectWith(good);
      expect(r.status, r.out).toBe(0);
      const pinned = [...read(COMPOSE).matchAll(/^\s*image:\s*(\S+@sha256:[0-9a-f]{64})/gm)].map((m) => m[1]);
      expect(r.images).toEqual([web, migrator, ...pinned]);
      expect(r.images.some((i) => i.startsWith('postgres:'))).toBe(true);
      expect(r.images.some((i) => i.startsWith('nginx:'))).toBe(true);
    });

    it('stops when there is no release, or the body is not what release.yml writes', () => {
      const cases: Record<string, string | undefined> = {
        'no release': undefined,
        'empty body': '',
        'no migrator line': `web: ${web}\n`,
        'no web line': `migrator: ${migrator}\n`,
        'two web lines': `${good}web: ${web}\n`,
        'another owner': good.replace('example-owner', 'someone-else'),
        'another registry': good.replace('ghcr.io/', 'registry.example.invalid/'),
        'a tag, not a digest': `web: ghcr.io/example-owner/makrai-web:v0.2.0\nmigrator: ${migrator}\n`,
        'a short digest': good.replace(SHA256('a'), `sha256:${'a'.repeat(63)}`),
        'a long digest': good.replace(SHA256('a'), `sha256:${'a'.repeat(65)}`),
        'text after the digest': good.replace(`${SHA256('a')}\n`, `${SHA256('a')} (old)\n`),
        'a name that is not ours': good.replace('makrai-web', 'other-web'),
      };
      for (const [what, body] of Object.entries(cases)) {
        const r = collectWith(body);
        expect(r.status, `${what} must stop the scan: ${r.out}`).not.toBe(0);
      }
    });

    it('reads a release body with Windows line endings', () => {
      const r = collectWith(good.replace(/\n/g, '\r\n'));
      expect(r.status, r.out).toBe(0);
      expect(r.images.slice(0, 2)).toEqual([web, migrator]);
    });
  });
});

describe('the deployment runbook, sections 8 and 9', () => {
  const md = () => read(DEPLOYMENT);

  /** From the heading line that starts with `heading` to the next heading. */
  function section(heading: string): string {
    const lines = md().split('\n');
    const at = lines.findIndex((l) => l.startsWith(heading));
    expect(at, `${DEPLOYMENT} should have a heading starting ${JSON.stringify(heading)}`).toBeGreaterThan(-1);
    const rest = lines.slice(at + 1);
    const end = rest.findIndex((l) => /^#{2,3} /.test(l));
    return [lines[at], ...(end === -1 ? rest : rest.slice(0, end))].join('\n');
  }

  it('moves the checkout to the release tag as <operator>, by fetch and detached checkout, never a pull (8.3, 9.2)', () => {
    const s83 = section('### 8.3');
    expect(s83).toContain('sudo -u <operator> git -C /srv/makrai/app fetch --tags origin');
    expect(s83).toContain('sudo -u <operator> git -C /srv/makrai/app checkout --detach vX.Y.Z');
    expect(section('### 9.2')).toContain('sudo -u <operator> git -C /srv/makrai/app checkout --detach vA.B.C');
    for (const heading of ['### 8.2', '### 8.3', '### 9.2']) {
      const gitLines = section(heading).split('\n').filter((l) => /\bgit -C\b/.test(l));
      expect(gitLines.length, heading).toBeGreaterThan(0);
      expect(gitLines.filter((l) => !l.includes('sudo -u <operator> git -C')), `${heading}: git runs as <operator>, from root's session`).toEqual([]);
      expect(gitLines.filter((l) => /\bpull\b/.test(l)), `${heading}: no pull`).toEqual([]);
    }
  });

  it('gives the real reason to run Compose from docker/, without the second-stack story (section 8)', () => {
    const intro = section('## 8.').replace(/\s+/g, ' ');
    expect(intro).toContain(
      "checked 2026-09-01 against the running containers' `com.docker.compose.project` label. The relative `-f docker-compose.prod.yml` and `--env-file ../.env` resolve only from `/srv/makrai/app/docker`, and Compose names the project after the compose file's directory.",
    );
    const all = read(DEPLOYMENT).replace(/\s+/g, ' ');
    expect(all).not.toMatch(/derives the project from the working directory|starts a second one|second, empty stack|app_postgres_data/);
  });

  it('names the exact commands that put the checkout and .env back when step 3 fails (8.3)', () => {
    const s83 = section('### 8.3').replace(/\s+/g, ' ');
    expect(s83).toContain(
      'with the first three commands of 9.2: the `checkout --detach`, `set_env WEB_IMAGE` and `set_env MIGRATOR_IMAGE`.',
    );
    // and those really are the first three commands of the 9.2 block
    const commands = section('### 9.2')
      .split('\n')
      .filter((l) => l.trim() !== '' && !l.trim().startsWith('#') && !l.startsWith('```') && /^(sudo|set_env|\$C|docker)/.test(l));
    expect(commands.slice(0, 3).map((l) => l.replace(/ 'ghcr.*$/, ''))).toEqual([
      'sudo -u <operator> git -C /srv/makrai/app checkout --detach vA.B.C',
      'set_env WEB_IMAGE',
      'set_env MIGRATOR_IMAGE',
    ]);
  });

  it('shows whether default.conf changed before step 7 acts on it (8.3)', () => {
    const s83 = section('### 8.3');
    const command = 'sudo -u <operator> git -C /srv/makrai/app diff --stat <PREV tag> <new tag> -- docker/nginx/default.conf';
    expect(s83).toContain(command);
    expect(s83.indexOf(command), 'before the first nginx -t').toBeLessThan(s83.indexOf('nginx -t \\'));
    expect(s83.replace(/\s*\n#\s*/g, ' ')).toContain('empty output means it did not, and 7b does not apply');
  });

  it('watches the run for this tag, and waits until it exists (8.1)', () => {
    const s81 = section('### 8.1');
    expect(s81).toContain('--workflow release.yml --branch vX.Y.Z --limit 1');
    expect(s81).toContain("--jq '.[0].databaseId // empty'");
    expect(s81).toContain('until [ -n "$ID" ]');
    expect(s81).toContain('gh run watch "$ID"');
    expect(s81, 'a bare --limit 1 would watch the previous release').not.toMatch(/--workflow release\.yml --limit 1/);
  });

  it('writes down the pre-migration backup (8.2), and 9.3 restores that one and says what is lost', () => {
    expect(section('### 8.2')).toContain('ls -t /srv/makrai/backups/makrai-*.sql.gz.gpg | head -n 1');
    expect(section('### 8.2')).toMatch(/Write it down as BACKUP/);
    const s93 = section('### 9.3');
    expect(s93).toMatch(/Restore \*\*BACKUP\*\*, the file 8\.2 wrote down/);
    expect(s93).toMatch(/Not simply the newest/);
    expect(s93).toMatch(/every write since that copy was\s+taken is lost for good/);
    expect(s93).toContain('/usr/local/bin/makrai-backup.sh');
    expect(s93, 'points to the restore procedure').toContain('backup-restore.md');
  });

  it('gives the migrator a rollback image, and sets it before the restore procedure runs it (8.3, 9.3)', () => {
    const s83 = section('### 8.3');
    expect(s83).toContain('docker image tag "$(docker inspect -f \'{{.Image}}\' docker-nextjs-1)" makrai-nextjs:rollback');
    expect(s83).toContain('docker image tag docker-migrator makrai-migrator:rollback');
    const s93 = section('### 9.3');
    expect(s93).toContain('makrai-migrator:rollback');
    expect(s93.indexOf('**Before** backup-restore.md section 4.4')).toBeGreaterThan(-1);
    expect(s93.indexOf('set_env MIGRATOR_IMAGE')).toBeGreaterThan(s93.indexOf('**Before** backup-restore.md section 4.4'));
    expect(s93.indexOf('Follow backup-restore.md section 4 in order')).toBeGreaterThan(s93.indexOf('set_env MIGRATOR_IMAGE'));
    // and the restore procedure runs the migrator from the right directory, without its dependencies
    expect(read(BACKUP_RESTORE)).toContain('--profile tools run --rm --no-deps migrator');
  });

  it('waits for the app to be healthy before it says the deploy or rollback worked (8.3 step 5, 9.2)', () => {
    for (const heading of ['### 8.3', '### 9.2']) {
      const s = section(heading);
      expect(s, heading).toContain('$C up -d --no-deps --wait --wait-timeout 120 nextjs');
      expect(s, `${heading}: no unconditional up of nextjs without --wait`).not.toMatch(/^\$C up -d --no-deps nextjs$/m);
    }
  });

  it('puts the other services back on a rollback, and says how to tell (9.2)', () => {
    const s92 = section('### 9.2');
    expect(s92).toContain('git -C /srv/makrai/app diff --stat vA.B.C vX.Y.Z -- docker/');
    // --stat names files; the compose diff shows which service block changed.
    expect(s92).toContain('git -C /srv/makrai/app diff vA.B.C vX.Y.Z -- docker/docker-compose.prod.yml');
    expect(s92).toContain('$C up -d --no-deps <service>');
    expect(s92.indexOf('diff --stat')).toBeLessThan(s92.indexOf('docker-compose.prod.yml\n'));
    expect(s92.indexOf('docker/docker-compose.prod.yml\n')).toBeLessThan(s92.indexOf('$C up -d --no-deps <service>'));
  });

  it('tells the first-release rollback to run the one nextjs line, because the checkout has not moved (9.2)', () => {
    const text = section('### 9.2').replace(/\s+/g, ' ');
    expect(text).toContain(
      'run only the `$C up -d --no-deps --wait --wait-timeout 120 nextjs` line; the rest of the block does not apply, because the checkout has not moved.',
    );
  });

  describe('nginx is tested before it is restarted (8.3 step 7, 9.2)', () => {
    // The mounts are read from the compose file, so the throwaway container cannot drift from the real one.
    const lines = withoutComments(read(COMPOSE));
    const servicesBody = topLevel(lines, 'services')!;
    const at = servicesBody.findIndex((l) => /^ {2}nginx:\s*$/.test(l));
    const nginxBody = nestedUnder(servicesBody, at);
    const volumes = nestedUnder(nginxBody, nginxBody.findIndex((l) => /^ {4}volumes:/.test(l)))
      .map((l) => /^\s*-\s*(\S+)\s*$/.exec(l)?.[1])
      .filter((v): v is string => v !== undefined);
    const project = dirnameOf(COMPOSE);

    function dirnameOf(path: string): string {
      return path.split('/').slice(-2, -1)[0];
    }

    it('reads the two bind mounts nginx has from the compose file', () => {
      expect(volumes).toEqual(['./nginx/${NGINX_CONF:-default.conf}:/etc/nginx/conf.d/default.conf', '/etc/ssl/makrai:/etc/ssl/makrai:ro']);
    });

    it.each(['### 8.3', '### 9.2'])('%s: nginx is recreated or restarted only after the new image and file pass nginx -t', (heading) => {
      const s = section(heading);
      const [conf, certs] = volumes;
      // Production leaves NGINX_CONF unset, so the file the runbook tests is the default one. (The
      // `:-` inside the variable is why this is not conf.split(':').)
      const [, confSource, confTarget] = /^(.+?):(\/\S+)$/.exec(conf.replace('${NGINX_CONF:-default.conf}', 'default.conf'))!;
      const hostConf = `/srv/makrai/app/${project}/${confSource.replace(/^\.\//, '')}`;
      const test = [
        'docker run --rm --network ' + project + '_default \\',
        `  -v ${hostConf}:${confTarget}:ro \\`,
        `  -v ${certs} \\`,
        `  "$($C config --images | grep '^nginx:')" nginx -t \\`,
      ].join('\n');
      // Both ways of changing nginx are chained on the test: a new image is recreated (which picks up
      // the new file too), a changed file alone is restarted.
      expect(s).toContain(`${test}\n  && $C up -d --no-deps nginx`);
      expect(s).toContain(`${test}\n  && docker restart docker-nginx-1`);
      // And there is no other way: the recreate and the restart each appear once, and each follows a test.
      expect(s.match(/up -d --no-deps nginx/g), 'the only recreate of nginx is the chained one').toHaveLength(1);
      expect(s.match(/docker restart docker-nginx-1/g), 'the only restart is the chained one').toHaveLength(1);
      expect(s.match(/nginx -t \\/g)).toHaveLength(2);
      // The generic recreate line leaves nginx to those, so a new nginx never starts untested.
      expect(s).toMatch(/other than nginx/);
      expect(s, 'never a reload').not.toMatch(/nginx -s reload/);
    });

    const compose = spawnSync('docker', ['compose', 'version'], { encoding: 'utf8' });
    it.skipIf(compose.status !== 0)('the image lookup in that block names the pinned nginx image', () => {
      const r = spawnSync(
        'bash',
        ['-c', `C="docker compose -f docker-compose.prod.yml"; $C config --images | grep '^nginx:'`],
        {
          cwd: join(REPO_ROOT, 'docker'),
          encoding: 'utf8',
          env: envOf({
            PATH: process.env.PATH ?? '',
            HOME: tmpdir(),
            WEB_IMAGE: `ghcr.io/example-owner/makrai-web@${SHA256('a')}`,
            MIGRATOR_IMAGE: `ghcr.io/example-owner/makrai-migrator@${SHA256('b')}`,
          }),
        },
      );
      expect(r.status, r.stderr).toBe(0);
      const pinned = [...read(COMPOSE).matchAll(/^\s*image:\s*(nginx:\S+@sha256:[0-9a-f]{64})/gm)].map((m) => m[1]);
      expect(r.stdout.trim().split('\n')).toEqual(pinned);
    });
  });

  it('compares the running image\'s version label with the checkout\'s tag (8.4), and release.yml sets that label', () => {
    const s84 = section('### 8.4');
    expect(s84).toContain('org.opencontainers.image.version');
    expect(s84).toContain("sudo -u <operator> git -C /srv/makrai/app describe --tags --exact-match | sed 's/^v//'");
    expect(s84).toContain('makrai-nextjs:rollback');
    expect(s84.match(/echo SAME \|\| echo DIFFERENT/g)).toHaveLength(2);
    const build = stepRunning(jobOf(parseWorkflow(RELEASE), 'release'), /docker build/, 'builds the images');
    expect(build.run).toContain('--label "org.opencontainers.image.version=${GITHUB_REF_NAME#v}"');
  });
});

describe('Compose is run the same way in every runbook that runs it (P5)', () => {
  // `docker compose` on the production file needs --env-file (the file requires WEB_IMAGE and
  // MIGRATOR_IMAGE) and must run from docker/, where the live stack's project name comes from.
  const FILES = [BACKUP_RESTORE, TROUBLESHOOTING];
  const FORM = '--env-file ../.env -f docker-compose.prod.yml';

  /** The fenced blocks of a document, with the line number of each block's first line. */
  function fences(file: string): { start: number; lines: string[] }[] {
    const out: { start: number; lines: string[] }[] = [];
    let open: { start: number; lines: string[] } | undefined;
    read(file).split('\n').forEach((line, i) => {
      if (line.trimStart().startsWith('```')) {
        if (open) {
          out.push(open);
          open = undefined;
        } else {
          open = { start: i + 2, lines: [] };
        }
      } else if (open) {
        open.lines.push(line);
      }
    });
    return out;
  }

  it.each(FILES)('%s: every Compose command uses the section 8 form', (file) => {
    const text = read(file).split('\n');
    const commands = text.filter((l) => /docker compose\b.*\s-f\s/.test(l));
    expect(commands.length, `${file}: found no Compose command, so the scan is wrong`).toBeGreaterThan(0);
    expect(commands.filter((l) => !l.includes(FORM))).toEqual([]);
    expect(text.filter((l) => /-f docker\/docker-compose\.prod\.yml|--env-file \.env\b/.test(l))).toEqual([]);
    expect(
      text.filter((l) => /docker compose\b.*\brun\b/.test(l) && !l.includes('--no-deps')),
      'a `run` without --no-deps can recreate the postgres it depends on',
    ).toEqual([]);
  });

  it.each(FILES)('%s: every block that runs Compose is in docker/ first', (file) => {
    const blocks = fences(file).filter((b) => b.lines.some((l) => /^\s*docker compose\b/.test(l)));
    expect(blocks.length, `${file}: no fenced Compose command found`).toBeGreaterThan(0);
    const bad = blocks.filter((b) => {
      const first = b.lines.findIndex((l) => /^\s*docker compose\b/.test(l));
      return !b.lines.slice(0, first).some((l) => l.trim() === 'cd /srv/makrai/app/docker');
    });
    expect(bad.map((b) => `${file}:${b.start}`)).toEqual([]);
    // and in a table row or sentence, the same line says where to run it
    const inline = read(file).split('\n').filter((l) => /`[^`]*docker compose\b[^`]*-f /.test(l));
    expect(inline.filter((l) => !l.includes('cd /srv/makrai/app/docker && docker compose'))).toEqual([]);
  });

  it('nothing in either runbook still builds on the host', () => {
    for (const file of FILES) {
      expect(
        read(file).split('\n').filter((l) => /up -d --build|docker compose[^`]* build\b|build --no-cache nextjs/.test(l)),
        file,
      ).toEqual([]);
    }
  });
});

describe('SECURITY.md describes the release process', () => {
  it('names releases, not "no released version"', () => {
    const md = read('SECURITY.md');
    const start = md.indexOf('## Supported versions');
    const section = md.slice(start, md.indexOf('\n## ', start + 1));
    expect(section).toContain('release.yml');
    expect(section).toContain('`vX.Y.Z`');
    expect(section).toContain('latest release');
    expect(section).not.toMatch(/no released version|no git tag exists/i);
  });
});

describe('deployment.md sections 6 and 11 run Compose as section 8 does', () => {
  const md = read(DEPLOYMENT);
  const between = (from: string, to: string) => md.slice(md.indexOf(from), md.indexOf(to));
  const FORM = 'C="docker compose --env-file ../.env -f docker-compose.prod.yml"';
  const six = between('## 6. First Deployment', '## 7. Monitoring Setup');
  const eleven = between('## 11. Quick Reference', '## 12. Operator access');

  it('finds both sections', () => {
    expect(six.length).toBeGreaterThan(500);
    expect(eleven.length).toBeGreaterThan(300);
  });

  it('section 6: every block that runs Compose sets $C from docker/ first, and nothing uses the old form', () => {
    expect(six).not.toMatch(/-f docker\/docker-compose\.prod\.yml|--env-file \.env\b|docker compose [^\n]*\bup\b[^\n]*--build/);
    const blocks = [...six.matchAll(/```bash\n([\s\S]*?)```/g)].map((m) => m[1]).filter((b) => /\$C\b/.test(b));
    expect(blocks.length, 'section 6 should have blocks that use $C').toBeGreaterThanOrEqual(6);
    for (const block of blocks) {
      const first = block.split('\n').findIndex((l) => /\$C\b/.test(l));
      const before = block.split('\n').slice(0, first);
      expect(before, block.slice(0, 80)).toContain('cd /srv/makrai/app/docker');
      expect(before, block.slice(0, 80)).toContain(FORM);
    }
  });

  it('section 6: no block reads .env or scripts/ before moving to /srv/makrai/app, or runs $C anywhere but docker/', () => {
    const blocks = [...six.matchAll(/```bash\n([\s\S]*?)```/g)].map((m) => m[1]);
    expect(blocks.length).toBeGreaterThanOrEqual(9);
    const bad: string[] = [];
    let repoRelative = 0;
    for (const block of blocks) {
      let cwd = 'unknown';
      for (const line of block.split('\n')) {
        const text = line.trim();
        if (text.startsWith('#')) continue;
        if (/^cd \/srv\/makrai\/app\/docker$/.test(text)) cwd = 'docker';
        else if (/^cd \/srv\/makrai\/app$/.test(text)) cwd = 'app';
        // `.env` and `scripts/` named relative to the repository root, as opposed to `../.env`.
        if (/(^|[\s'"=(])(\.\/\.env|\.env|scripts\/)/.test(text.replace(/\.\.\/\.env/g, ''))) {
          repoRelative += 1;
          if (cwd !== 'app') bad.push(`needs /srv/makrai/app, in ${cwd}: ${text.slice(0, 70)}`);
        }
        if (/\$C\b/.test(text) && cwd !== 'docker') bad.push(`needs /srv/makrai/app/docker, in ${cwd}: ${text.slice(0, 70)}`);
      }
    }
    expect(repoRelative, 'the scan should see the 6.4 provisioning commands').toBeGreaterThanOrEqual(5);
    expect(bad).toEqual([]);
  });

  it('every run, and every up that names a service, carries --no-deps; the all-services up does not', () => {
    const commands = [...six.split('\n'), ...eleven.split('\n')].filter((l) => /^(\$C |\| .*`\$C )/.test(l.trim()) || /^\$C /.test(l));
    expect(commands.length, 'the commands were not found').toBeGreaterThan(6);
    for (const l of commands) {
      if (/\brun\b/.test(l) || /\bup -d (--no-deps )?(nextjs|postgres|nginx)\b/.test(l)) {
        expect(l, 'names a service or runs one').toContain('--no-deps');
      }
    }
    expect(commands, 'starting everything has no --no-deps').toContain('$C up -d');
  });

  it('section 11 sets $C once, in the section 8 form, and its rows use it', () => {
    expect(eleven).toContain('`C="docker compose --env-file ../.env -f docker-compose.prod.yml"`');
    expect(eleven).toContain('Run from `/srv/makrai/app/docker`');
    expect(eleven).not.toMatch(/-f docker\/docker-compose\.prod\.yml|--env-file \.env\b/);
    for (const row of ['`$C up -d`', '`$C down`', '`$C logs -f`', '`$C ps`', '`$C --profile tools run --rm --no-deps migrator`']) {
      expect(eleven, row).toContain(row);
    }
  });
});

describe('the runbook notes and workflow comments say what is true', () => {
  it('the two Compose notes do not claim a second stack; they say the relative -f path finds no file', () => {
    for (const file of [BACKUP_RESTORE, TROUBLESHOOTING]) {
      const text = read(file).replace(/>\s*/g, ' ').replace(/\s+/g, ' ');
      expect(text, file).not.toMatch(/second, empty stack/);
      expect(text, file).toContain('the relative `-f` path finds no file');
    }
  });

  it('troubleshooting Fix 3 recreates the app and names the variables the app reads', () => {
    const md = read(TROUBLESHOOTING);
    const fix = md.slice(md.indexOf('**Fix 3: `APP_DATABASE_URL`'), md.indexOf('**Fix 4: Postgres volume corruption'));
    expect(fix.length).toBeGreaterThan(200);
    expect(fix).toContain('APP_DATABASE_URL');
    expect(fix).toContain('IDENTITY_DATABASE_URL');
    expect(fix).toContain('up -d --no-deps nextjs');
    expect(fix, 'a restart keeps the old environment').not.toMatch(/restart nextjs/);
    expect(fix.replace(/`DATABASE_URL`, the owner/g, ''), 'the app is not given DATABASE_URL').not.toMatch(/(^|[^_A-Z])DATABASE_URL=/m);
  });

  it('release.yml says the pushed images remain when a moved tag is refused', () => {
    const raw = read(RELEASE);
    expect(raw).toContain('refused here, before the release is created; the images');
    expect(raw).toContain('pushed above stay in ghcr.io under the tag, and no release names them.');
    expect(raw).not.toContain('before anything is published');
  });

  it('SECURITY.md says the host runs released images by digest', () => {
    expect(read('SECURITY.md')).toContain('the production host runs released images by digest');
  });
});
