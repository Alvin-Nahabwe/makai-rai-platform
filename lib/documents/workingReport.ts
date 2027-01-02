import { formatHasItems } from '@/lib/integrity/sealCheck.mjs';
import type { AnswerKey, FindingTier, LoadedContent, LoadedQuestion } from '@/types/content';
import type { DevelopmentStage } from '@prisma/client';
import type { DocumentType, Stage, UtcInstant } from '@/types/record';
import { STAGES } from '@/types/record';
import type { DraftRecord } from '@/lib/data/documents';
import { answerLabel } from '@/lib/question/answerWords';
import { unansweredDue, type UnansweredMustHave } from '@/lib/question/unansweredMustHaves';
import { gateQuestionId, stagesThatApply } from '@/lib/project/applicability';
import { loadResources } from '@/lib/content/resources';
import {
  controlSuggestionsOn, controlsForArea, controlsForQuestion, questionAreaIds, withoutControls, type ControlGroup,
} from '@/lib/content/suggestions';
import { carryTicks, questionOfAnswer } from '@/lib/question/changedSince';
import { GATE_DERIVED_NA, noUseLine, NO_RISK_AREA_GROUP, REMOVED_QUESTION_GROUP, TIER_WORD, earlierFindingTitle, wordsThenCode } from '@/lib/documents/copy';
import { onePartLine } from '@/lib/documents/answerParts';
import { usesAreaFindings } from '@/lib/content/findingFields';
import { usesTypedFindings } from '@/lib/content/typedFindings';
import { FindingIntegrityError, areaTier, controlCoverage, controlsLeftOut, itemLine, shownLine, suggestsControls } from '@/lib/findings/lines';
import { SECTION_ORDER, type SectionKey } from '@/lib/findings/sections';
import { CONFIRM_COPY } from '@/lib/question/confirm/copy';
import type { ToConfirm } from '@/lib/question/confirm/toConfirm';
import { unknownFindingSource } from '@/lib/findings/source';
import { acceptanceLines, briefDecision, closedLines, questionLines, wordsOf, type Lines } from '@/lib/documents/open/block';
import { CARD_COPY, OPEN_COPY, OPEN_HEADINGS, PLAN_COPY } from '@/lib/documents/open/copy';
import { goneNow, leftOut, type OpenQuestion, type StageView } from '@/lib/documents/stageView';
import {
  earlierFindingArea, findingTitle, notApplicableReasonLine, paperWithoutFields, textOf, viewOf, type DocumentSnapshot, type SealedDecision, type SealedFinding,
} from '@/lib/documents/resolve';

/**
 * Page 1 of the working report, "Where this project stands". A pure function of a draft
 * record and the running content: no I/O but the release resources file, no clock. It builds the summary.
 *
 * The source is open findings, not answers, so page 1 and the draft mitigation plans list the same open items. Controls are
 * suggested only when the running content's mapping is approved, and each item lists only its heading area's controls.
 */

export type ReportControl = { id: string; name: string; notebookHref: string | null };
export type OpenItem = {
  /** The item's own key: the finding's id, or for a line of an area finding the line's id (an area finding lists one item a short line). */
  itemId: string;
  findingId: string; stage: Stage; questionId: string | null; questionText: string | null; answer: string | null; title: string;
  /** What a check found, beside the answer (`resultOf`); absent when the answer has none to say. */
  result?: string;
  /** `questionText` is the wording the answer was saved under and today's differs, so the line reads "Question as worded when answered:". */
  questionWhenAnswered: boolean;
  /** The item's other risk areas, as "words (code)". The item is listed once, under its heading area. */
  alsoAreas: string[];
  /** Without area findings, the controls of the item's heading area its question reaches; with them, none: its group lists them once. */
  controls: ReportControl[];
  /**
   * The item is a line, or an earlier finding, whose practice no control covers, so it says "No control covers this practice yet."
   * in place of controls.
   */
  noControlCovers: boolean;
  /** The item shows its area's controls (`controlCoverage`), so its group lists them. */
  covers: boolean;
  /** The area's controls the item does not offer (`controlsLeftOut`), when there are any. */
  leftOut?: readonly string[];
  /** Where findings have types: what is known of the question and what holds now, in the sentences of the documents. The title then holds the question's code. */
  facts?: readonly string[];
};
/** What is the matter with the open questions of a group, or where an older finding comes from: the headings of the findings page. */
export type OpenSectionKey = Extract<SectionKey, keyof typeof OPEN_HEADINGS>;
/**
 * `section`: where findings have types. The groups of one section follow each other. The problems found are one group, with no area.
 * `tier`: with content that uses area findings, the area's tier over the questions its items list; otherwise null.
 * `controls`: with content that uses area findings, the area's controls, listed once under its name as S-14 and S-15 show them,
 * and only while one of its items shows them (`controlCoverage`); empty otherwise, the items then carrying their own.
 */
