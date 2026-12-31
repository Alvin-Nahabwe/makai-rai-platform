import type { OrgRole } from '@prisma/client';
import type { Identity } from '@/lib/auth/identity';
import type { DecisionToCheck } from '@/lib/findings/decisionEnds';
import { checkWindow, decisionsToCheck } from '@/lib/data/decisionsToCheck';
import { itemLine, FindingIntegrityError, areaTier, controlChoice, controlCoverage, offeredControls, placeEarlierFinding, shownLine, type ControlCoverage } from '@/lib/findings/lines';
import { isOver, type ItemStateName } from '@/lib/findings/itemState';
import { sectionsOf, type SectionKey } from '@/lib/findings/sections';
import { usesAreaFindings } from '@/lib/content/findingFields';
import { itemsAndLog, statedStages } from '@/lib/data/itemPage';
import { DECISION_FIELDS_COPY } from '@/lib/findings/decisionCopy';
import { FINDING_ITEMS_COPY } from '@/lib/findings/items/copy';
import type { EndedDecision, Barred, ItemsOfPage, PageItem } from '@/lib/findings/itemPage';
import { lineOrder } from '@/lib/findings/itemWords';
import { usesTypedFindings } from '@/lib/content/typedFindings';
import { questionOfAnswer } from '@/lib/question/changedSince';
import { can } from '@/lib/authz/policy';
import { NotFoundError, withOrg, type OrgContext, type TenantTx } from '@/lib/data/tenant';
import { loadRecords } from '@/lib/data/findingRecords';
import type { LineState } from '@/lib/data/oldFindings';
import {
  acceptedRisksToLookAgain, decisionClosureOf, findingDetail, findingsById, findingLineStates, findingsToCloseByDecision, isShortfallClosure, listFindings,
  mitigationHistory, mitigationOwnerCandidates, reportedFromOutside,
} from '@/lib/data/findings';
import { ownerCannotAct } from '@/lib/data/followup';
import { contentRefById } from '@/lib/data/framework';
import { stagesThatApply } from '@/lib/project/applicability';
import { userRefs } from '@/lib/data/views';
import { loadContent, runningContent } from '@/lib/content/loader';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import { closureOf, isClosingRecord, recordClosedFinding, reopenedAt, type Closure, type ClosureDecision, type ClosureMitigation } from '@/lib/findings/closure';
import type { FindingTier, LoadedContent, LoadedQuestion } from '@/types/content';
import { groupFindings, type FindingRank } from '@/lib/findings/groups';
import {
  areaFindingTitle, areaOf, countsAsWord, itemFindingTitle, itemsOf, decisionStatusWord, findingSourceLabel, findingStateLabel, STAGE_NAMES, unknownFindingSource,
} from '@/lib/findings/labels';
import { eatDate, isOverdue } from '@/lib/followup/overdue';
import { STAGES, type CalendarDate, type FindingState, type MitigationKind, type MitigationStatus, type OutsideRole, type Stage, type StoredDecisionStatus } from '@/types/record';
import type { AcceptedRiskView, AreaLineRef, FindingDetailView, FindingItems, FindingView, ItemDecisionView, MitigationVersionView, UserRef } from '@/types/api';

/**
 * What S-14 and S-15 show, loaded once for the page (SRS 7.4.2 S-14 and S-15 rows, W-5, W-6). Each loader is one read path:
 * the project's name and `archivedAt` through `withOrg`, then the findings services, with `today = eatDate(new Date())`. A finding
 * of another project, a project of another organisation and a non-member all read as `NotFoundError` (NFR-SEC-02); this
 * module decides nothing about who may act beyond the `can` flags the views read, and every write is re-checked by its route.
 */

/** `?raise=1&stage=&questionId=&versionId=` (UX-14): the stage and question S-12 opened the raise form from. */
export interface RaisePrefill { stage: Stage; questionId: string | null; versionId: string | null }

/** The raise form's data: the stages, each stage's risk areas, and the prefill with the question's own areas listed first. */
export interface RaiseFormData {
  areas: Record<Stage, Array<{ id: string; name: string }>>;
  /** The form asks who outside the team reported the finding. */
  asksReport: boolean;
  prefill: { stage: Stage; questionId: string; questionText: string; versionId: string | null; versionNumber: number | null; areaIds: string[] } | null;
}

/**
 * One line on S-14 or S-15: an area finding's question with its gap sentence and tier in running content, or, when the question
 * asks something else since the current answer, with that answer's own sentence (`wordsOfLine`) (null
 * for a question running content no longer holds, `removed`, shown under "Question removed"), the question's current answer and
 * the line's live status.
 */
export interface LineItem {
  questionId: string; gapSentence: string | null; tier: FindingTier | null; removed: boolean;
  /** The question's text, from the content `gapSentence` is read from, shown when a live question has no gap sentence; null when removed. */
  questionText: string | null;
  answer: StoredDecisionStatus | null; status: LineState['status'];
  /** The current answer in the question's own words in the content version it was given under (S-14 and S-15 print it); null with no answer. */
  answerWord: string | null;
  /** No control covers this practice, so its line says so instead of offering the area's controls. */
  noControlCovers: boolean;
  /** A checklist line's options its current answer leaves unticked; null for any other line, and on S-14. */
  unticked: string[] | null;
  /** Of a line that stands on a newer finding now: that finding. */
  movedTo: { id: string; title: string } | null;
}

/** One row of S-14: what a finding is called, where it came from and how it stands, as text. */
export interface FindingListItem {
  id: string; stage: Stage; title: string; sourceLabel: string; stateLabel: string; state: FindingState;
  /** The status `sourceLabel` names ("From a decision: Partly"), so the page can define it; null when it names none. */
  sourceStatus: StoredDecisionStatus | null;
  /** Set for the "close it" groups: why, and the decision version that closes it (the close-by-decision request's body), or for an area finding its line set. */
  decisionVersionId: string | null; closeReason: 'decision_done' | 'decision_withdrawn' | 'gate_no' | 'area_in_place' | null;
  closeLines: AreaLineRef[] | null;
  openMitigations: number; overdueMitigations: number; raisedAt: string;
  /** No open mitigation, as S-14's "no open mitigation" subgroup reads it (`FindingView.hasNoMitigation`). */
  hasNoMitigation: boolean;
  /** An area finding, an earlier (shortfall) finding, a team finding, or a finding of open items. */
  kind: 'area' | 'earlier' | 'team' | 'item';
  /** Somebody outside the team reported it. */
  fromOutside?: true;
  /**
   * Where it shows: an area finding its own area (named from an older content version when `retired`); an earlier
   * finding the area of its question's primary area in running content; a team finding its risk area (`name` null when no
   * content names it). Null for a team finding with no area, for an earlier finding whose question was removed
   * (`questionRemoved`), and for any earlier finding while running content does not use area findings.
   */
  area: { id: string; name: string | null; retired: boolean } | null;
  questionRemoved: boolean;
  /** An area finding's tier over its lines (a question counted once), an earlier finding's question's; null otherwise. */
  tier: FindingTier | null;
  /** An area finding's lines, in the order they were added; empty for the others. */
  lines: LineItem[];
  /** How many lines are short now (an earlier finding: 1 while open and its question short). */
  shortLines: number;
  /**
   * Whether it shows its area's controls, and why not (`controlCoverage`): an area finding by
   * its lines, an earlier finding as the one line of its question, a team finding always.
   */
  coverage: ControlCoverage;
  /** S-14: how many controls it offers of the area it is placed in (`offeredControls`); 0 when it is in none, or in a retired one. */
  controlCount: number;
  /** S-14: a closed earlier finding shows under its area as history, folded by default. */
  folded: boolean;
  /**
   * An earlier finding's question's gap sentence in running content, which S-14 prints in place of the question repeated back;
   * null for the others, and while running content does not use area findings.
   */
  gapSentence: string | null;
  /** A finding of open items: their type and each with its state; null for the others. */
  items: FindingItems | null;
  /** A mitigation is done and the finding is still open: the work closes nothing until the question is answered again. */
  doneNotAnswered: boolean;
}

