import { beforeAll, describe, expect, it } from 'vitest';
import { summaryPage } from '@/lib/documents/render/summaryPage';
import { renderWorkingReportPdf } from '@/lib/documents/render/workingReport';
import type { WorkingReportPageOne } from '@/lib/documents/workingReport';
import { pdfPageRuns } from '../helpers/pdfText';

/**
 * FR-DOC-09, page 1: a heading or a question never stands alone at the foot of a page, a short entry is not cut in two, and an entry
 * longer than a page goes on over the next one. react-pdf draws an unbreakable box that is taller than the page over itself.
 */
const words = (n: number, w: string): string => w.repeat(Math.ceil(n / w.length)).slice(0, n).trim();
const row = (n: number, stage: string, reason: number) => ({
  stage, questionId: `Q-PP-${10 + n}`, questionText: words(170, 'does the team write this down '), questionWhenAnswered: false, answer: 'Yes', result: `What the comparison showed: result ${n}.`,
  notes: reason === 0 ? undefined : [`Listed by mistake, entry ${n}.`, `Reason: ${words(reason, 'reasons of a team ')}`, `End of entry ${n}.`],
});
const page = (filler: number, reason: number): WorkingReportPageOne => ({
  takenAt: '2026-12-31T08:00:00.000Z', omittedAnswers: 0, controlsShown: false, nextSteps: [], riskAccepted: [],
  mustHaves: [{ stage: 'pre-processing', questions: Array.from({ length: filler }, (_, i) => ({ number: `Q-PP-${i}`, text: 'filler' })) }],
  inPlace: [row(1, 'pre-processing', reason), row(2, 'in-processing', reason), row(3, 'post-processing', reason)],
  doesNotApply: [{ stage: 'pre-processing', questionId: 'Q-PP-40', questionText: words(170, 'does this apply here '), questionWhenAnswered: false, answer: 'Not applicable', why: words(300, 'why it does not ') }],
} as unknown as WorkingReportPageOne);

/** The runs of each page that belong to the flow: what stands on every page is the head and the foot. */
async function flowOf(summary: WorkingReportPageOne): Promise<string[][]> {
  const { pdf } = await renderWorkingReportPdf([summaryPage(summary, { organisationName: 'O', projectName: 'P' })], 'Working report');
  const pages = pdfPageRuns(pdf).map((runs) => runs.map((r) => r.trim()).filter((r) => r !== ''));
  return pages.map((runs) => runs.filter((r) => !/^Page \d+/.test(r) && !(pages.length > 1 && pages.every((p) => p.includes(r)))));
}

describe('page breaks of page 1 of the working report', () => {
  const seen = new Map<number, string[][][]>();
  const FILLERS = Array.from({ length: 34 }, (_, i) => i + 6);
  beforeAll(async () => {
    for (const reason of [0, 300, 1500]) { const all: string[][][] = []; for (const f of FILLERS) all.push(await flowOf(page(f, reason))); seen.set(reason, all); }
  }, 120_000);

  it.each([0, 300, 1500])('keep a heading, and a question, with what follows it (a reason of %i characters)', (reason) => {
    const alone: string[] = [];
    let breaks = 0;
    seen.get(reason)!.forEach((pages, n) => pages.slice(0, -1).forEach((runs) => {
      breaks += 1;
      const last = runs.at(-1) ?? '';
      if (!/filler|result|entry|reasons|team|answer|why|not \w|apply\b|Yes|Not applicable/i.test(last) || /^(Q-PP-1\d|Q-PP-40)|write this down/.test(last)) alone.push(`${FILLERS[n]} lines: ${last}`);
    }));
    expect(breaks).toBeGreaterThan(20);
    expect(alone).toEqual([]);
  });

  it('do not cut a short entry in two', () => {
    const cut: string[] = [];
    seen.get(300)!.forEach((pages, n) => pages.forEach((runs) => {
      for (const e of [1, 2, 3]) if (runs.some((r) => r.includes(`Listed by mistake, entry ${e}.`)) !== runs.some((r) => r.includes(`End of entry ${e}.`))) cut.push(`${FILLERS[n]} lines: entry ${e}`);
    }));
    expect(cut).toEqual([]);
  });

  it('carry an entry longer than a page over to the next', async () => {
    const pages = await flowOf(page(6, 6000));
    const withReason = pages.filter((runs) => runs.some((r) => r.includes('reasons of a team')));
    // Three reasons of 6,000 characters do not fit on fewer pages; a box drawn over itself makes three pages of it, one for each.
    const lines = pages.map((runs) => runs.filter((r) => r.includes('of a team')).length);
    expect(withReason.length).toBeGreaterThan(3);
    expect(Math.max(...lines)).toBeLessThan(60);
  });
});
