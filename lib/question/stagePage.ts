import { withOrg, type OrgContext } from '@/lib/data/tenant';
import { currentDecisions } from '@/lib/data/decisions';
import { listFindings } from '@/lib/data/findings';
import { itemsOf, questionsStillOn, unknownFindingSource } from '@/lib/findings/labels';
import { changedSinceSeal, listStageReviews } from '@/lib/data/reviews';
import { stageFollowUpCounts } from '@/lib/data/followup';
import { eatDate } from '@/lib/followup/overdue';
import { questionsInStage, runningContent } from '@/lib/content/loader';
import { stagesThatApply } from '@/lib/project/applicability';
import { answeredQuestions, questionsAskedOtherwise, rewordedQuestionIds } from '@/lib/question/reworded';
import { buildStageRows, type StageRow } from '@/lib/question/stageList';
import { unansweredMustHaves, type UnansweredMustHave } from '@/lib/question/unansweredMustHaves';
import { markKindOf } from '@/lib/ui/marks';
import { sealStep, type SealStepState } from '@/lib/review/sealStep';
import type { StatusMarkKind } from '@/components/ui/types';
import type { ScopeAnswer, Stage } from '@/types/record';
import type { ChangedSinceSeal, DecisionVersionView } from '@/types/api';

export interface StagePageData {
  orgSlug: string; orgId: string; projectId: string; projectName: string; projectArchived: boolean; stage: Stage; viewerId: string;
  /** The running content version, which the rows are worded by. */
  contentSemver: string;
  rows: StageRow[]; nothingRecorded: boolean; changed: ChangedSinceSeal | null;
  /** The newest stage review of this stage, whose seal `changed` compares against (`listStageReviews`). */
  review: { id: string; name: string } | null;
  followUp: { openFindings: number; overdueMitigations: number };
  /** Each row's status mark (the kit's markKindOf), by question id: one per row. */
  marks: Record<string, StatusMarkKind>;
  /** The personal data question's current answer, so its row and its stop say "Answer: Yes"; null with none. */
  scopeAnswer: ScopeAnswer | null;
  /** What the seal step under the heading shows the viewer's role (lib/review/sealStep.ts). */
  sealStep: SealStepState;
  /** The stage's must-have questions with no answer; none for a stage that does not apply to the project yet. */
  mustHaves: readonly UnansweredMustHave[];
}

/**
 * S-11's data (W-2; FR-PRJ-02, FR-CNT-04, FR-CNT-06, FR-CNT-08, FR-REV-05): the stage's questions in the running
 * content's module order with each one's current decision, open findings, the newest review's "changed since seal",
 * and the reworded marker. The project is read inside `withOrg`, so another organisation's project is not found
 * (NFR-SEC-02). `marks` and `scopeAnswer` are shaped from the reads above, no new one.
 */
export async function loadStagePage(ctx: OrgContext, viewerId: string, projectId: string, stage: Stage): Promise<StagePageData | null> {
  const project = await withOrg(ctx, (tx) => tx.project.findFirst({ where: { id: projectId }, select: { name: true, archivedAt: true, org: { select: { slug: true } }, metadata: { select: { developmentStage: true } } } }));
  if (project === null) return null;
  const running = runningContent();
  const today = eatDate(new Date());
  const [current, findings, reviews, followUp, gateStage] = await Promise.all([
    currentDecisions(ctx, projectId, stage),
    listFindings(ctx, projectId, stage, today),
    listStageReviews(ctx, projectId, stage),
    stageFollowUpCounts(ctx, projectId, stage, today),
    stage === 'pre-processing' ? Promise.resolve(null) : currentDecisions(ctx, projectId, 'pre-processing'),
  ]);
  const gateId = [...running.questions.values()].find((q) => q.condition !== undefined)?.condition?.questionId ?? null;
  const gateVersion = gateId === null ? undefined : (gateStage ?? current).get(gateId);
  const gate = gateVersion !== undefined && gateVersion.status !== 'withdrawn' ? (gateVersion.scopeAnswer as ScopeAnswer | null) : null;
  const newest = reviews.reduce<(typeof reviews)[number] | null>((a, r) => (a === null || r.numberInStage > a.numberInStage ? r : a), null);
  const changed = newest === null ? null : await changedSinceSeal(ctx, newest.id);
  const open = new Map<string, number>();
  // Each open finding flags the questions it holds: an earlier or team finding its question, an area
  // finding every question on its lines that has not moved (a question on lines of two open area findings counts in both),
  // one of open items each question whose item is open.
  const bump = (questionId: string) => open.set(questionId, (open.get(questionId) ?? 0) + 1);
  for (const f of findings) {
    if (f.state !== 'open') continue;
    switch (f.source) {
      case 'area': for (const q of questionsStillOn(f)) bump(q); break;
      case 'item': for (const i of itemsOf(f).list) if (i.state.state === 'open') bump(i.questionId); break;
      case 'shortfall': case 'team': if (f.questionId !== null) bump(f.questionId); break;
      default: unknownFindingSource(f.source, 'loadStagePage');
    }
  }
  const rows = buildStageRows({
    questions: questionsInStage(running, stage), current, gate, openFindingsByQuestion: open,
    changed: changed?.changedQuestions ?? [], reworded: rewordedQuestionIds(current, running), answered: answeredQuestions(current, running),
    askedOtherwise: questionsAskedOtherwise(current, running),
  });
  const applies = stagesThatApply(running, project.metadata?.developmentStage ?? null, projectId);
  return {
    orgSlug: project.org.slug, orgId: ctx.orgId, projectId, projectName: project.name, projectArchived: project.archivedAt !== null, stage, viewerId,
    contentSemver: running.semver, rows, nothingRecorded: current.size === 0, changed, followUp,
    review: newest === null ? null : { id: newest.id, name: newest.name },
    marks: marksOf(rows, current),
    scopeAnswer: gate,
    sealStep: sealStep(ctx.role, reviews, project.archivedAt !== null),
    mustHaves: applies.has(stage) ? unansweredMustHaves(running, stage, current, gate) : [],
  };
}

/** Each row's mark: a withdrawn current version is no decision, as buildStageRows reads it (FR-DEC-03). */
function marksOf(rows: readonly StageRow[], current: ReadonlyMap<string, Pick<DecisionVersionView, 'status' | 'scopeAnswer'>>): Record<string, StatusMarkKind> {
  const marks: Record<string, StatusMarkKind> = {};
  for (const r of rows) {
    const v = current.get(r.questionId);
    const decided = v === undefined || v.status === 'withdrawn' ? null : { status: v.status, scopeAnswer: v.scopeAnswer };
    marks[r.questionId] = markKindOf({
      status: decided?.status ?? null,
      scopeAnswer: decided?.scopeAnswer ?? null,
      gated: r.kind === 'not_applicable_by_gate',
      isScopeQuestion: r.questionType === 'gate',
    });
  }
  return marks;
}