/**
 * An area heading of S-14: name, tier and controls, and the findings listed under it (area findings and earlier
 * findings, never team findings) in the order the groups list them. `areaId` null is the "Question removed" heading. Area-level
 * actions only where an open area finding exists (`areaFindingId`); an area holding only earlier findings has none.
 */
export interface AreaHeading {
  stage: Stage; areaId: string | null; name: string; retired: boolean; tier: FindingTier | null;
  findingIds: string[]; areaFindingId: string | null; areaActions: boolean;
}

export interface StageGroupData {
  stage: Stage; name: string; count: number;
  noMitigation: FindingListItem[]; overdue: FindingListItem[]; other: FindingListItem[];
}

export interface FindingsPageData {
  orgSlug: string; orgId: string; projectId: string; projectName: string; archived: boolean;
  userId: string; stageFilter: Stage | null; canRaise: boolean; canClose: boolean;
  /** Area-level buttons: the role may add a mitigation (`mitigation:write`) or accept a risk (`risk:accept`), in a project not archived. */
  canMitigate: boolean; canAccept: boolean;
  /** S-14: running content uses area findings, so findings show under area headings; false keeps the page as it was. */
  usesAreas: boolean;
  /** S-14: the stages this project does not reach that still hold a finding the page lists, in stage order. */
  notApplying: Stage[];
  /** The `shown` query value (UX-40): how many items of each list the person asked for, or null for the first page. */
  shown: string | null;
  /** True when the project has no finding at all (not when the filter hides them). */
  empty: boolean;
  /** "Ready to close" in three groups, in this order: the decision changed, the decision withdrawn, the question no longer applies (`gate_no`). */
  decisionDone: FindingListItem[]; decisionWithdrawn: FindingListItem[]; gateNo: FindingListItem[]; stages: StageGroupData[];
  lookAgain: FindingListItem[]; closed: FindingListItem[]; withdrawn: FindingListItem[];
  /** S-14: the area headings per stage, in stage order, then area order in running content; "Question removed" last. */
  areaHeadings: AreaHeading[];
  raise: RaiseFormData | null;
  /** Once findings have types, the page's sections in their order, in place of the groups above; null before. */
  sections: Array<{ key: SectionKey; items: FindingListItem[] }> | null;
  /** The decisions that end soon or have just ended by themselves, under the page's filter; none before findings have types. */
  toCheck: DecisionToCheck[];
  /** The open findings and the open questions on findings of open items, under the page's filter. */
  openCount: { findings: number; questions: number };
}

interface VersionInfo { versionNumber: number; status: StoredDecisionStatus | null; contentSemver: string }

/** The decision versions the findings name, with the semver of the content each was answered against. */
async function versionsOf(tx: TenantTx, ids: readonly (string | null)[]): Promise<Map<string, VersionInfo>> {
  const wanted = [...new Set(ids.filter((i): i is string => i !== null))];
  const out = new Map<string, VersionInfo>();
  if (wanted.length === 0) return out;
  const rows = await tx.decisionVersion.findMany({ where: { id: { in: wanted } }, select: { id: true, versionNumber: true, status: true, contentVersionId: true } });
  const semvers = new Map<string, string>();
  for (const contentVersionId of new Set(rows.map((r) => r.contentVersionId))) {
    semvers.set(contentVersionId, (await contentRefById(tx, contentVersionId)).semver);
  }
  for (const r of rows) {
    out.set(r.id, { versionNumber: r.versionNumber, status: r.status as StoredDecisionStatus | null, contentSemver: semvers.get(r.contentVersionId) as string });
  }
  return out;
}

/**
 * The question in the content version the decision was answered against, whose own words name the answer on the findings
 * pages: the same content the page's question text comes from, so one page never mixes voices. Undefined with
 * no version or no such question; the caller then prints the shared word.
 */
function ownQuestionOf(questionId: string | null, version: VersionInfo | undefined): LoadedQuestion | undefined {
  return questionId === null || version === undefined ? undefined : loadContent(version.contentSemver as never).questions.get(questionId);
}

/** The question as the line's current answer was given: that content version's; undefined when it does not hold the question. */
const answeredQuestionOf = (l: Pick<LineState, 'questionId' | 'currentSemver'>): LoadedQuestion | undefined =>
  loadContent(l.currentSemver as never).questions.get(l.questionId);

/** A question's text in the content version a decision was answered against, or in the running content; the id when the content lacks it. */
function questionTextOf(questionId: string, version: VersionInfo | undefined): string {
  const content = version === undefined ? runningContent() : loadContent(version.contentSemver as never);
  return content.questions.get(questionId)?.text ?? questionId;
}

/**
 * A finding's name on S-14 and S-15: a team finding its title ("Untitled finding" when erased); a shortfall finding the question's
 * text in the content version it was raised against (it stores no title, 5.1), else the question id; an area finding its area's
 * name.
 */
function titleOf(f: Pick<FindingView, 'id' | 'source' | 'title' | 'questionId' | 'area' | 'items'>, version: VersionInfo | undefined): string {
  switch (f.source) {
    case 'team': return f.title ?? FINDINGS_COPY.finding.untitled;
    case 'area': return areaFindingTitle(f);
    case 'item': return itemFindingTitle(f);
    case 'shortfall': {
      if (f.questionId === null) throw new FindingIntegrityError(`findings page: shortfall finding ${f.id} names no question`);
      const text = version === undefined ? undefined : loadContent(version.contentSemver as never).questions.get(f.questionId)?.text;
      return text ?? f.questionId;
    }
    default: return unknownFindingSource(f.source, 'findings page titleOf');
  }
}

/** The question that words a line: running content's, unless it asks something else since the line's current answer (`questionOfAnswer`). */
const wordsOfLine = (l: Pick<LineState, 'questionId' | 'currentSemver' | 'currentStatus'>, running: LoadedContent): LoadedQuestion | undefined =>
  questionOfAnswer(running.questions.get(l.questionId), answeredQuestionOf(l), l.currentSemver, l.currentStatus);

/** An earlier finding's gap sentence, from its one line (`wordsOfLine`): its heading, and the words of every link to it. */
function earlierGap(questionId: string, states: readonly LineState[], running: LoadedContent): string | null {
  const l = states.find((s) => s.questionId === questionId);
  if (l === undefined) throw new FindingIntegrityError(`findings page: the earlier finding of ${questionId} has no live line`);
  return wordsOfLine(l, running)?.gapSentence ?? null;
}

/** What became of an item, as a word beside its line; nothing beside one that is open. */
function itemStateWord(s: ItemStateName): string | null {
  if (s === 'open') return null;
  // An earlier item is not listed: its question's later one is.
  if (s === 'earlier') throw new FindingIntegrityError('findings page: an earlier item has no word');
  return FINDINGS_COPY.items.state[s === 'withdrawn' ? 'answer_withdrawn' : s];
}

function movedLine(l: LineState, called: ReadonlyMap<string, string>): LineItem['movedTo'] {
  if (l.movedTo === undefined) return null;
  const title = called.get(l.movedTo);
  if (title === undefined) throw new FindingIntegrityError(`findings page: the newer finding ${l.movedTo} of ${l.questionId} was not read`);
  return { id: l.movedTo, title };
}

/** Where a finding shows and sorts, from its view, its live lines and running content. */
type Placement = Pick<FindingListItem, 'kind' | 'area' | 'questionRemoved' | 'tier' | 'lines' | 'shortLines' | 'folded' | 'gapSentence' | 'coverage' | 'controlCount'> & { areaOrder: number };

