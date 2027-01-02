import { NextRequest, NextResponse } from 'next/server';
import { requireOrgContextWithIdentity } from '@/lib/auth/context';
import { recordException } from '@/lib/data/itemDecisions';
import { requestDigest } from '@/lib/data/idempotency';
import { parseException } from '@/lib/findings/itemDecisionRules';
import { readJsonBody } from '@/lib/http/jsonBody';
import { assertSameOrigin } from '@/lib/http/sameOrigin';
import { toResponse } from '@/lib/http/toResponse';

/**
 * Record an exception that a body with the authority granted (FR-FND-05), for open items whose rule can be waived. The gate is that of
 * answering a question (`decision:write`), because the decision is the body's and this records it. Otherwise as `item-decisions`.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  try {
    assertSameOrigin(req);
    const { identity, ctx } = await requireOrgContextWithIdentity(slug, 'decision:write');
    const request = parseException(await readJsonBody(req));
    const digest = requestDigest({ path: { id }, body: request });
    const out = await recordException(ctx, { userId: identity.userId, role: ctx.role }, { ...request, projectId: id }, digest);
    return NextResponse.json(out.value, { status: out.replayed ? 200 : 201 });
  } catch (e) {
    return toResponse(e);
  }
}
