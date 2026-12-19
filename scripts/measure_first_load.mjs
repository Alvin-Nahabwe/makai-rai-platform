#!/usr/bin/env node
// First-load JavaScript per route, from an existing Next.js build (NFR-PERF-01, SRS line 3189).
//
//   node scripts/measure_first_load.mjs <.next directory> [--exceptions <file>]
//
// For each server/app/**/page_client-reference-manifest.js it takes the union of build-manifest.json
// `rootMainFiles` and every chunk listed under `entryJSFiles` (the page and its layouts), and prints
//
//   route=<path> firstLoadKB=<n> budgetKB=<160|190|201>
//
// where <n> is the gzip (level 9) size of those chunks in KiB. Polyfill files, CSS, fonts, images, the
// HTML and lazily loaded chunks are not counted: this measures the JavaScript a first visit with an empty
// cache downloads. The route is the directory under server/app with route groups ("(public)") removed. The
// budget is 160 KB when the first directory is the group "(public)" or the route directory is listed in
// PUBLIC_OUTSIDE_PUBLIC_GROUP, else 190 KB.
//
// Exit 0: every route is within budget, or over it with a listed exception.
// Exit 1: a route is over budget without an exception; a listed exception is stale (its route is not in the
//         build, or is within budget now); or RELEASE_CANDIDATE=1 is set and any exception is listed.
// Exit 2: the build could not be measured (no build-manifest.json, no route, a missing or unreadable file) or
//         the exceptions file is malformed. A build that cannot be read never passes.
//
// scripts/first-load-exceptions.json lists routes allowed over budget, each { route, reason }. It is `[]`
// once the score removal has merged. RELEASE_CANDIDATE=1 (the release candidate's run) refuses any entry.

import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { gzipSync } from 'node:zlib';

const PUBLIC_BUDGET_KB = 160;
const SIGNED_IN_BUDGET_KB = 190;
// The owner's ruling of 15 Nov 2026, 18:25 EAT (box "195 KB, covering the last merges"; it superseded the 18:00 ruling's
// 192 KB): the question page's signed-in first-load budget is 195 KB; every other route keeps its budget. Trimming the page
// is on the next release's list.
// The owner's ruling of 23 Nov 2026 (box "Raise to 197 KB"): the answer-cost release measured 195.8 KB (v0.9.0: 194.8 KB) on
// GitHub's runner (CI 45116371708); the question page's budget is now 197 KB. No trim has been made yet.
// The owner's ruling of 4 Dec 2026 (box "Raise to 199 KB, drop lazy (Recommended)"): clean local builds measured main
// b733bafa at 196.4 KB, D-430 at 196.9 KB and D-014 at 197.5 KB (197.3 KB in a build with its dialog loaded on press, which was
// dropped); with both merged 198.0 KB. The question page's budget is now 199 KB. (888f5477 trimmed the page since 23 Nov.)
// The owner's ruling of 19 Dec 2026 (box "Raise it to 201 KB"): Next 16.5.1 adds 1.1 to 2.4 KB to every route (71 of 71,
// against Next 16.4.6 in CI run 50349934544, Dependabot's vite 8.4.4 pull request merged with main); the question page went from 198.0 KB to 200.1 KB in a clean local build.
// The question page's budget is now 201 KB.
const QUESTION_PAGE_KB = 201;
// The same page also appears under the rail's parallel slot (app/(authenticated)/@project/...), which the build lists as its
// own route; it is the question page, so it carries the same budget.
const ROUTE_BUDGET_KB = new Map([
  ['/orgs/[slug]/projects/[id]/stages/[stage]/questions/[questionId]', QUESTION_PAGE_KB],
  ['/@project/orgs/[slug]/projects/[id]/stages/[stage]/questions/[questionId]', QUESTION_PAGE_KB],
]);
// NFR-PERF-01 (SRS line 3189) gives every public page (S-01 to S-06, S-28) 160 KB, but a page's group in the
// build says "public" only for the ones under app/(public). S-05, the acceptances page, is a public page that
// lives at app/(gate)/acceptances/page.tsx (contract, S-05 row; the gate frame's group since plan 1B Task 1), so it is
// listed here by its route directory as the build writes it. The match is exact: a child such as (gate)/acceptances/history
// is not S-05 and keeps 190 KB.
const PUBLIC_OUTSIDE_PUBLIC_GROUP = [
  '(gate)/acceptances',
  // Help (plan 1A Task 12): a public page outside (public) that shows the whole shell to a signed-in person, as S-05 does.
  'help',
];
const MANIFEST_NAME = 'page_client-reference-manifest.js';

class Unreadable extends Error {}

function fail(code, message) {
  process.stderr.write(`measure_first_load: ${message}\n`);
  process.exit(code);
}

