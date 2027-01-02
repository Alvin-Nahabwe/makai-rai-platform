'use client';

import { useState, type ReactElement } from 'react';
import { FormOnDemand } from '@/components/decision/FormOnDemand';
import { LIMIT_COPY } from '@/lib/question/limit/copy';
import type { ItemDecisionView } from '@/types/api';

export interface LimitRecordProps {
  orgSlug: string; projectId: string; questionId: string;
  /** The number of the answer on screen; null without one. */
  answerNumber: number | null;
  /** People rely on the system, so the form asks what happens now. */
  inUse: boolean;
  /** The record that stands. */
  record: ItemDecisionView | null;
  members: Array<{ userId: string; name: string }>; viewer: { userId: string; name: string };
}

const load = () => import('@/components/question/LimitForm');

/** The button that opens the record that a question cannot be answered any more (FR-FND-05), apart from the answer's own form. Its form is fetched at the press. */
export function LimitRecord(p: LimitRecordProps): ReactElement {
  const [said, setSaid] = useState('');
  return (
    <>
      <FormOnDemand label={p.record === null ? LIMIT_COPY.record : LIMIT_COPY.change} load={load} onOpen={() => setSaid('')}>
        {({ LimitForm }, close) => <LimitForm {...p} close={(text) => { close(); setSaid(text ?? ''); }} />}
      </FormOnDemand>
      <p role="status">{said}</p>
    </>
  );
}
