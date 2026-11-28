'use client';

import { useEffect, useRef, type ReactElement } from 'react';
import { NEAREST_INSTANT } from '@/components/ui/revealInView';

/**
 * The working report's draft line (anti-goal 1), sticky at the top of the scroll area (report.css). It measures its own height
 * into --report-draft-h on the root, and report.css turns that into the scroll area's top scroll padding, so a control that
 * takes focus under the line is scrolled out from under it (SC 2.4.11 Focus Not Obscured), as DecisionForm measures its save
 * bar into --decision-save-bar-h. The height is re-read when it changes (a wrap at a narrow width, a larger text size).
 *
 * The padding alone is not enough in Firefox: it scrolls to a focused control only when little of it shows below the padding,
 * so a control that straddles the padding's edge kept its top under the line. When a control that takes focus overlaps the
 * line, it is brought into view here by the shortest scroll, at once, which keeps the padding clear (revealInView.ts).
 */
export function ReportDraftLine({ children }: { children: string }): ReactElement {
  const line = useRef<HTMLParagraphElement | null>(null);
  useEffect(() => {
    const el = line.current;
    if (el === null || typeof ResizeObserver === 'undefined') return;
    const root = document.documentElement;
    const observer = new ResizeObserver(() => root.style.setProperty('--report-draft-h', `${el.offsetHeight}px`));
    observer.observe(el);
    return () => {
      observer.disconnect();
      root.style.removeProperty('--report-draft-h');
    };
  }, []);
  useEffect(() => {
    const el = line.current;
    if (el === null) return;
    const onFocus = (e: FocusEvent): void => {
      const target = e.target;
      if (!(target instanceof HTMLElement) || target === el) return;
      const a = target.getBoundingClientRect();
      const b = el.getBoundingClientRect();
      // Overlaps the line's box: under it, not beside it (the rail at 1024 px and wider) and not above it (the line not yet stuck).
      if (a.top < b.bottom && a.bottom > b.top && a.left < b.right && a.right > b.left) target.scrollIntoView(NEAREST_INSTANT);
    };
    document.addEventListener('focusin', onFocus);
    return () => document.removeEventListener('focusin', onFocus);
  }, []);
  return <p ref={line} className="report-draft" data-report-draft>{children}</p>;
}
