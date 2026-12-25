import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { AreaGroup, OpenItem, WorkingReportPageOne } from '@/lib/documents/workingReport';
import { CONTROLS_AFTER_APPROVAL, NO_RISK_AREA_GROUP, REMOVED_QUESTION_GROUP, WORKING_REPORT_PAGE as W } from '@/lib/documents/copy';
import type { Stage } from '@/types/record';
import { Summary } from '@/components/report/WorkingReportView';
import { summaryPage } from '@/lib/documents/render/summaryPage';
import { FINDINGS_COPY } from '@/lib/findings/copy';

/**
 * The working report page's page 1 on screen: the vocabulary's first-use rule for "risk area" and "control".
 * "working report" itself is defined in the page's own heading (WorkingReportView).
 */
const TAKEN = '2026-11-19T14:05:09.000Z';
const item = (n: number, controls: OpenItem['controls'] = []): OpenItem => ({
  itemId: `f${n}`, findingId: `f${n}`, stage: 'pre-processing' as Stage, questionId: `Q-${n}`, questionText: `Question ${n}?`, questionWhenAnswered: false, answer: null, title: `Open item ${n}`, alsoAreas: [], controls, noControlCovers: false, covers: true,
});
const group = (areaId: string | null, areaName: string, items: OpenItem[]): AreaGroup => ({ areaId, areaName, tier: null, controls: [], items });
const summary = (nextSteps: AreaGroup[], controlsShown: boolean): WorkingReportPageOne => ({
  takenAt: TAKEN, controlsShown, omittedAnswers: 0, omittedByStage: { 'pre-processing': 0, 'in-processing': 0, 'post-processing': 0 }, nextSteps, riskAccepted: [], inPlace: [], doesNotApply: [], mustHaves: [],
});
const render = (s: WorkingReportPageOne): string => renderToStaticMarkup(<Summary summary={s} base="/orgs/acme/projects/p1" headingId="h" />);
const tips = (h: string, id: string): number => (h.match(new RegExp(`data-definition="${id}"`, 'g')) ?? []).length;
/** The words a reader sees with every definition closed. */
const withoutTips = (h: string): string => h.replace(/<span class="ui-term-tip">.*?<\/span><\/span><\/span>/g, '').replace(/<[^>]+>/g, '');
const controls = [{ id: 'C-1', name: 'Check the sampling', notebookHref: null }];

