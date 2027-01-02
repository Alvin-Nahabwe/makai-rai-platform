import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { FORMAT_V3 } from '@/lib/integrity/sealCheck.mjs';
import type { ManifestAnswer, ManifestConfirmation, ManifestFact, ManifestItem, ManifestItemDecision, ManifestParts } from '@/types/seal';

/* eslint-disable @typescript-eslint/no-explicit-any -- a JSON Schema document is read as untyped data. */
const read = (v: 2 | 3): any => JSON.parse(readFileSync(`docs/formats/seal-${v}.schema.json`, 'utf8'));

type Shape = { properties: Record<string, unknown>; required: string[]; additionalProperties: unknown };
/** A definition without the named properties: what version 2 has of it. */
const less = (d: Shape, names: readonly string[]): Shape =>
  ({ ...d, properties: Object.fromEntries(Object.entries(d.properties).filter(([k]) => !names.includes(k))), required: d.required.filter((k) => !names.includes(k)) });

/** docs/formats/seal-3.schema.json: version 2 with the parts of an answer, and the open items with all that their states rest on; nothing else changed. */
describe('docs/formats/seal-3.schema.json', () => {
  const ADDED = { evidence: ['at'], decision: ['parts', 'code'], findingEvent: ['at'], mitigation: ['at', 'closureDecision', 'heldBy', 'askedOn', 'confirmations'], acceptedRisk: ['at'], seal: ['reviewNumber'], finding: ['type', 'at', 'raisingNumber', 'moved', 'reportedBy', 'reportedHow', 'reportedOn'] } as const;
  const OWN = ['parts', 'item', 'itemState', 'answer', 'itemDecision', 'fact', 'answerRef', 'confirmation'];
  const [two, three] = [read(2), read(3)];

  it('has everything of version 2 as it was, where version 3 adds nothing', () => {
    for (const [name, keys] of Object.entries(ADDED)) expect(Object.keys(three.$defs[name].properties), name).toEqual(expect.arrayContaining([...keys]));
    expect([three.title, three.properties.format.const]).toEqual([FORMAT_V3, FORMAT_V3]);
    const defs = Object.fromEntries(Object.entries(three.$defs as Record<string, Shape>).filter(([k]) => !OWN.includes(k))
      .map(([k, d]) => [k, k in ADDED ? less(d, ADDED[k as keyof typeof ADDED]) : d]));
    // Three lists of words grew; the rest of each entry is version 2's.
    defs.finding!.properties.state = two.$defs.finding.properties.state;
    defs.finding!.properties.source = two.$defs.finding.properties.source;
    defs.line!.properties.status = two.$defs.line.properties.status;
    expect(defs).toEqual(two.$defs);
    const top = less({ ...three, additionalProperties: false } as Shape, ['items', 'answers', 'itemDecisions', 'facts', 'format']);
    const { format: _f2, ...props2 } = two.properties;
    expect([top.properties, top.required]).toEqual([props2, two.required.filter((k: string) => k !== 'format')]);
  });
  it('asks for every property it names, and allows no other', () => {
    for (const [name, d] of Object.entries(three.$defs as Record<string, Partial<Shape> & { type?: string }>)) {
      if (d.type !== 'object') continue;
      expect(d.additionalProperties, name).toBe(false);
      expect([...d.required!].sort(), name).toEqual(Object.keys(d.properties!).sort());
    }
    expect([...three.required].sort()).toEqual(Object.keys(three.properties).sort());
  });
  it('names the keys of the types that the builder writes', () => {
    const keys = (name: string) => Object.keys(three.$defs[name].properties).sort();
    expect(keys('parts')).toEqual(Object.keys({ codes: 1, texts: 1 } satisfies Record<keyof ManifestParts, 1>).sort());
    expect(keys('item')).toEqual(Object.keys({ id: 1, finding: 1, question: 1, type: 1, kind: 1, ruleBehind: 1, due: 1, number: 1, answer: 1, at: 1, gate: 1, state: 1 } satisfies Record<keyof ManifestItem, 1>).sort());
    expect(keys('itemState')).toEqual(Object.keys({ state: 1, by: 1, after: 1, beside: 1 } satisfies Record<keyof ManifestItem['state'], 1>).sort());
    expect(keys('answer')).toEqual(Object.keys({ id: 1, question: 1, number: 1, at: 1, status: 1, code: 1, result: 1, parts: 1, kind: 1, content: 1 } satisfies Record<keyof ManifestAnswer, 1>).sort());
    expect(keys('confirmation')).toEqual(Object.keys({ id: 1, version: 1, by: 1, byRole: 1, at: 1, evidence: 1 } satisfies Record<keyof ManifestConfirmation, 1>).sort());
    expect(keys('fact')).toEqual(Object.keys({ id: 1, fact: 1, number: 1, value: 1, by: 1, at: 1 } satisfies Record<keyof ManifestFact, 1>).sort());
    expect(keys('itemDecision')).toEqual(Object.keys({
      id: 1, item: 1, finding: 1, question: 1, number: 1, findingSeq: 1, kind: 1, code: 1, ends: 1, answer: 1, stageFact: 1, bearer: 1, covers: 1, goOn: 1, decidedBy: 1, deciderRole: 1, decidedOn: 1, lastDay: 1,
      endsAt: 1, lookAgainOn: 1, texts: 1, evidence: 1, enteredBy: 1, enteredByRole: 1, at: 1,
    } satisfies Record<keyof ManifestItemDecision, 1>).sort());
  });
});
