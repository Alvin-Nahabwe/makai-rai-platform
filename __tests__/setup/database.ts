import { readFileSync } from 'node:fs';
import { Client } from 'pg';
import type { TestProject } from 'vitest/node';

/**
 * Vitest global setup (registered in vitest.config.ts): one look at the test database before any file runs. With the
 * database stopped, a full run used to print over a hundred failed files and nothing that named the cause. Now it stops
 * at once with one line. A run whose files need no database is not stopped.
 */

/**
 * Whether a test file uses the test database: it imports the database helper, or it opens its own connection to the
 * address in `process.env.DATABASE_URL`. A file that only imports a helper which could use the database is not one.
 */
export function needsDatabase(file: string): boolean {
  return /helpers\/db['"]|connectionString: process\.env\.DATABASE_URL/.test(readFileSync(file, 'utf8'));
}

/** One line saying what is wrong with the test database at `url` and what to do, or null when it answers. Never the password. */
export async function databaseProblem(url: string, container = process.env.E2E_DB_CONTAINER): Promise<string | null> {
  const { host, pathname } = new URL(url);
  const client = new Client({ connectionString: url, connectionTimeoutMillis: 5000 });
  client.on('error', () => undefined); // a server that goes away after answering is the tests' to report
  try {
    await client.connect();
    await client.query('SELECT 1');
    return null;
  } catch (e) {
    const code = e instanceof Error && 'code' in e && typeof e.code === 'string' ? e.code : 'no answer in 5 seconds';
    const where = `The test database ${pathname.slice(1)} on ${host}`;
    // A five-character code is the server's own: it is running and refused, so starting it changes nothing.
    if (/^[0-9A-Z]{5}$/.test(code)) return `${where} refused the connection (${code}). See "Running it locally" in README.md.`;
    return `${where} does not answer (${code}). Start it with: ${container ? `docker start ${container}` : 'npm run docker:up'}`;
  } finally {
    await client.end().catch(() => undefined);
  }
}

/** The file names of the command line without the line number a name may carry (`some.test.ts:12`), which matches no file. */
export function filesNamed(patterns: readonly string[] | undefined): string[] | undefined {
  return patterns?.map((p) => p.replace(/:\d+$/, ''));
}

export default async function setup(project: TestProject): Promise<void> {
  // The file names given on the command line. Vitest keeps them on a member its types leave out; without it every file counts.
  const { filenamePattern } = project.vitest as unknown as { filenamePattern?: string[] };
  const { testFiles } = await project.globTestFiles(filesNamed(filenamePattern));
  if (!testFiles.some((f) => needsDatabase(f))) return;
  const problem = await databaseProblem(String(project.config.env.DATABASE_URL));
  if (problem === null) return;
  // Not a thrown error: Vitest prints "No test files found" above one, which names the wrong cause.
  console.error(problem);
  process.exit(1);
}
