import { beforeEach, describe, expect, it } from 'vitest';
import { formPreview, type FormPreview } from '@/lib/data/formPreview';
import { runningContent } from '@/lib/content/loader';
import { listFindings, reopenFinding } from '@/lib/data/findings';
import { requestDigest } from '@/lib/data/idempotency';
import { resetDb, testDb } from '../helpers/db';
import { useFixtureContent as publishFixtureContent } from '../helpers/content';
import { answer, decide, decideOnFinding, end, gate, itemsOf, stageIs } from '../helpers/itemSave';
import { addFinding, addProject, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

/** What saving the project form with another stage, or another answer about data collection, does to the list of open questions (FR-PRJ-01, FR-FND-01). */
let fx: OrgFixture;
let p: { id: string };
beforeEach(async () => { await resetDb(); await publishFixtureContent('0.0.8-fixture'); fx = await buildOrg(); p = await addProject(fx); });
const preview = async (): Promise<FormPreview | null> => formPreview(ctxFor(fx, 'owner'), p.id);
const own = { bearer: 'project' as const, inCharge: null, onBehalfOf: null, decidedOn: null };

describe('the preview of the project form', () => {
  it('counts what opens, what waits again and the decisions that end, for each choice', async () => {
    await stageIs(fx, p.id, 'development');
    await answer(fx, p.id, 'Q-PP-09', { status: 'not_yet' });
    await answer(fx, p.id, 'Q-IP-21', { status: 'not_yet' });
    await answer(fx, p.id, 'Q-PO-01', { status: 'not_yet' });
    await answer(fx, p.id, 'Q-PP-11', { status: 'done', result: 'concern' });
    await decide(fx, p.id, 'Q-PP-11', 'accepted', own);
    const at = (await preview())!;
    const q = runningContent().questions.get('Q-PP-11')!.text;
    expect(at['development||']).toBeUndefined();
    expect(at['testing||']).toEqual({ opens: 1, waits: 0, ends: [], back: 0, returns: 0, leaves: 0 });
    expect(at['deployed||']).toEqual({ opens: 2, waits: 0, ends: [q], back: 0, returns: 0, leaves: 0 });
    expect(at['||']).toEqual({ opens: 2, waits: 0, ends: [q], back: 0, returns: 0, leaves: 0 });
    expect(at['concept||']).toEqual({ opens: 0, waits: 1, ends: [], back: 0, returns: 0, leaves: 0 });
    expect(at['concept|true|']).toBeUndefined();
  });

  it('says that a decision counts again when a stage is given', async () => {
    await stageIs(fx, p.id, 'development');
    await answer(fx, p.id, 'Q-PP-11', { status: 'done', result: 'concern' });
    await decide(fx, p.id, 'Q-PP-11', 'accepted', own);
    await stageIs(fx, p.id, null);
    expect((await preview())!['testing||']).toEqual({ opens: 0, waits: 0, ends: [], back: 1, returns: 0, leaves: 0 });
    // The first use ends it for good, though its question is open before and after.
    expect((await preview())!['deployed||']).toEqual({ opens: 0, waits: 0, ends: [runningContent().questions.get('Q-PP-11')!.text], back: 0, returns: 0, leaves: 0 });
  });

  it('names a decision not to examine that first use ends', async () => {
    await stageIs(fx, p.id, 'testing');
    await answer(fx, p.id, 'Q-IP-07', { status: 'not_yet' });
    await decide(fx, p.id, 'Q-IP-07', 'not_examining');
    expect((await preview())!['deployed||']?.ends).toHaveLength(1);
  });
  it('keeps in mind that the system was in use once: a decision that ended then does not count again', async () => {
    await stageIs(fx, p.id, 'development');
    await answer(fx, p.id, 'Q-PP-11', { status: 'done', result: 'concern' });
    await decide(fx, p.id, 'Q-PP-11', 'accepted', own);
    await stageIs(fx, p.id, 'deployed');
    expect((await preview())!['testing||']).toBeUndefined();
  });

  it('speaks of a finding that was accepted as a whole, by its title', async () => {
    await stageIs(fx, p.id, 'development');
    const f = await addFinding(fx, p.id, { stage: 'pre-processing', source: 'team' });
    const others = await addFinding(fx, p.id, { stage: 'pre-processing', source: 'team' });
    await addFinding(fx, p.id, { stage: 'pre-processing', source: 'team' });
    await decideOnFinding(fx, p.id, f.id, own);
    await decideOnFinding(fx, p.id, others.id);
    const { title } = await testDb.finding.findUniqueOrThrow({ where: { id: f.id } });
    const ends = { opens: 0, waits: 0, ends: [title], back: 0, returns: 0, leaves: 0 };
    let at = (await preview())!;
    expect([at['testing||'], at['deployed||'], at['||']]).toEqual([undefined, ends, ends]);
    await stageIs(fx, p.id, null);
    at = (await preview())!;
    expect([at['testing||'], at['deployed||'], at['||']]).toEqual([{ ...ends, ends: [], back: 1 }, ends, undefined]);
    await stageIs(fx, p.id, 'deployed');
    expect(await preview()).toEqual({});
  });

  it('says nothing of an acceptance that a person ended, or whose finding was opened again', async () => {
    await stageIs(fx, p.id, 'development');
    const [f, g] = [await addFinding(fx, p.id, { stage: 'pre-processing', source: 'team' }), await addFinding(fx, p.id, { stage: 'pre-processing', source: 'team' })];
    await decideOnFinding(fx, p.id, f.id, own); await decideOnFinding(fx, p.id, g.id, own);
    await end(fx, p.id, (await testDb.itemDecision.findFirstOrThrow({ where: { findingId: f.id } })).id);
    const b = { requestId: crypto.randomUUID(), reason: 'The clinic asked for it.', eventCode: null };
    await reopenFinding(ctxFor(fx, 'owner'), { userId: fx.members.owner.userId, role: 'owner' }, { ...b, projectId: p.id, findingId: g.id }, requestDigest(b));
    expect(await preview()).toEqual({});
    await stageIs(fx, p.id, null);
    expect(await preview()).toEqual({});
  });

  it('says nothing of an acceptance whose finding has moved to newer ones', async () => {
    await publishFixtureContent('0.0.3-fixture');
    await answer(fx, p.id, 'Q-PP-09', { status: 'not_yet' });
    const { id } = await testDb.finding.findFirstOrThrow({ where: { projectId: p.id, source: 'area' } });
    await publishFixtureContent('0.0.8-fixture');
    await stageIs(fx, p.id, 'development');
    await decideOnFinding(fx, p.id, id, own);
    await stageIs(fx, p.id, null);
    expect((await preview())!['development||']).toMatchObject({ back: 1 });
    await answer(fx, p.id, 'Q-PP-09', { status: 'partly' });
    for (const x of Object.values((await preview())!)) expect(x).toMatchObject({ back: 0, ends: [] });
  });

  it('says which questions the answer on personal data in the form brings back or takes away', async () => {
    await stageIs(fx, p.id, 'development');
    await gate(fx, p.id, 'yes');
    await answer(fx, p.id, 'Q-PP-14', { status: 'not_yet' });
    await gate(fx, p.id, 'no');
    const none = { opens: 0, waits: 0, ends: [], back: 0, returns: 0, leaves: 0 };
    let at = (await preview())!;
    expect([at['development||'], at['development||true']]).toEqual([undefined, { ...none, returns: 1 }]);
    await testDb.projectMetadata.updateMany({ where: { projectId: p.id }, data: { processesPersonalData: true } });
    at = (await preview())!;
    expect([at['development||'], at['development||true']]).toEqual([{ ...none, leaves: 1 }, undefined]);
  });

  it('counts a question of an older finding there too', async () => {
    await publishFixtureContent('0.0.3-fixture');
    await gate(fx, p.id, 'yes');
    await answer(fx, p.id, 'Q-PP-14', { status: 'not_yet' });
    await answer(fx, p.id, 'Q-PP-09', { status: 'not_yet' });
    await publishFixtureContent('0.0.8-fixture');
    expect((await preview())!['||true']).toBeUndefined();
    await gate(fx, p.id, 'no');
    expect((await preview())!['||true']).toMatchObject({ returns: 1, leaves: 0 });
    await testDb.projectMetadata.upsert({ where: { orgId_projectId: { orgId: fx.org.id, projectId: p.id } }, update: { processesPersonalData: true }, create: { orgId: fx.org.id, projectId: p.id, processesPersonalData: true } });
    expect((await preview())!['||']).toMatchObject({ returns: 0, leaves: 1 });
    expect((await preview())!['||true']).toBeUndefined();
  });

  it('counts it also where the rest of that finding stands on newer ones, so that it is closed until the form speaks', async () => {
    await publishFixtureContent('0.0.3-fixture');
    await gate(fx, p.id, 'yes');
    for (const q of ['Q-PP-14', 'Q-PP-21']) await answer(fx, p.id, q, { status: 'not_yet' });
    await publishFixtureContent('0.0.8-fixture');
    await answer(fx, p.id, 'Q-PP-21', { status: 'not_yet' });
    await gate(fx, p.id, 'no');
    const states = async () => (await listFindings(ctxFor(fx, 'viewer'), p.id)).filter((f) => f.source === 'area').map((f) => f.state);
    expect(await states()).toEqual(['moved']);
    expect((await preview())!['||true']).toMatchObject({ returns: 1, leaves: 0 });
    await testDb.projectMetadata.create({ data: { orgId: fx.org.id, projectId: p.id, processesPersonalData: true } });
    expect(await states()).toEqual(['open']);
  });

  it('agrees with the list after the save', async () => {
    await stageIs(fx, p.id, 'concept');
    await answer(fx, p.id, 'Q-PP-09', { status: 'not_yet' });
    await answer(fx, p.id, 'Q-IP-04', { status: 'not_yet' });
    expect((await preview())!['testing|true|']).toMatchObject({ opens: 2 });
    await stageIs(fx, p.id, 'testing');
    expect((await itemsOf(fx, p.id)).map((i) => [i.questionId, i.state.state]).sort()).toEqual([['Q-IP-04', 'open'], ['Q-PP-09', 'open']]);
  });

  it('is none before findings have types, and none where nothing would change', async () => {
    expect(await preview()).toEqual({});
    await publishFixtureContent('0.0.3-fixture');
    expect(await preview()).toBeNull();
  });
});
