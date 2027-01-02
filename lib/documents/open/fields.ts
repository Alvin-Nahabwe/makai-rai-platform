import { questionsInStage } from '@/lib/content/loader';
import { CONFIRM_COPY } from '@/lib/question/confirm/copy';
import { sectionsOf, type SectionKey } from '@/lib/findings/sections';
import type { StageShow } from '@/types/documents';
import type { FindingTier, LoadedContent, LoadedQuestion } from '@/types/content';
import type { ManifestItemDecision, SealManifestV3 } from '@/types/seal';
import type { MitigationVersionView } from '@/types/api';
import type { Stage } from '@/types/record';
import { NONE, TIER_WORD, type Lateness } from '../copy';
import type { SealedFinding, SinceSeal, SnapshotStage } from '../resolve';
import { goneNow, type OpenQuestion, type PaperFinding, type StageView } from '../stageView';
import { acceptanceLines, closedLines, day, decisionLines, decisionsOf, factLines, joined, mitigationLine, mitigationNotes, questionLines, sentences, stageWord, wordsOf, workLine, type Lines, type Paper } from './block';
import { CARD_COPY, MOMENT_COPY, OPEN_COPY as C, OPEN_HEADINGS, PLAN_COPY as P } from './copy';

/**
 * The lists of a document that show what a stage's record says of its open questions and decisions (a `stage` source of a field map). Each
 * question of the stage stands in one of them, by its state; the test of the histories asks for that. Pure: `StageTools` lends what the
 * resolver of the document knows of titles, controls, mitigations and evidence.
 */
export interface StageTools extends Paper {
  /** The finding as the document names it. */
  title: (f: SealedFinding) => string;
  titleSources: (f: SealedFinding) => Lines['sources'];
  /** Below the name of a finding from before findings had types, or of one raised by hand: where it comes from, its area, what it says and how it closed. */
  olderBody: (f: SealedFinding) => Lines;
  /** The controls that fit an open finding, as one line; null where none is suggested for it. */
  controls: (f: SealedFinding) => string | null;
  /** The line that stands where controls would, while no control may be suggested yet; null for a finding that would have none then either. */
  controlsLater: (f: SealedFinding) => string | null;
  /** The mitigations of a finding that are real work, with their text, place and status word. */
  mitigations: (f: SealedFinding) => Array<{ m: MitigationVersionView; what: string; status: string; late: Lateness; whole: Lines; done: Lines; source: Lines['sources'] }>;
  /** The answers "Not applicable" of the stage, with their reasons; null where there is none. */
  notApplicable: () => Lines | null;
  /** The field that shows a list, for a pointer to it. */
  fieldOf: (show: StageShow) => string | null;
  /** The field that prints a question's answer, with what stands beside it; null where this document prints it nowhere. */
  answerField: (questionId: string) => string | null;
  /** The other stages of the document that hold open problems. */
  otherStages: ReadonlyArray<{ stage: Stage; problems: number | null }>;
  areaPlace: (areaId: string | null) => number;
  /** That of the questions that a finding holds, as the findings page takes it. */
  tierOf: (f: PaperFinding) => FindingTier | null;
}
/** `omit`: the list is empty and its field is left out. */
export type StageField = Lines & { omit?: true };

const said = (...lines: string[]): Lines => ({ lines, sources: [] });
const none = said(NONE);
/** Blocks with an empty line between them, each under its number. */
const numbered = (blocks: readonly Lines[]): Lines => joined(blocks.map((b, i) => ({ lines: [...(i === 0 ? [] : ['']), `${i + 1}. ${b.lines[0]}`, ...b.lines.slice(1)], sources: b.sources })));

export function stageField(show: StageShow, s: SnapshotStage, v: StageView, since: SinceSeal | null, t: StageTools): StageField {
  switch (show) {
    case 'facts': return said(...factLines(v.project), ...sinceLines(s, v, since));
    case 'numbers': return numbers(s, v);
    case 'open': return openFindings(v, t);
    case 'due': return due(v, t);
    case 'accepted': return accepted(v, t);
    case 'exceptions': return decided(v, t, 'exception');
    case 'not_examining': return decided(v, t, 'not_examining');
    case 'limits': return limits(s, v, t);
    case 'to_confirm': return toConfirm(s, v);
    case 'later': return later(v, t);
    case 'closed': return closed(v, t);
    case 'unanswered': return unanswered(v, t);
    case 'not_applicable': return notApplicable(v, t);
    case 'card': return cardOf(s, v, since, t);
    default: { const never: never = show; throw new Error(`documents: no list of a stage is called ${JSON.stringify(never)}`); }
  }
}

