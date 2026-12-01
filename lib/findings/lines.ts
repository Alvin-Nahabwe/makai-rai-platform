import type { LoadedContent } from '@/types/content';
import type { FindingSource, StoredDecisionStatus } from '@/types/record';
import { usesAreaFindings } from '@/lib/content/findingFields';
import { unknownFindingSource } from '@/lib/findings/source';
import { deriveLineStatus } from '@/lib/findings/state.mjs';

/**
 * Pure helpers of the findings release (design §6.5, §6.6). They read nothing but their arguments, so a screen, the seal and
 * a document can each apply them to the rows and the content version they hold. An input no correct caller can pass is
 * refused with `FindingIntegrityError`, never answered with a confident guess.
 */

/** A row or content version that breaks an invariant of area findings: the caller passed the wrong row, or the data is corrupt. */
export class FindingIntegrityError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FindingIntegrityError';
  }
}

/**
 * A line's live status (design §6.5; never stored), from the version that raised it, its question's current version and
 * whether the question's gate now answers "no". In the order of today's closing rule (`decisionClosures` in
 * lib/data/findings.ts): Done or Doesn't apply is in place; a withdrawal whose base is the raising version is withdrawn
 * (findings.ts, `cur.baseVersionNumber === raisedBy`); a gate answered "no" is in place; anything else is short, a
 * withdrawal of a later version included (the question is then undecided, not in place). A line always has a current
 * version, because its raising version exists. The ticked options never enter: the status is what the person chose.
 * Refused: a current version with no status (only a gate answer has none, and a line is never on a gate) and a withdrawal
 * with no base (every withdrawal names the version it withdraws).
 */
export function lineStatus(
  raising: { versionNumber: number }, current: { status: StoredDecisionStatus | null; baseVersionNumber: number | null }, gateNo: boolean,
): 'short' | 'in_place' | 'withdrawn' {
  if (current.status === null) throw new FindingIntegrityError('lineStatus: the current version has no status (a gate answer)');
  if (current.status === 'withdrawn' && current.baseVersionNumber === null) throw new FindingIntegrityError('lineStatus: a withdrawal with no base version');
  // The one rule, shared with the seal builder and the seal check (lib/findings/state.mjs; ruling T6-R1, review sfh L1).
  const status = deriveLineStatus({ raisingNumber: raising.versionNumber, currentStatus: current.status, currentBaseNumber: current.baseVersionNumber, gateNo });
  if (status === null) throw new FindingIntegrityError('lineStatus: no status for these inputs');
  return status;
}

/**
 * The tier of an area finding, or of an area heading holding only earlier findings (design §6.5): must-have when any of
 * the questions is a must-have in `content`, else good practice. Ruling T3-R2: every question must be held by `content` and
 * carry a tier; the caller passes only questions the content holds and shows a removed question's line itself ("Question
 * removed", Task 5). An empty list has no tier.
 */
export function areaTier(questionIds: readonly string[], content: LoadedContent): 'must-have' | 'good-practice' {
  if (questionIds.length === 0) throw new FindingIntegrityError('areaTier: no questions');
  const tiers = questionIds.map((id) => {
    const q = content.questions.get(id);
    if (q === undefined) throw new FindingIntegrityError(`areaTier: content ${content.semver} does not hold ${id}`);
    if (q.tier === undefined) throw new FindingIntegrityError(`areaTier: ${id} has no tier in content ${content.semver}`);
    return q.tier;
  });
  return tiers.includes('must-have') ? 'must-have' : 'good-practice';
}

/** Where an earlier finding shows: under an area, or under "Question removed". */
export type EarlierFindingPlace = { kind: 'area'; areaId: string } | { kind: 'question_removed' };

/**
 * The place of an earlier finding (design §6.6): its question's `primaryArea` in `content` (running content on screens), or
 * "Question removed" when `content` no longer holds the question. A question held without a primary area means content
 * without area findings, which no caller of this function holds: refused.
 */
export function placeEarlierFinding(questionId: string, content: LoadedContent): EarlierFindingPlace {
  const q = content.questions.get(questionId);
  if (q === undefined) return { kind: 'question_removed' };
  if (q.primaryArea === undefined) throw new FindingIntegrityError(`placeEarlierFinding: ${questionId} has no primary area in content ${content.semver}`);
  return { kind: 'area', areaId: q.primaryArea };
}

/**
 * The controls a mitigation of the finding may follow (design §7 "Mitigation form", ruling T4-R2), in `content`'s order: an
 * area finding, those of its risk area; an earlier (shortfall) finding, those of the area its question is placed in
 * (`placeEarlierFinding`); a team finding, those of its risk area. Every control of `content` when the finding has no area
 * (a team finding without one, an earlier finding whose question `content` no longer holds), when `content` no longer holds
 * the area (retired, §6.6), or when `content` does not use area findings (ruling T4-R5). The server check and the page's
 * select list both read this, so they match; a stored value outside it is the update's own exception, not part of the list.
 * `lines`: an area finding's live lines (read for an area finding only): none of its area's controls while `areaControlsShown`
 * is false for them (ruling T9-R3).
 */
