import { runningContent } from '@/lib/content/loader';
import type { TenantTx } from '@/lib/data/tenant';
import { nobodyUses, notAskedForUse, questionsNeedingUse, wasInUse, type UseFacts } from '@/lib/question/needsUse';

const NONE: ReadonlySet<string> = new Set();

/** What each project said on use, from the statements that a seal holds as well. */
async function statedBy(tx: TenantTx, projectIds: readonly string[]): Promise<Map<string, UseFacts>> {
  const rows = await tx.projectFact.findMany({
    where: { projectId: { in: [...projectIds] }, fact: { in: ['development_stage', 'use_of_system'] } },
    select: { projectId: true, fact: true, value: true, byId: true }, orderBy: [{ projectId: 'asc' }, { number: 'asc' }],
  });
  return new Map([...Map.groupBy(rows, (r) => r.projectId)].map(([id, own]) => [id, {
    use: own.filter((r) => r.fact === 'use_of_system').at(-1)?.value ?? null,
    stages: own.filter((r) => r.fact === 'development_stage').map((r) => ({ value: r.value, by: r.byId })),
  }]));
}

/** What the project's form needs to ask whether anybody uses the system (`everInUse`: it was in use before, which counts for good); undefined where no question depends on it. `projectId`: null for a new project. */
export async function formOnUse(tx: TenantTx, projectId: string | null): Promise<{ everInUse: boolean } | undefined> {
  if (questionsNeedingUse(runningContent()).length === 0) return undefined;
  return { everInUse: projectId !== null && wasInUse((await statedBy(tx, [projectId])).get(projectId)?.stages ?? []) };
}

/**
 * By project, the questions of the running content that nobody has to answer because nobody uses the system (`notAskedForUse`). Recorded on a
 * question is an answer, one that was withdrawn too, a decision about it, and a finding that names it. A seal reads the same from its own
 * lists (`recordedIn`). `needing`: other questions, for a comparison with a seal. Every read that counts or lists questions without an answer calls it in the transaction in which it reads the answers.
 */
export async function questionsNotAsked(
  tx: TenantTx, projectIds: readonly string[], needing: readonly string[] = questionsNeedingUse(runningContent()),
): Promise<ReadonlyMap<string, ReadonlySet<string>>> {
  if (needing.length === 0 || projectIds.length === 0) return new Map();
  const facts = new Map([...await statedBy(tx, projectIds)].filter(([, f]) => nobodyUses(f)));
  if (facts.size === 0) return new Map();
  const ids = [...facts.keys()];
  const rows = await tx.$queryRaw<Array<{ projectId: string; questionId: string }>>`
    SELECT DISTINCT "projectId", "questionId" FROM (
      SELECT "projectId", "questionId" FROM "decision_versions" WHERE "projectId" = ANY (${ids}::text[]) AND "questionId" = ANY (${needing}::text[])
      UNION ALL SELECT "projectId", "questionId" FROM "item_decisions" WHERE "projectId" = ANY (${ids}::text[]) AND "questionId" = ANY (${needing}::text[])
      UNION ALL SELECT "projectId", "questionId" FROM "findings" WHERE "projectId" = ANY (${ids}::text[]) AND "questionId" = ANY (${needing}::text[])
      UNION ALL SELECT "projectId", "questionId" FROM "finding_lines" WHERE "projectId" = ANY (${ids}::text[]) AND "questionId" = ANY (${needing}::text[])
    ) r`;
  const recorded = Map.groupBy(rows, (r) => r.projectId);
  return new Map([...facts].map(([id, f]) => { const own = new Set((recorded.get(id) ?? []).map((r) => r.questionId)); return [id, notAskedForUse(needing, f, (q) => own.has(q))]; }));
}

/** The same for one project. */
export const notAskedIn = async (tx: TenantTx, projectId: string): Promise<ReadonlySet<string>> => (await questionsNotAsked(tx, [projectId])).get(projectId) ?? NONE;
