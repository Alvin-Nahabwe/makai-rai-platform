import { NextRequest, NextResponse } from 'next/server';
import { requireOrgContextWithIdentity } from '@/lib/auth/context';
import { recordItemDecision } from '@/lib/data/itemDecisions';
import { requestDigest } from '@/lib/data/idempotency';
import { parseItemDecision } from '@/lib/findings/itemDecisionRules';
import { readJsonBody } from '@/lib/http/jsonBody';
import { assertSameOrigin } from '@/lib/http/sameOrigin';
import { toResponse } from '@/lib/http/toResponse';

/**
 * Decide on open items (FR-FND-05, FR-FND-06): accept a risk (also of a whole finding from before findings had types, or raised by hand), go on without an examination, say that a question no longer applies, or record
 * what cannot be established. Same-origin check, the gate (`risk:accept`: owners and admins), the body's shape, the digest of the path id
 * and the parsed body, then the service: 201 with one decision for each item, 200 for a repeat of the request, 409 `answer_moved` with the
 * number of a later answer, 409 `item_over` with the state of an item that is not open any more, 409 `finding_moved`
 * with the newer findings that hold the questions of an older one.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  try {
    assertSameOrigin(req);
    const { identity, ctx } = await requireOrgContextWithIdentity(slug, 'risk:accept');
    const request = parseItemDecision(await readJsonBody(req));
    const digest = requestDigest({ path: { id }, body: request });
    const out = await recordItemDecision(ctx, { userId: identity.userId, role: ctx.role }, { ...request, projectId: id }, digest);
    return NextResponse.json(out.value, { status: out.replayed ? 200 : 201 });
  } catch (e) {
    return toResponse(e);
  }
}
