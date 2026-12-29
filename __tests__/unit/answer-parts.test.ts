import { describe, expect, it } from 'vitest';
import { loadContent } from '@/lib/content/loader';
import { parseParts, partsFor, storedParts, type ParsedParts } from '@/lib/decision/parts';
import { partTextsJson } from '@/lib/decision/partTexts';
import { parseSaveDecisionRequest } from '@/lib/decision/parse';
import { ValidationFailed } from '@/lib/http/errors';
import type { LoadedQuestion } from '@/types/content';
import type { DecisionStatus } from '@/types/record';

/** Which parts an answer can have, what a request may carry and what is refused by name. The words are the fixture's. */

const q = (id: string, v = '0.0.5-fixture'): LoadedQuestion => loadContent(v).questions.get(id)!;
const EXAM = q('Q-IP-04');
const ids = (question: LoadedQuestion, status: DecisionStatus | null, result?: string) =>
  partsFor(question, status, result === undefined ? {} : { result }).map((p) => p.id);
const parse = (raw: unknown, question = EXAM, status: DecisionStatus | null = 'done'): ParsedParts => parseParts(raw as never, question, status);
const fields = (r: ParsedParts) => ('errors' in r ? r.errors : r);

describe('FR-DEC-01: the parts an answer can have', () => {
  it('follow "Yes" and "Partly" only, and "what was missing" follows a result that means too little', () => {
    expect(ids(EXAM, 'done')).toEqual(['result', 'threshold']);
    expect(ids(EXAM, 'partly', 'concern')).toEqual(['result', 'threshold']);
    expect(ids(EXAM, 'done', 'too_little')).toEqual(['result', 'missing', 'threshold']);
    for (const s of ['not_yet', 'not_applicable', null] as const) expect(ids(EXAM, s, 'too_little')).toEqual([]);
    expect(ids(q('Q-PP-01'), 'done')).toEqual([]);
  });
  it('the meaning of the result decides, not its code', () => {
    const later = q('Q-IP-04', '0.0.7-fixture');
    expect(ids(later, 'done', 'gap')).not.toContain('missing');
    expect(ids(later, 'done', 'too_little')).toContain('missing');
  });
});

describe('FR-DEC-01: the parts of a request', () => {
  it('are kept as given, texts trimmed and in NFC; a blank text is not a part', () => {
    expect(parse({ codes: { result: 'too_little' }, texts: { missing: '  Ony 3 cafe\u0301s\n', threshold: ' \n ' } }))
      .toEqual({ parts: { codes: { result: 'too_little' }, texts: { missing: 'Ony 3 caf\u00e9s' } } });
  });
  it('an empty set under an answer that has parts is a set, and no part is filled in', () => {
    expect(parse({ codes: {}, texts: {} })).toEqual({ parts: { codes: {}, texts: {} } });
  });
  it('an empty set, or none, is nothing where the answer has no parts', () => {
    for (const raw of [undefined, { codes: {}, texts: {} }]) {
      expect(parse(raw, EXAM, 'not_yet')).toEqual({ parts: null });
      expect(parse(raw, q('Q-PP-01'), 'done')).toEqual({ parts: null });
      expect(parse(raw, EXAM, null)).toEqual({ parts: null });
    }
  });
  it('a request without the set is told apart where the answer has parts', () => {
    expect(parse(undefined)).toEqual({ absent: true });
  });
  it.each<[string, unknown, string, RegExp]>([
    ['an unknown part', { codes: { severity: 'high' }, texts: {} }, 'parts.severity', /severity/],
    ['a part of another question', { codes: { basis: 'record' }, texts: {} }, 'parts.basis', /basis/],
    ['a text sent as a choice', { codes: { threshold: 'x' }, texts: {} }, 'parts.threshold', /threshold/],
    ['a choice sent as a text', { codes: {}, texts: { result: 'concern' } }, 'parts.result', /result/],
    ['an unknown code', { codes: { result: 'fine' }, texts: {} }, 'parts.result', /What did the comparison show\?/],
    ['a code of another question', { codes: { result: 'fixed' }, texts: {} }, 'parts.result', /What did the comparison show\?/],
    ['what was missing, without that result', { codes: { result: 'concern' }, texts: { missing: 'only 3' } }, 'parts.missing', /What was missing for a firm answer\?/],
    ['4,001 characters', { codes: {}, texts: { threshold: 'é'.repeat(4001) } }, 'parts.threshold', /4,001 characters\. The limit is 4,000\./],
    ['4,000 characters and a line break, as the reason counts them', { codes: {}, texts: { threshold: `${'a'.repeat(4000)}\n` } }, 'parts.threshold', /4,001 characters\. The limit is 4,000\./],
    ['a character that cannot be stored', { codes: {}, texts: { threshold: 'a\u0000b' } }, 'parts.threshold', /cannot be stored/],
    ['half an emoji', { codes: {}, texts: { threshold: 'a\ud83d' } }, 'parts.threshold', /cannot be stored/],
  ])('%s is refused by name', (_what, raw, field, message) => {
    const r = parse(raw);
    expect(fields(r)).toEqual([{ field, message: expect.stringMatching(message) }]);
  });
  it.each(['a'.repeat(4000), 'é'.repeat(4000), '😀'.repeat(4000), 'a\n'.repeat(1999) + 'ab'])('4,000 characters pass whole (%#)', (t) => {
    expect(parse({ codes: {}, texts: { threshold: t } })).toEqual({ parts: { codes: {}, texts: { threshold: t } } });
  });
  it('a filled part under an answer that has none is refused by name', () => {
    for (const s of ['not_yet', 'not_applicable'] as const) expect(fields(parse({ codes: { result: 'concern' }, texts: {} }, EXAM, s))).toMatchObject([{ field: 'parts.result' }]);
    expect(fields(parse({ codes: {}, texts: { threshold: 'x' } }, q('Q-PP-01')))).toMatchObject([{ field: 'parts.threshold' }]);
  });
  it('no refusal repeats what was typed', () => {
    expect(JSON.stringify(parse({ codes: { result: 'SECRET' }, texts: { nope: 'SECRET', threshold: 'SECRET\u0000' } }))).not.toContain('SECRET');
  });
  it('a name every object has is no part', () => {
    for (const k of ['constructor', '__proto__', 'toString']) {
      expect(fields(parse({ codes: JSON.parse(`{"${k}":"x"}`), texts: {} })), k).toMatchObject([{ field: `parts.${k}` }]);
    }
  });
});

