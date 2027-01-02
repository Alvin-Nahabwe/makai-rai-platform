// FR-DEC-07 NFR-INT-02 replay case for app/api/v1/orgs/[slug]/projects/[id]/item-decisions/[decisionId]/end/route.ts
import { randomUUID } from 'node:crypto';
import type { ReplayCase } from '../../helpers/replayCases';
import { testDb } from '../../helpers/db';
import { idsOf, validRequestFor } from '../../helpers/routeDriver';

const ROUTE = 'app/api/v1/orgs/[slug]/projects/[id]/item-decisions/[decisionId]/end/route.ts';
/** The owner ends an acceptance that still stands. */
export const replayCase: ReplayCase = {
  route: ROUTE,
  method: 'POST',
  async prepare(fx) {
    const ids = await idsOf(fx, ROUTE);
    const body = { ...(validRequestFor(ROUTE, 'POST', ids).body as Record<string, unknown>), requestId: randomUUID() };
    return {
      role: 'owner',
      params: { slug: fx.org.slug, id: ids.id, decisionId: ids.decisionId },
      body: () => ({ ...body }),
      changedBody: () => ({ ...body, reason: 'Another reason.' }),
      rows: () => testDb.itemDecision.count({ where: { projectId: ids.id } }),
      resourceId: (json) => (json as { id: string }).id,
    };
  },
};
