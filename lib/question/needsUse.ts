import type { LoadedContent } from '@/types/content';
import type { Stage } from '@/types/record';

/** What the project's form can say on use. Only `nobody` has an effect. */
export const USE_VALUES = ['yes', 'nobody', 'undecided'] as const;
export type UseValue = (typeof USE_VALUES)[number];

/** What a project said about its use, and every development stage it has stated, in the order of their numbers. `by` is null where nobody is known to have said it. */
export interface UseFacts { use: string | null; stages: ReadonlyArray<{ value: string | null; by: string | null }> }

/** What the project's form is told about the statement (`formOnUse`, lib/data/needsUse.ts). */
export interface FormOnUse { everInUse: boolean; notYet?: ReadonlyArray<{ id: string; stage: Stage; text: string }> }

/**
 * Whether the project has said at any time that the system was in use. That is for good: a system that is retired was used, whatever the form
 * says next. A project whose first known stage is "Retired" and that nobody stated had it before stages were kept, so it counts as used.
 */
export const wasInUse = (stages: UseFacts['stages']): boolean => stages.some((s) => s.value === 'deployed') || (stages[0]?.value === 'retired' && stages[0].by === null);

/** Whether the project's word that nobody has used the system and nobody will counts. */
export const nobodyUses = (f: UseFacts): boolean => f.use === 'nobody' && !wasInUse(f.stages);

/** The questions that need somebody who uses the system. */
export const questionsNeedingUse = (content: LoadedContent): string[] => [...content.questions.values()].flatMap((q) => (q.needsUse === true ? [q.id] : []));

/**
 * The questions that nobody has to answer because nobody uses the system. A question on which anything was ever recorded is never among them,
 * so the statement closes no finding and takes away nothing that a person wrote. The page of such a question still takes an answer.
 */
export function notAskedForUse(needing: readonly string[], facts: UseFacts, recorded: (questionId: string) => boolean): ReadonlySet<string> {
  return new Set(nobodyUses(facts) ? needing.filter((id) => !recorded(id)) : []);
}
