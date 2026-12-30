import { parseFindingSource } from '@/lib/findings/source';
import type { Prisma } from '@prisma/client';
import { assertTypedFindings } from '@/lib/data/typedOnly';
import { assertCan, type OrgContext, type TenantTx } from '@/lib/data/tenant';
import { STAGES, type Actor, type CalendarDate, type FieldError, type MitigationStatus, type Stage, type WriteOutcome } from '@/types/record';
import type { FindingView, RaiseTeamFindingRequest } from '@/types/api';
import { ValidationFailed } from '@/lib/http/errors';
import { idempotentWrite, isRequestId } from '@/lib/data/idempotency';
import { assertProjectWritable } from '@/lib/data/projectGuard';
import { loadRecords } from '@/lib/data/findingRecords';
import { userRefs } from '@/lib/data/views';
import { runningContent } from '@/lib/content/loader';
import { FINDING_MESSAGES, isCalendarDate, TEXT_MAX, textLength } from '@/lib/findings/validate';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import { REPORT_FIELDS_COPY } from '@/lib/findings/report/copy';
import { eatDate, isOverdue } from '@/lib/followup/overdue';
import { logSecurityEvent } from '@/lib/security-logger';

/**
 * Team findings (SRS 4 FR-FND-02): a finding a member raises about a stage,
 * optionally one risk area and optionally the question and decision version it concerns (IC-8). A team finding linked to a
 * question never counts as that question's shortfall finding (FR-FND-01): `openShortfallForQuestion` reads `source =
 * 'shortfall'` only. Row-level security scopes every read and write to the context's organisation, and the question link is
 * checked against the project and the running content, so a link cannot point at another project's version.
 */

/** FR-FND-02: a team finding's title is 1 to 200 characters; its description 1 to 4,000. */
export const TEAM_TITLE_MAX = 200;
/** Who reported it, and how it arrived. */
export const REPORT_TEXT_MAX = 200;

/**
 * The texts of the three links (7.4.2 S-14 and `FINDINGS_COPY.fields`). One fixed sentence each for a missing object,
 * an object of another stage, project or question, and a malformed id alike, and never the id itself: a body-named foreign
 * object answers the same 422 as a nonexistent one (no oracle).
 */
export const TEAM_FINDING_MESSAGES = Object.freeze({
  title: FINDINGS_COPY.fields.title,
  description: FINDINGS_COPY.fields.description,
  stage: FINDINGS_COPY.fields.stage,
  riskArea: FINDINGS_COPY.fields.riskArea,
  questionId: FINDINGS_COPY.fields.questionId,
  decisionVersionId: FINDINGS_COPY.fields.decisionVersionId,
});

/** A lone UTF-16 surrogate cannot be carried by UTF-8; NUL cannot be stored in a PostgreSQL text column (as lib/findings/validate.ts). */
const NOT_STORABLE = /\u0000|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
const clean = (s: string): string => s.trim().normalize('NFC');
const isString = (v: unknown): v is string => typeof v === 'string';
const isStage = (v: unknown): v is Stage => isString(v) && (STAGES as readonly string[]).includes(v);
/** null, or a non-empty string the database can store. */
const isNullableId = (v: unknown): v is string | null => v === null || (isString(v) && v !== '' && !NOT_STORABLE.test(v));

function textError(v: unknown, field: string, max: number, missing: string): FieldError | null {
  if (!isString(v) || textLength(v) === 0) return { field, message: missing };
  const n = textLength(v);
  if (n > max) return { field, message: FINDING_MESSAGES.tooLong(n, max) };
  if (NOT_STORABLE.test(v)) return { field, message: FINDING_MESSAGES.notStorable };
  return null;
}