/** `called`: what the newer findings that lines moved to are called, by id. */
function placementOf(f: FindingView, states: readonly LineState[], running: LoadedContent, called: ReadonlyMap<string, string>, lookAgain = false): Placement {
  const areas = usesAreaFindings(running);
  const keys = [...running.areas.keys()];
  const areaOrder = (id: string | null) => (id === null || !keys.includes(id) ? keys.length : keys.indexOf(id));
  switch (f.source) {
    case 'area': {
      const summary = areaOf(f);
      // findings_area_check: an area finding names its risk area.
      if (f.riskArea === null) throw new FindingIntegrityError(`findings page: area finding ${f.id} has no risk area`);
      const byQuestion = new Map(states.map((l) => [l.questionId, l]));
      const lines = summary.questionIds.map((questionId): LineItem => {
        const l = byQuestion.get(questionId);
        if (l === undefined) throw new FindingIntegrityError(`findings page: line of ${questionId} on ${f.id} has no live status`);
        const q = running.questions.get(questionId);
        const words = wordsOfLine(l, running);
        return {
          questionId, gapSentence: words?.gapSentence ?? null, tier: q?.tier ?? null, removed: l.removed, questionText: words?.text ?? null,
          answer: l.currentStatus, status: l.status,
          answerWord: l.currentStatus === null ? null : decisionStatusWord(l.currentStatus, answeredQuestionOf(l), l.currentWaived), noControlCovers: q?.noControlCovers === true, unticked: null,
          movedTo: movedLine(l, called),
        };
      });
      // A question counted once; a removed question carries no tier; content without area findings has no tiers.
      const shown = states.map((l) => shownLine(l, running));
      const held = [...new Set(lines.filter((l) => !l.removed).map((l) => l.questionId))];
      return {
        kind: 'area', area: { id: f.riskArea, name: summary.name, retired: summary.retired }, questionRemoved: false,
        tier: areas && held.length > 0 ? areaTier(held, running) : null, lines,
        shortLines: lines.filter((l) => l.status === 'short').length, folded: false, gapSentence: null, areaOrder: areaOrder(f.riskArea),
        coverage: controlCoverage(f, running, shown), controlCount: offeredControls(f, f.riskArea, running, shown).length,
      };
    }
    case 'shortfall': {
      if (f.questionId === null) throw new FindingIntegrityError(`findings page: shortfall finding ${f.id} names no question`);
      const removed = !running.questions.has(f.questionId);
      const place = areas && !removed ? placeEarlierFinding(f.questionId, running) : null;
      let area: Placement['area'] = null;
      if (place?.kind === 'area') {
        const named = running.areas.get(place.areaId);
        // The content check keeps a primary area among the content's areas.
        if (named === undefined) throw new FindingIntegrityError(`findings page: primary area ${place.areaId} of ${f.questionId} is not in running content`);
        area = { id: place.areaId, name: named.name, retired: false };
      }
      return {
        kind: 'earlier', area, questionRemoved: removed, tier: areas && !removed ? running.questions.get(f.questionId)?.tier ?? null : null, lines: [],
        shortLines: f.state === 'open' && states.some((l) => l.status === 'short') ? 1 : 0,
        // Closed history folds; an acceptance due to be looked at again asks for action, so it does not.
        folded: !lookAgain && (f.state === 'closed_mitigation' || f.state === 'closed_accepted_risk'), areaOrder: areaOrder(area?.id ?? null),
        gapSentence: areas && !removed ? earlierGap(f.questionId, states, running) : null,
        coverage: controlCoverage(f, running, []), controlCount: area === null ? 0 : offeredControls(f, area.id, running, []).length,
      };
    }
    case 'team':
      return {
        kind: 'team', area: f.riskArea === null ? null : { id: f.riskArea, name: running.areas.get(f.riskArea)?.name ?? null, retired: !running.areas.has(f.riskArea) },
        questionRemoved: false, tier: null, lines: [], shortLines: 0, folded: false, gapSentence: null, areaOrder: areaOrder(f.riskArea),
        coverage: 'covered', controlCount: f.riskArea === null ? 0 : offeredControls(f, f.riskArea, running, []).length,
      };
    case 'item': {
      const summary = areaOf(f);
      if (f.riskArea === null) throw new FindingIntegrityError(`findings page: finding ${f.id} of open items has no risk area`);
      const { type, list } = itemsOf(f);
      const shown = list.filter((i) => i.state.state !== 'earlier');
      const lines = shown.map((i): LineItem => {
        const q = running.questions.get(i.questionId);
        return {
          questionId: i.questionId, gapSentence: i.sentence, tier: q?.tier ?? null, removed: q === undefined, questionText: q?.text ?? null, answer: null,
          status: i.state.state === 'withdrawn' ? 'withdrawn' : isOver(i.state.state) ? 'in_place' : 'short', answerWord: itemStateWord(i.state.state), noControlCovers: q?.noControlCovers === true, unticked: null, movedTo: null,
        };
      });
      const held = [...new Set(lines.filter((l) => !l.removed).map((l) => l.questionId))];
      const forControls = shown.map((i) => itemLine(type, i, running));
      return {
        kind: 'item', area: { id: f.riskArea, name: summary.name, retired: summary.retired }, questionRemoved: false,
        tier: areas && held.length > 0 ? areaTier(held, running) : null, lines, shortLines: list.filter((i) => i.state.state === 'open').length,
        folded: false, gapSentence: null, areaOrder: areaOrder(f.riskArea),
        coverage: controlCoverage(f, running, forControls), controlCount: offeredControls(f, f.riskArea, running, forControls).length,
      };
    }
    default: return unknownFindingSource(f.source, 'findings page placementOf');
  }
}

/**
 * Whose live lines S-14 and S-15 read: every area finding, and an earlier finding only under content that uses area findings (its
 * line gives its gap sentence, and orders S-14 while it is open; no statement added on earlier content).
 */
const needsLines = (f: Pick<FindingView, 'source'>, running: LoadedContent): boolean =>
  f.source === 'area' || (f.source === 'shortfall' && usesAreaFindings(running));

type ClosingInfo = { reason: 'decision_done' | 'decision_withdrawn' | 'gate_no'; decisionVersionId: string } | { reason: 'area_in_place'; lines: AreaLineRef[] };

function itemOf(
  f: FindingView, version: VersionInfo | undefined, accepted: Pick<AcceptedRiskView, 'acceptedBy' | 'accepterRole'> | null,
  closing: ClosingInfo | undefined, closedByRecord: boolean, placement: Placement, doneNotAnswered: boolean,
): FindingListItem {
  const { areaOrder: _areaOrder, ...placed } = placement;
  return {
    id: f.id, stage: f.stage, title: titleOf(f, version), state: f.state,
    decisionVersionId: closing !== undefined && closing.reason !== 'area_in_place' ? closing.decisionVersionId : null,
    closeReason: closing?.reason ?? null, closeLines: closing !== undefined && closing.reason === 'area_in_place' ? closing.lines : null,
    sourceLabel: findingSourceLabel(f, version === undefined ? null : { versionNumber: version.versionNumber, status: version.status, question: ownQuestionOf(f.questionId, version) }),
    sourceStatus: f.source === 'shortfall' && version !== undefined ? version.status : null,
    stateLabel: closedByRecord ? FINDINGS_COPY.labels.closed : findingStateLabel(f.state, accepted),
    openMitigations: f.openMitigations, overdueMitigations: f.overdueMitigations, raisedAt: f.raisedAt, hasNoMitigation: f.hasNoMitigation,
    ...placed, items: f.source === 'item' ? itemsOf(f) : null, doneNotAnswered,
  };
}

/**
 * S-14's area headings: one per (stage, area) holding an area or earlier finding of `listed` (in that order),
 * and one "Question removed" per stage for earlier findings whose question running content no longer holds. Findings of open items, team findings and,
 * while running content does not use area findings, unplaced earlier findings are under none.
 */
