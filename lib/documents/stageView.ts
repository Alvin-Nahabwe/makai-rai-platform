import { loadContent, questionsInStage } from '@/lib/content/loader';
import { answerHasParts } from '@/lib/decision/parts';
import { dueSince, uncheckedSince, type DueSince } from '@/lib/findings/itemPage';
import { acceptanceEnd, duePassed, isOver, lastDecision, typesOf, type ItemStateInput, type ItemStateName, type ItemType, type RuleDecision } from '@/lib/findings/itemState';
import { itemSentence } from '@/lib/findings/itemSentence';
import { gateQuestionId, stagesThatApply } from '@/lib/project/applicability';
import { answerLabel } from '@/lib/question/answerWords';
import { toConfirmOf, type ToConfirm } from '@/lib/question/confirm/toConfirm';
import { unansweredDue } from '@/lib/question/unansweredMustHaves';
import { formatHasItems } from '@/lib/integrity/sealCheck.mjs';
import type { DevelopmentStage } from '@prisma/client';
import type { AcceptedRiskView, ErasedMark, ItemDecisionView } from '@/types/api';
import type { AnswerKey, FindingTier, LoadedContent, LoadedQuestion } from '@/types/content';
import type { DecisionVersionRow, FindingSource, FindingState, UtcInstant } from '@/types/record';
import { ruleDecision, standingLimits } from '@/lib/seal/standing';
import type { ManifestFindingV3, ManifestItem, ManifestItemDecision, SealManifestV3 } from '@/types/seal';
import type { RecordedFact, SealedFinding, SnapshotStage, StageRecord } from './resolve';

/**
 * What a stage's record says about its open questions and decisions, read once for every document (FR-DOC-01, FR-DOC-05). It takes the states
 * that the manifest holds, works out by the rule's own functions what the manifest leaves out (when and why a decision ended, whether a question
 * still counts as one that cannot be found out), and names the rows. It reads no project form and no clock: what it says of a seal is what held
 * when the seal was taken, and of a draft what holds as it is taken. It holds no sentence of a document. Pure.
 */

/** An answer in the words of its own version. `result`: what a check showed, by its meaning. */
export interface PaperAnswer {
  id: string; number: number; at: UtcInstant; withdrawn: boolean; waived: boolean; word: string | null; result: string | null;
  semver: string; question: LoadedQuestion | undefined; row: DecisionVersionRow; partTextsErased: ErasedMark | null;
}
/** Why a question is off the list. `since`: the answer it has now, where one followed the withdrawal. */
export type WhyOver =
  | { why: 'settled' | 'found' | 'not_applicable' | 'other_form'; answer: PaperAnswer }
  | { why: 'personal_data' }
  | { why: 'withdrawn'; answer: PaperAnswer; since: PaperAnswer | null }
  | { why: 'no_longer' | 'by_mistake'; decision: ItemDecisionView };
/** A decision that does not count any more. `worse`, `not_all`: what the team replied beside a later answer; `person`: ended by hand; `answer`: a later answer ended it. */
export interface EndedOnPaper { decision: ItemDecisionView; how: 'worse' | 'not_all' | 'person' | 'answer' | 'first_use' | 'last_day' | 'no_stage'; on: UtcInstant }

