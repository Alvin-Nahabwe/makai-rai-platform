'use client';

import { useEffect, useReducer, useRef } from 'react';
import { Icon } from '@/components/ui/Icon';
import { SHELL_COPY } from '@/lib/shell/copy';
import { TIP_IDLE, tipReduce } from '@/lib/shell/tipDismiss';

/**
 * The rail's "Report a problem" icon button (D-014). The words are its accessible name (a visually hidden span, as the theme
 * switch does) and also a tooltip on hover and keyboard focus (CSS, shell.css): an aria-hidden copy, so a screen reader hears
 * them once and the hint adds nothing to the name. WCAG 1.4.13: the tooltip is hoverable (it is inside the button, with no gap
 * to cross), persistent (it stays while the pointer or focus stays) and dismissible: Escape hides it, with the pointer and focus
 * where they were, until the button has lost both (tipDismiss.ts; shown as `data-tip-dismissed`, which the CSS reads). Escape is
 * taken only while the tooltip is on screen, so the Menu panel and the dialog keep their own Escape.
 */
export function ReportTrigger({ onPress }: { onPress?: () => void }) {
  const [state, dispatch] = useReducer(tipReduce, TIP_IDLE);
  const tip = useRef<HTMLSpanElement>(null);
  const listening = state.hovered || state.focused;

  useEffect(() => {
    if (!listening) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || tip.current === null || getComputedStyle(tip.current).visibility !== 'visible') return;
      e.preventDefault();
      dispatch('escape');
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [listening]);

  return (
    <button type="button" className="shell-rail__report" aria-haspopup="dialog" onClick={onPress}
      data-tip-dismissed={state.dismissed ? '' : undefined}
      onMouseEnter={() => dispatch('enter')} onMouseLeave={() => dispatch('leave')}
      onFocus={() => dispatch('focus')} onBlur={() => dispatch('blur')}>
      <Icon name="mail" />
      <span className="shell-rail__report-label">{SHELL_COPY.report.trigger}</span>
      <span className="shell-rail__report-tip" aria-hidden="true" ref={tip}>{SHELL_COPY.report.trigger}</span>
    </button>
  );
}
