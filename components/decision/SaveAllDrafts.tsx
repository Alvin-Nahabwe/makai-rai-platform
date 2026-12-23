'use client';

import { useState, type ReactElement } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { STAGE_LIST_COPY as L } from '@/lib/question/list/copy';
import { saveAll, type SaveAllRequest } from '@/lib/question/saveAll';
import { retryAllSummary } from '@/lib/question/stageList';

/**
 * "Save all n now" above the stage page's questions (UX-27), and the line that says how many were saved. The list hands it the
 * drafts whose Save was pressed and shows each result on its row. A component of its own, given to the list by
 * StageQuestionListWithSaveAll, because the question page's column shows the same list without it and does not load it.
 */
export function SaveAllDrafts(p: SaveAllRequest): ReactElement {
  const router = useRouter();
  const [retrying, setRetrying] = useState(false);
  async function retryAll(): Promise<void> {
    setRetrying(true);
    try {
      await saveAll(p);
    } finally {
      // Whatever happens to one send, the button comes back.
      setRetrying(false);
    }
    router.refresh();
  }
  const n = p.pressed.length;
  return (
    <>
      {n > 0 ? (
        <div className="stage-route__save-all" data-retry-all>
          <p>{L.unsent(n)}</p>
          {/* Busy, never disabled: the button keeps its place and the focus of the person who pressed it (kit Button). */}
          <Button variant="primary" busy={retrying} onClick={() => { void retryAll(); }}>{L.saveAll(n)}</Button>
        </div>
      ) : null}
      <div role="status">{p.results.size > 0 && !retrying ? retryAllSummary([...p.results.values()].map((r) => r.id)) : ''}</div>
    </>
  );
}
