import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { noControlCovers, SuggestedControls, suggestionCount } from '@/components/suggestions/SuggestedControls';
import { loadContent, questionsInStage } from '@/lib/content/loader';
import { controlsForQuestion } from '@/lib/content/suggestions';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import { QUESTION_COPY } from '@/lib/question/copy';
import type { QuestionPanelData } from '@/lib/question/panel';
import { TERM_CONTROL } from '@/lib/vocabulary/terms';
import type { DecisionVersionView } from '@/types/api';
import type { LoadedQuestion } from '@/types/content';
import { collectTextNodes, firstUseProblems } from '../helpers/firstUseMarkup';
import { stageFixture } from '../helpers/stageFixture';

/**
 * The question page lists no control for a question the content flags `noControlCovers`. Generated from content 5.3.0, the
 * first that flags a question, so this file reads the real content and not the fixture bundle.
 */
vi.unmock('@/lib/content/root');
// What the page file needs to render as static markup, with no session and no database.
vi.mock('next/navigation', async (original) => ({ ...(await original<typeof import('next/navigation')>()), useRouter: () => ({ refresh() {} }), usePathname: () => '/x' }));
vi.mock('@/lib/auth/identity', () => ({ requireIdentity: vi.fn() }));
vi.mock('@/lib/auth/context', () => ({ requireOrgContextFor: vi.fn() }));
vi.mock('@/lib/question/panel', () => ({ loadQuestionPanel: vi.fn() }));

const { QuestionPanelRegions } = await import(
  '@/app/(authenticated)/orgs/[slug]/projects/[id]/stages/[stage]/questions/[questionId]/page'
);

const V = '5.3.0';
const content = loadContent(V);
const practice = [...content.questions.values()].filter((q) => q.type !== 'gate');
const flagged = practice.filter((q) => q.noControlCovers === true);
const others = practice.filter((q) => q.noControlCovers !== true);

/** No option ticked; for a checklist also each of its options alone, and all of them. */
const tickedStates = (q: LoadedQuestion): string[][] =>
  q.type === 'checklist' ? [[], ...(q.options ?? []).map((o) => [o]), [...(q.options ?? [])]] : [[]];
const controlIds = (questionId: string, ticked: readonly string[]): string[] => {
  const { first, rest } = controlsForQuestion(content, questionId, ticked);
  return [...first, ...rest].flatMap((g) => g.controls.map((x) => x.control.id));
};
const cardIds = async (questionId: string, ticked: readonly string[]): Promise<string[]> => {
  const html = renderToStaticMarkup(await SuggestedControls({ contentSemver: V, questionId, tickedOptions: ticked }) ?? <></>);
  return [...html.matchAll(/data-control="([^"]+)"/g)].map((m) => m[1]);
};

describe('suggestion slots and noControlCovers, content 5.3.0', () => {
  it('flags 24 practice questions, two of them checklists, and leaves 42 unflagged', () => {
    expect(flagged).toHaveLength(24);
    expect(flagged.filter((q) => q.type === 'checklist').map((q) => q.id).sort()).toEqual(['Q-IP-13', 'Q-PO-11']);
    expect(others).toHaveLength(42);
  });

  it('lists nothing and counts 0 for each flagged question, whatever is ticked', async () => {
    for (const q of flagged) {
      for (const tickedOptions of tickedStates(q)) {
        const props = { contentSemver: V, questionId: q.id, tickedOptions };
        const state = `${q.id} ${JSON.stringify(tickedOptions)}`;
        expect(suggestionCount(props), state).toBe(0);
        expect(await SuggestedControls(props), state).toBeNull();
      }
      expect(noControlCovers({ contentSemver: V, questionId: q.id }), q.id).toBe(true);
    }
  });

  it('lists for each unflagged question the cards of controlsForQuestion, in its order, and counts them', async () => {
    for (const q of others) {
      for (const tickedOptions of tickedStates(q)) {
        const state = `${q.id} ${JSON.stringify(tickedOptions)}`;
        const expected = controlIds(q.id, tickedOptions);
        expect(expected.length, state).toBeGreaterThan(0);
        expect(suggestionCount({ contentSemver: V, questionId: q.id, tickedOptions }), state).toBe(expected.length);
        expect(await cardIds(q.id, tickedOptions), state).toEqual(expected);
      }
      expect(noControlCovers({ contentSemver: V, questionId: q.id }), q.id).toBe(false);
    }
  });

  it('controlsForQuestion still returns controls for a flagged question: the mitigation plan lists them for a team\'s own finding', () => {
    for (const q of flagged) expect(controlIds(q.id, []).length, q.id).toBeGreaterThan(0);
  });
});

/** The sentence, then at once the line that names and defines its term, as the page draws them. */
const SENTENCE_THEN_DEFINITION = `<span data-term="control">${FINDINGS_COPY.areas.noControlCovers}</span></p><p class="term-line">Control. <span class="ui-definition" data-definition="control">`;

