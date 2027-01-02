import { testDb } from './db';

/**
 * Makes `semver` the only published content version of the test database, for a test that reads an earlier version as the running
 * one, and returns what puts the statuses back. The registry keeps every row: a release's migration changes the same column.
 */
export async function publishOnly(semver: string): Promise<() => Promise<void>> {
  const before = await testDb.frameworkVersion.findMany({ select: { id: true, status: true } });
  const set = async (ids: string[], status: string) => { await testDb.frameworkVersion.updateMany({ where: { id: { in: ids } }, data: { status } }); };
  const { id } = await testDb.frameworkVersion.findUniqueOrThrow({ where: { semver }, select: { id: true } });
  await set(before.filter((v) => v.id !== id && v.status === 'published').map((v) => v.id), 'deprecated');
  await set([id], 'published');
  return async () => { for (const v of before) await set([v.id], v.status); };
}
