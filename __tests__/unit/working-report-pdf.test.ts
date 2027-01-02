import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { DocumentType, Stage } from '@/types/record';
import { loadContent } from '@/lib/content/loader';
import { publicOrigin } from '@/lib/publicOrigin';
import { summaryPage } from '@/lib/documents/render/summaryPage';
import { loadFieldMap } from '@/lib/documents/fieldMaps';
import { DOCUMENT_TITLES, GATE_DERIVED_NA, SEALED_NOTE, STATEMENT, CONTROLS_AFTER_APPROVAL, draftLine, sealedNote, WORKING_REPORT_PAGE } from '@/lib/documents/copy';
import { resolveFields } from '@/lib/documents/resolve';
import { draftSnapshot } from '@/lib/data/documents';
import { buildWorkingReportSummary, workingReportPages } from '@/lib/documents/workingReport';
import { RENDERERS, type RenderInput, type ResolvedField } from '@/lib/documents/render';
import { fieldDocumentPage } from '@/lib/documents/render/frame';
import { composeWorkingReport, renderWorkingReportPdf } from '@/lib/documents/render/workingReport';
import { claimMatches } from '@/lib/claims/pattern';
import { answerLabel } from '@/lib/question/answerWords';
import { pdfPageRuns } from '../helpers/pdfText';
import { REVIEWED_CLAIM_NAMES } from '../helpers/frameworkNames';
import { allowListedQuestionTexts } from '../helpers/contentQuestions';
import { contentWith } from '../helpers/contentWith';
import { TAKEN, decisionOf, findingOf, fullRecord, recordOf } from '../helpers/draftRecord';

/**
 * The draft working report as a PDF: a draft must survive a printout or a
 * screenshot of ONE page without being mistakable for sealed. The running content of the unit tests is the 0.0.1 fixture.
 */

const running = loadContent('0.0.1-fixture');
const recorded = loadContent('0.0.2-fixture');
const LINE = draftLine(TAKEN);
const squash = (s: string): string => s.replace(/\s+/g, ' ');
/** The issued STAMP form (`${title}, issued <UTC second>`), the sealed notes, and any fingerprint: what a draft must never print. */
const ISSUED_STAMP = /, issued \d{1,2} [A-Z][a-z]{2} \d{4} \d\d:\d\d:\d\d UTC/;
const FINGERPRINT = /\b[0-9a-f]{16,}\b|Fingerprint/i;

function assertNotSealed(label: string, text: string): void {
  const t = squash(text);
  expect(t, `${label}: issued stamp`).not.toMatch(ISSUED_STAMP);
  expect(t, `${label}: sealed note`).not.toContain(SEALED_NOTE);
  expect(t, `${label}: sealed note, plural`).not.toContain(sealedNote(2));
  expect(t, `${label}: fingerprint`).not.toMatch(FINGERPRINT);
}

