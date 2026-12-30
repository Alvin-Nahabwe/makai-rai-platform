import type { TenantTx } from '@/lib/data/tenant';

/** What the project's form says about personal data; null where it says nothing. */
export async function formUsesPersonalData(tx: TenantTx, projectId: string): Promise<boolean | null> {
  return (await tx.projectMetadata.findFirst({ where: { projectId }, select: { processesPersonalData: true } }))?.processesPersonalData ?? null;
}
