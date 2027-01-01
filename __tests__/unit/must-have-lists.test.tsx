import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { loadContent, questionsInStage } from '@/lib/content/loader';
import { CONTROLS_AFTER_APPROVAL, draftLine, STAGE_TERMS, WORKING_REPORT_PAGE as W } from '@/lib/documents/copy';
import { buildWorkingReportSummary } from '@/lib/documents/workingReport';
import { summaryPage } from '@/lib/documents/render/summaryPage';
import { composeWorkingReport } from '@/lib/documents/render/workingReport';
import { stagesThatApply } from '@/lib/project/applicability';
import { STAGE_END_COPY as E } from '@/lib/question/end/copy';
import { buildStageRows } from '@/lib/question/stageList';
import type { StagePageData } from '@/lib/question/stagePage';
import { unansweredMustHaves, type UnansweredMustHave } from '@/lib/question/unansweredMustHaves';
import type { DraftRecord } from '@/lib/data/documents';
import type { LoadedQuestion } from '@/types/content';
import { STAGES, type Stage } from '@/types/record';
import { decisionOf, findingOf, recordOf, type StageSpec } from '../helpers/draftRecord';
import { firstUseProblems } from '../helpers/firstUseHtml';

/**
 * The list of must-have questions with no answer, drawn on the stage page, the end-of-stage screen and page 1 of the working
 * report (on screen and in the PDF's blocks), on content 5.3.0. What the loaders put in the list is
 * `__tests__/integration/must-have-lists.test.ts`; here the drawing, and the sentences that say nothing is open.
 */
vi.unmock('@/lib/content/root');
// These lists belong to content without types of findings. They are drawn with 5.3.0 whatever version runs, because a report is
// built from the running content only.
vi.mock('@/lib/content/loader', async (original) => {
  const real = await original<typeof import('@/lib/content/loader')>();
  return { ...real, runningContent: () => real.loadContent('5.3.0') };
});
vi.mock('next/navigation', async (original) => ({
  ...(await original<typeof import('next/navigation')>()), useRouter: () => ({ push() {}, refresh() {} }), usePathname: () => '/x',
}));
const { StageWorkspace } = await import('@/app/(authenticated)/orgs/[slug]/projects/[id]/stages/[stage]/page');
const { StageEnd } = await import('@/components/question/StageEnd');
const { Summary, WorkingReportView } = await import('@/components/report/WorkingReportView');

