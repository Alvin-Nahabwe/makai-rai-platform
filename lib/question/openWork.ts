import { NotFoundError, withOrg, type OrgContext } from '@/lib/data/tenant';
import { decisionHistory } from '@/lib/data/decisions';
import { listFindings } from '@/lib/data/findings';
import { projectFollowUp } from '@/lib/data/followup';
import { loadContent } from '@/lib/content/loader';
import { compareFollowUp } from '@/lib/followup/rules';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import { areaFindingTitle, itemFindingTitle, itemsOf, questionsStillOn, unknownFindingSource } from '@/lib/findings/labels';
import { FindingIntegrityError } from '@/lib/findings/lines';
import type { CalendarDate, Stage } from '@/types/record';
import type { DecisionVersionView, FindingView } from '@/types/api';

/**
 * What is still open on one question, for the read-only question page: its open findings,
 * oldest raised first, each with its open mitigations in the follow-up order (FR-FUP-01), an empty list for "No
 * mitigation yet". SERVER ONLY, like lib/question/panel.ts: the question page, a server component, calls it.
 *
 * Holds only what the findings pages show every role with `record:read`: the finding's id and the name the
 * findings list gives it, and per open mitigation its text, the assigned person's name, the due date, overdue and the
 * status. Mapped field by field; no user id, email, description or raw row.
 */
export type QuestionOpenWork = {
  findings: Array<{
    findingId: string; title: string;
    mitigations: Array<{ what: string | null; assignedTo: string; dueDate: CalendarDate; overdue: boolean; status: 'planned' | 'in_progress' }>;
  }>;
};

/**
 * The name S-14 gives a finding (lib/findings/pageData.ts `titleOf`): a team finding its own title, or "Untitled finding";
 * a shortfall finding the question's text in the content version of the decision version it was raised from, or the
 * question id when that version is not found; an area finding its area's name.
 */
function titleOf(f: FindingView, versions: ReadonlyMap<string, DecisionVersionView>): string {
  switch (f.source) {
    case 'team': return f.title ?? FINDINGS_COPY.finding.untitled;
    case 'area': return areaFindingTitle(f);
    case 'item': return itemFindingTitle(f);
    case 'shortfall': {
      if (f.questionId === null) throw new FindingIntegrityError(`openWork: shortfall finding ${f.id} names no question`);
      const version = f.decisionVersionId === null ? undefined : versions.get(f.decisionVersionId);
      const text = version === undefined ? undefined : loadContent(version.content.semver as never).questions.get(f.questionId)?.text;
      return text ?? f.questionId;
    }
    default: return unknownFindingSource(f.source, 'openWork titleOf');
  }
}

/** Whether the open finding is about this question: its own question, for an area finding a line of it that has not moved, for one of open items an item of it that is open. */
function holdsQuestion(f: FindingView, questionId: string): boolean {
  switch (f.source) {
    case 'area': return questionsStillOn(f).includes(questionId);
    case 'item': return itemsOf(f).list.some((i) => i.questionId === questionId && i.state.state === 'open');
    case 'shortfall': case 'team': return f.questionId === questionId;
    default: return unknownFindingSource(f.source, 'openWork holdsQuestion');
  }
}

/**
 * `NotFoundError` for a project that is not this organisation's or does not exist, before anything else is read
 * (NFR-SEC-02). Every read runs in `withOrg`: the project check here, and the data layer's
 * `listFindings`, `projectFollowUp` and `decisionHistory`.
 */
export async function loadQuestionOpenWork(
  ctx: OrgContext, p: { projectId: string; stage: Stage; questionId: string; today: CalendarDate },
): Promise<QuestionOpenWork> {
  const project = await withOrg(ctx, (tx) => tx.project.findFirst({ where: { id: p.projectId }, select: { id: true } }));
  if (project === null) throw new NotFoundError();

  const findings = (await listFindings(ctx, p.projectId, p.stage, p.today))
    .filter((f) => f.state === 'open' && holdsQuestion(f, p.questionId));
  if (findings.length === 0) return { findings: [] };

  const [followUp, history] = await Promise.all([
    projectFollowUp(ctx, p.projectId, p.today, { includeArchived: true }),
    // Only a shortfall finding is named from the version it was raised from; an area finding by its area, a team finding by its title.
    findings.some((f) => f.source === 'shortfall' && f.decisionVersionId !== null) ? decisionHistory(ctx, p.projectId, p.questionId) : [],
  ]);
  const versions = new Map(history.map((v) => [v.id, v]));
  const open = followUp.open[p.stage];

  return {
    findings: findings.map((f) => ({
      findingId: f.id,
      title: titleOf(f, versions),
      mitigations: open.filter((m) => m.findingId === f.id).sort(compareFollowUp).map((m) => ({
        what: m.what, assignedTo: m.owner.name, dueDate: m.dueDate, overdue: m.overdue, status: m.status,
      })),
    })),
  };
}
