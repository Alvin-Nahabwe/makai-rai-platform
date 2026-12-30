import { NextRequest, NextResponse } from 'next/server';
import { requireOrgContextWithIdentity } from '@/lib/auth/context';
import { endItemDecision } from '@/lib/data/itemDecisions';
import { requestDigest } from '@/lib/data/idempotency';
import { parseEndDecision } from '@/lib/findings/itemDecisionRules';
import { readJsonBody } from '@/lib/http/jsonBody';
import { assertSameOrigin } from '@/lib/http/sameOrigin';
import { toResponse } from '@/lib/http/toResponse';

/**
 * End a decision that still stands, an exception included (FR-FND-06). Same-origin check, the gate (`risk:accept`: owners and admins), the
 * body's shape, the digest, then the service: 201 with the row that ends it, 200 for a repeat of the request, 409 `decision_not_standing`
 * when it was replaced or has ended already.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string; id: string; decisionId: string }> }) {
  const { slug, id, decisionId } = await params;
  try {
    assertSameOrigin(req);
    const { identity, ctx } = await requireOrgContextWithIdentity(slug, 'risk:accept');
    const request = parseEndDecision(await readJsonBody(req));
    const digest = requestDigest({ path: { id, decisionId }, body: request });
    const out = await endItemDecision(ctx, { userId: identity.userId, role: ctx.role }, { ...request, projectId: id, decisionId }, digest);
    return NextResponse.json(out.value, { status: out.replayed ? 200 : 201 });
  } catch (e) {
    return toResponse(e);
  }
}
