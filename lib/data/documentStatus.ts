import type { IssuedDocumentView } from '@/types/api';
import type { LoadedContent } from '@/types/content';
import { STAGES, type CalendarDate, type ScopeAnswer, type Stage, type StoredDecisionStatus } from '@/types/record';
import type { SealManifest } from '@/types/seal';
import { loadContent, questionApplies } from '@/lib/content/loader';
import { loadFieldMapOf } from '@/lib/documents/fieldMaps';
import { trustedManifest } from '@/lib/integrity/sealCheck.mjs';
import { logSecurityEvent } from '@/lib/security-logger';
import { withOrg, type OrgContext } from './tenant';

/**
 * What the list of issued documents says beside each document. `approved`: for each seal it was made from, the day its version of the
 * questions was approved. `answersChanged`: whether an answer that it prints is another one now, null when a seal of it cannot be read.
 */
export interface DocumentStatus { approved: Array<{ stage: Stage; on: CalendarDate }>; answersChanged: boolean | null }

type Row = { id: string; questionId: string; status: StoredDecisionStatus | null; scopeAnswer: ScopeAnswer | null; receivedAt: Date };
/** What stands for a question: the answer itself, or the personal data answer that switches it off. Null where nothing does. `yes`: a plain "Yes". */
type Standing = { id: string; yes: boolean } | null;
/** The time of issue is kept to the whole second, so an answer is compared with it by its second too. */
const secondOf = (at: Date | undefined): number => (at === undefined ? 0 : Math.floor(at.getTime() / 1000));
const same = (a: Standing, b: Standing): boolean => a?.id === b?.id;

/** As the seal records it. A withdrawn answer is none there, and none in a document. */
function sealedStanding(m: SealManifest, question: string): Standing {
  const d = m.decisions.find((x) => x.question === question);
  if (d === undefined) return null;
  if ('derived' in d) return { id: d.from, yes: false };
  return 'id' in d ? { id: d.id, yes: d.status === 'done' } : null;
}

/** As it is now, by the rule a seal taken now would follow. */
function standingNow(content: LoadedContent, question: string, now: ReadonlyMap<string, Row>): Standing {
  const gate = [...content.questions.values()].find((q) => q.type === 'gate');
  const answer = gate === undefined ? undefined : now.get(gate.id);
  if (answer !== undefined && answer.status !== 'withdrawn' && !questionApplies(content, question, answer.scopeAnswer)) return { id: answer.id, yes: false };
  const row = now.get(question);
  return row === undefined || row.status === 'withdrawn' ? null : { id: row.id, yes: row.status === 'done' };
}

/**
 * The status of each document of the project (FR-DOC-04). It is worked out from the document's own seals and field map and stored
 * nowhere, so it holds for documents of every age. An erasure makes no new answer and is no change. For a stage that had no seal the
 * document prints that nothing was recorded, so there an answer counts when it came after the document. `logged`: the seals whose
 * failure the caller has logged.
 */
export async function documentStatuses(ctx: OrgContext, projectId: string, documents: readonly IssuedDocumentView[], logged: ReadonlySet<string> = new Set()): Promise<Map<string, DocumentStatus>> {
  if (documents.length === 0) return new Map();
  const { seals, current } = await withOrg(ctx, async (tx) => {
    const sealRows = await tx.seal.findMany({
      where: { id: { in: [...new Set(documents.flatMap((d) => d.seals.map((s) => s.sealId)))] } },
      select: { id: true, manifest: true, fingerprint: true, stageReview: { select: { stage: true } }, contentVersion: { select: { publishedAt: true, semver: true } } },
    });
    const rows = await tx.$queryRaw<Row[]>`
      SELECT DISTINCT ON ("questionId") "id", "questionId", "status", "scopeAnswer", "receivedAt" FROM "decision_versions"
      WHERE "projectId" = ${projectId} ORDER BY "questionId", "versionNumber" DESC`;
    return { seals: sealRows, current: new Map(rows.map((r) => [r.questionId, r])) };
  });
  const sealOf = new Map(seals.map((s) => {
    const stage = s.stageReview.stage as Stage;
    const gate = trustedManifest({ sealId: s.id, manifestBytes: s.manifest, fingerprint: s.fingerprint });
    // An error and not critical: nothing was refused because of it.
    if (gate.kind !== 'trusted' && !logged.has(s.id)) logSecurityEvent('SEAL_CHECK_FAILED', 'error', { details: { sealId: s.id, stage, kind: gate.kind } });
    return [s.id, { stage, on: s.contentVersion.publishedAt.toISOString().slice(0, 10), semver: s.contentVersion.semver, manifest: gate.kind === 'trusted' ? gate.manifest : null }] as const;
  }));

  const changed = (d: IssuedDocumentView): boolean | null => {
    const own = d.seals.map((s) => sealOf.get(s.sealId)).filter((s) => s !== undefined);
    const home = own[0];
    if (home === undefined || own.some((s) => s.manifest === null)) return null;
    const content = loadContent(home.semver);
    const differs = (question: string, stage: Stage): boolean => {
      const [now, seal] = [standingNow(content, question, current), own.find((s) => s.stage === stage)];
      if (seal === undefined) return now !== null && secondOf(current.get(question)?.receivedAt) > secondOf(new Date(d.issuedAt));
      const then = sealedStanding(seal.manifest as SealManifest, question);
      if (same(then, now)) return false;
      // A plan lists what is missing, what does not apply and what asks for a result. A plain "Yes" that stays one is not in it.
      if (d.documentType !== 'mitigation_plan') return true;
      return [then, now].some((x) => x !== null && !x.yes) || content.questions.get(question)?.answerParts?.some((p) => p.id === 'result') === true;
    };
    if (d.documentType === 'mitigation_plan') return [...content.questions.values()].some((q) => q.stage === home.stage && q.type !== 'gate' && differs(q.id, q.stage));
    const printed = new Set(loadFieldMapOf(d.documentType, content.semver).fields.flatMap((e) => e.sources.flatMap((s) => ('questionId' in s ? [s.questionId] : []))));
    return [...printed].some((q) => { const stage = content.questions.get(q)?.stage; return stage !== undefined && differs(q, stage); });
  };
  return new Map(documents.map((d) => [d.id, {
    approved: d.seals.flatMap((s) => { const x = sealOf.get(s.sealId); return x === undefined ? [] : [{ stage: x.stage, on: x.on }]; }).sort((a, b) => STAGES.indexOf(a.stage) - STAGES.indexOf(b.stage)),
    answersChanged: changed(d),
  }]));
}
