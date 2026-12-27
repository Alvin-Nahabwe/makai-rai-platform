import { describe, expect, it } from 'vitest';
import { refusalLines } from '@/lib/question/saveOutcome';

/** What the form says when the server refuses its fields: a page of an earlier version of the questions asks for a reload. */
const OUT_OF_DATE = { field: 'contentSemver', message: 'This page is out of date. Reload it and try again.' };
const REASON = { field: 'reason', message: 'Write at most 4,000 characters.' };

describe('refusalLines', () => {
  it('in a browser that keeps the answer, says what the server said', () => {
    expect(refusalLines([OUT_OF_DATE, REASON], false)).toEqual([OUT_OF_DATE, REASON]);
  });
  it('in a browser that cannot keep it, a page that must be reloaded says to copy the text first', () => {
    expect(refusalLines([OUT_OF_DATE, REASON], true)).toEqual([
      { field: 'contentSemver', message: 'This page is out of date. Copy your text before you reload it: this browser cannot keep it.' }, REASON]);
  });
});
