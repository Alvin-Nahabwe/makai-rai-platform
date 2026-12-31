// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { type ReactElement, useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { ChangedSince } from '@/components/decision/ChangedSince';
import { AnswerBoxes as AnswerPartFields } from '@/components/decision/AnswerPartsWithGroups';
import { fieldTarget } from '@/components/decision/DecisionFields';
import { GroupRows } from '@/components/decision/GroupRows';
import { exportAnswerParts } from '@/lib/export/answerParts';
import { pasteRows } from '@/lib/decision/groupPaste';
import { beforeNumbers, withholdsFigure } from '@/lib/decision/groupSmall';
import { isSmall, readGroups, tidyGroups } from '@/lib/decision/groupRows';
import { groupWords } from '@/lib/decision/groupWords';
import { PART_MESSAGES, reasonCount } from '@/lib/decision/copy';
import { DECISION_FORM_COPY } from '@/lib/decision/form/copy';
import { parseParts, partsToSend } from '@/lib/decision/parts';
import { allPartLines, onePartLine } from '@/lib/documents/answerParts';
import { loadContent } from '@/lib/content/loader';
import { partRows } from '@/lib/question/partRows';
import type { LoadedQuestion } from '@/types/content';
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
    for (const [typed, stored] of [['1 204', '1204'], ['12,34', '12,34'], ['<10', 'fewer than 10'], ['Fewer than  10', 'fewer than 10'], ['less than 10', 'fewer than 10'], ['about 40', 'about 40'],
      ['<5', 'fewer than 5'], ['under 3', 'fewer than 3'], ['fewer than 11', 'fewer than 11'], ['123,456,789', '123456789'], ['1 000 000 000', '1 000 000 000']]) {
      expect(tidyGroups(`A\t${typed}\t`), typed).toBe(`A\t${stored}\t`);
    }
  });

  it('are small under 10 cases', () => {
    for (const n of ['0', '1', '9', ' 9 ', '09', '<10', 'fewer than 10', '<5', 'less than 4']) expect(isSmall(n), n).toBe(true);
    for (const n of ['', '10', '1,009', '1 000', 'nine', '٧', 'fewer than 11']) expect(isSmall(n), n).toBe(false);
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

  it('are refused when a number of cases is no number, with every such number as it was typed', () => {
    const refused = (groups: string) => parseParts({ codes: {}, texts: { groups } }, q, 'done');
    expect(refused('Women\t120\t0.8\nMen\tabout 40\t0.7\n\tmany\t')).toEqual({ errors: [
      { field: 'parts.groups', message: PART_MESSAGES.groupCases('Which groups did you compare?', ['about 40', 'many']) }] });
    expect(PART_MESSAGES.groupCases('Groups', ['about 40', 'many'])).toBe('Under "Groups", type each number of cases in digits, such as 120, with at most nine digits, or type "fewer than 10". You typed "about 40", "many".');
    expect(PART_MESSAGES.groupCases('Groups', ['a', 'b', 'c', 'd', 'e'])).toMatch(/You typed "a", "b", "c" and 2 more\.$/);
    expect(PART_MESSAGES.groupCases('Groups', ['x'.repeat(50)])).toContain(`"${'x'.repeat(40)}…"`);
    expect(JSON.stringify(refused('All\t1 000 000 000\t'))).toContain('You typed \\"1 000 000 000\\".');
    expect(refused('Children\t<5\t')).toEqual({ parts: { codes: {}, texts: { groups: 'Children\tfewer than 5\t' } } });
  });

  it('print in a document without the number or the figure of a small group, and on a screen as typed', () => {
    const row = { id: 'v1', status: 'done', partCodes: {}, partTexts: JSON.stringify({ groups: STORED }) } as unknown as DecisionVersionRow;
    const a = { row, own: q, asked: q, textsErasedOn: null };
    const printed = 'Groups compared:\nWomen (1204 cases): sensitivity 0.81\nRefugees (fewer than 10 cases): figure not printed\nMen (number of cases not recorded): figure not printed';
    expect(onePartLine(a, 'groups')).toEqual({ text: printed, texts: true, gap: false });
    expect(allPartLines(a).lines).toContain(printed);
    expect(partRows({ status: 'done', parts: { codes: {}, texts: { groups: STORED } }, partTextsErased: null }, q as never).find((r) => r.id === 'groups')?.value)
      .toBe('Women (1204 cases): sensitivity 0.81\nRefugees (7 cases): 0.42\nMen (number of cases not recorded): 0.79');
  });

  it('print a figure only beside a number that can be read', () => {
    for (const n of ['7 people', '٧', 'nine', '1234567890']) expect(groupWords(`Refugees\t${n}\t0.42`, true), n).toBe('Refugees (number of cases cannot be read): figure not printed');
    expect(groupWords('Refugees\t7 people\t', true)).toBe('Refugees (number of cases cannot be read): no figure recorded');
    expect(groupWords('Refugees\t<5\t0.42', true)).toBe('Refugees (fewer than 10 cases): figure not printed');
    expect(groupWords('Refugees\t\t0.42', true)).toBe('Refugees (number of cases not recorded): figure not printed');
    expect(groupWords('Refugees\t<5\t0.42', false)).toBe('Refugees (fewer than 5 cases): 0.42');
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

  it('leave every figure out of a document while the box for their number of cases is empty, wherever it was typed', () => {
    const out = (group: string, figure = '', cases = '') => withholdsFigure({ group, cases, figure });
    for (const [group, name] of [
      ['Under 5s, 3 of 4', 'Under 5s'], ['Under 5s 3 of 4', 'Under 5s'], ['Under 5s: 3 out of 4', 'Under 5s'], ['Under 5s (3/4)', 'Under 5s'], ['Under 5s (n = 4)', 'Under 5s'], ['Under 5s - 3 of 4', 'Under 5s'],
      ['Under 5s, 3 of 4 (75%)', 'Under 5s'], ['Under 5s, 75% (3/4)', 'Under 5s'], ['Under 5s, 75%, n=4', 'Under 5s'], ['Under 5s 0.75 (3 of 4)', 'Under 5s'], ['Under 5s, 3 of 4 correct', 'Under 5s'], ['Under 5s,3 of 4', 'Under 5s'], ['Under 5s, 3 of 4.', 'Under 5s'], ['Under 5s, 4 girls', 'Under 5s'], ['Women (n = 4) rural', 'Women'], ['Watoto 3 kwa 4', 'Watoto'],
      ['Twins, fewer than 10', 'Twins'], ['Twins (less than 4)', 'Twins'], ['Women (rural, n=4)', 'Women (rural)'], ['Under 5s, 4', 'Under 5s'], ['Under 5s,4', 'Under 5s'], ['Under 5s;4;0.75', 'Under 5s'], ['Under 5s,4,0.75', 'Under 5s'],
      ['Under 5s: 4', 'Under 5s'], ['Under 5s (4)', 'Under 5s'], ['Under 5s, 4 children', 'Under 5s'], ['Women, rural, 7, 0.42', 'Women, rural'], ['Kampala, 2025, 3 of 4', 'Kampala, 2025'], ['3 of 4', ''],
      // As a file of values joins its columns, and in other brackets.
      ['Under 5s,3 of 4,0.75', 'Under 5s'], ['Under 5s,3/4,75%', 'Under 5s'], ['Under 5s,n=4,0.75', 'Under 5s'], ['Under 5s,4,75%', 'Under 5s'], ['Under 5s,4,100', 'Under 5s'], ['Refugees,1,200', 'Refugees'], ['Under 5s [4]', 'Under 5s'], ['Under 5s [n=4]', 'Under 5s'], ['Under 5s — 3 of 4', 'Under 5s'],
      ['Under 5s,0.75,4', 'Under 5s'], ['Twins,75%,3 of 4', 'Twins'], ['Babies,4/4,100%', 'Babies'], ['Babies,4 of 4,100%', 'Babies'], ['Babies,n=4,100%', 'Babies'], ['Babies,4 children,100%', 'Babies'], ['Under 5s,0.75,3/4', 'Under 5s'], ['Under 5s,0.75,3 of 4', 'Under 5s'], ['Under 5s - 4', 'Under 5s'], ['Babies,4 children,100', 'Babies'], ['Under 5s, 4,100%', 'Under 5s'], ['Under 5s, 4,100.0', 'Under 5s'], ['Women over 60 - 4', 'Women over 60'], ['Women over 60 - 75% - 4', 'Women over 60'], ['Dose: 2.5 mg, 4', 'Dose: 2.5 mg'],
      // Such a number can be a part of the name too. It prints once the box is filled.
      ['Grade 3, 4', 'Grade 3'], ['Site: 2 of 3', 'Site'], ['Grade: 4', 'Grade'],
      // A figure with a larger number, and one that no mark parts from the name.
      ['Women, 71 of 100', 'Women'], ['Women, 71 of 1 200', 'Women'], ['Women, 7 of 1,200', 'Women'], ['Women (12/40)', 'Women'], ['Women, 5%', 'Women'], ['Women, 0,42', 'Women'], ['Women 75%', 'Women'], ['Under 5s 0.75', 'Under 5s'], 
    ] as const) { expect(out(group), group).toBe(true); expect(beforeNumbers(group, ''), group).toBe(name); }
    for (const group of ['Women, rural', 'Children, under 5', 'Children, <5', 'Site 2', 'Refugees, 1,200', 'Refugees, 1,204,500', 'Ages 5 - 9', 'Grade 3 - 4', 'Ages 5-9', 'People over 60', 'BMI over 18.5', 'BMI 18.5 - 25.5', 'BMI 18.5 to 25', 'Households under 50% of the median', 'Dose 2.5 mg', '']) {
      expect(out(group), group).toBe(false);
      expect(beforeNumbers(group, ''), group).toBe(group);
    }
    // No figure is too plain or too large to wait: "75%" of four people looks like any other.
    for (const figure of ['3 of 4', '75%', '0.81', '0.81 (0.75 to 0.87)', '4', '71 of 100', 'AUC 0.9, n = 40', 'all of them']) expect(out('Women', figure), figure).toBe(true);
    // A number in its own box is the team's word, and the only one that counts.
    for (const cases of ['40', '4', 'fewer than 10', '1 204']) expect(out('Under 5s, 3 of 4', '3 of 4', cases), cases).toBe(false);
    for (const long of [`${'Women, '.repeat(6_000)}3 of 4`, '1 '.repeat(20_000), '1 200 '.repeat(7_000), '('.repeat(40_000), `${'- '.repeat(20_000)}x 3 of 4`, `${', '.repeat(20_000)}x 3 of 4`, '1.'.repeat(20_000)]) {
      const start = performance.now(); out(long, long); beforeNumbers(long, ''); expect(performance.now() - start).toBeLessThan(300);
    }
  });
  it('lose from their name what is said of a small number of cases, once it stands in its own box', () => {
    for (const [group, cases, name] of [
      ['Under 5s, 4', '4', 'Under 5s'], ['Under 5s (4)', '4', 'Under 5s'], ['Under 5s: 4', '4', 'Under 5s'], ['Under 5s, 4 children', '4', 'Under 5s'], ['Under 5s, 4', 'fewer than 10', 'Under 5s'], ['Under 5s, 3 of 4', '4', 'Under 5s'],
      ['Under 5s, 75%', '4', 'Under 5s'], ['Under 5s (0.75)', '4', 'Under 5s'], ['Grade 3, 4', '4', 'Grade 3'], ['Grade: 3, 4', '4', 'Grade: 3'],
      ['Under 5s, 0,75', '4', 'Under 5s'], ['Under 5s - 75%', '4', 'Under 5s'], ['Under 5s — 0.75', '4', 'Under 5s'], ['Under 5s – 0,75', '4', 'Under 5s'], ['Under 5s - 4', '4', 'Under 5s'],
      // Another number is a part of the name, and so is one that no mark parts from it.
      ['Grade 3, 4', '7', 'Grade 3, 4'], ['BMI over 18.5', '4', 'BMI over 18.5'], ['Dose: 2.5 mg', '4', 'Dose: 2.5 mg'], ['Dose: 2.5 mg, 4', '4', 'Dose: 2.5 mg'], ['Kampala, 2024,2025', '4', 'Kampala, 2024,2025'], ['Women over 60 - 75%', '4', 'Women over 60'], ['Ages 5-9 - 0.75', '4', 'Ages 5-9'], ['Babies,4 children,100', '4', 'Babies'], ['BMI 18.5 - 25.5', '4', 'BMI 18.5 - 25.5'], ['Income over 1,200', '4', 'Income over 1,200'], ['Income, 1,200 and more', '4', 'Income, 1,200 and more'], ['Ages 5-9', '9', 'Ages 5-9'], ['Children, under 5', '5', 'Children, under 5'], ['Women, rural', '4', 'Women, rural'],
    ] as const) expect(beforeNumbers(group, cases), `${group} with ${cases}`).toBe(name);
  });
  it('lose a result from their name in every common way of writing one, with an empty box and with a small number in it', () => {
    const cut: Array<[string, string]> = [
      ['Women 75%', 'Women'], ['Women F1 0.81', 'Women F1'], ['Women = 75%', 'Women'], ['Women, sensitivity = 0.81', 'Women'], ['Women AUC=0.9', 'Women AUC'],
      ['Women–75%', 'Women'], ['Women, 75-80%', 'Women'], ['Women 75% to 80%', 'Women'], ['Women 0.75-0.87', 'Women'], ['Women, over 75% correct', 'Women'], ['Women, at least 80%', 'Women'],
      ['Women, .81', 'Women'], ['Women 81 percent', 'Women'], ['Women, 81 per cent', 'Women'],
    ];
    for (const [name, left] of cut) for (const cases of ['', '4']) expect(beforeNumbers(name, cases), `${name} | ${cases}`).toBe(left);
    for (const name of ['BMI over 18.5', 'BMI 18.5 - 25.5', 'BMI 18.5 to 25', 'Aged 18-25', 'Under 5s', 'Grade 3', 'Farms of 1,200 hectares']) for (const cases of ['', '4']) expect(beforeNumbers(name, cases), `${name} | ${cases}`).toBe(name);
  });

  it('print a figure in a document only beside a number of cases of 10 or more', () => {
    const q = { id: 'Q', answerParts: [{ id: 'groups', type: 'text', readingLabel: 'Groups compared' }] } as unknown as LoadedQuestion;
    const lines = (groups: string) => allPartLines({ row: { id: 'v', status: 'done', partCodes: {}, partTexts: JSON.stringify({ groups }) } as unknown as DecisionVersionRow, own: q, asked: q, textsErasedOn: null }).lines;
    const none = 'number of cases not recorded';
    expect(lines('Men\t530\t0.88\nMen\t10\t0.8\nGrade 3, 4\t40\t0.8\nMen\t\t0.88\nWomen, 71 of 100\t\t\nUnder 5s, 3 of 4\t\t\nTwins\t\t75% (3/4)\nGrade 3, 4\t\t0.8\n\t\t0.7\nWomen, rural\t\t\nBoys\t7\t0.9\nBoys\t0\tnone reached\nBoys\tfewer than 10\t0.9\nUnder 5s, 3 of 4\t4\t\nTwins (n = 4), 75%\t4\t0.75\nHosts, 75%\t4\t\nWomen, rural\t4\t')).toEqual([[
      'Groups compared:', 'Men (530 cases): 0.88', 'Men (10 cases): 0.8', 'Grade 3, 4 (40 cases): 0.8',
      `Men (${none}): figure not printed`, `Women (${none}): figure not printed`, `Under 5s (${none}): figure not printed`, `Twins (${none}): figure not printed`, `Grade 3 (${none}): figure not printed`, `Group not named (${none}): figure not printed`,
      // A group that could not be measured holds no figure to leave out.
      `Women, rural (${none}): no figure recorded`,
      'Boys (fewer than 10 cases): figure not printed', 'Boys (fewer than 10 cases): figure not printed', 'Boys (fewer than 10 cases): figure not printed',
      // Neither the small number nor a figure stays in the name. Where one was cut, the line does not say that none was recorded.
      'Under 5s (fewer than 10 cases): figure not printed', 'Twins (fewer than 10 cases): figure not printed', 'Hosts (fewer than 10 cases): figure not printed', 'Women, rural (fewer than 10 cases): no figure recorded',
    ].join('\n')]);
  });

  it('pasted from a spreadsheet fill the boxes from where they were pasted, and replace nothing', () => {
    const none = readGroups('');
    expect(pasteRows(none, 0, 'group', 'Women\t412\t0.91\r\nMen\t530\t0.88\r\n')).toEqual({ rows: readGroups('Women\t412\t0.91\nMen\t530\t0.88'), last: 1 });
    // A column of numbers beside names that are there already.
    expect(pasteRows(readGroups('Women\t\t\nMen\t\t'), 0, 'cases', '412\n530\n')).toEqual({ rows: readGroups('Women\t412\t\nMen\t530\t'), last: 1 });
    // Lines of a text: a comma or a semicolon before a number parts them. A name keeps its comma.
    expect(pasteRows(none, 0, 'group', 'Refugees, 7, 0.42\nHosts, 530, 0.88')).toEqual({ rows: readGroups('Refugees\t7\t0.42\nHosts\t530\t0.88'), last: 1 });
    expect(pasteRows(none, 0, 'group', 'Refugees; 7; 0,42\nHosts; 530; 0,88')).toEqual({ rows: readGroups('Refugees\t7\t0,42\nHosts\t530\t0,88'), last: 1 });
    // A comma inside a number is no mark: the line stays whole, and nothing is split into wrong numbers.
    for (const list of ['Refugees, 1,200\nWomen, 3,450', 'Refugees, 0,42\nWomen, 0,51', 'Refugees,1,200\nWomen,3,450']) {
      expect(pasteRows(none, 0, 'group', list)?.rows.slice(0, 2).map((r) => [r.group, r.cases, r.figure]), list).toEqual(list.split('\n').map((l) => [l, '', '']));
    }
    expect(pasteRows(none, 0, 'group', 'Refugees, 7, 0,42\nHosts, 530, 0,88')).toEqual({ rows: readGroups('Refugees\t7\t0,42\nHosts\t530\t0,88'), last: 1 });
    expect(pasteRows(none, 0, 'group', 'Women, rural\nWomen, urban')).toEqual({ rows: readGroups('Women, rural\t\t\nWomen, urban\t\t'), last: 1 });
    // As a file of values has them, without spaces: only where a point shows that no comma is a decimal one.
    expect(pasteRows(none, 0, 'group', 'Women,100,0.8\nUnder 5s,4,0.75')).toEqual({ rows: readGroups('Women\t100\t0.8\nUnder 5s\t4\t0.75'), last: 1 });
    expect(pasteRows(none, 0, 'group', 'Over 60, 40, 0.8\nAges 5-9, 120, 0.9')).toEqual({ rows: readGroups('Over 60\t40\t0.8\nAges 5-9\t120\t0.9'), last: 1 });
    // A line of headings above them keeps its words, in a row of its own.
    expect(pasteRows(none, 0, 'group', 'Group,n,accuracy\nWomen,100,0.8\nUnder 5s,4,0.75')).toEqual({ rows: readGroups('Group,n,accuracy\t\t\nWomen\t100\t0.8\nUnder 5s\t4\t0.75'), last: 2 });
    const names = Array.from({ length: 20_000 }, () => 'Women').join('\n');
    const start = performance.now(); expect(pasteRows(none, 0, 'group', names)?.last).toBe(19_999); expect(performance.now() - start).toBeLessThan(5_000);
    // Years, one name twice and a number of thousands show that these are no numbers of cases.
    for (const list of ['Kampala, 2024, 0.8\nGulu, 2025, 0.7', 'Children, 5\nChildren, 10', 'Health centre, 3\nHealth centre, 4', 'Women,1,200.5\nMen,2,300.5']) expect(pasteRows(none, 0, 'group', list), list).toEqual({ rows: list.split('\n').map((group) => ({ group, cases: '', figure: '' })), last: 1 });
    expect(pasteRows(none, 0, 'group', 'Women, 2000, 0.8\nMen, 40, 0.7')?.rows[0].cases).toBe('2000');
    // Lines that can mean something else stay whole, in the box of the name. The notice under each asks for its number.
    for (const list of ['Women, 71 of 100\nUnder 5s, 3 of 4', 'Clinic (1 of 3)\nClinic (2 of 3)', 'Women,71,5%\nMen,60,2%', 'Women, 71 of 1 200\nMen, 60 of 1 300', 'Grade 3, 4\nGrade 5, 6', 'Grade 3, 4, 5\nGrade 6, 7, 8', 'Grade 3, 4\nGrade 5, 6, 7', 'Women 2\nMen, 40, 0.5\nBoys, 50, 0.6']) {
      expect(pasteRows(none, 0, 'group', list), list).toEqual({ rows: list.split('\n').map((group) => ({ group, cases: '', figure: '' })), last: list.split('\n').length - 1 });
    }
    // A box in the way: new rows, below the one it was pasted in.
    expect(pasteRows(readGroups('Women\t412\t\nMen\t530\t'), 0, 'group', 'Boys\t12\nGirls\t14')).toEqual({ rows: readGroups('Women\t412\t\nBoys\t12\t\nGirls\t14\t\nMen\t530\t'), last: 2 });
    // More columns than boxes: nothing is dropped.
    expect(pasteRows(none, 0, 'cases', '412\t0.91\t0.88 to 0.94')).toEqual({ rows: readGroups('\t412\t0.91 0.88 to 0.94'), last: 0 });
    for (const one of ['Women', 'Women\n', '', '\n\t\n']) expect(pasteRows(none, 0, 'group', one), JSON.stringify(one)).toBeNull();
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

  it('say that a small group prints without its number and figure once the number is typed, and take it', () => {
    render(<Held start={'Women\t12\t0.8'} />);
    const said = () => row(1).getByRole('status').textContent;
    fireEvent.change(box(1, C.cases), { target: { value: '1' } });
    expect(said()).toBe('');
    fireEvent.change(box(1, C.cases), { target: { value: '120' } });
    fireEvent.blur(box(1, C.cases));
    expect(said()).toBe('');
    fireEvent.change(box(1, C.cases), { target: { value: '7' } });
    fireEvent.blur(box(1, C.cases));
    expect(said()).toBe(C.small('Women'));
    expect(document.getElementById(box(1, C.cases).getAttribute('aria-describedby') ?? '')?.textContent).toBe(C.small('Women'));
    expect(last).toBe('Women\t7\t0.8');
  });

  it('ask for the number of cases where a figure stands behind the name, once the box is left', () => {
    render(<Held start="" />);
    const said = () => row(1).getByRole('status').textContent;
    fireEvent.change(box(1, C.group), { target: { value: 'Under 5s, 3 of 4' } });
    expect(said()).toBe('');
    fireEvent.blur(box(1, C.group));
    expect(said()).toBe(C.noCases('Under 5s'));
    expect(document.getElementById(box(1, C.cases).getAttribute('aria-describedby') ?? '')?.textContent).toBe(C.noCases('Under 5s'));
    expect(last).toBe('Under 5s, 3 of 4\t\t');
    fireEvent.change(box(1, C.cases), { target: { value: '40' } });
    fireEvent.blur(box(1, C.cases));
    expect(said()).toBe('');
  });

  it('ask for the number of cases beside any figure, at the box for it, and once the box of the figure is left', () => {
    render(<Held start={'Twins\t\t'} />);
    const said = () => row(1).getByRole('status').textContent;
    fireEvent.change(box(1, C.figure), { target: { value: '75%' } });
    expect(said()).toBe('');
    fireEvent.blur(box(1, C.figure));
    expect(said()).toBe(C.noCases('Twins'));
    const described = (label: string) => (box(1, label).getAttribute('aria-describedby') ?? '').split(' ').some((x) => document.getElementById(x)?.textContent === said());
    expect([C.group, C.cases, C.figure].map(described)).toEqual([false, true, false]);
    fireEvent.change(box(1, C.cases), { target: { value: '4' } });
    fireEvent.blur(box(1, C.cases));
    expect(said()).toBe(C.small('Twins'));
    expect([C.group, C.cases, C.figure].map(described)).toEqual([false, true, false]);
    fireEvent.change(box(1, C.cases), { target: { value: '40' } });
    fireEvent.blur(box(1, C.cases));
    expect(said()).toBe('');
  });
  it('keep the notice on a small number while the name beside it is typed', () => {
    render(<Held start={'Women\t4\t0.8'} />);
    fireEvent.change(box(1, C.group), { target: { value: 'Women, rural' } });
    expect(row(1).getByRole('status').textContent).toBe(C.small('Women, rural'));
  });

  it('remove the row that was asked for and leave the others as they are', () => {
    render(<Held start={'Women\t12\t0.8\nMen\t30\t0.7\nBoys\t15\t0.6'} />);
    fireEvent.click(screen.getByRole('button', { name: C.removeOf('Men') }));
    expect(last).toBe('Women\t12\t0.8\nBoys\t15\t0.6');
    expect(document.activeElement).toBe(box(1, C.group));
  });

  it('keep all that is typed, and count it as the other texts are counted', () => {
    render(<Held start={'Women\t12\t0.8'} />);
    for (const label of [C.group, C.cases, C.figure]) expect(box(1, label).maxLength, label).toBe(-1);
    expect(screen.getByText(reasonCount(12)).className).toBe('ui-count');
    fireEvent.change(box(1, C.group), { target: { value: 'x'.repeat(4_000) } });
    expect(screen.getByText(reasonCount(4_007)).className).toBe('ui-count ui-count--over');
  });

  it('take a table that is pasted, with the focus in its last row', () => {
    render(<Held start="" />);
    expect(fireEvent.paste(box(1, C.group), { clipboardData: { getData: () => 'Women\t412\t0.91\nRefugees\t7\t0.42' } })).toBe(false);
    expect(last).toBe('Women\t412\t0.91\nRefugees\t7\t0.42');
    expect(document.activeElement).toBe(box(2, C.group));
    expect(row(2).getByRole('status').textContent).toBe(C.small('Refugees'));
    // A single value is the browser's to paste.
    expect(fireEvent.paste(box(1, C.group), { clipboardData: { getData: () => 'Women' } })).toBe(true);
  });

  it('go to the next box on Enter, and never save the answer by it', () => {
    render(<Held start={'Women\t12\t0.8\nMen\t30\t0.7'} />);
    box(1, C.figure).focus();
    expect(fireEvent.keyDown(box(1, C.figure), { key: 'Enter' })).toBe(false);
    expect(document.activeElement).toBe(box(2, C.group));
    fireEvent.keyDown(box(2, C.group), { key: 'Enter' });
    expect(document.activeElement).toBe(box(2, C.cases));
    fireEvent.keyDown(box(2, C.figure), { key: 'Enter' });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: C.add }));
    expect(last).toBe('Women\t12\t0.8\nMen\t30\t0.7');
  });

  const field = (groups: string, extra: { errors?: { field: string; message: string }[]; disabled?: boolean } = {}) => render(
    <AnswerPartFields parts={q.answerParts!} value={{ codes: {}, texts: { groups } }} errors={extra.errors ?? []} disabled={extra.disabled ?? false} prints={undefined} onChange={() => {}} />);

  it('are what the form shows for this part, with a refused number marked and led to', () => {
    const typed = 'Women\t120\t\nMen\tabout 40\t\nOther\tmany\t';
    field(typed, { errors: [{ field: 'parts.groups', message: 'Type a number.' }] });
    expect(box(1, C.cases).getAttribute('aria-invalid')).toBeNull();
    for (const n of [2, 3]) {
      expect(box(n, C.cases).getAttribute('aria-invalid')).toBe('true');
      expect(document.getElementById(box(n, C.cases).getAttribute('aria-describedby') ?? '')?.textContent).toBe('Type a number.');
    }
    expect(fieldTarget('parts.groups', q as never, typed)).toBe(box(2, C.cases).id);
    expect(fieldTarget('parts.groups', q as never, 'Women\t120\t')).toBe(box(1, C.group).id);
  });

  it('are closed while the form is', () => {
    field('Women\t12\t\nMen\t30\t', { disabled: true });
    const group = screen.getByRole('group', { name: 'Which groups did you compare?' });
    const controls = [...group.querySelectorAll<HTMLInputElement | HTMLButtonElement>('input, button')];
    expect(controls).toHaveLength(9);
    expect(controls.every((c) => c.disabled)).toBe(true);
  });
});
