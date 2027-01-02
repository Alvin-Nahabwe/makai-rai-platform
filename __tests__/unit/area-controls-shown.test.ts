import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildLoadedContent } from '@/lib/content/loader';
import { areaControlsShown, controlCoverage, controlLines, controlsLeftOut, itemLine } from '@/lib/findings/lines';

/**
 * A flagged line is not shown the area's controls: an area finding shows its area's controls only
 * while at least one open (short) line is a practice some control covers. One predicate, read by S-14, S-15, the working report
 * and MP-04.
 */
const line = (status: 'short' | 'in_place' | 'withdrawn', noControlCovers: boolean, removed = false) => ({ status, noControlCovers, removed, notSuggested: [] });

describe('itemLine', () => {
  // Without questions, so that the type alone decides.
  const content = { questions: new Map() } as unknown as Parameters<typeof itemLine>[2];
  const at = (type: Parameters<typeof itemLine>[0], state: 'open' | 'accepted' | 'settled' = 'open') => itemLine(type, { questionId: 'Q-PP-09', state: { state } as Parameters<typeof itemLine>[1]['state'] }, content);
  it('says that no control covers a problem that was found, and leaves every other type to its question', () => {
    expect((['concern', 'unknown', 'not_in_place', 'required', 'general'] as const).filter((t) => at(t).noControlCovers)).toEqual(['concern']);
  });
  it('counts it as short until it is over', () => {
    expect((['open', 'accepted', 'settled'] as const).map((s) => at('general', s).status)).toEqual(['short', 'short', 'in_place']);
  });
});

describe('controlLines', () => {
  const content = { questions: new Map([['Q-1', { noControlCovers: true }], ['Q-2', {}]]) } as unknown as Parameters<typeof controlLines>[2];
  const of = (...items: Array<[string, 'open' | 'later' | 'accepted']>) => areaControlsShown(controlLines('not_in_place', items.map(([questionId, state]) => ({ questionId, state: { state } as Parameters<typeof itemLine>[1]['state'] })), content));
  it('of a finding that is open, asks its open questions alone; of another, all of them', () => {
    expect([of(['Q-1', 'open'], ['Q-2', 'later']), of(['Q-1', 'open'], ['Q-2', 'accepted']), of(['Q-1', 'later'], ['Q-2', 'open'])]).toEqual([false, false, true]);
    expect([of(['Q-1', 'later'], ['Q-2', 'later']), of(['Q-1', 'later'])]).toEqual([true, false]);
  });
});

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

describe('controlsLeftOut: the controls of its area a finding does not offer', () => {
  const area = { source: 'area' as const, questionId: null };
  const open = (notSuggested: string[], over: object = {}) => ({ ...line('short', false), notSuggested, ...over });
  const out = (...lines: ReturnType<typeof open>[]) => [...controlsLeftOut(area, v3, lines)];

  it('an area finding leaves out what every open line leaves out', () => {
    expect(out(open(['C-03', 'C-06']))).toEqual(['C-03', 'C-06']);
    expect(out(open(['C-03', 'C-06']), open(['C-06']))).toEqual(['C-06']);
    expect(out(open(['C-03']), open([]))).toEqual([]);
    expect(out()).toEqual([]);
  });

  it('a line that is not open, whose question is gone, or that no control covers does not count', () => {
    for (const over of [{ status: 'in_place' as const }, { status: 'withdrawn' as const }, { removed: true }, { noControlCovers: true }]) {
      expect(out(open([], over as object), open(['C-06'])), JSON.stringify(over)).toEqual(['C-06']);
    }
  });

  it('a team finding leaves out none, and a source it does not know is refused', () => {
    expect([...controlsLeftOut({ source: 'team', questionId: 'Q-PP-04' }, v3, [open(['C-06'])])]).toEqual([]);
    expect(() => controlsLeftOut({ source: 'other' as never, questionId: null }, v3, [])).toThrow();
  });
});
