import type { TenantTx } from '@/lib/data/tenant';
import type { Stage } from '@/types/record';
import type { LoadedContent } from '@/types/content';
import { questionApplies, questionsInStage } from '@/lib/content/loader';
import { kindOfAnswer } from '@/lib/data/items';
import { usesTypedFindings } from '@/lib/content/typedFindings';
import type { RuleKind } from '@/lib/findings/itemState';
import { FORMAT_V2, FORMAT_V3, SEAL_SOURCE_TABLES, formatHasItems, type ManifestPlan, type SealSourceRows } from '../integrity/sealCheck.mjs';
import { readStageDecisionRows, readStageFindingRows } from './reads';

type Row = Readonly<Record<string, unknown>>;

/** The tables `stagePlan` reads: every other table of `SealSourceRows` is not looked at by the plan. */
export type StagePlanRows = Pick<SealSourceRows,
  'decision_versions' | 'decision_evidence' | 'findings' | 'finding_events' | 'mitigation_versions' | 'mitigation_evidence' | 'accepted_risks'
  | 'finding_lines' | 'item_decisions' | 'project_facts' | 'action_confirmations' | 'framework_versions'>;

/**
 * Every row a seal of the stage is built from, every table key present and `seals` empty (the builder appends
 * its own header). The decision side is read before the finding side, through the module's own exports, so a
 * test can pause between them; inside one REPEATABLE READ transaction both see one snapshot (NFR-INT-10).
 */
export async function readStageRows(tx: TenantTx, projectId: string, stage: Stage): Promise<SealSourceRows> {
  const decisions = await readStageDecisionRows(tx, projectId, stage);
  const findings = await readStageFindingRows(tx, projectId, stage);
  const all = { ...decisions, ...findings, seals: [] } as Partial<SealSourceRows>;
  for (const t of SEAL_SOURCE_TABLES) if (!Array.isArray(all[t])) throw new Error(`readStageRows: no rows were read for ${t}`);
  return all as SealSourceRows;
}

const str = (r: Row, k: string): string => {
  const v = r[k];
  if (typeof v !== 'string') throw new TypeError(`stagePlan: ${k} is not text`);
  return v;
};
const num = (r: Row, k: string): number => {
  const v = r[k];
  if (typeof v !== 'number' || !Number.isInteger(v)) throw new TypeError(`stagePlan: ${k} is not an integer`);
  return v;
};
const sorted = (ids: Iterable<string>) => [...new Set(ids)].sort();

/** The row with the highest `key` of each group. */
function latestBy(rows: readonly Row[], group: (r: Row) => string, key: string): Map<string, Row> {
  const out = new Map<string, Row>();
  for (const r of rows) {
    const g = group(r);
    const cur = out.get(g);
    if (cur === undefined || num(r, key) > num(cur, key)) out.set(g, r);
  }
  return out;
}

/**
 * The formats whose manifest may still change. A content version whose seals would take one cannot be released
 * (scripts/content/registry-release.ts), so no seal outside a test holds it. A format leaves this list when its examples are published
 * in docs/formats, and never changes after that.
 */
export const UNFINISHED_SEAL_FORMATS: readonly string[] = [];

/** A plan for one stage's seal, before the seal has an id. It names its format, which the seal's row stores too. */
export type StagePlan = Omit<ManifestPlan, 'sealId' | 'format'> & { format: ReturnType<typeof sealFormatFor> };

/**
 * The format of a new seal: the third when the content it is made under asks for parts or raises open items anywhere, in any stage, so that
 * every seal of one content version has one format, and whenever the stage holds an item, for which the second has no place; else the second.
 */
export function sealFormatFor(content: LoadedContent, hasItems = false): typeof FORMAT_V2 | typeof FORMAT_V3 {
  if (hasItems || usesTypedFindings(content)) return FORMAT_V3;
  for (const q of content.questions.values()) if (q.answerParts !== undefined) return FORMAT_V3;
  return FORMAT_V2;
}