describe('anti-goal 1: a draft PDF cannot be mistaken for a sealed one (FR-DOC-09 clause 4)', () => {
  it('anti-goal 1: every page of a draft PDF carries the draft line, in the header and in the footer', async () => {
    const r = fullRecord(running);
    const card = await renderWorkingReportPdf(composeWorkingReport(r, running, 'data_card').pages, DOCUMENT_TITLES.data_card);
    const cardPages = pdfPageRuns(card.pdf);
    expect(cardPages.length, 'the data card runs to at least three pages').toBeGreaterThanOrEqual(3);
    for (const [i, p] of cardPages.entries()) {
      expect(p, `data card page ${i + 1} header`).toContain(LINE);
      expect(p.some((run) => run.includes(`${DOCUMENT_TITLES.data_card} · ${LINE}`)), `data card page ${i + 1} footer`).toBe(true);
    }

    const all = composeWorkingReport(r, running, 'all');
    const report = await renderWorkingReportPdf(all.pages, all.title);
    const pages = pdfPageRuns(report.pdf);
    expect(pages.length).toBeGreaterThan(cardPages.length);
    expect(pages.every((p) => p.includes(LINE))).toBe(true);
    expect(pages.every((p) => p.some((run) => run.includes(`· ${LINE}`)))).toBe(true);
  });

  it('anti-goal 1: a draft PDF has no fingerprint, no issued stamp, no sealed note', async () => {
    const r = fullRecord(running);
    for (const part of ['all', 'summary', 'data_card', 'model_card', 'mitigation_plan:pre-processing'] as const) {
      const { pages, title } = composeWorkingReport(r, running, part);
      const { pdf, plainText } = await renderWorkingReportPdf(pages, title);
      assertNotSealed(`${part} pdf`, pdfPageRuns(pdf).flat().join(' '));
      assertNotSealed(`${part} text`, plainText);
      expect(plainText, part).toContain(LINE);
    }
  });

  it('the draft footer is the title, the draft line and the statement; the draft header is the draft line alone', () => {
    const map = loadFieldMap('data_card');
    const input: RenderInput = { map, fields: [], stamp: { kind: 'draft', takenAt: TAKEN, omitted: 0 }, organisationName: 'Org', projectName: 'Project' };
    const { plainText } = fieldDocumentPage(input, 'Data card');
    expect(plainText.split('\n')[0]).toBe(LINE);
    expect(plainText.trimEnd().split('\n').slice(-2)).toEqual([`Data card · ${LINE}`, STATEMENT]);
  });
});

/**
 * The labels and sections of the first six fields when `issued-baseline.json` was captured. The case below compares the renderer with that
 * capture, so its fields are those: the maps' own words may change (they did on 25 Dec 2026), and the fixture is never regenerated for it.
 */
const CAPTURED: Record<'data_card' | 'mitigation_plan', Array<[fieldId: string, label: string, section: string]>> = {
  data_card: [
    ['DC-01', 'Purpose: why was this dataset created?', 'Motivation'], ['DC-02', 'Creators', 'Motivation'], ['DC-03', 'Funding source', 'Motivation'],
    ['DC-04', 'What do the instances represent?', 'Composition'], ['DC-05', 'Total instance count', 'Composition'], ['DC-06', 'Data types included', 'Composition'],
  ],
  mitigation_plan: [
    ['MP-01', 'Stage and review', 'Scope'], ['MP-02', 'Number of findings and mitigations', 'Scope'],
    ['MP-03', 'Open findings and their mitigations', 'Remaining risks: open findings and accepted risks'],
    ['MP-04', 'Controls the framework suggests for each open finding', 'Remaining risks: open findings and accepted risks'],
    ['MP-06', 'Accepted risks', 'Remaining risks: open findings and accepted risks'],
    ['MP-05', 'Findings closed, with their evidence', 'Findings closed by a mitigation'],
  ],
};

/** The statement in the footer when `issued-baseline.json` was captured, on one line. The owner changed it on 29 December 2026; it takes two. */
const CAPTURED_STATEMENT = "Made from this team's own records in the MAK-AI RAI Platform. It is not an ethics approval, audit, certification or compliance statement.";
const STATEMENT_LINES = ["Made from this team's own unverified records in the MAK-AI RAI Platform. MAK-AI has not checked these statements, and this document is ", 'not legal advice, an ethics approval, an audit, a certification or a compliance statement.'];

