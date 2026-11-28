'use client';

import { useEffect, useRef, type ReactElement } from 'react';

/**
 * The working report's draft line (anti-goal 1), sticky at the top of the scroll area (report.css). It measures its own height
 * into --report-draft-h on the root, and report.css turns that into the scroll area's top scroll padding, so a control that
 * takes focus under the line is scrolled out from under it (SC 2.4.11 Focus Not Obscured), as DecisionForm measures its save
 * bar into --decision-save-bar-h. The height is re-read when it changes (a wrap at a narrow width, a larger text size).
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
  return <p ref={line} className="report-draft" data-report-draft>{children}</p>;
}