function areaHeadingsOf(listed: readonly FindingListItem[], questionOf: ReadonlyMap<string, string | null>, running: LoadedContent): AreaHeading[] {
  const areas = usesAreaFindings(running);
  const keys = [...running.areas.keys()];
  const headings = new Map<string, AreaHeading & { order: number; questions: Set<string> }>();
  for (const i of listed) {
    if (i.kind === 'team' || i.kind === 'item' || (i.area === null && !i.questionRemoved)) continue;
    const areaId = i.questionRemoved ? null : (i.area as NonNullable<FindingListItem['area']>).id;
    const key = `${i.stage}\u0000${areaId ?? ''}`;
    let h = headings.get(key);
    if (h === undefined) {
      h = {
        stage: i.stage, areaId, name: areaId === null ? FINDINGS_COPY.finding.questionRemoved : (i.area?.name as string), retired: i.area?.retired ?? false,
        tier: null,
        findingIds: [], areaFindingId: null, areaActions: false,
        order: areaId === null ? keys.length + 1 : keys.includes(areaId) ? keys.indexOf(areaId) : keys.length,
        questions: new Set(),
      };
      headings.set(key, h);
    }
    h.findingIds.push(i.id);
    if (i.kind === 'area' && i.state === 'open' && h.areaFindingId === null) h.areaFindingId = i.id;
    for (const l of i.lines) if (!l.removed) h.questions.add(l.questionId);
    const q = questionOf.get(i.id);
    if (i.kind === 'earlier' && !i.questionRemoved && q != null) h.questions.add(q);
  }
  // The heading's tier over every question it lists, each once. Order: stage, then must-have before good practice before
  // no tier, then area order; "Question removed" last in its stage.
  const tierPlace = (t: FindingTier | null) => (t === 'must-have' ? 0 : t === 'good-practice' ? 1 : 2);
  return [...headings.values()].map(({ questions, ...h }) => ({
    ...h, tier: areas && h.areaId !== null && questions.size > 0 ? areaTier([...questions], running) : null, areaActions: h.areaFindingId !== null,
  })).sort((x, y) => STAGES.indexOf(x.stage) - STAGES.indexOf(y.stage) || Number(x.areaId === null) - Number(y.areaId === null)
    || tierPlace(x.tier) - tierPlace(y.tier) || x.order - y.order).map(({ order: _order, ...h }) => h);
}

/** The decision versions closing records name, as `closureOf` reads them, inside the caller's `withOrg`. */
async function closureDecisions(tx: TenantTx, ids: readonly (string | null)[]): Promise<Map<string, ClosureDecision>> {
  const wanted = [...new Set(ids.filter((i): i is string => i !== null))];
  if (wanted.length === 0) return new Map();
  const rows = await tx.decisionVersion.findMany({ where: { id: { in: wanted } }, select: { id: true, questionId: true, scopeAnswer: true } });
  return new Map(rows.map((r) => [r.id, { questionId: r.questionId, scopeAnswer: r.scopeAnswer }]));
}

/**
 * S-14: the findings of `closed` (state `closed_mitigation`) that their "Close finding" record closed, by `closureOf`,
 * in one tenant-scoped read of their mitigation versions and reopens. The row shows the label only.
 */
async function closedByRecords(ctx: OrgContext, closed: readonly FindingView[]): Promise<Set<string>> {
  const out = new Set<string>();
  if (closed.length === 0) return out;
  const ids = closed.map((f) => f.id);
  return withOrg(ctx, async (tx) => {
    const [versions, reopens] = await Promise.all([
      tx.mitigationVersion.findMany({
        where: { findingId: { in: ids } }, orderBy: { versionNumber: 'asc' },
        select: { findingId: true, mitigationId: true, kind: true, status: true, findingSeq: true, closureDecisionVersionId: true },
      }),
      tx.findingEvent.findMany({ where: { findingId: { in: ids }, kind: 'reopened' }, select: { findingId: true, kind: true, findingSeq: true } }),
    ]);
    // The row shows the label only, and `closureOf` decides that without the cause: no decision versions are read here.
    const noDecisions = new Map<string, ClosureDecision>();
    for (const f of closed) {
      const byMitigation = new Map<string, ClosureMitigation>();
      for (const v of versions.filter((x) => x.findingId === f.id)) {
        const seen = byMitigation.get(v.mitigationId);
        byMitigation.set(v.mitigationId, {
          versions: (seen?.versions ?? 0) + 1,
          current: { kind: v.kind as MitigationKind, status: v.status as MitigationStatus, findingSeq: v.findingSeq, closureDecisionVersionId: v.closureDecisionVersionId },
        });
      }
      const closure = closureOf({
        state: f.state, source: f.source, questionId: f.questionId, reopenedAt: reopenedAt(reopens.filter((e) => e.findingId === f.id)),
        mitigations: [...byMitigation.values()], decisions: noDecisions,
      });
      if (closure !== null) out.add(f.id);
    }
    return out;
  });
}

/** Those of the open findings that hold a mitigation which is done: the work alone closes nothing. One read. */
async function withWorkDone(ctx: OrgContext, ids: readonly string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const rows = await withOrg(ctx, (tx) => tx.mitigationVersion.findMany({
    where: { findingId: { in: [...ids] } }, orderBy: { versionNumber: 'asc' }, select: { findingId: true, mitigationId: true, status: true },
  }));
  const latest = new Map(rows.map((r) => [r.mitigationId, r]));
  return new Set([...latest.values()].filter((r) => r.status === 'done').map((r) => r.findingId));
}

/** The current accepted risk of each finding (the highest findingSeq above its latest reopen, 5.3 item 11 rule 2) as the S-14 label needs it, in one read. */
async function currentAcceptedRisks(ctx: OrgContext, ids: readonly string[]): Promise<Map<string, Pick<AcceptedRiskView, 'acceptedBy' | 'accepterRole'> | null>> {
  const out = new Map<string, Pick<AcceptedRiskView, 'acceptedBy' | 'accepterRole'> | null>();
  if (ids.length === 0) return out;
  return withOrg(ctx, async (tx) => {
    const [risks, reopens] = await Promise.all([
      tx.acceptedRisk.findMany({ where: { findingId: { in: [...ids] } }, orderBy: { findingSeq: 'asc' } }),
      tx.findingEvent.findMany({ where: { findingId: { in: [...ids] }, kind: 'reopened' }, select: { findingId: true, findingSeq: true } }),
    ]);
    const reopenedAt = (id: string) => Math.max(0, ...reopens.filter((e) => e.findingId === id).map((e) => e.findingSeq));
    const refs = await userRefs(tx, risks.map((r) => r.acceptedByUserId).filter((u): u is string => u !== null));
    for (const id of ids) {
      const current = risks.filter((r) => r.findingId === id && r.findingSeq > reopenedAt(id)).at(-1);
      if (current === undefined) { out.set(id, null); continue; }
      const user = current.acceptedByUserId === null ? undefined : refs.get(current.acceptedByUserId);
      const by: AcceptedRiskView['acceptedBy'] | null = current.acceptedByRole !== null ? { kind: 'outside_role', role: current.acceptedByRole as OutsideRole } : user === undefined ? null : { kind: 'member', user };
      out.set(id, by === null ? null : { acceptedBy: by, accepterRole: current.accepterRole });
    }
    return out;
  });
}

async function projectOf(ctx: OrgContext, projectId: string): Promise<{ name: string; archived: boolean; orgSlug: string; developmentStage: string | null }> {
  return withOrg(ctx, async (tx) => {
    const [project, org] = await Promise.all([
      tx.project.findUnique({ where: { id: projectId }, select: { name: true, archivedAt: true, metadata: { select: { developmentStage: true } } } }),
      tx.organization.findUnique({ where: { id: ctx.orgId }, select: { slug: true } }),
    ]);
    if (project === null || org === null) throw new NotFoundError();
    return { name: project.name, archived: project.archivedAt !== null, orgSlug: org.slug, developmentStage: project.metadata?.developmentStage ?? null };
  });
}

