import { AppError } from '@/lib/http/errors';
import { AREA_LINE_REFUSED_CAUSES } from '@/lib/http/supportReference';
import { databaseErrorParts } from '@/lib/data/pgErrors';

/**
 * A database refusal of an area finding or its line (lib/data/areaFindings.ts `raiseAreaLine`). None can happen on the save's
 * path, which holds the area key and writes only what the checks allow, so one that does is a bug: it is answered as the
 * named 500 `area_line_refused`, its log line says which refusal it was in fixed words (`logCause`, kept by
 * lib/http/supportReference.ts `logRequestFailure` only when it is in `AREA_LINE_REFUSED_CAUSES`), and the original error
 * stays on `cause` for a debugger. The database's own message carries ids, so it is matched, never copied.
 */

/** The person's text, in the pattern of the other 500s that name a reference (lib/data/export.ts `integrity_failure`). */
export const AREA_LINE_REFUSED_TEXT =
  'Your decision was not saved because its finding could not be recorded. Write to MAK-AI and give the reference shown with this message.';

export class AreaLineRefusedError extends AppError {
  constructor(readonly logCause: string, cause: unknown) {
    super(500, 'area_line_refused', AREA_LINE_REFUSED_TEXT);
    this.cause = cause;
  }
}

/** The eight refusals of the `finding_lines_check_refs` trigger (migration 20261230100000_findings_by_type), by their fixed wording. */
const CHECK_REFS: ReadonlyArray<[RegExp, string]> = [
  [/^finding_lines: area finding \S+ not found$/, 'area_finding_not_found'],
  [/^finding_lines: finding \S+ is not an area finding$/, 'not_area_finding'],
  [/^finding_lines: finding \S+ is of another type$/, 'other_type'],
  [/^finding_lines: finding \S+ is about another question$/, 'other_question'],
  [/^finding_lines: area finding \S+ is of another project or stage$/, 'area_finding_scope'],
  [/^finding_lines: decision version \S+ not found$/, 'version_not_found'],
  [/^finding_lines: decision version \S+ is of another project, stage or question$/, 'version_scope'],
  [/^finding_lines: decision version \S+ is not a Partly or Not yet save$/, 'version_status'],
];
const REFUSAL_STATES: ReadonlySet<string> = new Set(['23503', '23505', '23514', '42501']);

/**
 * The fixed cause of a refusal (SQLSTATE 23503 foreign key, 23514 check, 23505 unique, 42501 privilege, or Prisma P2003 with
 * no adapter cause), always one of `AREA_LINE_REFUSED_CAUSES`; null for any other error, which is rethrown as it is.
 */
export function classifyAreaWriteRefusal(e: unknown): string | null {
  const parts = databaseErrorParts(e);
  if (parts === null) {
    const code = typeof e === 'object' && e !== null ? (e as { code?: unknown }).code : undefined;
    return code === 'P2003' ? '23503:unrecognised' : null;
  }
  const { state, message, index } = parts;
  if (!REFUSAL_STATES.has(state)) return null;
  if (state === '42501') return '42501:insufficient_privilege';
  const branch = CHECK_REFS.find(([pattern]) => pattern.test(message));
  const constraint = state === '23505' ? index : /constraint "([A-Za-z0-9_]+)"/.exec(message)?.[1];
  const candidate = branch !== undefined ? `${state}:finding_lines_check_refs:${branch[1]}` : `${state}:${constraint ?? ''}`;
  return AREA_LINE_REFUSED_CAUSES.has(candidate) ? candidate : `${state}:unrecognised`;
}
