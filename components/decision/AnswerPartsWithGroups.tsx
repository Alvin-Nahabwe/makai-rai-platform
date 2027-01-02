'use client';

import type { ReactElement } from 'react';
import { AnswerPartFields, type AnswerPartFieldsProps } from '@/components/decision/AnswerPartFields';
import { GroupRows } from '@/components/decision/GroupRows';

/** The parts of an answer to a question that compares groups. Apart, because the rows for groups are half of the code and most questions have none. */
export function AnswerBoxes(p: AnswerPartFieldsProps): ReactElement {
  return <AnswerPartFields {...p} Groups={GroupRows} />;
}
