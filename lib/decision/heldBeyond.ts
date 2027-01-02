import { isEarlier } from '@/lib/content/semver';
import type { LoadedQuestion } from '@/types/content';
import type { AnswerParts } from '@/types/record';

/** Server only: the form neither asks this nor words it, so neither is in the page's script. */

/**
 * Whether an answer holds a part that the running question cannot hold, so that putting another in its place would lose it. Only an
 * answer of a later version than the running one is protected: a part that a later version takes away never locks an older answer. A
 * part that the running version holds back is one it does not ask for. Erased texts no longer say which boxes they were in, so they
 * count only where the question asks for no text.
 */
export function heldBeyond(parts: AnswerParts | null, erased: boolean, givenUnder: string, now: { semver: string; question: Pick<LoadedQuestion, 'answerParts'> | undefined }): boolean {
  if (parts === null || !isEarlier(now.semver, givenUnder)) return false;
  const asked = now.question?.answerParts ?? [];
  return Object.entries(parts.codes).some(([id, code]) => !asked.some((p) => p.id === id && p.choices?.some((c) => c.code === code)))
    || Object.keys(parts.texts).some((id) => !asked.some((p) => p.id === id && p.type === 'text'))
    || (erased && !asked.some((p) => p.type === 'text'));
}

/** The server's refusals while earlier questions run than those an answer was given under (409 `parts_not_held`). The client shows them as sent. */
export const PARTS_NOT_HELD = Object.freeze({
  answer: (question: string) => `Not saved. The answer to "${question}" has parts that this version of the platform cannot save. The saved answer stays as it is. You can change it when the newer version is back.`,
  withdrawal: (question: string) => `Not withdrawn. The answer to "${question}" has parts that this version of the platform cannot save. The answer stays as it is. You can withdraw it when the newer version is back.`,
  stage: (questions: readonly string[]) => `Not sealed. ${questions.length === 1 ? 'An answer has' : 'Some answers have'} parts that this version of the platform cannot save: ${questions.map((q) => `"${q}"`).join('; ')}. Nothing is lost. You can seal this stage when the newer version is back.`,
});