/** One question in one type, from the answer that raised it. The question's earlier ones of the same type are left out. */
export interface OpenQuestion {
  id: string; questionId: string; findingId: string; type: ItemType; state: Exclude<ItemStateName, 'earlier'>; ruleBehind: ManifestItem['ruleBehind']; due: ManifestItem['due'];
  /** The question as the stage's own version asks it; undefined where it does not. */
  asked: LoadedQuestion | undefined;
  tier: FindingTier | null; sentence: string; raised: PaperAnswer; latest: PaperAnswer;
  /** Of a problem: the answers that first and last reported it. */
  found: { first: PaperAnswer; last: PaperAnswer } | null;
  /** The last check, where it gave too little information to say. */
  little: PaperAnswer | null;
  /** Of a problem: the team answered since, and no check was made since. */
  unchecked: boolean;
  /** Of a problem: the latest answer reports it from a check that is not finished. */
  unfinished: boolean;
  /** The latest answer is "Yes" to a check, with no result. */
  noResult: boolean;
  /** Since when it counts as due, while it is on the list; null where the record cannot say, and where it was raised after that day. */
  since: DueSince | null;
  /** Null while it is on the list. */
  over: WhyOver | null;
  /** The decision that stands for all of it. */
  decision: ItemDecisionView | null;
  /** The exception that stands for a part of it. */
  part: ItemDecisionView | null;
  /** The last decision, where it does not count any more and the question is on the list. */
  ended: EndedOnPaper | null;
  /** A waiver that has ended, whatever the question's state is. */
  waiver: EndedOnPaper | null;
  /** The record that the question cannot be found out, while it stands. */
  limit: ItemDecisionView | null;
}
/** The last acceptance of a whole finding. `older`: from before an acceptance named who bears the risk and had a last day. */
export type WholeAcceptance =
  | { kind: 'decision'; decision: ItemDecisionView; end: { how: 'person' | 'first_use' | 'last_day' | 'no_stage' | 'reopened' | 'withdrawn'; at: UtcInstant } | null }
  | { kind: 'older'; risk: AcceptedRiskView; end: { how: 'reopened' | 'withdrawn'; at: UtcInstant } | null };
export interface PaperFinding {
  id: string; source: FindingSource; state: FindingState; type: ItemType | null; sealed: SealedFinding; entry: ManifestFindingV3;
  /** Of a finding of open items. */
  questions: OpenQuestion[];
  acceptance: WholeAcceptance | null;
  /** Of one from before findings had types: its questions that stand on newer findings, and those still short on it. */
  moved: ManifestFindingV3['moved']; short: string[];
  /** Of a finding of open items: the findings on which its questions were raised again, where each of them was. */
  again: { findingId: string; at: UtcInstant } | null;
}
export interface PaperProject {
  stage: RecordedFact | null;
  /** The stage before this one, where that was a later one. */
  setBackFrom: string | null;
  dataCollectionStarted: boolean | null; archivedAt: UtcInstant | null;
  /** What the form says on use, once it has said anything. */
  use: RecordedFact | null;
  /** The team answered "No" to the personal data question, and the form says that personal data is used. */
  disputedNo: boolean;
}
export interface StageView {
  at: UtcInstant;
  /** The moment that last days are read as of: that of the record, or of the archiving. */
  daysAsOf: UtcInstant;
  project: PaperProject;
  /** By what is the matter, then must-haves first, then as the content orders them. */
  questions: OpenQuestion[];
  findings: PaperFinding[];
  /** By question: the records that something cannot be found out, that stand. */
  limits: ReadonlyMap<string, ItemDecisionView>;
  /** The questions with no answer that are not on the list: those that should have one by now (must-haves first), those not due yet, and those with no set moment. */
  unanswered: { now: LoadedQuestion[]; later: LoadedQuestion[]; noMoment: LoadedQuestion[] };
  toConfirm: ToConfirm[];
}

const TYPE_ORDER: readonly ItemType[] = ['concern', 'required', 'not_in_place', 'unknown', 'general'];
const STAGE_ORDER = ['concept', 'development', 'testing', 'deployed', 'retired'];

function get<K, V>(m: ReadonlyMap<K, V>, k: K, what: string): V {
  const v = m.get(k);
  if (v === undefined) throw new Error(`documents: the stage names ${what} ${String(k)}, which was not read`);
  return v;
}

/** Whether the team said that the question no longer applies, or was listed by mistake, and has given no answer to it since. */
export const leftOut = (q: Pick<OpenQuestion, 'over' | 'latest'>): boolean => (q.over?.why === 'no_longer' || q.over?.why === 'by_mistake') && q.latest.at <= q.over.decision.receivedAt;
/** Of these, the one that stands with the questions that do not apply: the team stopped doing what it is about. */
export const goneNow = (q: Pick<OpenQuestion, 'over' | 'latest'>): boolean => q.over?.why === 'no_longer' && leftOut(q);

