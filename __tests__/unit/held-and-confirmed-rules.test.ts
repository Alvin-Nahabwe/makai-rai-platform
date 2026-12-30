import { describe, expect, it } from 'vitest';
import { ACTION_FIELDS_COPY as A } from '@/lib/findings/action/copy';
import { FINDING_MESSAGES, parseAddMitigation, parseConfirmAction, parseUpdateMitigation } from '@/lib/findings/validate';
import type { AddMitigationRequest } from '@/types/api';

const R = '0b8f7c1e-3a2d-4c5b-9e6f-7a8b9c0d1e2f';
const ADD: AddMitigationRequest = {
  requestId: R, what: 'Ask the committee', ownerUserId: 'user-1', dueDate: '2027-03-01', status: 'planned', followsControl: null, closureNote: null, cancelReason: null, evidenceIds: [],
};
const faults = (fn: () => unknown): Array<{ field: string; message: string }> => {
  try { fn(); } catch (e) { return (e as { extra: { fields: Array<{ field: string; message: string }> } }).extra.fields; }
  return [];
};

describe('who holds a mitigation up', () => {
  it('leaves the field out when the request does, so that an earlier request keeps its digest', () => {
    expect(parseAddMitigation(ADD)).toEqual(ADD);
    expect('held' in parseUpdateMitigation({ ...ADD, baseVersionNumber: 1, changeNote: null })).toBe(false);
  });
  it('reads the party, trimmed, with the day or without one, and null for nobody', () => {
    expect(parseAddMitigation({ ...ADD, held: { by: ' The hospital ', askedOn: '2026-12-01' } }).held).toEqual({ by: 'The hospital', askedOn: '2026-12-01' });
    expect(parseAddMitigation({ ...ADD, held: { by: 'The hospital', askedOn: null } }).held).toEqual({ by: 'The hospital', askedOn: null });
    expect(parseAddMitigation({ ...ADD, held: null }).held).toBeNull();
  });
  it('names the faulty box', () => {
    expect(faults(() => parseAddMitigation({ ...ADD, held: { by: ' ', askedOn: '2026-12-01' } }))).toEqual([{ field: 'heldBy', message: A.heldBy }]);
    expect(faults(() => parseAddMitigation({ ...ADD, held: { by: 'x'.repeat(201), askedOn: null } }))).toEqual([{ field: 'heldBy', message: FINDING_MESSAGES.tooLong(201, 200) }]);
    expect(faults(() => parseAddMitigation({ ...ADD, held: { by: 'a\u0000b', askedOn: null } }))).toEqual([{ field: 'heldBy', message: FINDING_MESSAGES.notStorable }]);
    expect(faults(() => parseAddMitigation({ ...ADD, held: { by: 'The hospital', askedOn: '2026-02-30' } }))).toEqual([{ field: 'askedOn', message: A.askedOn }]);
    for (const held of ['The hospital', 7, [], {}]) expect(faults(() => parseAddMitigation({ ...ADD, held })).map((f) => f.field), JSON.stringify(held)).toContain('heldBy');
  });
});

describe('the request that confirms a mitigation', () => {
  it('reads the version and the record, or none', () => {
    expect(parseConfirmAction({ requestId: R, versionNumber: 2, evidenceId: null, more: 1 })).toEqual({ requestId: R, versionNumber: 2, evidenceId: null });
    expect(parseConfirmAction({ requestId: R, versionNumber: 2, evidenceId: 'e-1' }).evidenceId).toBe('e-1');
  });
  it('names each fault', () => {
    expect(faults(() => parseConfirmAction({ requestId: 'x', versionNumber: 0, evidenceId: '' })).map((f) => f.field)).toEqual(['requestId', 'versionNumber', 'evidenceId']);
    expect(faults(() => parseConfirmAction([])).map((f) => f.field)).toEqual(['body']);
  });
});
