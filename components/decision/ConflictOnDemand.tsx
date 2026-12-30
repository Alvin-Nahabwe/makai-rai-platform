'use client';

import { useEffect, useRef, useState, type ReactElement } from 'react';
import type { ConflictViewProps } from '@/components/decision/ConflictView';
import { Button } from '@/components/ui/Button';
import { reportClientError } from '@/lib/client/reportClientError';
import { formerMemberName } from '@/lib/decision/copy';
import { DECISION_FORM_COPY } from '@/lib/decision/form/copy';
import { formatTime } from '@/lib/format/dates';
import '@/components/question/workspaceStyles';

type View = (p: ConflictViewProps) => ReactElement;
const C = DECISION_FORM_COPY.conflict;

/** How long the view's code may take before the person is given a way on without it. */
export const CONFLICT_LOAD_MS = 10_000;

const loadView = (): Promise<{ ConflictView: View }> => import('@/components/decision/ConflictView');

/**
 * The conflict view, whose code is fetched when a conflict arises: most visits to a question have none, and the page is close to
 * its first-load limit. The form is hidden while a conflict stands, so when the code fails or does not come in time the person
 * reads what happened and can go back to their own version. What was said then stays: the view does not take its place later,
 * under the person's hands.
 */
export function ConflictOnDemand({ load = loadView, ...p }: ConflictViewProps & { load?: () => Promise<{ ConflictView: View }> }): ReactElement {
  const [view, setView] = useState<{ View: View } | 'not_shown' | null>(null);
  const heading = useRef<HTMLHeadingElement | null>(null);
  useEffect(() => {
    let over = false;
    const give = (error: unknown) => { if (over) return; over = true; reportClientError({ kind: 'error', error }); setView('not_shown'); };
    const late = setTimeout(() => give(new Error('the conflict view did not load in time')), CONFLICT_LOAD_MS);
    load().then((m) => { if (over) return; over = true; setView({ View: m.ConflictView }); }, give).finally(() => clearTimeout(late));
    return () => { over = true; clearTimeout(late); };
    // Once for each conflict: the form mounts this when one opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // The view focuses its own heading as it opens; the words in its place do the same.
  useEffect(() => { if (view === 'not_shown') heading.current?.focus(); }, [view]);
  if (view === null) return <p role="status" className="conflict-view">{C.loading}</p>;
  if (view !== 'not_shown') return <view.View {...p} />;
  const who = p.current.enteredBy;
  return (
    <section className="conflict-view" data-region="conflict" aria-labelledby="decision-conflict-heading">
      <h3 id="decision-conflict-heading" tabIndex={-1} ref={heading}>{C.heading}</h3>
      <p>{C.notShown(who.userId === p.viewerId ? null : who.formerMember ? formerMemberName(who.name) : who.name, formatTime(p.current.receivedAt))}</p>
      <div className="conflict-view__actions"><Button variant="primary" onClick={p.onEditMine}>{C.editMine}</Button></div>
    </section>
  );
}
