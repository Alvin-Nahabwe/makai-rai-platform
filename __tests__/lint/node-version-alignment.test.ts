import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Three numbers described one application — `docker/Dockerfile`'s
 * `FROM node:20-alpine`, `.github/workflows/ci.yml`'s `node-version: '22'`,
 * and the v22.22.3 the project is actually developed against — with
 * NOTHING keeping them aligned: no `engines` field, no `.nvmrc`, and
 * `next`'s own `engines.node: '>=20.9.0'` floor satisfied by all of them,
 * so nothing broke and nothing complained. CI passing had stopped being
 * evidence that the Dockerfile's Node 20 build path was exercised at all.
 *
 * The failure mode is the one `effective-config.test.ts` already documents
 * for ESLint config: reading each declaration ON ITS OWN shows a correct
 * declaration every time. Divergence is a property of the SET, and only a
 * check that reads every site at once can see it.
 *
 * WHY THIS IS A TEST AND NOT A CONVENTION: `.nvmrc` is genuinely read by
 * CI (`actions/setup-node`'s `node-version-file`) and by `nvm`/`fnm`/`asdf`
 * locally, but Docker CANNOT read it — a `FROM` line takes no file input,
 * so `docker/Dockerfile` must restate the version in its `FROM` tag.
 * That restatement is irreducible, so the copy has to be pinned by
 * something. This is that something.
 *
 * SITES ARE DISCOVERED, NOT LISTED. The scan walks
 * `git ls-files`, so a second Dockerfile or a new workflow is in scope the
 * moment it is tracked — a hand-written list of two paths would have gone
 * stale at the first addition and passed while doing so.
 *
 * WHAT THIS DOES AND DOES NOT ESTABLISH.
 * The PROPERTY is "the Node major version declared for this project cannot
 * silently diverge across the places that declare it". What these tests
 * CAUSE is: every tracked workflow and Dockerfile is parsed for a Node
 * version and compared against `.nvmrc`, and the discovery itself is
 * asserted non-empty so a broken glob fails loudly instead of passing
 * vacuously. That entails the property FOR DECLARED VERSIONS. It does not,
 * and cannot, establish that any given runtime OBEYS the declaration — a
 * developer running `node` v20 with no version manager is outside its
 * reach, and `engines` is advisory to npm unless `engine-strict` is set
 * (it is not; enabling it also applies to transitive dependencies'
 * engines fields, a known source of spurious install failures).
 *
 * Non-vacuity, proven by hand rather than asserted: written before the
 * fix, against the divergent tree, and watched to fail — `.nvmrc` absent,
 * Dockerfile major 20 vs CI major 22, `engines` undefined.
 */

const REPO_ROOT = join(__dirname, '../..');

/** Tracked files only — generation from git, not a hand-maintained glob. */
function trackedFiles(): string[] {
  return execFileSync('git', ['ls-files'], { cwd: REPO_ROOT, encoding: 'utf8' })
    .split('\n')
    .filter(Boolean);
}

/** First integer run in a version-ish string: `22`, `'22'`, `v22.22.3`, `>=22` -> 22. */
function majorOf(raw: string): number | null {
  const m = /(\d+)/.exec(raw);
  return m ? Number(m[1]) : null;
}

function read(rel: string): string {
  return readFileSync(join(REPO_ROOT, rel), 'utf8');
}

/** The single source of truth every other site is measured against. */
function canonicalMajor(): number {
  const major = majorOf(read('.nvmrc').trim());
  if (major === null) throw new Error('.nvmrc does not name a Node version');
  return major;
}

type Site = { file: string; line: number; raw: string; major: number };

/** Node versions declared by any tracked GitHub Actions workflow. */
function workflowSites(): Site[] {
  const sites: Site[] = [];
  for (const file of trackedFiles().filter((f) => /^\.github\/workflows\/.+\.ya?ml$/.test(f))) {
    read(file).split('\n').forEach((text, i) => {
      const literal = /^\s*node-version:\s*['"]?([^'"#\s]+)/.exec(text);
      if (literal) {
        const major = majorOf(literal[1]);
        if (major !== null) sites.push({ file, line: i + 1, raw: literal[1], major });
      }
      const fromFile = /^\s*node-version-file:\s*['"]?([^'"#\s]+)/.exec(text);
      if (fromFile) {
        const referenced = fromFile[1];
        if (!existsSync(join(REPO_ROOT, referenced))) {
          throw new Error(`${file}:${i + 1} reads node-version-file '${referenced}', which does not exist`);
        }
        const major = majorOf(read(referenced).trim());
        if (major !== null) sites.push({ file, line: i + 1, raw: `${referenced} -> ${major}`, major });
      }
    });
  }
  return sites;
}

/** Node versions declared by any tracked Dockerfile, resolving `ARG` indirection. */
function dockerfileSites(): Site[] {
  const sites: Site[] = [];
  for (const file of trackedFiles().filter((f) => /(^|\/)Dockerfile[^/]*$/.test(f))) {
    const lines = read(file).split('\n');
    const args = new Map<string, string>();
    lines.forEach((text) => {
      const arg = /^\s*ARG\s+([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(\S+)/.exec(text);
      if (arg) args.set(arg[1], arg[2]);
    });
    lines.forEach((text, i) => {
      const from = /^\s*FROM\s+node:(\S+)/i.exec(text);
      if (!from) return;
      // Resolve `${NODE_VERSION}` against the ARG defaults collected above.
      const resolved = from[1].replace(/\$\{?([A-Za-z_][A-Za-z0-9_]*)\}?/g, (whole, name: string) =>
        args.get(name) ?? whole,
      );
      const major = majorOf(resolved);
      if (major !== null) sites.push({ file, line: i + 1, raw: resolved, major });
    });
  }
  return sites;
}

/** A range written as `^1.2.3 || >=4` (the only forms our packages use), as spans of versions from a first one up to one that is out. */
function spans(range: string): Array<[number, number]> {
  return range.split('||').map((part) => {
    const m = /^(\^|>=) ?(\d+)(?:\.(\d+))?(?:\.(\d+))?$/.exec(part.trim());
    if (m === null) throw new Error(`a range this test cannot read: ${range}`);
    const major = Number(m[2]);
    const first = major * 1e6 + Number(m[3] ?? 0) * 1e3 + Number(m[4] ?? 0);
    return [first, m[1] === '^' ? (major + 1) * 1e6 : Infinity];
  });
}

/** Whether every version in `ours` is in `theirs`: a version that is not would begin a span or follow the end of one. */
function within(ours: string, theirs: string): boolean {
  const [a, b] = [spans(ours), spans(theirs)];
  const has = (r: Array<[number, number]>, v: number): boolean => r.some(([from, to]) => v >= from && v < to);
  return [...a, ...b].flat().filter((v) => v !== Infinity && has(a, v)).every((v) => has(b, v));
}

describe('D-192 — one Node major version, declared in one place', () => {
  it('.nvmrc exists and names a Node major version', () => {
    expect(existsSync(join(REPO_ROOT, '.nvmrc')), '.nvmrc is the single source of truth').toBe(true);
    expect(canonicalMajor()).toBeGreaterThanOrEqual(20);
  });

  it('discovery reaches the sites that exist today (guards against a vacuous pass)', () => {
    // A broken scan returning [] would satisfy every `every()` below. These
    // two files are known to declare a Node version right now, so if the
    // scan cannot see them the scan itself is broken, not the config.
    expect(workflowSites().map((s) => s.file)).toContain('.github/workflows/ci.yml');
    expect(dockerfileSites().map((s) => s.file)).toContain('docker/Dockerfile');
  });

  it('every workflow resolves to the canonical Node major', () => {
    const canonical = canonicalMajor();
    for (const site of workflowSites()) {
      expect(site.major, `${site.file}:${site.line} declares '${site.raw}'`).toBe(canonical);
    }
  });

  it('every Dockerfile resolves to the canonical Node major', () => {
    const canonical = canonicalMajor();
    for (const site of dockerfileSites()) {
      expect(site.major, `${site.file}:${site.line} builds on node:${site.raw}`).toBe(canonical);
    }
  });

  it("package.json's engines.node floor matches the canonical Node major", () => {
    const pkg = JSON.parse(read('package.json')) as { engines?: { node?: string } };
    expect(pkg.engines?.node, 'package.json declares no engines.node floor').toBeDefined();
    expect(majorOf(pkg.engines!.node!)).toBe(canonicalMajor());
  });

  // A range wider than an installed package's own lets a Node through on which that package does not run.
  it("package.json's engines.node lets no Node through that an installed package of ours refuses", () => {
    type Pkg = { engines?: { node?: string }; dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
    const own = JSON.parse(read('package.json')) as Pkg;
    const lock = JSON.parse(read('package-lock.json')) as { packages: Record<string, Pkg> };
    const range = own.engines!.node!;
    const direct = Object.keys({ ...own.dependencies, ...own.devDependencies });
    const refused = direct.flatMap((name) => {
      const theirs = lock.packages[`node_modules/${name}`]?.engines?.node;
      return theirs === undefined || within(range, theirs) ? [] : [`${name} asks for ${theirs}`];
    });
    expect(direct.length).toBeGreaterThan(20);
    expect(refused, `engines.node is ${range}`).toEqual([]);
    // The check can fail: jsdom refuses 22.0.0 and all of 23 and 25.
    expect(within('>=22', '^22.22.2 || ^24.15.0 || >=26.0.0')).toBe(false);
    expect(within('^22.22.2 || >=24', '^22.22.2 || ^24.15.0 || >=26.0.0')).toBe(false);
    expect(within('^22.22.2', '^20.19 || ^22.12 || >=24.0')).toBe(true);
  });
});
