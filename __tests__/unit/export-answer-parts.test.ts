import { describe, expect, it } from 'vitest';
import { exportAnswerParts } from '@/lib/export/answerParts';
import type { ContentQuestion } from '@/types/content';
import type { PartCodes } from '@/types/record';

/** The parts of one decision version in a download: a code with its label, an empty part null, a part nobody was asked absent. */
const c = (code: string, meaning?: 'none' | 'concern' | 'too_little') => ({ code, label: `Label ${code}`, sentence: 's', ...(meaning && { meaning }) });
const q: Pick<ContentQuestion, 'answerParts'> = { answerParts: [
  { id: 'result', type: 'choice', label: 'l', readingLabel: 'r', choices: [c('none', 'none'), c('concern', 'concern'), c('too_little', 'too_little')] },
  { id: 'missing', type: 'text', label: 'l', readingLabel: 'r', showsAfter: { part: 'result', meaning: 'too_little' } },
  { id: 'threshold', type: 'text', label: 'l', readingLabel: 'r' },
] };
const row = (partCodes: PartCodes | null, partTexts: string | null = null, status = 'done') => ({ id: 'v1', status, partCodes, partTexts });

describe('exportAnswerParts', () => {
  it('a code comes with its label, and what was missing is absent when it was not asked', () => {
    expect(exportAnswerParts(row({ result: 'concern' }, '{"threshold":"5 points"}'), q)).toEqual({ result: { code: 'concern', label: 'Label concern' }, threshold: '5 points' });
  });
  it('a part that was asked and left empty is null', () => {
    expect(exportAnswerParts(row({}), q)).toEqual({ result: null, threshold: null });
    expect(exportAnswerParts(row({ result: 'too_little' }), q)).toEqual({ result: { code: 'too_little', label: 'Label too_little' }, missing: null, threshold: null });
  });
  it.each<[string, string | null, Pick<ContentQuestion, 'answerParts'> | undefined]>([
    ['"Not yet"', 'not_yet', q], ['a withdrawal', 'withdrawn', q], ['the gate', null, q], ['a question that asks for none', 'done', {}], ['a question its version lacks, withdrawn', 'withdrawn', undefined],
  ])('%s has no parts', (_what, status, question) => { expect(exportAnswerParts({ ...row(null), status }, question)).toBeNull(); });
  it.each<[string, Parameters<typeof exportAnswerParts>[0], typeof q]>([
    ['a code its version does not list', row({ result: 'gap' }), q],
    ['a code of a part its version does not ask for', row({ basis: 'record' }), q],
    ['a text of a part that was not asked', row({ result: 'concern' }, '{"missing":"x"}'), q],
    ['parts under "Not yet"', row({ result: 'concern' }, null, 'not_yet'), q],
    ['no set at all where its question asked for parts', row(null), q],
  ])('%s is a fault, named with the version and never left out', (_what, r, question) => { expect(() => exportAnswerParts(r, question)).toThrow(/^export: decision version v1/); });
});
