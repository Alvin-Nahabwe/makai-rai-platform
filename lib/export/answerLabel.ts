import { answerLabel, type AnswerNames } from '@/lib/question/answerWords';
import { ANSWER_KEYS, type AnswerKey } from '@/types/content';

/**
 * The team export's `answerLabel` for one decision version: the answer in
 * its question's own words, read from the content version the answer was saved under, so a 5.1.0 answer keeps 5.1.0's words
 * after 5.2.0 runs. `null` for a version that holds no answer: a withdrawal, or the gate, whose `status` is null and whose answer
 * is the scope answer. `waived`: a body waived what the question asks, stored as "Not yet", with a label of its own. A status that is not an answer key, or a question its own version lacks, is a fault and is named.
 */
export function exportAnswerLabel(status: string | null, question: AnswerNames | undefined, waived: boolean = false): string | null {
  if (status === null || status === 'withdrawn') return null;
  if (!(ANSWER_KEYS as readonly string[]).includes(status)) throw new Error(`export: status ${JSON.stringify(status)} is not an answer`);
  if (question === undefined) throw new Error('export: the question is not in the content version its answer was saved under');
  return answerLabel(question, status as AnswerKey, waived);
}