/**
 * What a seal of the stage names (SRS 5.4; 5.3 items 2 and 11), from the
 * stage's rows and the content current at sealing. It reads ids, `questionId`, `versionNumber`, `status`, `scopeAnswer`,
 * `findingId`, `mitigationId`, `findingSeq`, the link columns, a line's `areaFindingId`, `decisionVersionId`, `type` and `kind`, what a
 * decision on an item names, and a fact's name and number, and which version a confirmation is of, never free text.
 *
 * - questions: the content's questions of the stage, sorted; one whose gate's current scope answer makes
 *   `questionApplies` false is derived from that gate version; in the third format not while the project's form says that personal data
 *   is used, because an open item on it then stays open;
 * - a question's version: its highest `versionNumber` (a withdrawal is a current version);
 * - findings: every finding of the stage, with every event, the highest version of each mitigation and the
 *   accepted risk with the highest `findingSeq`;
 * - evidence: what the chosen decision versions (not withdrawals) and mitigation versions link;
 * - lines: every line of those findings, and each line's raising version, its question's current version and, for a
 *   conditional question, its gate's current version among the decision versions: the inputs of the
 *   status the seal carries for it. Each question's own version is named in the plan (`version`),
 *   since the named versions then hold more than one version of a question;
 * - in the third format, open items: every one of the stage, with every answer of its question from the first item on, or from the answer
 *   that a person saw who recorded that the question cannot be found out (and the kind of
 *   question each was given to), every decision of the stage, and the project's facts. `history` names those answers, the ones that a
 *   decision was made on, and the one that raised each older finding of a single question.
 *
 * Each id array is deduplicated and sorted by code unit, never left in database order. A current decision for a
 * question the content does not hold throws: whether it enters the manifest is a format decision.
 */
export function stagePlan(rows: StagePlanRows, a: { stage: Stage; content: LoadedContent }): StagePlan {
  const versions = rows.decision_versions.filter((r) => str(r, 'stage') === a.stage);
  const current = latestBy(versions, (r) => str(r, 'questionId'), 'versionNumber');
  const inStage = questionsInStage(a.content, a.stage);
  const known = new Set(inStage.map((q) => q.id));
  for (const q of current.keys()) {
    if (!known.has(q)) throw new Error(`stagePlan: ${q} has a current decision but is not a question of ${a.stage} in content ${a.content.semver}`);
  }

  const ofStage = new Set(rows.findings.filter((r) => str(r, 'stage') === a.stage).map((r) => str(r, 'id')));
  const format = sealFormatFor(a.content, rows.finding_lines.some((r) => (r.type ?? null) !== null && ofStage.has(str(r, 'areaFindingId'))));
  const said = latestBy(rows.project_facts, (r) => str(r, 'fact'), 'number').get('uses_personal_data');
  if (said !== undefined && said.value === undefined) throw new TypeError(`stagePlan: the fact ${str(said, 'id')} was read without its value`);
  const contradicted = formatHasItems(format) && said?.value === 'true';

  const questions: { question: string; derivedFrom: string | null; version: string | null }[] = [];
  const decisionVersions: string[] = [];
  const entryVersions = new Set<string>();
  for (const q of inStage) {
    const gate = q.condition === undefined ? undefined : current.get(q.condition.questionId);
    const gateAnswer = gate === undefined || gate.status === 'withdrawn' ? null : (gate.scopeAnswer as 'yes' | 'no' | 'not_sure' | null);
    if (gate !== undefined && !contradicted && !questionApplies(a.content, q.id, gateAnswer)) {
      questions.push({ question: q.id, derivedFrom: str(gate, 'id'), version: null });
      decisionVersions.push(str(gate, 'id'));
      continue;
    }
    const v = current.get(q.id);
    questions.push({ question: q.id, derivedFrom: null, version: v === undefined ? null : str(v, 'id') });
    if (v === undefined) continue;
    decisionVersions.push(str(v, 'id'));
    if (v.status !== 'withdrawn') entryVersions.add(str(v, 'id'));
  }
  questions.sort((x, y) => (x.question < y.question ? -1 : x.question > y.question ? 1 : 0));

  const findings = rows.findings.filter((r) => str(r, 'stage') === a.stage).map((r) => str(r, 'id'));
  const ofFinding = new Set(findings);
  const findingEvents = rows.finding_events.filter((r) => ofFinding.has(str(r, 'findingId'))).map((r) => str(r, 'id'));
  const mitigations = [...latestBy(rows.mitigation_versions.filter((r) => ofFinding.has(str(r, 'findingId'))),
    (r) => `${str(r, 'findingId')}\u0000${str(r, 'mitigationId')}`, 'versionNumber').values()].map((r) => str(r, 'id'));
  const acceptedRisks = [...latestBy(rows.accepted_risks.filter((r) => ofFinding.has(str(r, 'findingId'))),
    (r) => str(r, 'findingId'), 'findingSeq').values()].map((r) => str(r, 'id'));

  // Each line names its question's current version and, for a conditional question, its gate's current version: the inputs of
  // its status at sealing. A line's question always has a current version (its raising version is one).
  const isItem = (r: Row) => (r.type ?? null) !== null;
  const lines = rows.finding_lines.filter((r) => !isItem(r) && ofFinding.has(str(r, 'areaFindingId'))).map((r) => {
    const questionId = str(r, 'questionId');
    const cur = current.get(questionId);
    if (cur === undefined) throw new Error(`stagePlan: line ${str(r, 'id')} is on ${questionId}, which has no version in ${a.stage}`);
    const condition = a.content.questions.get(questionId)?.condition;
    const gate = condition === undefined ? undefined : current.get(condition.questionId);
    return { id: str(r, 'id'), raising: str(r, 'decisionVersionId'), current: str(cur, 'id'), gate: gate === undefined ? null : str(gate, 'id') };
  }).sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));

  const chosenMitigations = new Set(mitigations);
  const evidence = [
    ...rows.decision_evidence.filter((l) => entryVersions.has(str(l, 'versionId'))).map((l) => str(l, 'evidenceId')),
    ...rows.mitigation_evidence.filter((l) => chosenMitigations.has(str(l, 'versionId'))).map((l) => str(l, 'evidenceId')),
  ];

  const items = rows.finding_lines.filter((r) => isItem(r) && ofFinding.has(str(r, 'areaFindingId')));
  const more = formatHasItems(format) ? itemPlan(rows, { items, versions, current, content: a.content, stage: a.stage }) : null;

  return {
    format,
    questions,
    lines: lines.map(({ id, current: c, gate }) => ({ id, current: c, gate })),
    ...(more !== null && { items: more.items, answers: more.answers }),
    ids: {
      decisionVersions: sorted([...decisionVersions, ...lines.flatMap((l) => [l.raising, l.current, ...(l.gate === null ? [] : [l.gate])]), ...(more?.items ?? []).flatMap((i) => i.gate ?? [])]),
      evidence: sorted([...evidence, ...(more?.evidence ?? [])]),
      findings: sorted(findings),
      findingEvents: sorted(findingEvents),
      mitigationVersions: sorted(mitigations),
      acceptedRisks: sorted(acceptedRisks),
      ...more?.ids,
    },
  };
}

