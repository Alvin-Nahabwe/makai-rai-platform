import type { TenantTx } from '@/lib/data/tenant';
import { runningContent } from '@/lib/content/loader';
import { acceptanceOf, currentRisk, reopenedAt, type FindingRecord, type FindingRow } from '@/lib/data/findingRecords';
import { gateOf } from '@/lib/data/oldFindings';
import { userRefs } from '@/lib/data/views';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import { AppError } from '@/lib/http/errors';
import type { FindingClosedConflict, UserRef } from '@/types/api';

/** The refusals that name what became of a finding, for the services that write to one (lib/data/findings.ts, lib/data/itemDecisions.ts). */

/** The `UserRef` of every id, read once; an id with no account row is an integrity fault (accounts are scrubbed, never deleted, FR-EXP-03). */
export async function people(tx: TenantTx, ids: readonly string[]): Promise<(rowId: string, userId: string) => UserRef> {
  const refs = await userRefs(tx, ids);
  return (rowId, userId) => {
    const ref = refs.get(userId);
    // Ids only in the message (NFR-PRIV-03), so the row can be found.
    if (ref === undefined) throw new Error(`findings view: row ${rowId} names user ${userId}, which has no account row`);
    return ref;
  };
}

/** Who did what left nothing open on a finding of items, and when: the answer or the decision that its latest item ended with. */
async function overBecause(tx: TenantTx, r: FindingRecord): Promise<[by: string, at: Date]> {
  // The items of a question come by number, so the last one is not an earlier one unless a later stands on another finding.
  const item = r.items.findLast((i) => i.state.state !== 'earlier') ?? r.items[r.items.length - 1];
  const { projectId } = r.finding;
  const by = item.state.by;
  if (by?.decision !== undefined) {
    const d = await tx.itemDecision.findUniqueOrThrow({ where: { id: by.decision }, select: { enteredById: true, receivedAt: true } });
    return [d.enteredById, d.receivedAt];
  }
  // The personal data answer, or an answer of the question itself; without a number, its latest.
  const gate = by?.scope === true ? gateOf(runningContent(), item.questionId) : null;
  const v = await tx.decisionVersion.findFirstOrThrow({
    where: { projectId, questionId: gate ?? item.questionId, ...(gate === null && by?.answer !== undefined && { versionNumber: by.answer }) },
    select: { enteredById: true, receivedAt: true }, orderBy: { versionNumber: 'desc' },
  });
  return [v.enteredById, v.receivedAt];
}

/** Whose answer, or whose closing of the finding, put its last question on a newer finding, and when. */
async function movedBecause(tx: TenantTx, r: FindingRecord): Promise<[by: string, at: Date]> {
  const last = await tx.findingLine.findFirstOrThrow({
    where: { projectId: r.finding.projectId, questionId: { in: r.old.movedTo.map((m) => m.questionId) }, type: { not: null } },
    select: { linkedAt: true, decisionVersion: { select: { enteredById: true } } }, orderBy: [{ linkedAt: 'desc' }, { id: 'desc' }],
  });
  return [last.decisionVersion.enteredById, last.linkedAt];
}

/** A finding of open items is open while one of them is: no person closes it, opens it again, withdraws it or accepts it as a whole. */
export function refuseOnItems(f: Pick<FindingRow, 'source'>): void {
  if (f.source === 'item') throw new AppError(409, 'finding_follows_items', FINDINGS_COPY.failures.followsItems);
}

/**
 * Who closed the finding and when (`FindingClosedConflict`, the `current` of 409 `finding_not_open`; 7.4.4,
 * "This finding is no longer open: <who> closed or withdrew it at <time>."): the withdrawal event, the current accepted risk's entry, or the latest
 * done version counted since the last reopen.
 */
export async function closedConflict(tx: TenantTx, r: FindingRecord): Promise<FindingClosedConflict> {
  let by: string;
  let at: Date;
  if (r.state === 'withdrawn') {
    const e = r.events.findLast((x) => x.kind === 'withdrawn');
    if (e === undefined) throw new Error(`findings: withdrawn finding ${r.finding.id} has no withdrawal event`);
    [by, at] = [e.byId, e.at];
  } else if (r.state === 'closed_accepted_risk') {
    const a = currentRisk(r);
    if (a === null) throw new Error(`findings: finding ${r.finding.id} is closed by an accepted risk it does not hold`);
    [by, at] = [a.enteredById, a.receivedAt];
  } else if (r.state === 'closed_mitigation') {
    const done = r.current.filter((m) => m.status === 'done' && m.findingSeq > reopenedAt(r)).sort((x, y) => x.findingSeq - y.findingSeq).at(-1);
    if (done === undefined) throw new Error(`findings: finding ${r.finding.id} is closed by a mitigation it does not hold`);
    [by, at] = [done.enteredById, done.receivedAt];
  } else if (r.state === 'accepted' && r.items.length === 0) {
    const a = acceptanceOf(r);
    if (a === null) throw new Error(`findings: finding ${r.finding.id} is accepted by a decision it does not hold`);
    [by, at] = [a.enteredById, a.at];
  } else if (r.state === 'moved') {
    [by, at] = await movedBecause(tx, r);
  } else if (r.items.length > 0 && r.state !== 'open') {
    [by, at] = await overBecause(tx, r);
  } else {
    throw new Error(`findings: closedConflict asked of open finding ${r.finding.id}`);
  }
  const person = await people(tx, [by]);
  return { state: r.state, by: person(r.finding.id, by), at: at.toISOString() };
}
