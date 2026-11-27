/**
 * Appends one owner sign-off record to `data/content/<version>/signoffs.json` (FR-CNT-02, SRS line 693; X2 in the
 * brief). A record is written only from the owner's answer as the controller relays it; the commit that adds it quotes
 * that answer and its time.
 *
 *   npx tsx scripts/content/sign-off.ts --version <semver> --batch <batch> --approver <text> --at <ISO instant with zone>
 *   npx tsx scripts/content/sign-off.ts --version <semver> --batch question-set:<stage> --from-proposal <proposal> --approver <text> --at <ISO>
 *
 * `--version` is required and has no default, so a run cannot sign the wrong bundle silently; it must be listed in
 * `data/content/index.json` versions. It reads and writes under the working directory (`<cwd>/data/content`), which is
 * how the tests run it on a copy. It refuses to run while the content test seam is open (`MAKRAI_TEST_SEAMS=1`,
 * lib/content/root.ts): the seam moves where content is read but not where the record is written, so a record could
 * be hashed from fixture content and land in a real `signoffs.json`.
 * The record's `sha256` and `items` are `signOffHash` and `signOffItems` of `signOffPayload(loadContent(version), batch)`
 * (lib/content/signoffs.ts, CNT), the same bytes the content check recomputes. With `--from-proposal`, the stage's
 * payload is first built from the proposal's approved stems in the bank's content order; any id or stem that differs
 * from the bank stops the command, and so does a hash that differs from CNT's. A record already present for the same
 * batch, approver, time and hash is not written twice.
 *
 * What a question-set record covers (D-426, owner 25 Nov 2026: "Close it in the redo"). The proposal cross-check covers ids,
 * stems and each question's `practiceSameAs`: the payload takes `practiceSameAs` from the proposal's action for the question
 * (none when the action carries none) and the command stops when the bank holds a different value, so the hash covers the
 * value the owner approved, not whatever the bank holds at signing time. The proposal file is shape-checked first
 * (`parseProposal`). The content check (`checkWordingFields`) holds the bank to the same proposal value.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { loadContent, questionsInStage } from '@/lib/content/loader';
import { readContentIndex } from '@/lib/content/root';
import { CONDITIONAL_SIGN_OFF_BATCHES, SIGN_OFF_BATCHES, signOffHash, signOffItems, signOffPayload, type SignOffBatch } from '@/lib/content/signoffs';
import { approvedPracticeSameAs, calendarTime, samePracticeSameAs } from '@/lib/content/validate';
import type { LoadedContent, SignOffRecord, SignOffsFile } from '@/types/content';
import { STAGES, type Stage } from '@/types/record';

import { isMainModule } from './cli';
import type { QuestionSetProposal } from './types';

const ZONED = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

export interface Signer { approver: string; at: string }

/**
 * The time must name a real calendar instant: `Date.parse` alone rolls 2026-02-31 over to 3 March, so a record could carry a
 * time the content check then refuses. A time with seconds is held to the content check's own rule (`calendarTime`).
 */
function checkSigner(s: Signer): void {
  if (s.approver.trim() === '') throw new Error('sign-off: the approver is empty');
  const withSeconds = s.at.replace(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})(?=Z|[+-])/, '$1:00');
  if (!ZONED.test(s.at) || Number.isNaN(calendarTime(withSeconds))) throw new Error(`sign-off: at ${JSON.stringify(s.at)} is not an ISO instant with a zone`);
}

/** A record for one of the seven batches, or for `risk-mapping`, from the loaded content. */
export function buildRecord(c: LoadedContent, batch: SignOffBatch, s: Signer): SignOffRecord {
  checkSigner(s);
  if (!SIGN_OFF_BATCHES.includes(batch) && !CONDITIONAL_SIGN_OFF_BATCHES.includes(batch)) throw new Error(`sign-off: unknown batch ${JSON.stringify(batch)}`);
  const payload = signOffPayload(c, batch);
  return { batch, approver: s.approver, at: s.at, sha256: signOffHash(payload), items: signOffItems(payload) };
}

const ACTIONS = ['keep', 'reword', 'merge', 'cut', 'replace'] as const;
const STATUSES = ['draft', 'checked', 'revised', 'approved'] as const;
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isText = (v: unknown): v is string => typeof v === 'string' && v !== '';

/**
 * The proposal file's JSON, checked for every field this script reads before it is trusted (D-426: the proposal is now the
 * only source of the signed `practiceSameAs`). A failure names the field, not a TypeError deep in the build.
 */
