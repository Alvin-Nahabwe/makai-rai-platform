import path from 'node:path';

/** The content each value of E2E_CONTENT serves: a folder of the fixture content that holds only an index.json and links. */
const RUNNING: Readonly<Record<string, string>> = { areas: 'running-0.0.3', parts: 'running-0.0.5', typed: 'running-0.0.8' };

/** Where the live server reads its content. An unknown value is refused, because the suite would run on other content without a word. */
export function contentRootOf(value: string | undefined, fixtures: string): string {
  if (value === undefined || value === '') return fixtures;
  if (!Object.hasOwn(RUNNING, value)) throw new Error(`E2E_CONTENT=${value} is not one of ${Object.keys(RUNNING).join(', ')}`);
  return path.join(fixtures, RUNNING[value]!);
}
