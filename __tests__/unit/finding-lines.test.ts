import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildLoadedContent } from '@/lib/content/loader';
import { UnknownFindingSourceError, parseFindingSource } from '@/lib/findings/source';
import { FindingIntegrityError, areaControls, areaFindingName, areaTier, controlChoice, lineStatus, placeEarlierFinding, primaryAreaName } from '@/lib/findings/lines';
import type { LoadedContent, LoadedQuestion } from '@/types/content';

/**
 * The pure helpers of the findings release: a line's live status, an area's tier and where an
 * earlier finding is placed. Content is the committed fixture 0.0.3-fixture (uses area findings) and 0.0.1-fixture (does not).
 */
const FIXTURES = join(process.cwd(), '__tests__', 'fixtures', 'content');
const load = (semver: string) => buildLoadedContent(semver, (f) => readFileSync(join(FIXTURES, semver, f)));
const v3 = load('0.0.3-fixture');
const v1 = load('0.0.1-fixture');

/** A copy of `c` with one question changed, or removed when `change` is null. */
function withQuestion(c: LoadedContent, id: string, change: Partial<LoadedQuestion> | null): LoadedContent {
  const questions = new Map(c.questions);
  if (change === null) questions.delete(id);
  else questions.set(id, { ...(questions.get(id) as LoadedQuestion), ...change });
  return { ...c, questions };
}

describe('lineStatus (design §6.5)', () => {
  const raising = { versionNumber: 3 };
  const current = (status: 'done' | 'partly' | 'not_yet' | 'not_applicable' | 'withdrawn', baseVersionNumber: number | null = null) =>
    ({ status, baseVersionNumber });

  it('is in place when the current answer is Done or Doesn\'t apply', () => {
    expect(lineStatus(raising, current('done', 3), false)).toBe('in_place');
    expect(lineStatus(raising, current('not_applicable', 4), false)).toBe('in_place');
  });

  it('is short while the current answer is Partly or Not yet', () => {
    expect(lineStatus(raising, current('partly', 3), false)).toBe('short');
    expect(lineStatus(raising, current('not_yet', 4), false)).toBe('short');
  });

  it('is in place when the gate answered no, whatever the answer', () => {
    expect(lineStatus(raising, current('not_yet', 4), true)).toBe('in_place');
    expect(lineStatus(raising, current('partly', 3), true)).toBe('in_place');
  });

  it('is withdrawn only when the withdrawal\'s base is the raising version (findings.ts decisionClosures)', () => {
    expect(lineStatus(raising, current('withdrawn', 3), false)).toBe('withdrawn');
  });

  it('is short after a withdrawal of a later version: the question is undecided, not in place', () => {
    expect(lineStatus(raising, current('withdrawn', 5), false)).toBe('short');
  });

  it('where a withdrawal of the raising version meets a gate answered no, withdrawn wins, as today\'s closure reason does', () => {
    expect(lineStatus(raising, current('withdrawn', 3), true)).toBe('withdrawn');
  });

  it('is in place after a withdrawal of a later version when the gate answered no', () => {
    expect(lineStatus(raising, current('withdrawn', 5), true)).toBe('in_place');
  });

  it('refuses an impossible current version: a gate answer (no status) or a withdrawal with no base', () => {
    expect(() => lineStatus(raising, { status: null, baseVersionNumber: null }, false)).toThrow(FindingIntegrityError);
    expect(() => lineStatus(raising, { status: 'withdrawn', baseVersionNumber: null }, false)).toThrow(FindingIntegrityError);
  });

  it('reads the answer, never the ticked options: a checklist Partly with every option ticked is short, Done with none is in place', () => {
    // The status is what the person chose; options in place do not change it. Q-PP-16 is a checklist.
    expect(v3.questions.get('Q-PP-16')?.type).toBe('checklist');
    expect(lineStatus(raising, current('partly', 3), false)).toBe('short');
    expect(lineStatus(raising, current('done', 3), false)).toBe('in_place');
  });
});

