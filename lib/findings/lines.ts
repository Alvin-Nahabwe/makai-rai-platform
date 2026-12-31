import type { LoadedContent, LoadedQuestion } from '@/types/content';
import type { FindingSource, StoredDecisionStatus } from '@/types/record';
import { usesAreaFindings } from '@/lib/content/findingFields';
import { unknownFindingSource } from '@/lib/findings/source';
import { deriveLineStatus } from '@/lib/findings/state.mjs';
import { isOver, type ItemState, type ItemType } from '@/lib/findings/itemState';

/**
 * Pure helpers of the findings release. They read nothing but their arguments, so a screen, the seal and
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
 * A line's live status (never stored), from the version that raised it, its question's current version and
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
  // The one rule, shared with the seal builder and the seal check (lib/findings/state.mjs).
  const status = deriveLineStatus({ raisingNumber: raising.versionNumber, currentStatus: current.status, currentBaseNumber: current.baseVersionNumber, gateNo });
  if (status === null) throw new FindingIntegrityError('lineStatus: no status for these inputs');
  return status;
}

/**
 * The tier of an area finding, or of an area heading holding only earlier findings: must-have when any of
 * the questions is a must-have in `content`, else good practice. Every question must be held by `content` and
 * carry a tier; the caller passes only questions the content holds and shows a removed question's line itself ("Question
 * removed"). An empty list has no tier.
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
 * The place of an earlier finding: its question's `primaryArea` in `content` (running content on screens), or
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
 * The controls a mitigation of the finding may follow, in `content`'s order: an
 * area finding, those of its risk area; an earlier (shortfall) finding, those of the area its question is placed in
 * (`placeEarlierFinding`); a team finding, those of its risk area. Every control of `content` when the finding has no area
 * (a team finding without one, an earlier finding whose question `content` no longer holds), when `content` no longer holds
 * the area (retired), or when `content` does not use area findings. The server check and the page's
 * select list both read this, so they match; a stored value outside it is the update's own exception, not part of the list.
 * `lines`: an area finding's live lines (read for an area finding only). None of the area's controls while `controlCoverage` is
 * not `covered`, and never one its questions leave out (`controlsLeftOut`).
 */