export function parseProposal(raw: unknown): QuestionSetProposal {
  const fail = (what: string): never => { throw new Error(`sign-off: proposal: ${what}`); };
  if (!isObject(raw)) return fail('not an object');
  if (!(STATUSES as readonly unknown[]).includes(raw.status)) fail(`status is not one of ${STATUSES.join(', ')}`);
  if (!Array.isArray(raw.actions)) fail('actions is not a list');
  if (!Array.isArray(raw.newQuestions)) fail('newQuestions is not a list');
  (raw.actions as unknown[]).forEach((a, i) => {
    if (!isObject(a) || !(ACTIONS as readonly unknown[]).includes(a.action) || !isText(a.id)) fail(`actions[${i}] is not a keep, reword, merge, cut or replace action with an id`);
    const act = a as Record<string, unknown>;
    const at = `actions[${i}] (${String(act.id)})`;
    if (typeof act.originalText !== 'string') fail(`${at}: originalText is not text`);
    const extra = act.action === 'reword' ? 'text' : act.action === 'merge' ? 'into' : act.action === 'replace' ? 'newId' : null;
    if (extra !== null && !isText(act[extra])) fail(`${at}: a ${String(act.action)} action needs ${extra}`);
    if ('practiceSameAs' in act) {
      if (act.action === 'merge' || act.action === 'cut') fail(`${at}: a ${act.action} action carries no practiceSameAs`);
      if (!Array.isArray(act.practiceSameAs) || !act.practiceSameAs.every(isText)) fail(`${at}: practiceSameAs is not a list of content versions`);
    }
  });
  (raw.newQuestions as unknown[]).forEach((n, i) => {
    if (!isObject(n) || !isText(n.id)) fail(`newQuestions[${i}] is not a question with an id`);
    if (!isText((n as Record<string, unknown>).text)) fail(`newQuestions[${i}] (${String((n as Record<string, unknown>).id)}): text is not text`);
  });
  return raw as unknown as QuestionSetProposal;
}

/** The stems the proposal approves, by id: kept stems, reworded stems and new questions' stems. */
function approvedStems(p: QuestionSetProposal): Map<string, string> {
  const newById = new Map(p.newQuestions.map((n) => [n.id, n.text]));
  const out = new Map<string, string>();
  for (const a of p.actions) {
    if (a.action === 'keep') out.set(a.id, a.originalText);
    else if (a.action === 'reword') out.set(a.id, a.text);
    else if (a.action === 'replace') {
      const t = newById.get(a.newId);
      if (t === undefined) throw new Error(`sign-off: ${a.newId} has no newQuestions entry`);
      out.set(a.newId, t);
    }
  }
  return out;
}

/**
 * The `question-set:<stage>` record from the approved proposal: the stage's ids in the bank's content order, each with
 * the stem and the `practiceSameAs` the proposal approves (D-426: an action without the field approves none); refused when
 * the bank's stem or `practiceSameAs` differs, and unless that payload equals CNT's payload over the bank, byte for byte.
 */
export function buildQuestionSetRecord(c: LoadedContent, proposal: QuestionSetProposal, stage: Stage, s: Signer): SignOffRecord {
  if (proposal.status !== 'approved') throw new Error(`sign-off: the proposal's status is ${proposal.status}, not approved`);
  if (!STAGES.includes(stage)) throw new Error(`sign-off: unknown stage ${JSON.stringify(stage)}`);
  const stems = approvedStems(proposal);
  const sameAs = approvedPracticeSameAs(proposal.actions) ?? new Map<string, readonly string[]>();
  const inBank = questionsInStage(c, stage);
  const questions = inBank.map((q) => {
    const stem = stems.get(q.id);
    if (stem === undefined) throw new Error(`sign-off: ${q.id} is in the bank, but the proposal approves no stem for it`);
    if (stem !== q.text) throw new Error(`sign-off: ${q.id}'s stem in the bank is not the stem the proposal approves`);
    const approved = sameAs.get(q.id);
    if (!samePracticeSameAs(q.practiceSameAs, approved)) {
      throw new Error(`sign-off: ${q.id}'s practiceSameAs in the bank is not the one the proposal approves (bank ${JSON.stringify(q.practiceSameAs ?? null)}, proposal ${JSON.stringify(approved ?? null)})`);
    }
    // As CNT's payload: the key is present only when the question has a value, so 5.0.0 and 5.1.0 hash as before.
    return { id: q.id, text: stem, ...(approved !== undefined && { practiceSameAs: [...approved] }) };
  });
  const prefix = { 'pre-processing': 'Q-PP-', 'in-processing': 'Q-IP-', 'post-processing': 'Q-PO-' }[stage];
  const banked = new Set(inBank.map((q) => q.id));
  const missing = [...stems.keys()].filter((id) => id.startsWith(prefix) && !banked.has(id));
  if (missing.length > 0) throw new Error(`sign-off: the proposal approves ${missing.join(', ')} for ${stage}, but the bank lacks them`);
  const batch = `question-set:${stage}` as const;
  const fromProposal = signOffHash({ batch, questions });   // the contract's payload and hash (C4 SIM-2)
  const record = buildRecord(c, batch, s);
  if (record.sha256 !== fromProposal) throw new Error(`sign-off: the proposal's ${batch} payload hashes to ${fromProposal}, CNT's to ${record.sha256}; no record written`);
  return record;
}

