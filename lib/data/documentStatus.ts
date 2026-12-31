import type { IssuedDocumentView } from '@/types/api';
import type { LoadedContent } from '@/types/content';
import { STAGES, type CalendarDate, type ScopeAnswer, type Stage, type StoredDecisionStatus } from '@/types/record';
import type { SealManifest, SealManifestV3 } from '@/types/seal';
import { loadContent, questionApplies, runningContent } from '@/lib/content/loader';
import { usesTypedFindings } from '@/lib/content/typedFindings';
import { layoutSeal, loadFieldMapOf } from '@/lib/documents/fieldMaps';
import { formatHasItems, trustedManifest } from '@/lib/integrity/sealCheck.mjs';
import { logSecurityEvent } from '@/lib/security-logger';
import { standsOtherwise } from '@/lib/seal/standing';
import { manifestOfNow, readManifestNow } from './documents';
import { withOrg, type OrgContext } from './tenant';

/**
 * What the list of issued documents says beside each document. `approved`: for each seal it was made from, the day its version of the
 * questions was approved. `answersChanged`: whether an answer that it prints is another one now, and `statesChanged`: whether what it says
 * about open questions and decisions is; both null when a seal of it cannot be read.
 */
export interface DocumentStatus { approved: Array<{ stage: Stage; on: CalendarDate }>; answersChanged: boolean | null; statesChanged: boolean | null }

type Row = { id: string; questionId: string; status: StoredDecisionStatus | null; scopeAnswer: ScopeAnswer | null; receivedAt: Date };
/** What stands for a question: the answer itself, or the personal data answer that switches it off, which reads "Does not apply". Null where nothing does. */
type Standing = { id: string; status: StoredDecisionStatus | null } | null;
/** The time of issue is kept to the whole second, so an answer is compared with it by its second too. */
const secondOf = (at: Date | undefined): number => (at === undefined ? 0 : Math.floor(at.getTime() / 1000));
const same = (a: Standing, b: Standing): boolean => a?.id === b?.id;

/** As the seal records it. A withdrawn answer is none there, and none in a document. */
function sealedStanding(m: SealManifest, question: string): Standing {
  const d = m.decisions.find((x) => x.question === question);
  if (d === undefined) return null;
  if ('derived' in d) return { id: d.from, status: 'not_applicable' };
  return 'id' in d ? { id: d.id, status: d.status } : null;
}

/** As it is now, by the rule a seal taken now would follow. `contradicted`: the project's form says that personal data is used, and a "No" to that question then switches nothing off. */
function standingNow(content: LoadedContent, question: string, now: ReadonlyMap<string, Row>, contradicted: boolean): Standing {
  const gate = [...content.questions.values()].find((q) => q.type === 'gate');
  const answer = gate === undefined ? undefined : now.get(gate.id);
  if (answer !== undefined && answer.status !== 'withdrawn' && !contradicted && !questionApplies(content, question, answer.scopeAnswer)) return { id: answer.id, status: 'not_applicable' };
  const row = now.get(question);
  return row === undefined || row.status === 'withdrawn' ? null : { id: row.id, status: row.status };
}

/**
 * The status of each document of the project (FR-DOC-04). It is worked out from the document's own seals and field map and stored
 * nowhere, so it holds for documents of every age. An erasure makes no new answer and is no change. For a stage that had no seal the
 * document prints that nothing was recorded, so there an answer counts when it came after the document. The states are compared with those
 * that a seal of the stage taken now would hold, for each seal that holds states: a last day that passed since is a change. `logged`: the seals whose
 * failure the caller has logged.
 */
