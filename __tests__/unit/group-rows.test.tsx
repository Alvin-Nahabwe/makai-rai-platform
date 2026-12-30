// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { type ReactElement, useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { ChangedSince } from '@/components/decision/ChangedSince';
import { GroupRows } from '@/components/decision/GroupRows';
import { exportAnswerParts } from '@/lib/export/answerParts';
import { isSmall, readGroups, tidyGroups } from '@/lib/decision/groupRows';
import { groupWords } from '@/lib/decision/groupWords';
import { PART_MESSAGES } from '@/lib/decision/copy';
import { DECISION_FORM_COPY } from '@/lib/decision/form/copy';
import { parseParts, partsToSend } from '@/lib/decision/parts';
import { allPartLines, onePartLine } from '@/lib/documents/answerParts';
import { loadContent } from '@/lib/content/loader';
import { partRows } from '@/lib/question/partRows';
import type { DecisionVersionRow } from '@/types/record';

const C = DECISION_FORM_COPY.groups;
const q = loadContent('0.0.5-fixture').questions.get('Q-PP-18')!;
const TYPED = 'Women \t1,204\tsensitivity  0.81\n\t\t\nRefugees\t7\t0.42\nMen\t\t0.79';
const STORED = 'Women\t1204\tsensitivity 0.81\nRefugees\t7\t0.42\nMen\t\t0.79';

describe('the groups that a check compared (FR-DEC-01)', () => {
  it('are stored a line each, without empty rows, spaces to spare or separators in a number', () => {
    expect(tidyGroups(TYPED)).toBe(STORED);
    expect(tidyGroups('\t\t\n \t \t ')).toBe('');
    expect(tidyGroups('\t12\t')).toBe('\t12\t');
    expect(readGroups('A\t1\t0.5\textra')).toEqual([{ group: 'A', cases: '1', figure: '0.5 extra' }]);
    for (const [typed, stored] of [['1 204', '1204'], ['12,34', '12,34'], ['<10', 'fewer than 10'], ['Fewer than  10', 'fewer than 10'], ['less than 10', 'fewer than 10'], ['about 40', 'about 40']]) {
      expect(tidyGroups(`A\t${typed}\t`), typed).toBe(`A\t${stored}\t`);
    }
  });

  it('are small under 10 cases', () => {
    for (const n of ['0', '1', '9', ' 9 ', '09', '<10', 'fewer than 10']) expect(isSmall(n), n).toBe(true);
    for (const n of ['', '10', '1,009', '1 000', 'nine']) expect(isSmall(n), n).toBe(false);
  });

  it('are what a save sends and stores, and rows that nobody filled are not sent', () => {
    const parts = (groups: string) => ({ codes: {}, texts: { groups } });
    expect(partsToSend(parts(TYPED), 'done', null)).toEqual(parts(STORED));
    expect(partsToSend(parts('\t\t\n\t\t'), 'done', null)).toEqual({ codes: {}, texts: {} });
    expect(parseParts(parts(TYPED), q, 'done')).toEqual({ parts: parts(STORED) });
    expect(parseParts(parts('\t\t'), q, 'done')).toEqual({ parts: { codes: {}, texts: {} } });
    expect(parseParts(parts('Women\t<10\t0.8'), q, 'done')).toEqual({ parts: parts('Women\tfewer than 10\t0.8') });
    expect(parseParts(parts('\t120\t0.8'), q, 'done')).toEqual({ parts: parts('\t120\t0.8') });
  });

  it('are refused by name when a number of cases is no number', () => {
    expect(parseParts({ codes: {}, texts: { groups: 'Women\t120\t0.8\nMen\tabout 40\t0.7\n\tmany\t' } }, q, 'done')).toEqual({ errors: [
      { field: 'parts.groups', message: PART_MESSAGES.groupCases('Which groups did you compare?', 'about 40') }] });
  });

  it('print in a document without the number or the figure of a small group, and on a screen as typed', () => {
    const row = { id: 'v1', status: 'done', partCodes: {}, partTexts: JSON.stringify({ groups: STORED }) } as unknown as DecisionVersionRow;
    const a = { row, own: q, asked: q, textsErasedOn: null };
    const printed = 'Groups compared:\nWomen (1204 cases): sensitivity 0.81\nRefugees (fewer than 10 cases): figure not printed\nMen (number of cases not recorded): 0.79';
    expect(onePartLine(a, 'groups')).toEqual({ text: printed, texts: true, gap: false });
    expect(allPartLines(a).lines).toContain(printed);
    expect(partRows({ status: 'done', parts: { codes: {}, texts: { groups: STORED } }, partTextsErased: null }, q as never).find((r) => r.id === 'groups')?.value)
      .toBe('Women (1204 cases): sensitivity 0.81\nRefugees (7 cases): 0.42\nMen (number of cases not recorded): 0.79');
  });

  it('left empty read as not recorded', () => {
    for (const texts of [{}, { groups: '' }, { groups: '\t\t\n\t\t' }]) {
      expect(partRows({ status: 'done', parts: { codes: {}, texts }, partTextsErased: null }, q as never).find((r) => r.id === 'groups')?.value).toBe('Not recorded');
    }
    expect(groupWords('\t\t', true)).toBe('');
  });

  it('say what a row leaves out', () => {
    expect(groupWords('\t120\t0.8', true)).toBe('Group not named (120 cases): 0.8');
    expect(groupWords('Women\t120\t', true)).toBe('Women (120 cases): no figure recorded');
    expect(groupWords('Women\t3\t', true)).toBe('Women (fewer than 10 cases): no figure recorded');
    expect(groupWords('Women\t1\t0.8', false)).toBe('Women (1 case): 0.8');
    expect(groupWords('Women\t<10\t0.8', false)).toBe('Women (fewer than 10 cases): 0.8');
  });

  it('are quoted in words where the question no longer asks for them', () => {
    render(<ChangedSince outdated="" value={{ status: 'done', sinceTyped: { outdated: false, lost: [], lostParts: [{ id: 'groups', part: 'Groups', text: STORED }] } }} />);
    expect(document.querySelector('.answer-parts__lost')?.textContent).toContain('Refugees (7 cases): 0.42\nMen (number of cases not recorded): 0.79');
    cleanup();
  });

  it('leave the platform as rows in the team export', () => {
    expect(exportAnswerParts({ id: 'v1', status: 'done', partCodes: {}, partTexts: JSON.stringify({ groups: STORED }) }, q)?.groups).toEqual([
      { group: 'Women', cases: '1204', figure: 'sensitivity 0.81' }, { group: 'Refugees', cases: '7', figure: '0.42' }, { group: 'Men', cases: '', figure: '0.79' }]);
  });
});

