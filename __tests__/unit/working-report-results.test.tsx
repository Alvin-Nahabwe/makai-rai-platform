import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Summary } from '@/components/report/WorkingReportView';
import { loadContent } from '@/lib/content/loader';
import type { DraftRecord } from '@/lib/data/documents';
import { NOT_RECORDED, partTextsErasedLine } from '@/lib/documents/copy';
import { summaryPage } from '@/lib/documents/render/summaryPage';
import type { SealedDecision, SnapshotStage } from '@/lib/documents/resolve';
import { buildWorkingReportSummary } from '@/lib/documents/workingReport';
import type { DecisionStatus } from '@/types/record';
import { STAGES } from '@/types/record';

/** The working report's first page says what a check found beside "Yes": a concern never stands under "Recorded as done" with nothing said. */
const BEFORE = loadContent('0.0.3-fixture');   // no question has parts
const NOW = loadContent('0.0.5-fixture');      // Q-IP-04 asks what the check showed; Q-PO-01 asks what is in place, not for a result
const TAKEN = '2026-12-30T08:00:00.000Z';
const user = { userId: 'u1', name: 'Amina N.', formerMember: false };

type Saved = { id?: string; status?: DecisionStatus; codes?: Record<string, string> | null; erased?: boolean; under?: typeof NOW };
function report({ id = 'Q-IP-04', status = 'done', codes = null, erased = false, under = NOW, today = NOW, open = false, area = false }: Saved & { today?: typeof NOW; open?: boolean; area?: boolean }) {
  const question = NOW.questions.get(id)!;
  const decision = {
    row: {
      id: 'dv1', stage: question.stage, questionId: id, contentVersionId: 'cv1', versionNumber: 1, status, scopeAnswer: null, optionsInPlace: [], reasonCode: null, reason: 'Compared.',
      partCodes: codes, partTexts: null, decidedByUserId: 'u1', decidedByRole: null, declaredOn: new Date('2026-12-20T00:00:00Z'), declaredPrecision: 'day', enteredById: 'u1', receivedAt: new Date(TAKEN), evidenceIds: [],
    },
    content: { contentVersionId: 'cv1', semver: under.semver, contentHash: 'h' }, enteredBy: user, decidedBy: { kind: 'member', user }, evidence: [], reasonErased: null,
    partTextsErased: erased ? { erasedOn: '2027-03-02' } : null,
  } as unknown as SealedDecision;
  const stages = Object.fromEntries(STAGES.map((stage) => [stage, {
    stage, seal: { kind: 'draft', key: `draft:${stage}`, takenAt: TAKEN, enteredByPeople: 1, openReview: null, lastSealedReview: null }, preparedFor: null,
    manifest: {}, decisions: new Map(stage === question.stage ? [[id, decision]] : []), derived: new Map(),
    lines: area && stage === question.stage ? [{ id: 'l1', areaFindingId: 'f1', questionId: id, decisionVersionId: 'dv1', status: 'short' }] : [],
    findings: open && stage === question.stage ? [{ finding: { id: 'f1', stage, source: area ? 'area' : 'shortfall', state: 'open', questionId: area ? null : id, decisionVersionId: area ? null : 'dv1', riskArea: area ? question.primaryArea : null, title: null, description: null, raisedAt: TAKEN }, mitigations: [], acceptedRisk: null }] : [],
  } as unknown as SnapshotStage]));
  return buildWorkingReportSummary({
    takenAt: TAKEN, stages, stagesWithAnswers: [question.stage], contents: new Map([['cv1', under]]), project: { name: 'P', description: null, metadata: {} }, organisationName: 'Org', today: '2026-12-30',
    erasures: { evidence: new Map(), findings: new Map(), mitigation_versions: new Map(), accepted_risks: new Map(), stage_reviews: new Map() },
    developmentStage: null, omittedAnswers: 0, omittedByStage: { 'pre-processing': 0, 'in-processing': 0, 'post-processing': 0 }, recordedQuestionWords: new Map(),
  } as unknown as DraftRecord, today);
}
const part = NOW.questions.get('Q-IP-04')!.answerParts!.find((p) => p.id === 'result')!;
const sentence = (code: string) => `${part.readingLabel}: ${part.choices!.find((c) => c.code === code)!.sentence}`;

