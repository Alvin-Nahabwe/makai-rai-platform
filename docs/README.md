# Documentation

Everything in this directory describes the software in this repository: how it is designed, how
it is operated, what each release changed, and the conventions a contributor follows.

The maintainers' working material (planning notes, review records and their register of deferred
work) is kept outside this repository.

## Architecture decisions

[`adr/README.md`](adr/README.md) says when a decision record is required, gives the format and
indexes every record with its status. Read the records below before changing how data is reached
or how content is versioned.

| Record | Decides |
| --- | --- |
| [`adr/0001-data-access-architecture.md`](adr/0001-data-access-architecture.md) | Tenant isolation is enforced by PostgreSQL row-level security, keyed on a transaction-scoped setting. Application code never filters by organisation id a second time. |
| [`adr/0002-identity-and-account-linking.md`](adr/0002-identity-and-account-linking.md) | How accounts, credentials and organisation membership relate, and what a session asserts. |
| [`adr/0003-framework-version-registry-third-lane.md`](adr/0003-framework-version-registry-third-lane.md) | Content versions are registered and hash-pinned in a third data-access lane. |
| [`adr/0009-identity-lane-role.md`](adr/0009-identity-lane-role.md) | Sign-in and invitations connect as their own restricted database role. |
| [`adr/0012-append-only-version-tables.md`](adr/0012-append-only-version-tables.md) | Records are stored as append-only versions; current state is derived. |
| [`adr/0018-versioned-content-directory.md`](adr/0018-versioned-content-directory.md) | Content lives in versioned directories; a published version is never edited. |
| [`adr/0021-no-agent-access-to-production.md`](adr/0021-no-agent-access-to-production.md) | No AI session reaches the production host or its data. |

## Operations

| Document | Covers |
| --- | --- |
| [`runbooks/deployment.md`](runbooks/deployment.md) | Provisioning the host, deploying a release, monitoring and operator access. |
| [`runbooks/backup-restore.md`](runbooks/backup-restore.md) | Backups and restore. |
| [`runbooks/staging.md`](runbooks/staging.md) | Setting up and running a staging host. |
| [`runbooks/troubleshooting.md`](runbooks/troubleshooting.md) | Diagnosing a running system. |
| [`runbooks/runs/README.md`](runbooks/runs/README.md) | How a runbook command's recorded run, or its "Not run" mark, is kept. |
| [`../ops/host/README.md`](../ops/host/README.md) | The scripts and timers installed on the host. |

A runbook command added or changed after 13 November 2026 carries its recorded run or the words
"Not run". Older commands have no record either way. `runbooks/command-runs.json` holds that
state.

## Releases

[`releases/`](releases/) holds one file per release from `v0.6.0`, with what changed and what an
operator must do. `releases/release-waivers.json` and `releases/claims-markers.md` are read by
the repository's own tests.

## Record formats

[`formats/`](formats/) holds the schemas and test vectors for the formats the platform writes: a
stage review's seal and the team export.

## Content

[`content/`](content/) holds the review records behind each content version: the question sets,
the in-app texts, the notebooks, the document templates and the field maps.

## Design

[`../DESIGN.md`](../DESIGN.md) describes the design system: tokens, components and icons.
[`design/screens/`](design/screens/) holds the reference screenshots it cites.

## Security and accessibility

- [`../SECURITY.md`](../SECURITY.md): how to report a vulnerability.
- [`security/2026-08-10-registration-rate-limit-threat-derivation.md`](security/2026-08-10-registration-rate-limit-threat-derivation.md):
  a threat derivation for the registration rate limit, written in August 2026 when sign-up was
  open. Sign-up has since been removed, so it is kept as a record.
- [`accessibility/screen-reader-walk-v0.6.0.md`](accessibility/screen-reader-walk-v0.6.0.md): the
  sheet for the screen-reader walk of release 0.6.0.

## Contributing

- [`../CONTRIBUTING.md`](../CONTRIBUTING.md): setup, the checks a change must pass and the
  tenancy rule most likely to be broken.
- [`COMMIT_CONVENTION.md`](COMMIT_CONVENTION.md): the commit message format and what does not
  belong in one.

## Historical

- [`VISION_AND_PLAN.md`](VISION_AND_PLAN.md): the product vision and build plan as written in
  July and August 2026. It describes an earlier product and is kept as a record. `README.md`
  describes the product as it is.