describe('the rows of groups in the form', () => {
  afterEach(cleanup);
  let last = '';
  function Held({ start }: { start: string }): ReactElement {
    const [v, set] = useState(start);
    last = v;
    return <GroupRows id="g" label="Which groups did you compare?" hint="Do not name people." value={v} disabled={false} onChange={set} />;
  }
  const row = (n: number) => within(screen.getByRole('group', { name: C.row(n) }));
  const box = (n: number, label: string) => row(n).getByRole('textbox', { name: label }) as HTMLInputElement;

  it('start with one empty row, and a row is added and removed with the focus in a box', () => {
    render(<Held start="" />);
    expect(screen.getByRole('group', { name: 'Which groups did you compare?' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Remove/ })).toBeNull();
    fireEvent.change(box(1, C.group), { target: { value: 'Women' } });
    fireEvent.click(screen.getByRole('button', { name: C.add }));
    expect(document.activeElement).toBe(box(2, C.group));
    fireEvent.change(box(2, C.figure), { target: { value: '0.7\t0.9' } });
    expect(last).toBe('Women\t\t\n\t\t0.7 0.9');
    fireEvent.click(screen.getByRole('button', { name: C.removeOf(C.row(2)) }));
    expect(document.activeElement).toBe(box(1, C.group));
    expect(last).toBe('Women\t\t');
  });

  it('say that a small group prints without its number and figure, and take the number', () => {
    render(<Held start={'Women\t12\t0.8'} />);
    expect(screen.queryByText(C.small)).toBeNull();
    fireEvent.change(box(1, C.cases), { target: { value: '7' } });
    expect(row(1).getByRole('status').textContent).toBe(C.small);
    expect(document.getElementById(box(1, C.cases).getAttribute('aria-describedby') ?? '')?.textContent).toBe(C.small);
    expect(last).toBe('Women\t7\t0.8');
  });
});