export type AreaGroup = { areaId: string | null; areaName: string; tier: FindingTier | null; controls: ReportControl[]; items: OpenItem[]; section?: OpenSectionKey };
/** What was decided and still holds, by the kind of decision. `id`: of the question on the list, of the whole finding, or the question's own. */
export type DecidedList = { key: 'accepted' | 'exception' | 'not_examining' | 'limits'; heading: string; rows: Array<{ id: string; stage: Stage; title: string; facts: readonly string[] }> };
/** Of an area's controls, those at least one of the items offers: an item that shows none, or leaves the control out, does not. */
export function controlsOfItems(controls: readonly ReportControl[], items: readonly OpenItem[]): ReportControl[] {
  return controls.filter((c) => items.some((i) => i.covers && !(i.leftOut ?? []).includes(c.id)));
}
export type WorkingReportSummary = {
  takenAt: UtcInstant;
  controlsShown: boolean;
  /** Current answers left out because the running content no longer holds their question; page 1 says so when this is above 0. */
  omittedAnswers: number;
  /** Per stage: the end screen says its own stage's. */
  omittedByStage: Readonly<Record<Stage, number>>;
  nextSteps: AreaGroup[];
  riskAccepted: Array<{ findingId: string; title: string; reason: string; areaName: string | null }>;
  /** `answer` is the label of the version the answer was saved under, as an open item's. */
  /** `questionWhenAnswered` as an open item's: the saved-under stem differs from today's. `result`: what was found, for a question that asks it. */
  /** `toConfirm`: why the record does not back the answer yet. */
  inPlace: Array<{ stage: Stage; questionId: string; questionText: string; questionWhenAnswered: boolean; answer: string; result?: string; toConfirm?: string; notes?: string[] }>;
  /**
   * `answer` and `questionWhenAnswered` as a "Recorded as done" item's; `why` is the
   * reason line without the label, which `answer` already prints. A gate-derived item has no saved answer of its own, so `answer`
   * is null and it is never marked: it prints its reason line only, as the sealed documents do.
   */
  doesNotApply: Array<{ stage: Stage; questionId: string; questionText: string; questionWhenAnswered: boolean; answer: string | null; why: string }>;
  /** Where findings have types, in place of `riskAccepted`: only the kinds of decision of which there is one. */
  decided?: DecidedList[];
  /** Where findings have types: the questions, answered or not, whose moment has not come. */
  notDue?: number;
  /** Where findings have types: the answers that the record does not back yet. */
  toConfirm?: Array<ToConfirm & { stage: Stage }>;
};

/** A stage's must-have questions with no answer, and the others that should have one by now (absent before questions have due points). */
export type StageMustHaves = { stage: Stage; questions: UnansweredMustHave[]; others?: UnansweredMustHave[] };
/** Page 1's whole data. `mustHaves` holds a stage only when it has such a question, in stage order. */
export type WorkingReportPageOne = WorkingReportSummary & { mustHaves: StageMustHaves[] };

const unique = (xs: readonly string[]): string[] => [...new Set(xs)];

/** The question's heading area and the other areas it still touches. A checklist counts its unticked options' areas first; a tick under an option's earlier name counts as today's. */
function whereOfQuestion(content: LoadedContent, questionId: string, ticked: readonly string[]): { heading: string | null; others: string[] } {
  const all = questionAreaIds(content, questionId);
  const q = content.questions.get(questionId);
  let candidates = all;
  if (q?.type === 'checklist') {
    const map = q.optionGapMap ?? {};
    const done = carryTicks(ticked, q).ticks;
    const open = unique((q.options ?? []).filter((o) => !done.includes(o)).flatMap((o) => (map[o] ?? []).map((e) => (typeof e === 'string' ? e : e.area))));
    // Every option ticked yet the finding is still open: no unticked area, so the question's first area leads.
    if (open.length > 0) candidates = open;
  }
  const heading = candidates[0] ?? null;
  return { heading, others: candidates.filter((a) => a !== heading) };
}

