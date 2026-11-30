import { STAGES, type Stage } from '@/types/record';
import type { AreaLineRef, FindingView } from '@/types/api';

/** A finding to close by a decision: a shortfall (earlier) finding with the version that closes it, or an area finding with its line set (design §6.5). */
type ToClose =
  | (FindingView & { reason: 'decision_done' | 'decision_withdrawn' | 'gate_no'; decisionVersionId: string })
  | (FindingView & { reason: 'area_in_place'; findingId: string; lines: readonly AreaLineRef[] });
type Closing = FindingView & ({ decisionVersionId: string } | { findingId: string; lines: readonly AreaLineRef[] });
type StageGroup = { noMitigation: FindingView[]; overdue: FindingView[]; other: FindingView[] };

/**
 * Where a finding sorts inside its group on S-14 (findings release design §7 S-14): team findings close each list; then
 * must-have before good practice (a finding with no tier after both); then more short lines first; then the area's place in
 * running content.
 */
export interface FindingRank { team: boolean; tier: 'must-have' | 'good-practice' | null; shortLines: number; areaOrder: number }

/** S-14's groups, in UX-15's order (SRS line 2322). */
export interface FindingGroups {
  decisionDone: Closing[];
  decisionWithdrawn: Closing[];
  openByStage: Record<Stage, StageGroup>;
  lookAgain: FindingView[];
  closed: FindingView[];
  withdrawn: FindingView[];
}

const oldestFirst = (x: FindingView, y: FindingView) => x.raisedAt.localeCompare(y.raisedAt) || x.id.localeCompare(y.id);

/**
 * UX-15: "Decision now done: close it" (FR-FND-06; a gate answered "no" is listed here too), then "Decision withdrawn:
 * close it" (FR-DEC-08), then the open findings per stage ("Open, no mitigation yet" first, then those with overdue
 * mitigations, then the rest), then "Accepted risks to look at again", then closed, then withdrawn. Each finding is in
 * exactly one group: a finding to close by a decision is in its toClose group only, a finding on the look-again list in
 * that group only, and a withdrawn finding never in an open or closed group (FR-FND-07). Within a group the oldest
 * raised comes first; given `rank` (design §7 S-14), `FindingRank`'s order comes before that, and every finding must have one.
 * An area finding to close lands under "Decision now done" with its line set. Pure: the inputs are `listFindings`,
 * `findingsToCloseByDecision` and `acceptedRisksToLookAgain`.
 */
export function groupFindings(i: {
  findings: readonly FindingView[];
  toClose: ReadonlyArray<ToClose>;
  lookAgain: readonly FindingView[];
  rank?: ReadonlyMap<string, FindingRank>;
}): FindingGroups {
  const g: FindingGroups = {
    decisionDone: [], decisionWithdrawn: [],
    openByStage: Object.fromEntries(STAGES.map((s) => [s, { noMitigation: [], overdue: [], other: [] }])) as unknown as Record<Stage, StageGroup>,
    lookAgain: [], closed: [], withdrawn: [],
  };
  const placed = new Set<string>();
  for (const { reason, ...finding } of i.toClose) {
    if (placed.has(finding.id)) continue;
    placed.add(finding.id);
    (reason === 'decision_withdrawn' ? g.decisionWithdrawn : g.decisionDone).push(finding);
  }
  const lookAgain = new Set(i.lookAgain.map((f) => f.id));
  for (const f of i.findings) {
    if (placed.has(f.id)) continue;
    placed.add(f.id);
    if (f.state === 'withdrawn') g.withdrawn.push(f);
    else if (f.state === 'open') {
      const s = g.openByStage[f.stage];
      if (s === undefined) throw new Error(`groupFindings: finding ${f.id} has unknown stage ${JSON.stringify(f.stage)}`);
      (f.hasNoMitigation ? s.noMitigation : f.overdueMitigations > 0 ? s.overdue : s.other).push(f);
    } else if (lookAgain.has(f.id)) g.lookAgain.push(f);
    else g.closed.push(f);
  }
  for (const f of i.findings) if (i.rank !== undefined && !i.rank.has(f.id)) throw new Error(`groupFindings: finding ${f.id} has no rank`);
  const rankOf = (f: FindingView): FindingRank => {
    const r = i.rank?.get(f.id);
    if (r === undefined) throw new Error(`groupFindings: finding ${f.id} has no rank`);
    return r;
  };
  const tierPlace = (t: FindingRank['tier']) => (t === 'must-have' ? 0 : t === 'good-practice' ? 1 : 2);
  const order = i.rank === undefined ? oldestFirst : (x: FindingView, y: FindingView): number => {
    const [a, b] = [rankOf(x), rankOf(y)];
    return Number(a.team) - Number(b.team) || tierPlace(a.tier) - tierPlace(b.tier) || b.shortLines - a.shortLines
      || a.areaOrder - b.areaOrder || oldestFirst(x, y);
  };
  for (const list of [g.decisionDone, g.decisionWithdrawn, g.lookAgain, g.closed, g.withdrawn]) list.sort(order);
  for (const s of Object.values(g.openByStage)) for (const list of [s.noMitigation, s.overdue, s.other]) list.sort(order);
  return g;
}
