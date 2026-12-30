import { cache } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { requireIdentity } from '@/lib/auth/identity';
import { requireOrgContextFor } from '@/lib/auth/context';
import type { OrgContext } from '@/lib/data/tenant';
import { can } from '@/lib/authz/policy';
import { withOrg } from '@/lib/data/tenant';
import { listStageReviews } from '@/lib/data/reviews';
import { listSeals } from '@/lib/data/seals';
import { documentStatuses } from '@/lib/data/documentStatus';
import { documentDraft, documentSummaries, listDocuments, SealUnreadableError, typedFieldsOf } from '@/lib/data/documents';
import { runningContent } from '@/lib/content/loader';
import { DOCUMENT_TITLES, DOCUMENTS_COPY } from '@/lib/documents/copy';
import { orNotFound } from '@/lib/auth/titleGate';
import { pageTitle } from '@/lib/ui/title';
import type { SealView } from '@/types/api';
import { DOCUMENT_TYPES, STAGES, type DocumentType } from '@/types/record';
import { MSG_SEAL_CHECK_FAILED, otherStageSealFailed } from '@/lib/documents/copy';
import { RENDERERS } from '@/lib/documents/render';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import { logSecurityEvent } from '@/lib/security-logger';
import { ArchivedBanner } from '@/components/project/ArchivedBanner';
import { GenerateDocumentForm, NeverSealed, type GenerateDocumentFormProps, type GenerateFormLayout } from '@/components/documents/GenerateDocumentForm';
import { IssuedDocumentsList } from '@/components/documents/IssuedDocumentsList';
import { DocumentTerms, DocumentsLead } from '@/components/documents/DocumentsIntro';
import RememberProject from '@/components/layout/RememberProject';
import { PageHeader } from '@/components/ui/PageHeader';

interface PageProps {
  params: Promise<{ slug: string; id: string; reviewId: string }>;
}

/**
 * The gates, the project read and the review lookup, once per request: the page and its title both read through this
 * (React `cache()`), so a project not visible, or a review not of this project, is the same `notFound()` for both and
 * the title names nothing. The page's later reads stay in the page.
 */
const load = cache(async (slug: string, id: string, reviewId: string) => {
  const identity = await requireIdentity();
  const ctx = await requireOrgContextFor(identity.userId, slug, 'record:read');
  const project = await withOrg(ctx, (tx) => tx.project.findUnique({ where: { id }, select: { id: true, name: true, archivedAt: true } }));
  if (project === null) notFound();
  const review = (await listStageReviews(ctx, id)).find((r) => r.id === reviewId);
  if (review === undefined) notFound();
  return { identity, ctx, project, review };
});

/** The review's documents, then the project. */
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug, id, reviewId } = await params;
  const { project, review } = await orNotFound(load(slug, id, reviewId));
  return { title: pageTitle(DOCUMENTS_COPY.titles.documentsOf(review.name), project.name) };
}

/**
 * The fields, the boxes and the summary of each document follow the map of the chosen seal's questions, so each content version among
 * the usable seals has its own, worked out from its newest seal that can be read. The form changes them with the seal. `failed` has the
 * seals found unreadable on the way, and `otherStage` the stage whose latest seal is: every document needs that one, so none can be made.
 */
async function layoutsPerVersion(ctx: OrgContext, of: { projectId: string; reviewId: string }, usable: readonly SealView[], drafts: Record<DocumentType, Record<string, string>>) {
  const failed = new Set<string>();
  const read: Array<{ s: SealView; summaries: Awaited<ReturnType<typeof documentSummaries>> }> = [];
  for (const s of usable) {
    if (read.some((r) => r.s.contentSemver === s.contentSemver)) continue;
    try {
      read.push({ s, summaries: await documentSummaries(ctx, { ...of, sealId: s.id }, drafts) });
    } catch (e) {
      // Only a seal that cannot be read; the snapshot has logged it. Anything else is a fault and stops the page.
      if (!(e instanceof SealUnreadableError)) throw e;
      if (!e.seal.chosen) return { layouts: [], failed, otherStage: e.seal.stage };
      failed.add(e.seal.id);
    }
  }
  const layouts = read.map(({ s, summaries }, i) => {
    const partsOf = (t: DocumentType): GenerateFormLayout => {
      const own = summaries[t];
      return {
        neverSealedStages: own?.neverSealedStages ?? [], typedFields: typedFieldsOf(t, s.contentSemver),
        fromRecord: own === null ? null : { fields: own.fields, questions: own.questions, notRecorded: own.notRecorded, ...(i > 0 && { sealNumber: s.sealNumber }) },
      };
    };
    return { semver: s.contentSemver, partsOf };
  });
  return { layouts, failed, otherStage: null };
}

