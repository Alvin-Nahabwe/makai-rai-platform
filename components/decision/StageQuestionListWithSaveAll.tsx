'use client';

import type { ReactElement } from 'react';
import { SaveAllDrafts } from '@/components/decision/SaveAllDrafts';
import { rowResult } from '@/lib/question/saveAll';
import { StageQuestionList, type StageQuestionListProps } from '@/components/decision/StageQuestionList';

/** The stage page's list: StageQuestionList with "Save all n now", which the question page's column neither shows nor loads. */
export function StageQuestionListWithSaveAll(p: Omit<StageQuestionListProps, 'SaveAll' | 'variant'>): ReactElement {
  return <StageQuestionList {...p} SaveAll={SaveAllDrafts} resultText={rowResult} />;
}
