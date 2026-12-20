# MAK-AI RAI Platform

A web application in which a team keeps a responsible-AI record for an AI system it is building.
The team answers a set of questions at three stages of the work (pre-processing, in-processing
and post-processing), records a decision and its reasons for each question, attaches evidence,
raises findings, records a mitigation or an accepted risk for each finding, has each stage
reviewed and sealed, and issues documents built from that record: a data card, a model card, a
mitigation plan and a working report.

The platform is multi-tenant. Each organisation's records are isolated in the database by
row-level security. People join an organisation by invitation; there is no open sign-up.

The maintainers run it as an invitation-only service at <https://makrai.org>. A release is a git
tag of the form `vX.Y.Z`, and [`docs/releases/`](docs/releases/) has a note for each release from `v0.6.0` on.

## Content

The questions, risk areas and controls are data, not code. They live in versioned bundles under
`data/content/<version>/`, and `data/content/index.json` names the version the application
serves. Every recorded decision keeps the content version it was made against, so the older
bundles stay in the repository. A change to content is a new version, never an edit to a
published one ([ADR-0018](docs/adr/0018-versioned-content-directory.md)). The application
compares the content it is serving with the published record of that version. When the hash
differs, or the version is not marked published, the application refuses to save or withdraw a
decision, to preview or seal a review, and to build the working report, until the version is
published; the API answers 503 `content_not_published` (`resolveRunningContentVersion`,
`lib/data/framework.ts`). Pages that compare a sealed review with the present state make the same
check (`reviewStates`, `lib/data/reviews.ts`), and where it fails they show the application's error
page, "This page could not be loaded", in place of their content. The API route that issues a
document does not make the check: it reads the content versions that the sealed record names. The
published legal texts under `data/legal/` are versioned the same way: a change is a new version,
never an edit.

## Running it locally

You need Node 22 (`.nvmrc`), Docker with Compose, and git. Run every command from the repository
root.

```bash
npm ci
npx prisma generate
cp .env.example .env
npm run docker:up
```

`npm run docker:up` starts PostgreSQL 16 on `localhost:5432` with one database, `makrai`. The
tests use a second database, which you create once:

```bash
docker compose -f docker/docker-compose.yml exec -T postgres psql -U makrai -c 'CREATE DATABASE makrai_test'
```

Apply the migrations to both databases. They create roles and event triggers, so they connect as
the database owner:

```bash
npx prisma migrate deploy
DATABASE_URL="postgresql://makrai:makrai_dev_password@localhost:5432/makrai_test" npx prisma migrate deploy
```

Use `prisma migrate deploy`, as CI does. `npm run db:migrate` runs `prisma migrate dev`, which
replays the migrations into a shadow database and fails there, because one migration revokes
privileges on a table that a shadow database does not have.

Give the two restricted database roles their local passwords, create the platform administrator,
and start the application:

```bash
npm run db:provision
npm run db:seed
npm run dev
```

- `db:provision` sets the passwords of the `makrai_app` and `makrai_identity` roles. The
  migrations create those roles without a password, so that no credential is ever committed. The
  script reaches `psql` through `docker exec -i docker-postgres-1`, the container name Compose
  gives the database when it is started as above. Set `PSQL_CMD` to reach `psql` another way.
- `db:seed` needs `ADMIN_PASSWORD` set in `.env`. It refuses an empty value and never prints one.
- The application refuses to run when `APP_DATABASE_URL` or `IDENTITY_DATABASE_URL` is missing,
  or when either connects as a superuser. Copying `.env.example` satisfies both locally. Its
  database passwords are public development values and must never be used on a server.
- `npm run dev` serves <http://localhost:3000>. To run a production build locally instead
  (`npm run build`, then `npm start`), also set `AUTH_TRUST_HOST=true`; without it sign-in
  answers with an error.

## Checks

| Command | What it runs | What it needs |
| --- | --- | --- |
| `npm run lint` | ESLint, including the import rules that guard the data-access boundary | Nothing |
| `npm run typecheck` | `tsc --noEmit` | Nothing |
| `npm test` | The unit, integration and repository tests (Vitest) | `makrai_test`, migrated and provisioned |
| `E2E_PORT=<port> npm run test:e2e` | The end-to-end tests (Playwright, Chromium) | `npx playwright install chromium`. Set `E2E_PORT` to a free port; outside CI an unset value stops the run with a message. Playwright starts and owns the server, so do not start one first |
| `E2E_PORT=<port> npm run test:e2e:firefox` | The report focus tests in Firefox | As above, with `npx playwright install firefox` |
| `npm run build` | The production build | Nothing |
| `npm run test:security` | HTTP probes of a running application (`scripts/pen-test.mjs`): the removed sign-up route, the sign-in rate limit, injection attempts on an invitation link and one unsupported method. The lockout case skips unless `PENTEST_LOCKOUT_EMAIL` and `PENTEST_LOCKOUT_PASSWORD` name an account, the security-header case skips on the bare local port, and the three evidence-upload cases always skip, because their setup uses the sign-up route that no longer exists | An application serving on `localhost:3000`, or `TEST_URL` set to its address. Never point it at a live site. It is not part of `verify` or CI |

`npm run verify` runs lint, the Vitest suite and the build. It runs neither the type check nor
the end-to-end tests. CI runs all of them on every push and pull request
(`.github/workflows/ci.yml`).

