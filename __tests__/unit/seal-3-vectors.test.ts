import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import Ajv from 'ajv';
import { describe, expect, it } from 'vitest';
import { stripAnsi } from '@/__tests__/helpers/spawnText';
import { UNFINISHED_SEAL_FORMATS } from '@/lib/seal/manifest';

/** The published examples of the third seal format. Seals are checked against it for as long as they are kept, so these never change. */
const DIR = 'docs/formats/seal-3-vectors';
type Vector = { name: string; covers: string; rows: Record<string, unknown[]>; tombstones: unknown[]; manifestBase64: string; fingerprint: string };
const names = readdirSync(DIR).filter((f) => f.endsWith('.json')).map((f) => f.replace(/\.json$/, '')).sort();
const read = (name: string) => JSON.parse(readFileSync(join(DIR, `${name}.json`), 'utf8')) as Vector;
const manifestOf = (v: Vector): unknown => JSON.parse(Buffer.from(v.manifestBase64, 'base64').toString('utf8'));

/** An example that is made again with other bytes is another format. The first two are equal: an erasure before the seal changes no byte. */
const FINGERPRINTS: Record<string, string> = {
  '01-answer-parts': '15719dd982190b8d47da0b4a5953ad839062b68a6f71b0be49e0b53557c1e04f',
  '02-texts-erased-before-the-seal': '15719dd982190b8d47da0b4a5953ad839062b68a6f71b0be49e0b53557c1e04f',
  '03-one-of-everything': '52f73233cbe9eebb988f80c825783aed14c1aa9a84bdcf88935c2f2a9870fe99',
  '04-decisions-of-every-kind': 'fea86d7c9c99a49323779f3ea44e140c70fcc611002fe22f8c4088659d2cd2ab',
  '05-older-findings': '5e70a357eb69db750d319dd24b42c69a647feda8182cd003328c79b7d3bd2051',
  '06-nobody-uses-it-yet': '525272b3d62248dec3d3c5a1a9784b8b86b950a8b9cf24cd37dd77ea4ec3b528',
  '07-in-use': '49dfabfc31f89fe4517662858e0254d23dce2747476e05d0a7f5374ceccd7e2a',
  '08-history-and-an-erased-text': '980c64aa4a0fdbd2683511a87e21cadfa5dcf656a6b2c937840c007cb327a21b',
  '09-nothing-open': 'c6714e64f6bd8018c40916d075d771fa5e0772d254d4dd0e1798dca2210eb2d6',
  '10-ends-and-replies': 'd3e72c74aeff4b393cd57dfc0f31636a9b2b3cf39724aca5cb042b3101078a5a',
  '11-closed-before-the-new-kinds': 'de55581595a125a472c42b0788f543d637d799bd6ffce518162b90d45e47c566',
  '12-lines-of-older-findings': '10a4066e872d6081b23385d5dda9a157cf07ae518f673a427f923fb22953568d',
  '13-a-rule-without-an-exception': '4fc647e62b8d767eca5dea65326131c547063c052be6f0279b989cc721a63fbc',
  '14-decisions-that-stopped-counting': '7389957f5ba75325ca44d7ced3a88e98115fb721c13437cdf4cfe0008af852e7',
  '15-not-sure-about-personal-data': 'bbe489ba716038ed09c7e6a070d627dc2d72b0840268d07ea3d9358983a92047',
  '16-after-a-last-day': 'd30eaaa3526999bf183eed373088748921cf7a972327dc7c8a19ee4778d07d6c',
};

type Schema = { $ref?: string; enum?: unknown[]; properties?: Record<string, Schema>; items?: Schema; anyOf?: Schema[]; type?: string };
const schema = JSON.parse(readFileSync('docs/formats/seal-3.schema.json', 'utf8')) as Schema & { $schema?: string; $defs: Record<string, Schema> };

/** Every value that the schema lists for a field, as "definition.field=value"; with a manifest, those that the manifest holds. */
function listed(of?: unknown): Set<string> {
  const out = new Set<string>();
  const walked = new Set<string>();
  const walk = (node: Schema, at: string, value: unknown): void => {
    if (node.$ref !== undefined) {
      const name = node.$ref.split('/').pop()!;
      if (of === undefined && walked.has(name)) return;
      walked.add(name);
      walk(schema.$defs[name]!, name, value);
      return;
    }
    for (const e of node.enum ?? []) if (of === undefined || e === value) out.add(`${at}=${String(e)}`);
    for (const a of node.anyOf ?? []) if (of === undefined || value !== null) walk(a, at, value);
    if (node.items !== undefined) for (const v of of === undefined ? [undefined] : value as unknown[]) walk(node.items, at, v);
    for (const [k, p] of Object.entries(node.properties ?? {})) {
      if (of === undefined) walk(p, `${at}.${k}`, undefined);
      else if (Object.hasOwn(value as object, k)) walk(p, `${at}.${k}`, (value as Record<string, unknown>)[k]);
    }
  };
  walk(schema, 'seal', of);
  return out;
}

describe('docs/formats/seal-3-vectors', () => {
  it('FR-REV-06 NFR-INT-05: each is rebuilt byte for byte and reads as valid under plain node, in two time zones', () => {
    for (const TZ of ['Africa/Nairobi', 'America/Los_Angeles']) {
      const env: NodeJS.ProcessEnv = { ...process.env, TZ, NO_COLOR: '1' };
      delete env.FORCE_COLOR;
      expect(stripAnsi(execFileSync('node', [`${DIR}/verify.mjs`], { env }).toString()).trim().split('\n'), TZ).toEqual(names.map((n) => `ok ${n}`));
    }
  });
  it('are the ones that were published', () => {
    expect(Object.fromEntries(names.map((n) => [n, read(n).fingerprint]))).toEqual(FINGERPRINTS);
  });
  it('pass the published schema', () => {
    // The installed validator does not know the dialect the file names; every keyword the file uses means the same in the one it knows.
    const { $schema: _dialect, ...known } = schema;
    const validate = new Ajv({ allErrors: true }).compile(known);
    for (const n of names) expect(validate(manifestOf(read(n))), `${n}: ${JSON.stringify(validate.errors)}`).toBe(true);
  });
  it('hold every value that the schema lists, except roles and a kind that raises nothing', () => {
    const held = new Set(names.flatMap((n) => [...listed(manifestOf(read(n)))]));
    const missing = [...listed()].filter((v) => !held.has(v));
    expect(missing.filter((v) => !/^(orgRole|outsideRole)=/.test(v))).toEqual(['item.kind=record']);
    expect([...held].some((v) => v.startsWith('outsideRole='))).toBe(true);
  });
  it('hold no typed text outside the rows', () => {
    for (const n of names) expect(Buffer.from(read(n).manifestBase64, 'base64').toString('utf8'), n).not.toMatch(/Research ethics|The reason|patients|A complaint|The ministry|clinic/i);
  });
});

it('FR-REV-02: the format is finished, so a content version whose seals take it can be released', () => {
  expect(UNFINISHED_SEAL_FORMATS).toEqual([]);
});
