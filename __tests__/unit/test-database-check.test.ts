import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { databaseProblem, needsDatabase } from '../setup/database';

const at = (p: string) => path.resolve(__dirname, '..', p);

describe('the look at the test database before a run', () => {
  it('names a stopped database and the command that starts it, in one line and without the password', async () => {
    const url = 'postgresql://makrai:secret_word@127.0.0.1:1/makrai_test';
    expect(await databaseProblem(url, '')).toBe('The test database makrai_test on 127.0.0.1:1 does not answer (ECONNREFUSED). Start it with: npm run docker:up');
    expect(await databaseProblem(url, 'my-postgres')).toContain('Start it with: docker start my-postgres');
  });

  it('knows a file that uses the database, through the helper or by its address', () => {
    expect(needsDatabase(at('integration/password-reset.test.ts'))).toBe(true);
    expect(needsDatabase(at('unit/password-policy.test.ts'))).toBe(true);
    expect(needsDatabase(at('integration/auditlog-rows-query.test.ts'))).toBe(true);
  });

  it('does not stop a run of a file that needs none', () => {
    expect(needsDatabase(at('unit/email-send.test.ts'))).toBe(false);
    expect(needsDatabase(at('unit/content-loader.test.ts')), 'imports a helper that could').toBe(false);
    expect(needsDatabase(at('integration/health.test.ts'))).toBe(false);
    expect(needsDatabase(at('lint/comment-labels.test.ts'))).toBe(false);
  });
});