/** What the seal could not know, for a document made of it. */
function sinceLines(s: SnapshotStage, v: StageView, since: SinceSeal | null): string[] {
  if (since === null || s.seal.kind !== 'sealed') return [];
  return [
    ...(since.stage === null ? [] : [P.sealedAs(day(s.seal.sealedAt), day(since.stage.at), since.stage.value === null ? null : stageWord(since.stage.value))]),
    ...(since.inUseSince === null || v.project.stage?.value === 'deployed' ? [] : [P.inUseSince(day(since.inUseSince))]),
    ...(since.newerSeal === null ? [] : [P.newerSeal(day(since.newerSeal))]),
  ];
}

/** The tools for a list that must not send its reader to itself. */
const within = (t: StageTools, show: StageShow): StageTools => ({ ...t, see: (id) => { const f = t.see(id); return f === t.fieldOf(show) ? null : f; } });
const inState = (v: StageView, state: OpenQuestion['state']): OpenQuestion[] => v.questions.filter((q) => q.state === state);
const acceptedWhole = (v: StageView): PaperFinding[] => v.findings.filter((f) => f.source !== 'item' && (f.state === 'accepted' || f.state === 'closed_accepted_risk'));

function numbers(s: SnapshotStage, v: StageView): Lines {
  const asked = questionsInStage((s.record as NonNullable<typeof s.record>).own, s.stage).filter((q) => !s.derived.has(q.id) && s.noUse?.has(q.id) !== true && q.answerParts?.some((p) => p.id === 'result'));
  const known = asked.filter((q) => s.decisions.get(q.id)?.row.partCodes?.result !== undefined);
  const [risks, exceptions, unexamined] = [inState(v, 'accepted').length + acceptedWhole(v).length, inState(v, 'exception').length, inState(v, 'not_examining').length];
  const open = v.findings.filter((f) => f.state === 'open');
  // As the findings page counts them: each question once, whatever number of findings it stands on, and those of older findings too.
  const questions = new Set([...inState(v, 'open').map((q) => q.questionId), ...open.flatMap((f) => f.short)]);
  return said(
    P.open(open.length, questions.size), P.dueNoAnswer(v.unanswered.now.length), P.notDue(inState(v, 'later').length + v.unanswered.later.length), P.toConfirm(v.toConfirm.length),
    ...(asked.length === 0 ? [] : [P.results(known.length, asked.length)]), ...(risks === 0 ? [] : [P.accepted(risks)]), ...(exceptions === 0 ? [] : [P.exception(exceptions)]), ...(unexamined === 0 ? [] : [P.notExamining(unexamined)]), P.counting,
  );
}

/** By heading in the order of the findings page, without its rule that puts overdue work first: two documents of one seal list alike on any day. */
function bySection(findings: readonly PaperFinding[], t: StageTools): Array<{ key: SectionKey; findings: PaperFinding[] }> {
  const of = new Map(findings.map((f) => [f.id, f]));
  return sectionsOf(findings.map((f) => ({
    id: f.id, kind: f.source === 'shortfall' ? 'earlier' as const : f.source, state: f.state, raisedAt: f.sealed.finding.raisedAt, type: f.type, overdue: false, again: false,
    tier: t.tierOf(f), openQuestions: f.source === 'item' ? f.questions.filter((q) => q.state === 'open').length : f.short.length, areaOrder: t.areaPlace(f.sealed.finding.riskArea),
  }))).map(({ key, ids }) => ({ key, findings: ids.map((id) => of.get(id) as PaperFinding) }));
}

