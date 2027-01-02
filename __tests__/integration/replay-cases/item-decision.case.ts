// FR-DEC-07 NFR-INT-02 replay case for app/api/v1/orgs/[slug]/projects/[id]/item-decisions/route.ts
import { randomUUID } from 'node:crypto';
import type { ReplayCase } from '../../helpers/replayCases';
import { useFixtureContent as publishFixtureContent } from '../../helpers/content';
import { testDb } from '../../helpers/db';
import { idsOf, validRequestFor } from '../../helpers/routeDriver';

const ROUTE = 'app/api/v1/orgs/[slug]/projects/[id]/item-decisions/route.ts';
/** The owner accepts an open item for other people; rows() counts the decisions of the project. */
export const replayCase: ReplayCase = {
  route: ROUTE,
  method: 'POST',
  async prepare(fx) {
    const ids = await idsOf(fx, ROUTE);
    await publishFixtureContent('0.0.8-fixture');   // such a record is only taken under questions that raise findings by type
    const body = { ...(validRequestFor(ROUTE, 'POST', ids).body as Record<string, unknown>), requestId: randomUUID() };
    return {
      role: 'owner',
      params: { slug: fx.org.slug, id: ids.id },
      body: () => ({ ...body }),
      changedBody: () => ({ ...body, reason: 'Another reason.' }),
      rows: () => testDb.itemDecision.count({ where: { projectId: ids.id } }),
      resourceId: (json) => (json as { id: string }[])[0].id,
    };
  },
};
