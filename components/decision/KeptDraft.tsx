'use client';

import { useEffect, useState, type ReactNode } from 'react';
import type { KeptDraftProps } from '@/components/decision/KeptDraftPanel';
import { openDraftStore } from '@/lib/client/drafts';
import { reportClientError } from '@/lib/client/reportClientError';
import { SLOW_MS } from '@/lib/client/retrySafeWrite';

/**
 * Shows the answer this browser holds for a switched-off question (KeptDraftPanel). Storage is read after mount, and the
 * panel's code is fetched only when a draft is stored: the question page is close to its first-load limit. Then:
 * - the panel shows when it arrives, or `unreadable` when the stored value is not a draft this page can read;
 * - `failed` shows, and the error watch is told, when the panel does not load or fails while it is made;
 * - `failed` also shows when nothing has arrived after `SLOW_MS`, until something does. Before that nothing shows.
 * With no draft, or no storage to read, nothing shows at all.
 *
 * The two lines are status messages (WCAG 2.2, 4.1.3). A screen reader announces what is put into a status container that
 * already stands in the page, so the container is always drawn, empty until then (workspace.css gives it no room). The panel
 * comes after it, not in it: it has its own heading, and the whole answer is not to be read aloud.
 */
export function KeptDraft(p: KeptDraftProps): ReactNode {
  const [[line, panel], setShown] = useState<[ReactNode?, ReactNode?]>([]);
  useEffect(() => {
    const store = openDraftStore();
    if (store?.read(p.draftKey, new Date())) {
      const late = setTimeout(() => setShown([p.failed]), SLOW_MS);
      import('@/components/decision/KeptDraftPanel').then((m): [ReactNode?, ReactNode?] => {
        const made = m.keptDraftPanel(p, store, new Date());
        return made ? [null, made] : [p.unreadable];
      }).catch((error: unknown): [ReactNode?, ReactNode?] => {
        reportClientError({ kind: 'error', error });
        return [p.failed];
      }).then((outcome) => {
        clearTimeout(late);
        setShown(outcome);
      });
    }
    // Once per question: the page gives this a key per question.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <><div role="status">{line}</div>{panel}</>;
}