/**
 * S-18, the documents of one stage review (W-9; FR-DOC-01 to 05, FR-DOC-08; UX-20). Every member reads it (`record:read`) and sees
 * the issued documents; the generate form is for `document:generate` roles of a live project, and the drafts of typed values are
 * read only for them. A review of another organisation or project is not found (RLS, then the review-to-project check) before
 * anything else is read. A review never sealed shows only the way to seal it.
 */
export default async function DocumentsPage({ params }: PageProps) {
  const { slug, id, reviewId } = await params;
  const { identity, ctx, project, review } = await load(slug, id, reviewId);

  const archived = project.archivedAt !== null;
  const [seals, documents] = await Promise.all([listSeals(ctx, reviewId), listDocuments(ctx, { projectId: id, reviewId })]);
  const latestNumber = seals.reduce<number | null>((n, s) => (n === null || s.sealNumber > n ? s.sealNumber : n), null);
  const canGenerate = can(ctx.role, 'document:generate') && !archived;
  const canWithdraw = can(ctx.role, 'document:withdraw') && !archived;
  const usable = seals.filter((s) => s.bytesMatch);

  // The documents with a generator.
  const offered = DOCUMENT_TYPES.filter((t) => RENDERERS[t] !== null);
  let formProps: GenerateDocumentFormProps | null = null;
  // A seal that fails its check cannot be a source (NFR-INT-05): the form's place holds that line, and the issued list and its downloads stay.
  let failedLine = canGenerate && seals.length > 0 && usable.length === 0 ? MSG_SEAL_CHECK_FAILED : null;
  const failing = canGenerate ? seals.filter((x) => !x.bytesMatch) : [];
  for (const s of failing) logSecurityEvent('SEAL_CHECK_FAILED', 'error', { details: { sealId: s.id, reviewId, kind: 'bytes_mismatch' } });
  if (canGenerate && usable.length > 0) {
    const drafts = Object.fromEntries(await Promise.all(DOCUMENT_TYPES.map(async (t) => [t, await documentDraft(ctx, id, t)] as const))) as Record<DocumentType, Record<string, string>>;
    const { layouts: perVersion, failed, otherStage } = await layoutsPerVersion(ctx, { projectId: id, reviewId }, usable, drafts);
    if (otherStage !== null) failedLine = otherStageSealFailed(FINDINGS_COPY.stages[otherStage]);
    else if (perVersion.length === 0) failedLine = MSG_SEAL_CHECK_FAILED;
    else {
      const help = runningContent().documentHelp;
      formProps = {
        orgSlug: slug, projectId: id, reviewId,
        seals: seals.map((s) => ({ sealId: s.id, sealNumber: s.sealNumber, reviewId, reviewName: review.name, sealedAt: s.sealedAt, latest: s.sealNumber === latestNumber, bytesMatch: s.bytesMatch && !failed.has(s.id), contentSemver: s.contentSemver })),
        documents: offered.map((t) => ({
          type: t, title: DOCUMENT_TITLES[t], help: help[t], draft: drafts[t], ...perVersion[0].partsOf(t),
          otherVersions: Object.fromEntries(perVersion.slice(1).map((v) => [v.semver, v.partsOf(t)])),
        })),
      };
    }
  }
  const statuses = await documentStatuses(ctx, id, documents, new Set(failing.map((s) => s.id)));
  const form = formProps === null ? null : <GenerateDocumentForm {...formProps} />;
  // The other stages the form's never-sealed notes name, defined under the heading before those notes use them.
  const named = new Set(formProps?.documents.flatMap((d) => [d, ...Object.values(d.otherVersions ?? {})]).flatMap((v) => v.neverSealedStages) ?? []);
  const otherStages = STAGES.filter((st) => st !== review.stage && named.has(st));

  return (
    <div className="page-content">
      <ArchivedBanner archived={archived} />
      <PageHeader title={DOCUMENTS_COPY.page.heading} lead={<DocumentsLead reviewName={review.name} stage={review.stage} />} />
      <DocumentTerms stages={otherStages} finding={form !== null} />
      {seals.length === 0 ? <NeverSealed orgSlug={slug} projectId={id} reviewId={reviewId} /> : (
        <>
          {form !== null ? <section className="documents-section" aria-labelledby="documents-generate"><h2 id="documents-generate">{DOCUMENTS_COPY.page.chooseHeading}</h2>{form}</section> : null}
          {failedLine !== null ? <section className="documents-section" aria-labelledby="documents-generate"><h2 id="documents-generate">{DOCUMENTS_COPY.page.chooseHeading}</h2><p>{failedLine}</p></section> : null}
          <section className="documents-section" aria-labelledby="documents-issued">
            <h2 id="documents-issued">{DOCUMENTS_COPY.page.issuedHeading}</h2>
            <IssuedDocumentsList orgSlug={slug} documents={documents} statuses={statuses} latestSealNumber={latestNumber} canWithdraw={canWithdraw} />
          </section>
        </>
      )}
      <RememberProject userId={identity.userId} orgSlug={slug} projectId={project.id} />
    </div>
  );
}
