import type { RuleAnswer, RuleDecision } from '@/lib/findings/itemState';
import { standingLimit } from '@/lib/findings/itemState';
import { loadContent } from '@/lib/content/loader';
import { questionsNeedingUse } from '@/lib/question/needsUse';
import { notAskedInSeal, statedIn } from '@/lib/seal/needsUse';
import { studyOnlyInUse } from '@/lib/question/studyOnly';
import type { ManifestItemDecision, SealManifestV3 } from '@/types/seal';

/** What stood in a stage by its manifest alone: the states of its open questions and findings, and the records that a question cannot be found out. */

/** A manifest's decision as the rules read it. */
export const ruleDecision = (d: ManifestItemDecision): RuleDecision => ({
  id: d.id, number: d.number, at: d.at, item: d.item, kind: d.kind, answerSeen: d.answer?.number ?? 0, bearer: d.bearer, covers: d.covers, endsAt: d.endsAt, stageFact: d.stageFact, endsDecision: d.ends,
});

/** By question, the id of the record that it cannot be found out, where one stands. One about a question that does not apply counts for nothing until it does again. */
export function standingLimits(m: SealManifestV3): Map<string, string> {
  const answers = Map.groupBy([...m.answers].sort((x, y) => x.number - y.number), (a) => a.question);
  const off = new Set(m.decisions.flatMap((d) => ('derived' in d ? [d.question] : [])));
  const out = new Map<string, string>();
  for (const [question, rows] of Map.groupBy(m.itemDecisions.filter((d) => d.item === null && d.finding === null), (d) => d.question as string)) {
    const stands = standingLimit(rows.map(ruleDecision).sort((x, y) => x.number - y.number), (answers.get(question) ?? []).map((a) => ({ ...a, result: a.result as RuleAnswer['result'] })));
    if (stands !== undefined && !off.has(question)) out.set(question, stands.id);
  }
  return out;
}

/** Where the project stands, which decides what should be answered by now: the ids of the latest statements about it. */
const project = (m: SealManifestV3): string => JSON.stringify((['development_stage', 'data_collection_started'] as const).map((f) => m.facts.filter((x) => x.fact === f).reduce<string | null>((last, x, _i, all) => (all.every((y) => y.number <= x.number) ? x.id : last), null)));
/** The answers among `prints` that say "not beyond the study" while the form says that the system is in use: a document says so beside them. */
const inUse = (m: SealManifestV3, prints: ReadonlySet<string>): string => {
  const stage = m.facts.filter((f) => f.fact === 'development_stage').sort((a, b) => a.number - b.number).at(-1)?.value ?? null;
  return m.decisions.filter((d) => prints.has(d.question) && 'id' in d && studyOnlyInUse(d, stage)).map((d) => d.question).sort().join(' ');
};
/** The number of problems open in a stage. */
const problems = (m: SealManifestV3): number => new Set(m.items.filter((i) => i.type === 'concern' && i.state.state === 'open').map((i) => i.question)).size;

/**
 * Whether what `then` holds about open questions and decisions is something else in `now`, a manifest of the same stage: the state of a
 * question or a finding, the decision that it rests on, one that came since, or where the project stands. The work on a finding is not
 * compared, and nor is a question that `asked` does not know: the questions in use have lost it, and nobody changed anything about it.
 * `prints`: of a stage that a document reads for some answers only, the questions of these; it says what stands beside each, that the system
 * is in use too, and how many problems are open in the stage. A question that needs a user, by the questions of `then`, and that is asked now
 * or is not any more is a change for every document that says so.
 */
export function standsOtherwise(then: SealManifestV3, now: SealManifestV3, asked: (question: string) => boolean, prints?: ReadonlySet<string>): boolean {
  const needing = questionsNeedingUse(loadContent(then.content.semver)).filter((q) => asked(q) && prints?.has(q) !== false);
  const [was, is] = [notAskedInSeal(then, needing), notAskedInSeal(now, needing)];
  if (needing.some((q) => was.has(q) !== is.has(q))) return true;
  if (prints !== undefined) {
    if (problems(then) !== problems(now)) return true;
    if (inUse(then, prints) !== inUse(now, prints)) return true;
    const only = (m: SealManifestV3): SealManifestV3 => ({ ...m, facts: [], findings: [], items: m.items.filter((i) => prints.has(i.question)), itemDecisions: m.itemDecisions.filter((d) => d.question !== null && prints.has(d.question)) });
    return standsOtherwise(only(then), only(now), asked);
  }
  if (project(then) !== project(now) || (statedIn(then).use ?? null) !== (statedIn(now).use ?? null)) return true;
  const items = new Map(then.items.map((i) => [i.id, JSON.stringify(i.state)]));
  if (now.items.some((i) => items.get(i.id) !== JSON.stringify(i.state))) return true;
  const whole = (m: SealManifestV3) => new Map(m.findings.map((f) => [f.id, JSON.stringify([f.state, m.itemDecisions.filter((d) => d.finding === f.id && d.item === null).map((d) => d.id).sort()])]));
  const findings = whole(then);
  for (const [id, state] of whole(now)) if (findings.get(id) !== state) return true;
  const [before, after] = [standingLimits(then), standingLimits(now)];
  return [...new Set([...before.keys(), ...after.keys()])].some((q) => asked(q) && before.get(q) !== after.get(q));
}
