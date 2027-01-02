import { readFileSync } from 'node:fs';
import path from 'node:path';
import { contentRootOf } from './contentRoot';

/**
 * The content version the server of playwright.config.ts runs, from the index of the fixture content it serves. A save a spec
 * sends itself names it, as the page's own save does: the server refuses an answer to another version. The server of
 * playwright.perf-content.config.ts serves the real content, and its spec sends no save of its own.
 */
const ROOT = path.join(process.cwd(), '__tests__', 'fixtures', 'content');
const INDEX = path.join(contentRootOf(process.env.E2E_CONTENT, ROOT), 'index.json');

export const RUNNING_SEMVER = (JSON.parse(readFileSync(INDEX, 'utf8')) as { running: string }).running;
