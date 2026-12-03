/** The id of the rail's "Report a problem" trigger, so the top bar can find it when the dialog closes (D-014). */
export const REPORT_TRIGGER_ID = 'shell-report-trigger';

/**
 * Where focus goes after the "Report a problem" dialog closes and the browser has not returned it (desktop Safari does not
 * focus a button on a mouse press, so the dialog's invoker was <body>): the Menu button when it is rendered (below 1024 px;
 * `offsetParent` is null for a `display: none` element), otherwise the trigger in the rail (from 1024 px, where the Menu button
 * is hidden and the rail is on screen). Null when neither exists.
 */
export function reportFocusTarget<M extends { offsetParent: unknown }, T>(menuButton: M | null, trigger: T | null): M | T | null {
  if (menuButton !== null && menuButton.offsetParent !== null) return menuButton;
  return trigger;
}
