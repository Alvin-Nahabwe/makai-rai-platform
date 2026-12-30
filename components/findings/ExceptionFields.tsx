'use client';

import type { ReactElement, ReactNode } from 'react';
import { Checkbox } from '@/components/ui/Checkbox';
import { DateField } from '@/components/ui/DateField';
import { RadioCards } from '@/components/ui/RadioCards';
import { TextArea } from '@/components/ui/TextArea';
import { TextInput } from '@/components/ui/TextInput';
import { reasonCount } from '@/lib/decision/copy';
import { REASON_MAX } from '@/lib/decision/rules';
import { EXCEPTION_COPY as C } from '@/lib/findings/exception/copy';
import type { ExceptionDraft } from '@/lib/findings/exceptionBody';
import { FIELD_COPY } from '@/lib/ui/field/copy';
import type { ExceptionCovers } from '@/types/api';

export interface ExceptionFieldsProps {
  /** Before the name of each box: the box's id, and the place a line of an error summary leads to. */
  prefix: string;
  value: ExceptionDraft; disabled?: boolean;
  error: (field: string) => string | undefined;
  onChange: (patch: Partial<ExceptionDraft>) => void;
  /** Where the letter or minute is linked: each form has its own way. */
  letter: ReactNode;
}

/**
 * The boxes of an exception that a body with the authority granted (FR-FND-05), for the question page and the finding page. A controlled component. The
 * wrappers keep the boxes apart on the question page, whose parts of an answer do the same (AnswerPartFields.css).
 */
export function ExceptionFields({ prefix, value, disabled = false, error, onChange, letter }: ExceptionFieldsProps): ReactElement {
  const id = (f: string) => `${prefix}${f}`;
  const line = (f: 'body' | 'reference', label: string, hint: string, required = false) => (
    <TextInput id={id(f)} name={id(f)} label={label} hint={hint} required={required} disabled={disabled} error={error(f)} value={value[f]} onChange={(e) => onChange({ [f]: e.target.value })} />
  );
  const day = (f: 'decidedOn' | 'lastDay', legend: string, required = false) => (
    <div className="answer-parts__choice">
      <DateField idPrefix={id(f)} legend={legend} required={required} disabled={disabled} error={error(f)} value={value[f]} onChange={(v) => onChange({ [f]: v })} />
    </div>
  );
  // The first choice has the box's own id, so a link to it lands on a control.
  const covers: ReadonlyArray<{ value: ExceptionCovers; label: string; help: string }> = [
    { value: 'all', label: C.coversAll, help: C.coversAllHint }, { value: 'part', label: C.coversPart, help: C.coversOpenHint }, { value: 'not_sure', label: C.coversNotSure, help: C.coversOpenHint },
  ];
  return (
    <>
      {line('body', C.body, C.bodyHint, true)}
      <TextArea id={id('coverage')} name={id('coverage')} label={C.coverage} hint={C.coverageHint} required rows={2} maxLength={REASON_MAX} count={(n) => reasonCount(n)} disabled={disabled}
        error={error('coverage')} value={value.coverage} onChange={(e) => onChange({ coverage: e.target.value })} />
      <div className="answer-parts__choice">
        <RadioCards name={id('covers')} legend={`${C.covers} ${FIELD_COPY.required}`} required disabled={disabled} error={error('covers')} value={value.covers}
          options={covers.map((o, i) => ({ ...o, id: i === 0 ? id('covers') : undefined }))} onChange={(v) => onChange({ covers: v as ExceptionCovers })} />
      </div>
      {line('reference', C.reference, C.referenceHint)}
      {day('decidedOn', C.grantedOn, true)}
      {day('lastDay', C.lastDay)}
      <div className="answer-parts__choice">
        <Checkbox id={id('noLastDay')} name={id('noLastDay')} label={C.noLastDay} hint={C.noLastDayHint} disabled={disabled} checked={value.noLastDay} onChange={(e) => onChange({ noLastDay: e.target.checked })} />
      </div>
      {letter}
    </>
  );
}
