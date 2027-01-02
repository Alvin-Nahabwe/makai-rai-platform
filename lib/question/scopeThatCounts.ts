import { usesTypedFindings } from '@/lib/content/typedFindings';
import type { LoadedContent } from '@/types/content';
import type { ScopeAnswer } from '@/types/record';

/**
 * The answer to the personal data question as `questionApplies` is to read it (FR-CNT-04): a "No" that the project's form contradicts
 * switches nothing off, because the stricter of the two statements governs until one is corrected. An empty form contradicts nothing.
 * Before findings had types the answer alone counted. For deciding only: a page that shows the answer shows the recorded one.
 * `answer` is null with no answer and after a withdrawal. `formSaysYes` is the form's own value. A save and a seal read it with the answer; two pages read it beside
 * the answer, so a form that is saved in between shows on the next visit.
 */
export function scopeThatCounts(content: LoadedContent, answer: ScopeAnswer | null, formSaysYes: boolean | null): ScopeAnswer | null {
  return answer === 'no' && formSaysYes === true && usesTypedFindings(content) ? null : answer;
}