function readText(path, what) {
  try {
    return readFileSync(path, 'utf8');
  } catch (e) {
    throw new Unreadable(`cannot read ${what} ${path} (${e.code ?? e.message})`);
  }
}

function readJson(path, what) {
  try {
    return JSON.parse(readText(path, what));
  } catch (e) {
    if (e instanceof Unreadable) throw e;
    throw new Unreadable(`${what} ${path} is not valid JSON`);
  }
}

/**
 * The manifest's object. Up to Next 16.4 the file was `globalThis.__RSC_MANIFEST["<key>"] = {JSON};`; from 16.5
 * it is a small program (shared path prefixes and chunk lists in local constants, then
 * `(globalThis.__RSC_MANIFEST ??= {})["<key>"] = m;`), which no text match reads. Next 16.5 compiles it as a function
 * body with its own `globalThis` (an empty store) and `process`. This script runs it in a vm context seeded with an
 * empty store instead, which also reads the older form that assigns into the store without an initialiser. Promise
 * callbacks run before the script returns, and the store is serialised inside the context, so every piece of the
 * file's code, getters included, runs under the same time limit. Exactly one manifest must be stored, under this
 * page's own key, which is the key Next looks it up by. The file is this build's own output, already trusted as much
 * as the server it ships with: the vm keeps it away from this script's globals and modules, and is not a sandbox
 * against hostile code. What is measured is the JSON copy: plain data from this realm.
 */
function parseClientReferenceManifest(path, expectedKey) {
  const text = readText(path, 'client reference manifest');
  const context = vm.createContext({ __RSC_MANIFEST: {} }, { microtaskMode: 'afterEvaluate' });
  try {
    vm.runInContext(text, context, { filename: path, timeout: 2000 });
  } catch (e) {
    throw new Unreadable(`${path} could not be run (${e?.message ?? e})`);
  }
  let json;
  try {
    json = vm.runInContext('JSON.stringify(__RSC_MANIFEST)', context, { timeout: 2000 });
  } catch (e) {
    throw new Unreadable(`the manifest store in ${path} is not plain data (${e?.message ?? e})`);
  }
  const store = typeof json === 'string' ? JSON.parse(json) : null;
  if (store === null || typeof store !== 'object' || Array.isArray(store)) throw new Unreadable(`${path} has no __RSC_MANIFEST assignment`);
  const keys = Object.keys(store);
  if (keys.length === 0) throw new Unreadable(`${path} has no __RSC_MANIFEST assignment`);
  if (keys.length > 1) throw new Unreadable(`${path} stores ${keys.length} manifests (${keys.join(', ')}), not one`);
  if (keys[0] !== expectedKey) throw new Unreadable(`${path} stores its manifest under ${keys[0]}, not ${expectedKey}`);
  return store[keys[0]];
}

/** Every page_client-reference-manifest.js under `dir`, as paths relative to `dir`. */
function findManifests(dir, rel = '') {
  let entries;
  try {
    entries = readdirSync(join(dir, rel), { withFileTypes: true });
  } catch (e) {
    throw new Unreadable(`cannot read directory ${join(dir, rel)} (${e.code ?? e.message})`);
  }
  return entries.flatMap((entry) => {
    const next = rel === '' ? entry.name : `${rel}/${entry.name}`;
    if (entry.isDirectory()) return findManifests(dir, next);
    return entry.name === MANIFEST_NAME ? [next] : [];
  });
}

function routeOf(manifestRel) {
  const segments = manifestRel.split('/').slice(0, -1);
  const visible = segments.filter((s) => !/^\(.*\)$/.test(s));
  const isPublic = segments[0] === '(public)' || PUBLIC_OUTSIDE_PUBLIC_GROUP.includes(segments.join('/'));
  const route = `/${visible.join('/')}`;
  return { route, budgetKB: isPublic ? PUBLIC_BUDGET_KB : ROUTE_BUDGET_KB.get(route) ?? SIGNED_IN_BUDGET_KB };
}

/** The file a chunk path names, inside the build directory: `/_next/static/chunks/a.js` and `static/chunks/a.js` are one file. */
function chunkFile(nextDir, chunk) {
  const rel = chunk.startsWith('/_next/') ? chunk.slice('/_next/'.length) : chunk.replace(/^\/+/, '');
  const full = resolve(nextDir, rel);
  if (!full.startsWith(resolve(nextDir) + sep)) throw new Unreadable(`chunk ${chunk} points outside the build directory`);
  return { full, rel };
}

function gzipBytes({ full, rel }, cache) {
  if (!cache.has(full)) {
    let data;
    try {
      data = readFileSync(full);
    } catch (e) {
      throw new Unreadable(`cannot read chunk ${rel} (${e.code ?? e.message})`);
    }
    cache.set(full, gzipSync(data, { level: 9 }).length);
  }
  return cache.get(full);
}

