import type { CalendarDate, EvidenceKind } from '../../types/record';
import { PLATFORM_ZONE } from '@/lib/format/zone';
import type { EvidenceItemView, UserRef } from '../../types/api';
import { lookupUserNames } from './identity';
import type { TenantTx } from './tenant';

/**
 * The shared read views every record unit composes: names with the former-member rule,
 * evidence with its erased mark, and the erased fields of record rows. Everything is read
 * inside the caller's transaction, under its
 * organisation; only names come from the identity lane (`lookupUserNames`).
 */

/** The membership changes whose row names its member as targetUserId. */
const MEMBER_ACTIONS = ['member_joined', 'member_role_changed', 'member_removed', 'member_left'];

/**
 * FR-DEC-01: 'member' (holds a membership of the organisation), 'former' (holds none, and at
 * least one membership-change row of the organisation names them as targetUserId), or 'never'.
 * Rows the definer functions write as the platform administrator never name them as a member's
 * target, so the administrator, who never holds a membership, always reads 'never'.
 */
export async function memberHistory(tx: TenantTx, userIds: readonly string[]): Promise<Map<string, 'member' | 'former' | 'never'>> {
  const ids = [...new Set(userIds)];
  const out = new Map<string, 'member' | 'former' | 'never'>();
  if (ids.length === 0) return out;
  const [members, named] = await Promise.all([
    tx.membership.findMany({ where: { userId: { in: ids } }, select: { userId: true } }),
    tx.organisationEvent.findMany({ where: { targetUserId: { in: ids }, action: { in: MEMBER_ACTIONS } }, select: { targetUserId: true }, distinct: ['targetUserId'] }),
  ]);
  const isMember = new Set(members.map((m) => m.userId));
  const wasMember = new Set(named.map((e) => e.targetUserId));
  for (const id of ids) out.set(id, isMember.has(id) ? 'member' : wasMember.has(id) ? 'former' : 'never');
  return out;
}

/**
 * `UserRef` for each id that is an account: its name (identity lane) and whether it is a former
 * member of the transaction's organisation. Accounts are scrubbed, never deleted (FR-EXP-03), so
 * every id a record carries has a row; an id with none is left out of the map.
 */
export async function userRefs(tx: TenantTx, userIds: readonly string[]): Promise<Map<string, UserRef>> {
  const ids = [...new Set(userIds)];
  if (ids.length === 0) return new Map();
  const [history, names] = await Promise.all([memberHistory(tx, ids), lookupUserNames(ids)]);
  return userRefsFrom(ids, history, names);
}

/**
 * `UserRef` for each id with a name, from a `memberHistory` result and a `lookupUserNames` result the caller already
 * holds: the one place the former-member mark is set from the history. `userRefs` reads both and calls it; the decision
 * save (lib/data/decisions.ts, savedView) calls it with the history its decider check read.
 */
export function userRefsFrom(
  ids: readonly string[], history: ReadonlyMap<string, 'member' | 'former' | 'never'>, names: ReadonlyMap<string, { name: string }>,
): Map<string, UserRef> {
  const out = new Map<string, UserRef>();
  for (const id of new Set(ids)) {
    const n = names.get(id);
    if (n) out.set(id, { userId: id, name: n.name, formerMember: history.get(id) === 'former' });
  }
  return out;
}

const isoUtc = (d: Date) => d.toISOString();

/**
 * FR-EVD-05: `EvidenceItemView` for each evidence id of the transaction's organisation, with
 * `erased` set from a tombstone of its bytes (targetTable 'evidence', no field): the UTC date
 * of the erasure. An erased file name, URL or label reads as null, as stored.
 */
export async function evidenceViews(tx: TenantTx, ids: readonly string[]): Promise<Map<string, EvidenceItemView>> {
  const wanted = [...new Set(ids)];
  if (wanted.length === 0) return new Map();
  const rows = await tx.evidence.findMany({
    where: { id: { in: wanted } },
    select: { id: true, kind: true, filename: true, mimeType: true, byteSize: true, sha256: true, url: true, label: true, uploadedById: true, uploadedAt: true },
  });
  const erased = await tx.$queryRaw<{ targetId: string; erasedOn: CalendarDate }[]>`
    SELECT "targetId", to_char(min("at") AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS "erasedOn"
    FROM "tombstones"
    WHERE "targetTable" = 'evidence' AND "field" IS NULL AND "targetId" = ANY (${wanted}::text[])
    GROUP BY "targetId"`;
  const erasedOn = new Map(erased.map((e) => [e.targetId, e.erasedOn]));
  const refs = await userRefs(tx, rows.flatMap((r) => (r.uploadedById ? [r.uploadedById] : [])));
  const out = new Map<string, EvidenceItemView>();
  // `same` carries id, mimeType, byteSize, sha256, url and label unchanged. The link column is not
  // named here: the redirect-origin scan reads any `.url` or destructured `url` as a request address.
  for (const { kind, filename, uploadedById, uploadedAt, ...same } of rows) {
    const id = same.id;
    out.set(id, {
      ...same, kind: kind as EvidenceKind, fileName: filename,
      uploadedBy: uploadedById ? refs.get(uploadedById) ?? null : null,
      uploadedAt: isoUtc(uploadedAt), erased: erasedOn.has(id) ? { erasedOn: erasedOn.get(id) as CalendarDate } : null,
    });
  }
  return out;
}

/** The erased texts that stand among days of the platform's own zone. The others keep the UTC day that issued documents print. */
const IN_PLATFORM_DAYS = ['texts', 'partTexts', 'heldBy', 'reportedBy', 'reportedHow'];
/** FR-REV-08: for each id of `targetTable` with an erased free-text field, the date each such field was erased, by its digest field name. */
export async function erasureDates(tx: TenantTx, targetTable: string, ids: readonly string[]): Promise<Map<string, Map<string, CalendarDate>>> {
  const wanted = [...new Set(ids)];
  const out = new Map<string, Map<string, CalendarDate>>();
  if (wanted.length === 0) return out;
  const rows = await tx.$queryRaw<{ targetId: string; field: string; erasedOn: CalendarDate }[]>`
    SELECT "targetId", "field", to_char(min("at") AT TIME ZONE CASE WHEN "field" = ANY (${IN_PLATFORM_DAYS}::text[]) THEN ${PLATFORM_ZONE} ELSE 'UTC' END, 'YYYY-MM-DD') AS "erasedOn"
    FROM "tombstones" WHERE "targetTable" = ${targetTable} AND "field" IS NOT NULL AND "targetId" = ANY (${wanted}::text[])
    GROUP BY "targetId", "field"`;
  for (const r of rows) out.set(r.targetId, (out.get(r.targetId) ?? new Map<string, CalendarDate>()).set(r.field, r.erasedOn));
  return out;
}

/** The mark of one field among a row's erasures: when it was erased, or null. */
export function erasedMark(row: ReadonlyMap<string, CalendarDate> | undefined, field: string): { erasedOn: CalendarDate } | null {
  const erasedOn = row?.get(field);
  return erasedOn === undefined ? null : { erasedOn };
}

/** For a reader that only names a row's erased fields: their names, sorted, and the date of the latest. A date shown for one field is `erasedMark`'s. */
export async function erasedFields(tx: TenantTx, targetTable: string, ids: readonly string[]): Promise<Map<string, { fields: string[]; erasedOn: CalendarDate }>> {
  const dates = await erasureDates(tx, targetTable, ids);
  return new Map([...dates].map(([id, byField]) => [id, { fields: [...byField.keys()].sort(), erasedOn: [...byField.values()].sort().at(-1) as CalendarDate }]));
}
