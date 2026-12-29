/**
 * Readable tables of the question-set proposal, one Markdown file per stage, for the owner's sitting
 * (SRS 10.1.0 step 4). Each file ends with the stage's batch hash: the SHA-256 of the canonical JSON of the
 * `question-set:<stage>` sign-off payload, the approved stems in content order
 * (`lib/content/signoffs.ts`, `SignOffPayload`; FR-CNT-02).
 *
 *   npx tsx scripts/content/render-tables.ts question-set <proposal> <out-dir> --version <semver> [--bank <f>] [--fieldmaps <dir>] [--areas <f>]
 *
 * `--version` (required, a content version such as 5.2.1) names the content version the proposal makes: the batch hash depends on
 * it, so it is never assumed. From 5.2.1 each stage table has a "Practice same as" column, a line saying what its
 * "-" and "none" mean, and a batch hash that covers those values, as the sign-off signs them.
 *   npx tsx scripts/content/render-tables.ts texts <version> <out-dir>
 *
 * `texts` renders, from the loaded content `<version>`, one file per stage with each question's texts, and
 * `help-and-reason-codes.md` with the document help lines and the reason codes; from 5.4.0 also `other-content.md` with
 * everything that no other batch holds. Every file is built from
 * `signOffPayload` of its batch and ends with that batch's hash, so a table shows exactly what the owner's approval signs.
 *
 * Without `--bank` the v0.5.0 bank is read with `git show <base.commit>:<base.file>` and must hash to
 * `proposal.base.sha256`. `--fieldmaps` adds the field labels to the re-pointed fields. `--areas` runs the coverage
 * check first (with the field maps, when given) and refuses to render a proposal that fails it.
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { canonicalJson } from '@/lib/integrity/canonical.mjs';
import { SEMVER_RE } from '@/lib/content/semver';
import { signOffHash, signOffPayload, type QuestionSetBatch, type QuestionSetPayload, type SignOffPayload } from '@/lib/content/signoffs';
import { signsOtherContent } from '@/lib/content/validate';
import { DOCUMENT_TITLES } from '@/lib/documents/copy';
import { contentWithFieldMaps } from '@/lib/documents/fieldMaps';
import { ANSWER_KEYS, type AnswerPart, type LoadedContent, type QuestionText } from '@/types/content';
import type { FieldSource } from '@/types/documents';
import { DOCUMENT_TYPES, type Stage } from '@/types/record';

import {
  baseQuestions,
  checkCoverage,
  indexActions,
  isMainModule,
  readFieldMaps,
  STAGES,
  type BaseQuestion,
  type CoverageAreas,
  type CoverageBank,
  type CoverageFieldMap,
  type CoverageFieldSource,
} from './coverage';
import { parseProposal, practiceSameAsFor } from './proposal';
import type { FieldRepoint, QuestionSetProposal, RevisionAction } from './types';

/**
 * `version`, the content version a proposal makes, checked as one (`SEMVER_RE`) before anything is hashed or
 * printed. There is no default: the version decides whether the hash covers `practiceSameAs`, so a wrong one prints a hash the
 * sign-off never signs.
 */
function contentVersion(version: string): string {
  if (typeof version !== 'string' || !SEMVER_RE.test(version)) {
    throw new Error(`render-tables: ${JSON.stringify(version)} is not a content version (major.minor.patch, as 5.2.1)`);
  }
  return version;
}

/**
 * The approved stems of a stage in content order: v0.5.0 order with merged and cut questions gone and a replacement standing in
 * its predecessor's place. For content `version` from 5.2.1 each question also carries the `practiceSameAs` its action gives (a
 * replace's on its new question; the key only where the action has it), exactly as `scripts/content/sign-off.ts` signs it
 * (`practiceSameAsFor`); before 5.2.1 the payload is ids and stems, as before. The proposal is shape-checked first
 * (`parseProposal`), so a malformed value is refused by name and never hashed. Throws on a question with no action, two actions,
 * an action of unknown kind or a replace with no new question; it does not run the coverage check itself.
 */
