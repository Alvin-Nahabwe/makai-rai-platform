import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { QuestionPanelData } from '@/lib/question/panel';
import type { DecisionDraft } from '@/lib/question/draft';
import type { LoadedQuestion } from '@/types/content';
import { DECISION_FORM_COPY } from '@/lib/decision/form/copy';

/**
 * The reason box (owner, 27 Nov 2026, box 1): it appears once an answer is chosen, with its tailored prompt above it as the field's
 * hint (DESIGN.md: "Label, hint above"; taste-skill §4.6); a restored draft holding typed text keeps it shown; the gate keeps its box.
 * Step A: when Not applicable is chosen, one line under the box says where the reason prints, picked by the document code's rule.
 */
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh() {} }), usePathname: () => '/x', useParams: () => ({ slug: 'acme' }) }));
const { DecisionFields } = await import('@/components/decision/DecisionFields');
const { draftFromCurrent } = await import('@/lib/question/draft');

const Q = {
  id: 'Q-PP-02', type: 'likert-5', text: 'Have you defined the problem?', principle: 'P', gaps: [], expectedPractice: 'x', whyAsked: 'y',
  evidenceExamples: [], stage: 'pre-processing', moduleId: 'M1', moduleTitle: 'M', order: 1,
  answerLabels: { done: 'Yes, defined', partly: 'Partly, in parts', not_yet: 'No, not yet', not_applicable: 'Not for this project' },
  answerPrompts: { done: 'Say where it is written.', partly: 'Say what is missing.', not_yet: 'Say when you will.', not_applicable: 'Say why it does not apply.' },
} as unknown as LoadedQuestion;
const PANEL: QuestionPanelData = {
  orgSlug: 'acme', projectId: 'p1', projectArchived: false, stage: 'pre-processing', question: Q, runningQuestion: Q,
  position: { index: 1, total: 24, previousId: 'Q-PP-01', nextId: 'Q-PP-03' }, current: null, historyCount: 0, seals: [],
  reasonCodes: [{ code: 'na_other', status: 'not_applicable', label: 'Other reason', useWhen: '', reasonMustSay: '' }],
  members: [], viewer: { userId: 'u-me', name: 'Amina N.', role: 'assessor' },
  canWrite: true, canRaiseFinding: true, lastOwnSaveDate: null, openFinding: null, consequence: { kind: 'none' }, gateAnswer: null, contentSemver: '5.2.0', orgId: 'o1',
};
const EMPTY: DecisionDraft = draftFromCurrent(PANEL, null);
const html = (p: Partial<QuestionPanelData> = {}, v: Partial<DecisionDraft> = {}) =>
  renderToStaticMarkup(<DecisionFields data={{ ...PANEL, ...p }} value={{ ...EMPTY, ...v }} errors={[]} disabled={false} onChange={() => {}} whoWhenOpen={false} onOpenWhoWhen={() => {}} />);
const box = /<textarea[^>]*id="decision-reason"/;

describe('the reason box appears after a choice', () => {
  it('before an answer is chosen there is no box on a question with statuses', () => {
    expect(html()).not.toMatch(box);
  });

  it('once an answer is chosen the box is there, its prompt above it as the field hint, named first by the box', () => {
    const h = html({}, { status: 'partly' });
    expect(h).toMatch(box);
    const hint = h.indexOf('id="decision-reason-hint"');
    expect(hint, 'a hint').toBeGreaterThan(-1);
    expect(hint, 'above the box').toBeLessThan(h.search(box));
    expect(h).toMatch(/<div class="ui-field__hint" id="decision-reason-hint">Say what is missing\.<\/div>/);
    expect(h).toMatch(/<textarea[^>]*aria-describedby="decision-reason-hint decision-reason-count"/);
  });

  it('a restored draft holding typed text keeps the box shown with no answer chosen', () => {
    expect(html({}, { status: null, reason: 'Typed before' })).toMatch(/<textarea[^>]*id="decision-reason"[^>]*>Typed before<\/textarea>/);
  });

  it('the gate keeps its box before an answer', () => {
    const gate = { ...Q, id: 'Q-PP-GATE-SENSITIVE', type: 'gate', reasonPrompt: 'Gate prompt.' } as unknown as LoadedQuestion;
    delete (gate as { answerLabels?: unknown }).answerLabels;
    delete (gate as { answerPrompts?: unknown }).answerPrompts;
    expect(html({ question: gate, runningQuestion: gate })).toMatch(box);
  });
});

describe('the who and when line at 375 px (Task 5 plain fix: no orphaned "·")', () => {
  it('the separator and Change are one unbreakable unit, so a wrap never leaves "·" at a line\'s end', async () => {
    const h = html();
    expect(h).toMatch(/<span class="decision-fields__change"><span aria-hidden="true"> · <\/span><button[^>]*>Change<\/button><\/span>/);
    const { readFileSync } = await import('node:fs');
    expect(readFileSync('components/decision/DecisionFields.css', 'utf8')).toMatch(/\.decision-fields__change\s*\{[^}]*white-space:\s*nowrap/);
  });
});

describe('Step A: the Not applicable print line', () => {
  it.each([
    ['plan', 'Your reason prints in the working report and the mitigation plan.'],
    ['data_card', 'Your reason prints in the working report, the mitigation plan and the data card.'],
    ['model_card', 'Your reason prints in the working report, the mitigation plan and the model card.'],
    ['both', 'Your reason prints in the working report, the mitigation plan, the data card and the model card.'],
  ] as const)('%s: the line under the box, named by the box', (group, sentence) => {
    expect(DECISION_FORM_COPY.notApplicablePrints[group]).toBe(sentence);
    const h = html({ notApplicablePrints: group }, { status: 'not_applicable' });
    expect(h).toContain(`<p id="decision-reason-prints" class="decision-fields__help">${sentence}</p>`);
    expect(h.indexOf('id="decision-reason-prints"')).toBeGreaterThan(h.search(box));
    expect(h).toMatch(/<textarea[^>]*aria-describedby="[^"]*decision-reason-prints/);
  });

  it('no line for any other answer, nor when the panel does not say where it prints', () => {
    for (const status of ['done', 'partly', 'not_yet'] as const) expect(html({ notApplicablePrints: 'both' }, { status })).not.toContain('decision-reason-prints');
    expect(html({}, { status: 'not_applicable' })).not.toContain('decision-reason-prints');
  });
});
