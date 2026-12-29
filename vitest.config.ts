import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['__tests__/**/*.{test,spec}.{js,jsx,ts,tsx}'],
    globals: true,
    // Looks at the test database once, before any file runs, and stops the run with one line when it is not there.
    globalSetup: ['__tests__/setup/database.ts'],
    // Replaces lib/content/root with the fixture content bundle in every test file, and
    // lib/legal/registry with the stub legal texts the fixture accounts accept (FR-ACC-04).
    setupFiles: ['__tests__/setup/content.ts', '__tests__/setup/legal.ts'],
    /**
     * Integration tests share one Postgres database and call resetDb(), which
     * issues TRUNCATE ... CASCADE. With file-level parallelism one file's
     * truncate deletes rows another file just created. Serialising is the
     * simplest fix — the whole suite runs in ~2s.
     */
    fileParallelism: false,
    env: {
      NODE_ENV: 'test',
      DATABASE_URL:
        process.env.TEST_DATABASE_URL ??
        'postgresql://makrai:makrai_dev_password@localhost:5432/makrai_test',
      APP_DATABASE_URL:
        process.env.TEST_APP_DATABASE_URL ??
        'postgresql://makrai_app:app_dev_password@localhost:5432/makrai_test',
      // The identity lane (ADR-0009): lib/data/identity.ts and lib/data/preauth.ts.
      // `identity_dev_password` is scripts/provision-app-db-role.sh's dev default,
      // provisioned only with ALLOW_DEV_DB_PASSWORD=1 (`npm run db:provision`, CI).
      IDENTITY_DATABASE_URL:
        process.env.TEST_IDENTITY_DATABASE_URL ??
        'postgresql://makrai_identity:identity_dev_password@localhost:5432/makrai_test',
      // requireAuthSecret() (lib/auth/secret.ts) throws when NEXTAUTH_SECRET is unset or
      // empty, and production requires it. Setting it here keeps the test environment the
      // same as production in that respect. A dummy value, not a real secret: it only has
      // to be a non-empty string requireAuthSecret() accepts.
      NEXTAUTH_SECRET: 'vitest-test-only-secret-not-for-any-real-use',
      // Production and CI both set this, so the tests must too. Invitation links are built
      // from it: behind nginx the request origin is the container id, a host that exists
      // only inside the Docker network, and `lib/publicOrigin.ts` throws rather than guess.
      //
      // A recognisable, obviously-fake origin: an assertion that accidentally
      // matches it should read as a test artefact, not as a real domain.
      NEXTAUTH_URL: 'https://vitest.example.invalid',
    },
  },
  resolve: { alias: { '@': path.resolve(__dirname, '.') } },
});