describe('the working report page 1: first use of a defined term is defined beside it', () => {
  it('"risk area" while page 1 shows controls: the heading of the items raised with no risk area is the term, with its tip; a named area is not', () => {
    const h = render(summary([group(null, NO_RISK_AREA_GROUP, [item(1)])], true));
    expect(tips(h, 'risk-area')).toBe(1);
    expect(h).toMatch(new RegExp(`<h4><span data-term="risk-area">${NO_RISK_AREA_GROUP}</span><span class="ui-term-tip">`));
    expect(tips(render(summary([group('PP-01', 'Bias (PP-01)', [item(1)])], true)), 'risk-area')).toBe(0);
  });

  it('"risk area" in the heading of the items on removed questions is defined there, unless the heading above has defined it', () => {
    const removed = group(null, REMOVED_QUESTION_GROUP, [item(2)]);
    const alone = render(summary([removed], true));
    expect(tips(alone, 'risk-area')).toBe(1);
    expect(alone).toMatch(new RegExp(`<h4><span data-term="risk-area">${REMOVED_QUESTION_GROUP}</span><span class="ui-term-tip">`));
    const both = render(summary([group(null, NO_RISK_AREA_GROUP, [item(1)]), removed], true));
    expect(tips(both, 'risk-area')).toBe(1);
    expect(both).toMatch(new RegExp(`<h4><span data-term="risk-area">${NO_RISK_AREA_GROUP}</span><span class="ui-term-tip">`));
    expect(tips(render(summary([removed], false)), 'risk-area')).toBe(1);
  });

  it('"control" and "risk area" while page 1 hides controls: the line that says they appear later is the first use of both, each defined once, straight after its own word', () => {
    for (const groups of [[group('PP-01', 'Bias (PP-01)', [item(1)])], [group(null, NO_RISK_AREA_GROUP, [item(1)])]]) {
      const h = render(summary(groups, false));
      expect(tips(h, 'control')).toBe(1);
      expect(tips(h, 'risk-area')).toBe(1);
      const line = /<p class="report-muted">.*?<\/p>/.exec(h)?.[0] ?? '';
      expect(line).toContain('Suggested <span data-term="control">controls</span><span class="ui-term-tip">');
      expect(line).toContain(' between <span data-term="risk-area">risk areas</span><span class="ui-term-tip">');
      expect(withoutTips(line)).toBe(CONTROLS_AFTER_APPROVAL);
      expect([tips(line, 'control'), tips(line, 'risk-area')]).toEqual([1, 1]);
    }
  });

  it('"control" is defined at "No control covers this practice yet." when that line comes before every list of controls, and only once', () => {
    const NOTE = FINDINGS_COPY.areas.noControlCovers;
    const uncovered = { ...item(1), noControlCovers: true };
    const defined = `<span data-term="control">${NOTE}</span><span class="ui-term-tip">`;
    const alone = render(summary([group('PP-01', 'Bias (PP-01)', [uncovered, { ...item(2), noControlCovers: true }])], true));
    expect(tips(alone, 'control')).toBe(1);
    expect(alone.indexOf(defined)).toBeGreaterThan(alone.indexOf('Open item 1'));
    expect(alone.indexOf(defined)).toBeLessThan(alone.indexOf('Open item 2'));
    // A list after the line is not defined again; a list before it is where the term is defined.
    const listAfter = render(summary([group('PP-01', 'Bias (PP-01)', [uncovered, item(2, controls)])], true));
    expect([tips(listAfter, 'control'), listAfter.includes(defined)]).toEqual([1, true]);
    const listBefore = render(summary([group('PP-01', 'Bias (PP-01)', [item(2, controls), uncovered])], true));
    expect([tips(listBefore, 'control'), listBefore.includes(defined)]).toEqual([1, false]);
    // While page 1 hides controls, the line above the groups has defined the term.
    const hidden = render(summary([group('PP-01', 'Bias (PP-01)', [uncovered])], false));
    expect([tips(hidden, 'control'), hidden.includes(defined)]).toEqual([1, false]);
  });

  it('"control" when page 1 shows them: the first "Suggested controls" is marked once, later ones are not', () => {
    const h = render(summary([group('PP-01', 'Bias (PP-01)', [item(1, controls), item(2, controls)])], true));
    expect(tips(h, 'control')).toBe(1);
    expect(h.match(new RegExp(W.controls, 'g'))).toHaveLength(2);
    expect(h).toMatch(new RegExp(`<span data-term="control">${W.controls}</span><span class="ui-term-tip">`));
  });
});