export function buildWorkingReportSummary(r: DraftRecord, content: LoadedContent): WorkingReportPageOne {
  const controlsShown = controlSuggestionsOn(content);
  const resources = controlsShown ? loadResources() : null;
  const areaWords = (id: string): string => {
    const name = content.areas.get(id)?.name;
    return name === undefined ? id : wordsThenCode(name, id);
  };
  const reportControls = (g: ControlGroup | undefined, leftOut: ReadonlySet<string>): ReportControl[] =>
    resources === null || g === undefined ? [] : withoutControls([g], leftOut).flatMap((x) => x.controls).map(({ control }) => ({
      id: control.id, name: control.name,
      notebookHref: resources.notebooks.find((n) => n.controlId === control.id && n.released && n.review.outcome === 'passed')?.file ?? null,
    }));

  /** The snapshot the draft mitigation plan of a stage reads, so a title and a reason come from the very functions MP-03 and MP-0x use. */
  const snapOf = (st: Stage): DocumentSnapshot => ({
    provenance: { kind: 'draft', takenAt: r.takenAt, omittedAnswers: r.omittedAnswers, recordedQuestionWords: r.recordedQuestionWords },
    documentType: 'mitigation_plan', reviewStage: st, chosen: r.stages[st], stages: r.stages, contents: r.contents, project: r.project,
    organisationName: r.organisationName, today: r.today, erasures: r.erasures,
  });
  /**
   * The question as the answer was saved under it: the decision's own
   * content holds its stem and its label, as the mitigation-plan page of the same report prints them. Every decision's own
   * content is in the record (`lib/data/documents.ts` loads one per content version a row names); a missing one is a fault,
   * named here as `resolve.ts`'s `extract` names it, never covered by the running words.
   */
  // One lookup for both lists below, failing the same way: a missing content or question is named, never filled in.
  const ownQuestion = (d: SealedDecision): LoadedQuestion => {
    const own = r.contents.get(d.row.contentVersionId);
    if (own === undefined) throw new Error(`workingReport: content ${d.row.contentVersionId} of ${d.row.id} is not in the record`);
    const q = own.questions.get(d.row.questionId);
    if (q === undefined) throw new Error(`workingReport: question ${d.row.questionId} of ${d.row.id} is not in its own content`);
    return q;
  };
  /**
   * What the answer's check found, in the sentence that documents print, so that a concern never stands beside an answer with nothing
   * said. Today's question says whether one is asked for; a result that an answer holds prints also where it is not asked any more.
   */
  const resultOf = (d: SealedDecision, own: LoadedQuestion): { result?: string } => {
    if (d.row.status !== 'done' && d.row.status !== 'partly') return {};
    const asked = content.questions.get(d.row.questionId) ?? own;
    const held = (d.row.partCodes as Readonly<Record<string, string>> | null)?.result !== undefined;
    if (!held && !asked.answerParts?.some((p) => p.id === 'result')) return {};
    return { result: onePartLine({ row: d.row, own, asked, textsErasedOn: d.partTextsErased?.erasedOn ?? null }, 'result').text };
  };
  /** The item's question line: the saved-under wording when there is an answer; otherwise today's, or the words recorded with the finding. */
  const questionTextOf = (f: SealedFinding['finding'], saved: LoadedQuestion | undefined): string | null =>
    f.questionId === null ? null : saved?.text ?? content.questions.get(f.questionId)?.text ?? r.recordedQuestionWords.get(f.id) ?? null;

  /** The question whose gap sentence titles an item: today's, unless it asks something else since the answer (`questionOfAnswer`). */
  const titledBy = (questionId: string, d: SealedDecision | undefined): LoadedQuestion | undefined => {
    const now = content.questions.get(questionId);
    return d === undefined ? now : questionOfAnswer(now, ownQuestion(d), (r.contents.get(d.row.contentVersionId) as LoadedContent).semver, d.row.status);
  };

  type Placed = { item: OpenItem; areaId: string | null; order: [number, number, string, string]; section?: OpenSectionKey };
  const open: Placed[] = [];
  // With content that uses area findings, items sit under their area (an area finding's short lines, its
  // earlier findings by their question's primary area), read as gap sentences, and areas go must-have first.
  const areas = usesAreaFindings(content);
  const groupQuestions = new Map<string, Set<string>>();
  const keyOf = (areaId: string, section?: OpenSectionKey): string => (section === undefined ? areaId : `${section} ${areaId}`);
  const countQuestion = (areaId: string | null, questionId: string | null, section?: OpenSectionKey) => {
    if (areaId === null || questionId === null || !content.questions.has(questionId)) return;
    const key = keyOf(areaId, section);
    const set = groupQuestions.get(key) ?? new Set<string>();
    set.add(questionId);
    groupQuestions.set(key, set);
  };
  const controlsOf = (areaId: string | null, leftOut: ReadonlySet<string>): ReportControl[] =>
    (controlsShown && areaId !== null ? reportControls(controlsForArea(content, areaId)[0], leftOut) : []);
  const questionOrderOf = (questionId: string | null) => (questionId !== null && content.questions.has(questionId) ? (content.questions.get(questionId) as LoadedQuestion).order : Number.MAX_SAFE_INTEGER);
  const accepted: Array<{ order: [number, number, string, string]; row: WorkingReportSummary['riskAccepted'][number] }> = [];

  // Where findings have types, the questions on the list are read from the view that the plans of the stages are written from.
  const typed = usesTypedFindings(content);
  const views = new Map(STAGES.map((st): [Stage, StageView | null] => [st, typed ? typedViewOf(r, st) : null]));
  const decided: Record<DecidedList['key'], DecidedList['rows']> = { accepted: [], exception: [], not_examining: [], limits: [] };

  for (const [si, st] of STAGES.entries()) {
    const stage = r.stages[st];
    const view = views.get(st) ?? null;
    if (view !== null) placeQuestions(view, si, st);
    for (const sf of stage.findings) {
      const f = sf.finding;
      const section = view === null ? undefined : f.source === 'team' ? 'team' as const : 'before' as const;
      const older = view?.findings.find((x) => x.id === f.id);
      if (view !== null && f.source === 'item') continue;
      if (view !== null && older !== undefined && (f.state === 'accepted' || f.state === 'closed_accepted_risk')) {
        decided.accepted.push({ id: f.id, stage: st, title: findingTitle(f, stage, snapOf(st)), facts: acceptanceLines(older, view.daysAsOf, paperWithoutFields(snapOf(st)), true).lines });
        continue;
      }
      // An acceptance of the whole finding that ended is told once, with the finding's first line.
      let undone = view === null || older === undefined || older.acceptance === null ? [] : acceptanceLines(older, view.daysAsOf, paperWithoutFields(snapOf(st))).lines;
      const factsOnce = (): Pick<OpenItem, 'facts'> => { const facts = undone; undone = []; return facts.length === 0 ? {} : { facts }; };
      if (f.state !== 'open' && f.state !== 'closed_accepted_risk') continue;
      switch (f.source) {
        case 'area': case 'item': {
          if (f.riskArea === null) throw new FindingIntegrityError(`workingReport: area finding ${f.id} has no risk area`);
          const title = findingTitle(f, stage, snapOf(st));
          const order: [number, number, string, string] = [si, Number.MAX_SAFE_INTEGER, f.raisedAt, f.id];
          if (f.state === 'closed_accepted_risk') {
            const risk = sf.acceptedRisk;
            if (risk === null) throw new Error(`workingReport: finding ${f.id} is closed by an accepted risk but has no accepted risk row`);
            accepted.push({ order, row: { findingId: f.id, title, reason: textOf(snapOf(st), 'accepted_risks', risk.id, 'reason', risk.reason), areaName: areaWords(f.riskArea) } });
            continue;
          }
          // Each short line is a next step, read as its gap sentence; an area finding with none left short is one item
          // under its area's name, so an open finding is never dropped from the list. The area's tier is over every line of it, short
          // or not.
          const own = stage.lines.filter((l) => l.areaFindingId === f.id);
          for (const l of own) countQuestion(f.riskArea, l.questionId, section);
          const short = own.filter((l) => l.status === 'short');
          // A line no control covers is not shown the area's controls; its item says so instead.
          // A line's coverage is that of the line alone; an item for a finding with no short line left shows none.
          for (const l of short) {
            const decision = stage.decisions.get(l.questionId);
            const saved = decision === undefined ? undefined : ownQuestion(decision);
            const status = decision?.row.status ?? null;
            // The gap sentence; content without one shows the line's question instead, never the area's name again.
            const words = titledBy(l.questionId, decision);
            const lineTitle = words?.gapSentence ?? words?.text ?? saved?.text;
            if (lineTitle === undefined) throw new FindingIntegrityError(`workingReport: line ${l.id} of ${l.questionId}: no content words it`);
            const alone = [shownLine(l, content)];
            const coverage = controlCoverage(f, content, alone);
            const leftOut = controlsLeftOut(f, content, alone);
            open.push({
              areaId: f.riskArea, order: [si, questionOrderOf(l.questionId), f.raisedAt, l.id], section,
              item: {
                ...factsOnce(),
                itemId: l.id, findingId: f.id, stage: st, questionId: l.questionId, questionText: null, questionWhenAnswered: false,
                answer: saved === undefined || status === null || status === 'withdrawn' ? null : answerLabel(saved, status as AnswerKey, decision?.row.answerCode === 'waived'),
                ...(decision !== undefined && saved !== undefined && resultOf(decision, saved)),
                title: lineTitle, alsoAreas: [], controls: !areas && coverage === 'covered' ? controlsOf(f.riskArea, leftOut) : [],
                noControlCovers: coverage === 'none_covered', covers: coverage === 'covered', ...(leftOut.size > 0 && { leftOut: [...leftOut] }),
              },
            });
          }
          if (short.length === 0) {
            open.push({
              areaId: f.riskArea, order, section,
              item: { ...factsOnce(), itemId: f.id, findingId: f.id, stage: st, questionId: null, questionText: null, questionWhenAnswered: false, answer: null, title, alsoAreas: [], controls: [], noControlCovers: false, covers: false },
            });
          }
          continue;
        }
        case 'shortfall': case 'team': break;
        default: unknownFindingSource(f.source, 'buildWorkingReportSummary');
      }
      const decision = f.questionId === null ? undefined : stage.decisions.get(f.questionId);
      const known = f.questionId !== null && content.questions.has(f.questionId);
      const ticked = decision?.row.optionsInPlace ?? [];
      // With area findings an earlier finding sits under its question's primary area; before, under its heading area.
      // The one placement rule MP-03, MP-04 and the cards use (`earlierFindingArea`).
      const placedArea = earlierFindingArea(f, areas ? content : null);
      const placed = areas && f.source === 'shortfall' && f.questionId !== null ? (placedArea === null ? { kind: 'question_removed' as const } : { kind: 'area' as const, areaId: placedArea }) : null;
      const q = placed !== null ? { heading: placed.kind === 'area' ? placed.areaId : null, others: [] }
        : known ? whereOfQuestion(content, f.questionId as string, ticked) : { heading: null, others: [] };
      const areaId = placed !== null ? q.heading : f.riskArea ?? q.heading;
      const alsoAreaIds = f.riskArea !== null ? [] : q.others;
      if (placed !== null) countQuestion(areaId, f.questionId, section);
      const saved = decision === undefined ? undefined : ownQuestion(decision);
      // With area findings an earlier finding reads as its question's gap sentence, in place of the question text.
      const gapSentence = placed !== null && f.questionId !== null ? titledBy(f.questionId, decision)?.gapSentence : undefined;
      const words = gapSentence !== undefined ? null : questionTextOf(f, saved);
      const title = gapSentence !== undefined ? earlierFindingTitle(gapSentence) : findingTitle(f, stage, snapOf(st));
      const questionOrder = known ? (content.questions.get(f.questionId as string) as LoadedQuestion).order : Number.MAX_SAFE_INTEGER;
      const order: [number, number, string, string] = [si, questionOrder, f.raisedAt, f.id];
      if (f.state === 'closed_accepted_risk') {
        const risk = sf.acceptedRisk;
        if (risk === null) throw new Error(`workingReport: finding ${f.id} is closed by an accepted risk but has no accepted risk row`);
        const reason = textOf(snapOf(st), 'accepted_risks', risk.id, 'reason', risk.reason);
        accepted.push({ order, row: { findingId: f.id, title, reason, areaName: areaId === null ? null : areaWords(areaId) } });
        continue;
      }
      // An earlier finding is one line of its question; a team finding shows its controls.
      const coverage = controlCoverage(f, content, []);
      const leftOut = controlsLeftOut(f, content, []);
      let controls: ReportControl[] = [];
      // Without area findings an item lists its own heading area's controls; with them its group lists the area's once (below).
      if (controlsShown && areaId !== null && !areas) {
        if (f.riskArea !== null) controls = controlsOf(f.riskArea, leftOut);
        else {
          const { first, rest } = controlsForQuestion(content, f.questionId as string, ticked);
          controls = reportControls([...first, ...rest].find((g) => g.area.id === areaId), leftOut);
        }
      }
      const answerStatus = decision?.row.status ?? null;
      // The label of the version the answer was saved under (the shared word when that version gives the question none).
      const answer = saved === undefined || answerStatus === null || answerStatus === 'withdrawn' ? null : answerLabel(saved, answerStatus, decision?.row.answerCode === 'waived');
      // The line names the wording as the one the answer was given under, only when today's wording differs.
      const today = f.questionId === null ? undefined : content.questions.get(f.questionId)?.text;
      const questionWhenAnswered = saved !== undefined && today !== undefined && saved.text !== today;
      const item: OpenItem = {
        ...factsOnce(), itemId: f.id, findingId: f.id, stage: st, questionId: f.questionId, questionText: words, questionWhenAnswered, answer, ...(decision !== undefined && saved !== undefined && resultOf(decision, saved)), title, alsoAreas: alsoAreaIds.map(areaWords), controls,
        noControlCovers: coverage === 'none_covered', covers: coverage === 'covered', ...(leftOut.size > 0 && { leftOut: [...leftOut] }),
      };
      open.push({ item, areaId, order, section });
    }
  }
  const byOrder = (a: { order: [number, number, string, string] }, b: { order: [number, number, string, string] }): number =>
    a.order[0] - b.order[0] || a.order[1] - b.order[1] || a.order[2].localeCompare(b.order[2]) || a.order[3].localeCompare(b.order[3]);
  open.sort(byOrder);
  accepted.sort(byOrder);

  // Groups: one per heading area, plus two with no area (a team finding with none; a finding on a question the framework no longer has).
  const groups = new Map<string, AreaGroup>();
  for (const { item, areaId, section } of open) {
    const removed = areaId === null && item.questionId !== null;
    const key = keyOf(areaId ?? (removed ? '\0removed' : '\0none'), section);
    let g = groups.get(key);
    if (g === undefined) {
      const areaName = section === 'concern' ? OPEN_HEADINGS.concern.name : areaId !== null ? areaWords(areaId) : removed ? REMOVED_QUESTION_GROUP : NO_RISK_AREA_GROUP;
      g = { areaId, areaName, tier: null, controls: [], items: [], ...(section !== undefined && { section }) };
      groups.set(key, g);
    }
    g.items.push(item);
  }
  // With area findings, an area's controls are listed once, on its group: those at least one of its items offers.
  if (areas) for (const g of groups.values()) g.controls = controlsOfItems(controlsOf(g.areaId, new Set()), g.items);
  const areaOrder = [...content.areas.keys()];
  const rank = (g: AreaGroup): number => (g.areaId === null ? Number.MAX_SAFE_INTEGER : areaOrder.includes(g.areaId) ? areaOrder.indexOf(g.areaId) : areaOrder.length);
  for (const g of groups.values()) {
    const questions = g.areaId === null ? undefined : groupQuestions.get(keyOf(g.areaId, g.section));
    g.tier = areas && questions !== undefined && questions.size > 0 ? areaTier([...questions], content) : null;
  }
  // Must-have before good practice before no tier, only with area findings; then more items first, then area order.
  const tierPlace = (g: AreaGroup) => (g.tier === 'must-have' ? 0 : g.tier === 'good-practice' ? 1 : 2);
  const sectionPlace = (g: AreaGroup): number => (g.section === undefined ? 0 : SECTION_ORDER.indexOf(g.section));
  const nextSteps = [...groups.values()].sort((a, b) => {
    if (sectionPlace(a) !== sectionPlace(b)) return sectionPlace(a) - sectionPlace(b);
    if ((a.areaId === null) !== (b.areaId === null)) return a.areaId === null ? 1 : -1;
    if (a.areaId === null) return a.areaName === NO_RISK_AREA_GROUP ? -1 : 1;
    return tierPlace(a) - tierPlace(b) || b.items.length - a.items.length || rank(a) - rank(b);
  });

  const inPlace: WorkingReportSummary['inPlace'] = [];
  const doesNotApply: WorkingReportSummary['doesNotApply'] = [];
  for (const st of STAGES) {
    const stage = r.stages[st];
    const view = views.get(st) ?? null;
    const held = view === null ? new Set<string>() : heldQuestions(view);
    const decisions = [...stage.decisions.values()].sort((a, b) => (content.questions.get(a.row.questionId)?.order ?? 1e9) - (content.questions.get(b.row.questionId)?.order ?? 1e9));
    for (const d of decisions) {
      // The answer's own content, as the open items read it; a missing one is named (ownQuestion), not covered by the running words.
      const q = ownQuestion(d);
      const own = r.contents.get(d.row.contentVersionId) as LoadedContent;
      if (q.type === 'gate') continue;
      if (d.row.status !== 'done' && d.row.status !== 'not_applicable') continue;
      const today = content.questions.get(d.row.questionId)?.text;
      const row = { stage: st, questionId: d.row.questionId, questionText: q.text, questionWhenAnswered: today !== undefined && q.text !== today, answer: answerLabel(q, d.row.status) };
      if (d.row.status === 'done') {
        if (held.has(d.row.questionId)) continue;
        const why = view?.toConfirm.find((c) => c.questionId === d.row.questionId)?.why;
        const notes = (view?.questions ?? []).filter((x) => x.questionId === d.row.questionId && leftOut(x)).flatMap((x) => closedLines(x, paperWithoutFields(snapOf(st))).lines);
        inPlace.push({ ...row, ...(why !== 'result' && resultOf(d, q)), ...(why !== undefined && { toConfirm: CONFIRM_COPY.why[why] }), ...(notes.length > 0 && { notes }) });
      }
      else doesNotApply.push({ ...row, why: notApplicableReasonLine(d, own, stage) });
    }
    for (const questionId of stage.derived.keys()) {
      const q = content.questions.get(questionId);
      if (q !== undefined && q.type !== 'gate') {
        doesNotApply.push({ stage: st, questionId, questionText: q.text, questionWhenAnswered: false, answer: null, why: GATE_DERIVED_NA });
      }
    }
    for (const questionId of stage.noUse ?? []) {
      const q = content.questions.get(questionId);
      if (q !== undefined) doesNotApply.push({ stage: st, questionId, questionText: q.text, questionWhenAnswered: false, answer: null, why: noUseLine(null) });
    }
    for (const q of view?.questions ?? []) {
      if (!goneNow(q)) continue;
      const today = content.questions.get(q.questionId)?.text;
      doesNotApply.push({ stage: st, questionId: q.questionId, questionText: wordsOf(q), questionWhenAnswered: today !== undefined && wordsOf(q) !== today, answer: null, why: closedLines(q, paperWithoutFields(snapOf(st))).lines.join('\n') });
    }
  }

  // The personal data question's current answer; a withdrawn one is no answer.
  const gateId = gateQuestionId(content);
  const gate = gateId === null ? undefined : r.stages['pre-processing'].decisions.get(gateId)?.row;
  // A "No" that the project's form contradicts switches nothing off where questions are asked one by one, as in the seal of such a stage.
  const disputed = r.project.metadata.processesPersonalData === 'true' && gate?.scopeAnswer === 'no' && formatHasItems(r.stages['pre-processing'].manifest.format);
  const gateAnswer = gate === undefined || gate.status === 'withdrawn' || disputed ? null : gate.scopeAnswer;
  const applies = stagesThatApply(content, r.developmentStage);
  const mustHaves = STAGES.map((stage) => {
    const { mustHaves: questions, others } = unansweredDue(content, stage, new Map([...r.stages[stage].decisions].map(([id, d]) => [id, d.row])), gateAnswer,
      { applies: applies.has(stage), developmentStage: r.developmentStage as DevelopmentStage | null, dataCollectionStarted: r.dataCollectionStarted ?? null }, r.stages[stage].noUse);
    // A question on the list whose answer was withdrawn stands with what is open.
    const listed = new Set((views.get(stage)?.questions ?? []).filter((q) => q.over === null).map((q) => q.questionId));
    const rest = (qs: UnansweredMustHave[]) => qs.filter((q) => !listed.has(q.questionId));
    return { stage, questions: rest(questions), ...(others !== undefined && { others: rest(others) }) };
  }).filter((s) => s.questions.length + (s.others?.length ?? 0) > 0);

  return { takenAt: r.takenAt, controlsShown, omittedAnswers: r.omittedAnswers, omittedByStage: r.omittedByStage, nextSteps, riskAccepted: accepted.map((a) => a.row), inPlace, doesNotApply, mustHaves, ...(typed && typedLists()) };

  /** The questions of a stage that are on the list or under a decision, each in its place. */
  function placeQuestions(view: StageView, si: number, st: Stage): void {
    const paper = paperWithoutFields(snapOf(st));
    const areaOf = new Map(view.findings.map((f) => [f.id, f.sealed.finding.riskArea]));
    for (const q of view.questions) {
      const title = OPEN_COPY.question(q.sentence, q.questionId, q.tier === null ? null : TIER_WORD[q.tier]);
      const facts = (): Lines['lines'] => questionLines(q, paper, true).lines.slice(1);
      if (q.state === 'accepted' || q.state === 'exception' || q.state === 'not_examining') decided[q.state].push({ id: q.id, stage: st, title, facts: facts() });
      if (q.state !== 'open') continue;
      const line = [itemLine(q.type, { questionId: q.questionId, state: { state: q.state } }, content)];
      const finding = { source: 'item' as const, questionId: null };
      // The heading of what has no control at all says so for all of them.
      const suggests = suggestsControls(q.type);
      const [coverage, leftOut] = [controlCoverage(finding, content, line), controlsLeftOut(finding, content, line)];
      const problem = q.type === 'concern';
      const areaId = problem ? null : areaOf.get(q.findingId) ?? null;
      countQuestion(areaId, q.questionId, q.type);
      open.push({
        section: q.type, areaId, order: [problem && q.tier !== 'must-have' ? si + STAGES.length : si, questionOrderOf(q.questionId), q.raised.at, q.id],
        item: {
          itemId: q.id, findingId: q.findingId, stage: st, questionId: q.questionId, questionText: null, questionWhenAnswered: false, answer: null, title, facts: facts(), alsoAreas: [],
          // The problems stand in one group without an area, so each has its controls itself.
          controls: problem && coverage === 'covered' ? controlsOf(areaOf.get(q.findingId) ?? null, leftOut) : [],
          noControlCovers: suggests && coverage === 'none_covered', covers: coverage === 'covered', ...(leftOut.size > 0 && { leftOut: [...leftOut] }),
        },
      });
    }
    for (const [id, d] of [...view.limits].sort(([x], [y]) => questionOrderOf(x) - questionOrderOf(y))) {
      const asked = content.questions.get(id);
      if (asked === undefined) throw new Error(`workingReport: question ${id}, which cannot be found out, is not among those in use`);
      decided.limits.push({ id, stage: st, title: PLAN_COPY.question(id, asked.text), facts: briefDecision(d, paper).lines });
    }
  }
  function typedLists(): Pick<WorkingReportSummary, 'decided' | 'notDue' | 'toConfirm'> {
    const heading = { accepted: CARD_COPY.accepted, exception: CARD_COPY.exception, not_examining: CARD_COPY.notExamining, limits: CARD_COPY.limits } as const;
    const all = [...views].flatMap(([stage, view]) => (view === null ? [] : [{ stage, view }]));
    return {
      decided: (['accepted', 'exception', 'not_examining', 'limits'] as const).flatMap((key) => (decided[key].length === 0 ? [] : [{ key, heading: heading[key], rows: decided[key] }])),
      notDue: all.reduce((n, { view }) => n + view.questions.filter((q) => q.state === 'later').length + view.unanswered.later.length, 0),
      toConfirm: all.flatMap(({ stage, view }) => view.toConfirm.map((c) => ({ ...c, stage }))),
    };
  }
}