export function stageView(s: SnapshotStage): StageView | null {
  if (!formatHasItems(s.manifest.format)) return null;
  if (s.record === undefined) throw new Error(`documents: the ${s.stage} stage has open items and no record was read`);
  const [m, record] = [s.manifest as SealManifestV3, s.record];
  const at = s.seal.kind === 'sealed' ? s.seal.sealedAt : s.seal.takenAt;
  const project = projectOf(s, record);
  const stages = record.facts.filter((f) => f.fact === 'development_stage').map(({ number, value, at: since }) => ({ number, value, at: since }));
  const answers = Map.groupBy(m.answers.map((a) => ({ ...a, paper: paperAnswer(record, a.id, a.at, a.result) })).sort((x, y) => x.number - y.number), (a) => a.question);
  const decision = (id: string) => get(record.decisions, id, 'decision');
  const rule = ruleDecision;
  const limits = new Map([...standingLimits(m)].map(([question, id]) => [question, decision(id)]));

  const place = new Map(questionsInStage(record.own, s.stage).map((q, i) => [q.id, i]));
  const questions = m.items.filter((i) => i.state.state !== 'earlier').map((i) => {
    const own = get(answers, i.question, 'the answers to');
    const input: ItemStateInput = {
      item: { ...i, raisedBy: i.answer.number }, items: m.items.filter((x) => x.question === i.question).map((x) => ({ ...x, raisedBy: x.answer.number })),
      answers: own.map((a) => ({ ...a, waived: a.code === 'waived', result: a.result as ItemStateInput['answers'][number]['result'] })), decisions: m.itemDecisions.map(rule),
      stages, dataCollectionStarted: project.dataCollectionStarted, switchedOff: false, at, archivedAt: project.archivedAt,
    };
    return openQuestion(i, own.map((a) => ({ ...a.paper, kind: a.kind, status: a.status })), input, { record, project, decision, limit: limits.get(i.question) ?? null });
  }).sort((x, y) => TYPE_ORDER.indexOf(x.type) - TYPE_ORDER.indexOf(y.type) || Number(y.tier === 'must-have') - Number(x.tier === 'must-have')
    || (place.get(x.questionId) ?? Infinity) - (place.get(y.questionId) ?? Infinity) || (x.id < y.id ? -1 : 1));

  const findings = s.findings.map((f): PaperFinding => {
    const entry = m.findings.find((x) => x.id === f.finding.id);
    if (entry === undefined) throw new Error(`documents: finding ${f.finding.id} is not in its stage's manifest`);
    const stands = s.lines.filter((l) => l.areaFindingId === entry.id && l.status === 'short').map((l) => l.questionId);
    const own = f.finding.questionId;
    const answer = own === null ? undefined : s.decisions.get(own)?.row.status;
    const mine = m.items.filter((i) => i.finding === entry.id);
    const later = mine.every((i) => i.state.state === 'earlier') ? mine.flatMap((i) => m.items.filter((x) => x.question === i.question && x.type === i.type && x.number > i.number)).sort((x, y) => y.number - x.number)[0] : undefined;
    return {
      id: entry.id, source: f.finding.source, state: f.finding.state, type: entry.type, sealed: f, entry, questions: questions.filter((q) => q.findingId === entry.id),
      acceptance: acceptanceOf(entry, f, m.itemDecisions.filter((d) => d.finding === entry.id && d.item === null), { stages, at, archivedAt: project.archivedAt, decision, rule }), moved: entry.moved,
      again: later === undefined ? null : { findingId: later.finding, at: get(record.answers, later.answer.id, 'answer').row.receivedAt.toISOString() },
      short: f.finding.source === 'shortfall' && own !== null && entry.moved.length === 0 && (answer === 'partly' || answer === 'not_yet') ? [own] : [...new Set(stands)].sort(),
    };
  });

  return { at, daysAsOf: project.archivedAt ?? at, project, questions, findings, limits, ...unansweredOf(s, record, project, questions) };
}

