import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { DeviceDraft } from '@/lib/question/saveAll';
import type { StageRow } from '@/lib/question/stageList';
import type { StagePageData } from '@/lib/question/stagePage';

/**
 * Where "Save all n now" (UX-27) is: on the stage page, not in the question page's column. The drafts are read after mount,
 * which static markup never reaches, so on the page the part is found by its own (still empty) result line.
 */
vi.mock('next/navigation', async (original) => ({ ...(await original<typeof import('next/navigation')>()), useRouter: () => ({ refresh() {} }), usePathname: () => '/x' }));
const { StageWorkspace } = await import('@/app/(authenticated)/orgs/[slug]/projects/[id]/stages/[stage]/page');
const { RouteColumn } = await import('@/components/question/RouteColumn');
const { SaveAllDrafts } = await import('@/components/decision/SaveAllDrafts');

const rows: StageRow[] = [{
  questionId: 'Q-PP-13', questionType: 'likert-5', text: 'A question?', moduleId: 'M1', moduleTitle: 'Problem Formulation', statusText: 'No decision',
  versionNumber: null, declaredDate: null, openFindings: 0, changedSinceSeal: false, reworded: false, inPlace: null, kind: 'none', evidenceCount: 0,
}];
const data = {
  orgSlug: 'org-a', orgId: 'o1', projectId: 'p1', projectName: 'Project A', projectArchived: false, stage: 'pre-processing', viewerId: 'u1', contentSemver: '1.0.0', rows,
  nothingRecorded: false, changed: null, review: null, followUp: { openFindings: 0, overdueMitigations: 0 }, marks: { 'Q-PP-13': 'no_decision' },
  scopeAnswer: null, sealStep: { kind: 'hidden' }, mustHaves: [],
} as StagePageData;
const RESULT_LINE = '<div role="status"></div>';

describe('where "Save all" is', () => {
  it('the stage page\'s list has it; the question page\'s column does not', () => {
    expect(renderToStaticMarkup(createElement(StageWorkspace, { data, show: 'all', shown: null }))).toContain(RESULT_LINE);
    const column = renderToStaticMarkup(createElement(RouteColumn, { data, currentQuestionId: 'Q-PP-13', show: 'all' }));
    expect(column).toContain('Q-PP-13');
    expect(column).not.toContain(RESULT_LINE);
  });

  it('with drafts whose Save was pressed it offers the button and says how many; with none, only the result line', () => {
    const draft = { keptUntil: '2026-10-19', pressed: true } as DeviceDraft;
    const at = { orgSlug: 'org-a', orgId: 'o1', projectId: 'p1', stage: 'pre-processing' as const, viewerId: 'u1', contentSemver: '1.0.0', rows };
    const show = (pressed: Array<[string, DeviceDraft]>) => renderToStaticMarkup(createElement(SaveAllDrafts, { at, pressed, store: null, results: new Map(), onResults: () => {}, onDrafts: () => {} }));
    const two = show([['Q-PP-13', draft], ['Q-PP-14', draft]]);
    expect(two).toMatch(/data-retry-all="true"><p>[^<]*2[^<]*<\/p><button[^>]*>.*Save all 2 now/);
    expect(two).not.toContain('disabled');
    expect(show([])).toBe(RESULT_LINE);
  });
});
