/**
 * The one registry of append-only tables in the schema code (NFR-INT-01 target). Each
 * refuses UPDATE, DELETE and TRUNCATE for every role, the owner included, also in replica
 * mode, through the refusal triggers of the migrations (`record_refuse_change()`), or, for `integrity_log`, its own
 * `integrity_log_append_only` trigger. A row of `project_facts` goes with its project, when that is
 * deleted, and in no other way.
 *
 * `__tests__/integration/v060-append-only.test.ts` diffs this list against a second copy
 * written out in that test and against the triggers pg_trigger holds, so a table cannot be
 * added to one and not the others. `resetDb()` (`__tests__/helpers/db.ts`) and the
 * FR-AUTHZ-03 test (`__tests__/integration/authz-db-policies.test.ts`) read it.
 * Not `framework_versions`: its `status` may move to deprecated (SRS 5.1).
 */
export const APPEND_ONLY_TABLES: readonly string[] = Object.freeze([
  'organization_agreements',
  'platform_events',
  'organisation_events',
  'decision_versions',
  'decision_evidence',
  'mitigation_evidence',
  'findings',
  'finding_lines',
  'finding_events',
  'mitigation_versions',
  'accepted_risks',
  'item_decisions',
  'action_confirmations',
  'project_facts',
  'end_notice_log',
  'stage_reviews',
  'seals',
  'issued_documents',
  'issued_document_seals',
  'issued_document_sources',
  'document_events',
  'reminder_log',
  'tombstones',
  'request_receipts',
  'evidence',
  'evidence_blobs',
  'consent_records',
  'integrity_log',
]);