/** What stands before the open findings where no problem is among them. */
function leadOf(v: StageView, t: StageTools): string[] {
  const problems = inState(v, 'open').filter((q) => q.type === 'concern').length;
  const risks = inState(v, 'accepted').filter((q) => q.type === 'concern').length;
  return [...(!v.findings.some((f) => f.state === 'open') ? [P.noFinding] : problems === 0 ? [P.noProblem] : []), ...(problems === 0 && risks > 0 ? [P.problemsAccepted(risks, t.fieldOf('accepted'))] : [])];
}

function openFindings(v: StageView, tools: StageTools): Lines {
  const t = within(tools, 'open');
  const open = v.findings.filter((f) => f.state === 'open');
  const lead = leadOf(v, t);
  if (open.length === 0) return said(...lead);
  const parts = bySection(open, t).map(({ key, findings }) => {
    const heading = OPEN_HEADINGS[key as keyof typeof OPEN_HEADINGS];
    return joined([said(heading.name, heading.what), numbered(findings.map((f) => openFinding(f, v, t)))]);
  });
  const later = open.map((f) => t.controlsLater(f.sealed)).find((line) => line !== null);
  return apart([...(lead.length === 0 ? [] : [said(...lead)]), ...parts, ...(later === undefined ? [] : [said(later)])]);
}
const apart = (parts: readonly Lines[]): Lines => joined(parts.map((x, i) => (i === 0 ? x : { lines: ['', ...x.lines], sources: x.sources })));

/** What is closed has the words of its question: its sentence says what was open. */
const closedHead = (q: OpenQuestion): string => P.question(q.questionId, wordsOf(q));
function openFinding(f: PaperFinding, v: StageView, t: StageTools): Lines {
  const work = t.mitigations(f.sealed);
  const controls = t.controls(f.sealed);
  const mitigations = joined([
    ...(work.length === 0 ? [said('Mitigations: None')] : work.map(({ m, whole }) => joined([whole, mitigationNotes(m, t), m.status === 'done' ? said(...f.questions.map((q) => workLine(q, m.receivedAt))) : said()]))),
    controls === null ? said() : said(controls),
  ]);
  if (f.source !== 'item') return joined([olderFinding(f, v, t), mitigations]);
  const questions = f.questions.map((q) => {
    if (q.state === 'open') return questionLines(q, t);
    // What is not done any more is told whole with the questions that do not apply.
    if (goneNow(q)) return said(closedHead(q), sentences(C.noLongerApplies, seeField(t, 'not_applicable')));
    if (q.over !== null) return joined([said(closedHead(q)), closedLines(q, t)]);
    // It stands whole in the list of its own state.
    return said(workLine(q, q.latest.at));
  });
  // A problem has a finding of its own, so its sentence is the finding's name.
  return joined([...(f.type === 'concern' ? [] : [said(t.title(f.sealed))]), ...questions, mitigations]);
}
/** A finding from before findings had types, or one raised by hand: today's lines, where a report came from, what became of its acceptance, and the questions that stand on newer findings. */
function olderFinding(f: PaperFinding, v: StageView, t: StageTools): Lines {
  const moved = f.moved.length === 0 || f.acceptance !== null ? said() : said(P.movedSince(f.moved.map((m) => C.movedOne(m.question, day(m.at))).join(', ')));
  return joined([{ lines: [t.title(f.sealed)], sources: t.titleSources(f.sealed) }, reportedLines(f, t), t.olderBody(f.sealed), moved, f.acceptance === null ? said() : acceptanceLines(f, v.daysAsOf, t)]);
}
function reportedLines({ id, sealed: { reported: r } }: PaperFinding, t: StageTools): Lines {
  if (r === undefined) return said();
  const who = t.text('findings', id, 'reportedBy', r.by);
  if (who === null) throw new Error(`documents: finding ${id} was reported from outside, by nobody and with no tombstone for it`);
  const how = t.text('findings', id, 'reportedHow', r.how);
  const source = (field: string): Lines['sources'][number] => ({ sourceTable: 'findings', sourceId: id, field });
  return { lines: [P.reported(who, how, r.on === null ? null : day(r.on))], sources: [source('reportedBy'), ...(how === null ? [] : [source('reportedHow')])] };
}

