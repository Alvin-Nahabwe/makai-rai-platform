import { partsFor } from '@/lib/decision/parts';
import { textErasedLine } from '@/lib/erasure/copy';
import { PART_ROWS_COPY } from '@/lib/question/parts/copy';
import type { PanelPart } from '@/lib/question/panelQuestion';
import type { DecisionVersionView } from '@/types/api';

/** One part of an answer as a screen reads it back: its short label and what the answer holds, in words. */
export interface PartRow { id: string; label: string; value: string }

/**
 * The parts of an answer in the order of the form, read in the words of `question`: the question in the content version that the
 * answer was given under, so nothing is added to an answer from before its question had parts. An empty part says so. Texts that
 * were erased are one row, which does not tell which boxes had been filled. A code that the question does not define is a broken
 * record and is thrown, as a document does.
 */
export function partRows(
  v: Pick<DecisionVersionView, 'status' | 'parts' | 'partTextsErased'>, question: { answerParts?: readonly PanelPart[] } | undefined,
): PartRow[] {
  const codes: Readonly<Record<string, string | undefined>> = v.parts?.codes ?? {};
  const texts: Readonly<Record<string, string | undefined>> = v.parts?.texts ?? {};
  let erasedSaid = false;
  return partsFor(question ?? {}, v.status, codes).flatMap((p): PartRow[] => {
    if (p.type === 'text' && v.partTextsErased !== null) {
      if (erasedSaid) return [];
      erasedSaid = true;
      return [{ id: 'texts', label: PART_ROWS_COPY.texts, value: textErasedLine(v.partTextsErased.erasedOn) }];
    }
    const code = codes[p.id];
    const label = p.choices?.find((c) => c.code === code)?.label;
    if (code !== undefined && label === undefined) throw new Error(`answer parts: "${code}" is no choice of "${p.id}"`);
    const text = texts[p.id]?.trim();
    return [{ id: p.id, label: p.readingLabel, value: label ?? (text === undefined || text === '' ? PART_ROWS_COPY.notRecorded : text) }];
  });
}
