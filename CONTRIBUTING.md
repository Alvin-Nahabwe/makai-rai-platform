# Contributing

Read `README.md` first. It says what the platform does, how to run it locally and what each check
needs. The code is licensed Apache-2.0 (`LICENSE`). This file states the rules a change has to
meet.

## 1. Setting up

Follow "Running it locally" in `README.md`. It covers Node 22, the Docker PostgreSQL, the
second database `makrai_test`, the migrations, the two restricted database roles and the platform
administrator. Use `prisma migrate deploy` as that section shows; `npm run db:migrate` fails on
this repository's migrations. The procedures in `docs/runbooks/` are for the production and staging
hosts, not for a development machine.

## 2. Checks a change passes before it is proposed

| Command | Runs | Needs |
| --- | --- | --- |
| `npm run lint` | `eslint`, including this repository's own import-boundary rules (§4 below) | Nothing |
| `npm run typecheck` | `tsc --noEmit` | Nothing |
| `npm test` | `vitest run` | `makrai_test` migrated and provisioned |
| `E2E_PORT=<port> npm run test:e2e` | `playwright test --project=chromium --project=outage` | `npx playwright install chromium`. Set `E2E_PORT` to a free port; outside CI an unset value stops the run with a message. Playwright starts and owns the server, so do not start one yourself first |
| `E2E_PORT=<port> npm run test:e2e:firefox` | `playwright test --project=firefox-focus`, with `E2E_BROWSER_CHANNEL` emptied | As `test:e2e`, with Playwright's Firefox installed |

`npm run verify` runs `npm run lint && npm run test && npm run build` in one command. It runs
neither `typecheck` nor the end-to-end suite. `.github/workflows/ci.yml` gives every push and pull
request two checks that gate the result, `lint, typecheck, test, build` and `e2e`, both against a
real PostgreSQL with the migrations applied and the roles provisioned. Each passes only when every
shard of its tests (`unit (shard N/3)`, `e2e (shard N/5)`) passed.

## 3. Passing tests is not "done"

A change is done when it has been seen to work in the running application, in a real browser. A
green suite, a clean type check and a successful build are inputs to that judgement and do not
replace it. Drive the change through the app, by hand or with Playwright, and say in the pull
request what you verified that way and what you did not. Run the checks again after your last
edit: an earlier run says nothing about the current state.

## 4. The tenancy rule you are most likely to break

Each organisation's data is isolated by PostgreSQL row-level security, not by application
filtering, and that boundary holds only if every read and write goes through one door.
**Application code reaches tenant data only through `withOrg`** (`lib/data/tenant.ts`), which
opens one interactive transaction, sets a transaction-scoped setting that identifies the
organisation, and runs as the restricted `makrai_app` role. Never reach tenant tables through a
Prisma client of your own. Identity data that belongs to no tenant has its own lane, `identityDb`
(`lib/data/identity.ts`); global reference data is a third (ADR-0003). `withOrg` takes an
`OrgContext`, which is trustworthy only when one of the `requireOrgContext*` functions in
`lib/auth/context.ts` made it. `createOrgContext` is exported but is not yours to call.

`eslint.config.mjs` enforces this in three parts:

- One `no-restricted-imports` block covers `app/**/*.{ts,tsx}` and `lib/**/*.{ts,tsx}` and carries
  three ban groups at once: any import of a `db` module (`@/lib/db`, `**/lib/db`, `**/db`, `./db`,
  `../db`, relative spellings included); the `auth` named export from `lib/auth` (use
  `requireIdentity()` instead, ADR-0002); and `createOrgContext` from `lib/data/tenant`. That rule
  sees static `import` declarations only, so a parallel `no-restricted-syntax` rule bans the
  `import()` and `require()` forms of `db` and `auth`.
- Four narrower `files` overrides grant the sanctioned exemptions: `lib/data/**` may import a `db`
  module and `auth` with a static `import`; `lib/data/tenant.ts` is exempt from all three groups; `lib/auth/identity.ts`
  may import `auth`; `lib/auth/context.ts` may import `createOrgContext`. The `tenant.ts`
  override switches the rule off. Each of the other three restates the groups that still apply,
  because ESLint flat config replaces a rule's options per matching config object; it does not
  merge them.
- That replacement behaviour once removed the `db` and `auth` bans while `npm run lint` still
  reported no problems. So `__tests__/lint/effective-config.test.ts` pins the resolved config read
  from `npx eslint --print-config`, not the source text, and
  `__tests__/integration/port-completeness.test.ts` searches the tree for any file outside
  `lib/data/` that imports a `db` module. No `lib/db` module exists today; the ban keeps it from
  returning.

## 5. Commit messages

`docs/COMMIT_CONVENTION.md` is the full convention. It fixes the eight allowed types and the
closed set of scopes, and works through examples from this repository's own history, bad ones
with rewrites included. Its two hard rules:

1. **The subject is one line of at most 72 characters and contains no identifier**: no register
   or decision ID (`D-nnn`, `O-nn`), no checkpoint code (`C1` to `C6`), no "Task N", no "round N". Put those in the body or in a `Refs:` or `ADR:`
   trailer.
2. **Describe the change, never the doing of the change.** No first person, no account of who
   did what in which order, no quoted conversation, and no path under a gitignored directory,
   because nobody else can open it. Naming a method as evidence a reader can check again is fine.

## 6. Say what you decided not to do

When a change deliberately leaves something undone (a deferral, an accepted risk, a known bug),
say so in the pull request description, with the reason and the condition under which it should
be picked up. "Later" is not a condition. The maintainers keep their own register of these
outside this repository and will add yours to it.

## 7. Architecture decisions

`docs/adr/README.md` documents the process and holds the index. Write an ADR when a decision
shapes how components interact or where a responsibility lives, is expensive to reverse (schema
shape, tenancy model, auth strategy, API surface), has a plausible alternative a future reader
would otherwise argue again, or was contested and resolved, in which case record why the losing
option lost. Routine implementation choices with an obvious default do not need one. Files are
named `NNNN-short-kebab-title.md`, numbered in sequence, with sections Context · Decision ·
Consequences (positive and negative/accepted) · Alternatives rejected · References; status is one
of `Proposed`, `Accepted`, `Superseded by ADR-NNNN`, `Superseded in part by ADR-NNNN`,
`Deprecated`. **An ADR is never edited to change its decision.** Supersede it with a new record
and update the old one's status, so the record of what the project used to believe survives.
