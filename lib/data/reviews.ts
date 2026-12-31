import type { OrgRole } from '@prisma/client';
import { assertCan, NotFoundError, withOrg, type OrgContext, type TenantTx } from '@/lib/data/tenant';
import { STAGES, type Actor, type DecisionStatus, type DecisionVersionRow, type ScopeAnswer, type Stage, type WriteOutcome } from '@/types/record';
import type { ChangedSinceSeal, OpenReviewRequest, StageReviewView } from '@/types/api';
import type { ContentQuestion, LoadedContent } from '@/types/content';
import { practiceChanged } from '@/lib/question/answerWords';
import { askedOtherwise } from '@/lib/question/changedSince';
import { AppError, ConflictError, ValidationFailed } from '@/lib/http/errors';
import { idempotentWrite } from '@/lib/data/idempotency';
import { assertProjectWritable } from '@/lib/data/projectGuard';
import { uniqueViolationIndex } from '@/lib/data/pgErrors';
import { erasedMark, erasureDates, evidenceViews, userRefs } from '@/lib/data/views';
import { currentDecisionRows } from '@/lib/data/decisions';
import { notAskedIn, questionsNotAsked } from '@/lib/data/needsUse';
import { listFindings } from '@/lib/data/findings';
import { contentRefById, resolveRunningContentVersion } from '@/lib/data/framework';
import { loadContent, questionApplies, questionsInStage } from '@/lib/content/loader';
import { formatHasItems } from '@/lib/integrity/sealCheck.mjs';
import { manifestIds, stageSnapshotIds } from '@/lib/seal/ids';
import { sealFormatFor, stagePlan, withoutQuestions } from '@/lib/seal/manifest';
import { readStagePlanRows } from '@/lib/seal/reads';
import { latestSealRows, sealViews, type SealViewRow } from '@/lib/data/seals';
import { canonicalJson } from '@/lib/integrity/canonical.mjs';
import { trustedManifest } from '@/lib/integrity/sealCheck.mjs';
import { loadRecords } from '@/lib/data/findingRecords';
import { linesOfProjects } from '@/lib/data/oldFindings';
import { parseFindingSource } from '@/lib/findings/source';
import type { SealManifest } from '@/types/seal';
import { stageReviewName } from '@/lib/seal/reviewName';
// A NUL or a lone surrogate cannot be stored as sent; the one rule, shared with findings text.
import { FINDING_MESSAGES, NOT_STORABLE } from '@/lib/findings/validate';
import { questionsNeedingUse } from '@/lib/question/needsUse';
import { notAskedInSeal } from '@/lib/seal/needsUse';
import { REVIEW_COPY } from '@/lib/review/copy';

/** Open a review, list reviews, changed since seal, seal preview (FR-REV-01, 02, 05). */

export type SealPreview = {
  byStatus: Record<DecisionStatus, number>; byReasonCode: Record<string, number>; noDecision: string[];
  doneWithoutEvidence: number; openFindings: number; openMitigations: number; enteredByPeople: number;
  sealer: { name: string; role: OrgRole }; rewordedSinceDecision: number;
  scopeAnswer: { questionId: string; versionNumber: number; answer: ScopeAnswer } | null;
  evidence: { files: number; links: number };
  /** Of the "Yes" and "Partly" answers to questions that ask what was found: those that report a concern, and those with no result. Absent when no question of the stage asks. */
  results?: { concern: number; missing: number };
  /** The questions that nobody has to answer because nobody uses the system. Absent with none. */
  notAsked?: string[];
};

/** FR-REV-01: the note holds at most 120 characters, counted as code points of its NFC form. */
export const PREPARED_FOR_MAX = 120;
export const PREPARED_FOR_TOO_LONG = `The note can have at most ${PREPARED_FOR_MAX} characters.`;
/** The unique index on (orgId, projectId, stage, numberInStage): a concurrent open in the same stage took the number (SRS 5.3 item 3). */
const NUMBER_INDEX = 'stage_reviews_orgId_projectId_stage_numberInStage_key';
/** The unique index on (orgId, requestId): the request id is already on another review (a seal request reusing an open's id). */
const REQUEST_INDEX = 'stage_reviews_orgId_requestId_key';
/** The receipt route of the seal request (`request_receipts.route`). */
const ROUTE_SEAL_REQUEST = 'app/api/v1/orgs/[slug]/projects/[id]/reviews/seal-request/route.ts::POST';


/**
 * The stored form of a note: null for none or an empty one, else the NFC form, trimmed. Its length is the number of
 * code points (`[...s].length`), never `String.length`, which counts UTF-16 units: one emoji is two units and one code
 * point, as PostgreSQL's `char_length` counts it.
 */
