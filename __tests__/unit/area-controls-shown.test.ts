import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildLoadedContent } from '@/lib/content/loader';
import { areaControlsShown, controlCoverage } from '@/lib/findings/lines';

/**
 * Ruling T9-R3 (design §5: a flagged line "is not shown the area's controls"): an area finding shows its area's controls only
 * while at least one open (short) line is a practice some control covers. One predicate, read by S-14, S-15, the working report
 * and MP-04.
 */
const line = (status: 'short' | 'in_place' | 'withdrawn', noControlCovers: boolean, removed = false) => ({ status, noControlCovers, removed });

describe('areaControlsShown (T9-R3)', () => {
  it('shows the controls while one open line is not flagged, whatever else the finding holds', () => {
    expect(areaControlsShown([line('short', false)])).toBe(true);
    expect(areaControlsShown([line('short', true), line('short', false)])).toBe(true);
    expect(areaControlsShown([line('short', false), line('in_place', true), line('withdrawn', true)])).toBe(true);
  });

  it('hides them when every open line is flagged noControlCovers', () => {
    expect(areaControlsShown([line('short', true)])).toBe(false);
    expect(areaControlsShown([line('short', true), line('short', true)])).toBe(false);
  });

  it('hides them when the only unflagged line is in place or withdrawn: only open lines count', () => {
    expect(areaControlsShown([line('short', true), line('in_place', false)])).toBe(false);
    expect(areaControlsShown([line('short', true), line('withdrawn', false)])).toBe(false);
  });

  it('hides them when no line is open (every line in place or withdrawn, or none)', () => {
    expect(areaControlsShown([line('in_place', false), line('withdrawn', false)])).toBe(false);
    expect(areaControlsShown([])).toBe(false);
  });

  it('does not count a line whose question running content no longer holds (T4-R6: it counts as withdrawn)', () => {
    expect(areaControlsShown([line('short', false, true)])).toBe(false);
    expect(areaControlsShown([line('short', false, true), line('short', true)])).toBe(false);
  });
});

/** 0.0.3-fixture, built as `finding-lines.test.ts` builds it: Q-PP-02 carries noControlCovers, Q-PP-04 does not. */
const FIXTURES = join(process.cwd(), '__tests__', 'fixtures', 'content');
const v3 = buildLoadedContent('0.0.3-fixture', (f) => readFileSync(join(FIXTURES, '0.0.3-fixture', f)));

describe('controlCoverage: whether a finding shows its area\'s controls, and why not (T9-R3; the owner, 2 Dec 2026)', () => {
  const area = { source: 'area' as const, questionId: null };
  it('an area finding: covered while an open line is not flagged; none_covered when every open line is; no_open_line when none is open', () => {
    expect(controlCoverage(area, v3, [line('short', true), line('short', false)])).toBe('covered');
    expect(controlCoverage(area, v3, [line('short', true), line('in_place', false)])).toBe('none_covered');
    expect(controlCoverage(area, v3, [line('in_place', false), line('withdrawn', false)])).toBe('no_open_line');
    expect(controlCoverage(area, v3, [line('short', false, true)])).toBe('no_open_line');
  });

  it('"Treat them the same": an earlier finding is one open line of its question, flagged as its question is in the content given', () => {
    expect(controlCoverage({ source: 'shortfall', questionId: 'Q-PP-02' }, v3, [])).toBe('none_covered');
    expect(controlCoverage({ source: 'shortfall', questionId: 'Q-PP-04' }, v3, [])).toBe('covered');
    // Lines passed for an earlier finding are not its own: they change nothing.
    expect(controlCoverage({ source: 'shortfall', questionId: 'Q-PP-04' }, v3, [line('short', true)])).toBe('covered');
  });

  it('a team finding shows its area\'s controls whatever lines are passed', () => {
    expect(controlCoverage({ source: 'team', questionId: 'Q-PP-02' }, v3, [line('short', true)])).toBe('covered');
  });
});
