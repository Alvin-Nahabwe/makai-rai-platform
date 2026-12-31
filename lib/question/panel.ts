import type { OrgRole } from '@prisma/client';
import { NotFoundError, withOrg, type OrgContext, type TenantTx } from '@/lib/data/tenant';
import type { Identity } from '@/lib/auth/identity';
import type { DeclaredDate, DeclaredPrecision, ScopeAnswer, Stage } from '@/types/record';
import type { ReasonCodeEntry } from '@/types/content';
import type { SealRef } from '@/types/seal';
import type { DecisionVersionView, ItemDecisionView } from '@/types/api';
import { can } from '@/lib/authz/policy';
import { loadContent, questionApplies, questionsInStage, reasonLabels, runningContent } from '@/lib/content/loader';
import { SCOPE_COPY } from '@/lib/question/scope/copy';
import { scopeThatCounts } from '@/lib/question/scopeThatCounts';
import { studyOnlyInUse } from '@/lib/question/studyOnly';
import { gateQuestionId } from '@/lib/project/applicability';
import { personalDataMismatch } from '@/lib/project/personalDataMismatch';
import { decisionHistory } from '@/lib/data/decisions';
import { itemsOfQuestion, type QuestionStanding } from '@/lib/data/questionItems';
import { usesTypedFindings } from '@/lib/content/typedFindings';
import type { QuestionItems } from '@/lib/question/items';
import { areaFindingNameIn, earlierFindingClosable, questionFindingLink } from '@/lib/data/findings';
import { primaryAreaName } from '@/lib/findings/lines';
import { sealsIncludingRows } from '@/lib/data/seals';
import { notAskedIn } from '@/lib/data/needsUse';
import { userRefs } from '@/lib/data/views';
import { loadFieldMap } from '@/lib/documents/fieldMaps';
import { notApplicablePrints, type NotApplicablePrints } from '@/lib/documents/notApplicablePrints';
import { panelQuestion, type PanelQuestion } from '@/lib/question/panelQuestion';

export type { PanelQuestion } from '@/lib/question/panelQuestion';

/** What S-12 (the question panel) shows, loaded once for the page (FR-DEC-01, FR-CNT-02, UX-08). */
export interface QuestionPanelData {
  orgSlug: string; projectId: string; projectArchived: boolean; stage: Stage;
  question: PanelQuestion;                  // wording of the version the current decision was answered against (FR-CNT-07)
  runningQuestion: PanelQuestion;           // wording in the running content (FR-CNT-08 marker)
  position: { index: number; total: number; previousId: string | null; nextId: string | null };
  current: DecisionVersionView | null; historyCount: number;
  seals: SealRef[]; reasonCodes: ReasonCodeEntry[];
  /** The main reasons that only an earlier version offers, by code: the form names one that the answer or its draft still holds. Absent with none. */
  droppedReasons?: Readonly<Record<string, string>>;
  members: Array<{ userId: string; name: string }>; viewer: { userId: string; name: string; role: OrgRole };
  canWrite: boolean; canRaiseFinding: boolean; lastOwnSaveDate: DeclaredDate | null;
  /**
   * The question's open finding, the one S-12 links to: the open area finding holding its line
   * (`closable` never set: whether an area link says it can be closed now is not settled), else its open earlier
   * finding (`closable` as before).
   */
  openFinding: { findingId: string; closable?: true } | null; gateAnswer: ScopeAnswer | null; contentSemver: string;
  /**
   * The decision form's consequence data: `area` when the question has a line in an open area finding, with
   * that finding's area name (its own `riskArea`); `earlier` when its open earlier finding stands for it; `none`
   * otherwise, with the area a Partly or Not yet save would add it to (its primary area in running content), absent
   * while running content does not use area findings. Never the gap sentence.
   */
  consequence: { kind: 'area' | 'earlier' | 'none'; areaName?: string };
  /** On the personal data question only: what saving each answer does to the questions that depend on it. */
  scopeWords?: Readonly<Record<ScopeAnswer, string>>;
  orgId: string;                            // the draft key's organisation (UX-26)
  /**
   * The members who decided an earlier version of this question and have since left the organisation, by account id and the
   * name the server holds now ("Deleted user" for a deleted account, FR-EXP-03); absent when there are none. A name for an
   * account id only: the decision form names a decider a draft holds with it (lib/decision/form/departedDecider.ts), never
   * anything about which version is current.
   */
  formerDeciders?: Array<{ userId: string; name: string }>;
  /**
   * Where this question's Not applicable reason prints besides the working report and the mitigation plan, by the document code's
   * rule over the field maps (lib/documents/notApplicablePrints.ts). Absent: the form shows no print line.
   */
  notApplicablePrints?: NotApplicablePrints;
  /** Under content whose findings have types, for a person who may answer: what each answer would do, and what the form has to ask. */
  items?: QuestionItems;
  /** A problem that a check found is on the list for this question, whatever its present answer says. */
  problem?: true;
}

