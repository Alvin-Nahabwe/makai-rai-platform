import type { LoadedContent } from '@/types/content';
import { STAGES, type Stage } from '@/types/record';

/**
 * Which assessment stages apply to a project at its development stage. The table is content's
 * (`LoadedContent.stageApplicability`); with content that has no table, every stage applies.
 * Pure: no I/O, no clock.
 */
/**
 * A project's stored development stage that the content's table does not hold:
 * a content or data fault, named, with the project when the caller gives it, so a support reference leads to the row.
 */
export class UnknownDevelopmentStageError extends Error {
  constructor(readonly developmentStage: string, readonly projectId: string | null) {
    super(`stagesThatApply: unknown development stage ${JSON.stringify(developmentStage)}${projectId === null ? '' : ` on project ${projectId}`}`);
    this.name = 'UnknownDevelopmentStageError';
  }
}

export function stagesThatApply(c: Pick<LoadedContent, 'stageApplicability'>, developmentStage: string | null, projectId: string | null = null): ReadonlySet<Stage> {
  const table = c.stageApplicability;
  if (table === null || developmentStage === null) return new Set(STAGES);
  if (!Object.hasOwn(table, developmentStage)) throw new UnknownDevelopmentStageError(developmentStage, projectId);
  const applies = table[developmentStage as keyof typeof table];
  return new Set(STAGES.filter((s) => applies.includes(s)));
}

/** The gate question the conditional questions name (FR-CNT-04): the personal data question. Null when the content has none. */
export function gateQuestionId(c: Pick<LoadedContent, 'questions'>): string | null {
  for (const q of c.questions.values()) if (q.condition !== undefined) return q.condition.questionId;
  return null;
}

/** The first stage after `after`, in STAGES order, that is in `applies`; null when none follows. */
export function nextStageThatApplies(applies: ReadonlySet<Stage>, after: Stage): Stage | null {
  return STAGES.slice(STAGES.indexOf(after) + 1).find((s) => applies.has(s)) ?? null;
}