export function controlChoice(
  finding: { source: FindingSource; riskArea: string | null; questionId: string | null }, content: LoadedContent, lines: readonly ShownLine[],
): Array<{ id: string; name: string }> {
  const all = [...content.controls.values()].map((c) => ({ id: c.id, name: c.name }));
  if (!usesAreaFindings(content)) return all;
  let areaId: string | null = null;
  switch (finding.source) {
    case 'area':
      // Ruling T9-R3 and the owner's answer of 1 Dec 2026 ("Hide them in the form too"): while S-15 hides the area's controls
      // (`areaControlsShown`), the form offers none of them and the server accepts none; the team writes its own mitigation.
      if (!areaControlsShown(lines)) return [];
      areaId = finding.riskArea;
      break;
    case 'team': areaId = finding.riskArea; break;
    case 'shortfall':
      if (finding.questionId !== null) {
        const place = placeEarlierFinding(finding.questionId, content);
        if (place.kind === 'area') areaId = place.areaId;
      }
      break;
    default: return unknownFindingSource(finding.source, 'controlChoice');
  }
  const area = areaId === null ? undefined : content.areas.get(areaId);
  if (area === undefined) return all;
  const listed = new Set(area.controls ?? []);
  return all.filter((c) => listed.has(c.id));
}

/**
 * The name of an area finding (design §6.6): its area's name in running content; when running content no longer holds the area,
 * the name in the content version of its first line's decision version, marked retired ("(area retired)" on screen). An area
 * neither names is a row no content version explains: refused, never shown by its id.
 */
export function areaFindingName(
  areaId: string, running: LoadedContent, firstLineContent: LoadedContent | null,
): { name: string; retired: boolean } {
  const now = running.areas.get(areaId);
  if (now !== undefined) return { name: now.name, retired: false };
  const then = firstLineContent?.areas.get(areaId);
  if (then === undefined) {
    throw new FindingIntegrityError(`area finding of ${areaId}: neither running content ${running.semver} nor its first line's content names it`);
  }
  return { name: then.name, retired: true };
}

/** What `areaControlsShown` reads of an area finding's live line. */
export type ShownLine = { status: 'short' | 'in_place' | 'withdrawn'; noControlCovers: boolean; removed?: boolean };

/**
 * Whether an area finding shows its area's controls (ruling T9-R3; design §5: a line flagged `noControlCovers` "is not shown the
 * area's controls"): only while at least one open ("short") line is a practice some control covers. A finding whose open lines
 * are all flagged, or that has no open line left, shows none. A line whose question the content no longer holds (`removed`)
 * counts as withdrawn (T4-R6), so it does not count here. S-14, S-15, the working report and MP-04 all read this.
 */
export function areaControlsShown(lines: readonly ShownLine[]): boolean {
  return lines.some((l) => l.status === 'short' && !l.noControlCovers && l.removed !== true);
}

/**
 * An area's controls on S-14's heading (design §6.4, §7; Task 5 review sfh M4), in the area's order: none for an area `content`
 * no longer holds (retired, design §6.6: its controls are not offered either, `controlChoice`); a control the area lists but
 * `content` lacks is a content fault the content check refuses ("lists …, which is not a control"), so it is refused here
 * rather than shown by its id.
 */
export function areaControls(areaId: string, content: LoadedContent): Array<{ id: string; name: string }> {
  const area = content.areas.get(areaId);
  if (area === undefined) return [];
  return (area.controls ?? []).map((id) => {
    const c = content.controls.get(id);
    if (c === undefined) throw new FindingIntegrityError(`areaControls: area ${areaId} lists ${id}, which content ${content.semver} does not hold`);
    return { id, name: c.name };
  });
}

/**
 * The name of the area a Partly or Not yet save of the question would add it to (design §6.3, §7 Copy; Task 5 review sfh M5):
 * its primary area in `content`. Undefined when `content` does not use area findings or the question has no primary area (a
 * gate); a primary area `content` does not hold is a content fault, refused rather than read as "no area".
 */
export function primaryAreaName(questionId: string, content: LoadedContent): string | undefined {
  if (!usesAreaFindings(content)) return undefined;
  const primary = content.questions.get(questionId)?.primaryArea;
  if (primary === undefined) return undefined;
  const area = content.areas.get(primary);
  if (area === undefined) throw new FindingIntegrityError(`primaryAreaName: primary area ${primary} of ${questionId} is not in content ${content.semver}`);
  return area.name;
}