/**
 * What the loader hands the page beside the panel, which the client form inside it never gets: the project's name for the
 * page title, and whether, on the personal data question's own panel, the project form and the question's current answer
 * contradict each other (step 0, R7; always false for any other question), and what every reader sees beside the answer.
 */
export type QuestionPanelExtras = {
  projectName: string; personalDataDiffers: boolean;
  /** The recorded "No" to the personal data question does not count, because the form contradicts it: on that question's page, and on those of the questions that are asked all the same. */
  stillAsked: boolean;
  /** The answer says that the system will not be used beyond the study, and the project's form that it is in use. Both can be true. */
  inUseBeside: boolean;
  /** Nobody has to answer the question, because it needs a user and the project's form says that nobody uses the system. The form still takes an answer. */
  notAsked: boolean;
  /** Under content whose findings have types: the decision that stands on the question or that ended, and the record that it cannot be found out. */
  standing: QuestionStanding | null; limit: ItemDecisionView | null;
};

/**
 * The panel for one question of one project, with the extras above, or `NotFoundError` when the project or the question is not
 * this organisation's (NFR-SEC-02: row-level security makes another organisation's project invisible, so
 * it reads as absent) or the question is not in the running content's `p.stage`.
 *
 * Field sources (FR-CNT-07, FR-CNT-08, FR-DEC-10, UX-10, UX-11, UX-26): `question` is the wording of the
 * content version the current decision was answered against, unless there is no decision or the current
 * version is a withdrawal, when it is the running wording; `position.index` and `position.total` run over every
 * question of the stage in the stage's order, switched off by the gate or not, so no two questions share a place and
 * the total is the number All questions lists; `position.previousId` and `position.nextId` are the
 * nearest neighbours among the stage's questions that apply under the gate's current scope answer (a gate with no
 * answer shows them all) and that somebody has to answer, the question itself always included, so Previous and Next skip a
 * switched-off question (FR-CNT-04) and a switched-off question's own page leads to its applying neighbours;
 * `members` are the organisation's members other than the viewer;
 * `formerDeciders` come from the question's own history before the current version; the
 * current version's decider is on the page as its own;
 * `lastOwnSaveDate` is the declared date of the viewer's newest non-withdrawal version in this project;
 * `canWrite` and `canRaiseFinding` are the role's grant in a project that is not archived.
 */
