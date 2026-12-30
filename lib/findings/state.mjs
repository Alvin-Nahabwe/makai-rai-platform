/**
 * The state of a finding (SRS 5.3 item 11, line 1268), as a pure function of
 * the rows the seal manifest names. It is `.mjs` and imports nothing so the
 * seal check can run it outside Next.js and without TypeScript (gap G013);
 * `state.d.mts` types it and `state.ts` re-exports it for the application.
 *
 * Let R be the `findingSeq` of the latest reopen event, or 0 if there is none.
 * The state is the first of these that holds:
 *  1. withdrawn: a withdrawn event exists (only team findings have one);
 *  2. of the acceptances with `findingSeq` greater than R, the latest one governs. An accepted risk (`acceptedRisks`) has no end:
 *     closed_accepted_risk. A decision to accept (`acceptances`) has one: accepted, until `endedAt`;
 *  3. closed_mitigation: no current mitigation is planned or in progress, and
 *     at least one current version is done with `findingSeq` greater than R, and
 *     after the end of the acceptance of rule 2 where that has ended;
 *  4. moved: its questions are on newer findings now (`moved`);
 *  5. open.
 * No rule reads the finding's `source`: it is part of the input because the
 * contract fixes the signature. Seals of the first two formats, and content from
 * before findings had types, give neither `acceptances` nor `moved`.
 *
 * `currentMitigations` holds one entry per mitigation: its current version, with
 * the time it was received (`at`), which rule 3 needs after an ended acceptance.
 * Nothing here changes its input.
 *
 * @param {{
 *   source: 'shortfall' | 'team' | 'area',
 *   events: ReadonlyArray<{ kind: 'reopened' | 'withdrawn', findingSeq: number }>,
 *   currentMitigations: ReadonlyArray<{ status: 'planned' | 'in_progress' | 'done' | 'cancelled', findingSeq: number, at?: string }>,
 *   acceptedRisks: ReadonlyArray<{ findingSeq: number }>,
 *   acceptances?: ReadonlyArray<{ findingSeq: number, endedAt: string | null }>,
 *   moved?: boolean,
 * }} input
 * @returns {'open' | 'closed_mitigation' | 'closed_accepted_risk' | 'withdrawn' | 'accepted' | 'moved'}
 */
export function deriveFindingState(input) {
  const { events, currentMitigations, acceptedRisks, acceptances = [], moved = false } = input;

  if (events.some((e) => e.kind === 'withdrawn')) return 'withdrawn';

  let reopenedAt = 0;
  for (const e of events) {
    if (e.kind === 'reopened' && e.findingSeq > reopenedAt) reopenedAt = e.findingSeq;
  }

  const latest = (rows) => rows.reduce((last, r) => (r.findingSeq > reopenedAt && (last === null || r.findingSeq > last.findingSeq) ? r : last), null);
  const [risk, acceptance] = [latest(acceptedRisks), latest(acceptances)];
  let since = null;
  if (acceptance !== null && (risk === null || acceptance.findingSeq > risk.findingSeq)) {
    if (acceptance.endedAt === null) return 'accepted';
    since = Date.parse(acceptance.endedAt);
  } else if (risk !== null) {
    return 'closed_accepted_risk';
  }

  const stillWorking = currentMitigations.some((m) => m.status === 'planned' || m.status === 'in_progress');
  // A time that is missing where it is needed closes nothing.
  const doneSince = currentMitigations.some((m) => m.status === 'done' && m.findingSeq > reopenedAt && (since === null || Date.parse(m.at ?? '') > since));
  if (!stillWorking && doneSince) return 'closed_mitigation';

  return moved ? 'moved' : 'open';
}

/**
 * A line's status (findings release design §6.5; ruling T6-R1), from its raising version's number, its question's current
 * version (status and, for a withdrawal, the version it withdraws) and whether the question's gate answers "no". The one rule
 * for screens (`lineStatus` in lib/findings/lines.ts), the seal builder and the seal check, in this order: Done or Doesn't apply
 * is in place; a withdrawal whose base is the raising version is withdrawn; a gate answered "no" is in place; anything else is
 * short (a withdrawal of a later version included). It reads no source and no time.
 *
 * Null, never a guess, for inputs no correct row gives: a current version with no status (a gate answer) or a withdrawal
 * with no base. The callers decide what null means (screens throw; the seal check reads it as unreadable).
 *
 * @param {{ raisingNumber: number, currentStatus: string | null, currentBaseNumber: number | null, gateNo: boolean }} input
 * @returns {'short' | 'in_place' | 'withdrawn' | null}
 */
export function deriveLineStatus(input) {
  const { raisingNumber, currentStatus, currentBaseNumber, gateNo } = input;
  if (currentStatus === null || (currentStatus === 'withdrawn' && currentBaseNumber === null)) return null;
  if (currentStatus === 'done' || currentStatus === 'not_applicable') return 'in_place';
  if (currentStatus === 'withdrawn' && currentBaseNumber === raisingNumber) return 'withdrawn';
  if (gateNo) return 'in_place';
  return 'short';
}

/**
 * Where a question of a finding from before findings had types stands now, or null while it is still there: the newer finding that holds its
 * latest item, and the day of its first. `raisedBy` is the number of the answer that put the question on the older finding; `items` are
 * all items of that question.
 *
 * @param {number} raisedBy
 * @param {ReadonlyArray<{ id: string, finding: string, raisedBy: number, at: string }>} items
 * @returns {{ finding: string, at: string } | null}
 */
export function movedTo(raisedBy, items) {
  const since = items.filter((i) => i.raisedBy >= raisedBy);
  if (since.length === 0) return null;
  const order = (a, b) => a.raisedBy - b.raisedBy || Date.parse(a.at) - Date.parse(b.at) || (a.id < b.id ? -1 : 1);
  const first = since.reduce((x, y) => (Date.parse(y.at) < Date.parse(x.at) ? y : x));
  return { finding: since.reduce((x, y) => (order(x, y) < 0 ? y : x)).finding, at: first.at };
}

/**
 * Whether an older finding counts as moved: each of its questions has, or some have and the others are in place or withdrawn. Somebody who
 * opened it again after a question had moved wants the others looked at: then it takes another one to move. `status` of a line that has not
 * moved is `deriveLineStatus`'s; `movedAt` is null for it.
 *
 * @param {{ lines: ReadonlyArray<{ status: string | null, movedAt: string | null }>, reopenedAt: string | null }} input
 * @returns {boolean}
 */
export function questionsMoved({ lines, reopenedAt }) {
  const moved = lines.filter((l) => l.movedAt !== null);
  if (moved.length === 0) return false;
  if (moved.length === lines.length) return true;
  return lines.every((l) => l.movedAt !== null || l.status !== 'short') && moved.some((l) => reopenedAt === null || Date.parse(l.movedAt) > Date.parse(reopenedAt));
}
