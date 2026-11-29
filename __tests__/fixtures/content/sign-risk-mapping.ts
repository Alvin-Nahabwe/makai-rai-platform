/**
 * Writes the `risk-mapping` sign-off record of 0.0.3-fixture (`signoffs.json` beside it), from the repo's own functions:
 *
 *   node __tests__/fixtures/content/derive-0.0.3.mjs && npx tsx __tests__/fixtures/content/sign-risk-mapping.ts
 *
 * The record's `sha256` and `items` are `signOffHash` and `signOffItems` of `signOffPayload(content, 'risk-mapping')`, the bytes the
 * content check recomputes, so the hash is never typed by hand. The time is fixed, so a second run changes nothing.
 * `__tests__/unit/content-finding-fields.test.ts` recomputes the record and fails when it is stale.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildLoadedContent } from '@/lib/content/loader';
import { signOffHash, signOffItems, signOffPayload } from '@/lib/content/signoffs';

const SEMVER = '0.0.3-fixture';
const dir = join(dirname(fileURLToPath(import.meta.url)), SEMVER);
const content = buildLoadedContent(SEMVER, (file) => readFileSync(join(dir, file)));
const payload = signOffPayload(content, 'risk-mapping');
const record = { batch: 'risk-mapping', approver: 'Product owner, MAK-AI', at: '2026-11-30T09:00:00.000Z', sha256: signOffHash(payload), items: signOffItems(payload) };
writeFileSync(join(dir, 'signoffs.json'), `${JSON.stringify({ records: [record] }, null, 2)}\n`);
