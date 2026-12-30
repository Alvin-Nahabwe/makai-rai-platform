'use client';

import { useEffect, useRef, type ReactElement } from 'react';
import { AnswerPartFields, type AnswerPartFieldsProps } from '@/components/decision/AnswerPartFields';
import { ExceptionFields } from '@/components/findings/ExceptionFields';
import { Button } from '@/components/ui/Button';
import { RadioCards } from '@/components/ui/RadioCards';
import { Select } from '@/components/ui/Select';
import { boxId } from '@/lib/decision/form/partTarget';
import { EXCEPTION_COPY as X } from '@/lib/findings/exception/copy';
import { EMPTY_EXCEPTION, type ExceptionDraft } from '@/lib/findings/exceptionBody';
import { exceptionErrors, exceptionWill } from '@/lib/findings/exceptionForm';
import { eatDate } from '@/lib/followup/overdue';
import { formatDay } from '@/lib/format/dates';
import { askedOf, takesException, type DecisionDraft } from '@/lib/question/draft';
import type { QuestionPanelData } from '@/lib/question/panel';
import { STANDING_COPY as T } from '@/lib/question/standing/copy';
import { FIELD_COPY } from '@/lib/ui/field/copy';
import type { EvidenceItemView } from '@/types/api';
import type { FieldError } from '@/types/record';
import '@/components/question/workspaceStyles';

/** What the boxes about decisions need, on a question that has any (FR-FND-05). `records`: the evidence of the answer, as far as the page can name it. */
export interface DecisionBoxesProps { data: QuestionPanelData; draft: DecisionDraft; records: readonly EvidenceItemView[]; onDraft: (patch: Partial<DecisionDraft>) => void }
export type AnswerBoxesProps = AnswerPartFieldsProps & { decisions?: DecisionBoxesProps };

const nameOf = (r: EvidenceItemView): string => r.fileName ?? r.label ?? r.url ?? '';

/** The boxes of an exception behind the line that opens them, or open at once under the answer that a body waived it. */
function ExceptionBlock({ data, draft, records, onDraft, errors, disabled }: DecisionBoxesProps & Pick<AnswerPartFieldsProps, 'errors' | 'disabled'>): ReactElement {
  const waived = draft.waived === true;
  const value = draft.exception ?? EMPTY_EXCEPTION;
  const open = waived || draft.exception !== undefined;
  // The button that was pressed goes: opening leads into the first box, and removing back to the line.
  const pressed = useRef(false);
  const line = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (!pressed.current) return;
    pressed.current = false;
    if (open) document.getElementById(boxId('exception.body'))?.focus(); else line.current?.focus();
  }, [open]);
  const error = (f: string) => errors.find((e) => e.field === f)?.message;
  if (!open) {
    return (
      <div id={boxId('exception')} tabIndex={-1}>
        <Button variant="secondary" size="compact" ref={line} disabled={disabled} onClick={() => { pressed.current = true; onDraft({ exception: EMPTY_EXCEPTION }); }}>{X.open}</Button>
      </div>
    );
  }
  const change = (patch: Partial<ExceptionDraft>) => onDraft({ exception: { ...value, ...patch } });
  const will = exceptionWill(value, eatDate(new Date()), data.items?.notDue);
  const letterId = boxId('exception.evidenceId');
  return (
    <div className="answer-parts" role="group" aria-labelledby="decision-exception-heading" id={boxId('exception')} tabIndex={-1}>
      <h3 id="decision-exception-heading" className="answer-parts__heading answer-parts__heading--alone">{waived ? X.headingWaiver : X.heading}</h3>
      <ExceptionFields
        prefix={boxId('exception.')} value={value} disabled={disabled} error={(f) => error(`exception.${f}`)} onChange={change}
        letter={records.length === 0 ? <p id={letterId} tabIndex={-1} className="answer-parts__lead">{X.noRecords}</p> : (
          <Select
            id={letterId} name="exceptionLetter" label={X.letter} hint={X.letterHint} placeholder={X.noLetter} disabled={disabled} error={error('exception.evidenceId')}
            value={records.some((r) => r.id === value.evidenceId) ? value.evidenceId ?? '' : ''} options={records.map((r) => ({ value: r.id, label: nameOf(r) }))}
            onChange={(e) => change({ evidenceId: e.target.value === '' ? null : e.target.value })}
          />
        )}
      />
      {will === null ? null : <p className="answer-parts__lead" data-exception-will>{will}</p>}
      {waived ? null : <Button variant="secondary" size="compact" disabled={disabled} onClick={() => { pressed.current = true; onDraft({ exception: undefined }); }}>{X.remove}</Button>}
    </div>
  );
}

