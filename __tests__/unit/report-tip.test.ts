import { describe, expect, it } from 'vitest';
import { TIP_IDLE, tipReduce, tipVisible, type TipState } from '@/lib/shell/tipDismiss';

/**
 * D-014 round 3: the "Report a problem" tooltip meets WCAG 1.4.13. Dismissible: Escape hides it while the pointer and focus stay
 * where they are, and it stays hidden until the button has lost both hover and focus. Persistent: it is visible while either holds.
 */
const run = (...events: Parameters<typeof tipReduce>[1][]): TipState => events.reduce(tipReduce, TIP_IDLE);

describe('tipReduce', () => {
  it('is shown while the pointer is over the button, and again hidden when it leaves', () => {
    expect(tipVisible(run('enter'))).toBe(true);
    expect(tipVisible(run('enter', 'leave'))).toBe(false);
  });

  it('is shown while the button has focus, and hidden when focus leaves', () => {
    expect(tipVisible(run('focus'))).toBe(true);
    expect(tipVisible(run('focus', 'blur'))).toBe(false);
  });

  it('stays shown while either hover or focus holds (persistent)', () => {
    expect(tipVisible(run('enter', 'focus', 'leave'))).toBe(true);
    expect(tipVisible(run('enter', 'focus', 'blur'))).toBe(true);
  });

  it('Escape hides it without losing hover or focus (dismissible)', () => {
    const s = run('focus', 'escape');
    expect(tipVisible(s)).toBe(false);
    expect(s.focused).toBe(true);
    const h = run('enter', 'escape');
    expect(tipVisible(h)).toBe(false);
    expect(h.hovered).toBe(true);
  });

  it('stays hidden while the pointer or focus remains, even if the other comes or goes', () => {
    expect(tipVisible(run('focus', 'escape', 'enter'))).toBe(false);
    expect(tipVisible(run('focus', 'escape', 'enter', 'blur'))).toBe(false);
    expect(tipVisible(run('enter', 'escape', 'focus', 'leave'))).toBe(false);
  });

  it('works again once the button has lost both hover and focus', () => {
    expect(tipVisible(run('focus', 'escape', 'blur', 'focus'))).toBe(true);
    expect(tipVisible(run('enter', 'escape', 'leave', 'enter'))).toBe(true);
    expect(tipVisible(run('enter', 'focus', 'escape', 'leave', 'blur', 'enter'))).toBe(true);
  });

  it('Escape with neither hover nor focus does nothing, so it is not carried into the next visit', () => {
    expect(run('escape')).toEqual(TIP_IDLE);
    expect(tipVisible(run('escape', 'focus'))).toBe(true);
  });
});