export function questionSetPayload(bank: CoverageBank, proposal: QuestionSetProposal, stage: Stage, version: string): QuestionSetPayload {
  const sameAs = practiceSameAsFor(parseProposal(proposal, 'render-tables'), contentVersion(version), 'render-tables');
  const actionById = indexActions(proposal);
  const newById = new Map(proposal.newQuestions.map((n) => [n.id, n]));
  const questions: QuestionSetPayload['questions'] = [];
  const withSameAs = (id: string, text: string) => {
    const v = sameAs?.get(id);
    return v === undefined ? { id, text } : { id, text, practiceSameAs: [...v] };
  };
  for (const q of baseQuestions(bank).filter((b) => b.stage === stage)) {
    const a = actionById.get(q.id);
    if (a === undefined) throw new Error(`no action for ${q.id}`);
    if (a.action === 'keep') questions.push(withSameAs(q.id, q.text));
    else if (a.action === 'reword') questions.push(withSameAs(q.id, a.text));
    else if (a.action === 'replace') {
      const n = newById.get(a.newId);
      if (n === undefined) throw new Error(`no new question ${a.newId} for the replace of ${q.id}`);
      questions.push(withSameAs(n.id, n.text));
    }
  }
  return { batch: `question-set:${stage}`, questions };
}

export function questionSetBatchHash(bank: CoverageBank, proposal: QuestionSetProposal, stage: Stage, version: string): string {
  return createHash('sha256').update(canonicalJson(questionSetPayload(bank, proposal, stage, version)), 'utf8').digest('hex');
}

/**
 * The words before the hash on a stage table's last line from 5.2.1, where the hash also covers each question's
 * `practiceSameAs`.
 */
export const QUESTION_SET_HASH_LINE = (stage: Stage, n: number): string =>
  `Batch hash (question-set:${stage}, SHA-256 of the canonical JSON of its ${n} approved stems and each one's "Practice same as" list): `;

/**
 * The line under a stage table from 5.2.1 that says what the "Practice same as" column's two marks mean.
 */
export const PRACTICE_SAME_AS_LEGEND =
  'In "Practice same as", `-` marks a question that leaves the set (merged or cut) and `none` a question that stays with no ' +
  'earlier version confirmed as the same practice.';


const cell = (text: string): string => text.replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ').trim();

/**
 * The kind of a v0.5.0 question as SRS 10.1.8 names it, which the owner reads to see what the proposal's
 * decisions touch: a follow-up (an `-EXTRA-` id), a gate-dependent question (its condition names the gate), the gate,
 * a checklist, or a practice question.
 */
export function questionKind(q: BaseQuestion, baseById: ReadonlyMap<string, BaseQuestion>): string {
  if (q.id.includes('-EXTRA-')) return 'follow-up';
  if (q.conditionOn !== undefined && baseById.get(q.conditionOn)?.type === 'gate') return 'gate-dependent';
  if (q.type === 'gate') return 'gate';
  if (q.type === 'checklist') return 'checklist';
  return 'practice';
}

/**
 * A field's sources after the proposal's re-points of that field: a
 * re-point to a question replaces the question id and keeps the parts and the option; a re-point to
 * `typed_only` removes the sources naming the old question and adds one typed source unless one remains.
 */
export function sourcesAfterRepoints(sources: readonly CoverageFieldSource[], repoints: readonly FieldRepoint[]): CoverageFieldSource[] {
  let out = sources.map((s) => ({ ...s }));
  for (const r of repoints) {
    if (r.to === 'typed_only') {
      out = out.filter((s) => s.questionId !== r.from);
      if (!out.some((s) => s.kind === 'typed')) out.push({ kind: 'typed' });
    } else {
      out = out.map((s) => (s.questionId === r.from ? { ...s, questionId: r.to } : s));
    }
  }
  return out;
}

