import type { Prisma } from '@prisma/client';
import type { TenantTx } from '@/lib/data/tenant';
import { loadContent } from '@/lib/content/loader';
import { contentRefById } from '@/lib/data/framework';
import { DECISION_SELECT, itemDecisionViews } from '@/lib/data/itemDecisions';
import { erasedMark, erasureDates, userRefs } from '@/lib/data/views';
import type { RecordedAnswer, RecordedFact, SinceSeal, StageRecord } from '@/lib/documents/resolve';
import { formatHasItems } from '@/lib/integrity/sealCheck.mjs';
import { manifestIds } from '@/lib/seal/ids';
import type { ContentRef } from '@/types/api';
import type { DecisionVersionRow, DeclaredPrecision, OutsideRole, PartCodes, ScopeAnswer, Stage, StoredDecisionStatus, WithdrawalCode } from '@/types/record';
import type { SealManifest, SealManifestV3 } from '@/types/seal';

/**
 * What a document reads of a stage beside its answers and findings: the decisions about open items, the answers that their states rest on and
 * the project's facts, by the ids that the manifest names (FR-DOC-01, FR-DOC-05). A seal and a draft are read by the same code.
 */

export const ANSWER_SELECT = {
  id: true, orgId: true, projectId: true, stage: true, questionId: true, contentVersionId: true, versionNumber: true,
  baseVersionNumber: true, status: true, scopeAnswer: true, optionsInPlace: true, reasonCode: true, answerCode: true, reason: true, reasonSalt: true,
  partCodes: true, partTexts: true, partTextsSalt: true,
  decidedByUserId: true, decidedByRole: true, declaredOn: true, declaredPrecision: true, withdrawalCode: true, enteredById: true,
  enteredByRole: true, receivedAt: true, requestId: true, requestDigest: true, evidence: { select: { evidenceId: true } },
} satisfies Prisma.DecisionVersionSelect;
export type AnswerRow = Prisma.DecisionVersionGetPayload<{ select: typeof ANSWER_SELECT }>;

export function toDecisionRow(r: AnswerRow): DecisionVersionRow {
  const { evidence, ...rest } = r;
  return {
    ...rest,
    stage: rest.stage as Stage, status: rest.status as StoredDecisionStatus | null, scopeAnswer: rest.scopeAnswer as ScopeAnswer | null,
    decidedByRole: rest.decidedByRole as OutsideRole | null, declaredPrecision: rest.declaredPrecision as DeclaredPrecision | null,
    withdrawalCode: rest.withdrawalCode as WithdrawalCode | null, partCodes: rest.partCodes as PartCodes | null, answerCode: rest.answerCode as DecisionVersionRow['answerCode'],
    evidenceIds: evidence.map((e) => e.evidenceId).sort(),
  };
}

/** The record of one stage, or undefined for a manifest of the first two formats, which holds no open items. `of` names the manifest in an error. */
export async function readStageRecord(tx: TenantTx, m: SealManifest, of: string): Promise<StageRecord | undefined> {
  if (!formatHasItems(m.format)) return undefined;
  const manifest = m as SealManifestV3;
  const ids = manifestIds(manifest);
  const [decisionIds, answerIds] = [ids.itemDecisions ?? [], ids.history ?? []].map((list) => [...list]);
  const decisions = await tx.itemDecision.findMany({ where: { id: { in: decisionIds } }, select: DECISION_SELECT, orderBy: [{ receivedAt: 'asc' }, { id: 'asc' }] });
  const answers = await tx.decisionVersion.findMany({ where: { id: { in: answerIds } }, select: ANSWER_SELECT, orderBy: [{ questionId: 'asc' }, { versionNumber: 'asc' }] });
  // A named id with no row is a broken database, not a user's mistake: ids only in the message (NFR-PRIV-03).
  if (decisions.length !== decisionIds.length || answers.length !== answerIds.length) throw new Error(`documents: ${of} names decisions about findings, or answers behind them, that have no row`);

  const views = await itemDecisionViews(tx, decisions);
  const erased = await erasureDates(tx, 'decision_versions', answerIds);
  const people = await userRefs(tx, manifest.facts.flatMap((f) => (f.by === null ? [] : [f.by])));
  const contents = new Map<string, ContentRef>();
  for (const id of new Set(answers.map((a) => a.contentVersionId))) contents.set(id, await contentRefById(tx, id));
  return {
    decisions: new Map(views.map((d) => [d.id, d])),
    answers: new Map(answers.map((r): [string, RecordedAnswer] => [r.id, { row: toDecisionRow(r), content: contents.get(r.contentVersionId) as ContentRef, partTextsErased: erasedMark(erased.get(r.id), 'partTexts') }])),
    facts: [...manifest.facts].sort((a, b) => a.fact.localeCompare(b.fact) || a.number - b.number).map((f): RecordedFact => {
      const by = f.by === null ? null : people.get(f.by);
      if (by === undefined) throw new Error(`documents: fact ${f.id} names user ${f.by}, which has no account row`);
      return { fact: f.fact, number: f.number, value: f.value, by, at: f.at };
    }),
    own: loadContent(manifest.content.semver),
  };
}

/** What changed after `seal` was taken that its own decisions depend on, or undefined for a seal of the first two formats. */
export async function readSinceSeal(tx: TenantTx, projectId: string, seal: { id: string; stage: Stage; manifest: SealManifest }): Promise<SinceSeal | undefined> {
  if (!formatHasItems(seal.manifest.format)) return undefined;
  const said = (seal.manifest as SealManifestV3).facts.filter((f) => f.fact === 'development_stage').sort((a, b) => a.number - b.number).at(-1);
  const later = await tx.projectFact.findMany({
    where: { projectId, fact: 'development_stage', number: { gt: said?.number ?? 0 } }, orderBy: { number: 'asc' }, select: { value: true, at: true },
  });
  const now = later.at(-1);
  const newest = await tx.seal.findFirst({ where: { stageReview: { projectId, stage: seal.stage } }, orderBy: [{ sealedAt: 'desc' }, { sealNumber: 'desc' }], select: { id: true, sealedAt: true } });
  return {
    stage: now === undefined || now.value === (said?.value ?? null) ? null : { value: now.value, at: now.at.toISOString() },
    inUseSince: later.find((f) => f.value === 'deployed')?.at.toISOString() ?? null,
    newerSeal: newest === null || newest.id === seal.id ? null : newest.sealedAt.toISOString(),
  };
}
