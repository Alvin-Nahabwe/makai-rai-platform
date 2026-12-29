/**
 * The framework's own area and control names, exempt from the claims pattern where they appear verbatim in a text.
 * A name such as "Model Robustness Failure" is framework source text, so a "why this is asked" may end by naming it
 * (SRS 7.5.5). Only the exact name is exempt: a match of the pattern that is not wholly inside one occurrence of a
 * name is still a claim, so any other "failure" in the same text is still caught.
 *
 * The exemption does not certify itself: only the names in `REVIEWED_CLAIM_NAMES` may carry a claim
 * word and be exempt. A new or renamed area or control whose name holds a claim word is not exempt anywhere, and the
 * content lint and the content tests fail on it until a person reviews it and adds it here.
 *
 * Used by the content tests (`__tests__/content/qc-5.0.0.test.ts`), the claims lint
 * (`__tests__/lint/no-product-claims.test.ts`) and the rendered-page crawl (`e2e/claims-crawl.spec.ts`).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Relative, not '@/', so the Playwright crawl (e2e/claims-crawl.spec.ts) can import this file as it imports the pattern.
import { claimMatches } from '../../lib/claims/pattern';
import { listedVersions, runningVersion } from './contentQuestions';

/**
 * The framework names that hold a word of the claims pattern and were reviewed as framework source text: the two
 * area names and C-03's name. Adding a name here is a review decision.
 */
export const REVIEWED_CLAIM_NAMES: readonly string[] = ['Model Robustness Failure', 'Reproducibility Failure', 'Data Quality & Representativeness Audit'];

/** The names of `names` that hold a match of the claims pattern, in order. */
export function claimBearingNames(names: readonly string[]): string[] {
  return names.filter((n) => claimMatches(n).length > 0);
}

/** The framework file of the running content version: `<contentRoot>/<running>/assessmentAreas.json`. */
export function runningFrameworkFile(contentRoot = 'data/content'): string {
  return join(contentRoot, runningVersion(contentRoot), 'assessmentAreas.json');
}

/** Every non-empty `name` of the file's `areas` and `controls`, in file order. Anything else in the file is ignored. */
export function frameworkNames(areasFile: unknown): string[] {
  const f = (areasFile ?? {}) as { areas?: unknown; controls?: unknown };
  const items = [...(Array.isArray(f.areas) ? f.areas : []), ...(Array.isArray(f.controls) ? f.controls : [])] as Array<{ name?: unknown }>;
  return items.flatMap((x) => (x !== null && typeof x === 'object' && typeof x.name === 'string' && x.name.trim() !== '' ? [x.name] : []));
}

/** The names of `path` (by default the running version's framework file), read now (at test time). */
export function readFrameworkNames(path: string = runningFrameworkFile()): string[] {
  return frameworkNames(JSON.parse(readFileSync(path, 'utf8')));
}

/**
 * The names of every version `index.json` lists, the running one first, each once. For text on a page: a project answered
 * under an older version shows that version's names, and the browser tests' server serves a fixture that keeps them. The
 * source lint reads the running version alone, so an old name left in the application's own text is still found.
 */
export function readListedFrameworkNames(contentRoot = 'data/content'): string[] {
  return [...new Set(listedVersions(contentRoot).flatMap((v) => readFrameworkNames(join(contentRoot, v, 'assessmentAreas.json'))))];
}

const WORD = /[\p{L}\p{N}_]/u;

/**
 * The [start, end) spans of every exact, case-sensitive occurrence of an exempt name that is not part of a longer
 * word. A name is exempt when it holds no claim word (nothing to exempt) or is one of `REVIEWED_CLAIM_NAMES`.
 */
function nameSpans(text: string, names: readonly string[]): Array<[number, number]> {
  const spans: Array<[number, number]> = [];
  for (const n of names) {
    if (claimMatches(n).length > 0 && !REVIEWED_CLAIM_NAMES.includes(n)) continue;
    for (let at = text.indexOf(n); at !== -1; at = text.indexOf(n, at + 1)) {
      const end = at + n.length;
      if ((at > 0 && WORD.test(text[at - 1])) || (end < text.length && WORD.test(text[end]))) continue;
      spans.push([at, end]);
    }
  }
  return spans;
}

/** The claim matches of `text` (`claimMatches`) minus those lying wholly inside an occurrence of a framework name. */
export function claimsOutsideNames(text: string, names: readonly string[]): Array<{ text: string; index: number }> {
  const spans = nameSpans(text, names);
  return claimMatches(text).filter((m) => !spans.some(([s, e]) => m.index >= s && m.index + m.text.length <= e));
}

/**
 * The claim matches of `segments` joined with `sep`, minus those lying wholly inside a name within one segment:
 * a name split across two text nodes is not the name. Indexes are into the joined text, which is returned with them.
 */
export function claimsOutsideNamesJoined(segments: readonly string[], names: readonly string[], sep = ' '): { joined: string; matches: Array<{ text: string; index: number }> } {
  const spans: Array<[number, number]> = [];
  let offset = 0;
  for (const seg of segments) {
    for (const [s, e] of nameSpans(seg, names)) spans.push([s + offset, e + offset]);
    offset += seg.length + sep.length;
  }
  const joined = segments.join(sep);
  return { joined, matches: claimMatches(joined).filter((m) => !spans.some(([s, e]) => m.index >= s && m.index + m.text.length <= e)) };
}

/** True when `text` holds a claim once the framework names in it are set aside. */
export function isClaimOutsideNames(text: string, names: readonly string[]): boolean {
  return claimsOutsideNames(text, names).length > 0;
}
