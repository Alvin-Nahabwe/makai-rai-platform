import type { ContentRef } from '@/types/api';
import type { DecisionVersionRow } from '@/types/record';
import type { TenantTx } from '@/lib/data/tenant';
import { contentRefById } from '@/lib/data/framework';
import { erasureDates } from '@/lib/data/views';
import { loadContent, questionApplies } from '@/lib/content/loader';
import { formUsesPersonalData } from '@/lib/data/personalData';
import { scopeThatCounts } from '@/lib/question/scopeThatCounts';
import { isEarlier } from '@/lib/content/semver';
import { heldBeyond, PARTS_NOT_HELD } from '@/lib/decision/heldBeyond';
import { storedParts } from '@/lib/decision/parts';
import { AppError } from '@/lib/http/errors';

type Answer = Pick<DecisionVersionRow, 'id' | 'questionId' | 'contentVersionId' | 'partCodes' | 'partTexts'>;

/**
 * The texts of the questions whose current answer the running questions cannot hold whole (`heldBeyond`). That happens only while an
 * earlier version of the questions runs than the one an answer was given under, so in ordinary use no row is read for it.
 */
async function lost(tx: TenantTx, answers: readonly Answer[], running: ContentRef): Promise<string[]> {
  const semvers = new Map<string, string>([[running.contentVersionId, running.semver]]);
  for (const id of new Set(answers.map((a) => a.contentVersionId))) if (!semvers.has(id)) semvers.set(id, (await contentRefById(tx, id)).semver);
  const semverOf = (a: Answer): string => semvers.get(a.contentVersionId) as string;
  const later = answers.filter((a) => a.partCodes !== null && isEarlier(running.semver, semverOf(a)));
  if (later.length === 0) return [];
  const erased = await erasureDates(tx, 'decision_versions', later.map((a) => a.id));
  const now = loadContent(running.semver);
  return later
    .filter((a) => heldBeyond(storedParts(a), erased.get(a.id)?.has('partTexts') === true, semverOf(a), { semver: now.semver, question: now.questions.get(a.questionId) }))
    .map((a) => (now.questions.get(a.questionId) ?? loadContent(semverOf(a)).questions.get(a.questionId))?.text ?? a.questionId);
}

/** Refuses a save or a withdrawal that would put an answer without those parts in the place of one that has them. */
export async function assertHeldWhole(tx: TenantTx, answer: Answer, running: ContentRef, write: 'answer' | 'withdrawal' = 'answer'): Promise<void> {
  const [question] = await lost(tx, [answer], running);
  if (question !== undefined) throw new AppError(409, 'parts_not_held', PARTS_NOT_HELD[write](question));
}

/** Refuses the seal of a stage with such an answer, and names each. A question that the scope answer switches off is sealed as that. */
export async function assertStageHeldWhole(tx: TenantTx, current: readonly (Answer & Pick<DecisionVersionRow, 'scopeAnswer'>)[], running: ContentRef, projectId: string): Promise<void> {
  const now = loadContent(running.semver);
  const gate = current.find((a) => now.questions.get(a.questionId)?.type === 'gate');
  const scope = scopeThatCounts(now, gate?.scopeAnswer ?? null, await formUsesPersonalData(tx, projectId));
  const questions = await lost(tx, current.filter((a) => questionApplies(now, a.questionId, scope)), running);
  if (questions.length > 0) throw new AppError(409, 'parts_not_held', PARTS_NOT_HELD.stage(questions));
}