describe('the working report page 1: the question line of an item (owner, 27 Nov 2026, "Label the old line")', () => {
  it('reads "Question as worded when answered:" only when the answer was saved under other wording than today\'s, "Question:" otherwise', () => {
    const old = render(summary([group('PP-01', 'Bias (PP-01)', [{ ...item(1), questionWhenAnswered: true }])], false));
    expect(old).toContain('Question as worded when answered: Question 1?');
    expect(old).not.toContain(`${W.question}: Question 1?`);
    const same = render(summary([group('PP-01', 'Bias (PP-01)', [item(1)])], false));
    expect(same).toContain(`${W.question}: Question 1?`);
    expect(same).not.toContain(W.questionWhenAnswered);
  });

  it('ruling P113: a "Recorded as done" item saved under other wording reads "<code> Question as worded when answered: <stem>" on its title line', () => {
    const done = (questionWhenAnswered: boolean): string => render({
      ...summary([], false), inPlace: [{ stage: 'pre-processing', questionId: 'Q-PP-12', questionText: 'An older wording?', questionWhenAnswered, answer: 'Done' }],
    });
    expect(done(true)).toContain('<span class="report-code">Q-PP-12</span> Question as worded when answered: An older wording?');
    const same = done(false);
    expect(same).toContain('<span class="report-code">Q-PP-12</span> An older wording?');
    expect(same).not.toContain(W.questionWhenAnswered);
  });

  it('owner 29 Nov 2026: a "Doesn\'t apply" item reads like a "Recorded as done" one: the marker on its title line, then its Answer line', () => {
    const na = (questionWhenAnswered: boolean): string => render({
      ...summary([], false),
      doesNotApply: [{ stage: 'pre-processing', questionId: 'Q-PP-08', questionText: 'An older wording?', questionWhenAnswered, answer: 'No register applies', why: 'Out of scope. Reason: \'Whole register used.\'' }],
    });
    const marked = na(true);
    expect(marked).toContain('<span class="report-code">Q-PP-08</span> Question as worded when answered: An older wording?');
    expect(marked).toContain(`${W.answer}: No register applies`);
    expect(marked).toContain('Out of scope. Reason: &#x27;Whole register used.&#x27;');
    const same = na(false);
    expect(same).toContain('<span class="report-code">Q-PP-08</span> An older wording?');
    expect(same).not.toContain(W.questionWhenAnswered);
  });

  it('owner 29 Nov 2026 ("Drop \'Answer:\' on those"): a gate-derived row, with no answer, prints its reason line only', () => {
    const html = render({
      ...summary([], false),
      doesNotApply: [{ stage: 'pre-processing', questionId: 'Q-PP-13', questionText: 'Is consent recorded?', questionWhenAnswered: false, answer: null, why: 'Does not apply: the team answered No to the personal data question' }],
    });
    expect(html).toContain('<span class="report-code">Q-PP-13</span> Is consent recorded?</p><p class="report-item__fact">Does not apply: the team answered No to the personal data question</p></li>');
    expect(html).not.toContain(`${W.answer}:`);
  });
});

