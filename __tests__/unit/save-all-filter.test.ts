import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { StageQuestionListProps } from '@/components/decision/StageQuestionList';
import type { SaveAllRequest } from '@/lib/question/saveAll';
import type { StageFilter, StageRow } from '@/lib/question/stageList';

/**
 * A row stays in the stage list, whatever the filter, while it shows a result of "Save all" that is not a success. There is
 * no DOM here, so the list is called as a function on hooks of this file's own (`cells`), and "Save all" is a stand-in that
 * hands back what the list gave it. The children are drawn with React's own hooks.
 */
const rt = vi.hoisted(() => ({ on: false, at: 0, cells: [] as unknown[], ran: false }));
vi.mock('react', async (original) => {
  const react = await original<typeof import('react')>();
  return {
    ...react,
    useState: (first: unknown) => {
      if (!rt.on) return react.useState(first);
      const i = rt.at++;
      if (i >= rt.cells.length) rt.cells.push(first);
      return [rt.cells[i], (next: unknown) => { rt.cells[i] = typeof next === 'function' ? (next as (v: unknown) => unknown)(rt.cells[i]) : next; }];
    },
    useEffect: (run: () => void, deps?: unknown[]) => {
      if (!rt.on) return react.useEffect(run, deps);
      if (!rt.ran) { rt.ran = true; run(); }
    },
  };
});
const { StageQuestionList } = await import('@/components/decision/StageQuestionList');
const { openDraftStore } = await import('@/lib/client/drafts');

const row = (questionId: string, kind: StageRow['kind']): StageRow => ({
  questionId, questionType: 'likert-5', text: `Question ${questionId}?`, moduleId: 'M1', moduleTitle: 'Problem Formulation', statusText: 'No decision',
  versionNumber: null, declaredDate: null, openFindings: 0, changedSinceSeal: false, reworded: false, inPlace: null, kind, evidenceCount: 0,
});
const props = (show: StageFilter, kind: StageRow['kind']): StageQuestionListProps => ({
  orgSlug: 'org-a', orgId: 'o1', projectId: 'p1', stage: 'pre-processing', viewerId: 'u1', contentSemver: '1.0.0', rows: [row('Q-PP-13', kind), row('Q-PP-01', 'done')], show,
  counts: { all: 2, no_decision: 0, shortfalls: 0, done_without_evidence: 1, changed_since_seal: 0, reworded: 0, drafts: 0 },
  filters: [{ key: 'no_decision', label: 'No decision' }, { key: 'drafts', label: 'Unsaved changes in this browser' }], total: 2, sealNumber: null,
  marks: { 'Q-PP-13': kind === 'none' ? 'no_decision' : 'does_not_apply', 'Q-PP-01': 'done' }, scopeAnswer: null, SaveAll: () => null,
});
/** One render of the list: its markup, and what it gave "Save all". */
function draw(p: StageQuestionListProps): { html: string; saveAll: SaveAllRequest } {
  rt.on = true; rt.at = 0;
  const tree = StageQuestionList(p) as ReactElement<{ children: ReactElement[] }>;
  rt.on = false;
  const card = tree.props.children.find((c) => c?.type === p.SaveAll) as unknown as ReactElement<SaveAllRequest>;
  return { html: renderToStaticMarkup(createElement('div', null, tree)), saveAll: card.props };
}
const refused = (text: string, id = 'DOES_NOT_APPLY') => new Map([['Q-PP-13', { id, text }]]);

beforeEach(() => {
  rt.cells = []; rt.ran = false;
  const held = new Map<string, string>();
  vi.stubGlobal('window', { addEventListener() {}, removeEventListener() {} });
  vi.stubGlobal('localStorage', {
    get length() { return held.size; }, key: (i: number) => [...held.keys()][i] ?? null, getItem: (k: string) => held.get(k) ?? null,
    setItem: (k: string, v: string) => { held.set(k, v); }, removeItem: (k: string) => { held.delete(k); }, clear: () => { held.clear(); },
  });
  const now = new Date().toISOString();
  openDraftStore()!.write({ userId: 'u1', orgId: 'o1', projectId: 'p1', target: { kind: 'question', questionId: 'Q-PP-13' } }, {
    baseVersionNumber: null, savedAt: now, savePressedAt: now, retry: { requestId: null, sentBody: null },
    value: { status: 'done', scopeAnswer: null, optionsInPlace: [], reasonCode: null, reason: 'Typed', decidedBy: null, date: { day: '', month: '', year: '' }, evidenceIds: [], notUploaded: [], href: '/x' },
  });
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('a row with a "Save all" result that is not a success', () => {
  it.each<[string, string, StageRow['kind']]>([
    ['its question does not apply', 'DOES_NOT_APPLY', 'not_applicable_by_gate'],
    ['the save landed though its reply was a server error', 'M-07', 'done'],
    ['someone else saved first', 'M-10', 'done'],
  ])('stays under "No decision" after the page knows %s (%s)', (_, id, kind) => {
    draw(props('no_decision', 'none')).saveAll.onResults(refused('Refused here.', id));
    const { html } = draw(props('no_decision', kind));
    expect(html).toContain('Question Q-PP-13?');
    expect(html).toContain('Refused here.');
    expect(html).not.toContain('Question Q-PP-01?');   // the filter still filters
  });

  it('stays under "Unsaved changes in this browser" when the browser no longer keeps the answer', () => {
    draw(props('drafts', 'none'));                      // storage is read
    const { html: before, saveAll } = draw(props('drafts', 'none'));
    expect(before).toContain('Question Q-PP-13?');
    saveAll.onResults(refused('Refused here. It is gone.'));
    saveAll.onDrafts(() => new Map());
    const { html } = draw(props('drafts', 'not_applicable_by_gate'));
    expect(html).toContain('Refused here. It is gone.');
    expect(html).not.toContain('Question Q-PP-01?');
  });

  it.each(['M-03', 'M-04'])('a saved row (%s) follows the filter, and leaves it', (id) => {
    draw(props('no_decision', 'none')).saveAll.onResults(refused('Saved.', id));
    expect(draw(props('no_decision', 'not_applicable_by_gate')).html).not.toContain('Question Q-PP-13?');
  });
});
