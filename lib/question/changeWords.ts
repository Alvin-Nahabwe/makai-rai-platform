import { questionText } from '@/lib/question/changedSince';
import { answerLabel } from '@/lib/question/answerWords';
import { QUESTION_COPY } from '@/lib/question/copy';
import type { AnswerKey, ContentQuestion, QuestionText } from '@/types/content';
import type { StoredDecisionStatus } from '@/types/record';

const C = QUESTION_COPY.questionChanged;
type Texts = Pick<ContentQuestion, 'text' | 'answerLabels' | 'answerPrompts' | 'reasonPrompt'>;

/**
 * What the question page says of an answer of `status` whose question asks something else since (`changed`, from
 * `askedOtherwise`): what changed, what a person who can answer does about it, what a reader is told instead (`reader`, null
 * where the line says enough), and the words then and now. Today's question is the page's title, so of a changed question
 * only the earlier text is given. An answer's label or help is given both ways, because neither stands elsewhere for a
 * reader; a version that had none of its own gives no earlier line.
 */
export function changeWords(then: Texts, now: Texts, changed: readonly QuestionText[], status: StoredDecisionStatus | null): { line: string; check: string; reader: string | null; details: string[] } {
  const parts = changed.filter((name) => name !== 'text').map((name) => {
    const [field, answer] = name.split('.') as ['answerLabels' | 'answerPrompts', AnswerKey];
    return { name, field, answer, word: answerLabel({}, answer) };
  });
  // The team's own answer before another's.
  const about = changed.includes('text') ? undefined : parts.find((p) => p.answer === status) ?? parts[0];
  const other = about === undefined || about.answer === status ? null : { label: answerLabel(now, about.answer), word: about.word };
  return {
    line: about === undefined ? C.line : C.answerLine(about.word),
    check: other === null ? C.check : C.checkOther(other.label, other.word),
    reader: other === null ? null : C.readerOther(other.label, other.word),
    details: [
      ...(changed.includes('text') ? [C.text(then.text)] : []),
      ...parts.flatMap(({ name, field, answer, word }) => (then[field]?.[answer] === undefined
        ? [C[field].only(word, questionText(now, name))] : [C[field].then(word, questionText(then, name)), C.now(questionText(now, name))])),
    ],
  };
}
