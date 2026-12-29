import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT } from './helpers/repo-files';

/**
 * The deployment runbook is followed again for each release, and a section for a new release is written from the last one. A
 * heading or a step label that names a calendar date is then copied with a day that has passed. The day of a deploy is
 * written "Deploy day". A sentence may still say when something happened.
 */
const RUNBOOK = 'docs/runbooks/deployment.md';
const MONTH = '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';
const DATE = new RegExp(
  `\\b\\d{4}-\\d{2}-\\d{2}\\b|\\b\\d{1,2}(?:st|nd|rd|th)? ${MONTH}\\b|\\b${MONTH} \\d{1,2}\\b|\\b(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day\\b`,
);

/** The headings, the lines that are one bold label, and the bold "Step ..." openings of `text` that name a date. */
export function datedLabels(text: string): string[] {
  const out: string[] = [];
  let fence = false;
  text.split('\n').forEach((line, i) => {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence;
    if (fence) return;
    const label = /^#{1,6} .+$/.exec(line)?.[0] ?? /^\s*(?:[-*]|\d+\.)?\s*\*\*(.+?)\*\*[.:]?\s*$/.exec(line)?.[1] ?? /^\s*(?:[-*]|\d+\.)?\s*\*\*(Step .+?)\*\*/.exec(line)?.[1];
    if (label !== undefined && DATE.test(label)) out.push(`${i + 1}: ${label}`);
  });
  return out;
}

describe('the deployment runbook names no calendar date in a heading or a step label', () => {
  it.each([
    '### 8.9 The release of 14 January 2027',
    '**Deploy day (Monday 2 November, or Tuesday 3 November), by 14:00**',
    '**Step 4f (2026-11-02).** Estimate: 13:30.',
    '- **Friday, before noon**',
  ])('finds %s', (line) => {
    expect(datedLabels(`text\n${line}\n`)).toHaveLength(1);
  });

  it.each([
    '**Deploy day, by 14:00**',
    '**v0.6.2.** v0.6.1 was tagged on 12 November 2026 and was not deployed.',
    '**A host built from this section between 8 October and 18 December 2026** appended the line.',
    '### 8.9 You may deploy when 3 marks are set',
    '```\n# taken 2026-11-02\n```',
  ])('leaves %s', (line) => {
    expect(datedLabels(`text\n${line}\n`)).toEqual([]);
  });

  it('finds none in the runbook', () => {
    expect(datedLabels(readFileSync(join(ROOT, RUNBOOK), 'utf8'))).toEqual([]);
  });
});