describe('the result on the first page of the working report', () => {
  it.each(['none', 'concern', 'too_little'])('a "Yes" with the result "%s" says so in the sentence that documents print', (meaning) => {
    const code = part.choices!.find((c) => c.meaning === meaning)!.code;
    expect(report({ codes: { result: code } }).inPlace[0].result).toBe(sentence(code));
  });

  it('a "Yes" with no result says that it is not recorded, whether it was given before or after the question asked for one', () => {
    for (const under of [NOW, BEFORE]) expect(report({ under, codes: under === NOW ? {} : null }).inPlace[0].result, under.semver).toContain(NOT_RECORDED);
  });

  it('a "Partly" that is an open item says it there', () => {
    const s = report({ status: 'partly', codes: { result: 'concern' }, open: true });
    expect(s.nextSteps.flatMap((g) => g.items).map((i) => i.result)).toEqual([sentence('concern')]);
    const { page, plainText } = summaryPage(s, { organisationName: 'Org', projectName: 'P' });
    const flat = (t: string) => t.replace(/<[^>]+>/g, ' ').replaceAll('&#x27;', "'").replace(/\s+/g, ' ');
    const screen = flat(renderToStaticMarkup(createElement(Summary, { summary: s, base: '/p', headingId: 'h' })));
    for (const [name, t] of [['screen', screen], ['print', flat(renderToStaticMarkup(page))], ['text', flat(plainText)]]) expect(t.split(sentence('concern')), name).toHaveLength(2);
    expect(report({ status: 'not_yet', open: true }).nextSteps[0].items[0]).not.toHaveProperty('result');
    // A line of an area finding says it too.
    expect(report({ status: 'partly', codes: { result: 'concern' }, open: true, area: true }).nextSteps.flatMap((g) => g.items).map((i) => [i.itemId, i.result])).toEqual([['l1', sentence('concern')]]);
  });

  it('an answer that was asked for a result prints one where today\'s question does not ask, and no line where it has none', () => {
    expect(report({ codes: { result: 'concern' }, today: BEFORE }).inPlace[0].result).toBe(sentence('concern'));
    expect(report({ codes: {}, today: BEFORE }).inPlace[0]).not.toHaveProperty('result');
  });

  it('texts erased together do not hide the result, which is a choice', () => {
    const { result } = report({ codes: { result: 'concern' }, erased: true }).inPlace[0];
    expect(result).toBe(sentence('concern'));
    expect(result).not.toContain(partTextsErasedLine('2027-03-02'));
    expect(report({ codes: {}, erased: true }).inPlace[0].result).toContain(NOT_RECORDED);
  });

  it('a question that asks for no result gets no line', () => {
    expect(report({ id: 'Q-PO-01', codes: {} }).inPlace[0]).not.toHaveProperty('result');
    expect(report({ id: 'Q-IP-05' }).inPlace[0]).not.toHaveProperty('result');
  });

  it('stands on the screen, on the printed page and in its plain text, once in each', () => {
    const s = report({ codes: { result: 'concern' } });
    const { page, plainText } = summaryPage(s, { organisationName: 'Org', projectName: 'P' });
    const flat = (t: string) => t.replace(/<[^>]+>/g, ' ').replaceAll('&#x27;', "'").replace(/\s+/g, ' ');
    const screen = flat(renderToStaticMarkup(createElement(Summary, { summary: s, base: '/p', headingId: 'h' })));
    for (const [name, t] of [['screen', screen], ['print', flat(renderToStaticMarkup(page))], ['text', flat(plainText)]]) expect(t.split(sentence('concern')), name).toHaveLength(2);
  });
});
