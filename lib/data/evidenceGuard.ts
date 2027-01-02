import { ValidationFailed } from '../http/errors';
import { DECISION_FIELDS_COPY } from '../findings/decisionCopy';
import type { TenantTx } from './tenant';

/**
 * FR-EVD-01, FR-EVD-04: evidence attached to a decision or mitigation version must be evidence
 * of the same project. Refuses, on the field `evidenceIds`, unless every id is an evidence row
 * of `projectId` in the transaction's organisation (RLS hides other organisations' rows, so
 * their ids fail the same way). An empty list attaches nothing and passes.
 */
export async function assertEvidenceAttachable(tx: TenantTx, projectId: string, evidenceIds: readonly string[]): Promise<void> {
  const wanted = [...new Set(evidenceIds)];
  if (wanted.length === 0) return;
  const found = await tx.evidence.count({ where: { projectId, id: { in: wanted } } });
  if (found !== wanted.length) {
    throw new ValidationFailed([{ field: 'evidenceIds', message: 'One or more of the attached files or links are not part of this project. Remove them and save again.' }]);
  }
}

/** The same for a row that links one record or none: the refusal names `field`. */
export async function assertEvidenceLinkable(tx: TenantTx, projectId: string, evidenceId: string | null, field = 'evidenceId'): Promise<void> {
  if (evidenceId === null) return;
  try { await assertEvidenceAttachable(tx, projectId, [evidenceId]); } catch (e) {
    if (e instanceof ValidationFailed) throw new ValidationFailed([{ field, message: DECISION_FIELDS_COPY.evidenceId }]);
    throw e;
  }
}