function typedViewOf(r: DraftRecord, stage: Stage): StageView {
  const view = viewOf(r.stages[stage]);
  if (view === null) throw new Error(`workingReport: the questions in use sort findings by type, and the draft of the ${stage} stage holds none of them`);
  return view;
}
/** The questions that are open, rest on a decision or wait for their moment, so that a "Yes" to one is not work that is done. */
const heldQuestions = (view: StageView): Set<string> => {
  const holds = (q: OpenQuestion): boolean => q.over === null || goneNow(q);
  return new Set([...view.questions.filter(holds).map((q) => q.questionId), ...view.limits.keys()]);
};

/**
 * Where page 1 (and the end screen, over its own groups) first says "control", in reading order: an item's line that no control
 * covers it, an item's own list (content without area findings) or a group's list after its items (with them). The lists count
 * only while controls are shown. The key is `noteKey`, the item's id or `groupKey`; null when nothing says it. That place defines
 * the term at its first use.
 */
export function firstControlAt(groups: readonly AreaGroup[], controlsShown: boolean): string | null {
  for (const g of groups) {
    for (const i of g.items) {
      if (i.noControlCovers) return noteKey(i);
      if (controlsShown && i.controls.length > 0) return i.itemId;
    }
    if (controlsShown && g.controls.length > 0) return groupKey(g);
  }
  return null;
}

