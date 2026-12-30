import type { AnswerPart, LoadedQuestion, PartChoice } from '@/types/content';

/** A part of an answer as the form reads it: without the sentences, which only a document prints. */
export type PanelPart = Omit<AnswerPart, 'choices'> & { choices?: readonly Omit<PartChoice, 'sentence'>[] };
/** What nothing on the page reads. */
type Unread = 'gapSentence' | 'findingSentences' | 'due' | 'kind' | 'source' | 'heldParts' | 'optionGapMap' | 'principle' | 'gaps' | 'controlsNotSuggested' | 'primaryArea' | 'moduleId';
/** A question as the page is given it: without the texts that no part of the page shows, because the page carries them on every visit. */
export type PanelQuestion = Omit<LoadedQuestion, Unread | 'answerParts'> & { answerParts?: readonly PanelPart[] };

export function panelQuestion({
  gapSentence: _gap, findingSentences: _sentences, due: _due, kind: _kind, source: _source, heldParts: _held, optionGapMap: _map, principle: _principle, gaps: _gaps,
  controlsNotSuggested: _notSuggested, primaryArea: _area, moduleId: _module, answerParts, ...q
}: LoadedQuestion): PanelQuestion {
  if (answerParts === undefined) return q;
  return {
    ...q,
    answerParts: answerParts.map(({ choices, ...p }) => (choices === undefined ? p : { ...p, choices: choices.map(({ sentence: _sentence, ...c }) => c) })),
  };
}