describe('areaTier (design §6.5)', () => {
  it('is must-have when any question is a must-have', () => {
    // Q-PP-09 must-have, Q-PP-10 good practice (0.0.3-fixture, PP-02).
    expect(areaTier(['Q-PP-10', 'Q-PP-09'], v3)).toBe('must-have');
  });

  it('is good practice when every question is good practice', () => {
    expect(areaTier(['Q-PP-10', 'Q-PP-16'], v3)).toBe('good-practice');
  });

  it('reads the tier from the content it is given', () => {
    expect(areaTier(['Q-PP-10'], withQuestion(v3, 'Q-PP-10', { tier: 'must-have' }))).toBe('must-have');
  });

  it('refuses a question the content does not hold (ruling T3-R2: the caller shows a removed question\'s line itself)', () => {
    expect(() => areaTier(['Q-PP-09', 'Q-PP-10'], withQuestion(v3, 'Q-PP-09', null))).toThrow(FindingIntegrityError);
  });

  it('refuses a question with no tier (content without area findings) and an empty list', () => {
    expect(() => areaTier(['Q-PP-09'], v1)).toThrow(FindingIntegrityError);
    expect(() => areaTier([], v3)).toThrow(FindingIntegrityError);
  });
});

describe('placeEarlierFinding (design §6.6)', () => {
  it('places a question by its primary area in the content given', () => {
    expect(placeEarlierFinding('Q-PP-09', v3)).toEqual({ kind: 'area', areaId: 'PP-02' });
  });

  it('follows a moved primary area', () => {
    expect(placeEarlierFinding('Q-PP-09', withQuestion(v3, 'Q-PP-09', { primaryArea: 'PP-05' }))).toEqual({ kind: 'area', areaId: 'PP-05' });
  });

  it('says "question removed" for a question the content no longer holds', () => {
    expect(placeEarlierFinding('Q-PP-09', withQuestion(v3, 'Q-PP-09', null))).toEqual({ kind: 'question_removed' });
  });

  it('refuses content without area findings, whose question carries no primary area', () => {
    expect(() => placeEarlierFinding('Q-PP-09', v1)).toThrow(FindingIntegrityError);
  });
});

/** An area finding's live lines: one open line some control covers (the area's controls stay offered). */
const covered = [{ status: 'short' as const, noControlCovers: false, removed: false, notSuggested: [] }];

describe('controlChoice: the controls a mitigation may follow (design §7 "Mitigation form", ruling T4-R2)', () => {
  const all = [...v3.controls.keys()];
  const ids = (c: ReadonlyArray<{ id: string }>) => c.map((x) => x.id);

  it('an area finding: the controls of its risk area', () => {
    expect(ids(controlChoice({ source: 'area', riskArea: 'PP-03', questionId: null }, v3, covered))).toEqual(['C-03', 'C-04', 'C-06']);
  });

  it('an earlier finding: the controls of the area its question is placed in, or all when it has no placed area', () => {
    expect(ids(controlChoice({ source: 'shortfall', riskArea: null, questionId: 'Q-PP-04' }, v3, []))).toEqual(['C-03', 'C-04', 'C-06']);
    expect(ids(controlChoice({ source: 'shortfall', riskArea: null, questionId: 'Q-PP-09' }, withQuestion(v3, 'Q-PP-09', null), []))).toEqual(all);
  });

  it('a team finding: the controls of its risk area, or all when it has none', () => {
    expect(ids(controlChoice({ source: 'team', riskArea: 'PP-01', questionId: null }, v3, []))).toEqual(['C-01', 'C-02', 'C-20']);
    expect(ids(controlChoice({ source: 'team', riskArea: null, questionId: null }, v3, []))).toEqual(all);
  });

  it('T4-R5: all controls for content without area findings, and for an area the content no longer holds', () => {
    expect(ids(controlChoice({ source: 'area', riskArea: 'PP-03', questionId: null }, v1, covered))).toEqual([...v1.controls.keys()]);
    expect(ids(controlChoice({ source: 'team', riskArea: 'PP-01', questionId: null }, v1, []))).toEqual([...v1.controls.keys()]);
    expect(ids(controlChoice({ source: 'area', riskArea: 'PP-99', questionId: null }, v3, covered))).toEqual(all);
  });

  it('T9-R3 (owner, 1 Dec 2026, "Hide them in the form too"): an area finding offers none of its area\'s controls while no open line is a practice some control covers', () => {
    const flagged = { status: 'short' as const, noControlCovers: true, removed: false, notSuggested: [] };
    expect(controlChoice({ source: 'area', riskArea: 'PP-03', questionId: null }, v3, [flagged])).toEqual([]);
    expect(controlChoice({ source: 'area', riskArea: 'PP-03', questionId: null }, v3, [flagged, { status: 'in_place', noControlCovers: false, removed: false, notSuggested: [] }])).toEqual([]);
    expect(controlChoice({ source: 'area', riskArea: 'PP-03', questionId: null }, v3, [])).toEqual([]);
    expect(ids(controlChoice({ source: 'area', riskArea: 'PP-03', questionId: null }, v3, [flagged, ...covered]))).toEqual(['C-03', 'C-04', 'C-06']);
  });

  it('T9-R3 reads an area finding\'s lines only: an earlier or team finding offers its area\'s controls whatever lines are passed', () => {
    const flagged = [{ status: 'short' as const, noControlCovers: true, removed: false, notSuggested: [] }];
    expect(ids(controlChoice({ source: 'shortfall', riskArea: null, questionId: 'Q-PP-04' }, v3, flagged))).toEqual(['C-03', 'C-04', 'C-06']);
    expect(ids(controlChoice({ source: 'team', riskArea: 'PP-01', questionId: null }, v3, flagged))).toEqual(['C-01', 'C-02', 'C-20']);
  });

  it('the owner, 2 Dec 2026 ("Treat them the same"): an earlier finding on a question no control covers offers none of its placed area\'s controls', () => {
    expect(v3.questions.get('Q-PP-02')?.noControlCovers).toBe(true);
    expect(controlChoice({ source: 'shortfall', riskArea: null, questionId: 'Q-PP-02' }, v3, [])).toEqual([]);
  });

  it('names each control as the content does, in the content\'s order', () => {
    expect(controlChoice({ source: 'area', riskArea: 'PP-03', questionId: null }, v3, covered)[0]).toEqual({ id: 'C-03', name: v3.controls.get('C-03')?.name });
  });
});

