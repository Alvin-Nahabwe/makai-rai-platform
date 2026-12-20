import { NextRequest, NextResponse } from 'next/server';
import { requireIdentityForApi } from '@/lib/auth/identity';
import { AppError } from '@/lib/http/errors';
import { ADMIN_ROUTE_COPY } from '@/lib/http/api/copy';
import { assertSameOrigin } from '@/lib/http/sameOrigin';
import { toResponse } from '@/lib/http/toResponse';
import { readJsonBody } from '@/lib/http/jsonBody';
import { logSecurityEvent } from '@/lib/security-logger';
import { randomBytes } from 'node:crypto';
import { adminCreateOrganisation } from '@/lib/data/definer';
import { deriveSlug } from '@/lib/data/preauth';
import { hashInvitationToken } from '@/lib/data/invitationToken';
import { INVITATION_TTL_MS, deliverInvitation } from '@/lib/data/members';
import { newOwnerInvitationView, organisationSlugForAdmin, ownerInvitationViewOf, parseCreateOrganisation } from '@/lib/data/admin';
import { requestDigest } from '@/lib/data/idempotency';
import { invitationAcceptUrl } from '@/lib/publicOrigin';
import type { CreateOrganisationResponse } from '@/types/api';

/**
 * Contract route row 41, S-24 (FR-ORG-01): the MAK-AI administrator creates an organisation, records its
 * institution's legal name on it and invites its first owner (no agreement record is written), in one definer
 * transaction (`admin_create_organisation`, which writes the `organisation_created` row): if any part fails,
 * nothing is created. The slug is derived from the name and never
 * chosen; a name with no Latin letters or digits gets `org-<random>`. The invitation token is 32
 * random bytes, stored only as its hash, and expires seven days later (FR-ORG-02's test). E-01 is sent after the
 * transaction has committed (MEM's `deliverInvitation`): a failed send still answers 201 with `emailSent: false`.
 * `acceptUrl` is returned only with `showLink`, which the definer records as `linkShownAt` (FR-ACC-10). The log
 * line holds ids only (NFR-OBS-01). Retry-safe by `requestId` (NFR-INT-02): the organisation's id is derived from the actor
 * and the request id, so a repeat answers 200 with the first organisation and invitation, no link and `emailSent:
 * false`; the same id with another body answers 409 `request_id_reused`.
 */
export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const identity = await requireIdentityForApi();
    if (identity.platformRole !== 'admin') throw new AppError(403, 'not_platform_admin', ADMIN_ROUTE_COPY.notPlatformAdmin);
    const now = new Date();
    const body = parseCreateOrganisation(await readJsonBody(req));
    const rawToken = randomBytes(32).toString('hex');
    invitationAcceptUrl(rawToken);   // throws now, before any write, when the public origin is not configured
    const slug = deriveSlug(body.name) || `org-${randomBytes(4).toString('hex')}`;
    const expiresAt = new Date(now.getTime() + INVITATION_TTL_MS);
    const digest = requestDigest({ path: {}, body });
    const { orgId, invitationId, replayed } = await adminCreateOrganisation({
      actorUserId: identity.userId, name: body.name, slug, legalName: body.legalName, ownerEmail: body.ownerEmail,
      tokenHash: hashInvitationToken(rawToken), expiresAt, linkShown: body.showLink, requestId: body.requestId, digest,
    });
    if (replayed) {
      // The first call's organisation and invitation, with no link (the token is never kept) and no email (as the owner-invitations route does).
      const invitation = await ownerInvitationViewOf(orgId, invitationId);
      return NextResponse.json({ orgId, slug: await organisationSlugForAdmin(orgId), invitation, acceptUrl: null, emailSent: false } satisfies CreateOrganisationResponse, { status: 200 });
    }
    logSecurityEvent('ADMIN_ACTION', 'warn', { userId: identity.userId, details: { action: 'organisation_created', orgId, invitationId } });
    // Nothing after the commit reads the database: the view is built from what was sent (the link must not be lost).
    const invitation = newOwnerInvitationView({ id: invitationId, email: body.ownerEmail, createdAt: now, expiresAt, linkShown: body.showLink });
    const sent = await deliverInvitation({ issued: { invitation, orgName: body.name, rawToken }, showLink: body.showLink, orgId, actorUserId: identity.userId });
    return NextResponse.json({ orgId, slug, ...sent } satisfies CreateOrganisationResponse, { status: 201 });
  } catch (e) {
    return toResponse(e);
  }
}
