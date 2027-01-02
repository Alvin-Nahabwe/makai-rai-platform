// FR-DEC-07 NFR-INT-02 replay case for app/api/v1/orgs/[slug]/projects/[id]/findings/[findingId]/mitigations/[mitigationId]/confirmation/route.ts
import { randomUUID } from 'node:crypto';
import type { ReplayCase } from '../../helpers/replayCases';
import { useFixtureContent as publishFixtureContent } from '../../helpers/content';
import { testDb } from '../../helpers/db';
import { addEvidence, addFinding, addMitigationVersion, addProject } from '../../helpers/recordFixture';

/** A reviewer confirms a mitigation that an assessor owned and marked as done; rows() counts its confirmations. */
export const replayCase: ReplayCase = {
  route: 'app/api/v1/orgs/[slug]/projects/[id]/findings/[findingId]/mitigations/[mitigationId]/confirmation/route.ts',
  method: 'POST',
  async prepare(fx) {
    const project = await addProject(fx);
    await publishFixtureContent('0.0.8-fixture');   // such a record is only taken under questions that raise findings by type
    const finding = await addFinding(fx, project.id, { stage: 'pre-processing', source: 'team' });
    const m = await addMitigationVersion(fx, finding.id, { status: 'done', owner: 'assessor', dueDate: '2026-12-01' });
    const record = await addEvidence(fx, project.id, { kind: 'file' });
    const requestId = randomUUID();
    return {
      role: 'reviewer',
      params: { slug: fx.org.slug, id: project.id, findingId: finding.id, mitigationId: m.mitigationId },
      body: () => ({ requestId, versionNumber: 1, evidenceId: null }),
      changedBody: () => ({ requestId, versionNumber: 1, evidenceId: record.id }),
      rows: () => testDb.actionConfirmation.count({ where: { versionId: m.id } }),
      resourceId: (json) => (json as { id: string }).id,
    };
  },
};
