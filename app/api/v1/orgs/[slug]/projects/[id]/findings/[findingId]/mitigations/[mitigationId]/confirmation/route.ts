import { NextRequest, NextResponse } from 'next/server';
import { requireOrgContextWithIdentity } from '@/lib/auth/context';
import { confirmAction } from '@/lib/data/actionConfirmations';
import { requestDigest } from '@/lib/data/idempotency';
import { parseConfirmAction } from '@/lib/findings/validate';
import { readJsonBody } from '@/lib/http/jsonBody';
import { assertSameOrigin } from '@/lib/http/sameOrigin';
import { toResponse } from '@/lib/http/toResponse';

/**
 * A second person confirms that a mitigation was done (FR-FND-04). Same-origin check, the gate (`mitigation:confirm`: everyone but viewers),
 * the body's shape, the digest, then the service: 201 with the version and its confirmation, 200 for a repeat of the request, 409 when the
 * version is no longer the current one, is not done, is the person's own work, or is confirmed already.
 */
export async function POST(
  req: NextRequest, { params }: { params: Promise<{ slug: string; id: string; findingId: string; mitigationId: string }> },
) {
  const { slug, id, findingId, mitigationId } = await params;
  try {
    assertSameOrigin(req);
    const { identity, ctx } = await requireOrgContextWithIdentity(slug, 'mitigation:confirm');
    const request = parseConfirmAction(await readJsonBody(req));
    const digest = requestDigest({ path: { id, findingId, mitigationId }, body: request });
    const out = await confirmAction(ctx, { userId: identity.userId, role: ctx.role }, { ...request, projectId: id, findingId, mitigationId }, digest);
    return NextResponse.json(out.value, { status: out.replayed ? 200 : 201 });
  } catch (e) {
    return toResponse(e);
  }
}
