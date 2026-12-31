import { loadContent } from '@/lib/content/loader';
import { notAskedForUse, questionsNeedingUse, type UseFacts } from '@/lib/question/needsUse';
import type { SealManifest, SealManifestV3 } from '@/types/seal';

/**
 * The questions of a stage on which something was ever recorded, by its manifest alone. It says the same as the rows that a page reads:
 *  - an answer: an entry with its id, or one without an answer that names a withdrawal;
 *  - a decision about the question itself, that it cannot be found out, ended or not, or about an item of it;
 *  - a finding that names it, also one that a person raised by hand, a line of a finding, or an item.
 */
export function recordedIn(m: SealManifestV3): ReadonlySet<string> {
  return new Set([
    ...m.decisions.flatMap((d) => ('derived' in d || ('none' in d && d.withdrawal === null) ? [] : [d.question])),
    ...m.itemDecisions.flatMap((d) => (d.question === null ? [] : [d.question])),
    ...m.findings.flatMap((f) => (f.question === null ? [] : [f.question])),
    ...m.lines.map((l) => l.questionId), ...m.items.map((i) => i.question),
  ]);
}

/** What the project had said on use when the stage was sealed. */
export function statedIn(m: SealManifestV3): UseFacts {
  const of = (fact: string) => m.facts.filter((f) => f.fact === fact).sort((a, b) => a.number - b.number);
  return { use: of('use_of_system').at(-1)?.value ?? null, stages: of('development_stage').map((f) => ({ value: f.value, by: f.by })) };
}

/**
 * The questions of a sealed stage that nobody had to answer because nobody uses the system. `needing`: the questions that need use, by the
 * content that the stage was sealed under unless the caller compares two manifests, which it does by those of the first. Only the third
 * format holds what a project said; a stage of an earlier one has none.
 */
export function notAskedInSeal(m: SealManifest, needing: readonly string[] = questionsNeedingUse(loadContent(m.content.semver))): ReadonlySet<string> {
  if (!('facts' in m)) return new Set();
  const inStage = new Set(m.decisions.map((d) => d.question));
  const recorded = recordedIn(m);
  return notAskedForUse(needing.filter((id) => inStage.has(id)), statedIn(m), (q) => recorded.has(q));
}
