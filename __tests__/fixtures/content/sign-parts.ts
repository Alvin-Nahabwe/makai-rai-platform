/**
 * Writes `signoffs.json` of the six fixture versions with answer parts: every batch a release needs, from the repo's own functions, so
 * no hash is typed by hand. Run after `derive-parts.mjs`. The time is fixed, so a second run changes nothing.
 * `__tests__/unit/content-parts-fixtures.test.ts` recomputes the records and fails when one is stale.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildLoadedContent } from '@/lib/content/loader';
import { SIGN_OFF_BATCHES, signOffHash, signOffItems, signOffPayload } from '@/lib/content/signoffs';

for (const semver of ['0.0.4-fixture', '0.0.5-fixture', '0.0.6-fixture', '0.0.7-fixture', '0.0.8-fixture', '0.0.9-fixture']) {
  const dir = join(dirname(fileURLToPath(import.meta.url)), semver);
  const content = buildLoadedContent(semver, (file) => readFileSync(join(dir, file)));
  const records = [...SIGN_OFF_BATCHES, 'risk-mapping' as const].map((batch) => {
    const payload = signOffPayload(content, batch);
    return { batch, approver: 'Product owner, MAK-AI', at: '2026-12-29T17:00:00.000Z', sha256: signOffHash(payload), items: signOffItems(payload) };
  });
  writeFileSync(join(dir, 'signoffs.json'), `${JSON.stringify({ records }, null, 2)}\n`);
}