/** A question by its words. */
function questionOf(own: LoadedContent, id: string): string {
  const q = own.questions.get(id);
  if (q === undefined) throw new Error(`documents: question ${id} is not in the questions that its stage was recorded under`);
  return questionLine(q);
}
const seeField = (t: StageTools, show: StageShow): string | null => { const f = t.fieldOf(show); return f === null ? null : C.see(f); };
const questionLine = (q: LoadedQuestion): string => P.question(q.id, q.text);
/** A question without an answer, and where the record stands that it cannot be found out any more. */
const unansweredLine = (limits: StageView['limits'], t: StageTools) => (q: LoadedQuestion): string => sentences(questionLine(q), limits.has(q.id) && seeField(t, 'limits'));
function due({ limits, unanswered: { now: questions } }: StageView, t: StageTools): Lines {
  if (questions.length === 0) return none;
  const line = unansweredLine(limits, t);
  const place = (q: LoadedQuestion): number => (q.due === undefined ? 3 : ['before_data', 'before_use', 'in_use'].indexOf(q.due));
  const [must, others] = [questions.filter((q) => q.tier === 'must-have'), questions.filter((q) => q.tier !== 'must-have')].map((qs) => [...qs].sort((x, y) => place(x) - place(y)));
  return apart([...(must.length === 0 ? [] : [said(P.mustHaves, ...must.map(line))]), ...(others.length === 0 ? [] : [said(P.others, ...others.map(line))])]);
}

/** The mitigations of a finding that is not open, one line each, with what a done one rests on. */
const workOf = (f: PaperFinding, t: StageTools): Lines => joined(t.mitigations(f.sealed).map(({ m, what, status, late, done, source }) => joined([{ lines: [mitigationLine(m, what, status, late)], sources: source }, mitigationNotes(m, t), done])));
type WorkList = 'accepted' | 'exception' | 'not_examining' | 'later' | 'closed' | 'not_applicable';
/** The list that tells the work on a finding of items: under the finding while it is open, and else with the first of its questions in the first of these lists. */
function workPlace(f: PaperFinding): { list: WorkList; id: string } | null {
  if (f.state === 'open') return null;
  for (const state of ['accepted', 'exception', 'not_examining', 'later'] as const) {
    const q = f.questions.find((x) => x.state === state);
    if (q !== undefined) return { list: state, id: q.id };
  }
  const over = f.questions.find((q) => !goneNow(q));
  return over !== undefined ? { list: 'closed', id: over.id } : f.questions.length === 0 ? null : { list: 'not_applicable', id: f.questions[0].id };
}
const workAt = (v: StageView, q: OpenQuestion, list: WorkList, t: StageTools): Lines => { const f = findingOf(v, q); const at = workPlace(f); return at?.list === list && at.id === q.id ? workOf(f, t) : said(); };
const findingOf = (v: StageView, q: OpenQuestion): PaperFinding => {
  const f = v.findings.find((x) => x.id === q.findingId);
  if (f === undefined) throw new Error(`documents: finding ${q.findingId} of ${q.questionId} is not in its stage`);
  return f;
};
/** The questions of a stage in one decided state, each whole, with the work on its finding. */
function decidedBlocks(v: StageView, t: StageTools, state: 'accepted' | 'exception' | 'not_examining'): Lines[] {
  return inState(v, state).map((q) => joined([questionLines(q, t), workAt(v, q, state, t)]));
}
function decided(v: StageView, t: StageTools, state: 'exception' | 'not_examining'): StageField {
  const blocks = decidedBlocks(v, t, state);
  return blocks.length === 0 ? { ...said(), omit: true } : numbered(blocks);
}
function accepted(v: StageView, t: StageTools): Lines {
  const older = acceptedWhole(v).sort((x, y) => (x.sealed.finding.raisedAt < y.sealed.finding.raisedAt ? -1 : 1));
  const blocks = [...decidedBlocks(v, t, 'accepted'), ...older.map((f) => joined([olderFinding(f, v, t), workOf(f, t)]))];
  return blocks.length === 0 ? none : numbered(blocks);
}