/** One field source in words, for the owner's table. */
export function describeSource(s: CoverageFieldSource): string {
  switch (s.kind) {
    case 'record':
      return s.parts === undefined || s.parts.length === 0 ? `${s.questionId}` : `${s.questionId} ${s.parts.join(', ')}`;
    case 'record_option':
      return `${s.questionId}${s.status === true ? ' status,' : ''} option '${s.option}'`;
    case 'typed':
      return s.structured === undefined ? 'typed' : `typed (${s.structured})`;
    case 'project':
      return `project: ${s.field}`;
    case 'findings':
      return `findings (${s.stage}, ${s.filter}${s.areas === undefined ? '' : `, ${s.areas.join(', ')}`})`;
    case 'mitigations':
      return `mitigations (${s.stage}, ${s.filter})`;
    case 'accepted_risks':
      return `accepted risks (${s.stage})`;
    case 'meta':
      return `meta: ${s.item}`;
    case 'mapping':
      return 'framework mapping';
    default:
      throw new Error(`field source of kind '${s.kind}' is not a field-source kind`);
  }
}

export function renderQuestionSetTables(i: {
  bank: CoverageBank;
  proposal: QuestionSetProposal;
  maps?: CoverageFieldMap[];
  /** When given, the coverage check runs first and a failing proposal is not rendered. */
  areas?: CoverageAreas;
  /** The content version the proposal makes (required): from 5.2.1 the tables print and hash each question's practiceSameAs. */
  version: string;
}): Record<Stage, string> {
  const { bank } = i;
  const version = contentVersion(i.version);
  const proposal = parseProposal(i.proposal, 'render-tables');
  const sameAs = practiceSameAsFor(proposal, version, 'render-tables');
  if (i.areas !== undefined) {
    const { failures } = checkCoverage({ bank, areas: i.areas, proposal, maps: i.maps ?? [] });
    if (failures.length > 0) throw new Error(`the proposal fails the coverage check:\n${failures.join('\n')}`);
  }
  const base = baseQuestions(bank);
  const baseById = new Map(base.map((q) => [q.id, q]));
  const stageOf = new Map(base.map((q) => [q.id, q.stage]));
  const actionById = indexActions(proposal);
  const newById = new Map(proposal.newQuestions.map((n) => [n.id, n]));
  const fieldOf = new Map<string, CoverageFieldMap['fields'][number]>();
  for (const m of i.maps ?? []) for (const f of m.fields) fieldOf.set(`${m.documentType}|${f.fieldId}`, f);
  // With field maps given, a re-point must name a field they hold; without them the table says the maps are missing.
  const afterOf = (r: FieldRepoint): string => {
    if (i.maps === undefined) return 'field maps not given';
    const field = fieldOf.get(`${r.documentType}|${r.fieldId}`);
    if (field === undefined) throw new Error(`re-point ${r.documentType} ${r.fieldId} names a field the field maps lack`);
    const ofField = proposal.repoints.filter((x) => x.documentType === r.documentType && x.fieldId === r.fieldId);
    return sourcesAfterRepoints(field.sources, ofField).map(describeSource).join('; ');
  };

  // A disputed item belongs to the stage of its question (a replacement's new id to the new question's stage);
  // a decision belongs to every stage; anything else is a mistake in the proposal.
  const disputedStages = (id: string): readonly Stage[] => {
    const own = stageOf.get(id) ?? newById.get(id)?.stage;
    if (own !== undefined) return [own];
    if (Object.keys(proposal.decisions).includes(id)) return STAGES;
    throw new Error(`disputed item ${id} is neither a question of the proposal nor one of its decisions`);
  };
  for (const d of proposal.disputed) disputedStages(d.id);

  const out = {} as Record<Stage, string>;
  for (const stage of STAGES) {
    const rows = base.filter((q) => q.stage === stage);
    const stageActions = rows.map((q) => actionById.get(q.id) as RevisionAction);
    const tally = (action: string): number => stageActions.filter((a) => a.action === action).length;
    const payload = questionSetPayload(bank, proposal, stage, version);
    const lines: string[] = [];

    lines.push(`# Question set ${version}, ${stage}: proposed revision`, '');
    lines.push(
      `Proposal status: ${proposal.status}. Base: ${proposal.base.commit} ${proposal.base.file} (sha256 ${proposal.base.sha256}).`,
      '',
      `${rows.length} questions in v0.5.0, ${payload.questions.length} proposed: keep ${tally('keep')}, reword ${tally('reword')}, ` +
        `merge ${tally('merge')}, cut ${tally('cut')}, replace ${tally('replace')}.`,
      '',
      // From 5.2.1 the table shows each question's practiceSameAs, which its batch hash covers.
      sameAs === null ? '| Id | Kind | Action | Reason | New stem or survivor |' : '| Id | Kind | Action | Reason | New stem or survivor | Practice same as |',
      sameAs === null ? '|---|---|---|---|---|' : '|---|---|---|---|---|---|',
    );
    for (const q of rows) {
      const a = actionById.get(q.id) as RevisionAction;
      let detail = '';
      if (a.action === 'reword') detail = a.text;
      else if (a.action === 'merge') detail = `Merged into ${a.into}`;
      else if (a.action === 'cut') detail = 'Removed';
      else if (a.action === 'replace') detail = `${a.newId}: ${newById.get(a.newId)?.text}`;
      const row = `| ${q.id} | ${questionKind(q, baseById)} | ${a.action} | ${cell(a.reason)} | ${cell(detail)} |`;
      if (sameAs === null) { lines.push(row); continue; }
      // A merged or cut question leaves the set and confirms nothing: "-". One that stays: its versions, or "none".
      const kept = a.action === 'merge' || a.action === 'cut' ? null : sameAs.get(a.action === 'replace' ? a.newId : a.id);
      const practice = a.action === 'merge' || a.action === 'cut' ? '-' : kept === undefined || kept === null || kept.length === 0 ? 'none' : cell(kept.join(', '));
      lines.push(`${row} ${practice} |`);
    }
    lines.push('');
    if (sameAs !== null) lines.push(PRACTICE_SAME_AS_LEGEND, '');

    const repoints = proposal.repoints.filter((r) => stageOf.get(r.from) === stage);
    lines.push('## Document fields re-pointed in this stage', '');
    if (repoints.length === 0) {
      lines.push('No document field is re-pointed in this stage.', '');
    } else {
      lines.push(
        '| Document | Field | Label | Old source | New source | Sources after the re-point |',
        '|---|---|---|---|---|---|',
      );
      for (const r of repoints) {
        const label = fieldOf.get(`${r.documentType}|${r.fieldId}`)?.label ?? '-';
        const to = r.to === 'typed_only' ? 'typed only' : r.to;
        lines.push(`| ${r.documentType} | ${r.fieldId} | ${cell(label)} | ${r.from} | ${to} | ${cell(afterOf(r))} |`);
      }
      lines.push('');
    }

    lines.push('## Proposed decisions', '');
    for (const [id, text] of Object.entries(proposal.decisions)) lines.push(`**${id}.** ${cell(text)}`, '');

    const disputed = proposal.disputed.filter((d) => disputedStages(d.id).includes(stage));
    if (disputed.length > 0) {
      lines.push('## Still disputed after the revision', '', '| Id | Proposer | Checker |', '|---|---|---|');
      for (const d of disputed) lines.push(`| ${d.id} | ${cell(d.proposer)} | ${cell(d.checker)} |`);
      lines.push('');
    }

    const hashWords = sameAs === null
      ? `Batch hash (question-set:${stage}, SHA-256 of the canonical JSON of its ${payload.questions.length} approved stems): `
      : QUESTION_SET_HASH_LINE(stage, payload.questions.length);
    lines.push(`${hashWords}\`${questionSetBatchHash(bank, proposal, stage, version)}\``);
    out[stage] = `${lines.join('\n')}\n`;
  }
  return out;
}