export async function loadQuestionPanel(
  ctx: OrgContext, identity: Identity, p: { projectId: string; stage: Stage; questionId: string },
): Promise<QuestionPanelData & QuestionPanelExtras> {
  const running = runningContent();
  const runningQuestion = running.questions.get(p.questionId);
  if (runningQuestion === undefined || runningQuestion.stage !== p.stage) throw new NotFoundError();
  const gateId = gateQuestionId(running);

  const read = await withOrg(ctx, async (tx) => {
    const project = await tx.project.findFirst({ where: { id: p.projectId }, select: { name: true, archivedAt: true, org: { select: { slug: true } } } });
    if (project === null) throw new NotFoundError();
    const [memberships, lastOwn, gate, formDetails] = await Promise.all([
      tx.membership.findMany({ select: { userId: true } }),
      tx.decisionVersion.findFirst({
        where: { projectId: p.projectId, enteredById: identity.userId, OR: [{ status: null }, { status: { not: 'withdrawn' } }] },
        select: { declaredOn: true, declaredPrecision: true }, orderBy: [{ receivedAt: 'desc' }, { versionNumber: 'desc' }],
      }),
      gateId === null ? null : tx.decisionVersion.findFirst({
        where: { projectId: p.projectId, questionId: gateId }, select: { status: true, scopeAnswer: true }, orderBy: { versionNumber: 'desc' },
      }),
      tx.projectMetadata.findFirst({ where: { projectId: p.projectId }, select: { processesPersonalData: true, developmentStage: true, targetPopulation: true } }),
    ]);
    const noUse = await notAskedIn(tx, p.projectId);
    const names = await userRefs(tx, [identity.userId, ...memberships.map((m) => m.userId)]);
    return { project, memberships, lastOwn, gate, formDetails, names, noUse };
  });

  // The link, its closability and the consequence data come from one transaction, so they cannot disagree.
  const archived = read.project.archivedAt !== null;
  const canWrite = can(ctx.role, 'decision:write') && !archived;
  const [history, { link, about }] = await Promise.all([
    decisionHistory(ctx, p.projectId, p.questionId),
    // Everything as it was at one moment: a decision recorded between two of these reads would make them contradict each other.
    withOrg(ctx, async (tx) => {
      const link = await linkOf(tx);
      return { link, about: !usesTypedFindings(running) ? null : await itemsOfQuestion(tx, {
        projectId: p.projectId, question: runningQuestion, role: ctx.role, canWrite, older: link !== null && link.kind !== 'item', at: new Date(),
      }) };
    }, { isolationLevel: 'RepeatableRead' }),
  ]);
  async function linkOf(tx: TenantTx): Promise<{ kind: 'area'; findingId: string; areaName: string } | { kind: 'item'; findingId: string } | { kind: 'earlier'; findingId: string; closable: boolean } | null> {
    const found = await questionFindingLink(tx, p.projectId, p.questionId);
    if (found === null) return null;
    if (found.kind === 'earlier') return { kind: 'earlier', findingId: found.findingId, closable: await earlierFindingClosable(tx, p.projectId, found.findingId) };
    if (found.kind === 'item') return { kind: 'item', findingId: found.findingId };
    const name = await areaFindingNameIn(tx, p.projectId, found.findingId);
    // The consequence sentence quotes the area's name alone, retired or not (S-15 says when it is retired).
    return { kind: 'area', findingId: found.findingId, areaName: name.name };
  }
  const openFinding: QuestionPanelData['openFinding'] = link === null ? null
    : link.kind === 'earlier' && link.closable ? { findingId: link.findingId, closable: true } : { findingId: link.findingId };
  // A primary area content lacks is refused, never read as "no area".
  const primary = primaryAreaName(p.questionId, running);
  const consequence: QuestionPanelData['consequence'] = link?.kind === 'area' ? { kind: 'area', areaName: link.areaName }
    : link?.kind === 'earlier' ? { kind: 'earlier' } : primary === undefined ? { kind: 'none' } : { kind: 'none', areaName: primary };
  const current = history[0] ?? null;
  const seals = current === null ? [] : (await sealsIncludingRows(ctx, [current.id])).get(current.id) ?? [];

  const answeredAgainst = current !== null && current.status !== 'withdrawn' && current.content.semver !== running.semver
    ? loadContent(current.content.semver).questions.get(p.questionId)
    : undefined;
  const formSays = read.formDetails?.processesPersonalData ?? null;
  const recorded = read.gate !== null && read.gate.status !== 'withdrawn' ? (read.gate.scopeAnswer as ScopeAnswer | null) : null;
  const gateAnswer = scopeThatCounts(running, recorded, formSays);
  const inStage = questionsInStage(running, p.stage);
  const ordered = inStage.filter((q) => q.id === p.questionId || (questionApplies(running, q.id, gateAnswer) && !read.noUse.has(q.id)));
  const at = ordered.findIndex((q) => q.id === p.questionId);
  const formerDeciders = formerDecidersOf(history.slice(1));
  const dropped = Object.entries(reasonLabels()).filter(([code]) => !running.reasonCodes.some((c) => c.code === code));
  // One object for both when the versions are the same: React writes an object it has already written as a reference.
  const shown = panelQuestion(runningQuestion, read.formDetails?.targetPopulation ?? null);

  // R7: the form's answer is the stored boolean, or null with no form details. On the personal data question's own page the answer is the
  // one this page shows, `current`'s (none with no version or after a withdrawal), not `gateAnswer`: that one was read in an earlier
  // transaction, and a save between the two would make them disagree.
  const shownAnswer = current !== null && current.status !== 'withdrawn' ? current.scopeAnswer : null;
  const isGate = p.questionId === gateId;
  const personalDataDiffers = isGate && personalDataMismatch(formSays, shownAnswer);
  const stillAsked = isGate ? shownAnswer !== scopeThatCounts(running, shownAnswer, formSays) : runningQuestion.condition !== undefined && gateAnswer !== recorded;

  return {
    personalDataDiffers, stillAsked, notAsked: current === null && read.noUse.has(p.questionId), inUseBeside: usesTypedFindings(running) && current !== null && studyOnlyInUse(current, read.formDetails?.developmentStage ?? null), standing: about?.standing ?? null, limit: about?.limit ?? null,
    orgSlug: read.project.org.slug, projectId: p.projectId, projectName: read.project.name, projectArchived: archived, stage: p.stage,
    question: answeredAgainst === undefined ? shown : panelQuestion(answeredAgainst), runningQuestion: shown,
    position: { index: inStage.findIndex((q) => q.id === p.questionId), total: inStage.length, previousId: ordered[at - 1]?.id ?? null, nextId: ordered[at + 1]?.id ?? null },
    current, historyCount: history.length, seals, reasonCodes: [...running.reasonCodes],
    members: read.memberships
      .filter((m) => m.userId !== identity.userId)
      .flatMap((m) => { const ref = read.names.get(m.userId); return ref ? [{ userId: m.userId, name: ref.name }] : []; })
      .sort((a, b) => a.name.localeCompare(b.name) || a.userId.localeCompare(b.userId)),
    viewer: { userId: identity.userId, name: read.names.get(identity.userId)?.name ?? identity.name ?? identity.email, role: ctx.role },
    canWrite,
    canRaiseFinding: can(ctx.role, 'finding:raise') && !archived,
    lastOwnSaveDate: read.lastOwn === null ? null : declaredDateOf(read.lastOwn.declaredOn, read.lastOwn.declaredPrecision as DeclaredPrecision | null),
    // Nobody can close a finding in an archived project, so S-12 does not say it can now be closed.
    openFinding: openFinding === null || !archived ? openFinding : { findingId: openFinding.findingId }, consequence,
    gateAnswer, contentSemver: running.semver, orgId: ctx.orgId,
    ...(formerDeciders.length > 0 ? { formerDeciders } : {}),
    ...(dropped.length > 0 ? { droppedReasons: Object.fromEntries(dropped) } : {}),
    // What a "No" would do is asked of the same rule that decides it once it is saved.
    ...(isGate && { scopeWords: { ...SCOPE_COPY.saving, ...(scopeThatCounts(running, 'no', formSays) === null && { no: SCOPE_COPY.savingNoAgainstForm }) } }),
    ...(runningQuestion.type === 'gate' ? {} : { notApplicablePrints: notApplicablePrints(loadFieldMap('data_card'), loadFieldMap('model_card'), p.questionId) }),
    ...(about !== null && about.form !== null && { items: about.form }), ...(about?.problem === true && { problem: true as const }),
  };
}

/** The member deciders of `versions` marked as former members, once each, newest first: account id and name, nothing else. */
function formerDecidersOf(versions: readonly DecisionVersionView[]): Array<{ userId: string; name: string }> {
  const out: Array<{ userId: string; name: string }> = [];
  for (const v of versions) {
    const d = v.decidedBy;
    if (d?.kind !== 'member' || !d.user.formerMember || out.some((u) => u.userId === d.user.userId)) continue;
    out.push({ userId: d.user.userId, name: d.user.name });
  }
  return out;
}

/** 'YYYY', 'YYYY-MM' or 'YYYY-MM-DD' from the stored first day and its precision (W-3 note 7). */
function declaredDateOf(on: Date | null, precision: DeclaredPrecision | null): DeclaredDate | null {
  if (on === null || precision === null) return null;
  const day = on.toISOString().slice(0, 10);
  return precision === 'year' ? day.slice(0, 4) : precision === 'month' ? day.slice(0, 7) : day;
}
