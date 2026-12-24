import { questionApplies, questionsInStage } from '@/lib/content/loader';
import type { LoadedContent } from '@/types/content';
import type { ScopeAnswer, Stage, StoredDecisionStatus } from '@/types/record';

/** `number` is the question's code (Q-PP-01), the label the stage list, the report and its PDF print for a question. */
export type UnansweredMustHave = { questionId: string; number: string; text: string };

/**
 * The must-have questions of a stage that apply and have no answer: no current version, or a withdrawn one. In the content's
 * question order. `decisions` is the stage's current versions by question id; `gateAnswer` is the personal data question's
 * current answer, null while it has none or it was withdrawn. What counts as unanswered is what `openQuestionIds`
 * (lib/data/projects.ts) counts as no decision; `__tests__/unit/unanswered-must-haves.test.ts` holds the two together.
 */
export function unansweredMustHaves(
  content: LoadedContent, stage: Stage, decisions: ReadonlyMap<string, { status: StoredDecisionStatus | null }>, gateAnswer: ScopeAnswer | null,
): UnansweredMustHave[] {
  return questionsInStage(content, stage)
    .filter((q) => q.tier === 'must-have' && questionApplies(content, q.id, gateAnswer))
    .filter((q) => {
      const current = decisions.get(q.id);
      return current === undefined || current.status === null || current.status === 'withdrawn';
    })
    .map((q) => ({ questionId: q.id, number: q.id, text: q.text }));
}
