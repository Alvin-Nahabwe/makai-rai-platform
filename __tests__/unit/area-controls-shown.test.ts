import { describe, expect, it } from 'vitest';
import { areaControlsShown } from '@/lib/findings/lines';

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