/** The question page of `q` on content 5.3.0, unanswered unless `current` is given, for a person who may record or one who may only read. */
const pageOf = async (q: LoadedQuestion, canWrite: boolean, current: DecisionVersionView | null = null): Promise<string> => {
  const inStage = questionsInStage(content, q.stage);
  const index = inStage.findIndex((x) => x.id === q.id);
  const data: QuestionPanelData = {
    orgSlug: 'acme-health', orgId: 'o1', projectId: 'p1', projectArchived: false, stage: q.stage, question: q, runningQuestion: q,
    position: { index: index + 1, total: inStage.length, previousId: inStage[index - 1]?.id ?? null, nextId: inStage[index + 1]?.id ?? null },
    current, historyCount: current === null ? 0 : 1, seals: [], reasonCodes: [], members: [{ userId: 'u1', name: 'Amina N.' }],
    viewer: { userId: 'u1', name: 'Amina N.', role: canWrite ? 'assessor' : 'reviewer' }, canWrite, canRaiseFinding: true,
    lastOwnSaveDate: null, openFinding: null, consequence: { kind: 'earlier' }, gateAnswer: null, contentSemver: V,
  };
  return renderToStaticMarkup(await QuestionPanelRegions({ data, stage: stageFixture({ stage: q.stage }) }));
};

describe('the word "control" on the pages of the flagged questions (the first-use rule, lib/vocabulary/firstUse.ts)', () => {
  it('23 of the 24 pages never use it before the sentence, Q-PO-11 says "version control" in its own text, and the definition follows the sentence', async () => {
    for (const q of flagged) {
      for (const canWrite of [true, false]) {
        const html = await pageOf(q, canWrite);
        const at = `${q.id}, canWrite ${canWrite}`;
        // Q-PO-11's own words say "version control" before the sentence: in a checklist option of a writer's form, and for a
        // reviewer inside the aside, under "What good looks like". The rule reports that first use, which the sentence
        // neither causes nor mends: that one report is left out, and any other on any page fails.
        const reports = firstUseProblems(html).filter((p) => p.id === 'control' && !(q.id === 'Q-PO-11' && /version control/i.test(p.text)));
        expect(reports, at).toEqual([]);
        // The rule reads only a term's first use, so the sentence is also read by itself, on every page.
        const sentence = collectTextNodes(html).filter((n) => n.text === FINDINGS_COPY.areas.noControlCovers);
        expect(sentence, at).toHaveLength(1);
        expect(sentence[0].termIds, at).toContain('control');
        expect(sentence[0].definitionIdsInBlock, at).toContain('control');
        // The rule accepts a definition anywhere in the block; this page puts it in the line after the sentence.
        expect(html, at).toContain(SENTENCE_THEN_DEFINITION);
      }
    }
  });
});

describe('the word "control" on the pages of the questions that list controls', () => {
  it('the term and its definition stand once, directly before the folded "Suggested controls (n)", for every such question', async () => {
    for (const q of others) {
      for (const canWrite of [true, false]) {
        const html = await pageOf(q, canWrite);
        const at = `${q.id}, canWrite ${canWrite}`;
        const n = suggestionCount({ contentSemver: V, questionId: q.id, tickedOptions: [] });
        const aside = /<aside class="question-content"[\s\S]*?<\/aside>/.exec(html)?.[0] ?? '';
        const line = `<p class="term-line"><span data-term="control">Control</span>. <span class="ui-definition" data-definition="control">${TERM_CONTROL.definition}</span></p>`;
        expect(aside, at).toContain(`${line}<details class="question-content__ways" id="suggestions"><summary`);
        expect(aside.split('data-definition="control"'), at).toHaveLength(2);
        expect(aside, at).toContain(`${QUESTION_COPY.content.jump(n)}</summary>`);
        // The question "Have you used version control…" (Q-IP-21) uses the word in its own text, above the aside, and Q-IP-20's
        // page names it as the next question. As with Q-PO-11 above, that report is left out and any other fails.
        const reports = firstUseProblems(html).filter((p) => p.id === 'control' && !(['Q-IP-20', 'Q-IP-21'].includes(q.id) && /version control/i.test(p.text)));
        expect(reports, at).toEqual([]);
      }
    }
  });
});

/** A stored "done" answer to `q` with these options ticked. */
const answerTo = (q: LoadedQuestion, optionsInPlace: string[]): DecisionVersionView => ({
  id: 'dv1', projectId: 'p1', stage: q.stage, questionId: q.id, versionNumber: 1, baseVersionNumber: null,
  content: { contentVersionId: 'cv1', semver: V, contentHash: 'h1' }, status: 'done', scopeAnswer: null, optionsInPlace,
  reasonCode: null, reason: 'r', reasonErased: null, parts: null, partTextsErased: null, decidedBy: null, declaredDate: null, declaredPrecision: null, withdrawalCode: null,
  enteredBy: { userId: 'u2', name: 'Joseph K.', formerMember: false }, enteredByRole: 'assessor',
  receivedAt: '2026-11-10T08:30:00.000Z', evidence: [],
});

describe('the question page of an answered flagged checklist', () => {
  it('keeps the sentence once with its definition line, and no folded list or control card, whatever is ticked', async () => {
    for (const q of flagged.filter((x) => x.type === 'checklist')) {
      for (const ticked of tickedStates(q)) {
        for (const canWrite of [true, false]) {
          const html = await pageOf(q, canWrite, answerTo(q, ticked));
          const at = `${q.id}, canWrite ${canWrite}, ticked ${JSON.stringify(ticked)}`;
          const aside = /<aside class="question-content"[\s\S]*?<\/aside>/.exec(html)?.[0] ?? '';
          expect(aside.split(FINDINGS_COPY.areas.noControlCovers), at).toHaveLength(2);
          expect(aside, at).toContain(SENTENCE_THEN_DEFINITION);
          expect(aside, at).not.toContain('question-content__ways');
          expect(aside, at).not.toContain('data-control=');
        }
      }
    }
  });
});
