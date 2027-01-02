import type { ScopeAnswer } from '@/types/record';

/**
 * Step 0 R7: whether the project form's "Does the system use personal data?" and the answer to the personal data question
 * contradict each other. Only Yes against No, and No against Yes, do. "Not sure", and either side left open, say nothing
 * that the other side can contradict.
 *
 * `form` is null when the form has no answer. `gate` is null when the question has no answer, a withdrawn one included.
 * Each caller turns its own stored value into these before it calls. Nothing is stored from the result.
 */
export function personalDataMismatch(form: boolean | null, gate: ScopeAnswer | null): boolean {
  return (form === true && gate === 'no') || (form === false && gate === 'yes');
}
