import type { OrgRole } from '@prisma/client';
import type { ScopeAnswer, StatusMarkKind } from '@/components/ui/types';
import type { DecisionToCheck } from '@/lib/findings/decisionEnds';
import type { Tally } from '@/lib/ui/marks';
import type { FindingView, FollowUpItem, StageReviewView, UserRef } from '@/types/api';
import type { CalendarDate, Stage, UtcInstant } from '@/types/record';

/** Home's data types: the next step, the changes since, and each role's variant. */

/** The person's newest saved entry in an active project of the organisation. */
export type SavedRef = { projectId: string; projectName: string; stage: Stage; questionId: string; at: UtcInstant };

/** Home's "Your next step": one question, where it is, and which rule chose it. */
export type NextStep = { projectId: string; projectName: string; stage: Stage; questionId: string; questionText: string;
  position: { n: number; of: number }; rule: 'next-open' | 'last-saved' | 'first-open'; lastSavedOn: UtcInstant | null };

/** The project page's primary action: where it goes and which of its two words it carries. */
export type ContinueTarget = { stage: Stage; questionId: string | null; label: 'continue' | 'start' };

/**
 * Saved changes of one person, of one kind, in one project's stage, on one day: `decisions` counts the questions decided
 * (a withdrawal included), `finding` the team and earlier findings raised, `added_to_finding` the area findings a line
 * was added to, the first line included, `seal` the seals made, `finding_decisions` the decisions about findings recorded or ended, and
 * `ended` those that ended by themselves, the one kind with nobody beside it (`who` is null). `day` is the East Africa date of the
 * changes, as "today" is; `latestAt` the newest of them.
 */
/** The kinds of change Home lists. */
export type ChangeKind = 'decisions' | 'finding_decisions' | 'finding' | 'added_to_finding' | 'seal' | 'ended';
export type ChangeGroup = { day: CalendarDate; latestAt: UtcInstant; who: UserRef | null; kind: ChangeKind;
  count: number; projectId: string; projectName: string; stage: Stage };

/**
 * One stage of a project as Home shows it: its open items, then its recorded part as a row of marks with the tally.
 * `nextOpen` is the stage's first question with no decision, in question order, for the stage plate's "Next:" line;
 * `null` when none is open.
 */
export type StageOpen = { stage: Stage; noDecision: number; openFindings: number; openQuestions?: number; overdueMitigations: number;
  stops: RouteStop[]; tally: Tally;
  nextOpen: { questionId: string; questionText: string; position: { n: number; of: number } } | null };

/**
 * A stop of a stage's row of marks, equal to RouteRow's `stops` element (a type test pins the two). `scopeAnswer` is the
 * personal data question's answer.
 */
export type RouteStop = { id: string; kind: StatusMarkKind; title: string; href?: string; current?: boolean; scopeAnswer?: ScopeAnswer };

export type HomeData =
  | { variant: 'recorder'; base: HomeBase; next: NextStep | null; assigned: FollowUpItem[]; since: { from: UtcInstant; groups: ChangeGroup[]; more: boolean } | null;
      focus: { projectId: string; projectName: string; stages: StageOpen[] } | null; lead: TeamLead | null; otherProjects: number }
  | { variant: 'reviewer'; base: HomeBase; assigned: FollowUpItem[]; unsealed: StageReviewView[]; changedSinceSeal: StageReviewView[]; raisedByMe: FindingView[] }
  | { variant: 'viewer'; base: HomeBase; assigned: FollowUpItem[]; recent: { groups: ChangeGroup[]; more: boolean }; open: Array<{ projectId: string; projectName: string; stages: StageOpen[] }> }
  | { variant: 'first-time'; base: HomeBase; canCreate: boolean };

/**
 * `projects` is the organisation's active projects (id and name, listProjectRows' order), read with the rest: a Home item
 * names its project by it when the organisation has more than one.
 */
export type HomeBase = {
  orgSlug: string; orgId: string; orgName: string; role: OrgRole; userId: string; userName: string; welcome: boolean; archivedCount: number;
  projects: ReadonlyArray<{ id: string; name: string }>;
};

/** The Owner's and Admin's addition, of active projects: the decisions that end soon or have just ended, overdue mitigations, and open findings with no mitigation. */
export type TeamLead = { toCheck: DecisionToCheck[]; overdue: FollowUpItem[]; withoutMitigation: FindingView[]; multiProject: boolean };