function limits(s: SnapshotStage, v: StageView, t: StageTools): StageField {
  if (v.limits.size === 0) return { ...said(), omit: true };
  const own = (s.record as NonNullable<typeof s.record>).own;
  return numbered([...v.limits].sort(([x], [y]) => (x < y ? -1 : 1)).map(([id, d]) => joined([said(questionOf(own, id)), decisionLines(d, t)])));
}

/** What the record does not back yet, and which kinds of decision nobody took in this stage, ended ones counted. */
function toConfirm(s: SnapshotStage, v: StageView): Lines {
  const kinds = new Set((s.manifest as SealManifestV3).itemDecisions.map((d: ManifestItemDecision) => d.kind));
  const missing = [...(kinds.has('exception') ? [] : [P.nobody.exception]), ...(kinds.has('not_examining') ? [] : [P.nobody.not_examining]), ...(kinds.has('cannot_establish') ? [] : [P.nobody.limit])];
  return said(...(v.toConfirm.length === 0 ? [P.noneToConfirm] : v.toConfirm.map((c) => `${P.question(c.questionId, c.text)} ${CONFIRM_COPY.why[c.why]}`)), ...(missing.length === 0 ? [] : [P.nobody.line(missing)]));
}

function later(v: StageView, t: StageTools): Lines {
  const waiting = Map.groupBy(inState(v, 'later'), (q) => {
    if (q.due === null) throw new Error(`documents: question ${q.questionId} waits for no moment`);
    return q.due;
  });
  if (waiting.size === 0) return none;
  const moments = (['before_data', 'before_use', 'in_use'] as const).flatMap((d) => { const qs = waiting.get(d); return qs === undefined ? [] : [{ d, qs }]; });
  return apart(moments.map(({ d, qs }) => joined([said(MOMENT_COPY[d]), ...qs.map((q) => joined([said(C.question(q.sentence, q.questionId, q.tier === null ? null : TIER_WORD[q.tier])), decisionsOf(q, t), said(...(q.limit === null ? [] : [seeField(t, 'limits')].filter((l) => l !== null))), workAt(v, q, 'later', t)]))])));
}

function closed(v: StageView, tools: StageTools): Lines {
  const t = within(tools, 'closed');
  const blocks = v.findings.filter((f) => f.state !== 'open').flatMap((f): Lines[] => {
    if (f.source !== 'item') return f.state === 'accepted' || f.state === 'closed_accepted_risk' ? [] : [joined([olderFinding(f, v, t), workOf(f, t)])];
    if (f.again !== null) {
      const { findingId, at } = f.again;
      const to = v.findings.find((x) => x.id === findingId);
      if (to === undefined) throw new Error(`documents: finding ${findingId}, on which those of ${f.id} were raised again, is not in its stage`);
      return [joined([said(t.title(f.sealed), P.raisedAgain(day(at), t.title(to.sealed))), workOf(f, t)])];
    }
    const over = f.questions.filter((q) => q.over !== null && !goneNow(q));
    if (over.length === 0) return [];
    const questions = over.map((q) => joined([said(closedHead(q)), closedLines(q, t)]));
    // The work on a finding that a decision or a day still holds stands with that decision.
    return [joined([...(f.type === 'concern' ? [] : [said(t.title(f.sealed))]), ...questions, workPlace(f)?.list === 'closed' ? workOf(f, t) : said()])];
  });
  return blocks.length === 0 ? none : numbered(blocks);
}

function unanswered({ limits, unanswered: { later: waiting, noMoment } }: StageView, t: StageTools): Lines {
  const line = unansweredLine(limits, t);
  if (waiting.length + noMoment.length === 0) return none;
  return apart([...(waiting.length === 0 ? [] : [said(P.laterHeading, ...waiting.map(line))]), ...(noMoment.length === 0 ? [] : [said(P.noMoment, ...noMoment.map(line))])]);
}

function notApplicable(v: StageView, t: StageTools): Lines {
  const answers = t.notApplicable();
  const gone = v.questions.filter(goneNow).map((q) => joined([said(closedHead(q)), closedLines(q, t), workAt(v, q, 'not_applicable', t)]));
  return answers === null && gone.length === 0 ? none : joined([...(answers === null ? [] : [answers]), ...gone]);
}

