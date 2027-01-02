import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { TEAM_EXPORT_FORMAT } from '@/lib/data/export';
import { README_TEXT } from '@/lib/export/readme';

/**
 * The team export's format version 4 (`makrai.team-export/4`, docs/formats/team-export-4.json): version 3 with the parts of an answer
 * on each decision version, and with the open items: columns of five tables, and four tables of their own. Version 3's file stays as it was
 * released, so an export taken before still validates against it.
 */
type Schema = {
  title: string; description: string; properties: { format: { const: string } };
  definitions: Record<string, { required: string[]; properties: Record<string, unknown> }>;
};
const read = (v: 3 | 4): Schema => JSON.parse(readFileSync(`docs/formats/team-export-${v}.json`, 'utf8')) as Schema;
const ADDED: Record<string, string[]> = {
  decisionVersion: ['partCodes', 'partTexts', 'partTextsSalt', 'parts', 'partTextsErasedAt', 'answerCode'],
  finding: ['type', 'reportedBy', 'reportedBySalt', 'reportedHow', 'reportedHowSalt', 'reportedOn'],
  findingLine: ['type', 'kind', 'ruleBehind', 'due', 'number'],
  mitigationVersion: ['heldBy', 'heldBySalt', 'askedOn'],
  projectMetadata: ['dataCollectionStarted', 'useOfSystem'],
  project: ['itemDecisions', 'projectFacts', 'actionConfirmations', 'endNotices'],
};
const TABLES = ['itemDecision', 'projectFact', 'actionConfirmation', 'endNotice'];

describe('makrai.team-export/4', () => {
  it('the README sends whoever asks what was open to a sealed document or the pages, names rows that exist, and gives no rule', () => {
    const part = README_TEXT.split('Which questions were open')[1].split('How to check a seal')[0];
    expect(part).toContain('do not say which questions were open');
    expect(part).toMatch(/under items, a manifest whose format ends in "\/3" lists the questions of that stage that had been put on the list, each with its state\./);
    expect(part).toContain('For today, use the pages of the platform.');
    expect(part).toContain('do not work out the result from the rows alone');
    const { definitions } = read(4);
    expect(definitions.project.required).toEqual(expect.arrayContaining(['findingLines', 'itemDecisions', 'projectFacts'].filter((n) => part.includes(n))));
    expect(['findingLines', 'itemDecisions', 'projectFacts', 'decisionVersionId'].filter((n) => !part.includes(n))).toEqual([]);
    expect(Object.keys(definitions.findingLine.properties)).toContain('decisionVersionId');
  });

  it('the export and its README name version 4, and version 4\'s file names it', () => {
    expect(TEAM_EXPORT_FORMAT).toBe('makrai.team-export/4');
    expect([read(4).title, read(4).properties.format.const]).toEqual([TEAM_EXPORT_FORMAT, TEAM_EXPORT_FORMAT]);
    expect(README_TEXT).toContain(`in the format ${TEAM_EXPORT_FORMAT}.`);
  });
  it('version 4 is version 3 plus these required fields, four tables and one source of a finding, and nothing else', () => {
    const [three, four] = [read(3), read(4)];
    const without = Object.fromEntries(Object.entries(four.definitions).filter(([k]) => !TABLES.includes(k)).map(([k, d]) => {
      const added = ADDED[k] ?? [];
      for (const f of added) { expect(d.required, k).toContain(f); expect(d.properties, k).toHaveProperty(f); }
      return [k, { ...d, required: d.required.filter((r) => !added.includes(r)), properties: Object.fromEntries(Object.entries(d.properties).filter(([p]) => !added.includes(p))) }];
    }));
    expect((four.definitions.finding.properties.source as { enum: string[] }).enum).toEqual(['shortfall', 'team', 'area', 'item']);
    without.finding.properties.source = three.definitions.finding.properties.source;
    expect(without).toEqual(three.definitions);
    for (const t of TABLES) expect([...four.definitions[t].required].sort(), t).toEqual(Object.keys(four.definitions[t].properties).sort());
  });
  it('the description tells an empty part from one that was never asked, and says how an erased text is marked', () => {
    const { description } = read(4);
    expect(description).toContain('Version 4 adds');
    expect(description).toContain('A part that was asked and left empty is null; a part that was not asked is absent.');
    expect(description).toContain('partTextsErasedAt');
    expect(description).toContain('What became of an item is not stored; the file gives the rows it follows from');
    // A notice has a row for each step of an attempt, and only a person who ends a decision leaves an entry.
    expect(description).toContain('endNotices each attempt to email a person before a decision ends');
    expect(README_TEXT).toMatch(/An attempt has a row with the outcome claimed, written before the email goes out, and as a rule a second one with sent or failed\./);
    expect(README_TEXT).toContain('an end that came about in another way has no entry');
    expect(README_TEXT).toContain('on the answer to the personal data question,');
    // The reason of an answer is erased apart from its parts.
    expect(README_TEXT).toContain('every text under parts of that answer is then empty. The choices stay. The reason is not one of these texts and is erased separately.');
    for (const t of ADDED.project) expect(README_TEXT).toContain(`(${t})`);
  });
});
