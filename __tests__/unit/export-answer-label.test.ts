import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { exportAnswerLabel } from '@/lib/export/answerLabel';

/**
 * The team export's `answerLabel`: each decision version's answer
 * in its question's own words, from the content version it was saved under. `readExportSnapshot` reads that version's question and
 * hands it here (__tests__/integration/team-export-snapshot.test.ts runs the whole route).
 */
const FORMAT = JSON.parse(readFileSync('docs/formats/team-export-2.json', 'utf8')) as {
  definitions: { decisionVersion: { properties: Record<string, unknown>; required: string[] } };
};
const LABELS = { done: 'Yes, we compared', partly: 'Partly compared', not_yet: 'Not compared yet', not_applicable: 'No simpler option applies' };

describe('the export\'s answer label', () => {
  it('answerLabel is the label of the content version the answer was saved under, and the shared word where that version has none', () => {
    expect(exportAnswerLabel('partly', { answerLabels: LABELS })).toBe('Partly compared');
    expect(exportAnswerLabel('not_applicable', { answerLabels: LABELS })).toBe('No simpler option applies');
    expect(exportAnswerLabel('partly', {})).toBe('Partly');
  });

  it('answerLabel of an answer that a body waived is the fifth label, and "not yet" where the version has none', () => {
    const waived = { label: 'No, a body with the authority waived it', prompt: 'Say why.' };
    expect(exportAnswerLabel('not_yet', { answerLabels: LABELS, waived }, true)).toBe('No, a body with the authority waived it');
    expect(exportAnswerLabel('not_yet', { answerLabels: LABELS, waived })).toBe('Not compared yet');
    expect(exportAnswerLabel('not_yet', { answerLabels: LABELS }, true)).toBe('Not compared yet');
  });

  it('answerLabel is empty for a version with no answer: a withdrawal, or the gate, which stores a scope answer', () => {
    expect(exportAnswerLabel('withdrawn', { answerLabels: LABELS })).toBeNull();
    expect(exportAnswerLabel(null, {})).toBeNull();
  });

  it('a status no answer key names, or a question its own version lacks, is refused by name', () => {
    expect(() => exportAnswerLabel('maybe', {})).toThrow(/export: status "maybe" is not an answer/);
    expect(() => exportAnswerLabel('done', undefined)).toThrow(/export: the question is not in the content version its answer was saved under/);
  });

  it('the format names answerLabel as text or empty, and requires it', () => {
    expect(FORMAT.definitions.decisionVersion.properties.answerLabel).toEqual({ type: ['string', 'null'] });
    expect(FORMAT.definitions.decisionVersion.required).toContain('answerLabel');
  });
});
