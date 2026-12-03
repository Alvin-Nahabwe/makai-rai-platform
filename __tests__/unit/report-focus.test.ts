import { describe, expect, it } from 'vitest';
import { REPORT_TRIGGER_ID, reportFocusTarget } from '@/lib/shell/reportFocus';

/**
 * D-014 final review M1: where focus goes when the "Report a problem" dialog closes and the browser has not returned it
 * (desktop Safari does not focus a button on a mouse press, so the dialog's invoker was <body>). The Menu button when it is on
 * screen (below 1024 px), otherwise the trigger in the rail (from 1024 px, where the Menu button is display: none).
 */
const shown = { name: 'menu', offsetParent: {} };
const hidden = { name: 'menu', offsetParent: null };
const trigger = { name: 'trigger' };

describe('reportFocusTarget', () => {
  it('is the Menu button when it is rendered', () => {
    expect(reportFocusTarget(shown, trigger)).toBe(shown);
  });

  it('is the trigger when the Menu button is not rendered (offsetParent is null)', () => {
    expect(reportFocusTarget(hidden, trigger)).toBe(trigger);
  });

  it('is the trigger when there is no Menu button at all', () => {
    expect(reportFocusTarget(null, trigger)).toBe(trigger);
  });

  it('is null when neither exists, so nothing is focused', () => {
    expect(reportFocusTarget(null, null)).toBeNull();
    expect(reportFocusTarget(hidden, null)).toBeNull();
  });

  it('names the trigger by an id the rail can carry', () => {
    expect(REPORT_TRIGGER_ID).toMatch(/^[a-z][a-z0-9-]*$/);
  });
});