/** The development stage that the project's form gave when the stage was sealed, or gives now in a draft; null where the seal's format holds no such facts. */
export function stageOfForm({ manifest: m }: Pick<SnapshotStage, 'manifest'>): string | null {
  if (!formatHasItems(m.format)) return null;
  return (m as SealManifestV3).facts.filter((f) => f.fact === 'development_stage').sort((a, b) => a.number - b.number).at(-1)?.value ?? null;
}

function projectOf(s: SnapshotStage, record: StageRecord): PaperProject {
  const of = (fact: RecordedFact['fact']) => record.facts.filter((f) => f.fact === fact);
  const yes = (f: RecordedFact | undefined) => (f === undefined || f.value === null ? null : f.value === 'true');
  const [stage, was] = [...of('development_stage')].reverse();
  const archived = of('archived').at(-1);
  const gate = gateQuestionId(record.own);
  const back = was?.value != null && stage?.value != null && STAGE_ORDER.indexOf(stage.value) < STAGE_ORDER.indexOf(was.value);
  return {
    stage: stage ?? null, setBackFrom: back ? was.value : null, dataCollectionStarted: yes(of('data_collection_started').at(-1)), archivedAt: yes(archived) === true ? (archived as RecordedFact).at : null,
    use: of('use_of_system').at(-1) ?? null,
    disputedNo: gate !== null && yes(of('uses_personal_data').at(-1)) === true && s.decisions.get(gate)?.row.scopeAnswer === 'no',
  };
}

function paperAnswer(record: StageRecord, id: string, at: UtcInstant, result: string | null): PaperAnswer {
  const { row, content, partTextsErased } = get(record.answers, id, 'answer');
  const question = loadContent(content.semver).questions.get(row.questionId);
  const [withdrawn, waived] = [row.status === 'withdrawn', row.answerCode === 'waived'];
  return { id, number: row.versionNumber, at, withdrawn, waived, word: withdrawn || row.status === null ? null : answerLabel(question ?? {}, row.status as AnswerKey, waived), result, semver: content.semver, question, row, partTextsErased };
}

type OwnAnswer = PaperAnswer & Pick<SealManifestV3['answers'][number], 'kind' | 'status'>;
type Around = { record: StageRecord; project: PaperProject; decision: (id: string) => ItemDecisionView; limit: ItemDecisionView | null };

function openQuestion(i: ManifestItem, own: readonly OwnAnswer[], input: ItemStateInput, { record, decision, limit }: Around): OpenQuestion {
  const answer = (number: number): OwnAnswer => {
    const a = own.find((x) => x.number === number);
    if (a === undefined) throw new Error(`documents: item ${i.id} rests on answer ${number} to ${i.question}, which its stage does not hold`);
    return a;
  };
  const [raised, latest] = [answer(i.answer.number), own[own.length - 1]];
  const { state, by, beside } = i.state;
  const reports = i.type === 'concern' ? own.filter((a) => a.number >= raised.number && a.result === 'concern') : [];
  const lastCheck = own.findLast((a) => a.number >= raised.number && a.result !== null);
  const q = record.own.questions.get(i.question);
  const sentence = itemSentence(record.own, { type: i.type, questionId: i.question, semver: raised.semver });
  if (sentence === undefined) throw new Error(`documents: no content words item ${i.id} (${i.type}) of ${i.question}`);
  const last = lastDecision(input);
  const over = isOver(state) ? whyOver(i, own, answer, decision) : null;
  const waiver = last?.end != null && decision(last.decision.id).waiver === true ? endedOf(last.decision, last.end, decision) : null;
  return {
    id: i.id, questionId: i.question, findingId: i.finding, type: i.type, state: state as OpenQuestion['state'], ruleBehind: i.ruleBehind, due: i.due,
    asked: q, tier: (q ?? raised.question)?.tier ?? null, sentence, raised, latest,
    found: reports.length === 0 ? null : { first: reports[0], last: reports[reports.length - 1] },
    little: lastCheck?.result === 'too_little' ? lastCheck : null,
    unchecked: i.type === 'concern' && over === null && uncheckedSince(own, reports[reports.length - 1].number),
    unfinished: i.type === 'concern' && latest.status === 'partly' && latest.result === 'concern',
    noResult: latest.status === 'done' && latest.kind === 'examination' && latest.result === null,
    since: over !== null ? null : sinceOf(i, record, raised.at),
    over, decision: by?.decision === undefined || over !== null ? null : decision(by.decision), part: beside == null ? null : decision(beside.decision),
    ended: last === null || last.end === null || (state !== 'open' && state !== 'later') ? null : endedOf(last.decision, last.end, decision), waiver, limit,
  };
}

