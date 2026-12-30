import type { ReactElement } from 'react';
import { Callout } from '@/components/ui/Callout';
import { DECISION_FORM_COPY } from '@/lib/decision/form/copy';
import { partText } from '@/lib/decision/groupWords';
import type { DecisionDraft } from '@/lib/question/draft';
import '@/components/question/workspaceStyles';

const C = DECISION_FORM_COPY;

/**
 * What changed about the question since the answer in the form was written: `outdated` is the sentence for a changed question, then
 * what the question can no longer hold. A lost choice is said only for an answer that has parts; a lost text always, to be copied.
 */
export function ChangedSince({ value: { sinceTyped: since, status }, outdated }: { value: Pick<DecisionDraft, 'sinceTyped' | 'status'>; outdated: string }): ReactElement | null {
  if (since === undefined) return null;
  const hasParts = status === 'done' || status === 'partly';
  // Several choices whose words the page does not have give the same sentence, which is said once.
  const lostParts = [...new Set((since.lostParts ?? []).filter((l) => l.text !== undefined || hasParts).map((l) => C.lostPart(l.text === undefined ? l : { ...l, text: partText(l.id, l.text) })))];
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
