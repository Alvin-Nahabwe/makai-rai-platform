import type { ReactElement, ReactNode } from 'react';
import { DecisionPanel, EndedSentence } from '@/components/findings/DecisionPanel';
import { Callout } from '@/components/ui/Callout';
import { ListLink } from '@/components/ui/ListLink';
import type { QuestionStanding } from '@/lib/data/questionItems';
import { byMistake, standingWords } from '@/lib/findings/itemWords';
import { formatDay } from '@/lib/format/dates';
import { PROJECT_COPY } from '@/lib/project/copy';
import { BESIDE_COPY as C } from '@/lib/question/beside/copy';
import { SCOPE_COPY } from '@/lib/question/scope/copy';
import type { ItemDecisionView } from '@/types/api';
import '@/components/question/workspaceStyles';

/** What stands beside an answer (FR-FND-05), drawn on the server for every reader of the page: a person who may answer and one who only reads see the same. */

/** The decision about the question's open finding: the one that holds, the one that covers a part, or the last one and how it ended. */
export function StandingBeside({ orgSlug, projectId, s }: { orgSlug: string; projectId: string; s: QuestionStanding }): ReactElement {
  const shown = s.decision ?? s.beside;
  return (
    <section data-region="beside" aria-labelledby="s12-beside" className="beside-answer">
      <h2 id="s12-beside">{C.heading}</h2>
      {shown === null ? null : (
        <>
          <p>{`${standingWords({ id: s.findingId, state: s.state, partly: s.beside !== null, until: shown.lastDay, due: s.due, mistake: byMistake(shown) })}.`}</p>
          <DecisionPanel d={shown} orgSlug={orgSlug} />
        </>
      )}
      {s.ended === null ? null : <EndedSentence e={s.ended} />}
      {/* It counts again once a stage is given, so it is shown whole. The finding's page keeps those that are over. */}
      {s.ended?.how === 'no_stage' ? <DecisionPanel d={s.ended.decision} orgSlug={orgSlug} /> : null}
      <p><ListLink href={`/orgs/${orgSlug}/projects/${projectId}/findings/${s.findingId}`}>{C.finding}</ListLink></p>
    </section>
  );
}

/** The project form says that the system is in use, under an answer that it will not be used beyond the study. Only who may answer is told what to do. */
export function InUseBeside({ canWrite }: { canWrite: boolean }): ReactElement {
  return <p className="beside-answer" data-in-use>{canWrite ? `${C.systemInUse} ${C.sayInReason}` : C.systemInUse}</p>;
}

/** Above a question that needs a user, where nobody uses the system. The form below still takes an answer. */
export function NotNeeded({ canWrite, projectHref }: { canWrite: boolean; projectHref: string }): ReactElement {
  return (
    <div className="not-needed" data-not-needed>
      <Callout kind="note"><p>{SCOPE_COPY.notNeeded(canWrite)} <ListLink href={projectHref}>{PROJECT_COPY.personalDataDiffers.seeProjectPage}</ListLink></p></Callout>
    </div>
  );
}

/**
 * The record that nobody can answer the question any more, with the button of a person who may record, change or end it. The button keeps its
 * place when a record arrives or ends, so that the line that says what was saved, and a form that is open, outlive the refresh.
 */
export function LimitBeside({ orgSlug, d, children }: { orgSlug: string; d: ItemDecisionView | null; children?: ReactNode }): ReactElement {
  return (
    <section data-region="limit" aria-labelledby={d === null ? undefined : 's12-limit'} className="beside-answer">
      {d === null ? null : <><h2 id="s12-limit">{C.limitHeading}</h2><p>{C.limit(formatDay(d.receivedAt))}</p><DecisionPanel d={d} orgSlug={orgSlug} /></>}
      {children}
    </section>
  );
}
