/**
 * The state of the "Report a problem" tooltip under WCAG 1.4.13 (Content on Hover or Focus), kept apart from the markup so it can
 * be tested. The tooltip is CSS (shell.css) and shows on hover and keyboard focus; this adds the one thing CSS cannot do:
 * Escape dismisses it without moving the pointer or focus, and it stays dismissed until the button has lost both hover and focus.
 */
export type TipState = { hovered: boolean; focused: boolean; dismissed: boolean };
export type TipEvent = 'enter' | 'leave' | 'focus' | 'blur' | 'escape';

export const TIP_IDLE: TipState = { hovered: false, focused: false, dismissed: false };

export function tipReduce(s: TipState, e: TipEvent): TipState {
  switch (e) {
    case 'enter': return { ...s, hovered: true };
    case 'focus': return { ...s, focused: true };
    case 'leave': return settle({ ...s, hovered: false });
    case 'blur': return settle({ ...s, focused: false });
    case 'escape': return s.hovered || s.focused ? { ...s, dismissed: true } : s;
  }
}

/** With neither hover nor focus left, a dismissal is over: the next visit shows the tooltip again. */
function settle(s: TipState): TipState {
  return s.hovered || s.focused ? s : TIP_IDLE;
}

export const tipVisible = (s: TipState): boolean => (s.hovered || s.focused) && !s.dismissed;
