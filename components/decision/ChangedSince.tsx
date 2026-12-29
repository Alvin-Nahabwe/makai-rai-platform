import type { ReactElement } from 'react';
import { Callout } from '@/components/ui/Callout';
import { DECISION_FORM_COPY } from '@/lib/decision/form/copy';
import type { DecisionDraft } from '@/lib/question/draft';
import '@/components/question/workspaceStyles';

const C = DECISION_FORM_COPY;

/**
 * What changed about the question since the answer in the form was written: `outdated` is the sentence for a changed question, then
 * what the question can no longer hold. A choice that is gone is left out once another is made for its part.
 */
export function ChangedSince({ value: { sinceTyped: since, parts }, outdated }: { value: Pick<DecisionDraft, 'sinceTyped' | 'parts'>; outdated: string }): ReactElement | null {
  if (since === undefined) return null;
  const chosen: Readonly<Record<string, string | undefined>> = parts?.codes ?? {};
  // Several choices whose words the page does not have give the same sentence, which is said once.
  const lostParts = [...new Set((since.lostParts ?? []).filter((l) => l.asked !== true || chosen[l.id] === undefined).map(C.lostPart))];
  if (!since.outdated && since.lost.length === 0 && lostParts.length === 0) return null;
  return (
    <div data-changed-under>
      <Callout kind="caution">
        {since.outdated ? <p>{outdated}</p> : null}
        {since.lost.length > 0 ? <p>{C.lostTicks(since.lost)}</p> : null}
        {lostParts.map((line) => <p key={line} className="answer-parts__lost">{line}</p>)}
      </Callout>
    </div>
  );
}
