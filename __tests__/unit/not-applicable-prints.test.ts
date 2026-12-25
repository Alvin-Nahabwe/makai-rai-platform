import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { FieldMap } from '@/types/documents';
import { notApplicablePrints, printsNotApplicableReason } from '@/lib/documents/notApplicablePrints';

/**
 * Step A (owner, 27 Nov 2026, "Four versions by question"): the Not applicable print line is picked by the document code's own
 * rule over the field maps, never from the question content. The rule (lib/documents/resolve.ts): a `record` source prints the
 * Not applicable line when its parts hold `reason` or `status` (:315-317); a `record_option` source always does (:855); a question
 * named by more than one field of a document prints whole, every part, in the first of them (:903, ALL_PARTS).
 */
const map = (fields: Array<{ id: string; sources: unknown[] }>): Pick<FieldMap, 'fields'> =>
  ({ fields: fields.map((f) => ({ fieldId: f.id, label: f.id, section: 's', sources: f.sources, typedAddition: false })) }) as unknown as Pick<FieldMap, 'fields'>;
const raw = (type: string) => JSON.parse(readFileSync(`data/fieldmaps/${type}.json`, 'utf8')) as Pick<FieldMap, 'fields'>;

describe('which documents print a Not applicable reason', () => {
  it('a record source with reason or status prints it; one with evidence alone does not', () => {
    expect(printsNotApplicableReason(map([{ id: 'F1', sources: [{ kind: 'record', questionId: 'Q-1', parts: ['reason'] }] }]), 'Q-1')).toBe(true);
    expect(printsNotApplicableReason(map([{ id: 'F1', sources: [{ kind: 'record', questionId: 'Q-1', parts: ['status'] }] }]), 'Q-1')).toBe(true);
    expect(printsNotApplicableReason(map([{ id: 'F1', sources: [{ kind: 'record', questionId: 'Q-1', parts: ['evidence'] }] }]), 'Q-1')).toBe(false);
    expect(printsNotApplicableReason(map([{ id: 'F1', sources: [{ kind: 'record', questionId: 'Q-2', parts: ['reason'] }] }]), 'Q-1')).toBe(false);
  });

  it('a record_option source always prints it, and a question named by two fields prints whole in the first', () => {
    expect(printsNotApplicableReason(map([{ id: 'F1', sources: [{ kind: 'record_option', questionId: 'Q-1', option: 'A' }] }]), 'Q-1')).toBe(true);
    expect(printsNotApplicableReason(map([
      { id: 'F1', sources: [{ kind: 'record', questionId: 'Q-1', parts: ['evidence'] }] },
      { id: 'F2', sources: [{ kind: 'record', questionId: 'Q-1', parts: ['options'] }] },
    ]), 'Q-1')).toBe(true);
  });

  it('the four groups over the committed field maps: 10 with the data card, 17 with the model card, 4 with both, the rest the plan alone', () => {
    const data = raw('data_card');
    const model = raw('model_card');
    const bank = JSON.parse(readFileSync('data/content/5.2.0/questionBank.json', 'utf8')) as { stages: Record<string, { modules: Array<{ questions: Array<{ id: string; type: string }> }> }> };
    const ids = Object.values(bank.stages).flatMap((s) => s.modules.flatMap((m) => m.questions)).filter((q) => q.type !== 'gate').map((q) => q.id);
    const groups = ids.map((id) => notApplicablePrints(data, model, id));
    expect(groups.filter((g) => g === 'data_card')).toHaveLength(10);
    expect(groups.filter((g) => g === 'model_card')).toHaveLength(17);
    expect(groups.filter((g) => g === 'both')).toHaveLength(4);
    expect(groups.filter((g) => g === 'plan')).toHaveLength(ids.length - 31);
    // Two named cases: Q-PP-08 prints in both since MC-12 prints its status beside its evidence (the owner, 25 Dec 2026), and so does Q-PP-02.
    expect(notApplicablePrints(data, model, 'Q-PP-08')).toBe('both');
    expect(notApplicablePrints(data, model, 'Q-PP-02')).toBe('both');
  });
});
