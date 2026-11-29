/**
 * Content 5.0.0 holds exactly the question set the owner approved (CW-00, SRS 10.1.0 step 4; R-61), and the three
 * question-set sign-off records cover it (FR-CNT-02).
 *
 * This file reads the real bundle (contract "Content bundle", the fixture rule: only CNT and C-TXT call loadContent on
 * it). The v0.5.0 input is `data/questionBank.json`, which the test first proves is the file the proposal revises
 * (`base.sha256`, the d13be0c bank).
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

import { loadContent, questionsInStage } from '@/lib/content/loader';
import { signOffHash, signOffItems, signOffPayload } from '@/lib/content/signoffs';
import { applyRevision } from '@/scripts/content/apply-revision';
import { buildQuestionSetRecord, buildRecord, parseProposal } from '@/scripts/content/sign-off';
import { questionSetBatchHash } from '@/scripts/content/render-tables';
import type { QuestionSetProposal } from '@/scripts/content/types';
import type { SignOffsFile } from '@/types/content';
import { STAGES, type Stage } from '@/types/record';

vi.unmock('@/lib/content/root');

const PROPOSAL_FILE = 'docs/content/question-set-5.0.0/proposal.json';
const BASE_FILE = 'data/questionBank.json';
const BANK_FILE = 'data/content/5.0.0/questionBank.json';
const SIGNOFFS_FILE = 'data/content/5.0.0/signoffs.json';

const proposal = JSON.parse(readFileSync(PROPOSAL_FILE, 'utf8')) as QuestionSetProposal;
const baseBytes = readFileSync(BASE_FILE);

type BankQuestion = { id: string; text: string; type: string; gaps: string[]; optionGapMap?: unknown; principle: string };
type Bank = { stages: Record<Stage, { modules: Array<{ id: string; questions: BankQuestion[] }> }> };
const base = JSON.parse(baseBytes.toString('utf8')) as Bank;

/** Every question of a bank file with its stage, module and index in that module, in content order. */
function placed(bank: Bank): Array<{ q: BankQuestion; stage: Stage; moduleId: string; index: number }> {
  return STAGES.flatMap((stage) =>
    bank.stages[stage].modules.flatMap((m) => m.questions.map((q, index) => ({ q, stage, moduleId: m.id, index }))),
  );
}

const removedIds = new Set(proposal.actions.filter((a) => a.action === 'cut' || a.action === 'merge').map((a) => a.id));

