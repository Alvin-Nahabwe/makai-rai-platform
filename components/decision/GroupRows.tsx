'use client';

import { type ReactElement, type ReactNode, useEffect, useRef, useState } from 'react';
import { describedBy, FieldError, FieldHint, FieldLabel } from '@/components/ui/TextInput';
import { reasonCount } from '@/lib/decision/copy';
import { GROUPS_COPY } from '@/lib/decision/form/parts/copy';
import { groupBoxId } from '@/lib/decision/form/partTarget';
import { BOXES, EMPTY, pasteRows } from '@/lib/decision/groupPaste';
import { type GroupRow, isSmall, isWrong, oneLine, readGroups, tidyGroups, writeGroups } from '@/lib/decision/groupRows';
import { beforeNumbers, smallBeside } from '@/lib/decision/groupSmall';
import { REASON_MAX, reasonLength } from '@/lib/decision/rules';
import '@/components/question/workspaceStyles';

const C = GROUPS_COPY;

export type GroupRowsProps = { id: string; label: string; hint?: ReactNode; error?: string; value: string; disabled: boolean; onChange: (next: string) => void };

/** The groups that a check compared, a row for each (`lib/decision/groupRows.ts`). There is always a row to type in, and an empty one is not sent. */
export function GroupRows({ id, label, hint, error, value, disabled, onChange }: GroupRowsProps): ReactElement {
  const rows = readGroups(value);
  /** Where the focus goes once the rows have changed: the button that was pressed may be gone. */
  const goTo = useRef<string | null>(null);
  useEffect(() => { if (goTo.current !== null) document.getElementById(goTo.current)?.focus(); goTo.current = null; });
  /** The box that is being typed in, with its row. The notice on a number there waits until the box is left: every number starts with a small one. */
  const [typing, setTyping] = useState('');
  const boxId = (i: number, box: string): string => groupBoxId(id, i, box);
  const set = (next: readonly GroupRow[], focus: string | null = null): void => { goTo.current = focus; onChange(writeGroups(next)); };
  const length = reasonLength(tidyGroups(value));
  return (
    <fieldset className="group-rows" aria-describedby={describedBy(hint !== undefined && `${id}-hint`, `${id}-count`, error !== undefined && `${id}-error`)}>
      <legend className="ui-field__label">{label}</legend>
      {hint === undefined ? null : <FieldHint id={`${id}-hint`}>{hint}</FieldHint>}
      {error === undefined ? null : <FieldError id={`${id}-error`} message={error} />}
      {rows.map((r, i) => {
        /** The box that a small number stands in: its own, or beside it where it may be the number of cases. */
        const beside = smallBeside(r);
        const from = isSmall(r.cases) ? 'cases' : beside?.at;
        const small = from !== undefined && typing !== `${i} ${from}`;
        const name = r.group.trim() || C.row(i + 1);
        return (
          <div key={i} className="group-rows__row" role="group" aria-label={C.row(i + 1)}>
            {BOXES.map((box, b) => {
              const wrong = box === 'cases' && error !== undefined && isWrong(r.cases);
              return (
                <div key={box} className="ui-field">
                  <FieldLabel htmlFor={boxId(i, box)} label={C[box]} />
                  <input
                    className={wrong ? 'ui-input ui-input--invalid' : 'ui-input'} id={boxId(i, box)} type="text" value={r[box]} disabled={disabled} autoComplete="off" enterKeyHint="next"
                    aria-invalid={wrong || undefined} aria-describedby={describedBy(box === from && small && `${id}-${i}-small`, wrong && `${id}-error`)}
                    onChange={(e) => { setTyping(`${i} ${box}`); set(rows.map((x, j) => (j === i ? { ...x, [box]: oneLine(e.target.value) } : x))); }}
                    onBlur={() => setTyping('')}
                    // Enter goes on to the next box, as in a table. In a form's text box it would save the answer.
                    onKeyDown={(e) => {
                      if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
                      e.preventDefault();
                      const next = b < BOXES.length - 1 ? boxId(i, BOXES[b + 1]) : i < rows.length - 1 ? boxId(i + 1, 'group') : `${id}-add`;
                      document.getElementById(next)?.focus();
                    }}
                    onPaste={(e) => {
                      const pasted = pasteRows(rows, i, box, e.clipboardData.getData('text/plain'));
                      if (pasted === null) return;
                      e.preventDefault();
                      set(pasted.rows, boxId(pasted.last, box));
                    }}
                  />
                </div>
              );
            })}
            <p className="group-rows__small" id={`${id}-${i}-small`} role="status">{!small ? '' : beside === null ? C.small(name) : C.maybeSmall(beforeNumbers(r.group, true) || C.row(i + 1), beside.number)}</p>
            {rows.length === 1 ? null : (
              <button type="button" className="answer-parts__clear" disabled={disabled} aria-label={C.removeOf(name)}
                onClick={() => set(rows.filter((_, j) => j !== i), boxId(Math.max(i - 1, 0), 'group'))}>{C.remove}</button>
            )}
          </div>
        );
      })}
      <button type="button" id={`${id}-add`} className="answer-parts__clear" disabled={disabled} onClick={() => set([...rows, EMPTY], boxId(rows.length, 'group'))}>{C.add}</button>
      <p className={length > REASON_MAX ? 'ui-count ui-count--over' : 'ui-count'} id={`${id}-count`}>{reasonCount(length)}</p>
    </fieldset>
  );
}