/** Whether the group at `n` is the first of its section, so that the section's heading stands above it. */
export const startsSection = (groups: readonly AreaGroup[], n: number): boolean => groups[n].section !== undefined && groups[n].section !== groups[n - 1]?.section;
/** Whether a control could be suggested for something that is open. While none is, a line says when they appear. */
export const couldSuggest = (groups: readonly AreaGroup[]): boolean => groups.some((g) => g.section !== 'concern' || g.items.some((i) => i.covers));

/** The key of an item's line that no control covers it. */
export const noteKey = (i: Pick<OpenItem, 'itemId'>): string => `note:${i.itemId}`;

/** A group's key on screen: its area, or its name for the two groups with no area. */
export const groupKey = (g: Pick<AreaGroup, 'areaId' | 'areaName' | 'section'>): string => `group:${g.section === undefined ? '' : `${g.section}:`}${g.areaId ?? g.areaName}`;

// ─── The parts of the report, in order ────────────────────────────────────────────────────────────

/** What a download or the screen asks for: the whole report, page 1, one card, or the plan of one stage. */
export type WorkingReportPart = 'all' | 'summary' | 'data_card' | 'model_card' | `mitigation_plan:${Stage}`;
/** One page-group of the report: page 1, or one draft document read at a stage. Mapped to PDF pages and to screen sections alike. */
export type ReportPageRef = { kind: 'summary' } | { kind: 'document'; documentType: DocumentType; reviewStage: Stage };