/** A text of a question as the sheet's reader finds it in the rows above. */
const textName = (t: QuestionText): string => (t === 'text' ? 'the question' : t.replace(/^answerLabels\./, 'the label of ').replace(/^answerPrompts\./, 'the help for '));

/** One part of an answer as rows: every field it has, so what is signed is what the signer reads. */
function partRows(a: AnswerPart): string[] {
  const at = `Part ${a.id} (${a.type}${a.showsAfter === undefined ? '' : `, shown after a ${a.showsAfter.part} that means ${a.showsAfter.meaning}`})`;
  const rows = [`| ${at}, on the form | ${cell(String(a.label))} |`];
  if (a.hint !== undefined) rows.push(`| ${at}, hint | ${cell(a.hint)} |`);
  rows.push(`| ${at}, where it is read | ${cell(String(a.readingLabel))} |`);
  if (a.choices !== undefined && a.choices.length === 0) rows.push(`| ${at}, choices | none |`);
  for (const c of a.choices ?? []) {
    // A row for each field: in one row a word could move from one to the next and the sheet would read the same.
    const of = `${at}, choice \`${String(c.code)}\``;
    rows.push(`| ${of} | ${cell(String(c.label))} |`);
    if (c.help !== undefined) rows.push(`| ${of}, help | ${cell(String(c.help))} |`);
    rows.push(`| ${of}, a document prints | ${cell(String(c.sentence))} |`);
    if (c.meaning !== undefined) rows.push(`| ${of}, means | ${cell(String(c.meaning))} |`);
  }
  return rows;
}