const content = loadContent('5.3.0');
const BASE = '/orgs/acme/projects/p1';
const NOTHING_OPEN_STAGE = 'This stage has no open finding.';
const NOTHING_OPEN_REPORT = 'No finding is open.';
const DOES_NOT_APPLY = 'By its development status, this project has not reached this stage yet.';
const inStage = (st: Stage, pick: (q: LoadedQuestion) => boolean = () => true) => questionsInStage(content, st).filter(pick);
const mustHave = (q: LoadedQuestion): boolean => q.tier === 'must-have';
const listOf = (st: Stage): UnansweredMustHave[] => unansweredMustHaves(content, st, new Map(), null);
const decode = (s: string): string => s.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const wordsOf = (h: string): string => decode(h.replace(/<[^>]+>/g, ''));
const lists = (h: string): string[] => [...h.matchAll(/<ul[^>]*data-must-haves="[^"]*"[^>]*>[\s\S]*?<\/ul>/g)].map((m) => m[0]);
/** Each list entry as [address, words]; an entry that is no link, or holds two, fails the count. */
const linksOf = (list: string): Array<[string, string]> => {
  const found = [...list.matchAll(/<a [^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)].map((m): [string, string] => [m[1], wordsOf(m[2])]);
  expect(found).toHaveLength((list.match(/<li/g) ?? []).length);
  return found;
};
const expected = (st: Stage, entries: readonly UnansweredMustHave[]): Array<[string, string]> =>
  entries.map((q) => [`${BASE}/stages/${st}/questions/${q.questionId}`, `${q.number} ${q.text}`]);
/** The page's headings as [level, words], in order, without the definition an (i) in one holds. */
const headings = (h: string): Array<[number, string]> => [...h.matchAll(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/g)].map((m) => [Number(m[1]), wordsOf(m[2].replace(/<span[^>]*data-definition="[^"]*">[^<]*<\/span>/g, ''))]);

const stageData = (st: Stage, over: Partial<StagePageData> = {}): StagePageData => {
  const rows = buildStageRows({ questions: questionsInStage(content, st), current: new Map(), gate: null, openFindingsByQuestion: new Map(), changed: [], reworded: [] });
  return {
    orgSlug: 'acme', orgId: 'o1', projectId: 'p1', projectName: 'Project A', projectArchived: false, stage: st, viewerId: 'u1', contentSemver: '1.0.0', rows, nothingRecorded: false,
    changed: null, review: null, followUp: { openFindings: 0, overdueMitigations: 0 }, marks: Object.fromEntries(rows.map((r) => [r.questionId, 'no_decision' as const])),
    scopeAnswer: null, sealStep: { kind: 'hidden' }, mustHaves: [], ...over,
  };
};
const stagePage = (st: Stage, mustHaves: readonly UnansweredMustHave[], over: Partial<StagePageData> = {}): string =>
  renderToStaticMarkup(<StageWorkspace data={stageData(st, { mustHaves, ...over })} show="all" shown={null} />);
const summaryOf = (r: DraftRecord) => buildWorkingReportSummary(r, content);
const endScreen = (st: Stage, mustHaves: readonly UnansweredMustHave[], record = recordOf(content, {}), over: Partial<Parameters<typeof StageEnd>[0]> = {}): string => {
  const d = stageData(st);
  return renderToStaticMarkup(
    <StageEnd orgSlug="acme" projectId="p1" projectName="Project A" stage={st} takenAt={record.takenAt} rows={d.rows} marks={d.marks} summary={{ ...summaryOf(record), mustHaves: mustHaves.length === 0 ? [] : [{ stage: st, questions: [...mustHaves] }] }}
      applies={stagesThatApply(content, record.developmentStage)} canWrite hasQuestion={() => true} sealStep={{ kind: 'hidden' }} {...over} />,
  );
};
const report = (r: DraftRecord): string => renderToStaticMarkup(<WorkingReportView orgSlug="acme" projectId="p1" record={r} summary={summaryOf(r)} />);
/** Page 1 of the report on screen, without the draft documents under it. */
const pageOne = (r: DraftRecord): string => {
  const m = /<section id="report-summary"[\s\S]*?<\/section>/.exec(report(r));
  if (m === null) throw new Error('the report has no page 1');
  return m[0];
};
const composed = (r: DraftRecord) => composeWorkingReport(r, content, 'summary').pages;
const pdfLines = (r: DraftRecord): string[] => composed(r)[0].plainText.split('\n');

/** Every must-have of the stages answered Done; the good-practice questions, and the personal data question, left alone. */
const mustHavesDone = (stages: readonly Stage[] = STAGES): Partial<Record<Stage, StageSpec>> =>
  Object.fromEntries(stages.map((st) => [st, { decisions: inStage(st, mustHave).map((q) => decisionOf(content, q.id, 'done')) }]));

describe('the stage page', () => {
  it('lists the must-have questions with no decision, each a link to its question with its number and its text', () => {
    for (const st of STAGES) {
      const h = stagePage(st, listOf(st));
      expect(lists(h), st).toHaveLength(1);
      expect(linksOf(lists(h)[0]), st).toEqual(expected(st, listOf(st)));
    }
  });

  it('the list stands under its own h2, named by it, ahead of the questions, and it keeps its list role', () => {
    const h = stagePage('pre-processing', listOf('pre-processing'));
    expect(headings(h).slice(0, 2)).toEqual([[1, 'Pre-processing'], [2, E.mustHaves]]);
    expect(h).toMatch(new RegExp(`<h2[^>]*><span id="must-haves-pre-processing">${E.mustHaves}</span></h2><ul[^>]*role="list"[^>]*aria-labelledby="must-haves-pre-processing"`));
    expect(h.indexOf('data-must-haves')).toBeLessThan(h.indexOf('data-question-id'));
  });

  it('with one entry it lists that one', () => {
    const [one] = listOf('in-processing');
    expect(linksOf(lists(stagePage('in-processing', [one]))[0])).toEqual(expected('in-processing', [one]));
  });

  it('with none it draws no heading and no list', () => {
    const h = stagePage('pre-processing', []);
    expect(h).not.toContain(E.mustHaves);
    expect(h).not.toContain('must-haves');
  });

  it('a person who may only read, and an archived project, see the same list', () => {
    const list = lists(stagePage('pre-processing', listOf('pre-processing')))[0];
    expect(list).toBeDefined();
    expect(lists(stagePage('pre-processing', listOf('pre-processing'), { projectArchived: true }))[0]).toBe(list);
    expect(lists(stagePage('pre-processing', listOf('pre-processing'), { sealStep: { kind: 'hidden' }, viewerId: 'a-viewer' }))[0]).toBe(list);
  });
});

describe('the end-of-stage screen', () => {
  it('lists the must-have questions with no decision under "Next steps in this stage", each a link to its question', () => {
    for (const st of STAGES) {
      const h = endScreen(st, listOf(st));
      expect(lists(h), st).toHaveLength(1);
      expect(linksOf(lists(h)[0]), st).toEqual(expected(st, listOf(st)));
      const at = headings(h).findIndex(([, words]) => words === E.openHeading);
      expect(headings(h).slice(at, at + 2), st).toEqual([[2, E.openHeading], [3, E.mustHaves]]);
    }
  });

  it('from the report\'s page 1, which holds every stage\'s list, it draws its own stage\'s only', () => {
    const summary = summaryOf(recordOf(content, {}));
    expect(summary.mustHaves.map((m) => m.stage)).toEqual(STAGES);
    for (const st of STAGES) expect(lists(endScreen(st, [], undefined, { summary })).map(linksOf), st).toEqual([expected(st, listOf(st))]);
  });

  it('a stage that does not apply to the project yet says so, once, in place of "This stage has no open finding."', () => {
    const h = decode(endScreen('post-processing', [], recordOf(content, {}, { developmentStage: 'concept' })));
    expect(h.replace(/<[^>]+>/g, ' ')).toMatch(new RegExp(`${inStage('post-processing').length}\\s+no\\s+decision`));   // the tally above it: the sentence would tell the reader the opposite
    expect(h).toContain(`<p>${DOES_NOT_APPLY}</p>`);
    expect(h.split(DOES_NOT_APPLY)).toHaveLength(2);
    expect(h).not.toContain(NOTHING_OPEN_STAGE);
  });

  it('a stage that does not apply yet but has an open item lists the item and draws neither sentence', () => {
    const r = recordOf(content, { 'post-processing': { findings: [findingOf({ id: 'f1', stage: 'post-processing', title: 'Labels drift' })] } }, { developmentStage: 'concept' });
    const h = decode(endScreen('post-processing', [], r));
    expect(h).toContain('Labels drift');
    expect(h).not.toContain(DOES_NOT_APPLY);
    expect(h).not.toContain(NOTHING_OPEN_STAGE);
  });

  it('a stage that applies never says that it does not', () => {
    for (const mustHaves of [[], listOf('pre-processing')]) expect(decode(endScreen('pre-processing', mustHaves, recordOf(content, {}, { developmentStage: 'concept' })))).not.toContain(DOES_NOT_APPLY);
  });

  it('while the list has an entry the screen does not say that nothing is open', () => {
    expect(endScreen('pre-processing', listOf('pre-processing').slice(0, 1))).not.toContain(NOTHING_OPEN_STAGE);
  });

  it('with every must-have answered and a good-practice question not, it says "This stage has no open finding." and draws no list', () => {
    const h = endScreen('pre-processing', [], recordOf(content, mustHavesDone()));
    // "finding" is marked and defined here, so the words are read without the markup.
    expect(wordsOf(h.replace(/<span[^>]*data-definition="[^"]*">[^<]*<\/span>/g, ''))).toContain(NOTHING_OPEN_STAGE);
    expect(h).toContain('data-term="finding"');
    expect(h).toContain('data-definition="finding"');
    expect(firstUseProblems(h).filter((p) => p.id === 'finding')).toEqual([]);
    expect(h).not.toContain('must-haves');
    expect(h).not.toContain(E.mustHaves);
  });

  it('the stage\'s open items still follow the list', () => {
    const r = recordOf(content, { 'pre-processing': { findings: [findingOf({ id: 'f1', stage: 'pre-processing', title: 'Labels drift' })] } });
    const h = endScreen('pre-processing', listOf('pre-processing'), r);
    expect(h.indexOf('Labels drift')).toBeGreaterThan(h.indexOf('data-must-haves'));
  });
});

describe('the words of the headings', () => {
  it('say no decision and no answer, without "yet": a withdrawn question did have a decision', () => {
    expect(E.mustHaves).toBe('Must-have questions with no decision');
    expect(W.mustHaves('Pre-processing')).toBe('Must-have questions with no answer: Pre-processing');
  });
});

const reportHeading = (st: Stage): string => W.mustHaves(STAGE_TERMS[st].term);

describe('page 1 of the working report', () => {
  it('on screen: one list for each stage that applies, under "Next steps", each entry a link to its question', () => {
    const table = { concept: 1, development: 2, testing: 3, deployed: 3, retired: 3 };
    for (const [developmentStage, n] of [...Object.entries(table), [null, 3] as const]) {
      const stages = STAGES.slice(0, n);
      const h = pageOne(recordOf(content, {}, { developmentStage }));
      expect(lists(h).map(linksOf), String(developmentStage)).toEqual(stages.map((st) => expected(st, listOf(st))));
      expect(headings(h).slice(0, n + 2), String(developmentStage)).toEqual([[2, W.title], [3, W.nextSteps], ...stages.map((st) => [4, reportHeading(st)])]);
    }
  });

  it('in the PDF: the same lists, one line for each question with its number and its text, under a heading for each stage', () => {
    for (const [developmentStage, n] of [['concept', 1], ['development', 2], [null, 3]] as const) {
      const lines = pdfLines(recordOf(content, {}, { developmentStage }));
      const from = lines.indexOf(W.nextSteps) + 1;
      const to = lines.indexOf(W.inPlace);
      const wanted = STAGES.slice(0, n).flatMap((st) => ['', reportHeading(st), ...listOf(st).map((q) => `${q.number} ${q.text}`)]);
      expect(lines.slice(from, to), String(developmentStage)).toEqual([...wanted, '']);
    }
  });

  it('in the PDF the page itself holds every line its plain text holds', () => {
    const [{ page }] = composed(recordOf(content, {}));
    const texts: string[] = [];
    const walk = (n: unknown): void => {
      if (typeof n === 'string') texts.push(n);
      else if (Array.isArray(n)) n.forEach(walk);
      else if (n !== null && typeof n === 'object' && 'props' in n) walk((n as ReactElement<{ children?: unknown }>).props.children);
    };
    walk(page);
    for (const st of STAGES) for (const words of [reportHeading(st), ...listOf(st).map((q) => `${q.number} ${q.text}`)]) expect(texts).toContain(words);
  });

  it('a stage that does not apply yet has no list, on screen or in the PDF, also when it holds an answer', () => {
    const answered = decisionOf(content, inStage('post-processing', mustHave)[0].id, 'done');
    const r = recordOf(content, { ...mustHavesDone(['pre-processing']), 'post-processing': { decisions: [answered] } }, { developmentStage: 'concept' });
    expect(pageOne(r)).toContain(answered.row.questionId);   // the answer itself is still in the report
    expect(lists(pageOne(r))).toEqual([]);
    expect(wordsOf(pageOne(r).replace(/<span[^>]*data-definition="[^"]*">[^<]*<\/span>/g, ''))).toContain(NOTHING_OPEN_REPORT);
    expect(pdfLines(r).filter((l) => l.startsWith(W.mustHaves('')))).toEqual([]);
    expect(pdfLines(r)).toContain(NOTHING_OPEN_REPORT);
  });

  it('while any stage\'s list has an entry the report does not say that nothing is open, on screen or in the PDF', () => {
    for (const missing of STAGES) {
      const r = recordOf(content, mustHavesDone(STAGES.filter((st) => st !== missing)));
      expect(lists(pageOne(r)).map(linksOf), missing).toEqual([expected(missing, listOf(missing))]);
      expect(pageOne(r), missing).not.toContain(NOTHING_OPEN_REPORT);
      expect(pdfLines(r), missing).not.toContain(NOTHING_OPEN_REPORT);
    }
  });

  it('with every must-have answered and good practice not, it says "No finding is open." and draws no list and no heading for one', () => {
    const r = recordOf(content, mustHavesDone());
    const h = pageOne(r);
    expect(wordsOf(h.replace(/<span[^>]*data-definition="[^"]*">[^<]*<\/span>/g, ''))).toContain(`${W.nextSteps}${NOTHING_OPEN_REPORT}`);
    expect(h).toContain('data-term="finding"');
    expect(h).toContain('data-definition="finding"');
    expect(firstUseProblems(h).filter((p) => p.id === 'finding')).toEqual([]);
    expect(h).not.toContain('must-haves');
    const lines = pdfLines(r);
    expect(lines[lines.indexOf(W.nextSteps) + 1]).toBe(NOTHING_OPEN_REPORT);
    expect(lines.filter((l) => l.startsWith(W.mustHaves('')))).toEqual([]);
  });

  it('the personal data answer: No leaves its two questions out of the list, a withdrawn answer brings them back', () => {
    const gate = [...content.questions.values()].find((q) => q.type === 'gate')!.id;
    const decided = [...content.questions.values()].filter((q) => q.condition !== undefined).map((q) => q.id);
    const codes = (r: DraftRecord) => linksOf(lists(pageOne(r))[0]).map(([, words]) => words.split(' ')[0]);
    const no = decisionOf(content, gate, null, { scopeAnswer: 'no' });
    const all = listOf('pre-processing').map((q) => q.questionId);
    expect(decided.every((id) => all.includes(id))).toBe(true);
    expect(codes(recordOf(content, { 'pre-processing': { decisions: [no] } }))).toEqual(all.filter((id) => !decided.includes(id)));
    const withdrawn = { ...no, row: { ...no.row, status: 'withdrawn' as const, scopeAnswer: null } };
    expect(codes(recordOf(content, { 'pre-processing': { decisions: [withdrawn] } }))).toEqual(all);
  });

  it('each report heading marks its stage\'s name as the term it defines, with every other word outside it', () => {
    const h = pageOne(recordOf(content, {}));
    for (const st of STAGES) {
      const name = STAGE_TERMS[st].term;
      const at = W.mustHaves(name).indexOf(name);
      expect(at, 'the heading holds the stage name').toBeGreaterThanOrEqual(0);
      const [before, after] = [W.mustHaves(name).slice(0, at), W.mustHaves(name).slice(at + name.length)];
      expect(h, st).toMatch(new RegExp(`<span id="must-haves-${st}">${before}<span data-term="[^"]*">${name}</span>${after}</span>`));
    }
  });

  it('while a list has an entry, the note that controls show only after approval is still drawn, on screen and in the PDF', () => {
    const r = recordOf(content, { 'pre-processing': { findings: [findingOf({ id: 'f1', stage: 'pre-processing', title: 'Labels drift' })] } });
    const s = { ...summaryOf(r), controlsShown: false };
    expect(s.mustHaves).toHaveLength(3);
    expect(wordsOf(renderToStaticMarkup(<Summary summary={s} base={BASE} headingId="h" />).replace(/<span class="ui-term-tip">.*?<\/span><\/span><\/span>/g, ''))).toContain(CONTROLS_AFTER_APPROVAL);
    expect(summaryPage(s, { organisationName: 'Acme', projectName: 'Project A' }).plainText.split('\n')).toContain(CONTROLS_AFTER_APPROVAL);
  });

  it('keeps the draft line, and an open finding still follows the lists', () => {
    const r = recordOf(content, { 'pre-processing': { findings: [findingOf({ id: 'f1', stage: 'pre-processing', title: 'Labels drift' })] } });
    expect(report(r)).toContain(draftLine(r.takenAt));
    expect(pageOne(r).indexOf('Labels drift')).toBeGreaterThan(pageOne(r).lastIndexOf('data-must-haves'));
    expect(pdfLines(r).indexOf('Labels drift')).toBeGreaterThan(pdfLines(r).indexOf(reportHeading('post-processing')));
  });
});

describe('a term the vocabulary defines, first used in a listed question', () => {
  /** A list whose questions use defined terms, as no must-have of 5.3.0 does: written here so the rule is not checked on nothing. */
  const withTerms: UnansweredMustHave[] = [
    { questionId: 'Q-IP-12', number: 'Q-IP-12', text: 'Do you publish a model card?' },
    { questionId: 'Q-IP-21', number: 'Q-IP-21', text: 'Is each control checked, and is the model card kept?' },
  ];
  const problems = (h: string, ids: readonly string[]) => firstUseProblems(h).filter((p) => ids.includes(p.id));

  it('5.3.0: the list adds no first use without its definition on the stage page, the end screen or the report', () => {
    for (const st of STAGES) {
      expect(firstUseProblems(stagePage(st, listOf(st))), `stage page ${st}`).toEqual(firstUseProblems(stagePage(st, [])));
      expect(firstUseProblems(endScreen(st, listOf(st))), `end screen ${st}`).toEqual(firstUseProblems(endScreen(st, [])));
    }
    const s = summaryOf(recordOf(content, {}));
    const problemsWith = (mustHaves: typeof s.mustHaves) => firstUseProblems(renderToStaticMarkup(<Summary summary={{ ...s, mustHaves }} base={BASE} headingId="h" />));
    expect(s.mustHaves).toHaveLength(3);
    expect(problemsWith(s.mustHaves)).toEqual(problemsWith([]));
  });

  it('on the stage page the entry defines it, once, and the question\'s own row under it does not', () => {
    const base = stageData('in-processing');
    const rows = base.rows.map((r) => ({ ...r, text: withTerms.find((q) => q.questionId === r.questionId)?.text ?? r.text }));
    const h = stagePage('in-processing', withTerms, { rows });
    expect(problems(h, ['model-card', 'control'])).toEqual([]);
    for (const id of ['model-card', 'control']) expect(h.match(new RegExp(`data-definition="${id}"`, 'g')), id).toHaveLength(1);
    expect(h.lastIndexOf('data-definition="control"')).toBeLessThan(h.indexOf('data-question-id'));
  });

  it('on the report a term two stages\' lists use is defined at its first list only', () => {
    const s = summaryOf(recordOf(content, {}));
    const mustHaves = [{ stage: 'pre-processing' as const, questions: [withTerms[0]] }, { stage: 'in-processing' as const, questions: withTerms }];
    const h = renderToStaticMarkup(<Summary summary={{ ...s, mustHaves }} base={BASE} headingId="h" />);
    expect(problems(h, ['model-card', 'control'])).toEqual([]);
    expect(h.match(/data-definition="model-card"/g)).toHaveLength(1);
  });

  it('no page gives two elements one id, so each heading names its own list and each (i) opens its own definition', () => {
    const r = recordOf(content, { 'pre-processing': { decisions: [decisionOf(content, inStage('pre-processing', mustHave)[0].id, 'done')], findings: [findingOf({ id: 'f1', stage: 'pre-processing', title: 'Labels drift' })] } });
    for (const h of [report(r), endScreen('in-processing', withTerms, r), stagePage('in-processing', withTerms)]) {
      const ids = [...h.matchAll(/\sid="([^"]*)"/g)].map((m) => m[1]);
      expect(ids.length).toBeGreaterThan(3);
      expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
    }
  });

  it('on the end screen the entry defines it, once', () => {
    const h = endScreen('in-processing', withTerms);
    expect(problems(h, ['model-card', 'control'])).toEqual([]);
    for (const id of ['model-card', 'control']) expect(h.match(new RegExp(`data-definition="${id}"`, 'g')), id).toHaveLength(1);
  });
});