/** The stage each card is read at: the data card is the pre-processing document and the model card the in-processing one (their field maps name those stages). */
const CARD_STAGE = { data_card: 'pre-processing', model_card: 'in-processing' } as const satisfies Partial<Record<DocumentType, Stage>>;

/**
 * The order of the report, defined here once: page 1, the data card, the model card, then a mitigation plan for each stage with
 * answers, in stage order. A single part is that part alone. This function does not check that a plan's stage has answers: the download
 * (lib/data/workingReportPdf.ts) answers 404 for a plan asked for by name whose stage has none, before it gets here.
 */
export function workingReportPages(r: DraftRecord, part: WorkingReportPart): ReportPageRef[] {
  const card = (documentType: 'data_card' | 'model_card'): ReportPageRef => ({ kind: 'document', documentType, reviewStage: CARD_STAGE[documentType] });
  const plan = (reviewStage: Stage): ReportPageRef => ({ kind: 'document', documentType: 'mitigation_plan', reviewStage });
  switch (part) {
    case 'all': return [{ kind: 'summary' }, card('data_card'), card('model_card'), ...r.stagesWithAnswers.map(plan)];
    case 'summary': return [{ kind: 'summary' }];
    case 'data_card': case 'model_card': return [card(part)];
    default: {
      const stage = part.slice('mitigation_plan:'.length) as Stage;
      if (!STAGES.includes(stage)) throw new Error(`workingReportPages: unknown part ${JSON.stringify(part)}`);
      return [plan(stage)];
    }
  }
}
