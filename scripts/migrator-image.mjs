#!/usr/bin/env node
/**
 * Collects what the migrator image holds into one folder: `node scripts/migrator-image.mjs <folder>`. docker/Dockerfile runs it
 * after the build, in a stage that has the installed packages, and copies the folder into a bare image as its /app.
 *
 *   node_modules/       the Prisma CLI and what it depends on, by package-lock.json, and node_modules/.bin/prisma
 *   prisma/             the schema, the migrations and the seed as one file (seed.mjs)
 *   prisma.config.mjs   docker/prisma.migrator.config.mjs
 *
 * It copies packages that `npm ci` installed and downloads nothing.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, symlinkSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * The lock file's paths of `names` and of everything they depend on, each found where Node would find it: the nearest
 * node_modules folder above the package that asks. An optional dependency the lock file does not hold is left out.
 */
export function packagesFor(lock, names) {
  const { packages } = lock;
  const locate = (from, name) => {
    for (let at = from; ; at = at.slice(0, Math.max(0, at.lastIndexOf('/node_modules/')))) {
      const path = `${at === '' ? '' : `${at}/`}node_modules/${name}`;
      if (path in packages) return path;
      if (at === '') return null;
    }
  };
  const found = new Set();
  const need = (from, name, optional) => {
    const path = locate(from, name);
    if (path === null) {
      if (optional) return;
      throw new Error(`package-lock.json: ${from === '' ? 'the migrator image' : from} needs ${name}, which it does not hold`);
    }
    if (found.has(path)) return;
    found.add(path);
    const { dependencies = {}, optionalDependencies = {} } = packages[path];
    for (const n of Object.keys(dependencies)) if (!(n in optionalDependencies)) need(path, n, false);
    for (const n of Object.keys(optionalDependencies)) need(path, n, true);
  };
  for (const name of names) need('', name, false);
  return [...found].sort();
}

/**
 * `prisma/seed.ts` and all it imports, as one ES module. It must stay an ES module: the seed runs only when
 * `import.meta.url` is the file Node was started with, so another format would end well and seed nothing.
 */
export async function bundleSeed(outfile) {
  await build({
    absWorkingDir: ROOT,
    entryPoints: ['prisma/seed.ts'],
    outfile,
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node22',
    logLevel: 'error',
    // Packages written as CommonJS call `require` for Node's own modules, which an ES module does not have.
    banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
  });
}

async function collect(out) {
  if (existsSync(out)) throw new Error(`${out} is there already`);
  const lock = JSON.parse(readFileSync(join(ROOT, 'package-lock.json'), 'utf8'));
  for (const path of packagesFor(lock, ['prisma'])) {
    const from = join(ROOT, path);
    if (!existsSync(from)) {
      if (lock.packages[path].optional) continue; // built for another platform
      throw new Error(`${path} is not installed`);
    }
    const { version } = JSON.parse(readFileSync(join(from, 'package.json'), 'utf8'));
    if (version !== lock.packages[path].version) throw new Error(`${path} is ${version}, and package-lock.json says ${lock.packages[path].version}`);
    // A package nested in this one is listed by its own path when it is needed.
    cpSync(from, join(out, path), { recursive: true, filter: (source) => source !== join(from, 'node_modules') });
  }
  mkdirSync(join(out, 'node_modules/.bin'));
  symlinkSync('../prisma/build/index.js', join(out, 'node_modules/.bin/prisma'));
  mkdirSync(join(out, 'prisma'));
  for (const path of ['prisma/schema.prisma', 'prisma/migrations']) cpSync(join(ROOT, path), join(out, path), { recursive: true });
  cpSync(join(ROOT, 'docker/prisma.migrator.config.mjs'), join(out, 'prisma.config.mjs'));
  await bundleSeed(join(out, 'prisma/seed.mjs'));

  const engines = readdirSync(join(out, 'node_modules/@prisma/engines')).filter((f) => f.startsWith('schema-engine-'));
  if (engines.length === 0) throw new Error('@prisma/engines holds no schema engine: `migrate deploy` would try to download one');
  for (const f of engines) if ((statSync(join(out, 'node_modules/@prisma/engines', f)).mode & 0o001) === 0) throw new Error(`${f} cannot be run by every user`);
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 3) {
    console.error('usage: node scripts/migrator-image.mjs <folder that does not exist yet>');
    process.exit(2);
  }
  await collect(resolve(process.argv[2]));
}
