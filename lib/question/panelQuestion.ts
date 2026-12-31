import { WHO_FOR_COPY } from '@/lib/question/scope/copy';
import type { AnswerPart, LoadedQuestion, PartChoice } from '@/types/content';

/** A part of an answer as the form reads it: without the sentences, which only a document prints. */
export type PanelPart = Omit<AnswerPart, 'choices' | 'besideForm'> & { choices?: readonly Omit<PartChoice, 'sentence'>[] };
/** What nothing on the page reads. */
type Unread = 'gapSentence' | 'findingSentences' | 'due' | 'kind' | 'source' | 'heldParts' | 'optionGapMap' | 'principle' | 'gaps' | 'controlsNotSuggested' | 'controlsForProblem' | 'primaryArea' | 'moduleId' | 'needsUse';
/** A question as the page is given it: without the texts that no part of the page shows, because the page carries them on every visit. */
export type PanelQuestion = Omit<LoadedQuestion, Unread | 'answerParts'> & { answerParts?: readonly PanelPart[] };

/** `whoFor`: whom the system is for, as the project's form says it. It joins the hint of the box that the content names, so the form needs no code for it. */
export function panelQuestion({
  gapSentence: _gap, findingSentences: _sentences, due: _due, kind: _kind, source: _source, heldParts: _held, optionGapMap: _map, principle: _principle, gaps: _gaps,
  controlsNotSuggested: _notSuggested, controlsForProblem: _forProblem, primaryArea: _area, moduleId: _module, needsUse: _needsUse, answerParts, ...q
}: LoadedQuestion, whoFor: string | null = null): PanelQuestion {
  const who = (whoFor ?? '').trim();
  if (answerParts === undefined) return q;
  return {
    ...q,
    answerParts: answerParts.map(({ choices, besideForm, ...p }) => ({
      ...p,
      ...(besideForm !== undefined && who !== '' && { hint: [...(p.hint === undefined ? [] : [p.hint]), WHO_FOR_COPY.line(who)].join(' ') }),
      ...(choices !== undefined && { choices: choices.map(({ sentence: _sentence, ...c }) => c) }),
    })),
  };
}
