import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';

/* eslint-disable @typescript-eslint/no-explicit-any -- a JSON Schema document is read as untyped data. */
const read = (v: 1 | 2): any => JSON.parse(readFileSync(`docs/formats/seal-${v}.schema.json`, 'utf8'));

/**
 * docs/formats/seal-2.schema.json (findings release design §6.8, ruling PR-3): version 1 with `area` as a finding source and the
 * stage's `lines`, and nothing else changed; version 1's file stays as it was, since every seal made before still holds it.
 */
describe('docs/formats/seal-2.schema.json', () => {
  it('is version 1 plus "area" and a required list of closed lines carrying their status and its inputs (T6-R1), and nothing else', () => {
    const one = read(1);
    const two = read(2);
    expect(one.properties.format.const).toBe('makrai.seal/1');
    expect(two.properties.format.const).toBe('makrai.seal/2');
    expect(two.title).toBe('makrai.seal/2');
    expect(two.required).toEqual([...one.required, 'lines'].sort());
    expect(two.properties.lines.items).toEqual({ $ref: '#/$defs/line' });
    expect(two.$defs.line.additionalProperties).toBe(false);
    expect([...two.$defs.line.required].sort()).toEqual(['areaFindingId', 'current', 'decisionVersionId', 'gate', 'id', 'questionId', 'raisingContent', 'raisingNumber', 'status']);
    expect(two.$defs.line.properties.raisingContent).toEqual({ $ref: '#/$defs/content' });
    expect(two.$defs.line.properties.status.enum).toEqual(['short', 'in_place', 'withdrawn']);
    expect([...two.$defs.line.properties.current.required].sort()).toEqual(['baseNumber', 'id', 'status']);
    expect(two.$defs.line.properties.current.additionalProperties).toBe(false);
    expect(two.$defs.finding.properties.source.enum).toEqual(['shortfall', 'team', 'area']);
    const { line: _line, ...defs } = two.$defs;
    const finding = { ...defs.finding, properties: { ...defs.finding.properties, source: one.$defs.finding.properties.source } };
    expect({ ...defs, finding }).toEqual(one.$defs);
    const { lines: _lines, format: _f2, ...props2 } = two.properties;
    const { format: _f1, ...props1 } = one.properties;
    expect(props2).toEqual(props1);
  });

  it('every /2 vector\'s manifest carries exactly the keys the schema requires, its lines included', () => {
    const two = read(2);
    const dir = 'docs/formats/seal-2-vectors';
    const files = readdirSync(dir).filter((f) => f.endsWith('.json'));
    expect(files.length).toBeGreaterThan(0);
    for (const f of files) {
      const m = JSON.parse(Buffer.from(JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')).manifestBase64, 'base64').toString('utf8'));
      expect(Object.keys(m).sort(), f).toEqual([...two.required].sort());
      for (const l of m.lines) {
        expect(Object.keys(l).sort(), f).toEqual([...two.$defs.line.required].sort());
        expect(Object.keys(l.current).sort(), f).toEqual([...two.$defs.line.properties.current.required].sort());
      }
    }
  });
});