/** The lines on the open problems of the other stages of a document, also where its own stage was never sealed. */
export const otherStageLines = (others: StageTools['otherStages']): string[] => others.flatMap((o) => (o.problems === null ? [CARD_COPY.otherStageOlder(o.stage)] : o.problems > 0 ? [CARD_COPY.otherStage(o.problems, o.stage)] : []));

/**
 * What is open in a card's own stage and what the team decided there. A question whose answer the card prints has all of it beside that
 * answer, so here it has its state and the field; the others stand here whole. What is over is left out: the answer says it.
 */
function cardOf(s: SnapshotStage, v: StageView, since: SinceSeal | null, t: StageTools): Lines {
  const risks = t.fieldOf('accepted');
  const head = (q: OpenQuestion): string => C.question(q.sentence, q.questionId, q.tier === null ? null : TIER_WORD[q.tier]);
  /** `at`: the field with the rest. */
  const block = (q: OpenQuestion, at: string | null, state: string): Lines => (at === null ? questionLines(q, t) : said(head(q), `${state} ${C.see(at)}`));
  // Beside an answer that was withdrawn, the card says nothing of a question unless a check found a problem.
  const beside = (q: OpenQuestion): string | null => (q.latest.withdrawn && q.found === null ? null : t.answerField(q.questionId));
  const lastDay = (d: OpenQuestion['decision']): string | null => (d === null || d.lastDay === null ? null : day(d.lastDay));
  const open = bySection(v.findings.filter((f) => f.state === 'open'), t).map(({ key, findings }) => joined([
    said(OPEN_HEADINGS[key as keyof typeof OPEN_HEADINGS].name),
    numbered(findings.flatMap((f) => (f.source === 'item' ? f.questions.filter((q) => q.state === 'open').map((q) => block(q, beside(q), CARD_COPY.open)) : [olderFinding(f, v, t)]))),
  ]));
  const decidedAs = (heading: string, blocks: Lines[]): Lines[] => (blocks.length === 0 ? [] : [joined([said(heading), numbered(blocks)])]);
  const own = (s.record as NonNullable<typeof s.record>).own;
  const decisions = [
    ...decidedAs(CARD_COPY.accepted, [
      ...inState(v, 'accepted').map((q) => block(q, risks, CARD_COPY.acceptedWhole(lastDay(q.decision)))),
      ...acceptedWhole(v).map((f) => (risks === null ? olderFinding(f, v, t) : { lines: [t.title(f.sealed), `${CARD_COPY.acceptedWhole(f.acceptance?.kind === 'decision' ? lastDay(f.acceptance.decision) : null)} ${C.see(risks)}`], sources: t.titleSources(f.sealed) })),
    ]),
    ...decidedAs(CARD_COPY.exception, inState(v, 'exception').map((q) => block(q, t.answerField(q.questionId), C.exception(lastDay(q.decision), q.decision?.waiver === true)))),
    ...decidedAs(CARD_COPY.notExamining, inState(v, 'not_examining').map((q) => block(q, t.answerField(q.questionId), C.notExamining(lastDay(q.decision))))),
    ...decidedAs(CARD_COPY.limits, [...v.limits].sort(([x], [y]) => (x < y ? -1 : 1)).map(([id, d]) => {
      const at = t.answerField(id);
      const name = said(questionOf(own, id));
      return at === null ? joined([name, decisionLines(d, t)]) : joined([name, said(`${C.limit(day(d.receivedAt))} ${C.see(at)}`)]);
    })),
  ];
  const lead = leadOf(v, t);
  const mustHaves = v.unanswered.now.filter((q) => q.tier === 'must-have');
  return apart([
    said(...factLines(v.project), ...sinceLines(s, v, since)), ...(lead.length === 0 ? [] : [said(...lead)]), ...open, ...decisions,
    said(CARD_COPY.dueNoAnswer(v.unanswered.now.length), ...(mustHaves.length === 0 ? [] : [CARD_COPY.mustHavesAmong, ...mustHaves.map(questionLine)]), ...(v.unanswered.noMoment.length === 0 ? [] : [CARD_COPY.noMoment(v.unanswered.noMoment.length)]), P.notDue(inState(v, 'later').length + v.unanswered.later.length), ...otherStageLines(t.otherStages)),
  ]);
}