/** The raise form's areas by stage, and the prefill when S-12 sent one that names a real question of its stage (else none: a hand-made address shows a plain form). */
async function raiseFormData(ctx: OrgContext, projectId: string, raise: RaisePrefill | null): Promise<RaiseFormData> {
  const content = runningContent();
  const areas = Object.fromEntries(STAGES.map((s) => [s, [] as Array<{ id: string; name: string }>])) as RaiseFormData['areas'];
  for (const a of content.areas.values()) areas[a.stage].push({ id: a.id, name: a.name });
  const asksReport = usesTypedFindings(content);
  const question = raise === null || raise.questionId === null ? undefined : content.questions.get(raise.questionId);
  if (raise === null || raise.questionId === null || question === undefined || question.stage !== raise.stage) return { areas, asksReport, prefill: null };
  const version = raise.versionId === null ? null : await withOrg(ctx, (tx) => tx.decisionVersion.findFirst({
    where: { id: raise.versionId as string, projectId, questionId: question.id }, select: { id: true, versionNumber: true },
  }));
  return {
    areas, asksReport,
    prefill: {
      stage: raise.stage, questionId: question.id, questionText: question.text, versionId: version?.id ?? null, versionNumber: version?.versionNumber ?? null,
      areaIds: question.gaps.filter((g) => content.areas.get(g)?.stage === raise.stage),
    },
  };
}

/**
 * S-14 (UX-15): the project's findings in UX-15's order. A stage filter keeps only that stage's findings in every group, and
 * each stage heading counts what is listed under it (UX-07). `canRaise` and `canClose` are the role's rights and an unarchived project.
 */
export async function loadFindingsPage(
  ctx: OrgContext, identity: Identity, a: { projectId: string; stage: Stage | null; raise: RaisePrefill | null; shown?: string | null },
): Promise<FindingsPageData> {
  const project = await projectOf(ctx, a.projectId);
  const today: CalendarDate = eatDate(new Date());
  const [all, toCloseAll, lookAgainAll] = await Promise.all([
    listFindings(ctx, a.projectId, a.stage ?? undefined, today),
    findingsToCloseByDecision(ctx, a.projectId),
    acceptedRisksToLookAgain(ctx, a.projectId, today),
  ]);
  const inScope = <T extends { stage: Stage }>(xs: readonly T[]) => (a.stage === null ? [...xs] : xs.filter((x) => x.stage === a.stage));
  // A finding with a mitigation Planned or In progress is blocked, so it is not offered for closing; it stays in its
  // stage's group. An area finding is offered only with no open work already (`findingsToCloseByDecision`).
  const toClose = inScope(toCloseAll).filter((f) => f.openMitigations === 0);
  const lookAgain = inScope(lookAgainAll);
  // Every finding a group can list, once: the three reads are separate, so a finding raised between them is still placed.
  const listed = [...new Map([...all, ...toClose, ...lookAgain].map((f) => [f.id, f])).values()];
  const running = runningContent();
  // Live lines of area findings and of open earlier findings only: a closed earlier finding counts no short line, so its rows are not read.
  const states = await findingLineStates(ctx, a.projectId, listed.filter((f) => needsLines(f, running)));
  const called = new Map(listed.filter((f) => f.source === 'item').map((f) => [f.id, itemFindingTitle(f)]));
  const lookAgainIds = new Set(lookAgain.map((f) => f.id));
  const placement = new Map(listed.map((f) => [f.id, placementOf(f, states.get(f.id) ?? [], running, called, lookAgainIds.has(f.id))]));
  const rank = new Map<string, FindingRank>([...placement].map(([id, p]) => [id, { team: p.kind === 'team', tier: p.tier, shortLines: p.shortLines, areaOrder: p.areaOrder }]));
  // The `rank` order applies to content that uses area findings; under earlier content S-14 keeps UX-15's oldest-first order.
  const groups = groupFindings({ findings: all, toClose, lookAgain, ...(usesAreaFindings(running) ? { rank } : {}) });

  const closing = new Map(toClose.map((f): [string, ClosingInfo] => [f.id, f.reason === 'area_in_place'
    ? { reason: f.reason, lines: f.lines } : { reason: f.reason, decisionVersionId: f.decisionVersionId }]));
  // A to-close entry's `decisionVersionId` is the version that closes it; the version that raised it is the list's.
  const raisedFrom = new Map(all.map((f) => [f.id, f.decisionVersionId]));
  const versions = await withOrg(ctx, (tx) => versionsOf(tx, all.map((f) => f.decisionVersionId)));
  // The accepter is in the finding's current accepted risk, not in its list view: one read for all the findings closed by one.
  const accepted = await currentAcceptedRisks(ctx, all.filter((f) => f.state === 'closed_accepted_risk').map((f) => f.id));
  // The label "Closed" for a finding its "Close finding" record closed, read as `currentAcceptedRisks` reads the accepter.
  const byRecord = await closedByRecords(ctx, all.filter((f) => f.state === 'closed_mitigation'));
  const typed = usesTypedFindings(running);
  const done = typed ? await withWorkDone(ctx, all.filter((f) => f.source === 'item' && f.state === 'open').map((f) => f.id)) : new Set<string>();
  const outside = typed ? await reportedFromOutside(ctx, all.filter((f) => f.source === 'team').map((f) => f.id)) : new Set<string>();
  const item = (f: FindingView): FindingListItem => ({ ...itemOf(f, versions.get(raisedFrom.get(f.id) ?? ''), accepted.get(f.id) ?? null, closing.get(f.id), byRecord.has(f.id),
    placement.get(f.id) as Placement, done.has(f.id)), ...(outside.has(f.id) && { fromOutside: true as const }) });
  const items = (fs: readonly FindingView[]) => fs.map(item);

  const stages: StageGroupData[] = STAGES.map((stage) => {
    const g = groups.openByStage[stage];
    const count = g.noMitigation.length + g.overdue.length + g.other.length;
    return { stage, name: STAGE_NAMES[stage], count,
      noMitigation: items(g.noMitigation), overdue: items(g.overdue), other: items(g.other) };
  }).filter((g) => g.count > 0);

  const byId = new Map(listed.map((f) => [f.id, f]));
  // A question of an earlier finding that has moved is counted where it stands now.
  const openQuestions = (f: FindingView): string[] => (f.state !== 'open' ? [] : f.source === 'item' ? itemsOf(f).list.filter((i) => i.state.state === 'open').map((i) => i.questionId)
    : (states.get(f.id) ?? []).filter((l) => l.status === 'short').map((l) => l.questionId));
  const openItems = (f: FindingView) => (f.source === 'item' ? itemsOf(f).list.filter((i) => i.state.state === 'open').length : 0);
  const sections = !typed ? null : sectionsOf(listed.map((f) => {
    const p = placement.get(f.id) as Placement;
    return {
      id: f.id, kind: p.kind, state: f.state, raisedAt: f.raisedAt, tier: p.tier, openQuestions: f.source === 'item' ? openItems(f) : p.shortLines, areaOrder: p.areaOrder, overdue: f.overdueMitigations > 0,
      type: f.source === 'item' ? itemsOf(f).type : null, again: lookAgainIds.has(f.id),
    };
  })).map(({ key, ids }) => ({ key, items: items(ids.map((id) => byId.get(id) as FindingView)) }));
  const open = listed.filter((f) => f.state === 'open');

  const canRaise = can(ctx.role, 'finding:raise') && !project.archived;
  // Findings never read applicability; the page only says why a stage that does not apply holds some.
  const applies = stagesThatApply(running, project.developmentStage, a.projectId);
  // Only findings that came from answers: a team finding is not "from answers given before".
  const notApplying = STAGES.filter((st) => !applies.has(st) && listed.some((f) => f.stage === st && f.source !== 'team'));
  return {
    orgSlug: project.orgSlug, orgId: ctx.orgId, projectId: a.projectId, projectName: project.name, archived: project.archived,
    userId: identity.userId, stageFilter: a.stage, shown: a.shown ?? null, canRaise, canClose: can(ctx.role, 'mitigation:write') && !project.archived,
    canMitigate: can(ctx.role, 'mitigation:write') && !project.archived, canAccept: can(ctx.role, 'risk:accept') && !project.archived,
    usesAreas: usesAreaFindings(running), notApplying,
    empty: (a.stage === null ? all : await listFindings(ctx, a.projectId, undefined, today)).length === 0,
    decisionDone: items(groups.decisionDone).filter((i) => i.closeReason !== 'gate_no'), decisionWithdrawn: items(groups.decisionWithdrawn),
    gateNo: items(groups.decisionDone).filter((i) => i.closeReason === 'gate_no'),
    stages, lookAgain: items(groups.lookAgain), closed: items(groups.closed), withdrawn: items(groups.withdrawn),
    areaHeadings: areaHeadingsOf([
      ...items(groups.decisionDone), ...items(groups.decisionWithdrawn),
      ...STAGES.flatMap((st) => [groups.openByStage[st].noMitigation, groups.openByStage[st].overdue, groups.openByStage[st].other].flatMap(items)),
      ...items(groups.lookAgain), ...items(groups.closed), ...items(groups.withdrawn),
    ], new Map(listed.map((f) => [f.id, f.questionId])), running),
    raise: canRaise ? await raiseFormData(ctx, a.projectId, a.raise) : null,
    sections, toCheck: typed ? inScope(await decisionsToCheck(ctx, { projectId: a.projectId, ...checkWindow(new Date()) })) : [], openCount: { findings: open.length, questions: new Set(open.flatMap(openQuestions)).size },
  };
}