/** `file`'s records with `r` appended, unless an identical record is already there. */
export function appendRecord(file: SignOffsFile, r: SignOffRecord): SignOffsFile {
  const same = (x: SignOffRecord) => x.batch === r.batch && x.approver === r.approver && x.at === r.at && x.sha256 === r.sha256;
  return file.records.some(same) ? file : { records: [...file.records, r] };
}

function main(argv: string[]): void {
  // Before anything is read: this script writes the owner's sign-off records.
  if (process.env.MAKRAI_TEST_SEAMS === '1') throw new Error('sign-off: refused while MAKRAI_TEST_SEAMS=1 (the content test seam is open); unset it and run again');
  const opts = new Map<string, string>();
  for (let i = 0; i < argv.length; i += 2) {
    const k = argv[i];
    const v = argv[i + 1];
    if (!['--version', '--batch', '--approver', '--at', '--from-proposal'].includes(k) || v === undefined || opts.has(k)) {
      throw new Error(`sign-off: bad argument ${JSON.stringify(k)}`);
    }
    opts.set(k, v);
  }
  const version = opts.get('--version');
  const batch = opts.get('--batch');
  const approver = opts.get('--approver') ?? 'Product owner, MAK-AI';
  const at = opts.get('--at');
  if (version === undefined || batch === undefined || at === undefined) {
    throw new Error('usage: sign-off.ts --version <semver> --batch <batch> --at <ISO> [--approver <text>] [--from-proposal <file>]');
  }
  // Named here, before loadContent, whose refusal is the bare code `unknown_content_version`; the path below is built
  // only from a version the index lists and the loader has accepted as a semver.
  if (!readContentIndex().versions.includes(version)) throw new Error(`sign-off: ${version} is not listed in data/content/index.json versions`);
  const c = loadContent(version);
  const signoffsFile = join('data', 'content', version, 'signoffs.json');
  const proposalFile = opts.get('--from-proposal');
  let record: SignOffRecord;
  if (proposalFile !== undefined) {
    if (!batch.startsWith('question-set:')) throw new Error('sign-off: --from-proposal signs a question-set:<stage> batch only');
    const proposal = parseProposal(JSON.parse(readFileSync(proposalFile, 'utf8')));
    record = buildQuestionSetRecord(c, proposal, batch.slice('question-set:'.length) as Stage, { approver, at });
  } else {
    record = buildRecord(c, batch as SignOffBatch, { approver, at });
  }
  const raw: unknown = JSON.parse(readFileSync(signoffsFile, 'utf8'));
  if (typeof raw !== 'object' || raw === null || !Array.isArray((raw as { records?: unknown }).records)) {
    throw new Error(`sign-off: ${signoffsFile}: records is not a list; no record written`);
  }
  const file = raw as SignOffsFile;
  const next = appendRecord(file, record);
  const line = `${record.batch} ${record.sha256} (${record.items.length} items)`;
  // The operator must be able to tell a write from a skipped duplicate (silent-failure review M-7).
  if (next === file) {
    console.log(`${line} already in ${signoffsFile}; nothing written`);
    return;
  }
  writeFileSync(signoffsFile, `${JSON.stringify(next, null, 2)}\n`);
  console.log(`${line} written to ${signoffsFile}`);
}

if (isMainModule(import.meta.url)) main(process.argv.slice(2));