describe('issued documents are unchanged by the stamp', () => {
  const baseline = JSON.parse(readFileSync('__tests__/fixtures/render/issued-baseline.json', 'utf8')) as Record<string, { plainText: string; pages: string[][] }>;
  for (const type of ['data_card', 'mitigation_plan'] as const) {
    it(`issued documents render exactly as before (${type}): plain text and printed runs equal those captured before the change, but for the statement`, async () => {
      const map = loadFieldMap(type);
      const fields: ResolvedField[] = CAPTURED[type].map(([fieldId, label, section], i) => ({
        fieldId, label, section, text: i === 2 ? null : `Answer ${i} for ${fieldId}`, provenance: i % 2 ? 'From Q-PP-12 v1.' : '',
      }));
      const seals = [{ sealId: 's1', sealNumber: 2, reviewId: 'r1', reviewName: 'Pre-processing review 1', fingerprint: 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90' }];
      const r = await RENDERERS[type]!({ map, fields, stamp: { kind: 'issued', issuedAt: '2026-11-03T10:42:07.000Z', seals }, organisationName: 'Org', projectName: 'Project' });
      expect(baseline[type].plainText.split(CAPTURED_STATEMENT)).toHaveLength(2);
      expect(r.plainText).toBe(baseline[type].plainText.replace(CAPTURED_STATEMENT, STATEMENT));
      expect(STATEMENT_LINES.join('')).toBe(STATEMENT);
      for (const runs of baseline[type].pages) expect(runs.filter((run) => run === CAPTURED_STATEMENT)).toHaveLength(1);
      expect(pdfPageRuns(r.pdf)).toEqual(baseline[type].pages.map((runs) => runs.flatMap((run) => (run === CAPTURED_STATEMENT ? STATEMENT_LINES : [run]))));
    });
  }
});

describe('the whole report', () => {
  it('no draft text of a fully answered fixture report matches the claims pattern', async () => {
    const r = fullRecord(running);
    const all = composeWorkingReport(r, running, 'all');
    const { pdf, plainText } = await renderWorkingReportPdf(all.pages, all.title);
    // The statement names what the document is not, as document-render.test.ts strips it before the same check. The framework's own wording is
    // source text printed verbatim: the reviewed area and control names (as mitigation-plan.test.ts exempts them) and the question stems
    // allowed in claim-allowlist.json; any claim outside them counts.
    const allowed = JSON.parse(readFileSync('__tests__/lint/claim-allowlist.json', 'utf8')) as unknown[];
    const source = [...REVIEWED_CLAIM_NAMES, ...allowListedQuestionTexts(allowed, '__tests__/fixtures/content')].sort((a, b) => b.length - a.length);
    const outside = (t: string) => claimMatches(source.reduce((rest, w) => rest.split(w).join(' '), t));
    const text = plainText.replaceAll(STATEMENT, '');
    // A question can go on over a page break, where the foot of the one page and the draft line of the next stand in it.
    const foot = /(?:[A-Z][a-z ]+ \u00b7 )?Draft \u00b7 from answers as of \d+ \w+ \d+, \d\d:\d\d EAT/g;
    const printed = squash(squash(pdfPageRuns(pdf).flat().join(' ')).replaceAll(STATEMENT, '').replace(foot, ''));
    expect(outside(text)).toEqual([]);
    expect(outside(printed)).toEqual([]);
    expect(outside('A model that fails safely.')).not.toEqual([]);   // the check is live
    // It is the whole report: page 1, both cards and a plan for each of the three stages.
    for (const heading of ['Where this project stands', DOCUMENT_TITLES.data_card, DOCUMENT_TITLES.model_card]) expect(plainText).toContain(heading);
    expect(plainText.match(/^Mitigation plan$/gm)).toHaveLength(3);
  });

  it('the part order is defined once, in the render-free module: page 1, data card, model card, then a plan for each stage with answers', () => {
    const one = recordOf(running, { 'in-processing': { decisions: [decisionOf(running, 'Q-IP-01', 'done')] } });
    const none = recordOf(running, {});
    const full = fullRecord(running);
    expect(workingReportPages(full, 'all')).toEqual([
      { kind: 'summary' },
      { kind: 'document', documentType: 'data_card', reviewStage: 'pre-processing' },
      { kind: 'document', documentType: 'model_card', reviewStage: 'in-processing' },
      ...(['pre-processing', 'in-processing', 'post-processing'] as Stage[]).map((reviewStage) => ({ kind: 'document', documentType: 'mitigation_plan' as DocumentType, reviewStage })),
    ]);
    expect(workingReportPages(one, 'all').map((p) => (p.kind === 'summary' ? 'summary' : `${p.documentType}:${p.reviewStage}`))).toEqual([
      'summary', 'data_card:pre-processing', 'model_card:in-processing', 'mitigation_plan:in-processing',
    ]);
    expect(workingReportPages(none, 'all')).toHaveLength(3);
    expect(workingReportPages(full, 'summary')).toEqual([{ kind: 'summary' }]);
    expect(workingReportPages(full, 'model_card')).toEqual([{ kind: 'document', documentType: 'model_card', reviewStage: 'in-processing' }]);
    expect(workingReportPages(none, 'mitigation_plan:post-processing')).toEqual([{ kind: 'document', documentType: 'mitigation_plan', reviewStage: 'post-processing' }]);
  });

  it('the composer takes the running content: a recorded (older) content version is refused', () => {
    const r = fullRecord(running);
    expect(recorded.contentHash).not.toBe(running.contentHash);
    expect(() => composeWorkingReport(r, running, 'all')).not.toThrow();
    expect(() => composeWorkingReport(r, recorded, 'all')).toThrow(/running content/);
  });

  it('page 1 and each draft plan are built from the same record: the plan prints the title page 1 lists', () => {
    const r = recordOf(running, {
      'pre-processing': { decisions: [decisionOf(running, 'Q-PP-09', 'partly')], findings: [findingOf({ id: 'f-09', stage: 'pre-processing', source: 'shortfall', questionId: 'Q-PP-09' })] },
    });
    const title = buildWorkingReportSummary(r, running).nextSteps[0].items[0].title;
    const plan = resolveFields({ ...loadFieldMap('mitigation_plan'), fields: loadFieldMap('mitigation_plan').fields.filter((f) => f.fieldId === 'MP-03') }, draftSnapshot(r, 'mitigation_plan', 'pre-processing'), {});
    expect(plan.fields[0].text).toContain(title);
    const { pages } = composeWorkingReport(r, running, 'all');
    const texts = pages.map((p) => p.plainText);
    expect(texts[0]).toContain(title);
    expect(texts[texts.length - 1]).toContain(title);
  });
});

describe('page 1, "Where this project stands" (FR-DOC-09 clauses 1, 2 and 7)', () => {
  it('prints how many recorded answers it could not show, only when there are some', () => {
    const base = recordOf(running, { 'pre-processing': { decisions: [decisionOf(running, 'Q-PP-12', 'done')] } });
    const [none] = composeWorkingReport(base, running, 'summary').pages;
    expect(none.plainText).not.toContain(WORKING_REPORT_PAGE.omitted(1));
    expect(none.plainText).not.toMatch(/no longer in the framework/);
    const [one] = composeWorkingReport({ ...base, omittedAnswers: 1 }, running, 'summary').pages;
    expect(one.plainText).toContain(WORKING_REPORT_PAGE.omitted(1));
    const [three] = composeWorkingReport({ ...base, omittedAnswers: 3 }, running, 'summary').pages;
    expect(three.plainText).toContain(WORKING_REPORT_PAGE.omitted(3));
    expect(WORKING_REPORT_PAGE.omitted(3)).toContain('3 recorded answers');
  });

  it('lists next steps by area, then what is in place, then what does not apply, with the question, the answer and no controls until approved', () => {
    const [p] = composeWorkingReport(fullRecord(running), running, 'summary').pages;
    const at = (s: string): number => p.plainText.indexOf(s);
    expect(at(WORKING_REPORT_PAGE.nextSteps)).toBeGreaterThan(0);
    expect(at(WORKING_REPORT_PAGE.inPlace)).toBeGreaterThan(at(WORKING_REPORT_PAGE.nextSteps));
    expect(at(WORKING_REPORT_PAGE.doesNotApply)).toBeGreaterThan(at(WORKING_REPORT_PAGE.inPlace));
    expect(p.plainText).toContain(CONTROLS_AFTER_APPROVAL);
    // The shortfall titles already hold their question's words, so no "Question:" line repeats them.
    expect(p.plainText).not.toContain(`${WORKING_REPORT_PAGE.question}:`);
  });

  it('a team finding on a question keeps the question as its own line, since its title does not say it', () => {
    const r = recordOf(running, {
      'pre-processing': { decisions: [decisionOf(running, 'Q-PP-09', 'partly')], findings: [findingOf({ id: 'f-t', stage: 'pre-processing', questionId: 'Q-PP-09', title: 'The consent forms are out of date' })] },
    });
    const [p] = composeWorkingReport(r, running, 'summary').pages;
    expect(p.plainText).toContain(`${WORKING_REPORT_PAGE.question}: ${running.questions.get('Q-PP-09')!.text}`);
    expect(p.plainText).toContain(`${WORKING_REPORT_PAGE.answer}: Partly`);
  });

  it('Task 6 fix round 1 (owner, 27 Nov 2026, "Label the old line"): a question answered under other wording is printed as "Question as worded when answered:" (owner\'s words, 27 Nov 2026)', () => {
    // The answer was saved under a version whose stem for Q-PP-09 differs from today's (cv1 holds the older wording).
    const older = { ...running, questions: new Map([...running.questions].map(([id, q]) => [id, id === 'Q-PP-09' ? { ...q, text: 'An older wording of the question?' } : q])) };
    const r = recordOf(running, {
      'pre-processing': { decisions: [decisionOf(running, 'Q-PP-09', 'partly')], findings: [findingOf({ id: 'f-t', stage: 'pre-processing', questionId: 'Q-PP-09', title: 'The consent forms are out of date' })] },
    }, { contents: new Map([['cv1', older]]) });
    const [p] = composeWorkingReport(r, running, 'summary').pages;
    expect(p.plainText).toContain('Question as worded when answered: An older wording of the question?');
    expect(p.plainText).not.toContain(`${WORKING_REPORT_PAGE.question}: An older wording`);
    expect(WORKING_REPORT_PAGE.questionWhenAnswered).toBe('Question as worded when answered');
  });

  it('ruling P113: a "Recorded as done" item saved under other wording is marked on its title line, with the saved-under stem; one saved under today\'s wording is not', () => {
    const today = running.questions.get('Q-PP-12')!.text;
    const older = { ...running, questions: new Map([...running.questions].map(([id, q]) => [id, id === 'Q-PP-12' ? { ...q, text: 'An older wording of Q-PP-12?' } : q])) };
    const done = (contents?: Map<string, typeof running>) => composeWorkingReport(
      recordOf(running, { 'pre-processing': { decisions: [decisionOf(running, 'Q-PP-12', 'done')] } }, contents === undefined ? {} : { contents }), running, 'summary',
    ).pages[0].plainText;
    const marked = done(new Map([['cv1', older]]));
    expect(marked).toContain(`Q-PP-12 ${WORKING_REPORT_PAGE.questionWhenAnswered}: An older wording of Q-PP-12?`);
    expect(marked).not.toContain(today);
    const same = done();
    expect(same).toContain(`Q-PP-12 ${today}`);
    expect(same).not.toContain(WORKING_REPORT_PAGE.questionWhenAnswered);
  });

  it('owner 29 Nov 2026: a "Doesn\'t apply" item prints its Answer line, and is marked on its title line when saved under other wording', () => {
    const today = running.questions.get('Q-PP-08')!.text;
    const older = { ...running, questions: new Map([...running.questions].map(([id, q]) => [id, id === 'Q-PP-08' ? { ...q, text: 'An older wording of Q-PP-08?' } : q])) };
    const na = (contents?: Map<string, typeof running>) => composeWorkingReport(
      recordOf(running, { 'pre-processing': { decisions: [decisionOf(running, 'Q-PP-08', 'not_applicable')] } }, contents === undefined ? {} : { contents }), running, 'summary',
    ).pages[0].plainText;
    const marked = na(new Map([['cv1', older]]));
    expect(marked).toContain(`Q-PP-08 ${WORKING_REPORT_PAGE.questionWhenAnswered}: An older wording of Q-PP-08?`);
    expect(marked).toContain(`${WORKING_REPORT_PAGE.answer}: ${answerLabel(older.questions.get('Q-PP-08')!, 'not_applicable')}`);
    expect(marked).not.toContain(today);
    const same = na();
    expect(same).toContain(`Q-PP-08 ${today}`);
    expect(same).toContain(`${WORKING_REPORT_PAGE.answer}: ${answerLabel(running.questions.get('Q-PP-08')!, 'not_applicable')}`);
    expect(same).not.toContain(WORKING_REPORT_PAGE.questionWhenAnswered);
  });

  it('owner 29 Nov 2026 ("Drop \'Answer:\' on those"): a row set from the personal data question prints its reason line and no Answer line', () => {
    const [p] = composeWorkingReport(recordOf(running, { 'pre-processing': {
      decisions: [decisionOf(running, 'Q-PP-GATE-SENSITIVE', null, { scopeAnswer: 'no' })], derived: { 'Q-PP-13': 'dv-Q-PP-GATE-SENSITIVE-1' },
    } }), running, 'summary').pages;
    const lines = p.plainText.split('\n').map((l) => l.trim());
    const at = lines.indexOf(`Q-PP-13 ${running.questions.get('Q-PP-13')!.text}`);
    expect(at).toBeGreaterThan(-1);
    expect(lines[at + 1]).toBe(GATE_DERIVED_NA);
    expect(p.plainText).not.toContain(`${WORKING_REPORT_PAGE.answer}: `);
    expect(p.plainText).not.toContain(WORKING_REPORT_PAGE.questionWhenAnswered);
  });

  it('with controls shown, page 1 prints each control under its item and links the notebook of those that have one; with the switch off it prints neither', async () => {
    // The composer takes only the running content, which has the switch off; the page is built directly from content that has it on.
    const approved = contentWith({ controlSuggestionsApproved: true });
    const r = fullRecord(approved);
    const meta = { organisationName: 'Org', projectName: 'Project' };
    const on = buildWorkingReportSummary(r, approved);
    const controls = on.nextSteps.flatMap((g) => g.items.flatMap((i) => i.controls));
    const withBook = controls.filter((c) => c.notebookHref !== null);
    const without = controls.filter((c) => c.notebookHref === null);
    expect(withBook.length, 'the fixture has a control with a released notebook').toBeGreaterThan(0);
    expect(without.length, 'and one without').toBeGreaterThan(0);

    const shown = summaryPage(on, meta);
    const pdf = (await renderWorkingReportPdf([shown], 'Working report')).pdf;
    const printed = squash(pdfPageRuns(pdf).flat().join(' '));
    const link = (href: string): string => new URL(href, publicOrigin()).toString();
    for (const c of controls) {
      expect(printed).toContain(`${c.name} (${c.id})`);
      expect(shown.plainText).toContain(`${c.name} (${c.id})`);
    }
    expect(shown.plainText).toContain(`${WORKING_REPORT_PAGE.controls}:`);
    expect(shown.plainText).not.toContain(CONTROLS_AFTER_APPROVAL);
    const annotations = [...pdf.toString('latin1').matchAll(/\/URI \(([^)]*)\)/g)].map((m) => m[1]);
    for (const c of withBook) {
      expect(annotations, `${c.id} links its notebook`).toContain(link(c.notebookHref as string));
      expect(shown.plainText).toContain(link(c.notebookHref as string));
    }
    // A control without a notebook has no address of its own.
    expect(withBook.map((c) => c.id)).not.toContain(without[0].id);

    const off = summaryPage(buildWorkingReportSummary(fullRecord(running), running), meta);
    const offPdf = (await renderWorkingReportPdf([off], 'Working report')).pdf;
    expect(off.plainText).toContain(CONTROLS_AFTER_APPROVAL);
    expect(off.plainText).not.toContain(`${WORKING_REPORT_PAGE.controls}:`);
    expect(offPdf.toString('latin1')).not.toMatch(/\/URI \(/);
    const offPrinted = squash(pdfPageRuns(offPdf).flat().join(' '));
    for (const c of controls) expect(offPrinted).not.toContain(`${c.name} (${c.id})`);
  });
});
