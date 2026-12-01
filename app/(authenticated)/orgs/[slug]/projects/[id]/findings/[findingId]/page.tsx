import { cache } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { requireIdentity } from '@/lib/auth/identity';
import { requireOrgContextFor } from '@/lib/auth/context';
import { NotFoundError } from '@/lib/data/tenant';
import { loadFindingPage, type FindingPageData } from '@/lib/findings/pageData';
import { orNotFound } from '@/lib/auth/titleGate';
import { pageTitle } from '@/lib/ui/title';
import { FindingPageView } from '@/components/findings/FindingPageView';
import { formRequestOf } from '@/lib/findings/formRequest';
import { areaControlsShown } from '@/lib/findings/lines';
import RememberProject from '@/components/layout/RememberProject';

type Params = Promise<{ slug: string; id: string; findingId: string }>;

/**
 * The gates and the loader, once per request: the page and its title both read through this (React `cache()`), so a
 * finding of another project or organisation is the same `notFound()` for both and the title names nothing.
 */
const load = cache(async (slug: string, id: string, findingId: string): Promise<FindingPageData> => {
  const identity = await requireIdentity();
  let data: FindingPageData;
  try {
    const ctx = await requireOrgContextFor(identity.userId, slug, 'record:read');
    data = await loadFindingPage(ctx, identity, { projectId: id, findingId });
  } catch (e) {
    if (e instanceof NotFoundError) notFound();
    throw e;
  }
  return data;
});

/** The finding's own heading (its `h1`), then the project. */
export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug, id, findingId } = await params;
  const data = await orNotFound(load(slug, id, findingId));
  // Round 2, N2: the tab names what the heading names (an earlier finding by its gap sentence).
  return { title: pageTitle(data.kind === 'earlier' && data.gapSentence !== null ? data.gapSentence : data.title, data.projectName) };
}

/**
 * S-15, one finding of a project (FR-FND-01, 03 to 07; SRS 7.4.2 S-15 row). The gate is `record:read`, every role's, so this refuses
 * only a person who is not a member (404, ADR-0001). A finding of another project or organisation reads as not found (NFR-SEC-02):
 * `findingDetail` asks for the route's own project. A role that cannot act gets the page with the action absent or its M-26 line
 * (owner question B21). `params` is a Promise (node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/page.md).
 */
export default async function FindingPage({ params, searchParams }: { params: Params; searchParams?: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const { slug, id, findingId } = await params;
  const data = await load(slug, id, findingId);
  // The add form's opener in the address (design §7 S-15; fix round 1): "Use this control" and S-14's "Add a mitigation". A
  // request the page will not honour comes back refused with its reason, and the view says so (sfh C1).
  const sp = (await searchParams) ?? {};
  const request = formRequestOf({ control: sp.control, add: sp.add },
    {
      controls: data.controls, canMitigate: data.canMitigate, open: data.detail.state === 'open',
      // Ruling T9-R3: an area finding whose open lines no control covers offers no control; its refusal says so.
      noneCovered: data.kind === 'area' && !areaControlsShown(data.lines),
    });
  return (
    <>
      <FindingPageView data={data} request={request} />
      <RememberProject userId={data.viewer.userId} orgSlug={slug} projectId={data.projectId} />
    </>
  );
}