/** Who outside the team reported the finding; undefined where the body names no report. The day is checked against today by the service. */
function reportOf(v: unknown, errors: FieldError[]): RaiseTeamFindingRequest['reported'] {
  if (v === undefined) return undefined;
  const { by, how: h, on: o } = (typeof v === 'object' && v !== null ? v : {}) as Record<string, unknown>;
  const [how, on] = [h ?? null, o ?? null];
  for (const e of [textError(by, 'reportedBy', REPORT_TEXT_MAX, REPORT_FIELDS_COPY.reportedBy), how === null ? null : textError(how, 'reportedHow', REPORT_TEXT_MAX, FINDING_MESSAGES.body)]) if (e) errors.push(e);
  if (on !== null && !isCalendarDate(on)) errors.push({ field: 'reportedOn', message: REPORT_FIELDS_COPY.reportedOn });
  return { by: isString(by) ? clean(by) : '', how: isString(how) ? clean(how) : null, on: on as CalendarDate | null };
}

/**
 * The shape and length check of the body of `POST /api/v1/orgs/[slug]/projects/[id]/findings`, in body order, every
 * faulty field named in one `ValidationFailed`. Returns a
 * new object of exactly the request type's keys with the texts trimmed and in NFC, the form their length was checked in, so
 * a stray body field reaches neither the digest nor a row. The rules that need the database (the question, the version and
 * the area against the project and the running content) are the service's.
 */
export function parseRaiseTeamFinding(body: unknown): RaiseTeamFindingRequest {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new ValidationFailed([{ field: 'body', message: FINDING_MESSAGES.body }]);
  }
  const b = body as Record<string, unknown>;
  const errors: FieldError[] = [];
  if (!isRequestId(b.requestId)) errors.push({ field: 'requestId', message: FINDING_MESSAGES.requestId });
  if (!isStage(b.stage)) errors.push({ field: 'stage', message: TEAM_FINDING_MESSAGES.stage });
  for (const e of [textError(b.title, 'title', TEAM_TITLE_MAX, TEAM_FINDING_MESSAGES.title), textError(b.description, 'description', TEXT_MAX, TEAM_FINDING_MESSAGES.description)]) if (e) errors.push(e);
  for (const f of ['riskArea', 'questionId', 'decisionVersionId'] as const) {
    if (!isNullableId(b[f])) errors.push({ field: f, message: TEAM_FINDING_MESSAGES[f] });
  }
  const reported = reportOf(b.reported, errors);
  if (errors.length > 0) throw new ValidationFailed(errors);
  return {
    requestId: b.requestId as string, stage: b.stage as Stage, title: clean(b.title as string), description: clean(b.description as string),
    riskArea: b.riskArea as string | null, questionId: b.questionId as string | null, decisionVersionId: b.decisionVersionId as string | null,
    ...(reported !== undefined && { reported }),
  };
}

const day = (d: Date): CalendarDate => d.toISOString().slice(0, 10);

/** The view of one finding of the transaction's organisation as it stands: a repeat of the raise answers with what became of it since. */
async function teamFindingView(tx: TenantTx, findingId: string): Promise<FindingView> {
  const [record] = await loadRecords(tx, { id: findingId });
  if (record === undefined) throw new Error(`teamFindings: finding ${findingId} was not read back`);
  const { finding: f, current, state } = record;
  const people = await userRefs(tx, [f.raisedById]);
  const today = eatDate(new Date());
  const open = current.filter((m) => m.status === 'planned' || m.status === 'in_progress');
  const raisedBy = people.get(f.raisedById);
  // Accounts are scrubbed, never deleted (FR-EXP-03), so the person who just raised it has a row; ids only in the message (NFR-PRIV-03).
  if (raisedBy === undefined) throw new Error(`teamFindings: finding ${findingId} names user ${f.raisedById}, which has no account row`);
  return {
    id: f.id, projectId: f.projectId, stage: f.stage as Stage, source: parseFindingSource(f.source), questionId: f.questionId,
    decisionVersionId: f.decisionVersionId, riskArea: f.riskArea, title: f.title, description: f.description,
    raisedBy, raisedAt: f.raisedAt.toISOString(), state, openMitigations: open.length, hasNoMitigation: open.length === 0,
    overdueMitigations: current.filter((m) => isOverdue({ status: m.status as MitigationStatus, dueDate: day(m.dueDate) }, state, today)).length,
  };
}