/**
 * The rows without the questions that `cut` names (stage, question): their versions, their lines and items, the decisions on those, and a
 * finding that held only items of theirs. For a stage as it is now, whose content may have dropped a question that was answered:
 * `stagePlan` refuses such a question, and a finding of items without one has no state. A seal is never planned on such rows.
 */
export function withoutQuestions<T extends Pick<StagePlanRows, 'decision_versions' | 'finding_lines' | 'findings' | 'item_decisions'>>(rows: T, cut: (stage: string, question: string) => boolean): T {
  const kept = (r: Row) => !cut(str(r, 'stage'), str(r, 'questionId'));
  const finding_lines = rows.finding_lines.filter(kept);
  const holding = new Set(finding_lines.map((r) => str(r, 'areaFindingId')));
  return {
    ...rows, finding_lines, decision_versions: rows.decision_versions.filter(kept),
    findings: rows.findings.filter((r) => r.source !== 'item' || holding.has(str(r, 'id'))),
    item_decisions: rows.item_decisions.filter((r) => r.questionId === null || kept(r)),
  };
}

/** The part of a plan that the third format adds. */
function itemPlan(rows: StagePlanRows, a: { items: readonly Row[]; versions: readonly Row[]; current: ReadonlyMap<string, Row>; content: LoadedContent; stage: Stage }) {
  const semver = new Map(rows.framework_versions.map((r) => [str(r, 'id'), str(r, 'semver')]));
  const byId = new Map(a.versions.map((r) => [str(r, 'id'), r]));
  const seenBy = (d: Row): Row => {
    const r = byId.get(str(d, 'answerVersionId'));
    if (r === undefined) throw new Error(`stagePlan: decision ${str(d, 'id')} was made on an answer that is not in ${a.stage}`);
    return r;
  };
  const first = new Map<string, number>();
  const raisedKind = new Map<string, RuleKind>();
  for (const i of a.items) {
    const raising = byId.get(str(i, 'decisionVersionId'));
    if (raising === undefined) throw new Error(`stagePlan: item ${str(i, 'id')} has no answer in ${a.stage}`);
    const q = str(i, 'questionId');
    first.set(q, Math.min(first.get(q) ?? Infinity, num(raising, 'versionNumber')));
    raisedKind.set(str(raising, 'id'), str(i, 'kind') as RuleKind);
  }
  const decisions = rows.item_decisions.filter((r) => str(r, 'stage') === a.stage);
  if (decisions.some((d) => d.kind === undefined)) throw new TypeError('stagePlan: a decision was read without its kind');
  for (const d of decisions) if (d.kind === 'cannot_establish') first.set(str(d, 'questionId'), Math.min(first.get(str(d, 'questionId')) ?? Infinity, d.answerVersionId === null ? 1 : num(seenBy(d), 'versionNumber')));
  const answers = a.versions.filter((r) => num(r, 'versionNumber') >= (first.get(str(r, 'questionId')) ?? Infinity)).map((r) => {
    const own = semver.get(str(r, 'contentVersionId'));
    if (own === undefined) throw new Error(`stagePlan: answer ${str(r, 'id')} is of no known content version`);
    return { id: str(r, 'id'), kind: kindOfAnswer(str(r, 'questionId'), own, raisedKind.get(str(r, 'id')), a.content) };
  }).sort((x, y) => (x.id < y.id ? -1 : 1));
  const text = (r: Row, k: string): string[] => (r[k] === null ? [] : [str(r, k)]);
  // Every stage and archiving, because a decision can rest on an earlier one, and all that was said on use; of the other two facts only the latest counts.
  const last = latestBy(rows.project_facts, (r) => str(r, 'fact'), 'number');
  const facts = rows.project_facts.filter((r) => ['development_stage', 'use_of_system', 'archived'].includes(str(r, 'fact')) || last.get(str(r, 'fact')) === r);
  // A version of an action that belongs to a finding of the plan; `withoutQuestions` can have taken the finding out.
  const findings = new Set(rows.findings.filter((r) => str(r, 'stage') === a.stage).map((r) => str(r, 'id')));
  const versions = new Set(rows.mitigation_versions.filter((r) => findings.has(str(r, 'findingId'))).map((r) => str(r, 'id')));
  const confirmations = rows.action_confirmations.filter((r) => versions.has(str(r, 'versionId')));
  return {
    items: a.items.map((i) => {
      const condition = a.content.questions.get(str(i, 'questionId'))?.condition;
      // The seal reads "switched off" as the answer "No" to the question that this one depends on.
      if (condition !== undefined && condition.value !== 'yes') throw new Error(`stagePlan: ${str(i, 'questionId')} applies on another answer than "yes"`);
      const gate = condition === undefined ? undefined : a.current.get(condition.questionId);
      return { id: str(i, 'id'), gate: gate === undefined ? null : str(gate, 'id') };
    }).sort((x, y) => (x.id < y.id ? -1 : 1)),
    answers,
    evidence: [...decisions, ...confirmations].flatMap((r) => text(r, 'evidenceId')),
    ids: {
      items: sorted(a.items.map((i) => str(i, 'id'))),
      history: sorted([...answers.map((x) => x.id), ...decisions.flatMap((r) => text(r, 'answerVersionId')),
        // Of a question that was set aside (`withoutQuestions`) the version is not among the rows: the finding then names no number.
        ...rows.findings.filter((r) => str(r, 'stage') === a.stage && r.source === 'shortfall').flatMap((r) => text(r, 'decisionVersionId')).filter((id) => byId.has(id))]),
      itemDecisions: sorted(decisions.map((r) => str(r, 'id'))),
      facts: sorted(facts.map((r) => str(r, 'id'))),
      confirmations: sorted(confirmations.map((r) => str(r, 'id'))),
    },
  };
}