export function controlChoice(
  finding: { source: FindingSource; riskArea: string | null; questionId: string | null }, content: LoadedContent, lines: readonly ShownLine[],
): Array<{ id: string; name: string }> {
  const all = [...content.controls.values()].map((c) => ({ id: c.id, name: c.name }));
  if (!usesAreaFindings(content)) return all;
  // While S-15 hides the area's controls (`controlCoverage`), the form offers none of them and the server accepts none; the team
  // writes its own mitigation.
  if (controlCoverage(finding, content, lines) !== 'covered') return [];
  let areaId: string | null = null;
  switch (finding.source) {
    case 'area': case 'item':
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
  if (areaId === null || !content.areas.has(areaId)) return all;
  const offered = new Set(offeredControls(finding, areaId, content, lines).map((c) => c.id));
  return all.filter((c) => offered.has(c.id));
}

/**
 * The name of an area finding: its area's name in running content; when running content no longer holds the area,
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

/**
 * What decides the controls of an area finding, per live line. `removed`: `content` no longer holds its question. `notSuggested`:
 * the controls the question's own lists leave out here: those that do not fit it (`controlsNotSuggested`), and those for a problem that
 * its check finds (`controlsForProblem`), which a missing answer does not show.
 */
export type ShownLine = { status: 'short' | 'in_place' | 'withdrawn' | 'moved'; noControlCovers: boolean; removed: boolean; notSuggested: readonly string[] };

/** A live line with what `content` says of its question's controls. */
export function shownLine(l: { questionId: string; status: ShownLine['status'] }, content: LoadedContent): ShownLine {
  const q = content.questions.get(l.questionId);
  return { status: l.status, noControlCovers: q?.noControlCovers === true, removed: q === undefined, notSuggested: untilFound(q) };
}

/** The controls that a question does not offer while no problem is known. */
export const untilFound = (q: Pick<LoadedQuestion, 'controlsNotSuggested' | 'controlsForProblem'> | undefined): string[] => [...(q?.controlsNotSuggested ?? []), ...(q?.controlsForProblem ?? [])];

/**
 * Whether the controls of its area fit an open item of this type. They say how to make a check, how to put a protection in place or how to
 * do what is asked. For a problem that a check has found, only those fit that its question names for it.
 */
export const suggestsControls = (type: ItemType): boolean => type !== 'concern';
/** An open item as a line: open until it is over. A problem offers what its question names for it, and else no control covers it. */
export function itemLine(type: ItemType, i: { questionId: string; state: ItemState }, content: LoadedContent): ShownLine {
  const line = shownLine({ questionId: i.questionId, status: isOver(i.state.state) ? 'in_place' : 'short' }, content);
  if (suggestsControls(type)) return line;
  const q = content.questions.get(i.questionId);
  const fits = q?.controlsForProblem ?? [];
  const all = q?.primaryArea === undefined ? [] : content.areas.get(q.primaryArea)?.controls ?? [];
  return { ...line, noControlCovers: fits.length === 0, notSuggested: all.filter((id) => !fits.includes(id)) };
}

/** The lines that decide the controls of a finding of items: its open ones, and all of them where none is open. One that waits for its moment brings no control into a finding that is open for another. */
export function controlLines(type: ItemType, items: ReadonlyArray<{ questionId: string; state: ItemState }>, content: LoadedContent): ShownLine[] {
  const open = items.filter((i) => i.state.state === 'open');
  return (open.length > 0 ? open : items).map((i) => itemLine(type, i, content));
}

/**
 * Whether a finding shows its area's controls, and why not (a line flagged `noControlCovers` is not
 * shown the area's controls). `covered`: at least one open ("short") line is a practice some
 * control covers. `none_covered`: lines are open and every one is flagged. `no_open_line`: none is open (every line in place or
 * withdrawn, or none at all). A line whose question the content no longer holds (`removed`) counts as withdrawn.
 */
export type ControlCoverage = 'covered' | 'none_covered' | 'no_open_line';

export function lineCoverage(lines: readonly ShownLine[]): ControlCoverage {
  const open = lines.filter((l) => l.status === 'short' && !l.removed);
  if (open.length === 0) return 'no_open_line';
  return open.some((l) => !l.noControlCovers) ? 'covered' : 'none_covered';
}

/** The rule for an area finding's lines: S-14, S-15, the working report and MP-04 all read it, through `controlCoverage`. */
export function areaControlsShown(lines: readonly ShownLine[]): boolean {
  return lineCoverage(lines) === 'covered';
}

/**
 * The one line an earlier (shortfall) finding stands for: its question, open, and
 * flagged as `content` flags it. Open whatever the finding's state, as its controls showed before the answer; a question `content`
 * no longer holds carries no flag, and the finding then offers every control (`controlChoice`).
 */
export function earlierFindingLine(questionId: string | null, content: LoadedContent): ShownLine {
  const q = questionId === null ? undefined : content.questions.get(questionId);
  return { status: 'short', noControlCovers: q?.noControlCovers === true, removed: false, notSuggested: untilFound(q) };
}

/**
 * The one predicate every screen, document and the server read: an area
 * finding by its live `lines`; an earlier finding as the one line of its question (`earlierFindingLine`), so a flagged question's
 * earlier finding is treated as a flagged line is; a team finding always shows its area's controls. `content`: the content the
 * flags are read from (running content on screens and in the server check; the sealed content in a sealed document).
 */
export function controlCoverage(
  finding: { source: FindingSource; questionId: string | null }, content: LoadedContent, lines: readonly ShownLine[],
): ControlCoverage {
  switch (finding.source) {
    case 'area': case 'item': return lineCoverage(lines);
    case 'shortfall': return lineCoverage([earlierFindingLine(finding.questionId, content)]);
    case 'team': return 'covered';
    default: return unknownFindingSource(finding.source, 'controlCoverage');
  }
}

/**
 * The area's controls a finding does not offer: those that every open line some control covers leaves out. An earlier finding goes by
 * its question; a team finding is about the area and leaves none out. Every screen, document and the server read this one rule.
 */
export function controlsLeftOut(
  finding: { source: FindingSource; questionId: string | null }, content: LoadedContent, lines: readonly ShownLine[],
): ReadonlySet<string> {
  switch (finding.source) {
    case 'area': case 'item': break;
    case 'shortfall': return new Set(earlierFindingLine(finding.questionId, content).notSuggested);
    case 'team': return new Set();
    default: return unknownFindingSource(finding.source, 'controlsLeftOut');
  }
  const [first, ...rest] = lines.filter((l) => l.status === 'short' && !l.removed && !l.noControlCovers);
  return new Set((first?.notSuggested ?? []).filter((id) => rest.every((l) => l.notSuggested.includes(id))));
}

/** The controls of `areaId` a finding offers, in the area's order: none while `controlCoverage` is not `covered`. */
export function offeredControls(
  finding: { source: FindingSource; questionId: string | null }, areaId: string, content: LoadedContent, lines: readonly ShownLine[],
): Array<{ id: string; name: string }> {
  if (controlCoverage(finding, content, lines) !== 'covered') return [];
  const out = controlsLeftOut(finding, content, lines);
  return areaControls(areaId, content).filter((c) => !out.has(c.id));
}

/**
 * An area's controls, in the area's order: none for an area `content`
 * no longer holds (retired: its controls are not offered either, `controlChoice`); a control the area lists but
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
 * The name of the area a Partly or Not yet save of the question would add it to:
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