describe('content 5.0.0 and the approved question set', () => {
  it('reads the approved proposal of the v0.5.0 bank it names', () => {
    expect(proposal.status).toBe('approved');
    expect(createHash('sha256').update(baseBytes).digest('hex')).toBe(proposal.base.sha256);
  });

  it('R-61 FR-CNT-01: 5.0.0 holds exactly the approved revision', () => {
    const c = loadContent('5.0.0');
    const survivors = new Map(proposal.survivors.map((s) => [s.id, s]));
    const newById = new Map(proposal.newQuestions.map((n) => [n.id, n]));
    const allowed = new Set<string>();
    for (const a of proposal.actions) {
      if (a.action === 'keep') {
        expect(c.questions.get(a.id)?.text, a.id).toBe(a.originalText);
        allowed.add(a.id);
      } else if (a.action === 'reword') {
        expect(c.questions.get(a.id)?.text, a.id).toBe(a.text);
        allowed.add(a.id);
      } else if (a.action === 'cut' || a.action === 'merge') {
        expect(c.questions.has(a.id), `${a.id} is ${a.action}`).toBe(false);
      } else if (a.action === 'replace') {
        expect(c.questions.has(a.id), `${a.id} is replaced`).toBe(false);
        const n = newById.get(a.newId);
        const q = c.questions.get(a.newId);
        expect(n, a.newId).toBeDefined();
        expect(q, a.newId).toBeDefined();
        expect({ text: q?.text, stage: q?.stage, moduleId: q?.moduleId, type: q?.type, principle: q?.principle, gaps: [...(q?.gaps ?? [])] })
          .toEqual({ text: n?.text, stage: n?.stage, moduleId: n?.moduleId, type: n?.type, principle: n?.principle, gaps: n?.gaps });
        expect(q?.optionGapMap).toEqual(n?.optionGapMap);
        allowed.add(a.newId);
      }
      if (a.action === 'merge') {
        const s = survivors.get(a.into);
        const q = c.questions.get(a.into);
        expect(s, `survivors entry of ${a.into}`).toBeDefined();
        expect([...(q?.gaps ?? [])], a.into).toEqual(s?.gaps);
        expect(q?.optionGapMap, a.into).toEqual(s?.optionGapMap);
      }
    }
    expect([...c.questions.keys()].filter((id) => !allowed.has(id))).toEqual([]);
    expect(c.questions.size).toBe(allowed.size);
  });

  it('R-61: no 5.0.0 id is a cut id', () => {
    const c = loadContent('5.0.0');
    const cut = proposal.actions.filter((a) => a.action === 'cut').map((a) => a.id);
    expect(cut.filter((id) => c.questions.has(id))).toEqual([]);
    const replaced = proposal.actions.filter((a) => a.action === 'replace').map((a) => a.id);
    expect(replaced.filter((id) => c.questions.has(id))).toEqual([]);
  });

  it("R-61 CW-00: a replacement takes the replaced question's position, so the stage order is the old order with one id swapped", () => {
    const bank = JSON.parse(readFileSync(BANK_FILE, 'utf8')) as Bank;
    const now = placed(bank);
    const old = placed(base);
    for (const a of proposal.actions) {
      if (a.action !== 'replace') continue;
      const was = old.find((p) => p.q.id === a.id);
      const is = now.find((p) => p.q.id === a.newId);
      // Its index in the module of the revised bank counts the questions before it that the revision kept.
      const keptBefore = old.filter((p) => p.stage === was?.stage && p.moduleId === was?.moduleId && p.index < (was?.index ?? 0) && !removedIds.has(p.q.id)).length;
      expect({ stage: is?.stage, moduleId: is?.moduleId, index: is?.index }, a.newId).toEqual({ stage: was?.stage, moduleId: was?.moduleId, index: keptBefore });
    }
    const backToOld = new Map(proposal.actions.flatMap((a) => (a.action === 'replace' ? [[a.newId, a.id] as const] : [])));
    const c = loadContent('5.0.0');
    for (const stage of STAGES) {
      const revised = questionsInStage(c, stage).map((q) => backToOld.get(q.id) ?? q.id);
      const expected = old.filter((p) => p.stage === stage && !removedIds.has(p.q.id)).map((p) => p.q.id);
      expect(revised, stage).toEqual(expected);
    }
  });

  it("R-61 FR-CNT-02: each question-set record's sha256 equals signOffHash(signOffPayload(loadContent('5.0.0'), batch))", () => {
    const c = loadContent('5.0.0');
    const records = (JSON.parse(readFileSync(SIGNOFFS_FILE, 'utf8')) as SignOffsFile).records.filter((r) => r.batch.startsWith('question-set:'));
    expect(records.map((r) => r.batch).sort()).toEqual(STAGES.map((s) => `question-set:${s}`).sort());
    for (const r of records) {
      const payload = signOffPayload(c, r.batch as `question-set:${Stage}`);
      expect(r.sha256, r.batch).toBe(signOffHash(payload));
      expect(r.items, r.batch).toEqual(signOffItems(payload));
      expect(r.items, r.batch).toEqual(questionsInStage(c, r.batch.slice('question-set:'.length) as Stage).map((q) => q.id));
      expect(r.approver.trim(), r.batch).not.toBe('');
      expect(Number.isNaN(Date.parse(r.at)), r.batch).toBe(false);
    }
  });
});