// ─── S-15 ────────────────────────────────────────────────────────────────────────────────────────

export interface MitigationOnPage {
  current: MitigationVersionView; versions: number; history: MitigationVersionView[]; overdue: boolean;
  /** The viewer may confirm the current version: it is done and nobody confirmed it, and the work was never theirs. */
  canConfirm: boolean;
}

/** A closing record, kept out of the cards; in the history it reads "Finding closed by" when it closed the finding. */
export interface ClosingRecordOnPage { current: MitigationVersionView; closedFinding: boolean }

export interface FindingPageData {
  orgSlug: string; orgId: string; projectId: string; projectName: string; archived: boolean;
  viewer: { userId: string; name: string };
  detail: FindingDetailView;
  title: string; sourceLabel: string; stateLabel: string;
  /** A team finding about a question: that question's text, in the content version the named decision was answered against, else the running content. */
  questionText: string | null;
  /** Shortfall: the decision it was raised from. Team: the version it names, if any. */
  version: { versionNumber: number; status: StoredDecisionStatus | null; statusWord: string } | null;
  contentSemver: string;
  /** The mitigation cards: every mitigation but the closing records (a two-version one is kept here). */
  mitigations: MitigationOnPage[];
  closingRecords: ClosingRecordOnPage[];
  /**
   * Set when the finding is closed and its "Close finding" record counts (the label "Closed"). `closedBy` (who and
   * when) only when that record itself closed the finding; the cause, when `closureOf` can read one.
   */
  closure: Closure | null;
  /** S-12 of the finding's question when the running content has it, else null. */
  questionHref: string | null;
  /** The ids of this finding's mitigations whose owner cannot act (`ownerCannotAct`). */
  ownerCannotAct: string[];
  owners: UserRef[];
  /** The active members with the role each holds now, for the acceptance form's preview. */
  members: Array<UserRef & { role: OrgRole }>;
  /** The controls a new mitigation of this finding may follow: `controlChoice`, the list the server accepts. */
  controls: Array<{ id: string; name: string }>;
  /** Every control of the running content, by id, to name a stored `followsControl` outside `controls` (it is kept on update). */
  controlNames: Array<{ id: string; name: string }>;
  riskAreaName: string | null;
  /** W-5's "decision now done" box: the decision that closes this finding, with its question, number and status word. */
  closeByDecision: {
    reason: 'decision_done' | 'decision_withdrawn' | 'gate_no'; decisionVersionId: string;
    questionId: string; versionNumber: number; statusWord: string;
    /** The shared word `statusWord` counts as, where the question's own label lacks it (lib/findings/labels.ts countsAsWord). */
    countsAs?: string | null;
    /** The status `statusWord` names, so the page can define it. */
    status: StoredDecisionStatus | null;
  } | null;
  /**
   * The close box shows, with no button, the sentence that the finding stays open while a mitigation is
   * Planned or In progress. True when the finding is blocked (`closeBlocked`) and the person could close it today.
   */
  closeBlocked: boolean;
  canMitigate: boolean; canAccept: boolean; canReopen: boolean; canWithdraw: boolean;
  /** The viewer may confirm the work of others at all, where findings have types. */
  mayConfirm: boolean;
  /** An area finding, an earlier (shortfall) finding, or a team finding. */
  kind: FindingListItem['kind'];
  /** As on S-14, where it shows, its tier and an area finding's lines. */
  area: FindingListItem['area']; tier: FindingTier | null; lines: LineItem[];
  /** As on S-14 (`FindingListItem.coverage`): S-15's controls section, its form's control list and its `?control=` refusal all read it. */
  controlCoverage: ControlCoverage;
  /** An area finding's close box: the line set the close-by-decision route is sent, when it can be closed by decision now and the person may. */
  closeArea: { lines: AreaLineRef[] } | null;
  /** An earlier finding's gap sentence in running content, its S-15 heading (as S-14's link reads); null otherwise. */
  gapSentence: string | null;
  /** An area finding's earlier findings (placed in its area and stage by running content), each linking to its own page. */
  areaEarlier: Array<{ findingId: string; title: string; state: FindingState; gapSentence: string | null }>;
  /** A finding of open items: its questions, what happened to each, and what may be decided. Null for every other finding. */
  items: ItemsOfPage | null;
  /** Any other finding where findings have types: how it stands as a whole, and what may be decided. Null before that. */
  whole: WholeFinding | null;
  /** The newer findings that questions of this one have moved to. */
  movedTo: Array<{ id: string; title: string }>;
  /** Whether a new mitigation may be added: while something here is open or decided, and not once all of it is over. */
  takesWork: boolean;
}

/**
 * A finding from before findings had types, or one raised by hand. `standing`: the acceptance that holds. `waits`: one that does not count while the
 * project's form gives no stage. `ended`: the latest one, where it came to its end and the finding is open again. `refused`: why it cannot be accepted. `renew`: its older acceptance has no last day, or has come to its day.
 */
export interface WholeFinding { standing: ItemDecisionView | null; waits: ItemDecisionView | null; ended: EndedDecision | null; refused: string | null; renew: { on: string; again: string | null } | null; barred: Barred; canDecide: boolean }

const barredBy = (stage: string | null): Barred => (stage === 'deployed' ? 'in_use' : stage === null ? 'no_stage' : null);

function wholeOf(detail: FindingDetailView, lines: readonly LineState[], running: LoadedContent, stages: ReadonlyArray<{ value: string | null; at: string }>, canDecide: boolean, today: string): WholeFinding {
  const stage = stages.at(-1)?.value ?? null;
  const decisions = detail.decisions ?? [];
  const last = decisions.find((d) => d.kind === 'accepted') ?? null;
  const reopened = last !== null && detail.events.some((e) => e.kind === 'reopened' && e.at > last.receivedAt);
  const over = last === null || reopened || decisions.some((d) => d.endsDecisionId === last.id);
  const waits = !over && detail.state === 'open' && last.bearer === 'project' && stage === null && last.lastDay !== null && last.lastDay >= today;
  const endedOf = (d: ItemDecisionView): EndedDecision | null => {
    const row = decisions.find((x) => x.endsDecisionId === d.id);
    if (row !== undefined) return { decision: d, how: 'ended', on: row.receivedAt, word: null, row };
    const used = d.bearer === 'project' ? stages.find((s) => s.value === 'deployed' && s.at > d.receivedAt) : undefined;
    const passed = d.lastDay !== null && d.lastDay < today;
    if (used !== undefined && !(passed && d.lastDay! < eatDate(new Date(used.at)))) return { decision: d, how: 'first_use', on: used.at, word: null, row: null };
    return passed ? { decision: d, how: 'last_day', on: d.lastDay, word: null, row: null } : null;
  };
  const bound = lines.flatMap((l) => { const q = l.status === 'short' ? running.questions.get(l.questionId) : undefined; return q?.ruleBehind === undefined ? [] : [q]; });
  const old = detail.state === 'closed_accepted_risk' ? detail.acceptedRisk : null;
  return {
    standing: detail.state === 'accepted' ? last : null, waits: waits ? last : null, ended: detail.state === 'open' && last !== null && !reopened ? endedOf(last) : null, barred: barredBy(stage), canDecide,
    refused: bound.length === 0 ? null
      : `${bound.some((q) => q.ruleBehind === 'no_exception') ? DECISION_FIELDS_COPY.ruleWithoutException : DECISION_FIELDS_COPY.ruleBehind} ${FINDING_ITEMS_COPY.page.old.ruleQuestions(bound.map((q) => q.text))}`,
    renew: old !== null && (old.lookAgainOn === null || old.lookAgainOn <= today) ? { on: old.receivedAt, again: old.lookAgainOn } : null,
  };
}

