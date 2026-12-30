import { isDeepStrictEqual } from 'node:util';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkAnswerParts } from '@/lib/content/answerParts';
import { loadContent } from '@/lib/content/loader';
import { loadFieldMapOf } from '@/lib/documents/fieldMaps';
import { DOCUMENT_TYPES, type DocumentType } from '@/types/record';
import { readContentIndex } from '@/lib/content/root';
import { SIGN_OFF_BATCHES, signOffHash, signOffPayload, type SignOffBatch } from '@/lib/content/signoffs';
import type { LoadedQuestion, PartId } from '@/types/content';

/** The six fixture versions whose questions have answer parts, as `derive-parts.mjs` describes them. */

const VERSIONS = ['0.0.4-fixture', '0.0.5-fixture', '0.0.6-fixture', '0.0.7-fixture', '0.0.8-fixture', '0.0.9-fixture'] as const;
const all = (v: string): LoadedQuestion[] => [...loadContent(v).questions.values()];
const q = (v: string, id: string): LoadedQuestion => loadContent(v).questions.get(id)!;
const asked = (v: string, id: string): PartId[] => (q(v, id).answerParts ?? []).map((p) => p.id);
const held = (v: string, id: string): PartId[] => (q(v, id).heldParts ?? []).map((p) => p.part);
const results = (v: string, id: string) => q(v, id).answerParts!.find((p) => p.id === 'result')!.choices!;

describe('the fixture versions with answer parts', () => {
  it('every listed version loads, and the first three have no parts at all', () => {
    expect(readContentIndex().versions).toEqual(['0.0.1-fixture', '0.0.2-fixture', '0.0.3-fixture', ...VERSIONS]);
    for (const v of readContentIndex().versions) {
      const n = all(v).filter((x) => x.kind !== undefined || x.answerParts !== undefined || x.heldParts !== undefined).length;
      expect([v, n > 0]).toEqual([v, (VERSIONS as readonly string[]).includes(v)]);
    }
  });
  it.each(VERSIONS)('%s passes the check of its parts, and each sign-off is of its present words', (v) => {
    const problems: string[] = [];
    for (const x of all(v)) checkAnswerParts(x, (p) => problems.push(p));
    expect(problems).toEqual([]);
    const { records } = JSON.parse(readFileSync(join('__tests__', 'fixtures', 'content', v, 'signoffs.json'), 'utf8')) as { records: Array<{ batch: SignOffBatch; sha256: string }> };
    expect(records.map((r) => r.batch)).toEqual([...SIGN_OFF_BATCHES, 'risk-mapping']);
    for (const r of records) expect([r.batch, r.sha256]).toEqual([r.batch, signOffHash(signOffPayload(loadContent(v), r.batch))]);
  });
  it('0.0.4 holds back every text part', () => {
    expect(all('0.0.4-fixture').flatMap((x) => x.answerParts ?? []).map((p) => p.type)).toEqual(['choice', 'choice']);
    expect([held('0.0.4-fixture', 'Q-IP-04'), held('0.0.4-fixture', 'Q-PO-01')]).toEqual([['missing', 'threshold', 'groups'], ['in_place']]);
  });
  it('0.0.5 has each kind, an examination with three parts, one with five, and twelve in pre-processing', () => {
    const v = '0.0.5-fixture';
    expect(new Set(all(v).flatMap((x) => x.kind ?? []))).toEqual(new Set(['examination', 'safeguard', 'record', 'duty']));
    expect(asked(v, 'Q-IP-04')).toEqual(['result', 'missing', 'threshold']);
    expect(asked(v, 'Q-PP-16')).toEqual(['result', 'missing', 'threshold', 'before', 'basis']);
    expect(results(v, 'Q-PP-16').map((c) => c.meaning)).toEqual(['none', 'fixed', 'concern', 'too_little']);
    expect(all(v).filter((x) => x.stage === 'pre-processing' && x.kind === 'examination')).toHaveLength(12);
  });
  it('0.0.6 changes what a later version may change', () => {
    const [was, is] = ['0.0.5-fixture', '0.0.6-fixture'];
    expect(asked(is, 'Q-IP-04')).toEqual([...asked(was, 'Q-IP-04'), 'basis']);
    const [before, after] = [results(was, 'Q-IP-04'), results(is, 'Q-IP-04')].map((cs) => ({ n: cs.length, concern: cs.find((c) => c.meaning === 'concern')! }));
    expect(after!.n).toBe(before!.n + 1);
    expect(after!.concern.code).toBe(before!.concern.code);
    expect(after!.concern.label).not.toBe(before!.concern.label);
    expect([asked(was, 'Q-PO-02'), asked(is, 'Q-PO-02'), held(is, 'Q-PO-02')]).toEqual([['in_place', 'basis'], ['basis'], ['in_place']]);
    expect([loadContent(was).questions.has('Q-IP-25'), loadContent(is).questions.has('Q-IP-25')]).toEqual([false, true]);
    expect(JSON.stringify(q(is, 'Q-IP-25'))).not.toContain('Q-IP-24');
  });
  it('0.0.4 has the frozen field maps as they are, and the later three change the model card alone, as derive-parts.mjs says', () => {
    const frozen = (t: DocumentType) => loadFieldMapOf(t, '0.0.3-fixture');
    for (const t of DOCUMENT_TYPES) expect(loadFieldMapOf(t, '0.0.4-fixture'), t).toEqual(frozen(t));
    for (const v of ['0.0.5-fixture', '0.0.6-fixture']) for (const t of ['data_card', 'mitigation_plan'] as const) expect(loadFieldMapOf(t, v), `${v} ${t}`).toEqual(frozen(t));
    const changed = loadFieldMapOf('model_card', '0.0.5-fixture').fields.filter((f) => !frozen('model_card').fields.some((x) => isDeepStrictEqual(x, f)));
    expect(changed.map((f) => f.fieldId)).toEqual(['MC-90', 'MC-12', 'MC-20']);
  });
  it('0.0.7 gives the concern another code and leaves out one question', () => {
    const codes = (v: string): string[] => results(v, 'Q-IP-04').map((c) => c.code);
    expect([codes('0.0.6-fixture'), codes('0.0.7-fixture')]).toEqual([['none', 'fixed', 'concern', 'too_little'], ['none', 'fixed', 'gap', 'too_little']]);
    expect([loadContent('0.0.6-fixture').questions.has('Q-IP-08'), loadContent('0.0.7-fixture').questions.has('Q-IP-08')]).toEqual([true, false]);
    // One that a document prints: a map read against the wrong version finds its question gone.
    expect(JSON.stringify(loadFieldMapOf('model_card', '0.0.7-fixture'))).not.toContain('Q-IP-08');
    expect(readFileSync('data/fieldmaps/model_card.json', 'utf8')).toContain('"questionId": "Q-IP-08"');
  });
});
