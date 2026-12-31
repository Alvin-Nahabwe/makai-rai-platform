import type { ShellProjectStage } from '@/lib/shell/types';
import { STAGE_LIST_COPY } from '@/lib/question/list/copy';
import { QUESTION_COPY } from '@/lib/question/copy';

/**
 * The words of the rail's project block and of the narrow top bar's project context. Server only: the
 * block and the bar context are server components (components/layout/ShellProject.tsx), so none of these words reach a
 * browser bundle; lib/shell/copy.ts holds the words the client shell shows.
 *
 * The block carries no stage sentence: the project page's own ("The stages can be done in any order.") stays on that
 * page, so the three stage lines fit a laptop's first view. The stage names are
 * the stage list's; "All questions" is the question page's link. The state lines give counts in words, no percentage,
 * no total across stages.
 */
export const SHELL_PROJECT_COPY = Object.freeze({
  stageTitle: STAGE_LIST_COPY.stageTitle,
  allQuestions: QUESTION_COPY.nav.allQuestions,
  youAreHere: 'You are here',
  notStarted: 'No decisions',
  separator: ' · ',
});

/** "1 question", "22 questions". */
export function questionCount(n: number): string {
  return n === 1 ? '1 question' : `${n} questions`;
}

/** "3 with no decision". */
export function noDecisionYet(n: number): string {
  return `${n} with no decision`;
}

/** Whether anything was decided in the stage. The questions that nobody has to answer hold no decision either. */
export const stageStarted = (s: ShellProjectStage): boolean => s.noDecision + (s.noUse ?? 0) < s.questions;

/**
 * The one line of state under a stage's name: "You are here · 22 questions" for the stage in the address; otherwise
 * "No decisions" while the stage is not started, else "22 questions · 3 with no decision", or "22 questions" when
 * none is left without one.
 */
export function stageStateLine(s: ShellProjectStage, current: boolean): string {
  const { separator } = SHELL_PROJECT_COPY;
  if (current) return `${SHELL_PROJECT_COPY.youAreHere}${separator}${questionCount(s.questions)}`;
  if (!stageStarted(s)) return SHELL_PROJECT_COPY.notStarted;
  return s.noDecision > 0 ? `${questionCount(s.questions)}${separator}${noDecisionYet(s.noDecision)}` : questionCount(s.questions);
}