describe('apply-revision and sign-off, on copies', () => {
  it('apply-revision is idempotent: applying the proposal to the applied bank changes nothing', () => {
    const bank = JSON.parse(readFileSync(BANK_FILE, 'utf8')) as Bank;
    expect(applyRevision(bank, proposal)).toEqual(bank);
  });

  it('M-9: a question apply-revision adds carries no empty reasonPrompt, which a labelled version refuses', () => {
    const applied = applyRevision(base, proposal);
    const [n] = proposal.newQuestions;
    const q = placed(applied).find((x) => x.q.id === n.id)!.q as BankQuestion & Record<string, unknown>;
    expect(q.text).toBe(n.text);
    expect('reasonPrompt' in q).toBe(false);
  });

  it('apply-revision stops when a new question names another stage or module than the question it replaces', () => {
    const fresh = JSON.parse(baseBytes.toString('utf8')) as Bank;
    const moved = structuredClone(proposal);
    moved.newQuestions[0] = { ...moved.newQuestions[0], moduleId: 'pre-data' };
    expect(() => applyRevision(fresh, moved)).toThrow(/Q-PP-24.*Q-PP-06|Q-PP-06.*Q-PP-24/);
  });

  it('sign-off --from-proposal refuses a proposal whose approved stems differ from the bank', () => {
    const c = loadContent('5.0.0');
    const changed = structuredClone(proposal);
    const keep = changed.actions.find((a) => a.action === 'keep' && a.id.startsWith('Q-IP-'));
    if (keep === undefined || keep.action !== 'keep') throw new Error('no kept in-processing question');
    keep.originalText = `${keep.originalText} (changed)`;
    expect(() => buildQuestionSetRecord(c, changed, 'in-processing', { approver: 'Product owner, MAK-AI', at: '2026-11-05T09:25:00Z' })).toThrow(/stem/);
  });

  it('sign-off --from-proposal builds the record CNT checks, and refuses an empty approver or a time without a zone', () => {
    const c = loadContent('5.0.0');
    const r = buildQuestionSetRecord(c, proposal, 'post-processing', { approver: 'Product owner, MAK-AI', at: '2026-11-05T09:25:00Z' });
    const payload = signOffPayload(c, 'question-set:post-processing');
    expect(r).toEqual({ batch: 'question-set:post-processing', approver: 'Product owner, MAK-AI', at: '2026-11-05T09:25:00Z', sha256: signOffHash(payload), items: signOffItems(payload) });
    expect(() => buildQuestionSetRecord(c, proposal, 'post-processing', { approver: ' ', at: '2026-11-05T09:25:00Z' })).toThrow(/approver/);
    expect(() => buildQuestionSetRecord(c, proposal, 'post-processing', { approver: 'x', at: '2026-11-05T09:25:00' })).toThrow(/zone/);
  });

  /**
   * 5.0.0's questions as a version from 5.2.1 on (ruling P90: from 5.2.1 the approved proposal carries `practiceSameAs`), its bank
   * giving `ids` the value `bankValue`, and the proposal giving the actions of `ids` the value `sameAs` (none when undefined). A
   * `replace` is found by its `newId`. `alsoOn` gives one more action a value, so the proposal carries the field.
   */
  const asLater = (ids: readonly string[], bankValue: string[] | undefined, sameAs: unknown, alsoOn?: string) => {
    const c0 = loadContent('5.0.0');
    const questions = new Map(c0.questions);
    for (const id of ids) {
      const q = c0.questions.get(id)!;
      questions.set(id, bankValue === undefined ? q : { ...q, practiceSameAs: bankValue });
    }
    const p = structuredClone(proposal);
    const give = (id: string, v: unknown) => {
      const a = p.actions.find((x) => x.id === id || (x.action === 'replace' && x.newId === id));
      if (a === undefined) throw new Error(`no action for ${id}`);
      Object.assign(a, { practiceSameAs: v });
    };
    if (sameAs !== undefined) for (const id of ids) give(id, sameAs);
    if (alsoOn !== undefined) {
      give(alsoOn, ['5.0.0']);
      questions.set(alsoOn, { ...c0.questions.get(alsoOn)!, practiceSameAs: ['5.0.0'] });
    }
    return { c: { ...c0, semver: '5.2.1', questions }, p };
  };
  const signer = { approver: 'Product owner, MAK-AI', at: '2026-11-05T09:25:00Z' };
  const PO = 'Q-PO-01';

  it('D-426: sign-off --from-proposal signs practiceSameAs from the proposal when the bank holds the same value, with CNT\'s hash', () => {
    const { c, p } = asLater([PO], ['5.0.0'], ['5.0.0']);
    const payload = signOffPayload(c, 'question-set:post-processing');
    expect(payload.batch === 'question-set:post-processing' && payload.questions[0].practiceSameAs).toEqual(['5.0.0']);
    expect(buildQuestionSetRecord(c, p, 'post-processing', signer).sha256).toBe(signOffHash(payload));
  });

  it('D-426: sign-off --from-proposal refuses a bank practiceSameAs that differs from the proposal\'s', () => {
    const { c, p } = asLater([PO], ['5.0.0'], []);
    expect(() => buildQuestionSetRecord(c, p, 'post-processing', signer)).toThrow(new RegExp(`${PO}'s practiceSameAs in the bank is not the one the proposal approves`));
  });

  it('D-426: sign-off --from-proposal refuses a bank practiceSameAs when the proposal carries none for the question', () => {
    const { c, p } = asLater([PO], ['5.0.0'], undefined, 'Q-PO-02');
    expect(() => buildQuestionSetRecord(c, p, 'post-processing', signer)).toThrow(new RegExp(`${PO}'s practiceSameAs in the bank is not the one the proposal approves`));
  });

  it('P90: from 5.2.1, a proposal that carries no practiceSameAs at all is refused by name', () => {
    const { c, p } = asLater([PO], ['5.0.0'], undefined);
    expect(() => buildQuestionSetRecord(c, p, 'post-processing', signer)).toThrow(/the proposal carries no practiceSameAs; from 5\.2\.1 it gives each question's/);
  });

  it('P90: a replace action\'s practiceSameAs is the new question\'s (its newId), signed and refused as the others', () => {
    const ok = asLater(['Q-PP-24'], ['5.1.0'], ['5.1.0']);
    expect(signOffPayload(ok.c, 'question-set:pre-processing').batch).toBe('question-set:pre-processing');
    expect(buildQuestionSetRecord(ok.c, ok.p, 'pre-processing', signer).sha256).toBe(signOffHash(signOffPayload(ok.c, 'question-set:pre-processing')));
    const differs = asLater(['Q-PP-24'], ['5.1.0'], ['5.0.0']);
    expect(() => buildQuestionSetRecord(differs.c, differs.p, 'pre-processing', signer)).toThrow(/Q-PP-24's practiceSameAs in the bank is not the one the proposal approves/);
  });

  it('P90: a question-set batch is signed only from the approved proposal: the plain path refuses it and names --from-proposal', () => {
    // The type already refuses it (Exclude<SignOffBatch, QuestionSetBatch>); the cast reaches the runtime refusal main relies on.
    expect(() => buildRecord(loadContent('5.0.0'), 'question-set:pre-processing' as never, signer)).toThrow(/a question-set batch is signed from the approved proposal; add --from-proposal <file>/);
  });

  it('P90: 5.0.0, 5.1.0 and 5.2.0 re-sign from their own approved proposals to the hashes their records hold', () => {
    for (const v of ['5.0.0', '5.1.0', '5.2.0']) {
      const c = loadContent(v);
      const own = parseProposal(JSON.parse(readFileSync(`docs/content/question-set-${v}/proposal.json`, 'utf8')));
      const records = (JSON.parse(readFileSync(`data/content/${v}/signoffs.json`, 'utf8')) as SignOffsFile).records;
      for (const stage of STAGES) {
        const latest = records.filter((r) => r.batch === `question-set:${stage}`).sort((a, b) => Date.parse(a.at) - Date.parse(b.at)).at(-1);
        expect(buildQuestionSetRecord(c, own, stage, signer).sha256, `${v} ${stage}`).toBe(latest?.sha256);
      }
    }
  });

  /**
   * 5.1.0's approved proposal and content as a 5.2.1 would carry them (5.0.0's proposal has no reword): Q-PP-01 is reworded,
   * Q-PP-02 kept and Q-PP-24 replaces Q-PP-06, each with a `practiceSameAs`; Q-IP-02 and Q-PO-02 carry one too, so every
   * stage's payload holds the field.
   */
  function as521() {
    const c0 = loadContent('5.1.0');
    const p = parseProposal(JSON.parse(readFileSync('docs/content/question-set-5.1.0/proposal.json', 'utf8')));
    const values: Record<string, string[]> = { 'Q-PP-01': ['5.1.0'], 'Q-PP-02': ['5.0.0', '5.1.0'], 'Q-PP-24': [], 'Q-IP-02': ['5.1.0'], 'Q-PO-02': ['5.0.0'] };
    for (const a of p.actions) {
      const id = a.action === 'replace' ? a.newId : a.id;
      if (id in values && a.action !== 'merge' && a.action !== 'cut') Object.assign(a, { practiceSameAs: values[id] });
    }
    const questions = new Map(c0.questions);
    for (const [id, v] of Object.entries(values)) questions.set(id, { ...c0.questions.get(id)!, practiceSameAs: v });
    return { p, c: { ...c0, semver: '5.2.1', questions } };
  }

  it('P90: the hash the question-set tables print is the hash sign-off signs, practiceSameAs on a keep, a reword and a replace', () => {
    const baseBank = JSON.parse(baseBytes.toString('utf8')) as Parameters<typeof questionSetBatchHash>[0];
    const { p, c } = as521();
    expect(p.actions.find((a) => a.id === 'Q-PP-01')?.action).toBe('reword');
    for (const stage of STAGES) {
      expect(questionSetBatchHash(baseBank, p, stage, '5.2.1'), stage).toBe(buildQuestionSetRecord(c, p, stage, signer).sha256);
    }
  });

  it('N-1: the hash render-tables prints for a 5.2.1 proposal equals the signed hash only when --version names 5.2.1', () => {
    const { p, c } = as521();
    const dir = mkdtempSync(join(tmpdir(), 'render-tables-521-'));
    try {
      writeFileSync(join(dir, 'proposal.json'), JSON.stringify(p));
      const printed = (version: string): Record<Stage, string> => {
        const out = join(dir, version);
        const r = spawnSync(join('node_modules', '.bin', 'tsx'), [join('scripts', 'content', 'render-tables.ts'), 'question-set', join(dir, 'proposal.json'), out,
          '--bank', BASE_FILE, '--version', version], { encoding: 'utf8' });
        expect(r.status, r.stderr).toBe(0);
        const hashOf = (stage: Stage) => /`([0-9a-f]{64})`$/.exec(readFileSync(join(out, `${stage}.md`), 'utf8').trimEnd())?.[1] as string;
        return Object.fromEntries(STAGES.map((s) => [s, hashOf(s)])) as Record<Stage, string>;
      };
      const right = printed('5.2.1');
      const wrong = printed('5.2.0');
      for (const stage of STAGES) {
        const signed = buildQuestionSetRecord(c, p, stage, signer).sha256;
        expect(right[stage], stage).toBe(signed);
        expect(wrong[stage], stage).not.toBe(signed);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('sign-off --from-proposal still refuses a stem mismatch when practiceSameAs matches', () => {
    const { c, p } = asLater([PO], ['5.0.0'], ['5.0.0']);
    const keep = p.actions.find((a) => a.action === 'keep' && a.id.startsWith('Q-PO-'));
    if (keep === undefined || keep.action !== 'keep') throw new Error('no kept post-processing question');
    keep.originalText = `${keep.originalText} (changed)`;
    expect(() => buildQuestionSetRecord(c, p, 'post-processing', signer)).toThrow(/stem/);
  });

  it('D-426: the proposal file is shape-checked before it is used, and the failing field is named', () => {
    const ok = JSON.parse(readFileSync(PROPOSAL_FILE, 'utf8'));
    expect(parseProposal(ok).status).toBe('approved');
    expect(() => parseProposal([])).toThrow(/proposal: not an object/);
    expect(() => parseProposal({ ...ok, actions: undefined })).toThrow(/proposal: actions is not a list/);
    expect(() => parseProposal({ ...ok, newQuestions: 'x' })).toThrow(/proposal: newQuestions is not a list/);
    const reword = { ...ok, actions: [{ action: 'reword', id: 'Q-PP-01', originalText: 'a', reason: 'r' }] };
    expect(() => parseProposal(reword)).toThrow(/proposal: actions\[0\] \(Q-PP-01\): a reword action needs text/);
    const keep = { ...ok, actions: [{ action: 'keep', id: 'Q-PP-01', reason: 'r' }] };
    expect(() => parseProposal(keep)).toThrow(/proposal: actions\[0\] \(Q-PP-01\): originalText is not text/);
    const sameAs = { ...ok, actions: [{ action: 'keep', id: 'Q-PP-01', originalText: 'a', reason: 'r', practiceSameAs: '5.1.0' }] };
    expect(() => parseProposal(sameAs)).toThrow(/proposal: actions\[0\] \(Q-PP-01\): practiceSameAs is not a list of content versions/);
    const onCut = { ...ok, actions: [{ action: 'cut', id: 'Q-PP-01', originalText: 'a', reason: 'r', practiceSameAs: [] }] };
    expect(() => parseProposal(onCut)).toThrow(/proposal: actions\[0\] \(Q-PP-01\): a cut action carries no practiceSameAs/);
    expect(() => parseProposal({ ...ok, newQuestions: [{ id: 'Q-PP-99' }] })).toThrow(/proposal: newQuestions\[0\] \(Q-PP-99\): text is not text/);
  });
});
