import { questionApplies, questionsInStage } from '@/lib/content/loader';
import { usesTypedFindings } from '@/lib/content/typedFindings';
import { duePassed } from '@/lib/findings/itemState';
import type { LoadedContent, LoadedQuestion } from '@/types/content';
import type { DevelopmentStage } from '@prisma/client';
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
  return unanswered(content, stage, decisions, gateAnswer).filter((q) => q.tier === 'must-have').map(entry);
}

type Current = ReadonlyMap<string, { status: StoredDecisionStatus | null }>;
const entry = (q: LoadedQuestion): UnansweredMustHave => ({ questionId: q.id, number: q.id, text: q.text });

function unanswered(content: LoadedContent, stage: Stage, decisions: Current, gateAnswer: ScopeAnswer | null, noUse?: ReadonlySet<string>): LoadedQuestion[] {
  return questionsInStage(content, stage).filter((q) => questionApplies(content, q.id, gateAnswer)).filter((q) => {
    const current = decisions.get(q.id);
    if (current === undefined && noUse?.has(q.id) === true) return false;
    return current === undefined || current.status === null || current.status === 'withdrawn';
  });
}

/** What the project's form says of where the project stands, and whether that puts the stage within its reach. */
export type StageFacts = { applies: boolean; developmentStage: DevelopmentStage | null; dataCollectionStarted: boolean | null };

/**
 * The questions of a stage with no answer that should have one by now. A question with a due point is one once that point has passed,
 * also in a stage that the project has not reached; a must-have question without one is one as soon as its stage applies. `others` holds
 * those that are no must-haves, and is absent under content whose questions have no due points: there the list is `unansweredMustHaves`.
 * `noUse`: the questions that nobody has to answer because nobody uses the system.
 */
export function unansweredDue(
  content: LoadedContent, stage: Stage, decisions: Current, gateAnswer: ScopeAnswer | null, facts: StageFacts, noUse?: ReadonlySet<string>,
): { mustHaves: UnansweredMustHave[]; others?: UnansweredMustHave[] } {
  if (!usesTypedFindings(content)) return { mustHaves: facts.applies ? unansweredMustHaves(content, stage, decisions, gateAnswer) : [] };
  const due = unanswered(content, stage, decisions, gateAnswer, noUse).filter((q) => q.type !== 'gate').filter((q) => (q.due === undefined
    ? facts.applies && q.tier === 'must-have'
    : duePassed(q.due, { stage: facts.developmentStage, dataCollectionStarted: facts.dataCollectionStarted })));
  return { mustHaves: due.filter((q) => q.tier === 'must-have').map(entry), others: due.filter((q) => q.tier !== 'must-have').map(entry) };
}
