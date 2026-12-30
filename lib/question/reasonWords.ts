import type { QuestionPanelData } from '@/lib/question/panel';

/** The words of a main reason: today's, or those of an earlier version for a code that is no longer offered. */
export const reasonWords = (data: Pick<QuestionPanelData, 'reasonCodes' | 'droppedReasons'>) => (code: string | null | undefined): string | undefined =>
  code === null || code === undefined ? undefined : data.reasonCodes.find((r) => r.code === code)?.label ?? data.droppedReasons?.[code];
