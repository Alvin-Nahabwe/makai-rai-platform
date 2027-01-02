import { describe, expect, it } from 'vitest';
import { personalDataMismatch } from '@/lib/project/personalDataMismatch';

/**
 * Step 0 R7: the one rule that says the project form's "Does the system use personal data?" and the personal data
 * question's answer contradict each other. The table is written out in full: every form value against every answer.
 */
describe('personalDataMismatch', () => {
  const rows: Array<[boolean | null, 'yes' | 'no' | 'not_sure' | null, boolean]> = [
    [true, 'yes', false],
    [true, 'no', true],
    [true, 'not_sure', false],
    [true, null, false],
    [false, 'yes', true],
    [false, 'no', false],
    [false, 'not_sure', false],
    [false, null, false],
    [null, 'yes', false],
    [null, 'no', false],
    [null, 'not_sure', false],
    [null, null, false],
  ];

  it.each(rows)('R7: the form %s and the answer %s differ: %s', (form, gate, expected) => {
    expect(personalDataMismatch(form, gate)).toBe(expected);
  });

  it('R7: the table holds each pair of three form values and four answers once', () => {
    expect(new Set(rows.map(([form, gate]) => `${String(form)} ${String(gate)}`)).size).toBe(12);
    expect(rows).toHaveLength(12);
  });
});