function measure(nextDir) {
  const buildManifest = join(nextDir, 'build-manifest.json');
  const build = readJson(buildManifest, 'build manifest');
  // A key Next stops writing must not read as "no shared chunks": every route would look light. Empty is an answer, missing is not.
  if (!Array.isArray(build.rootMainFiles)) throw new Unreadable(`${buildManifest} has no rootMainFiles list`);
  if (!build.rootMainFiles.every((c) => typeof c === 'string')) throw new Unreadable(`${buildManifest}: rootMainFiles is not a list of chunk paths`);
  const rootMain = build.rootMainFiles;
  const manifests = findManifests(join(nextDir, 'server', 'app'));
  if (manifests.length === 0) throw new Unreadable(`no route found: no ${MANIFEST_NAME} under ${join(nextDir, 'server', 'app')}`);
  const cache = new Map();
  const rows = manifests.map((rel) => {
    const manifestPath = join(nextDir, 'server', 'app', rel);
    const entries = parseClientReferenceManifest(manifestPath, `/${rel.slice(0, -'_client-reference-manifest.js'.length)}`).entryJSFiles;
    if (typeof entries !== 'object' || entries === null || Array.isArray(entries)) throw new Unreadable(`${manifestPath} has no entryJSFiles object`);
    const chunks = new Map();
    for (const chunk of rootMain) chunks.set(chunkFile(nextDir, chunk).full, chunkFile(nextDir, chunk));
    for (const [entry, list] of Object.entries(entries)) {
      if (!Array.isArray(list) || !list.every((c) => typeof c === 'string')) throw new Unreadable(`${manifestPath}: entryJSFiles["${entry}"] is not a list of chunk paths`);
      for (const chunk of list) chunks.set(chunkFile(nextDir, chunk).full, chunkFile(nextDir, chunk));
    }
    let bytes = 0;
    for (const file of chunks.values()) bytes += gzipBytes(file, cache);
    return { ...routeOf(rel), kb: bytes / 1024 };
  });
  return rows.sort((a, b) => (a.route < b.route ? -1 : a.route > b.route ? 1 : 0));
}

function readExceptions(file) {
  const list = readJson(file, 'exceptions file');
  const valid =
    Array.isArray(list) &&
    list.every((e) => e && typeof e === 'object' && typeof e.route === 'string' && e.route.startsWith('/') && typeof e.reason === 'string' && e.reason.trim() !== '');
  if (!valid) throw new Unreadable(`${file} must be a JSON array of { "route": "/path", "reason": "why" } entries`);
  return list;
}

function main(argv) {
  const args = [...argv];
  let exceptionsFile = join(dirname(fileURLToPath(import.meta.url)), 'first-load-exceptions.json');
  const at = args.indexOf('--exceptions');
  if (at >= 0) {
    if (args[at + 1] === undefined) fail(2, '--exceptions needs a file');
    exceptionsFile = args[at + 1];
    args.splice(at, 2);
  }
  if (args.length !== 1) fail(2, 'usage: node scripts/measure_first_load.mjs <.next directory> [--exceptions <file>]');

  let rows;
  let exceptions;
  try {
    exceptions = readExceptions(exceptionsFile);
    rows = measure(args[0]);
  } catch (e) {
    if (e instanceof Unreadable) fail(2, e.message);
    throw e;
  }

  const problems = [];
  const excepted = new Map(exceptions.map((e) => [e.route, e.reason]));
  for (const { route, kb, budgetKB } of rows) {
    process.stdout.write(`route=${route} firstLoadKB=${kb.toFixed(1)} budgetKB=${budgetKB}\n`);
    if (kb <= budgetKB) continue;
    if (excepted.has(route)) {
      process.stdout.write(`exception: ${route} is ${(kb - budgetKB).toFixed(1)} KB over its ${budgetKB} KB budget, listed: ${excepted.get(route)}\n`);
    } else {
      problems.push(`${route} is ${kb.toFixed(1)} KB, over its ${budgetKB} KB budget by ${(kb - budgetKB).toFixed(1)} KB`);
    }
  }
  for (const { route } of exceptions) {
    const row = rows.find((r) => r.route === route);
    if (!row) problems.push(`stale exception: ${route} is not a route of this build; delete its entry from ${exceptionsFile}`);
    else if (row.kb <= row.budgetKB) problems.push(`stale exception: ${route} is within its ${row.budgetKB} KB budget (${row.kb.toFixed(1)} KB); delete its entry from ${exceptionsFile}`);
  }
  if (process.env.RELEASE_CANDIDATE === '1' && exceptions.length > 0) {
    problems.push(`RELEASE_CANDIDATE=1 allows no page-weight exception, but ${exceptionsFile} lists ${exceptions.map((e) => e.route).join(', ')}`);
  }

  if (problems.length > 0) {
    for (const p of problems) process.stderr.write(`measure_first_load: ${p}\n`);
    process.exit(1);
  }
}

main(process.argv.slice(2));