function endedOf(d: RuleDecision, end: { at: string; how: string; row?: string }, decision: Around['decision']): EndedOnPaper {
  const code = end.how === 'ended' ? decision(end.row as string).code : null;
  const how = end.how === 'ended' ? (code === 'worse' || code === 'not_all' ? code : 'person') : end.how as EndedOnPaper['how'];
  return { decision: decision(d.id), how, on: end.at };
}

function whyOver(i: ManifestItem, own: readonly OwnAnswer[], answer: (n: number) => OwnAnswer, decision: Around['decision']): WhyOver {
  const { state, by } = i.state;
  if (state === 'ended') {
    const d = decision(by?.decision as string);
    return { why: d.code === 'recorded_by_mistake' ? 'by_mistake' : 'no_longer', decision: d };
  }
  if (by?.scope === true) return { why: 'personal_data' };
  const a = answer(by?.answer as number);
  const latest = own[own.length - 1];
  if (state === 'withdrawn') return { why: 'withdrawn', answer: a, since: latest.withdrawn ? null : latest };
  if (a.status === 'not_applicable') return { why: 'not_applicable', answer: a };
  if (i.type === 'unknown' && a.kind === 'examination' && a.result === 'concern') return { why: 'found', answer: a };
  return { why: typesOf(a.kind).includes(i.type) ? 'settled' : 'other_form', answer: a };
}

/** Of the project's facts, the record holds every development stage, and of data collection only the last word. Where there was an earlier one, the day cannot be known. */
function sinceOf(i: ManifestItem, record: StageRecord, raisedAt: UtcInstant): DueSince | null {
  if (i.due === null) return null;
  const facts = record.facts.filter((f) => f.fact === 'development_stage' || f.fact === 'data_collection_started');
  if (i.due === 'before_data' && facts.some((f) => f.fact === 'data_collection_started' && f.number > 1)) return null;
  const ordered = [...facts].sort((x, y) => Date.parse(x.at) - Date.parse(y.at) || (x.fact < y.fact ? -1 : x.fact > y.fact ? 1 : x.number - y.number));
  const since = dueSince(i.due, ordered.map((f) => ({ fact: f.fact as 'development_stage' | 'data_collection_started', value: f.value, at: f.at })));
  return since === null || Date.parse(raisedAt) > Date.parse(since.at) ? null : since;
}

