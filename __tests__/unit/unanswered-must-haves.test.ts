import { describe, expect, it, vi } from 'vitest';
import { loadContent, questionApplies, questionsInStage } from '@/lib/content/loader';
import { openQuestionIds } from '@/lib/data/projects';
import { unansweredMustHaves } from '@/lib/question/unansweredMustHaves';
import { STAGES, type DecisionStatus, type ScopeAnswer, type Stage, type StoredDecisionStatus } from '@/types/record';

/**
 * Which must-have questions of a stage have no answer, on content 5.3.0. The expected questions are read from the content,
 * never typed, so a release that moves or retiers a question changes both sides.
 */
vi.unmock('@/lib/content/root');

const content = loadContent('5.3.0');
type Row = { status: StoredDecisionStatus | null };
const none: ReadonlyMap<string, Row> = new Map();
const idsOf = (stage: Stage, decisions: ReadonlyMap<string, Row> = none, gate: ScopeAnswer | null = null): string[] =>
  unansweredMustHaves(content, stage, decisions, gate).map((q) => q.questionId);
const mustHavesOf = (stage: Stage): string[] => questionsInStage(content, stage).filter((q) => q.tier === 'must-have').map((q) => q.id);
const gated = [...content.questions.values()].filter((q) => q.condition !== undefined).map((q) => q.id);
// A record keyed by the type, so a status added later fails to compile here instead of going untested.
const answered = Object.keys({ done: true, partly: true, not_yet: true, not_applicable: true } satisfies Record<DecisionStatus, true>) as DecisionStatus[];

describe('unansweredMustHaves, content 5.3.0', () => {
  it('an empty project: every must-have of each stage, 10, 5 and 5, in the content\'s order', () => {
    expect(STAGES.map((st) => idsOf(st).length)).toEqual([10, 5, 5]);
    for (const st of STAGES) expect(idsOf(st)).toEqual(mustHavesOf(st));
    // The order is the content's and not the codes': in Post-processing the two differ.
    expect(idsOf('post-processing')).not.toEqual([...idsOf('post-processing')].sort());
  });

  it('each entry holds the question\'s id, its code as the number, and its text', () => {
    for (const st of STAGES) {
      const entries = unansweredMustHaves(content, st, none, null);
      expect(entries.length, st).toBeGreaterThan(0);
      for (const e of entries) {
        expect(e).toEqual({ questionId: e.questionId, number: e.questionId, text: content.questions.get(e.questionId)!.text });
      }
    }
  });

  it('a must-have with an answer is not listed, whichever status it holds; the others stay', () => {
    for (const st of STAGES) {
      for (const id of mustHavesOf(st)) {
        for (const status of answered) {
          expect(idsOf(st, new Map([[id, { status }]])), `${id} ${status}`).toEqual(mustHavesOf(st).filter((x) => x !== id));
        }
      }
    }
  });

  it('a must-have whose answer was withdrawn is listed', () => {
    for (const st of STAGES) {
      const withdrawn = new Map(mustHavesOf(st).map((id) => [id, { status: 'withdrawn' as const }]));
      expect(idsOf(st, withdrawn)).toEqual(mustHavesOf(st));
    }
  });

  it('a good-practice question and the personal data question are never listed', () => {
    const listed = STAGES.flatMap((st) => idsOf(st));
    const others = [...content.questions.values()].filter((q) => q.tier === 'good-practice');
    const gates = [...content.questions.values()].filter((q) => q.type === 'gate');
    expect(listed.length).toBeGreaterThan(0);
    expect(others.length).toBeGreaterThan(0);
    expect(gates).toHaveLength(1);
    for (const q of [...others, ...gates]) expect(listed).not.toContain(q.id);
  });

  it('the questions the personal data answer decides: left out on No, listed on Yes, Not sure and no answer', () => {
    expect(gated).toEqual(['Q-PP-13', 'Q-PP-14']);
    expect(idsOf('pre-processing', none, 'no')).toEqual(mustHavesOf('pre-processing').filter((id) => !gated.includes(id)));
    for (const gate of ['yes', 'not_sure', null] as const) expect(idsOf('pre-processing', none, gate), String(gate)).toEqual(mustHavesOf('pre-processing'));
  });

  it('a row that holds no status is no answer: the question is listed', () => {
    for (const st of STAGES) expect(idsOf(st, new Map(mustHavesOf(st).map((id) => [id, { status: null }]))), st).toEqual(mustHavesOf(st));
  });

  it('agrees with the project page: a must-have is listed exactly when openQuestionIds counts it as having no decision', () => {
    const gateId = [...content.questions.values()].find((q) => q.type === 'gate')!.id;
    const states = [null, ...answered, 'withdrawn'] as const;
    for (const st of STAGES) {
      const questions = questionsInStage(content, st);
      for (const gate of ['yes', 'no', 'not_sure', null] as const) {
        // Neighbouring questions hold different states, and `shift` gives every question every state in turn.
        for (let shift = 0; shift < states.length; shift += 1) {
          const current = new Map<string, { status: StoredDecisionStatus | null; scopeAnswer: ScopeAnswer | null }>();
          questions.forEach((q, i) => {
            const status = states[(i + shift) % states.length];
            if (q.id !== gateId && status !== null) current.set(q.id, { status, scopeAnswer: null });
          });
          const withGate = new Map(current);
          if (gate !== null) withGate.set(gateId, { status: null, scopeAnswer: gate });
          const open = openQuestionIds({ questions, current: withGate, applies: (id, g) => questionApplies(content, id, g) });
          expect(idsOf(st, current, gate), `${st} gate ${gate} shift ${shift}`).toEqual(mustHavesOf(st).filter((id) => open.has(id)));
        }
      }
    }
  });
});
