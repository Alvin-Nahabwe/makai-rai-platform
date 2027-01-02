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
  '01-answer-parts': 'bfad084367e9eebbb9839b5ad020a87f316aa100318d6336be6d6e3d32ddc1c3',
  '02-texts-erased-before-the-seal': 'bfad084367e9eebbb9839b5ad020a87f316aa100318d6336be6d6e3d32ddc1c3',
  '03-one-of-everything': 'bcafa85994d96bf63f744ff7f65b9b826188f31b05b5d1e3db377cd7e36d4c99',
  '04-decisions-of-every-kind': '5055e41054d5d4b9bd25d850f93107bc85a53fc4cc287d5efe6b20a025c9b8cb',
  '05-older-findings': '5a7bb664869ec0360414eaf9971e4592bfc69900b13b364ea462a91f65c4adaf',
  '06-nobody-uses-it-yet': 'b248de322f495f7496006b6db99f486601d9fc65c0c30fc36c635239ff2d518e',
  '07-in-use': 'b61f93f9cdd939214d50dd0979f828034996a93ab76edcd16c1601e4ce9b73a4',
  '08-history-and-an-erased-text': '3039eb8c4711c88ad6e500b800516b746a4b93f7d8d4bc346bddc9eac36441f1',
  '09-nothing-open': 'e45b7a4edb46a114e59302f259e2b911e9ea33705638ee7727b0313b31167863',
  '10-ends-and-replies': 'e4b21e28622de12ed0d1df9b72ba9e58cd58b2e5bb93c3ef49fa0d35c311030b',
  '11-closed-before-the-new-kinds': '21661050d942eb0b73fb367a708a7f882d1e1fbd28a30c9fa73b8c86425d3a44',
  '12-lines-of-older-findings': 'e7f605182a2d97da340c51b24c95a814787c1a12b654e390efbe5121e6aa51a4',
  '13-a-rule-without-an-exception': 'ecb6cd52101cad39b91a041795723d20f88251c0606a35ba523ca176e953af19',
  '14-decisions-that-stopped-counting': '93e799f600d9a4e964ecba0dc5e8bd6fa9c415fb8b3cb6739c7817b5eb2ddf87',
  '15-not-sure-about-personal-data': '66106d339d501514c107feeab12da9a357440549c5f6ff4fc67b7966553b1b60',
  '16-after-a-last-day': '56e15fec9fad2d9d7775e843828f65b3b8aba636fa7b1aac05b127615ffcc2fa',
  '17-a-no-that-the-form-contradicts': 'a7e6943262abb5128b4eed4a89b6f6ae2d06634c1df4cb63686ac26e8497c00e',
  '18-dealt-with-and-a-waiver-that-ended': '3758d07e7896f8b39bb21475660554e1b9c1b18c9b760dc5b858cc961bf7bc4a',
  '19-records-of-an-answer-and-an-action': 'f0a635b10cca6386fc409f7bb4f269adb178242c2fee37092dd4c583c86054ca',
  '20-confirmed-twice-and-a-withdrawn-switch': '8bb3c308a4aa574f91ea30f76e743ffd5edfbf9f63e62353fe76887899ab0f2e',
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