type TextTables = Record<Stage | 'help-and-reason-codes', string> & { 'other-content'?: string };

/**
 * The text tables of `c`, content `version`: `<stage>` for each stage, `help-and-reason-codes` and, for a version whose owner signs
 * them, `other-content`: each a Markdown file built from the batch's sign-off payload and ending with its SHA-256.
 */
export function renderTextTables(c: LoadedContent, version: string): TextTables {
  const out = {} as TextTables;
  const mapping = signOffPayload(c, 'risk-mapping') as Extract<SignOffPayload, { batch: 'risk-mapping' }>;
  const notSuggested = new Map(mapping.questions.map((x) => [x.id, x.controlsNotSuggested]));
  for (const stage of STAGES) {
    const p = signOffPayload(c, stage) as Extract<SignOffPayload, { batch: Stage }>;
    const lines = [`# The ${stage} texts of content ${version}`, '', `${p.questions.length} questions, in the order S-12 shows them.`, ''];
    // practiceSameAs is signed in the stage's question-set batch, so it is read from there and shown beside the texts.
    const qs = signOffPayload(c, `question-set:${stage}`) as Extract<SignOffPayload, { batch: QuestionSetBatch }>;
    const sameAs = new Map(qs.questions.map((x) => [x.id, x.practiceSameAs]));
    for (const q of p.questions) {
      lines.push(`## ${q.id}`, '', `**Question:** ${q.text}`, '', '| Text | Wording |', '|---|---|');
      lines.push(`| Expected practice | ${cell(q.expectedPractice)} |`, `| Why this is asked | ${cell(q.whyAsked)} |`);
      // Only what the question has: a question with per-question wording has no reason prompt, the gate has no labels or prompts.
      if (q.reasonPrompt !== undefined) lines.push(`| Reason prompt | ${cell(q.reasonPrompt)} |`);
      if (q.answerLabels !== undefined) for (const k of ANSWER_KEYS) lines.push(`| Answer label, ${k} | ${cell(q.answerLabels[k])} |`);
      if (q.answerPrompts !== undefined) for (const k of ANSWER_KEYS) lines.push(`| Answer prompt, ${k} | ${cell(q.answerPrompts[k])} |`);
      const same = sameAs.get(q.id);
      if (same !== undefined) lines.push(`| Practice same as | ${same.length === 0 ? 'none' : cell(same.join(', '))} |`);
      for (const e of q.askedOtherwise ?? []) {
        const who = e.answers === undefined ? 'every answer' : `an answer ${e.answers.join(' or ')}`;
        lines.push(`| Marked as changed since ${e.in.join(', ')} | for ${who}: ${e.changed.map(textName).join(', ')} |`);
      }
      q.options?.forEach((o, i) => {
        const before = q.optionsBefore?.[o];
        lines.push(`| Option ${i + 1} | ${cell(before === undefined ? o : `${o} (before: ${before.join('; ')})`)} |`);
      });
      if (q.kind !== undefined) lines.push(`| Kind (not on a page) | ${cell(q.kind)} |`);
      if (q.source !== undefined) lines.push(`| Source (not on a page) | ${cell(q.source)} |`);
      for (const a of q.answerParts ?? []) lines.push(...partRows(a));
      for (const h of q.heldParts ?? []) lines.push(`| Not asked, ${h.part}: a document prints | ${cell(String(h.sentence))} |`);
      // Signed in the risk-mapping batch, and shown here beside the question it is about.
      const left = notSuggested.get(q.id);
      if (left !== undefined) lines.push(`| Controls not suggested | ${cell(left.map((id) => `${id} ${c.controls.get(id)?.name ?? '(not a control)'}`).join('; '))} |`);
      q.evidenceExamples.forEach((e, i) => lines.push(`| Evidence example ${i + 1} | ${cell(e)} |`));
      if (q.helpText !== null) lines.push(`| Help text | ${cell(q.helpText)} |`);
      if (q.example !== null) lines.push(`| Example | ${cell(q.example)} |`);
      lines.push('');
    }
    lines.push(`Batch \`${stage}\` sha256: \`${signOffHash(p)}\``);
    out[stage] = `${lines.join('\n')}\n`;
  }
  const h = signOffPayload(c, 'help-and-reason-codes') as Extract<SignOffPayload, { batch: 'help-and-reason-codes' }>;
  const lines = [`# The document help lines and reason codes of content ${version}`, '', '## Document help lines', '', '| Document | Help line |', '|---|---|'];
  for (const [doc, text] of Object.entries(h.documentHelp)) lines.push(`| ${doc} | ${cell(text)} |`);
  lines.push('', '## Reason codes', '', '| Code | Status | Label | Use it when | The reason must say |', '|---|---|---|---|---|');
  for (const r of h.reasonCodes) lines.push(`| \`${r.code}\` | ${r.status} | ${cell(r.label)} | ${cell(r.useWhen)} | ${cell(r.reasonMustSay)} |`);
  lines.push('', `Batch \`help-and-reason-codes\` sha256: \`${signOffHash(h)}\``);
  out['help-and-reason-codes'] = `${lines.join('\n')}\n`;
  if (signsOtherContent(version)) out['other-content'] = otherContentTable(c, version);
  return out;
}