type Whole = { stages: ItemStateInput['stages']; at: UtcInstant; archivedAt: UtcInstant | null; decision: Around['decision']; rule: (d: ManifestItemDecision) => RuleDecision };
/** The last acceptance of a whole finding, and what undid it: of several causes the first in time. */
function acceptanceOf(entry: ManifestFindingV3, f: SealedFinding, rows: readonly ManifestItemDecision[], w: Whole): WholeAcceptance | null {
  const seq = (d: ManifestItemDecision) => d.findingSeq as number;
  const last = rows.filter((d) => d.kind === 'accepted').reduce<ManifestItemDecision | null>((x, d) => (x === null || seq(d) > seq(x) ? d : x), null);
  const risk = f.acceptedRisk;
  if (last === null && risk === null) return null;
  const older = last === null || (risk !== null && risk.findingSeq > seq(last));
  const own = older ? (risk as AcceptedRiskView).findingSeq : seq(last as ManifestItemDecision);
  const event = entry.events.filter((e) => e.findingSeq > own).sort((x, y) => x.findingSeq - y.findingSeq)[0];
  const undone = event === undefined ? null : { how: event.kind as 'reopened' | 'withdrawn', at: event.at };
  if (older) return { kind: 'older', risk: risk as AcceptedRiskView, end: undone };
  const d = w.rule(last as ManifestItemDecision);
  const end = acceptanceEnd({ decision: d, ends: rows.filter((x) => x.kind === 'ended').map((x) => ({ id: x.id, at: x.at, endsDecision: x.ends })), stages: w.stages, at: w.at, archivedAt: w.archivedAt });
  const byRule = end === null ? null : { how: end.how === 'ended' ? 'person' as const : end.how, at: end.at };
  return { kind: 'decision', decision: w.decision(d.id), end: byRule === null || (undone !== null && Date.parse(undone.at) < Date.parse(byRule.at)) ? undone : byRule };
}

function unansweredOf(s: SnapshotStage, record: StageRecord, project: PaperProject, questions: readonly OpenQuestion[]): Pick<StageView, 'unanswered' | 'toConfirm'> {
  const own: LoadedContent = record.own;
  const onList = new Set(questions.filter((q) => q.over === null).map((q) => q.questionId));
  const asked = questionsInStage(own, s.stage).filter((q) => !s.derived.has(q.id) && s.noUse?.has(q.id) !== true);
  const current = new Map([...s.decisions].map(([id, d]) => [id, d.row]));
  const developmentStage = (project.stage?.value ?? null) as DevelopmentStage | null;
  const facts = { applies: stagesThatApply(own, developmentStage).has(s.stage), developmentStage, dataCollectionStarted: project.dataCollectionStarted };
  // What does not apply is in `derived`, by the rule the seal follows, so no answer to the personal data question is needed here.
  const { mustHaves, others = [] } = unansweredDue(own, s.stage, current, null, facts, s.noUse);
  const now = [...mustHaves, ...others].map((q) => get(own.questions, q.questionId, 'question')).filter((q) => !s.derived.has(q.id) && !onList.has(q.id));
  const rest = asked.filter((q) => { const c = current.get(q.id); return (c === undefined || c.status === 'withdrawn') && !onList.has(q.id) && !now.includes(q); });
  const without = new Set(questions.flatMap((q) => { const d = q.state === 'exception' ? q.decision : q.part; return d !== null && d !== undefined && d.evidence === null ? [q.questionId] : []; }));
  // An exception can stand on a question that a later version asks no more.
  const lost = questions.filter((q) => without.has(q.questionId) && q.asked === undefined).map((q) => ({ questionId: q.questionId, text: q.raised.question?.text ?? q.sentence, kind: 'shortfall' as const, evidenceCount: 0 }));
  const toConfirm = toConfirmOf(own, [...asked.flatMap((q) => {
    const d = s.decisions.get(q.id);
    // An exception outlives the answer it was recorded beside.
    if (d === undefined || d.row.status === null || d.row.status === 'withdrawn') return without.has(q.id) ? [{ questionId: q.id, text: q.text, kind: 'shortfall' as const, evidenceCount: 0 }] : [];
    const open = answerHasParts(q, d.row.status) && q.answerParts?.some((x) => x.id === 'result') === true && d.row.partCodes?.result === undefined;
    return [{ questionId: q.id, text: q.text, kind: d.row.status === 'done' ? 'done' as const : 'shortfall' as const, evidenceCount: d.evidence.length, ...(open && { resultOpen: true as const }) }];
  }), ...lost], without);
  const waits = (q: LoadedQuestion) => q.due !== undefined && !duePassed(q.due, { stage: developmentStage, dataCollectionStarted: project.dataCollectionStarted });
  return { unanswered: { now, later: rest.filter(waits), noMoment: rest.filter((q) => !waits(q)) }, toConfirm };
}
