import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { QuestionPanelData } from '@/lib/question/panel';
import type { DecisionDraft } from '@/lib/question/draft';
import type { LoadedQuestion } from '@/types/content';
import { DECISION_FORM_COPY } from '@/lib/decision/form/copy';
import { M11, REASON_OPTIONAL } from '@/lib/decision/copy';
import { FIELD_COPY } from '@/lib/ui/field/copy';
import type { FieldError } from '@/types/record';

/**
 * The reason box: it appears once an answer is chosen, with its tailored prompt above it as the field's
 * hint (DESIGN.md: "Label, hint above"); a restored draft holding typed text keeps it shown; the gate keeps its box.
 * When Not applicable is chosen, one line under the box says where the reason prints, picked by the document code's rule.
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
const html = (p: Partial<QuestionPanelData> = {}, v: Partial<DecisionDraft> = {}, errors: FieldError[] = []) =>
  renderToStaticMarkup(<DecisionFields data={{ ...PANEL, ...p }} value={{ ...EMPTY, ...v }} errors={errors} disabled={false} onChange={() => {}} whoWhenOpen={false} onOpenWhoWhen={() => {}} />);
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

describe('R2: the reason is required for Not applicable', () => {
  /** The label's words, tags removed, and the textarea's opening tag. */
  const label = (h: string) => /<label[^>]*for="decision-reason"[^>]*>(.*?)<\/label>/.exec(h)?.[1].replace(/<[^>]*>/g, '');
  const tag = (h: string) => /<textarea[^>]*id="decision-reason"[^>]*>/.exec(h)?.[0];

  it('Not applicable: the label ends "(required)" and the box is required', () => {
    const h = html({}, { status: 'not_applicable' });
    expect(label(h)).toBe(`${DECISION_FORM_COPY.fields.reason} ${FIELD_COPY.required}`);
    expect(tag(h)).toMatch(/ required=""/);
  });

  it.each(['done', 'partly', 'not_yet'] as const)('%s: the label ends "(optional)" and the box is not required', (status) => {
    const h = html({}, { status });
    expect(label(h)).toBe(`${DECISION_FORM_COPY.fields.reason} ${REASON_OPTIONAL}`);
    expect(tag(h)).not.toMatch(/ required/);
  });

  it('a checklist question marks the box the same way: required for Not applicable, optional otherwise', () => {
    const checklist = { question: { ...Q, type: 'checklist', options: ['A written test plan', 'A held-out test set'] } as unknown as LoadedQuestion };
    const na = html(checklist, { status: 'not_applicable' });
    expect(label(na)).toBe(`${DECISION_FORM_COPY.fields.reason} ${FIELD_COPY.required}`);
    expect(tag(na)).toMatch(/ required=""/);
    const partly = html(checklist, { status: 'partly' });
    expect(label(partly)).toBe(`${DECISION_FORM_COPY.fields.reason} ${REASON_OPTIONAL}`);
    expect(tag(partly)).not.toMatch(/ required/);
  });

  it('the refusal is linked to the box', () => {
    const h = html({}, { status: 'not_applicable' }, [{ field: 'reason', message: M11.reasonMissingNotApplicable }]);
    expect(tag(h)).toMatch(/aria-invalid="true"/);
    expect(tag(h)).toMatch(/aria-describedby="[^"]*decision-reason-error/);
    expect(h).toContain(`<span id="decision-reason-error">${M11.reasonMissingNotApplicable}</span>`);
  });
});

describe('a main reason that is no longer offered', () => {
  const GONE = { droppedReasons: { na_gone: 'An earlier reason' } };
  const SAYS = 'The main reason &quot;An earlier reason&quot; is no longer offered. Choose the one that fits now.';

  it('is named above the select, which describes itself with that line and stands at no reason', () => {
    const h = html(GONE, { status: 'not_applicable', reasonCode: 'na_gone' });
    expect(h).toContain(`<div class="ui-field__hint" id="decision-reason-code-hint">${SAYS}</div>`);
    expect(h).toMatch(/<select[^>]*id="decision-reason-code"[^>]*aria-describedby="decision-reason-code-hint"/);
    expect(h).not.toMatch(/<option[^>]*selected/);
  });

  it('is not spoken of beside a reason that is offered, nor with none chosen', () => {
    for (const reasonCode of ['na_other', null]) expect(html(GONE, { status: 'not_applicable', reasonCode }), String(reasonCode)).not.toContain('no longer offered');
  });
});
