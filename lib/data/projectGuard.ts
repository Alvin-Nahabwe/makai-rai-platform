import { ConflictError } from '../http/errors';
import { NotFoundError, type TenantTx } from './tenant';

/**
 * FR-PRJ-03: an archived project is read-only. Every write service calls this first, inside its
 * own transaction. The read takes the project row FOR SHARE,
 * so `archiveProject`'s UPDATE of the row waits for writes already in flight, and a write that
 * starts after the archive commits sees `archivedAt`. RLS scopes the read to the transaction's
 * organisation, so another organisation's project is "not found".
 */
export async function assertProjectWritable(tx: TenantTx, projectId: string): Promise<void> {
  const rows = await tx.$queryRaw<{ archivedAt: Date | null }[]>`
    SELECT "archivedAt" FROM "projects" WHERE "id" = ${projectId} FOR SHARE`;
  assertOpen(rows);
}

/**
 * `assertProjectWritable`, holding the project row alone (`FOR UPDATE`, as the archive does) to the end of the transaction:
 * it waits for every write already in flight, and a write that starts after it waits for this one to commit. For a write
 * that changes what other writes check: the save of the personal data question (`saveDecision`) and of the project's form. Called instead of
 * `assertProjectWritable` and as the transaction's first lock: taking the row shared and then alone would let two such
 * writes wait for each other. The row is not changed, so a REPEATABLE READ reader that locks it later does not fail (40001).
 */
export async function assertProjectWritableAlone(tx: TenantTx, projectId: string): Promise<void> {
  const rows = await tx.$queryRaw<{ archivedAt: Date | null }[]>`
    SELECT "archivedAt" FROM "projects" WHERE "id" = ${projectId} FOR UPDATE`;
  assertOpen(rows);
}

function assertOpen(rows: ReadonlyArray<{ archivedAt: Date | null }>): void {
  if (rows.length === 0) throw new NotFoundError();
  if (rows[0].archivedAt !== null) throw new ConflictError('project_archived');
}
