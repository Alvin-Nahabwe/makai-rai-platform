import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ContentRef } from '@/types/api';
import type { QuestionBankFile } from '@/types/content';
import { computeVersionBundleHash } from '@/lib/content/bundleHash';
import { rememberFixtureRow, setRunningFixture } from '../setup/content';
import { testDb } from './db';

/**
 * The fixture content bundle's side of the test harness. `useFixtureContent` makes one of the nine
 * fixture versions the running content version and publishes its `framework_versions` row, so a decision
 * can be recorded against it. `computeVersionBundleHash` is for scripts and tests only; nothing under
 * `app/` or `lib/` imports it.
 *
 * The rows are removed when the test file ends (the `afterAll` in `__tests__/setup/content.ts`), so a caller
 * has nothing to clean up.
 */

/** 0.0.4 and later have answer parts, 0.0.8 and 0.0.9 raise items by type; `__tests__/fixtures/content/derive-parts.mjs` says what each holds. */
export type FixtureSemver = '0.0.1-fixture' | '0.0.2-fixture' | '0.0.3-fixture' | '0.0.4-fixture' | '0.0.5-fixture' | '0.0.6-fixture' | '0.0.7-fixture' | '0.0.8-fixture' | '0.0.9-fixture';

const FIXTURE_ROOT = join(process.cwd(), '__tests__', 'fixtures', 'content');
const ROW_ID: Record<FixtureSemver, string> = {
  '0.0.1-fixture': 'fv_fixture_0_0_1',
  '0.0.2-fixture': 'fv_fixture_0_0_2',
  '0.0.3-fixture': 'fv_fixture_0_0_3',
  '0.0.4-fixture': 'fv_fixture_0_0_4',
  '0.0.5-fixture': 'fv_fixture_0_0_5',
  '0.0.6-fixture': 'fv_fixture_0_0_6',
  '0.0.7-fixture': 'fv_fixture_0_0_7',
  '0.0.8-fixture': 'fv_fixture_0_0_8',
  '0.0.9-fixture': 'fv_fixture_0_0_9',
};
const PUBLISHED_AT = new Date('2026-10-30T00:00:00Z');

/** The 78 question ids of v0.5.0, which both fixture versions hold, in file order. */
export const FIXTURE_QUESTION_IDS: readonly string[] = Object.values(
  (JSON.parse(readFileSync(join(FIXTURE_ROOT, '0.0.1-fixture', 'questionBank.json'), 'utf8')) as QuestionBankFile).stages,
)
  .flatMap((stage) => stage.modules)
  .flatMap((module) => module.questions)
  .map((question) => question.id);

/**
 * Sets the running content version and upserts its registry row, published, with the hash of its files.
 * Idempotent, and safe after `resetDb()`, which keeps `framework_versions`. The row is deleted after the last
 * test of the file.
 */
export async function useFixtureContent(semver: FixtureSemver): Promise<ContentRef> {
  setRunningFixture(semver);
  const id = ROW_ID[semver];
  rememberFixtureRow(id);
  const contentHash = computeVersionBundleHash(join(FIXTURE_ROOT, semver));
  await testDb.frameworkVersion.upsert({
    where: { id },
    create: { id, semver, contentHash, publishedAt: PUBLISHED_AT, status: 'published' },
    update: { semver, contentHash, status: 'published' },
  });
  return { contentVersionId: id, semver, contentHash };
}