function storedNote(note: string | null): string | null {
  if (note === null) return null;
  if (NOT_STORABLE.test(note)) throw new ValidationFailed([{ field: 'preparedFor', message: FINDING_MESSAGES.notStorable }]);
  const nfc = note.normalize('NFC').trim();
  if (nfc === '') return null;
  if ([...nfc].length > PREPARED_FOR_MAX) throw new ValidationFailed([{ field: 'preparedFor', message: PREPARED_FOR_TOO_LONG }]);
  return nfc;
}

const REVIEW_SELECT = {
  id: true, projectId: true, stage: true, numberInStage: true, preparedFor: true, openedById: true, openedAt: true,
} as const;
type ReviewRow = { id: string; projectId: string; stage: string; numberInStage: number; preparedFor: string | null; openedById: string; openedAt: Date };

/** `StageReviewView` of review rows, in the order given. The seal fields are filled by the change comparison (FR-REV-05). */
async function reviewViews(tx: TenantTx, rows: readonly ReviewRow[]): Promise<StageReviewView[]> {
  const ids = rows.map((r) => r.id);
  const [refs, erased] = await Promise.all([userRefs(tx, rows.map((r) => r.openedById)), erasureDates(tx, 'stage_reviews', ids)]);
  return rows.map((r) => {
    const openedBy = refs.get(r.openedById);
    // Accounts are scrubbed, never deleted (FR-EXP-03): an opener with no account row is a defect, not a blank name.
    if (openedBy === undefined) throw new Error(`reviews: no account for the opener of review ${r.id}`);
    const preparedForErased = erasedMark(erased.get(r.id), 'preparedFor');
    const stage = r.stage as Stage;
    return {
      id: r.id, projectId: r.projectId, stage, numberInStage: r.numberInStage, name: stageReviewName(stage, r.numberInStage),
      preparedFor: preparedForErased === null ? r.preparedFor : null, openedBy, openedAt: r.openedAt.toISOString(),
      latestSeal: null, changedSinceLatestSeal: false, changed: null, preparedForErased, latestSealUnreadable: false,
    };
  });
}

/**
 * Inserts the stage's next numbered review in `tx` and returns its row (FR-REV-01): the number is one more than the
 * stage's highest, read in the same transaction, and the opener, request id and digest are stamped on the row. The one
 * insert both `openStageReview` and `requestSeal` make. A concurrent insert of the same number fails on
 * NUMBER_INDEX, which each caller maps to `number_taken`.
 */
async function insertNumberedReview(
  tx: TenantTx, ctx: OrgContext,
  r: { projectId: string; stage: Stage; preparedFor: string | null; openedById: string; requestId: string; digest: string },
): Promise<ReviewRow> {
  const [{ n }] = await tx.$queryRaw<{ n: number }[]>`
    SELECT (coalesce(max("numberInStage"), 0) + 1)::int AS n FROM stage_reviews
    WHERE "orgId" = ${ctx.orgId} AND "projectId" = ${r.projectId} AND "stage" = ${r.stage}`;
  return tx.stageReview.create({
    data: {
      orgId: ctx.orgId, projectId: r.projectId, stage: r.stage, numberInStage: n, preparedFor: r.preparedFor,
      openedById: r.openedById, requestId: r.requestId, requestDigest: r.digest,
    },
    select: REVIEW_SELECT,
  });
}

/**
 * Opens a stage review (FR-REV-01). The name is the platform's (`stageReviewName`), the number
 * the next of the stage, the opener the session's; the client sends only the stage and the note. Inside
 * `idempotentWrite`'s transaction: the project must be writable (`project_archived`, or not found for a project the
 * organisation does not hold), then one insert. A unique violation on the number index means a concurrent open of the
 * same stage took the number: 409 `number_taken`, and the client opens again.
 */
export async function openStageReview(
  ctx: OrgContext, actor: Actor, a: OpenReviewRequest & { projectId: string }, digest: string,
): Promise<WriteOutcome<StageReviewView>> {
  assertCan(ctx, 'review:open');
  if (!STAGES.includes(a.stage)) throw new ValidationFailed([{ field: 'stage', message: REVIEW_COPY.open.stageInvalid }]);
  const preparedFor = storedNote(a.preparedFor);
  try {
    return await idempotentWrite<StageReviewView>(ctx, {
      table: 'stage_reviews', requestId: a.requestId, digest, actorUserId: actor.userId,
      write: async (tx) => {
        await assertProjectWritable(tx, a.projectId);
        const row = await insertNumberedReview(tx, ctx, {
          projectId: a.projectId, stage: a.stage, preparedFor, openedById: actor.userId, requestId: a.requestId, digest,
        });
        return (await reviewViews(tx, [row]))[0];
      },
      replay: async (tx, rowId) => (await reviewViews(tx, [await tx.stageReview.findUniqueOrThrow({ where: { id: rowId }, select: REVIEW_SELECT })]))[0],
    });
  } catch (e) {
    // Only the number index means "another open of this stage took the number"; anything else goes on as it is.
    if (uniqueViolationIndex(e) === NUMBER_INDEX) throw new ConflictError('number_taken');
    throw e;
  }
}