/**
 * S-15's earlier findings of an area finding's area: the stage's shortfall findings placed in the area by
 * running content. Only shortfall records are read (not `listFindings`), so a fault in another area or team finding of the
 * stage never breaks this page; a shortfall row with no question is an integrity fault,
 * refused rather than left off the list (`findings_shortfall_check` forbids it).
 */
async function earlierInArea(ctx: OrgContext, detail: FindingDetailView, running: LoadedContent): Promise<FindingPageData['areaEarlier']> {
  if (detail.source !== 'area' || !usesAreaFindings(running)) return [];
  const { placed, versions } = await withOrg(ctx, async (tx) => {
    const placed = (await loadRecords(tx, { projectId: detail.projectId, stage: detail.stage, source: 'shortfall' })).filter((r) => {
      const q = r.finding.questionId;
      if (q === null) throw new FindingIntegrityError(`findings page: shortfall finding ${r.finding.id} names no question`);
      if (!running.questions.has(q)) return false;
      const place = placeEarlierFinding(q, running);
      return place.kind === 'area' && place.areaId === detail.riskArea;
    });
    return { placed, versions: await versionsOf(tx, placed.map((r) => r.finding.decisionVersionId)) };
  });
  const states = await findingLineStates(ctx, detail.projectId, placed.map(({ finding: f }) => ({ ...f, source: 'shortfall' as const })));
  return placed.map(({ finding: f, state }) => ({
    findingId: f.id, state,
    title: titleOf({ ...f, source: 'shortfall' }, f.decisionVersionId === null ? undefined : versions.get(f.decisionVersionId)),
    // The words that head its own page (as S-14's link reads).
    gapSentence: earlierGap(f.questionId as string, states.get(f.id) ?? [], running),
  }));
}

/**
 * An open finding is blocked when a current mitigation is planned or in progress and either a decision
 * closure is available or it already holds a closing record (a non-`action` mitigation with exactly one version,
 * whose `findingSeq` is above the latest reopen). Closing it would write a record and leave the finding open.
 */
function closeBlocked(detail: FindingDetailView, closureAvailable: boolean): boolean {
  if (detail.state !== 'open') return false;
  if (!detail.mitigations.some((m) => m.current.status === 'planned' || m.current.status === 'in_progress')) return false;
  const r = reopenedAt(detail.events);
  return closureAvailable || detail.mitigations.some((m) => isClosingRecord(m) && m.current.findingSeq > r);
}

/**
 * Each checklist line with the options its question's current answer leaves unticked: those of the content version the answer was
 * given under, in its order, so an option added or renamed since is never said to be left out. Other lines as they are. One read of the current versions' ticks; a current version the read does
 * not return is an integrity fault, refused rather than shown as "nothing ticked".
 */
async function withUnticked(
  ctx: OrgContext, finding: { id: string; projectId: string }, lines: readonly LineItem[], states: readonly LineState[], running: LoadedContent,
): Promise<LineItem[]> {
  const stateOf = new Map(states.map((l) => [l.questionId, l]));
  // Only a short line asks for ticks: a withdrawn, gate-no or removed line has none to list.
  const asks = (l: LineItem) => l.status === 'short' && !l.removed && running.questions.get(l.questionId)?.type === 'checklist';
  const checklist = lines.filter(asks);
  if (checklist.length === 0) return [...lines];
  const ids = checklist.map((l) => stateOf.get(l.questionId)?.currentVersionId).filter((v): v is string => v !== undefined);
  const ticked = await withOrg(ctx, async (tx) => new Map(
    (await tx.decisionVersion.findMany({ where: { id: { in: ids } }, select: { id: true, optionsInPlace: true } })).map((v) => [v.id, v.optionsInPlace]),
  ));
  return lines.map((l) => {
    if (!asks(l)) return l;
    const state = stateOf.get(l.questionId);
    const on = state === undefined ? undefined : ticked.get(state.currentVersionId);
    if (state === undefined || on === undefined) {
      throw new FindingIntegrityError(`findings page: line of ${l.questionId} on finding ${finding.id} (project ${finding.projectId}) has no ticks to read: current version ${state?.currentVersionId ?? 'none'} was not returned`);
    }
    return { ...l, unticked: (answeredQuestionOf(state)?.options ?? []).filter((o) => !on.includes(o)) };
  });
}

/** The decision version a finding would close on, with its question in the content version it was answered against. */
async function closingVersionOf(tx: TenantTx, id: string) {
  const v = await tx.decisionVersion.findUnique({ where: { id }, select: { questionId: true, versionNumber: true, status: true, contentVersionId: true } });
  if (v === null) return null;
  const semver = (await contentRefById(tx, v.contentVersionId)).semver;
  return { ...v, ownQuestion: loadContent(semver as never).questions.get(v.questionId) };
}