describe('FR-DEC-09: the shape of the parts in a request body', () => {
  const BODY = { requestId: '6f1d3c1e-6e1b-4a0e-9b0b-0a5a4c1d2e3f', stage: 'in-processing', questionId: 'Q-IP-04', baseVersionNumber: null, status: 'done', scopeAnswer: null,
    optionsInPlace: [], reasonCode: null, reason: '', decidedBy: { kind: 'member', userId: 'u' }, declaredDate: '2026', evidenceIds: [], contentSemver: '0.0.5-fixture' };
  it('leaves the key out when it was not sent, so the digest of such a request does not move', () => {
    expect(parseSaveDecisionRequest(BODY)).not.toHaveProperty('parts');
  });
  it('copies the two lists and nothing else', () => {
    expect(parseSaveDecisionRequest({ ...BODY, parts: { codes: { result: 'none' }, texts: { threshold: 'x' } } }).parts).toEqual({ codes: { result: 'none' }, texts: { threshold: 'x' } });
  });
  it.each([null, [], 'x', {}, { codes: {} }, { codes: [], texts: {} }, { codes: { result: ['none'] }, texts: {} }, { codes: {}, texts: { missing: 3 } }, { codes: {}, texts: {}, more: {} }].map((p) => [JSON.stringify(p), p] as const))(
    '%s answers with the field', (_t, parts) => {
      expect(() => parseSaveDecisionRequest({ ...BODY, parts })).toThrow(ValidationFailed);
    });
});

describe('FR-INT-02: the texts as they are stored and sealed', () => {
  it('are one JSON text with the parts by name, whatever order they were given in; null when there is none', () => {
    expect(partTextsJson({ threshold: 'b', missing: 'a' })).toBe('{"missing":"a","threshold":"b"}');
    expect(partTextsJson({})).toBeNull();
  });
  it('still parse when a text has a line break or a tab before a combining mark', () => {
    // In JSON a line break is written as a backslash and an "n", and NFC joins that "n" with an acute accent after it, so a copy
    // in NFC no longer parses. The stored text is therefore never normalised once it is JSON.
    for (const t of ['x\n\u0301y', 'x\t\u030cy', '\u0301x']) {
      const json = partTextsJson({ missing: t })!;
      expect(JSON.parse(json)).toEqual({ missing: t.normalize('NFC') });
    }
    expect(() => JSON.parse(partTextsJson({ missing: 'x\n\u0301y' })!.normalize('NFC'))).toThrow();
  });
  it('read back as they were stored', () => {
    expect(storedParts({ partCodes: null, partTexts: null })).toBeNull();
    expect(storedParts({ partCodes: { result: 'none' }, partTexts: null })).toEqual({ codes: { result: 'none' }, texts: {} });
    expect(storedParts({ partCodes: {}, partTexts: '{"missing":"a"}' })).toEqual({ codes: {}, texts: { missing: 'a' } });
  });
});