describe('areaFindingName (design §6.6)', () => {
  it('names an area finding from running content, else from its first line\'s content version marked retired, else refuses', () => {
    const areas = new Map(v3.areas);
    areas.delete('PP-03');
    const running: LoadedContent = { ...v3, areas };
    expect(areaFindingName('PP-03', v3, null)).toEqual({ name: 'Historical & Societal Bias', retired: false });
    expect(areaFindingName('PP-03', running, v3)).toEqual({ name: 'Historical & Societal Bias', retired: true });
    expect(() => areaFindingName('PP-03', running, null)).toThrow(FindingIntegrityError);
    expect(() => areaFindingName('PP-03', running, running)).toThrow(/area finding of PP-03: neither running content .* nor its first line's content names it/);
  });
});

describe('controlChoice names every source (Task 5 review Important 1)', () => {
  it('refuses a source it does not know instead of treating it as a team or area finding', () => {
    expect(() => controlChoice({ source: 'other' as never, riskArea: 'PP-03', questionId: null }, v3, covered)).toThrow(UnknownFindingSourceError);
  });
});

describe('parseFindingSource (Task 5 review ts L1, sfh L1)', () => {
  it('passes the three sources and refuses any other value with a named error', () => {
    expect(['shortfall', 'team', 'area'].map((s) => parseFindingSource(s))).toEqual(['shortfall', 'team', 'area']);
    expect(() => parseFindingSource('other')).toThrow(UnknownFindingSourceError);
  });
});

describe('areaControls (Task 5 review sfh M4)', () => {
  it('names an area\'s controls from content, gives a retired area none, and refuses a control content lacks', () => {
    expect(areaControls('PP-03', v3).map((c) => c.id)).toEqual(['C-03', 'C-04', 'C-06']);
    const areas = new Map(v3.areas);
    areas.delete('PP-03');
    expect(areaControls('PP-03', { ...v3, areas })).toEqual([]);
    const controls = new Map(v3.controls);
    controls.delete('C-04');
    expect(() => areaControls('PP-03', { ...v3, controls })).toThrow(FindingIntegrityError);
  });
});

describe('primaryAreaName (Task 5 review sfh M5)', () => {
  it('names the question\'s primary area; none without area findings; refuses a primary area content lacks', () => {
    expect(primaryAreaName('Q-PP-04', v3)).toBe('Historical & Societal Bias');
    expect(primaryAreaName('Q-PP-04', v1)).toBeUndefined();
    expect(primaryAreaName('Q-PP-GATE-SENSITIVE', v3)).toBeUndefined();
    const areas = new Map(v3.areas);
    areas.delete('PP-03');
    expect(() => primaryAreaName('Q-PP-04', { ...v3, areas })).toThrow(FindingIntegrityError);
  });
});