/** S-15: one finding of the route's project with its mitigations and history, or `NotFoundError`. */
export async function loadFindingPage(
  ctx: OrgContext, identity: Identity, a: { projectId: string; findingId: string },
): Promise<FindingPageData> {
  const project = await projectOf(ctx, a.projectId);
  const detail = await findingDetail(ctx, a.projectId, a.findingId);
  const [histories, owners, cannotAct, toClose] = await Promise.all([
    Promise.all(detail.mitigations.map((m) => mitigationHistory(ctx, a.projectId, m.mitigationId))),
    mitigationOwnerCandidates(ctx),
    ownerCannotAct(ctx, a.projectId),
    // Only the viewed finding's closure is read, so another finding's fault never breaks this page.
    decisionClosureOf(ctx, a.projectId, a.findingId),
  ]);
  // A shortfall (earlier) finding closes on one decision version; an area finding on its line set.
  const closing = toClose !== null && isShortfallClosure(toClose) ? toClose : undefined;
  const areaClosing = toClose !== null && !isShortfallClosure(toClose) ? toClose : undefined;
  const running = runningContent();
  const [states, areaEarlier] = await Promise.all([findingLineStates(ctx, a.projectId, needsLines(detail, running) ? [detail] : []), earlierInArea(ctx, detail, running)]);
  const newer = await findingsById(ctx, a.projectId, [...new Set((states.get(detail.id) ?? []).flatMap((l) => l.movedTo ?? []))]);
  const { areaOrder: _areaOrder, folded: _folded, questionRemoved: _removed, shortLines: _short, coverage, controlCount: _count, ...placed } = placementOf(detail, states.get(detail.id) ?? [], running, new Map(newer.map((f) => [f.id, itemFindingTitle(f)])));
  const lines = detail.source === 'item' ? placed.lines : await withUnticked(ctx, detail, placed.lines, states.get(detail.id) ?? [], running);
  const typed = usesTypedFindings(running);
  // The items' states and the decisions they rest on are read one after the other: they have to be of one moment.
  const { versions, members, viewer, closingVersion, decisions, shown, stages } = await withOrg(ctx, async (tx) => {
    const memberRows = await tx.membership.findMany({ where: { status: 'active' }, select: { userId: true, role: true } });
    const refs = await userRefs(tx, [...memberRows.map((m) => m.userId), identity.userId]);
    const self = refs.get(identity.userId);
    // The signed-in account has a user row (accounts are scrubbed, never deleted, FR-EXP-03); ids only in the message.
    if (self === undefined) throw new Error(`loadFindingPage: account ${identity.userId} has no user row`);
    const shown = detail.source === 'item' ? await itemsAndLog(tx, a.projectId, detail.id) : null;
    return {
      shown, stages: shown === null && typed ? await statedStages(tx, a.projectId) : [],
      versions: await versionsOf(tx, [detail.decisionVersionId]),
      decisions: await closureDecisions(tx, detail.mitigations.filter(isClosingRecord).map((m) => m.current.closureDecisionVersionId)),
      closingVersion: closing === undefined ? null : await closingVersionOf(tx, closing.decisionVersionId),
      members: memberRows.flatMap((m) => { const ref = refs.get(m.userId); return ref === undefined ? [] : [{ ...ref, role: m.role }]; })
        .sort((x, y) => x.name.localeCompare(y.name) || x.userId.localeCompare(y.userId)),
      viewer: { userId: self.userId, name: self.name },
    };
  }, { isolationLevel: 'RepeatableRead' });
  const version = detail.decisionVersionId === null ? undefined : versions.get(detail.decisionVersionId);
  const content = runningContent();
  const cannot = new Set(cannotAct.filter((i) => i.findingId === a.findingId).map((i) => i.mitigationId));
  const today = eatDate(new Date());
  const raisedByMe = detail.raisedBy.userId === identity.userId;
  const writable = !project.archived;
  const mayClose = writable && can(ctx.role, 'mitigation:write');
  const mayConfirm = typed && writable && can(ctx.role, 'mitigation:confirm');
  const pages = detail.mitigations.map((m, i) => ({ m, history: histories[i] }));
  const othersThan = (mitigationId: string) => pages.filter((o) => o.m.mitigationId !== mitigationId).map((o) => o.history);
  const closedBy = closureOf({ state: detail.state, source: detail.source, questionId: detail.questionId, reopenedAt: reopenedAt(detail.events), mitigations: detail.mitigations, decisions });
  // "Closed by {name} on {date}." only when that record itself closed the finding; else the cause alone.
  const closure: Closure | null = closedBy === null ? null : {
    closedBy: recordClosedFinding(closedBy.record.current.findingSeq, othersThan(closedBy.record.mitigationId))
      ? { by: closedBy.record.current.enteredBy.name, at: closedBy.record.current.receivedAt } : null,
    cause: closedBy.cause,
  };
  const question = detail.questionId === null ? undefined : content.questions.get(detail.questionId);
  const ownQuestion = ownQuestionOf(detail.questionId, version);
  return {
    orgSlug: project.orgSlug, orgId: ctx.orgId, projectId: a.projectId, projectName: project.name, archived: project.archived, viewer, detail,
    title: titleOf(detail, version),
    questionText: detail.source === 'team' && detail.questionId !== null ? questionTextOf(detail.questionId, version) : null,
    sourceLabel: findingSourceLabel(detail, version === undefined ? null : { versionNumber: version.versionNumber, status: version.status, question: ownQuestion }),
    stateLabel: closure === null ? findingStateLabel(detail.state, detail.acceptedRisk) : FINDINGS_COPY.labels.closed,
    closure,
    questionHref: question === undefined ? null : `/orgs/${project.orgSlug}/projects/${a.projectId}/stages/${question.stage}/questions/${question.id}`,
    version: version === undefined ? null : { versionNumber: version.versionNumber, status: version.status, statusWord: decisionStatusWord(version.status, ownQuestion) },
    contentSemver: content.semver,
    mitigations: pages.filter(({ m }) => !isClosingRecord(m)).map(({ m, history }) => ({
      current: m.current, versions: m.versions, history,
      overdue: isOverdue(m.current, detail.state, today),
      canConfirm: mayConfirm && m.current.status === 'done' && m.current.confirmation === null
        && !history.some((v) => v.owner.userId === identity.userId || (v.status === 'done' && v.enteredBy.userId === identity.userId)),
    })),
    closingRecords: pages.filter(({ m }) => isClosingRecord(m)).map(({ m }) => ({
      current: m.current,
      closedFinding: recordClosedFinding(m.current.findingSeq, othersThan(m.mitigationId)),
    })),
    ownerCannotAct: detail.mitigations.filter((m) => cannot.has(m.mitigationId)).map((m) => m.mitigationId),
    owners, members, controls: controlChoice(detail, content, detail.items === undefined ? (states.get(detail.id) ?? []).map((l) => shownLine(l, content)) : detail.items.list.map((i) => itemLine(itemsOf(detail).type, i, content))),
    controlNames: [...content.controls.values()].map((c) => ({ id: c.id, name: c.name })),
    // An area finding's area by its own name (named from an older content version when retired).
    riskAreaName: detail.area !== undefined ? areaFindingTitle(detail) : detail.riskArea === null ? null : content.areas.get(detail.riskArea)?.name ?? null,
    closeBlocked: mayClose && closeBlocked(detail, closing !== undefined || areaClosing !== undefined),
    ...placed, lines, areaEarlier, controlCoverage: coverage,
    items: shown === null ? null : {
      type: itemsOf(detail).type, log: shown.log, barred: barredBy(shown.stage), canDecide: can(ctx.role, 'risk:accept') && writable, canExcept: can(ctx.role, 'decision:write') && writable,
      list: lineOrder(shown.items).map((i): PageItem => {
        const q = running.questions.get(i.questionId);
        const sentence = itemsOf(detail).list.find((x) => x.id === i.id)?.sentence;
        if (sentence === undefined) throw new FindingIntegrityError(`findings page: item ${i.id} of finding ${detail.id} has no sentence`);
        return {
          ...i, sentence, tier: q?.tier ?? null, asksResult: q?.answerParts?.some((x) => x.id === 'result') === true, noControlCovers: q?.noControlCovers === true,
          href: q === undefined ? null : `/orgs/${project.orgSlug}/projects/${a.projectId}/stages/${q.stage}/questions/${q.id}`,
        };
      }),
    },
    whole: detail.source === 'item' || !typed ? null : wholeOf(detail, states.get(detail.id) ?? [], running, stages, can(ctx.role, 'risk:accept') && writable, today),
    movedTo: newer.map((f) => ({ id: f.id, title: itemFindingTitle(f) })),
    takesWork: shown !== null ? shown.items.some((i) => !isOver(i.state)) : detail.state === 'open' || detail.state === 'accepted',
    closeArea: areaClosing === undefined || !mayClose ? null : { lines: areaClosing.lines },
    closeByDecision: closing === undefined || closingVersion === null || !mayClose ? null : {
      reason: closing.reason, decisionVersionId: closing.decisionVersionId, questionId: closingVersion.questionId,
      versionNumber: closingVersion.versionNumber, statusWord: decisionStatusWord(closingVersion.status as StoredDecisionStatus | null, closingVersion.ownQuestion),
      countsAs: countsAsWord(closingVersion.status as StoredDecisionStatus | null, closingVersion.ownQuestion ?? {}),
      status: closingVersion.status as StoredDecisionStatus | null,
    },
    canMitigate: can(ctx.role, 'mitigation:write') && writable, mayConfirm,
    // A finding of open items follows them (`finding_follows_items`).
    canAccept: can(ctx.role, 'risk:accept') && writable && detail.source !== 'item',
    canReopen: can(ctx.role, 'finding:reopen') && writable && detail.source !== 'item',
    canWithdraw: detail.source === 'team' && detail.state !== 'withdrawn' && writable && can(ctx.role, 'finding:withdraw')
      && (ctx.role === 'owner' || ctx.role === 'admin' || raisedByMe),
  };
}
