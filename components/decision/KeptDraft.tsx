'use client';

import { useEffect, useState, type ReactNode } from 'react';
import type { KeptDraftProps } from '@/components/decision/KeptDraftPanel';
import { onDraftsChanged } from '@/lib/client/draftEvents';
import { openDraftStore } from '@/lib/client/drafts';
import { heldStorage } from '@/lib/client/heldStorage';
import { reportClientError } from '@/lib/client/reportClientError';
import { SLOW_MS } from '@/lib/client/retrySafeWrite';
import { STAGE_LIST_COPY } from '@/lib/question/list/copy';

/**
 * Shows the answer this browser holds for a switched-off question (KeptDraftPanel). Storage is read after mount, and the
 * panel's code is fetched only when a draft is stored: the question page is close to its first-load limit. Then:
 * - the panel shows when it arrives, or `unreadable` when the stored value is not a draft this page can read;
 * - `failed` shows, and the error watch is told, when the panel does not load or fails while it is made;
 * - `failed` also shows when nothing has arrived after `SLOW_MS`, until something does. Before that nothing shows.
 * With no draft, or no storage to read, nothing shows at all. Once the draft is deleted, here or in another tab, a line says that it is gone.
 *
 * The lines are status messages (WCAG 2.2, 4.1.3). A screen reader announces what is put into a status container that
 * already stands in the page, so the container is always drawn, empty until then (workspace.css gives it no room). The panel
 * comes after it, not in it: it has its own heading, and the whole answer is not to be read aloud.
 */
export function KeptDraft(p: KeptDraftProps): ReactNode {
  const [[line, panel], setShown] = useState<[ReactNode?, ReactNode?]>([]);
  useEffect(() => {
    const store = openDraftStore(heldStorage());
    if (store?.read(p.draftKey, new Date())) {
      let deleted = false;
      const late = setTimeout(() => setShown([p.failed]), SLOW_MS);
      const stop = onDraftsChanged(() => {
        // A tab with the question open can keep an answer again: what it is shows when the page is opened next.
        if (store.read(p.draftKey, new Date())) { if (deleted) setShown([]); return; }
        deleted = true;
        clearTimeout(late);
        setShown([<p key="deleted">{STAGE_LIST_COPY.notKept}</p>]);
      });
      import('@/components/decision/KeptDraftPanel').then((m): [ReactNode?, ReactNode?] => {
        const made = m.keptDraftPanel(p, store, new Date());
        return made ? [null, made] : [p.unreadable];
      }).catch((error: unknown): [ReactNode?, ReactNode?] => {
        reportClientError({ kind: 'error', error });
        return [p.failed];
      }).then((outcome) => {
        clearTimeout(late);
        if (!deleted) setShown(outcome);
      });
      return stop;
    }
    // Once per question: the page gives this a key per question.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <><div role="status">{line}</div>{panel}</>;
}