describe('the working report page 1 with area findings (the owner, 2 Dec 2026: "Once per area"; "Say it in documents too")', () => {
  const NOTE = FINDINGS_COPY.areas.noControlCovers;
  const byArea = (items: OpenItem[]): AreaGroup => ({ ...group('PP-01', 'Bias (PP-01)', items), controls });
  const count = (h: string, s: string) => h.split(s).length - 1;

  it('on screen: the area\'s controls are listed once, after its items, and that list is the first use of "control"', () => {
    const h = render(summary([byArea([item(1), item(2)])], true));
    expect(count(h, 'data-control')).toBe(1);
    expect(count(h, W.controls)).toBe(1);
    expect(tips(h, 'control')).toBe(1);
    expect(h.indexOf('data-control')).toBeGreaterThan(h.indexOf('Open item 2'));
  });

  it('on screen: a flagged item says no control covers it; the others do not', () => {
    const h = render(summary([byArea([{ ...item(1), noControlCovers: true }, item(2)])], true));
    expect(count(h, NOTE)).toBe(1);
    expect(h.indexOf(NOTE)).toBeLessThan(h.indexOf('Open item 2'));
  });

  it('in the PDF\'s text: the area\'s controls once, after its items; the flagged item\'s sentence under it', () => {
    const { plainText } = summaryPage(summary([byArea([{ ...item(1), noControlCovers: true }, item(2)])], true), { organisationName: 'Org', projectName: 'Project' });
    expect(count(plainText, W.controls)).toBe(1);
    expect(count(plainText, 'Check the sampling (C-1)')).toBe(1);
    expect(plainText.indexOf(NOTE)).toBeGreaterThan(plainText.indexOf('Open item 1'));
    expect(plainText.indexOf(NOTE)).toBeLessThan(plainText.indexOf('Open item 2'));
    expect(plainText.indexOf(W.controls)).toBeGreaterThan(plainText.indexOf('Open item 2'));
  });

  // The screen checks `controlsShown` itself, as the PDF and StageEnd do, rather than trusting the summary
  // builder to leave the area's list empty when page 1 hides controls.
  it('on screen: page 1 hiding controls hides the area\'s list too, whatever the group holds', () => {
    const h = render(summary([byArea([item(1), item(2)])], false));
    expect(count(h, 'data-control')).toBe(0);
    expect(withoutTips(h)).toContain(CONTROLS_AFTER_APPROVAL);
  });

  // Pilot feedback (controls "wrongly attached" to one question): the area's list is set apart from
  // the last item, as S-14 sets its controls line apart; an item's own list (content without area findings) is not.
  it('on screen: the area\'s list is marked as the group\'s, apart from its items; an item\'s own list is not', () => {
    const area = render(summary([byArea([item(1), item(2)])], true));
    expect(count(area, 'class="report-item__controls report-group__controls"')).toBe(1);
    const own = render(summary([group('PP-01', 'Bias (PP-01)', [item(1, controls)])], true));
    expect(count(own, 'report-group__controls')).toBe(0);
    expect(count(own, 'class="report-item__controls"')).toBe(1);
  });

  // The area's list opens with its own small
  // heading in the screens' words, "Suggested controls", inside the group's block, and no second line with those words; an item's own list has no heading.
  it('on screen: the area\'s list has its own heading, "Suggested controls", inside its block, once; an item\'s own list has no heading', () => {
    const WAYS = FINDINGS_COPY.finding.ways;
    const h = render(summary([byArea([item(1), item(2)]), { ...byArea([item(3)]), areaId: 'PP-02', areaName: 'Fairness (PP-02)' }], true));
    expect(count(h, '<h5 class="report-group__ways">')).toBe(2);
    // The words stand once for each area: in its heading, with the list straight after it.
    expect(count(h, WAYS)).toBe(2);
    // The first of the two headings is the page's first use of "control": the term, with its definition beside it. The second is plain.
    expect(tips(h, 'control')).toBe(1);
    expect(h).toMatch(new RegExp(`<div class="report-item__controls report-group__controls"><h5 class="report-group__ways"><span data-term="control">${WAYS}</span><span class="ui-term-tip">.*?</span></h5><ul>`));
    expect(h).toContain(`<div class="report-item__controls report-group__controls"><h5 class="report-group__ways">${WAYS}</h5><ul>`);
    const own = render(summary([group('PP-01', 'Bias (PP-01)', [item(1, controls)])], true));
    expect(count(own, 'report-group__ways')).toBe(0);
    expect(count(own, WAYS)).toBe(1);
  });

  // The PDF's page 1 heads the area's list the same way, "Suggested controls" on a line of its
  // own before the controls; an item's own list opens with "Suggested controls:".
  it('in the PDF\'s text: the area\'s list opens with "Suggested controls" as its heading, once; an item\'s own list opens with "Suggested controls:"', () => {
    const WAYS = FINDINGS_COPY.finding.ways;
    const meta = { organisationName: 'Org', projectName: 'Project' };
    const { plainText } = summaryPage(summary([byArea([item(1), item(2)]), { ...byArea([item(3)]), areaId: 'PP-02', areaName: 'Fairness (PP-02)' }], true), meta);
    expect(count(plainText, WAYS)).toBe(2);
    expect(count(plainText, `\n${WAYS}\nCheck the sampling (C-1)`)).toBe(2);
    expect(count(plainText, `${W.controls}:`)).toBe(0);
    expect(plainText.indexOf(WAYS)).toBeGreaterThan(plainText.indexOf('Open item 2'));
    const own = summaryPage(summary([group('PP-01', 'Bias (PP-01)', [item(1, controls)])], true), meta).plainText;
    expect(count(own, `\n${W.controls}:\nCheck the sampling (C-1)`)).toBe(1);
    expect(count(own, WAYS)).toBe(1);
  });
});