/** Where a document field takes its text from, in words; every key of the source is said. */
function sourceWords(s: FieldSource): string {
  switch (s.kind) {
    case 'record': return `the answer to ${s.questionId} (${s.parts.join(', ')})`;
    case 'record_option': return `the option "${s.option}" of ${s.questionId}${s.status === true ? ', with the status of the answer' : ''}`;
    case 'record_part': return `the part "${s.part}" of the answer to ${s.questionId}`;
    case 'findings': return [`findings of ${s.stage} (${s.filter})`, ...(s.areas === undefined ? [] : [`areas ${s.areas.join(', ')}`]),
      ...(s.filter === 'counts' ? [] : [...(s.preface === undefined ? [] : [`before them "${s.preface}"`]), ...(s.noneText === undefined ? [] : [`with none "${s.noneText}"`])])].join('; ');
    case 'mitigations': return `actions of ${s.stage} (${s.filter})`;
    case 'accepted_risks': return `accepted risks of ${s.stage}`;
    case 'project': return `the project form (${s.field})`;
    case 'typed': return s.structured === undefined ? 'typed when the document is made' : `typed when the document is made (${s.structured})`;
    case 'meta': return `the record itself (${s.item})`;
    case 'mapping': return 'the table of which field answers which requirement';
  }
}

