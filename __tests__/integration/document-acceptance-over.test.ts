import { beforeEach, describe, expect, it } from 'vitest';
import { draftSnapshot, readDraftRecord } from '@/lib/data/documents';
import { withOrg } from '@/lib/data/tenant';
import { formatUtcDay, resolveFields } from '@/lib/documents/resolve';
import { loadFieldMapOf } from '@/lib/documents/fieldMaps';
import type { DocumentType, Stage } from '@/types/record';
import { resetDb } from '../helpers/db';
import { useFixtureContent as publishFixtureContent } from '../helpers/content';
import { addAcceptedRisk, addFinding, addFindingEvent, addMitigationVersion, addProject, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

/** FR-DOC-02, FR-FND-05: an acceptance or a finished mitigation stays in a document after its finding was opened again or withdrawn, and the document says so. Content whose findings have no types. */
let fx: OrgFixture;
let p: string;
const STAGE: Stage = 'in-processing';
const today = () => formatUtcDay(new Date().toISOString());
async function field(type: DocumentType, id: string): Promise<string> {
  const record = await withOrg(ctxFor(fx, 'owner'), (tx) => readDraftRecord(tx, p, { userId: fx.members.owner.userId, role: 'owner' }), { isolationLevel: 'RepeatableRead' });
  const snap = draftSnapshot(record, type, STAGE);
  return resolveFields(loadFieldMapOf(type, snap.chosen.manifest.content.semver), snap, {}).fields.find((f) => f.fieldId === id)!.text ?? '';
}
beforeEach(async () => { await resetDb(); await publishFixtureContent('0.0.3-fixture'); fx = await buildOrg(); p = (await addProject(fx)).id; });

describe.each([['reopened', 'opened again'], ['withdrawn', 'withdrawn']] as const)('after its finding was %s', (kind, words) => {
  it('an acceptance says that it no longer holds, and since when', async () => {
    const { id } = await addFinding(fx, p, { stage: STAGE, source: 'team', riskArea: 'IP-01' });
    await addAcceptedRisk(fx, id, {});
    for (const [type, f] of [['mitigation_plan', 'MP-06'], ['model_card', 'MC-25']] as const) expect(await field(type, f)).not.toContain('no longer holds');
    await addFindingEvent(fx, id, { kind });
    for (const [type, f] of [['mitigation_plan', 'MP-06'], ['model_card', 'MC-25']] as const) {
      expect(await field(type, f), f).toContain(`This acceptance no longer holds. The finding was ${words} on ${today()}.`);
    }
  });
  it('a finished mitigation on the model card says what became of the finding after it', async () => {
    const { id } = await addFinding(fx, p, { stage: STAGE, source: 'team', riskArea: 'IP-01' });
    await addMitigationVersion(fx, id, { status: 'done', owner: 'owner', dueDate: '2027-01-15' });
    expect(await field('model_card', 'MC-24')).not.toContain('After this mitigation');
    await addFindingEvent(fx, id, { kind });
    expect(await field('model_card', 'MC-24')).toContain(`After this mitigation, the finding was ${words} on ${today()}.`);
  });
});
it('a plan says of finished work that its finding was opened again after it, and nothing of the work that closed it since', async () => {
  const { id } = await addFinding(fx, p, { stage: STAGE, source: 'team', riskArea: 'IP-01' });
  const work = { status: 'done', owner: 'owner', dueDate: '2027-01-15' } as const;
  await addMitigationVersion(fx, id, work);
  await addFindingEvent(fx, id, { kind: 'reopened' });
  await addMitigationVersion(fx, id, work);
  const blocks = (await field('mitigation_plan', 'MP-05')).split('\n\n').filter((b) => b.includes('\nFinding: '));
  expect(blocks.map((b) => b.includes(`After this mitigation, the finding was opened again on ${today()}.`))).toEqual([true, false]);
});
it('an acceptance given after the finding was opened again says nothing of it', async () => {
  const { id } = await addFinding(fx, p, { stage: STAGE, source: 'team', riskArea: 'IP-01' });
  await addAcceptedRisk(fx, id, {});
  await addFindingEvent(fx, id, { kind: 'reopened' });
  await addAcceptedRisk(fx, id, {});
  expect(await field('mitigation_plan', 'MP-06')).not.toContain('no longer holds');
});
it('names what ended an acceptance first, when more happened since', async () => {
  const { id } = await addFinding(fx, p, { stage: STAGE, source: 'team', riskArea: 'IP-01' });
  await addAcceptedRisk(fx, id, {});
  await addFindingEvent(fx, id, { kind: 'reopened' });
  await addFindingEvent(fx, id, { kind: 'withdrawn' });
  expect(await field('mitigation_plan', 'MP-06')).toContain('This acceptance no longer holds. The finding was opened again on ');
});
