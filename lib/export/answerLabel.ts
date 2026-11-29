import { answerLabel } from '@/lib/question/answerWords';
import { ANSWER_KEYS, type AnswerKey, type ContentQuestion } from '@/types/content';

/**
 * The team export's `answerLabel` for one decision version (design §7.2; owner, 25 Nov 2026: "Follow the design"): the answer in
 * its question's own words, read from the content version the answer was saved under, so a 5.1.0 answer keeps 5.1.0's words
 * after 5.2.0 runs. `null` for a version that holds no answer: a withdrawal, or the gate, whose `status` is null and whose answer
 * is the scope answer. A status that is not an answer key, or a question its own version lacks, is a fault and is named.
 */
export function exportAnswerLabel(status: string | null, question: Pick<ContentQuestion, 'answerLabels'> | undefined): string | null {
  if (status === null || status === 'withdrawn') return null;
  if (!(ANSWER_KEYS as readonly string[]).includes(status)) throw new Error(`export: status ${JSON.stringify(status)} is not an answer`);
  if (question === undefined) throw new Error('export: the question is not in the content version its answer was saved under');
  return answerLabel(question, status as AnswerKey);
}
