import type { FieldMap } from '@/types/documents';

/**
 * Where a question's Not applicable reason prints, besides the working report and the mitigation plan, which print every Not
 * applicable answer (mitigation_plan.json MP-08, lib/documents/workingReport.ts). Step A (owner, 27 Nov 2026, "Four versions by
 * question"): the form's print line is picked from this, by the document code's own rule, never from the question content.
 */
export type NotApplicablePrints = 'plan' | 'data_card' | 'model_card' | 'both';

/**
 * Whether one document prints a question's Not applicable reason, by lib/documents/resolve.ts: a `record` source whose parts hold
 * `reason` or `status` prints the Not applicable line (`extract`, :315-317); a `record_option` source always does (:855); a
 * question named by more than one field prints whole, every part, in the first of them (`resolveFields`, :903, ALL_PARTS).
 */
export function printsNotApplicableReason(map: Pick<FieldMap, 'fields'>, questionId: string): boolean {
  const own = map.fields.map((e) => e.sources.filter((s) => (s.kind === 'record' || s.kind === 'record_option') && s.questionId === questionId));
  if (own.filter((sources) => sources.length > 0).length > 1) return true;
  return own.flat().some((s) => s.kind === 'record_option' || (s.kind === 'record' && (s.parts.includes('reason') || s.parts.includes('status'))));
}

/** The group a question's print line comes from, given the data card's and the model card's field maps. */
export function notApplicablePrints(dataCard: Pick<FieldMap, 'fields'>, modelCard: Pick<FieldMap, 'fields'>, questionId: string): NotApplicablePrints {
  const data = printsNotApplicableReason(dataCard, questionId);
  const model = printsNotApplicableReason(modelCard, questionId);
  return data && model ? 'both' : data ? 'data_card' : model ? 'model_card' : 'plan';
}
