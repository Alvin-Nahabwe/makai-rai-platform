import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { TEAM_EXPORT_FORMAT } from '@/lib/data/export';
import { README_TEXT } from '@/lib/export/readme';

/**
 * The team export's format version 4 (`makrai.team-export/4`, docs/formats/team-export-4.json): version 3 with the parts of an answer
 * on each decision version, three columns as stored and two derived fields, and nothing else changed. Version 3's file stays as it was
 * released, so an export taken before still validates against it.
 */
type Schema = {
  title: string; description: string; properties: { format: { const: string } };
  definitions: Record<string, { required: string[]; properties: Record<string, unknown> }>;
};
const read = (v: 3 | 4): Schema => JSON.parse(readFileSync(`docs/formats/team-export-${v}.json`, 'utf8')) as Schema;
const ADDED = ['partCodes', 'partTexts', 'partTextsSalt', 'parts', 'partTextsErasedAt'];

describe('makrai.team-export/4', () => {
  it('the export and its README name version 4, and version 4\'s file names it', () => {
    expect(TEAM_EXPORT_FORMAT).toBe('makrai.team-export/4');
    expect([read(4).title, read(4).properties.format.const]).toEqual([TEAM_EXPORT_FORMAT, TEAM_EXPORT_FORMAT]);
    expect(README_TEXT).toContain(`in the format ${TEAM_EXPORT_FORMAT}.`);
  });
  it('version 4 is version 3 plus five required fields of a decision version, and nothing else', () => {
    const [three, four] = [read(3), read(4)];
    const dv = four.definitions.decisionVersion;
    for (const f of ADDED) { expect(dv.required).toContain(f); expect(dv.properties).toHaveProperty(f); }
    const rest = Object.fromEntries(Object.entries(dv.properties).filter(([k]) => !ADDED.includes(k)));
    expect({ ...four.definitions, decisionVersion: { ...dv, required: dv.required.filter((r) => !ADDED.includes(r)), properties: rest } }).toEqual(three.definitions);
  });
  it('the description tells an empty part from one that was never asked, and says how an erased text is marked', () => {
    const { description } = read(4);
    expect(description).toContain('Version 4 adds');
    expect(description).toContain('A part that was asked and left empty is null; a part that was not asked is absent.');
    expect(description).toContain('partTextsErasedAt');
  });
});