/** The links the request names, checked inside the transaction: every refusal is one of three fixed field texts (no id echoed). */
async function checkLinks(tx: TenantTx, projectId: string, req: RaiseTeamFindingRequest): Promise<void> {
  const content = runningContent();
  const errors: FieldError[] = [];
  if (req.questionId !== null && content.questions.get(req.questionId)?.stage !== req.stage) {
    errors.push({ field: 'questionId', message: TEAM_FINDING_MESSAGES.questionId });
  }
  if (req.riskArea !== null && content.areas.get(req.riskArea)?.stage !== req.stage) {
    errors.push({ field: 'riskArea', message: TEAM_FINDING_MESSAGES.riskArea });
  }
  if (req.decisionVersionId !== null) {
    // A version needs its question, and is a version of that question in this project (a project of another organisation is invisible under RLS).
    const version = req.questionId === null ? null : await tx.decisionVersion.findFirst({
      where: { id: req.decisionVersionId, projectId, questionId: req.questionId }, select: { id: true },
    });
    if (version === null) errors.push({ field: 'decisionVersionId', message: TEAM_FINDING_MESSAGES.decisionVersionId });
  }
  if (req.reported?.on != null && req.reported.on > eatDate(new Date())) errors.push({ field: 'reportedOn', message: REPORT_FIELDS_COPY.reportedOnLater });
  if (errors.length > 0) throw new ValidationFailed(errors);
}

/**
 * Raise a team finding (FR-FND-02), retry-safe by request id and digest (`idempotentWrite` on
 * `findings`). In one transaction: the project is writable (else 404, or 409 `project_archived`, FR-PRJ-03), the request is
 * valid (title 1 to 200, description 1 to 4,000, a stage, any question, version and area linked as above, and a report from outside that is not dated later than today, else 422), and
 * the finding is inserted with source `team`, raised by the acting account. `FINDING_RAISED` is logged after the commit,
 * never for a replay, with ids only (NFR-OBS-01, NFR-PRIV-03).
 */
export async function raiseTeamFinding(
  ctx: OrgContext, actor: Actor, a: RaiseTeamFindingRequest & { projectId: string }, digest: string,
): Promise<WriteOutcome<FindingView>> {
  assertCan(ctx, 'finding:raise');
  const req = parseRaiseTeamFinding(a);
  const outcome = await idempotentWrite(ctx, {
    table: 'findings', requestId: req.requestId, digest, actorUserId: actor.userId, replay: teamFindingView,
    write: async (tx) => {
      await assertProjectWritable(tx, a.projectId);
      await checkLinks(tx, a.projectId, req);
      if (req.reported != null) assertTypedFindings();
      const data: Prisma.FindingUncheckedCreateInput = {
        orgId: ctx.orgId, projectId: a.projectId, stage: req.stage, source: 'team', questionId: req.questionId,
        decisionVersionId: req.decisionVersionId, riskArea: req.riskArea, title: req.title, description: req.description,
        reportedBy: req.reported?.by ?? null, reportedHow: req.reported?.how ?? null, reportedOn: req.reported?.on == null ? null : new Date(`${req.reported.on}T00:00:00.000Z`),
        raisedById: actor.userId, requestId: req.requestId, requestDigest: digest,
      };
      const created = await tx.finding.create({ data, select: { id: true } });
      return teamFindingView(tx, created.id);
    },
  });
  if (!outcome.replayed) {
    logSecurityEvent('FINDING_RAISED', 'info', {
      userId: actor.userId, details: { orgId: ctx.orgId, projectId: a.projectId, findingId: outcome.value.id, source: 'team' },
    });
  }
  return outcome;
}
