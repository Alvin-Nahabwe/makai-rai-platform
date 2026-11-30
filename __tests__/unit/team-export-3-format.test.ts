import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { TEAM_EXPORT_FORMAT } from '@/lib/data/export';

/**
 * The team export's format version 3 (`makrai.team-export/3`, docs/formats/team-export-3.json; findings release design §6.8, AC 11):
 * version 2 with each project's area-finding lines (`findingLines`, the `finding_lines` table) and a finding's source one of
 * shortfall, team or area, and nothing else changed. Version 2's file stays as it was released, so an export taken before still
 * validates against it.
 */
type Schema = {
  title: string; description: string; properties: { format: { const: string } };
  definitions: Record<string, { required: string[]; properties: Record<string, unknown>; additionalProperties?: boolean }>;
};
const read = (v: 2 | 3): Schema => JSON.parse(readFileSync(`docs/formats/team-export-${v}.json`, 'utf8')) as Schema;
const INSTANT = { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}\\.\\d{3}Z$' };

describe('makrai.team-export/3', () => {
  it('the export writes version 3, and version 3\'s file names it', () => {
    expect(TEAM_EXPORT_FORMAT).toBe('makrai.team-export/3');
    const three = read(3);
    expect(three.title).toBe(TEAM_EXPORT_FORMAT);
    expect(three.properties.format.const).toBe(TEAM_EXPORT_FORMAT);
  });

  it('version 3 is version 2 plus a project\'s required findingLines and a closed finding source, and nothing else', () => {
    const two = read(2);
    const three = read(3);
    expect(two.properties.format.const).toBe('makrai.team-export/2');
    const line = three.definitions.findingLine;
    expect(line.additionalProperties).toBe(false);
    expect([...line.required].sort()).toEqual(['areaFindingId', 'decisionVersionId', 'id', 'linkedAt', 'orgId', 'projectId', 'questionId', 'stage']);
    expect(line.properties.linkedAt).toEqual(INSTANT);
    expect(three.definitions.finding.properties.source).toEqual({ type: 'string', enum: ['shortfall', 'team', 'area'] });
    const project = three.definitions.project;
    expect(project.required).toContain('findingLines');
    expect(project.properties.findingLines).toEqual({ type: 'array', items: { $ref: '#/definitions/findingLine' } });
    const { findingLine: _line, ...defs } = three.definitions;
    const { findingLines: _lines, ...projectProps } = project.properties;
    expect({
      ...defs,
      project: { ...project, required: project.required.filter((r) => r !== 'findingLines'), properties: projectProps },
      finding: { ...defs.finding, properties: { ...defs.finding.properties, source: two.definitions.finding.properties.source } },
    }).toEqual(two.definitions);
  });

  it('version 3\'s description names what it adds to version 2', () => {
    expect(read(3).description).toContain('Version 3 adds findingLines');
  });
});