export async function documentStatuses(ctx: OrgContext, projectId: string, documents: readonly IssuedDocumentView[], logged: ReadonlySet<string> = new Set()): Promise<Map<string, DocumentStatus>> {
  if (documents.length === 0) return new Map();
  const { seals, current, onFinding, form, present } = await withOrg(ctx, async (tx) => {
    const sealRows = await tx.seal.findMany({
      where: { id: { in: [...new Set(documents.flatMap((d) => d.seals.map((s) => s.sealId)))] } },
      select: { id: true, manifest: true, fingerprint: true, sealedAt: true, stageReview: { select: { stage: true } }, contentVersion: { select: { publishedAt: true, semver: true } } },
    });
    const rows = await tx.$queryRaw<Row[]>`
      SELECT DISTINCT ON ("questionId") "id", "questionId", "status", "scopeAnswer", "receivedAt" FROM "decision_versions"
      WHERE "projectId" = ${projectId} ORDER BY "questionId", "versionNumber" DESC`;
    const lines = await tx.findingLine.findMany({ where: { projectId }, distinct: ['questionId'], select: { questionId: true } });
    const alone = await tx.finding.findMany({ where: { projectId, source: 'shortfall' }, distinct: ['questionId'], select: { questionId: true } });
    const form = await tx.projectMetadata.findFirst({ where: { projectId }, select: { processesPersonalData: true } });
    const opened = sealRows.map((s) => ({ ...s, gate: trustedManifest({ sealId: s.id, manifestBytes: s.manifest, fingerprint: s.fingerprint }) }));
    // What a seal taken now would hold of each stage whose seal holds states. Nobody seals: its header is compared with nothing.
    const holding = new Set(opened.flatMap((s) => (s.gate.kind === 'trusted' && formatHasItems(s.gate.manifest.format) ? [s.stageReview.stage as Stage] : [])));
    const present = new Map<Stage, SealManifestV3>();
    if (holding.size > 0) {
      const now = await readManifestNow(tx, projectId, { userId: 'nobody', role: ctx.role });
      for (const stage of holding) present.set(stage, (await manifestOfNow(tx, now, stage)).manifest as SealManifestV3);
    }
    return { form, present, seals: opened, current: new Map(rows.map((r) => [r.questionId, r])), onFinding: new Set([...lines, ...alone].map((r) => r.questionId)) };
  }, { isolationLevel: 'RepeatableRead' });
  const sealOf = new Map(seals.map((s) => {
    const stage = s.stageReview.stage as Stage;
    const { gate } = s;
    // An error and not critical: nothing was refused because of it.
    if (gate.kind !== 'trusted' && !logged.has(s.id)) logSecurityEvent('SEAL_CHECK_FAILED', 'error', { details: { sealId: s.id, stage, kind: gate.kind } });
    return [s.id, { stage, sealedAt: s.sealedAt, on: s.contentVersion.publishedAt.toISOString().slice(0, 10), semver: s.contentVersion.semver, manifest: gate.kind === 'trusted' ? gate.manifest : null }] as const;
  }));

  type Own = NonNullable<ReturnType<typeof sealOf.get>>;
  /** The questions that a document is laid out by, and what its fields read. A plan reads its whole stage by a rule of its own below. */
  const layoutOf = (d: IssuedDocumentView, own: readonly Own[]) => {
    const content = loadContent(layoutSeal(d.documentType, own[0].stage, own[0], (stage) => own.find((s) => s.stage === stage), (s) => s.semver).semver);
    return { content, sources: d.documentType === 'mitigation_plan' ? [] : loadFieldMapOf(d.documentType, content.semver).fields.flatMap((e) => e.sources) };
  };
  /** The questions whose answers these sources print. */
  const answersOf = (sources: ReturnType<typeof layoutOf>['sources']): ReadonlySet<string> => new Set(sources.flatMap((s) => ('questionId' in s ? [s.questionId] : s.kind === 'results' ? s.questionIds : [])));
  /** What a plan counts of a "Yes": whether it gives the result it is asked for, and whether a record is linked to it. */
  const backed = (m: SealManifest, question: string): string => {
    const x = m.decisions.find((e) => e.question === question);
    return x === undefined || !('id' in x) ? '' : JSON.stringify(['parts' in x && (x as { parts: { codes: { result?: string } } | null }).parts?.codes.result !== undefined, x.evidence.length > 0]);
  };
  const changed = (d: IssuedDocumentView): boolean | null => {
    const own = d.seals.map((s) => sealOf.get(s.sealId)).filter((s) => s !== undefined);
    const home = own[0];
    if (home === undefined || own.some((s) => s.manifest === null)) return null;
    const { content, sources } = layoutOf(d, own);
    const gate = [...content.questions.values()].find((q) => q.type === 'gate');
    /** The answer in the document and the one now, where they are not the same. */
    const change = (question: string, stage: Stage): [Standing, Standing] | null => {
      const seal = own.find((s) => s.stage === stage);
      // A document from before findings had types prints that such a question does not apply. The new rule alone changes nothing about it; an answer
      // to the question, or to the one on personal data, that came after the seal does, also where the document was made after that answer.
      const cameAfter = (id: string | undefined): boolean => {
        const at = id === undefined ? undefined : current.get(id)?.receivedAt;
        return at !== undefined && (seal === undefined ? secondOf(at) > secondOf(new Date(d.issuedAt)) : at > seal.sealedAt);
      };
      const answeredSince = usesTypedFindings(runningContent()) && (cameAfter(question) || cameAfter(gate?.id));
      const contradicted = form?.processesPersonalData === true && (answeredSince || formatHasItems(((seal ?? home).manifest as SealManifest).format));
      const now = standingNow(content, question, current, contradicted);
      if (seal === undefined) return now !== null && secondOf(current.get(question)?.receivedAt) > secondOf(new Date(d.issuedAt)) ? [null, now] : null;
      const then = sealedStanding(seal.manifest as SealManifest, question);
      return same(then, now) ? null : [then, now];
    };
    const questions = [...content.questions.values()];
    const isPlan = d.documentType === 'mitigation_plan';
    // Such a document quotes the answer of every open question of its stage, and counts those with no answer.
    const then = home.manifest as SealManifest;
    const stageNow = formatHasItems(then.format) && (isPlan || sources.some((s) => s.kind === 'stage' && s.show === 'card')) ? present.get(home.stage) : undefined;
    if (stageNow !== undefined) {
      const listed = new Set([...(then as SealManifestV3).items, ...stageNow.items].map((i) => i.question));
      const told = questions.some((q) => {
        const other = q.type !== 'gate' && q.stage === home.stage ? change(q.id, q.stage) : null;
        return other !== null && (listed.has(q.id) || other.includes(null) || (isPlan && backed(then, q.id) !== backed(stageNow, q.id)));
      });
      if (told) return true;
    }
    // A plan lists what is short, what does not apply and what nobody answered. "Yes" after "Yes" is none of these.
    if (isPlan) return questions.some((q) => q.type !== 'gate' && q.stage === home.stage && change(q.id, q.stage)?.some((x) => x?.status !== 'done') === true);
    const printed = answersOf(sources);
    // A card also prints findings, with a line for each question of their areas that was short.
    const lists = sources.filter((s) => s.kind === 'findings');
    return questions.some((q) => {
      const listed = lists.some((s) => s.stage === q.stage && (s.areas === undefined || (q.primaryArea !== undefined && s.areas.includes(q.primaryArea))));
      const other = printed.has(q.id) || listed ? change(q.id, q.stage) : null;
      if (other === null || printed.has(q.id)) return other !== null;
      // A finding that a "Yes" had put in place is open again when that answer is taken back.
      return other.some((x) => x?.status === 'partly' || x?.status === 'not_yet') || (other[1] === null && onFinding.has(q.id));
    });
  };
  const otherwise = (d: IssuedDocumentView): boolean | null => {
    const own = d.seals.map((s) => sealOf.get(s.sealId)).filter((s) => s !== undefined);
    if (own.length === 0 || own.some((s) => s.manifest === null)) return null;
    // A plan has one stage, and a card tells all of its own stage; of the others it reads the answers that it prints.
    const printedIn = (stage: Stage): ReadonlySet<string> | undefined => {
      const { sources } = layoutOf(d, own);
      return d.documentType === 'mitigation_plan' || sources.some((s) => s.kind === 'stage' && s.stage === stage) ? undefined : answersOf(sources);
    };
    return own.some((s) => formatHasItems((s.manifest as SealManifest).format)
      && standsOtherwise(s.manifest as SealManifestV3, present.get(s.stage) as SealManifestV3, (q) => runningContent().questions.has(q), printedIn(s.stage)));
  };
  return new Map(documents.map((d) => [d.id, {
    approved: d.seals.flatMap((s) => { const x = sealOf.get(s.sealId); return x === undefined ? [] : [{ stage: x.stage, on: x.on }]; }).sort((a, b) => STAGES.indexOf(a.stage) - STAGES.indexOf(b.stage)),
    answersChanged: changed(d), statesChanged: otherwise(d),
  }]));
}
