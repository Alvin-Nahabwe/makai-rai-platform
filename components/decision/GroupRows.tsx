'use client';

import { type ReactElement, type ReactNode, useEffect, useRef } from 'react';
import { describedBy, FieldError, FieldHint, FieldLabel } from '@/components/ui/TextInput';
import { DECISION_FORM_COPY } from '@/lib/decision/form/copy';
import { GROUP_MAX, type GroupRow, isSmall, oneLine, readGroups, writeGroups } from '@/lib/decision/groupRows';
import '@/components/question/workspaceStyles';

const C = DECISION_FORM_COPY.groups;
const BOXES = ['group', 'cases', 'figure'] as const;

export type GroupRowsProps = { id: string; label: string; hint?: ReactNode; error?: string; value: string; disabled: boolean; onChange: (next: string) => void };

/** The groups that a check compared, a row for each (`lib/decision/groupRows.ts`). There is always a row to type in, and an empty one is not sent. */
export function GroupRows({ id, label, hint, error, value, disabled, onChange }: GroupRowsProps): ReactElement {
  const rows = readGroups(value);
  /** Where the focus goes once the rows have changed: the button that was pressed may be gone. */
  const goTo = useRef<string | null>(null);
  useEffect(() => { if (goTo.current !== null) document.getElementById(goTo.current)?.focus(); goTo.current = null; });
  const boxId = (i: number, box: string): string => (i === 0 && box === 'group' ? id : `${id}-${i}-${box}`);
  const set = (next: readonly GroupRow[], focus: string | null = null): void => { goTo.current = focus; onChange(writeGroups(next)); };
  return (
    <fieldset className="group-rows" aria-describedby={describedBy(hint !== undefined && `${id}-hint`, error !== undefined && `${id}-error`)}>
      <legend className="ui-field__label">{label}</legend>
      {hint === undefined ? null : <FieldHint id={`${id}-hint`}>{hint}</FieldHint>}
      {error === undefined ? null : <FieldError id={`${id}-error`} message={error} />}
      {rows.map((r, i) => (
        <div key={i} className="group-rows__row" role="group" aria-label={C.row(i + 1)}>
          {BOXES.map((box) => (
            <div key={box} className="ui-field">
              <FieldLabel htmlFor={boxId(i, box)} label={C[box]} />
              <input
                className="ui-input" id={boxId(i, box)} type="text" value={r[box]} maxLength={GROUP_MAX[box]} disabled={disabled} autoComplete="off"
                aria-describedby={box === 'cases' && isSmall(r.cases) ? `${id}-${i}-small` : undefined}
                onChange={(e) => set(rows.map((x, j) => (j === i ? { ...x, [box]: oneLine(e.target.value) } : x)))}
              />
            </div>
          ))}
          <p className="group-rows__small" id={`${id}-${i}-small`} role="status">{isSmall(r.cases) ? C.small : ''}</p>
          {rows.length === 1 ? null : (
            <button type="button" className="answer-parts__clear" disabled={disabled} aria-label={C.removeOf(r.group.trim() || C.row(i + 1))}
              onClick={() => set(rows.filter((_, j) => j !== i), boxId(Math.max(i - 1, 0), 'group'))}>{C.remove}</button>
          )}
        </div>
      ))}
      <button type="button" className="answer-parts__clear" disabled={disabled}
        onClick={() => set([...rows, { group: '', cases: '', figure: '' }], boxId(rows.length, 'group'))}>{C.add}</button>
    </fieldset>
  );
}
