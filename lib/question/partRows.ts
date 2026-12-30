import { partText } from '@/lib/decision/groupWords';
import { hadNoThreshold, partsFor } from '@/lib/decision/parts';
import { textErasedLine } from '@/lib/erasure/copy';
import { PART_ROWS_COPY } from '@/lib/question/parts/copy';
import type { PanelPart } from '@/lib/question/panelQuestion';
import type { DecisionVersionView } from '@/types/api';

/** One part of an answer as a screen reads it back: its short label and what the answer holds, in words. */
export interface PartRow { id: string; label: string; value: string; /** Of a choice: what two answers are compared by, as versions word it differently. */ code?: string }

/** The record holds something that the version it was saved under does not explain. On the server this line reaches the log. */
const toLog = (what: string): void => console.error(`answer parts: ${what}`);

/**
 * The ticks of a list and the main reason of a "Not yet" or "Not applicable", in the names they were saved with. `reasonWords` gives
 * the words of a reason code; a code that no version words any more prints as it is.
 */
export function choiceRows(
  v: Pick<DecisionVersionView, 'status' | 'optionsInPlace' | 'reasonCode'>, question: { options?: readonly string[] } | undefined, reasonWords: (code: string) => string | undefined,
): PartRow[] {
  const answered = v.status === 'done' || v.status === 'partly';
  return [
    ...(v.optionsInPlace.length > 0 || (answered && question?.options !== undefined)
      ? [{ id: 'ticked', label: PART_ROWS_COPY.ticked, value: v.optionsInPlace.length === 0 ? PART_ROWS_COPY.noTicks : v.optionsInPlace.join('; ') }] : []),
    ...(v.reasonCode === null ? [] : [{ id: 'mainReason', label: PART_ROWS_COPY.mainReason, value: reasonWords(v.reasonCode) ?? v.reasonCode }]),
  ];
}

/**
 * The parts of an answer in the order of the form, read in the words of `question`: the question in the content version that the
 * answer was given under, so nothing is added to an answer from before its question had parts. An empty part says so. Texts that
 * were erased are one row, which does not tell which boxes had been filled. What `question` does not define is said in a row of its
 * own and never dropped. A document refuses such a record; on a screen that would take away every other version with it. `report` is
 * told of it: a caller that runs in the browser passes one that reaches the server.
 */
export function partRows(
  v: Pick<DecisionVersionView, 'status' | 'parts' | 'partTextsErased'>, question: { answerParts?: readonly PanelPart[] } | undefined, report: (what: string) => void = toLog,
): PartRow[] {
  const unreadable = (what: string): string => { report(what); return PART_ROWS_COPY.unreadable; };
  const codes: Readonly<Record<string, string | undefined>> = v.parts?.codes ?? {};
  const texts: Readonly<Record<string, string | undefined>> = v.parts?.texts ?? {};
  const strange = [...Object.keys(codes), ...Object.keys(texts)].filter((id) => !question?.answerParts?.some((p) => p.id === id));
  let erasedSaid = false;
  const rows = partsFor(question ?? {}, v.status, codes).flatMap((p): PartRow[] => {
    if (p.type === 'text' && v.partTextsErased !== null) {
      if (erasedSaid) return [];
      erasedSaid = true;
      return [{ id: 'texts', label: PART_ROWS_COPY.texts, value: textErasedLine(v.partTextsErased.erasedOn) }];
    }
    const code = codes[p.id];
    const label = p.choices?.find((c) => c.code === code)?.label;
    if (code !== undefined) return [{ id: p.id, label: p.readingLabel, value: label ?? unreadable(`"${code}" is no choice of "${p.id}"`), code }];
    const text = partText(p.id, texts[p.id] ?? '').trim();
    if (text === '' && p.id === 'threshold' && hadNoThreshold(codes)) return [];
    return [{ id: p.id, label: p.readingLabel, value: text === '' ? PART_ROWS_COPY.notRecorded : text }];
  });
  return strange.length === 0 ? rows : [...rows, { id: 'others', label: PART_ROWS_COPY.others, value: unreadable(`the question has no part ${strange.join(', ')}`) }];
}