/**
 * The seal request (SRS FR-DOC-09 clause 10): a role holding `review:open` asks for the stage to be sealed.
 * Idempotent per stage: the stage's newest review with no seal is returned and nothing is opened; with none, a review is
 * opened exactly as `openStageReview` opens one, with no note. `openStageReview` is unchanged and may still open further
 * reviews (FR-REV-01).
 *
 * Retry-safe by the receipt mode of `idempotentWrite` (the "return the open review" path inserts no row, so
 * the record mode, which demands a stamped new row, does not fit), whose transaction runs at READ COMMITTED. Inside it:
 * the project must be writable, then a transaction-scoped advisory lock keyed by the project and the stage serialises
 * every seal request of the stage, then the lookup and the insert each read what earlier requests committed. Two
 * requests for one stage therefore open at most one review. Under REPEATABLE READ the second would read a snapshot taken
 * before the first committed and open a second review, so this transaction must never run at that level. Lock order:
 * the request's receipt lock (idempotentWrite), the project row (FOR SHARE), then the stage lock.
 *
 * `opened` is true only when this request opened the review (the route answers 201, else 200). A review opened by a
 * concurrent `openStageReview`, which takes no stage lock, can take the number: the attempt rolls back, leaving no
 * receipt, and runs once more, which returns that review; a second collision answers 409 `number_taken`. A request id
 * already on a review (one used to open a review) answers 409 `request_id_reused`.
 */
