import { expect, it } from 'vitest';
import { navigationForOutcome, statusForOutcome } from '@/lib/question/saveOutcome';

it('shows the refusal of "Does not apply" by role as the server worded it, with no retry and no navigation (FR-DEC-01)', () => {
  const refused = { kind: 'rejected', status: 403, body: { error: 'Only an owner or admin can.', code: 'does_not_apply_by_owner' } } as const;
  expect(statusForOutcome(refused, { viewerId: 'u-me', timeText: () => '' })).toEqual({ id: 'DOES_NOT_APPLY', text: 'Only an owner or admin can.', live: 'assertive', next: 'none' });
  expect(navigationForOutcome(refused, '/x')).toBeNull();
});
