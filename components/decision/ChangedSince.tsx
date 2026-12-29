import type { ReactElement } from 'react';
import { Callout } from '@/components/ui/Callout';
import { DECISION_FORM_COPY } from '@/lib/decision/form/copy';
import type { DecisionDraft } from '@/lib/question/draft';
import '@/components/question/workspaceStyles';

const C = DECISION_FORM_COPY;

/** What changed about the question since the answer in the form was written: `outdated` is the sentence for a changed question, then what the question can no longer hold. */
export function ChangedSince({ since, outdated }: { since: DecisionDraft['sinceTyped']; outdated: string }): ReactElement | null {
  if (since === undefined) return null;
  return (
    <div data-changed-under>
      <Callout kind="caution">
        {since.outdated ? <p>{outdated}</p> : null}
        {since.lost.length > 0 ? <p>{C.lostTicks(since.lost)}</p> : null}
        {since.lostParts?.map((l) => <p key={`${l.part} ${l.choice} ${l.text}`} className="answer-parts__lost">{C.lostPart(l)}</p>)}
      </Callout>
    </div>
  );
}
