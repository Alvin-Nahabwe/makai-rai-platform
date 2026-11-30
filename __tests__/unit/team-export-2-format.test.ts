import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { TEAM_EXPORT_FORMAT } from '@/lib/data/export';

/**
 * The team export's format version 2 (`makrai.team-export/2`, docs/formats/team-export-2.json; owner, 27 Nov 2026: "New version /2"):
 * version 1 with one derived field, a decision version's `answerLabel`, and nothing else changed. Version 1's file stays as it was
 * released (__tests__/unit/team-export-format.test.ts holds it to the Prisma schema), so an export taken before still validates.
 */
type Schema = { title: string; description: string; properties: { format: { const: string } }; definitions: Record<string, { required: string[]; properties: Record<string, unknown> }> };
const read = (v: 1 | 2): Schema => JSON.parse(readFileSync(`docs/formats/team-export-${v}.json`, 'utf8')) as Schema;

describe('makrai.team-export/2', () => {
  it('version 2\'s file names version 2, kept as released now that the export writes version 3 (findings release design §6.8)', () => {
    expect(TEAM_EXPORT_FORMAT).toBe('makrai.team-export/3');
    const two = read(2);
    expect(two.title).toBe('makrai.team-export/2');
    expect(two.properties.format.const).toBe('makrai.team-export/2');
  });

  it('version 2 is version 1 plus a required answerLabel (text or null) on a decision version, and nothing else', () => {
    const one = read(1);
    const two = read(2);
    expect(one.properties.format.const).toBe('makrai.team-export/1');
    const dv = two.definitions.decisionVersion;
    expect(dv.properties.answerLabel).toEqual({ type: ['string', 'null'] });
    expect(dv.required).toContain('answerLabel');
    const { answerLabel: _added, ...rest } = dv.properties;
    expect({ ...two.definitions, decisionVersion: { ...dv, required: dv.required.filter((r) => r !== 'answerLabel'), properties: rest } })
      .toEqual(one.definitions);
  });

  it('version 2\'s description says answerLabel is derived, not a stored column (review M-3)', () => {
    expect(read(2).description).toContain('Every row is its table\'s columns as stored, with one derived field: a decision version\'s answerLabel');
  });
});
