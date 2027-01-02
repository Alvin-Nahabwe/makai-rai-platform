import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { loadContent, questionsInStage } from '@/lib/content/loader';
import { buildWorkingReportSummary } from '@/lib/documents/workingReport';
import { stagesThatApply } from '@/lib/project/applicability';
import { buildStageRows } from '@/lib/question/stageList';
import type { StagePageData } from '@/lib/question/stagePage';
import { unansweredMustHaves } from '@/lib/question/unansweredMustHaves';
import { STAGES, type Stage } from '@/types/record';
import { findingOf, recordOf } from '../helpers/draftRecord';
import { firstUseProblems } from '../helpers/firstUseHtml';

/**
 * The must-have lists on the fixture content the browser specs run (0.0.3-fixture), whose must-have questions use defined terms
 * (model card, control, version), as those of 5.3.0 do not. A page with the lists must break the first-use rule nowhere it did
 * not without them, and give no id twice, also where the page defines the same term again lower down.
 */
vi.mock('next/navigation', async (original) => ({
  ...(await original<typeof import('next/navigation')>()), useRouter: () => ({ push() {}, refresh() {} }), usePathname: () => '/x',
}));
const { StageWorkspace } = await import('@/app/(authenticated)/orgs/[slug]/projects/[id]/stages/[stage]/page');
const { StageEnd } = await import('@/components/question/StageEnd');
const { Summary } = await import('@/components/report/WorkingReportView');

const content = loadContent('0.0.3-fixture');
const listOf = (st: Stage) => unansweredMustHaves(content, st, new Map(), null);
const CONTROL = { id: 'C-01', name: 'Check the labels', notebookHref: null };

const repeated = (h: string): string[] => {
  const ids = [...h.matchAll(/\sid="([^"]*)"/g)].map((m) => m[1]);
  return ids.filter((id, i) => ids.indexOf(id) !== i);
};
const check = (name: string, withLists: string, without: string): void => {
  expect(withLists, name).toContain('data-must-haves');
  expect(without, name).not.toContain('data-must-haves');
  // None added. A list can take one away: the report's headings define the stage names the page used undefined below.
  const before = firstUseProblems(without).map((p) => JSON.stringify(p));
  expect(firstUseProblems(withLists).filter((p) => !before.includes(JSON.stringify(p))), name).toEqual([]);
  expect(repeated(withLists), name).toEqual([]);
};
const stageData = (st: Stage): StagePageData => {
  const rows = buildStageRows({ questions: questionsInStage(content, st), current: new Map(), gate: null, openFindingsByQuestion: new Map(), changed: [], reworded: [] });
  return {
    orgSlug: 'acme', orgId: 'o1', projectId: 'p1', projectName: 'Project A', projectArchived: false, stage: st, viewerId: 'u1', contentSemver: '1.0.0', rows, nothingRecorded: false,
    changed: null, review: null, followUp: { openFindings: 0, overdueMitigations: 0 }, marks: Object.fromEntries(rows.map((r) => [r.questionId, 'no_decision' as const])),
    scopeAnswer: null, sealStep: { kind: 'hidden' }, mustHaves: [],
  };
};
/** Page 1's data with a team finding in every stage, each with a suggested control, so the page defines "control" itself. */
const summary = () => {
  const r = recordOf(content, Object.fromEntries(STAGES.map((st) => [st, { findings: [findingOf({ id: `f-${st}`, stage: st, title: 'Labels drift' })] }])));
  const s = buildWorkingReportSummary(r, content);
  expect(s.nextSteps.flatMap((g) => g.items)).toHaveLength(3);
  return { ...s, controlsShown: true, nextSteps: s.nextSteps.map((g) => ({ ...g, items: g.items.map((i) => ({ ...i, controls: [CONTROL] })) })) };
};

describe('the lists on content whose must-have questions use defined terms', () => {
  it('the fixture is such a content: its must-haves use "model card" and "control"', () => {
    const texts = STAGES.flatMap(listOf).map((q) => q.text).join(' ');
    expect(texts).toMatch(/model card/i);
    expect(texts).toMatch(/\bcontrols?\b/i);
  });

  it('the stage page', () => {
    for (const st of STAGES.filter((x) => listOf(x).length > 0)) {
      const d = stageData(st);
      const draw = (mustHaves: ReturnType<typeof listOf>) => renderToStaticMarkup(<StageWorkspace data={{ ...d, mustHaves }} show="all" shown={null} />);
      check(st, draw(listOf(st)), draw([]));
    }
  });

  it('the end-of-stage screen, with a finding that shows a control', () => {
    for (const st of STAGES.filter((x) => listOf(x).length > 0)) {
      const d = stageData(st);
      const draw = (mustHaves: ReturnType<typeof listOf>) => renderToStaticMarkup(
        <StageEnd orgSlug="acme" projectId="p1" projectName="Project A" stage={st} takenAt={summary().takenAt} rows={d.rows} marks={d.marks} summary={{ ...summary(), mustHaves: mustHaves.length === 0 ? [] : [{ stage: st, questions: mustHaves }] }}
          applies={stagesThatApply(content, null)} canWrite hasQuestion={() => true} sealStep={{ kind: 'hidden' }} />,
      );
      expect(draw([]), st).toContain('data-control');
      check(st, draw(listOf(st)), draw([]));
    }
  });

  it('page 1 of the report, with findings that show controls and with the line that says controls are not shown', () => {
    const s = summary();
    expect(s.mustHaves.length).toBeGreaterThan(0);
    for (const controlsShown of [true, false]) {
      const draw = (mustHaves: typeof s.mustHaves) => renderToStaticMarkup(<Summary summary={{ ...s, controlsShown, mustHaves }} base="/orgs/acme/projects/p1" headingId="h" />);
      check(`controls ${controlsShown}`, draw(s.mustHaves), draw([]));
    }
  });
});