export async function requestSeal(
  ctx: OrgContext, actor: Actor, a: { projectId: string; stage: Stage; requestId: string }, digest: string,
): Promise<WriteOutcome<StageReviewView> & { opened: boolean }> {
  assertCan(ctx, 'review:open');
  if (!STAGES.includes(a.stage)) throw new ValidationFailed([{ field: 'stage', message: REVIEW_COPY.open.stageInvalid }]);
  const viewOf = async (tx: TenantTx, id: string) =>
    (await reviewViews(tx, [await tx.stageReview.findUniqueOrThrow({ where: { id }, select: REVIEW_SELECT })]))[0];
  const attempt = () => idempotentWrite<{ review: StageReviewView; opened: boolean }>(ctx, {
    table: 'request_receipts', route: ROUTE_SEAL_REQUEST, requestId: a.requestId, digest, actorUserId: actor.userId,
    write: async (tx) => {
      await assertProjectWritable(tx, a.projectId);
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('makrai.seal-request:' || ${a.projectId}::text || ':' || ${a.stage}::text, 0))`;
      const open = await tx.$queryRaw<{ id: string }[]>`
        SELECT r."id" FROM stage_reviews r
        WHERE r."orgId" = ${ctx.orgId} AND r."projectId" = ${a.projectId} AND r."stage" = ${a.stage}
          AND NOT EXISTS (SELECT 1 FROM seals s WHERE s."orgId" = r."orgId" AND s."stageReviewId" = r."id")
        ORDER BY r."numberInStage" DESC LIMIT 1`;
      if (open.length === 1) return { review: await viewOf(tx, open[0].id), opened: false };
      const row = await insertNumberedReview(tx, ctx, {
        projectId: a.projectId, stage: a.stage, preparedFor: null, openedById: actor.userId, requestId: a.requestId, digest,
      });
      return { review: (await reviewViews(tx, [row]))[0], opened: true };
    },
    receipt: (r) => ({ rowId: r.review.id }),
    replay: async (tx, receipt) => {
      // Every receipt of this route names the review it answered.
      if (receipt.rowId === null) throw new TypeError('requestSeal: a seal-request receipt carries no review id');
      return { review: await viewOf(tx, receipt.rowId), opened: false };
    },
  });
  const mapped = (e: unknown): unknown => {
    const index = uniqueViolationIndex(e);
    if (index === NUMBER_INDEX) return new ConflictError('number_taken');
    if (index === REQUEST_INDEX) return new AppError(409, 'request_id_reused');
    return e;
  };
  let out: WriteOutcome<{ review: StageReviewView; opened: boolean }>;
  try {
    out = await attempt();
  } catch (e) {
    // The number index alone means FR-REV-01's open (which takes no stage lock) committed a review of this stage after
    // this request looked: the attempt rolled back with no receipt, so the same request runs once more and returns that
    // review, as clause 10 asks. A second collision is answered 409 `number_taken`.
    if (uniqueViolationIndex(e) !== NUMBER_INDEX) throw mapped(e);
    try {
      out = await attempt();
    } catch (again) {
      throw mapped(again);
    }
  }
  return { replayed: out.replayed, value: out.value.review, opened: !out.replayed && out.value.opened };
}

/**
 * The project's reviews, of one stage when given, in `STAGES` order and then by number (W-1, W-7), each with its
 * latest seal (`listSeals`' first) and what changed since it (`changedSinceSeal`'s answer).
 *
 * One REPEATABLE READ snapshot, and a fixed number of statements whatever the number of reviews and seals (NFR-PERF-04;
 * S-10 and S-11 render this on every view): the reviews, their openers, the latest seal of each
 * (`latestSealRows`), the stage as it is now once per stage that has a sealed review (`readStagePlanRows`), and the rows
 * the differences name, once for all the reviews (`reviewStates`).
 */
export async function listStageReviews(ctx: OrgContext, projectId: string, stage?: Stage): Promise<StageReviewView[]> {
  return withOrg(ctx, async (tx) => {
    const rows = await tx.stageReview.findMany({
      where: stage === undefined ? { projectId } : { projectId, stage }, select: REVIEW_SELECT,
    });
    const order = (r: ReviewRow) => STAGES.indexOf(r.stage as Stage);
    const sorted = [...rows].sort((x, y) => order(x) - order(y) || x.numberInStage - y.numberInStage);
    const views = await reviewViews(tx, sorted);
    const states = await reviewStates(tx, sorted);
    const seals = await sealViews(tx, sorted.flatMap((r) => states.get(r.id)?.seal ?? []));
    const sealOf = new Map(seals.map((v) => [v.reviewId, v]));
    return views.map((v) => {
      const state = states.get(v.id);
      const changed = state?.changed ?? null;
      return { ...v, latestSeal: sealOf.get(v.id) ?? null, changed, changedSinceLatestSeal: changed !== null, latestSealUnreadable: state?.unreadable ?? false };
    });
  }, { isolationLevel: 'RepeatableRead' });
}

type IdSet = Awaited<ReturnType<typeof stageSnapshotIds>>;
const ID_KEYS = ['decisionVersions', 'evidence', 'findings', 'findingEvents', 'mitigationVersions', 'acceptedRisks', 'items', 'itemDecisions', 'confirmations'] as const;
/** `newVersions`: the decision versions of the difference that the seal does not hold. */
type IdDiff = Record<(typeof ID_KEYS)[number], string[]> & { newVersions: string[] };

/**
 * What differs between two id sets (FR-REV-05: row ids, never times), key by key: the ids in one set and
 * not the other. Null when nothing differs. Evidence cannot differ alone: a seal names evidence only through the
 * decision and mitigation versions that link it, and those links are append-only, so a changed evidence set always
 * comes with a changed version. A seal of an earlier format names no items: any item is new to it. The project's facts and the earlier
 * answers that a state rests on are not compared: what they changed shows in the states (`changedStates`).
 */
function idSetDiff(sealed: IdSet, now: IdSet): IdDiff | null {
  const diff = (a: readonly string[], b: readonly string[]) => {
    const inA = new Set(a);
    const inB = new Set(b);
    return [...a.filter((x) => !inB.has(x)), ...b.filter((x) => !inA.has(x))];
  };
  const d = Object.fromEntries(ID_KEYS.map((k) => [k, diff(sealed[k] ?? [], now[k] ?? [])])) as Record<(typeof ID_KEYS)[number], string[]>;
  const sealedVersions = new Set(sealed.decisionVersions);
  return ID_KEYS.every((k) => d[k].length === 0) ? null : { ...d, newVersions: d.decisionVersions.filter((id) => !sealedVersions.has(id)) };
}

type IdChange = { changedQuestions: string[]; changedFindings: string[] };

/**
 * For each review's difference, keyed by review id, the question ids of the decision versions it names, and the finding
 * ids whose own id, events, current mitigation versions or accepted risk differ, or that gained a line from one of those decision
 * versions (an area finding), each sorted (FR-REV-05). The rows are
 * append-only, so every id a seal or the stage names still has its row; the rows of all the differences are read
 * together, eight statements in all (the versions' lines with the versions). An item counts for its finding, and so does a confirmation of an action; a decision for the finding of its item, the finding it is about, or the question. The answer is keyed as the question is, so no review is paired with another's.
 */
async function idSetChanges(tx: TenantTx, diffs: ReadonlyMap<string, IdDiff>): Promise<Map<string, IdChange>> {
  if (diffs.size === 0) return new Map();
  const all = (k: keyof IdDiff) => [...new Set([...diffs.values()].flatMap((d) => d[k]))];
  // A decision version that put a question on an area finding's line changes that area finding (new lines show as
  // changes to the area finding), read with the versions themselves.
  const versionRows = await tx.decisionVersion.findMany({ where: { id: { in: all('decisionVersions') } }, select: { id: true, questionId: true, findingLines: { select: { areaFindingId: true } } } });
  const questions = new Map(versionRows.map((r) => [r.id, r.questionId]));
  const lineFindings = new Map(versionRows.map((r) => [r.id, r.findingLines.map((l) => l.areaFindingId)]));
  const events = new Map((await tx.findingEvent.findMany({ where: { id: { in: all('findingEvents') } }, select: { id: true, findingId: true } })).map((r) => [r.id, r.findingId]));
  const mitigations = new Map((await tx.mitigationVersion.findMany({ where: { id: { in: all('mitigationVersions') } }, select: { id: true, findingId: true } })).map((r) => [r.id, r.findingId]));
  const risks = new Map((await tx.acceptedRisk.findMany({ where: { id: { in: all('acceptedRisks') } }, select: { id: true, findingId: true } })).map((r) => [r.id, r.findingId]));
  const confirmed = new Map((await tx.actionConfirmation.findMany({ where: { id: { in: all('confirmations') } }, select: { id: true, version: { select: { findingId: true } } } })).map((r) => [r.id, r.version.findingId]));
  const items = new Map((await tx.findingLine.findMany({ where: { id: { in: all('items') } }, select: { id: true, areaFindingId: true } })).map((r) => [r.id, r.areaFindingId]));
  const decided = await tx.itemDecision.findMany({ where: { id: { in: all('itemDecisions') } }, select: { id: true, findingId: true, questionId: true, item: { select: { areaFindingId: true } } } });
  const decidedFinding = new Map(decided.flatMap((r) => { const f = r.item?.areaFindingId ?? r.findingId; return f === null ? [] : [[r.id, f] as const]; }));
  const decidedQuestion = new Map(decided.flatMap((r) => (r.item === null && r.findingId === null && r.questionId !== null ? [[r.id, r.questionId] as const] : [])));
  const sorted = (xs: Iterable<string>) => [...new Set(xs)].sort();
  const of = (ids: readonly string[], m: Map<string, string>) => ids.flatMap((id) => m.get(id) ?? []);
  return new Map([...diffs].map(([reviewId, d]) => [reviewId, {
    changedQuestions: sorted([...of(d.decisionVersions, questions), ...of(d.itemDecisions, decidedQuestion)]),
    changedFindings: sorted([...d.findings, ...of(d.findingEvents, events), ...of(d.mitigationVersions, mitigations), ...of(d.acceptedRisks, risks), ...of(d.items, items), ...of(d.itemDecisions, decidedFinding), ...of(d.confirmations, confirmed),
      // A version that the seal holds put its line there before the seal.
      ...d.newVersions.flatMap((id) => lineFindings.get(id) ?? [])]),
  }]));
}

/**
 * The ids a seal of the stage taken now would name, planned on the running content (`stageSnapshotIds`'s plan, on
 * `readStagePlanRows`, the columns the plan reads), and the questions with a current decision that the
 * running content no longer holds. Those questions are set aside before planning, because the planner refuses them
 * (lib/seal/manifest.ts:67); the caller reports them as changed (a defined state, never a
 * 500). Every other refusal still throws.
 */
async function stageIdsNow(tx: TenantTx, content: LoadedContent, projectId: string, stage: Stage): Promise<{ ids: IdSet; cut: string[] }> {
  const rows = await readStagePlanRows(tx, projectId, stage);
  const known = new Set(questionsInStage(content, stage).map((q) => q.id));
  const cut = new Set<string>();
  for (const r of rows.decision_versions) {
    const q = (r as { questionId?: unknown; stage?: unknown }).questionId;
    if ((r as { stage?: unknown }).stage === stage && typeof q === 'string' && !known.has(q)) cut.add(q);
  }
  const kept = cut.size === 0 ? rows : withoutQuestions(rows, (_stage, question) => cut.has(question));
  return { ids: stagePlan(kept, { stage, content }).ids, cut: [...cut].sort() };
}

/** What a finding or an item reads as: its state and, of an item, what is decided beside it. */
const stateText = (s: string | { state: string; beside?: unknown }) => (typeof s === 'string' ? s : canonicalJson({ state: s.state, beside: s.beside ?? null }));

/** The key of a question's line on an older finding, beside the ids of findings and items. */
const lineKey = (finding: string, question: string) => `${finding} ${question}`;

/**
 * The findings of a seal of the third format that read differently now, by their own state, by one of their items' or by the status of a
 * question on them: an acceptance ended, the system came into use, the project's form changed. Nobody has to have saved an answer for that,
 * so no id tells it. `now` holds every finding, item and line of the stage.
 */
function changedStates(m: SealManifest, now: ReadonlyMap<string, string>): string[] {
  if (!('items' in m)) return [];
  const differs = (id: string, sealed: string) => now.has(id) && now.get(id) !== sealed;
  return [
    ...m.findings.filter((f) => differs(f.id, stateText(f.state))).map((f) => f.id), ...m.items.filter((i) => differs(i.id, stateText(i.state))).map((i) => i.finding),
    ...m.lines.filter((l) => differs(lineKey(l.areaFindingId, l.questionId), l.status)).map((l) => l.areaFindingId),
  ];
}

/** Every finding, open item and line of the stages, with what it reads as now. */
async function statesNow(tx: TenantTx, stages: readonly { projectId: string; stage: string }[]): Promise<Map<string, string>> {
  if (stages.length === 0) return new Map();
  const records = await loadRecords(tx, { OR: stages.map(({ projectId, stage }) => ({ projectId, stage })) });
  const lines = await linesOfProjects(tx, records.map(({ finding: f }) => ({ id: f.id, projectId: f.projectId, source: parseFindingSource(f.source), questionId: f.questionId, decisionVersionId: f.decisionVersionId })));
  return new Map([
    ...records.flatMap((r) => [[r.finding.id, stateText(r.state)] as const, ...(r.items ?? []).map((i) => [i.id, stateText(i.state)] as const)]),
    ...[...lines].flatMap(([finding, ls]) => ls.map((l) => [lineKey(finding, l.questionId), l.status as string] as const)),
  ]);
}

/** A review's latest seal as stored, and what changed since it: `unreadable` when its bytes are no readable manifest of it (it then compares nothing). */
type ReviewState = { seal: SealViewRow | null; changed: ChangedSinceSeal | null; unreadable: boolean };

/**
 * The state of each review in the caller's snapshot: its highest seal (`latestSealRows`) compared with its stage now.
 * The stage now is read once per (project, stage), the running content once, and the rows the differences name once for
 * all, so the statements do not grow with the reviews (NFR-PERF-04).
 */
async function reviewStates(tx: TenantTx, reviews: readonly { id: string; projectId: string; stage: string }[]): Promise<Map<string, ReviewState>> {
  const out = new Map<string, ReviewState>();
  const latest = await latestSealRows(tx, reviews.map((r) => r.id));
  let content: LoadedContent | undefined;
  const nowOf = new Map<string, { ids: IdSet; cut: string[] }>();
  const compared: { reviewId: string; seal: SealViewRow; diff: IdDiff | null; cut: string[]; manifest: SealManifest; at: { projectId: string; stage: string } }[] = [];
  for (const r of reviews) {
    const seal = latest.get(r.id) ?? null;
    if (seal === null) {
      out.set(r.id, { seal: null, changed: null, unreadable: false });
      continue;
    }
    const gate = trustedManifest({ sealId: seal.id, manifestBytes: seal.manifest, fingerprint: seal.fingerprint });
    if (gate.kind !== 'trusted') {
      out.set(r.id, { seal, changed: null, unreadable: true });
      continue;
    }
    const key = `${r.projectId}\u0000${r.stage}`;
    let now = nowOf.get(key);
    if (now === undefined) {
      content ??= loadContent((await resolveRunningContentVersion(tx)).semver);
      now = await stageIdsNow(tx, content, r.projectId, r.stage as Stage);
      nowOf.set(key, now);
    }
    compared.push({ reviewId: r.id, seal, diff: idSetDiff(manifestIds(gate.manifest), now.ids), cut: now.cut, manifest: gate.manifest, at: { projectId: r.projectId, stage: r.stage } });
  }
  const changes = await idSetChanges(tx, new Map(compared.flatMap((c) => (c.diff === null ? [] : [[c.reviewId, c.diff] as const]))));
  const states = await statesNow(tx, compared.filter((c) => 'items' in c.manifest).map((c) => c.at));
  const needs = new Map(compared.map((c) => [c.reviewId, 'facts' in c.manifest ? questionsNeedingUse(loadContent(c.manifest.content.semver)).filter((id) => content?.questions.has(id) === true && c.manifest.decisions.some((d) => d.question === id)) : []]));
  const notAskedNow = await questionsNotAsked(tx, [...new Set(compared.map((c) => c.at.projectId))], [...new Set([...needs.values()].flat())]);
  for (const c of compared) {
    const other = changedStates(c.manifest, states);
    // The project said something else on its use since, so a question is asked now or is not any more. Nobody has to have answered it.
    const own = needs.get(c.reviewId) as string[];
    const then = notAskedInSeal(c.manifest, own);
    const asked = own.filter((id) => then.has(id) !== (notAskedNow.get(c.at.projectId)?.has(id) === true));
    const change = c.diff === null ? null : changes.get(c.reviewId);
    // idSetChanges answers every review it is asked about; a missing answer would read as "unchanged", so it throws.
    if (change === undefined) throw new Error(`reviews: no change list for review ${c.reviewId}`);
    if (change === null && c.cut.length === 0 && other.length === 0 && asked.length === 0) {
      out.set(c.reviewId, { seal: c.seal, changed: null, unreadable: false });
      continue;
    }
    const changedQuestions = [...new Set([...(change?.changedQuestions ?? []), ...c.cut, ...asked])].sort();
    out.set(c.reviewId, { seal: c.seal, changed: { sealNumber: c.seal.sealNumber, changedQuestions, changedFindings: [...new Set([...(change?.changedFindings ?? []), ...other])].sort() }, unreadable: false });
  }
  return out;
}

/**
 * "Changed since seal N" (FR-REV-05): in one REPEATABLE READ snapshot, the ids the review's highest seal names
 * (`manifestIds` of its stored manifest) against the ids a seal of the stage taken now would name, planned on the
 * running content, and, for a seal of the third format, the states it holds against the states now. Null when the review was never
 * sealed or nothing differs. A question with a
 * current decision that the running content no longer holds is listed as changed (S-16 says it is no longer in the
 * question set). A latest seal whose bytes are no readable manifest of it (`trustedManifest`; its fingerprint may still
 * match, so `SealView.bytesMatch` can be true) compares nothing and reads null here; `listStageReviews` flags it as
 * `latestSealUnreadable`, and the seal check reports it. A review the organisation does not hold is not found.
 */
export async function changedSinceSeal(ctx: OrgContext, reviewId: string): Promise<ChangedSinceSeal | null> {
  return withOrg(ctx, async (tx) => {
    const review = await tx.stageReview.findFirst({ where: { id: reviewId }, select: { id: true, projectId: true, stage: true } });
    if (review === null) throw new NotFoundError();
    return (await reviewStates(tx, [review])).get(reviewId)?.changed ?? null;
  }, { isolationLevel: 'RepeatableRead' });
}

/** The statuses a current decision can count under on S-17, in the order UX-18 lists them. */
const DECISION_STATUSES: readonly DecisionStatus[] = ['done', 'partly', 'not_yet', 'not_applicable'];

/**
 * What a seal of the review's stage would hold if it were taken now (FR-REV-02, UX-18; the actor is the person who
 * would seal). Inside one REPEATABLE READ snapshot: the
 * questions of the stage in the running content, the gate rule as the seal builder applies it (lib/seal/manifest.ts
 * stagePlan: a question whose gate's current scope answer makes `questionApplies` false is derived from the gate and is
 * no decision of its own, but not where findings have types and the project's form says that personal data is used), the current version of each other question (a withdrawal is current and means no decision),
 * and the evidence `stageSnapshotIds` would seal. Findings and mitigations come from `listFindings`, which opens its
 * own transaction; the preview is advice before sealing, and the seal builder reads its own snapshot.
 *
 * `rewordedSinceDecision` counts current decisions whose question's expected practice differs between the content
 * version the decision was made on and the running one (FR-CNT-08), unless the running question lists
 * that version in `practiceSameAs` (the predicate `practiceChanged`, which the page marker and the stage filter also
 * use), and those whose question asks something else since (`askedOtherwise`), each decision once. A decision whose own content, or the running content, does not hold its question counts as reworded here,
 * since the text it answered is not the current one; the stage filter (`rewordedQuestionIds`) skips such a decision
 * instead. Neither case occurs while every content version holds the same question ids (5.0.0 to 5.2.0 do).
 */
export async function sealPreview(ctx: OrgContext, actor: Actor, reviewId: string): Promise<SealPreview> {
  const out = await withOrg(ctx, async (tx) => {
    const review = await tx.stageReview.findFirst({ where: { id: reviewId }, select: { projectId: true, stage: true } });
    if (review === null) throw new NotFoundError();
    const stage = review.stage as Stage;
    const running = await resolveRunningContentVersion(tx);
    const content = loadContent(running.semver);
    const current = new Map((await currentDecisionRows(tx, review.projectId, stage)).map((v) => [v.questionId, v]));
    // By the format that a seal taken now would have, as the seal's own plan decides it.
    const hasItems = await tx.findingLine.findFirst({ where: { projectId: review.projectId, stage, type: { not: null } }, select: { id: true } }) !== null;
    const form = formatHasItems(sealFormatFor(content, hasItems)) ? await tx.projectMetadata.findFirst({ where: { projectId: review.projectId }, select: { processesPersonalData: true } }) : null;

    const byStatus = Object.fromEntries(DECISION_STATUSES.map((st) => [st, 0])) as Record<DecisionStatus, number>;
    const byReasonCode: Record<string, number> = {};
    const noDecision: string[] = [];
    const noUse = await notAskedIn(tx, review.projectId);
    const notAsked: string[] = [];
    const enteredBy = new Set<string>();
    const decided: DecisionVersionRow[] = [];
    let doneWithoutEvidence = 0;
    let scopeAnswer: SealPreview['scopeAnswer'] = null;
    const gates = new Set<string>();
    const inStage = questionsInStage(content, stage);
    for (const q of inStage) if (q.condition !== undefined) gates.add(q.condition.questionId);

    for (const q of inStage) {
      const gate = q.condition === undefined ? undefined : current.get(q.condition.questionId);
      const gateAnswer = gate === undefined || gate.status === 'withdrawn' ? null : gate.scopeAnswer;
      if (gate !== undefined && form?.processesPersonalData !== true && !questionApplies(content, q.id, gateAnswer)) continue;   // derived from the gate
      const v = current.get(q.id);
      if (v === undefined && noUse.has(q.id)) { notAsked.push(q.id); continue; }
      if (v === undefined || v.status === 'withdrawn') {
        noDecision.push(q.id);
        if (v !== undefined) enteredBy.add(v.enteredById);
        continue;
      }
      enteredBy.add(v.enteredById);
      decided.push(v);
      if (gates.has(q.id) && v.scopeAnswer !== null && scopeAnswer === null) {
        scopeAnswer = { questionId: q.id, versionNumber: v.versionNumber, answer: v.scopeAnswer };
      }
      if (v.status === null) continue;   // a scope answer, not a status
      byStatus[v.status] += 1;
      if ((v.status === 'not_applicable' || v.status === 'not_yet') && v.reasonCode !== null) {
        byReasonCode[v.reasonCode] = (byReasonCode[v.reasonCode] ?? 0) + 1;
      }
      if (v.status === 'done' && v.evidenceIds.length === 0) doneWithoutEvidence += 1;
    }

    const runningQuestions = questionsById(content);
    const thenOf = new Map<string, { semver: string; questions: Map<string, ContentQuestion> }>();
    let rewordedSinceDecision = 0;
    const results = inStage.some((q) => q.answerParts?.some((p) => p.id === 'result')) ? { concern: 0, missing: 0 } : null;
    for (const v of decided) {
      let then = thenOf.get(v.contentVersionId);
      if (then === undefined) {
        const semver = (await contentRefById(tx, v.contentVersionId)).semver;
        then = { semver, questions: questionsById(loadContent(semver)) };
        thenOf.set(v.contentVersionId, then);
      }
      const now = runningQuestions.get(v.questionId);
      if (now === undefined || practiceChanged(then.questions.get(v.questionId), then.semver, now)
        || askedOtherwise(now, then.semver, v.status).length > 0) rewordedSinceDecision += 1;
      const resultOf = (q: ContentQuestion | undefined) => q?.answerParts?.find((p) => p.id === 'result');
      const result = v.partCodes?.result;
      if (results === null || (v.status !== 'done' && v.status !== 'partly')) continue;
      // What a result means is said by the version it was given under.
      if (result !== undefined) results.concern += resultOf(then.questions.get(v.questionId))?.choices?.find((c) => c.code === result)?.meaning === 'concern' ? 1 : 0;
      else if (resultOf(now) !== undefined) results.missing += 1;
    }

    const evidence = await evidenceViews(tx, (await stageSnapshotIds(tx, review.projectId, stage)).evidence);
    const kinds = [...evidence.values()].map((e) => e.kind);
    const sealer = (await userRefs(tx, [actor.userId])).get(actor.userId);
    // Accounts are scrubbed, never deleted (FR-EXP-03): a signed-in actor with no account row is a defect.
    if (sealer === undefined) throw new Error('reviews: no account for the person sealing');
    return {
      projectId: review.projectId, stage,
      preview: {
        byStatus, byReasonCode, noDecision, doneWithoutEvidence, enteredByPeople: enteredBy.size,
        sealer: { name: sealer.name, role: actor.role }, rewordedSinceDecision, scopeAnswer, ...(results !== null && { results }), ...(notAsked.length > 0 && { notAsked }),
        evidence: { files: kinds.filter((k) => k === 'file').length, links: kinds.filter((k) => k === 'link').length },
      },
    };
  }, { isolationLevel: 'RepeatableRead' });
  const findings = await listFindings(ctx, out.projectId, out.stage);
  const open = findings.filter((f) => f.state === 'open');
  return { ...out.preview, openFindings: open.length, openMitigations: open.reduce((n, f) => n + f.openMitigations, 0) };
}

/** Every question of a content version, by question id. */
function questionsById(c: ReturnType<typeof loadContent>): Map<string, ContentQuestion> {
  return new Map(STAGES.flatMap((st) => questionsInStage(c, st)).map((q) => [q.id, q]));
}
