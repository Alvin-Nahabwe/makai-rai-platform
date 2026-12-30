import { runningContent } from '@/lib/content/loader';
import { usesTypedFindings } from '@/lib/content/typedFindings';
import { ACTION_REFUSALS } from '@/lib/findings/action/copy';
import { AppError } from '@/lib/http/errors';

/**
 * Refuses what only questions with typed findings offer: whom a mitigation waits for, a second person's confirmation, a report from
 * outside, a decision about an open item, a question or a whole finding. Under earlier questions no page asks for them, and a seal of that time has no place for them and would leave them out in silence.
 */
export function assertTypedFindings(): void {
  if (!usesTypedFindings(runningContent())) throw new AppError(409, 'not_offered', ACTION_REFUSALS.notOffered);
}
