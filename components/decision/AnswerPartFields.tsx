'use client';

import type { ReactElement, ReactNode } from 'react';
import { GroupRows } from '@/components/decision/GroupRows';
import { RadioCards } from '@/components/ui/RadioCards';
import { TextArea } from '@/components/ui/TextArea';
import { reasonCount } from '@/lib/decision/copy';
import { DECISION_FORM_COPY } from '@/lib/decision/form/copy';
import { REASON_MAX } from '@/lib/decision/rules';
import type { NotApplicablePrints } from '@/lib/documents/notApplicablePrints';
import type { LostPart } from '@/lib/question/changedSince';
import type { PanelPart } from '@/lib/question/panelQuestion';
import { savedTextsErasedLine, textErasedLine } from '@/lib/erasure/copy';
import type { AnswerParts, CalendarDate, FieldError } from '@/types/record';
import '@/components/question/workspaceStyles';

const C = DECISION_FORM_COPY.parts;
const idOf = (part: string): string => `decision-part-${part}`;

/** The control of a part that a link in the error summary leads to: the text box, or the first choice. */
export function partTarget(p: PanelPart | undefined): string | undefined {
  if (p === undefined) return undefined;
  return p.type === 'text' ? idOf(p.id) : `${idOf(p.id)}-${p.choices?.[0]?.code}`;
}

export type AnswerPartFieldsProps = {
  /** The parts that show for the present answer, in the question's order (`partsFor`). */
  parts: readonly PanelPart[];
  value: AnswerParts; errors: readonly FieldError[]; disabled: boolean;
  /** Which documents print this question's answer, for the line on what an empty part prints. */
  prints: NotApplicablePrints | undefined;
  /** What the question can no longer hold (`carryParts`): the group of a choice that is gone says so until another is made. */
  lost?: readonly LostPart[];
  /** The day the texts of the answer that the form opened from were erased. */
  erasedOn?: CalendarDate;
  onChange: (next: AnswerParts) => void;
};

/**
 * What "Yes" and "Partly" ask for beside the reason. Every part is optional, which is said once, at the top. A question with a
 * result has the heading; one or two parts alone have only the line. A controlled component: every change goes to `onChange` with
 * all the parts, those that do not show included.
 */
export function AnswerPartFields({ parts, value, errors, disabled, prints, lost, erasedOn, onChange }: AnswerPartFieldsProps): ReactElement {
  const texts: Readonly<Record<string, string | undefined>> = value.texts;
  const codes: Readonly<Record<string, string | undefined>> = value.codes;
  const heading = parts.some((p) => p.id === 'result');
  const inDocuments = prints === undefined || prints === 'plan' ? '' : C.prints[prints];
  const lead = heading ? C.leadUnderHeading : parts.length === 1 ? C.leadOne : C.leadMore;
  const err = (id: string) => errors.find((e) => e.field === `parts.${id}`)?.message;
  const hintOf = (p: PanelPart): ReactNode => {
    const gone = codes[p.id] === undefined ? lost?.find((l) => l.id === p.id && l.code !== undefined) : undefined;
    return gone === undefined ? p.hint : <>{p.hint}<span className="answer-parts__gone">{DECISION_FORM_COPY.lostChoice(gone.choice)}</span></>;
  };
  const choose = (id: string, code: string | null) => {
    const { [id]: _was, ...rest } = codes;
    onChange({ ...value, codes: code === null ? rest : { ...rest, [id]: code } });
  };
  return (
    <div className="answer-parts" role="group" aria-labelledby={heading ? 'answer-parts-heading' : 'answer-parts-lead'}>
      {heading ? <h3 id="answer-parts-heading" className="answer-parts__heading">{C.heading}</h3> : null}
      <p id="answer-parts-lead" className="answer-parts__lead">{lead(inDocuments)}</p>
      {erasedOn === undefined ? null : (
        <p className="answer-parts__lead">{Object.values(texts).every((t) => (t ?? '').trim() === '') ? `${C.erased} ${textErasedLine(erasedOn)}` : `${savedTextsErasedLine(erasedOn)} ${C.notSaved}`}</p>
      )}
      {parts.map((p) => (p.id === 'groups' ? (
        <GroupRows key={p.id} id={idOf(p.id)} label={p.label} hint={p.hint} error={err(p.id)} value={texts.groups ?? ''} disabled={disabled}
          onChange={(next) => onChange({ ...value, texts: { ...value.texts, groups: next } })} />
      ) : p.type === 'text' ? (
        <TextArea
          key={p.id} id={idOf(p.id)} name={`part-${p.id}`} label={p.label} hint={p.hint} value={texts[p.id] ?? ''} rows={p.id === 'in_place' ? 4 : 2}
          maxLength={REASON_MAX} count={(n) => reasonCount(n)} disabled={disabled} error={err(p.id)}
          onChange={(e) => onChange({ ...value, texts: { ...value.texts, [p.id]: e.target.value } })}
        />
      ) : (
        <div key={p.id} className="answer-parts__choice">
          <RadioCards
            name={`part-${p.id}`} legend={p.label} legendHint={hintOf(p)} disabled={disabled} error={err(p.id)} columns={p.id === 'before' ? 2 : 1} value={codes[p.id] ?? ''}
            options={(p.choices ?? []).map((c) => ({ value: c.code, label: c.label, help: c.help, id: `${idOf(p.id)}-${c.code}` }))}
            onChange={(code) => choose(p.id, code)}
          />
          {codes[p.id] === undefined ? null : (
            <button
              type="button" className="answer-parts__clear" disabled={disabled} aria-label={C.clearOf(p.label)}
              // The button goes with its press, so focus moves to the group it cleared.
              onClick={() => { document.getElementById(partTarget(p) ?? '')?.focus(); choose(p.id, null); }}
            >{C.clear}</button>
          )}
        </div>
      )))}
      {parts.some((p) => p.type === 'text') ? <p className="answer-parts__lead">{C.erasing}</p> : null}
    </div>
  );
}