/** The one question about a decision that stands: what was decided, and what each reply does, both before one is chosen. */
function StandingBlock({ data, draft, onDraft, errors, disabled }: DecisionBoxesProps & Pick<AnswerPartFieldsProps, 'errors' | 'disabled'>): ReactElement | null {
  const asks = askedOf(draft, data);
  const d = data.items?.standing;
  if (asks === null || d === undefined) return null;
  const until = d.lastDay === null ? null : formatDay(d.lastDay);
  const [stays, ends] = [d.stays, d.ends];
  const replies = [{ value: 'yes', label: T.yes }, { value: 'no', label: T.no }, { value: 'not_sure', label: T.notSure }] as const;
  return (
    <div className="answer-parts">
      <p className="answer-parts__lead">{d.kind === 'accepted' ? T.accepted(until ?? '') : T.exception(until)} {T.recorded(d.by, formatDay(d.at))}</p>
      <p className="answer-parts__lead">{d.text === null ? T.erased : <>{d.kind === 'accepted' ? T.why : T.coverage} <q><bdi>{d.text}</bdi></q></>}</p>
      <RadioCards
        name="standing" legend={`${T.legend[asks]} ${FIELD_COPY.required}`} required disabled={disabled} error={errors.find((e) => e.field === 'standing')?.message}
        value={draft.standing?.decisionId === d.id ? draft.standing.reply : ''}
        options={replies.map((r) => ({ ...r, id: r.value === 'yes' ? boxId('standing') : `${boxId('standing')}-${r.value}`, help: r.value === (asks === 'worse' ? 'no' : 'yes') ? stays : ends }))}
        onChange={(v) => onDraft({ standing: { decisionId: d.id, reply: v as 'yes' | 'no' | 'not_sure' } })}
      />
    </div>
  );
}

/** Every box that an answer brings with it beside the reason: the parts of the answer, the question about a decision that stands, and the exception. */
export function AnswerBoxes({ decisions, ...p }: AnswerBoxesProps): ReactElement {
  const at = { errors: p.errors, disabled: p.disabled };
  return (
    <>
      {p.parts.length === 0 ? null : <AnswerPartFields {...p} />}
      {decisions === undefined ? null : <StandingBlock {...decisions} {...at} />}
      {decisions !== undefined && takesException(decisions.draft, decisions.data) ? <ExceptionBlock {...decisions} {...at} /> : null}
    </>
  );
}

/**
 * What these boxes still need, in the fields' names of a save. The code comes with the boxes: a save made before it is here is checked by the
 * server alone, with the same sentences.
 */
export function boxErrors(d: DecisionDraft, data: QuestionPanelData, now: Date): FieldError[] {
  const asks = askedOf(d, data);
  if (asks !== null && d.standing?.decisionId !== data.items?.standing?.id) return [{ field: 'standing', message: T.missing[asks] }];
  if (!takesException(d, data) || (d.exception === undefined && d.waived !== true)) return [];
  return exceptionErrors(d.exception ?? EMPTY_EXCEPTION, eatDate(now)).map((e) => ({ ...e, field: `exception.${e.field}` }));
}
