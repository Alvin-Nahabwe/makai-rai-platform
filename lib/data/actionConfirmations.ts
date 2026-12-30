import { AppError, ConflictError } from '@/lib/http/errors';
import { assertTypedFindings } from '@/lib/data/typedOnly';
import { NotFoundError, assertCan, type OrgContext, type TenantTx } from '@/lib/data/tenant';
import { idempotentWrite } from '@/lib/data/idempotency';
import { assertEvidenceLinkable } from '@/lib/data/evidenceGuard';
import { MITIGATION_SELECT, lockFinding } from '@/lib/data/findingRecords';
import { mitigationViews } from '@/lib/data/findings';
import { assertProjectWritable } from '@/lib/data/projectGuard';
import { ACTION_REFUSALS } from '@/lib/findings/action/copy';
import { parseConfirmAction } from '@/lib/findings/validate';
import { logSecurityEvent } from '@/lib/security-logger';
import type { ConfirmActionRequest, MitigationVersionView } from '@/types/api';
import type { Actor, WriteOutcome } from '@/types/record';

async function viewOfVersion(tx: TenantTx, versionId: string): Promise<MitigationVersionView> {
  return (await mitigationViews(tx, [await tx.mitigationVersion.findUniqueOrThrow({ where: { id: versionId }, select: MITIGATION_SELECT })]))[0];
}

/**
 * A second person says that a mitigation was done (FR-FND-04). It is a row of its own about one version, and changes no state: it can be
 * given whether the finding is open or over. In one transaction: the project is writable; the finding lock, which every writer of a version
 * takes; a mitigation of this finding and project (else 404); the version is the current one (else 409 `base_version_moved` with it), is
 * done and is work, not the record of an answer that closed an old finding (else 409 `action_not_done`); the person never owned the
 * mitigation and did not mark it done (else 409 `own_action`; the database refuses it too); nobody has confirmed this version yet (else 409
 * `already_confirmed`); the record, if any, is of this project.
 */
export async function confirmAction(
  ctx: OrgContext, actor: Actor, a: ConfirmActionRequest & { projectId: string; findingId: string; mitigationId: string }, digest: string,
): Promise<WriteOutcome<MitigationVersionView>> {
  assertCan(ctx, 'mitigation:confirm');
  const req = parseConfirmAction(a);
  const outcome = await idempotentWrite<MitigationVersionView>(ctx, {
    table: 'action_confirmations', requestId: req.requestId, digest, actorUserId: actor.userId,
    replay: async (tx, id) => viewOfVersion(tx, (await tx.actionConfirmation.findUniqueOrThrow({ where: { id }, select: { versionId: true } })).versionId),
    write: async (tx) => {
      await assertProjectWritable(tx, a.projectId);
      assertTypedFindings();
      await lockFinding(tx, a.findingId);
      const versions = await tx.mitigationVersion.findMany({
        where: { mitigationId: a.mitigationId, findingId: a.findingId, finding: { projectId: a.projectId } },
        select: { id: true, versionNumber: true, status: true, kind: true, ownerUserId: true, enteredById: true, confirmations: { select: { id: true } } },
        orderBy: { versionNumber: 'asc' },
      });
      const current = versions.at(-1);
      if (current === undefined) throw new NotFoundError();
      if (current.versionNumber !== req.versionNumber) throw new ConflictError('base_version_moved', await viewOfVersion(tx, current.id));
      if (current.status !== 'done' || current.kind !== 'action') throw new AppError(409, 'action_not_done', ACTION_REFUSALS.notDone);
      if (versions.some((v) => v.ownerUserId === actor.userId || (v.status === 'done' && v.enteredById === actor.userId))) throw new AppError(409, 'own_action', ACTION_REFUSALS.own);
      if (current.confirmations.length > 0) throw new AppError(409, 'already_confirmed', ACTION_REFUSALS.already);
      await assertEvidenceLinkable(tx, a.projectId, req.evidenceId);
      await tx.actionConfirmation.create({ data: {
        orgId: ctx.orgId, versionId: current.id, evidenceId: req.evidenceId, confirmedById: actor.userId, confirmedByRole: actor.role, requestId: req.requestId, requestDigest: digest,
      } });
      return viewOfVersion(tx, current.id);
    },
  });
  if (!outcome.replayed) {
    logSecurityEvent('ACTION_CONFIRMED', 'info', { userId: actor.userId, details: { orgId: ctx.orgId, projectId: a.projectId, findingId: a.findingId, mitigationVersionId: outcome.value.id } });
  }
  return outcome;
}
