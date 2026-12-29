import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { FORMAT_V3 } from '@/lib/integrity/sealCheck.mjs';
import type { ManifestParts } from '@/types/seal';

/* eslint-disable @typescript-eslint/no-explicit-any -- a JSON Schema document is read as untyped data. */
const read = (v: 2 | 3): any => JSON.parse(readFileSync(`docs/formats/seal-${v}.schema.json`, 'utf8'));

/** docs/formats/seal-3.schema.json: version 2 with the parts of an answer on its own entry, and nothing else changed. */
describe('docs/formats/seal-3.schema.json', () => {
  it('is version 2 plus required parts on an answer, null or closed, and nothing else', () => {
    const [two, three] = [read(2), read(3)];
    expect([three.title, three.properties.format.const]).toEqual([FORMAT_V3, FORMAT_V3]);
    const { parts, ...own } = three.$defs.decision.properties;
    expect(parts).toEqual({ anyOf: [{ $ref: '#/$defs/parts' }, { type: 'null' }] });
    expect(three.$defs.decision.required).toContain('parts');
    const fields = Object.keys({ codes: 1, texts: 1 } satisfies Record<keyof ManifestParts, 1>);
    expect(three.$defs.parts).toMatchObject({ additionalProperties: false, required: fields });
    expect(Object.keys(three.$defs.parts.properties)).toEqual(fields);
    const { parts: _shape, ...defs } = three.$defs;
    const decision = { ...defs.decision, properties: own, required: defs.decision.required.filter((r: string) => r !== 'parts') };
    expect({ ...defs, decision }).toEqual(two.$defs);
    const { format: _f3, ...props3 } = three.properties;
    const { format: _f2, ...props2 } = two.properties;
    expect([props3, three.required]).toEqual([props2, two.required]);
  });
});