/** The other-content batch as a sheet: every value of its payload, then its SHA-256. */
function otherContentTable(c: LoadedContent, version: string): string {
  const p = signOffPayload(c, 'other-content') as Extract<SignOffPayload, { batch: 'other-content' }>;
  const lines = [`# The ninth group: everything else that a page or a rule reads, content ${version}`, '',
    'The names of the risk areas and the texts of their controls are signed with the risk mapping. No page shows the texts marked "not on a page".', ''];
  const table = (head: string[], rows: string[][]) => { lines.push(`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...rows.map((r) => `| ${r.map(cell).join(' | ')} |`), ''); };
  const none = '(none)';
  const applies = p.stageApplicability;
  lines.push('## The platform, the stages and the modules', '');
  table(['Text', 'Wording'], [
    ['Description of the platform (not on a page)', p.platform ?? none],
    ...p.stages.flatMap((s) => [[`Stage ${s.stage}: label (not on a page)`, s.label ?? none], [`Stage ${s.stage}: description (not on a page)`, s.description ?? none]]),
    ...p.modules.flatMap((m) => [[`Module ${m.id}: title`, m.title], [`Module ${m.id}: description (not on a page)`, m.description ?? none],
      [`Module ${m.id}: kinds of bias (not on a page)`, Array.isArray(m.momentsOfBias) ? m.momentsOfBias.join('; ') : none]]),
  ]);
  lines.push('## Which stages apply to a project', '', 'A project sees all three stages. A stage that does not apply yet says so. A project that has not said where it stands has all three.', '');
  if (applies === null) lines.push('Every stage applies to every project.', '');
  else table(['When the project says it is at', 'These apply'], Object.entries(applies).map(([at, stages]) => [at, stages.join(', ')]));
  lines.push(p.controlSuggestionsApproved ? 'Suggested controls are shown.' : 'Suggested controls are hidden.', '');
  lines.push('## What kind of question each one is', '',
    'The kind is a code. `likert-5` asks for one of four answers, `checklist` adds options to tick, and `gate` decides whether other questions are asked.', '');
  table(['Question', 'Module', 'Kind', 'Asked', 'Principle (not on a page)', 'Options'], p.questions.map((q) => [q.id, q.moduleId, q.type,
    q.condition === null ? 'always' : `unless ${q.condition.questionId} is answered No`, q.principle, q.options === null ? none : q.options.join('; ')]));
  lines.push('The questions are in the order in which the pages show them.', '', '## The order of the controls', '', `${p.controls.join(', ')}.`, '', '## The risk areas', '');
  for (const a of p.areas) {
    lines.push(`### ${a.id} ${c.areas.get(a.id)?.name ?? ''}`, '', `Stage: ${a.stage}. Principle: ${a.principle}.`, '');
    table(['Text', 'Wording'], [
      ['Description', a.description], ['Context (pages call it "Examples")', a.context ?? none], ['Introduced (not on a page)', a.introduced ?? none],
      ['Exposed (not on a page)', a.exposed ?? none], ['Mitigated (not on a page)', a.mitigated ?? none],
      ...a.references.flatMap((r, i) => [[`Reference ${i + 1}`, r.citation], [`Reference ${i + 1}: DOI`, r.doi ?? none], [`Reference ${i + 1}: link`, r.url ?? none],
        [`Reference ${i + 1}: why it is here`, r.relevance ?? none]]),
    ]);
  }
  if (p.fieldMaps !== undefined) {
    lines.push('## What each document prints', '', 'Each row is one field, in the order of the document. Several sources print one after the other.', '');
    for (const t of DOCUMENT_TYPES) {
      const m = p.fieldMaps[t];
      lines.push(`### ${DOCUMENT_TITLES[t]}`, '', `Stage of its own: ${m.homeStage}. Version of the template: ${m.templateVersion}.`, '');
      table(['Field', 'Section', 'Label', 'Text from', 'Words can be added'], m.fields.map((f) => [f.fieldId, f.section, f.label, f.sources.map(sourceWords).join('. '), f.typedAddition ? 'yes' : 'no']));
    }
  }
  return `${lines.join('\n')}\nBatch \`other-content\` sha256: \`${signOffHash(p)}\`\n`;
}

function loadBank(proposal: QuestionSetProposal, bankPath: string | undefined): CoverageBank {
  const bytes =
    bankPath === undefined
      ? execFileSync('git', ['show', `${proposal.base.commit}:${proposal.base.file}`], { maxBuffer: 16 * 1024 * 1024 })
      : readFileSync(bankPath);
  const sha = createHash('sha256').update(bytes).digest('hex');
  if (sha !== proposal.base.sha256) throw new Error(`bank sha256 ${sha} is not proposal base sha256 ${proposal.base.sha256}`);
  return JSON.parse(bytes.toString('utf8')) as CoverageBank;
}

if (isMainModule(import.meta.url)) {
  const [mode, proposalPath, outDir, ...rest] = process.argv.slice(2);
  if (mode === 'texts' && proposalPath !== undefined && outDir !== undefined && rest.length === 0) {
    const tables = renderTextTables(contentWithFieldMaps(proposalPath), proposalPath);
    mkdirSync(outDir, { recursive: true });
    for (const [name, text] of Object.entries(tables)) {
      const file = path.join(outDir, `${name}.md`);
      writeFileSync(file, text);
      process.stdout.write(`wrote ${file}\n`);
    }
    process.exit(0);
  }
  if (mode !== 'question-set' || proposalPath === undefined || outDir === undefined) {
    throw new Error('usage: render-tables.ts question-set <proposal> <out-dir> --version <semver> [--bank <f>] [--fieldmaps <dir>] [--areas <f>] | texts <version> <out-dir>');
  }
  const opts = new Map<string, string>();
  for (let n = 0; n < rest.length; n += 2) {
    if (!['--version', '--bank', '--fieldmaps', '--areas'].includes(rest[n])) throw new Error(`unknown argument ${rest[n]}`);
    if (opts.has(rest[n])) throw new Error(`${rest[n]} given twice`);
    if (rest[n + 1] === undefined) throw new Error(`${rest[n]} needs a value`);
    opts.set(rest[n], rest[n + 1]);
  }
  // The version decides what the hash covers, so it is named and checked before anything is read or written.
  const version = opts.get('--version');
  if (version === undefined) throw new Error('render-tables: --version is required: name the content version the proposal makes (as 5.2.1)');
  contentVersion(version);
  // Shape-checked before anything reads it: a malformed value is refused by name, never hashed.
  const proposal = parseProposal(JSON.parse(readFileSync(proposalPath, 'utf8')), 'render-tables');
  const bank = loadBank(proposal, opts.get('--bank'));
  const fieldmaps = opts.get('--fieldmaps');
  const areasPath = opts.get('--areas');
  const areas = areasPath === undefined ? undefined : (JSON.parse(readFileSync(areasPath, 'utf8')) as CoverageAreas);
  const tables = renderQuestionSetTables({
    bank,
    proposal,
    maps: fieldmaps === undefined ? undefined : readFieldMaps(fieldmaps),
    areas,
    version,
  });
  mkdirSync(outDir, { recursive: true });
  for (const stage of STAGES) {
    const file = path.join(outDir, `${stage}.md`);
    writeFileSync(file, tables[stage]);
    process.stdout.write(`wrote ${file}\n`);
  }
}
