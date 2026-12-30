import type { StageRow } from '@/lib/question/stageList';
import type { LoadedContent } from '@/types/content';
import { usesTypedFindings } from '@/lib/content/typedFindings';

export type ConfirmReason = 'result' | 'record' | 'letter';
export type ToConfirm = { questionId: string; text: string; why: ConfirmReason };

/**
 * The answers of a stage that the record does not back yet, in the order of its questions: "Yes" to an examination with no result,
 * "Yes" to a question that a rule stands behind with no record linked, and an exception that stands with no letter linked. None before
 * findings have types. `withoutLetter`: the questions with such an exception.
 */
export function toConfirmOf(content: LoadedContent, rows: readonly StageRow[], withoutLetter: ReadonlySet<string>): ToConfirm[] {
  if (!usesTypedFindings(content)) return [];
  return rows.flatMap((r) => {
    if (r.kind === 'none' || r.kind === 'not_applicable_by_gate') return [];
    const why = r.kind === 'done' && r.resultOpen === true ? 'result'
      : r.kind === 'done' && r.evidenceCount === 0 && content.questions.get(r.questionId)?.ruleBehind !== undefined ? 'record'
        : withoutLetter.has(r.questionId) ? 'letter' : null;
    return why === null ? [] : [{ questionId: r.questionId, text: r.text, why }];
  });
}