One Vitest test fails in a checkout made outside the maintainers' workspace.
`__tests__/unit/vocabulary-generate.test.ts` looks for the document that `data/vocabulary.json`
and `lib/vocabulary/` were generated from. That document is not in this repository, and the test
fails when it finds neither the document nor `CI` in the environment; its message says so. Five
more tests in that file, the ones that read the document, are skipped. With `CI=1` the failing
test passes, and tests that otherwise skip without a tool (the PDF text check without
`pdftotext`, for one) fail instead.

The end-to-end tests write fixture accounts, organisations and content into the database `.env`
names, so point `.env` at a database you can discard. Outside CI Playwright starts the
development server. With `CI=1` it starts the production server, which needs `npm run build`
first and `AUTH_TRUST_HOST=true`. When `E2E_DB_CONTAINER` names the database container, the run
also stops and restarts that container to test a database outage; unset, that test is skipped
outside CI.

Some Vitest files need more than a bare checkout:

- Full history and tags. A group of repository tests compares test files with the git tag
  `stage-1-base`, so a shallow clone, or one fetched without tags, fails them.
- `pdftotext`, from the `poppler-utils` package, for the tests that read the text of a rendered
  PDF. CI installs it.
- `E2E_DB_CONTAINER`, set to the name of the database container (`docker-postgres-1` for the
  Compose database above). Two integration files run SQL scripts through `psql` inside that
  container with `docker exec`. One of them fails when the variable is unset; the other falls
  back to a `psql` on the host.
- Docker Compose, for the tests that check the Compose files with `docker compose config`. They
  start nothing, and they are skipped when Compose is not installed.

The integration tests share one database and run one file at a time. The test helpers refuse to
run against any database other than `makrai_test`. To point the tests at a database on another
port, set `TEST_DATABASE_URL`, `TEST_APP_DATABASE_URL` and `TEST_IDENTITY_DATABASE_URL`.

## How it is built

| Concern | Mechanism | Decision record |
| --- | --- | --- |
| Tenant isolation | PostgreSQL row-level security. Tenant reads and writes go through `withOrg` (`lib/data/tenant.ts`), which opens one transaction, sets a transaction-scoped setting that names the organisation, and runs as the restricted role `makrai_app`. Sign-in, invitations and organisation lookups use a second role, `makrai_identity`. Global reference data is a third lane. | [ADR-0001](docs/adr/0001-data-access-architecture.md), [ADR-0003](docs/adr/0003-framework-version-registry-third-lane.md), [ADR-0009](docs/adr/0009-identity-lane-role.md) |
| Authorisation | Application-side, and separate from isolation: `can(role, action)` over the matrix in `lib/authz/policy.ts`. Five organisation roles: owner, admin, assessor, reviewer, viewer. | [ADR-0001](docs/adr/0001-data-access-architecture.md) |
| Identity and sessions | NextAuth v5 with the credentials provider. The session asserts identity only; it carries no role or permission. | [ADR-0002](docs/adr/0002-identity-and-account-linking.md), whose status is still Proposed |
| Content | Versioned bundles, hashed and registered; a decision keeps its content version, and nothing is saved against content whose hash matches no published version. | [ADR-0003](docs/adr/0003-framework-version-registry-third-lane.md), [ADR-0018](docs/adr/0018-versioned-content-directory.md) |
| Records | Decisions, findings and reviews are stored as append-only versions. A sealed review can be checked against its hash. | [ADR-0012](docs/adr/0012-append-only-version-tables.md), [ADR-0013](docs/adr/0013-one-canonicaliser-module.md) |
| Evidence and files | Evidence files and issued PDFs are stored in PostgreSQL. | [ADR-0015](docs/adr/0015-files-stay-in-postgresql.md) |

The stack is Next.js (App Router), React, Prisma with the `pg` adapter, PostgreSQL 16, NextAuth
v5, `@react-pdf/renderer` for documents and Resend for mail. `package.json` holds the versions.

## Repository layout

| Path | Contents |
| --- | --- |
| `app/` | Next.js routes: `(public)/` pages that need no sign-in, `(gate)/` the pages a signed-in person must pass first, `(authenticated)/` the product, `api/` the HTTP interface |
| `components/` | React components, grouped by the part of the product they serve |
| `lib/` | Server and shared logic. `lib/data/` holds the data-access lanes, `lib/authz/` the permission matrix, `lib/auth/` sign-in and sessions |
| `data/` | Content bundles (`content/`), legal texts (`legal/`), document field maps and reference data |
| `prisma/` | The schema, the migrations and the administrator seed |
| `__tests__/` | Vitest suites: `unit/`, `integration/`, `authz/`, `content/`, `engine/`, and `lint/`, which checks the repository itself |
| `e2e/` | Playwright tests |
| `docker/` | The development and production Compose files, the Dockerfile and the nginx configuration |
| `ops/host/` | Scripts and timers that run on the production host |
| `scripts/` | Developer and operator tools |
| `notebooks/` | The technical notebooks the product links to, and their checks |
| `docs/` | Decision records, runbooks, release notes and record formats; start at [`docs/README.md`](docs/README.md) |

## More

- [`CONTRIBUTING.md`](CONTRIBUTING.md): the checks a change passes, the data-access rule and the
  commit convention.
- [`SECURITY.md`](SECURITY.md): how to report a vulnerability.
- [`docs/adr/`](docs/adr/): the architecture decisions and why they were made.
- [`docs/runbooks/`](docs/runbooks/): deployment, backup and restore, staging and troubleshooting.

## Licence

Apache License 2.0. See [`LICENSE`](LICENSE).
