import { randomUUID } from 'node:crypto';
import type { OrgRole } from '@prisma/client';
import { beforeEach, describe, expect, it } from 'vitest';
import { confirmAction } from '@/lib/data/actionConfirmations';
import { requestDigest } from '@/lib/data/idempotency';
import { acceptRisk, addMitigation, findingDetail, updateMitigation } from '@/lib/data/findings';
import { DECISION_FIELDS_COPY } from '@/lib/findings/decisionCopy';
import { ACTION_FIELDS_COPY as A, ACTION_REFUSALS } from '@/lib/findings/action/copy';
import { ForbiddenError, NotFoundError } from '@/lib/data/tenant';
import type { AddMitigationRequest, ConfirmActionRequest, MitigationVersionView } from '@/types/api';
import { resetDb, testDb } from '../helpers/db';
import { useFixtureContent as publishFixtureContent } from '../helpers/content';
import { captureLogs } from '../helpers/logCapture';
import { answer, decide, decideOnFinding, end, itemsOf, stageIs } from '../helpers/itemSave';
import { addEvidence, addFinding, addProject, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

/** Work that waits on somebody outside the team, and a second person's word that an action was done (FR-FND-03, FR-FND-04). */
let fx: OrgFixture;
beforeEach(async () => { await resetDb(); await publishFixtureContent('0.0.8-fixture'); fx = await buildOrg(); });

const at = (role: OrgRole, f: OrgFixture = fx) => [ctxFor(f, role), { userId: f.members[role].userId, role }] as const;
const fields = (field: string, message: string) => ({ status: 422, code: 'validation', extra: { fields: [{ field, message }] } });

/** A project with a missing safeguard on the list, and its finding. */
async function openFinding(): Promise<{ projectId: string; findingId: string }> {
  const p = await addProject(fx);
  await stageIs(fx, p.id, 'testing');
  await answer(fx, p.id, 'Q-IP-21', { status: 'not_yet' });
  return { projectId: p.id, findingId: (await itemsOf(fx, p.id))[0].findingId };
}
type Work = { projectId: string; findingId: string };
const body = (o: Partial<AddMitigationRequest>): AddMitigationRequest => ({
  requestId: randomUUID(), what: 'Write the rule for a person to step in.', ownerUserId: fx.members.assessor.userId, dueDate: '2027-03-01', status: 'planned', followsControl: null,
  closureNote: o.status === 'done' ? 'Agreed in a meeting.' : null, cancelReason: o.status === 'cancelled' ? 'Not needed.' : null, evidenceIds: [], ...o,
});
async function add(w: Work, o: Partial<AddMitigationRequest> = {}, by: OrgRole = 'assessor'): Promise<MitigationVersionView> {
  const b = body(o);
  return (await addMitigation(...at(by), { ...b, ...w }, requestDigest(b))).value;
}
async function update(w: Work, v: MitigationVersionView, o: Partial<AddMitigationRequest>, by: OrgRole = 'assessor'): Promise<MitigationVersionView> {
  const b = { ...body(o), baseVersionNumber: v.versionNumber, changeNote: null };
  return (await updateMitigation(...at(by), { ...b, ...w, mitigationId: v.mitigationId }, requestDigest(b))).value;
}
function confirm(w: Work, v: MitigationVersionView, by: OrgRole = 'reviewer', o: Partial<ConfirmActionRequest> = {}, f: OrgFixture = fx) {
  const b: ConfirmActionRequest = { requestId: randomUUID(), versionNumber: v.versionNumber, evidenceId: null, ...o };
  return confirmAction(...at(by, f), { ...b, ...w, mitigationId: v.mitigationId }, requestDigest(b));
}
const confirmations = () => testDb.actionConfirmation.findMany({ orderBy: { receivedAt: 'asc' } });

describe('an action that waits on somebody outside the team', () => {
  it('keeps who has to act and the day it was asked', async () => {
    const w = await openFinding();
    const v = await add(w, { held: { by: '  The research ethics committee ', askedOn: '2026-12-01' } });
    expect([v.heldBy, v.askedOn]).toEqual(['The research ethics committee', '2026-12-01']);
    expect(await add(w)).toMatchObject({ heldBy: null, askedOn: null });
    expect((await add(w, { held: { by: 'The hospital', askedOn: null } })).askedOn).toBeNull();
  });
  it('keeps both on an update that does not speak of them, and takes them off when told', async () => {
    const w = await openFinding();
    const one = await add(w, { held: { by: 'The hospital', askedOn: '2026-12-01' } });
    const two = await update(w, one, { status: 'in_progress' });
    expect([two.heldBy, two.askedOn]).toEqual(['The hospital', '2026-12-01']);
    const three = await update(w, two, { status: 'in_progress', what: 'Our own step.', held: null });
    expect([three.heldBy, three.askedOn]).toEqual([null, null]);
  });
  it('refuses a day in the future', async () => {
    const w = await openFinding();
    await expect(add(w, { held: { by: 'The hospital', askedOn: '2099-01-01' } })).rejects.toMatchObject(fields('askedOn', A.askedOnLater));
  });
  it('takes neither under questions whose findings have no types, because a seal of those cannot hold them', async () => {
    const w = await openFinding();
    const done = await add(w, { status: 'done', closureNote: 'It was done.' });
    await publishFixtureContent('0.0.3-fixture');
    const refused = { status: 409, code: 'not_offered', message: ACTION_REFUSALS.notOffered };
    await expect(add(w, { held: { by: 'The hospital', askedOn: null } })).rejects.toMatchObject(refused);
    await expect(confirm(w, done, 'reviewer')).rejects.toMatchObject(refused);
    expect([await testDb.mitigationVersion.count(), await testDb.actionConfirmation.count()]).toEqual([1, 0]);
    await add(w);
  });
  it('nor a decision about a finding or a question, for the same reason; one that stands can still be ended', async () => {
    const w = await openFinding();
    const [stands] = (await decide(fx, w.projectId, 'Q-PP-02', 'cannot_establish')).value;
    const team = await addFinding(fx, w.projectId, { stage: 'pre-processing', source: 'team', riskArea: 'PP-01' });
    await publishFixtureContent('0.0.3-fixture');
    const refused = { status: 409, code: 'not_offered' };
    await expect(decide(fx, w.projectId, 'Q-PP-03', 'cannot_establish')).rejects.toMatchObject(refused);
    await expect(decideOnFinding(fx, w.projectId, team.id)).rejects.toMatchObject(refused);
    expect(await testDb.itemDecision.count()).toBe(1);
    await end(fx, w.projectId, stands.id, 'owner');
  });
  it('says who held it on the version that the acceptance of an old finding cancels', async () => {
    const p = await addProject(fx);
    const f = await addFinding(fx, p.id, { stage: 'pre-processing', source: 'team', riskArea: 'PP-01' });
    const w = { projectId: p.id, findingId: f.id };
    await add(w, { held: { by: 'The hospital', askedOn: '2026-12-01' } });
    await publishFixtureContent('0.0.3-fixture');
    const b = { requestId: randomUUID(), mode: 'accept' as const, acceptedBy: { kind: 'member' as const, userId: fx.members.owner.userId }, reason: 'We live with it.', lookAgainOn: null, lookAgainNote: null };
    await acceptRisk(...at('owner'), { ...b, ...w }, requestDigest(b));
    expect((await findingDetail(ctxFor(fx, 'viewer'), p.id, f.id)).mitigations[0].current).toMatchObject({ status: 'cancelled', heldBy: 'The hospital', askedOn: '2026-12-01' });
  });
});

describe('a second person confirms that an action was done', () => {
  it.each(['owner', 'admin', 'reviewer'] as const)('is taken from the %s, who did not own the action', async (role) => {
    const w = await openFinding();
    const v = await add(w, { status: 'done' });
    expect(v.confirmation).toBeNull();
    const { result, lines } = await captureLogs(() => confirm(w, v, role));
    expect(result.replayed).toBe(false);
    expect(result.value).toMatchObject({ id: v.id, confirmation: { by: { userId: fx.members[role].userId }, byRole: role, evidenceId: null } });
    expect(lines.filter((l) => l.includes('ACTION_CONFIRMED'))).toHaveLength(1);
    // The finding's page reads the same, and nothing about the finding has moved.
    const f = await findingDetail(ctxFor(fx, 'viewer'), w.projectId, w.findingId);
    expect([f.state, f.mitigations[0].current.confirmation]).toEqual(['open', result.value.confirmation]);
  });
  it('is taken from an assessor when somebody else owned it and marked it done', async () => {
    const w = await openFinding();
    const v = await add(w, { status: 'done', ownerUserId: fx.members.admin.userId }, 'admin');
    expect((await confirm(w, v, 'assessor')).value.confirmation?.by.userId).toBe(fx.members.assessor.userId);
  });
  it('is refused to a viewer', async () => {
    const w = await openFinding();
    await expect(confirm(w, await add(w, { status: 'done' }), 'viewer')).rejects.toBeInstanceOf(ForbiddenError);
  });
  it('is refused to the person who owned any version of the action', async () => {
    const w = await openFinding();
    const one = await add(w, { ownerUserId: fx.members.owner.userId });
    const two = await update(w, one, { ownerUserId: fx.members.admin.userId });
    const three = await update(w, two, { status: 'done', ownerUserId: fx.members.admin.userId });
    await expect(confirm(w, three, 'owner')).rejects.toMatchObject({ status: 409, code: 'own_action', message: ACTION_REFUSALS.own });
    await expect(confirm(w, three, 'admin')).rejects.toMatchObject({ code: 'own_action' });
    await expect(confirm(w, three, 'assessor')).rejects.toMatchObject({ code: 'own_action' });
    expect(await confirmations()).toEqual([]);
    await confirm(w, three, 'reviewer');
  });
  it('is taken from someone who wrote an earlier version and neither owned the action nor marked it done', async () => {
    const w = await openFinding();
    const one = await add(w, {}, 'admin');
    await confirm(w, await update(w, one, { status: 'done' }), 'admin');
    expect(await confirmations()).toHaveLength(1);
  });
  it.each(['planned', 'in_progress', 'cancelled'] as const)('is refused for an action that is %s', async (status) => {
    const w = await openFinding();
    await expect(confirm(w, await add(w, { status }))).rejects.toMatchObject({ status: 409, code: 'action_not_done' });
  });
  it('is refused for a version that a newer one has replaced, with the newer one', async () => {
    const w = await openFinding();
    const one = await add(w, { status: 'done' });
    const two = await update(w, one, { status: 'done', what: 'Said better.' });
    await expect(confirm(w, one)).rejects.toMatchObject({ status: 409, code: 'base_version_moved', extra: { current: { id: two.id, versionNumber: 2 } } });
  });
  it('stands on the version it was given for: a newer version is not confirmed by it', async () => {
    const w = await openFinding();
    const one = await add(w, { status: 'done' });
    await confirm(w, one);
    expect((await update(w, one, { status: 'done', what: 'Said better.' })).confirmation).toBeNull();
  });
  it('is one for each version, also for two people at the same moment', async () => {
    const w = await openFinding();
    const v = await add(w, { status: 'done' });
    const both = await Promise.allSettled([confirm(w, v, 'reviewer'), confirm(w, v, 'admin')]);
    expect(both.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect((both.find((r) => r.status === 'rejected') as PromiseRejectedResult).reason).toMatchObject({ status: 409, code: 'already_confirmed' });
    expect(await confirmations()).toHaveLength(1);
  });
  it('gives the same row to a request that is sent twice', async () => {
    const w = await openFinding();
    const v = await add(w, { status: 'done' });
    const requestId = randomUUID();
    const first = await confirm(w, v, 'reviewer', { requestId });
    const again = await confirm(w, v, 'reviewer', { requestId });
    expect(again).toEqual({ value: first.value, replayed: true });
    expect(await confirmations()).toHaveLength(1);
  });
  it('can name one record of the project, and no other', async () => {
    const w = await openFinding();
    const v = await add(w, { status: 'done' });
    const elsewhere = await addEvidence(fx, (await addProject(fx)).id, { kind: 'file' });
    await expect(confirm(w, v, 'reviewer', { evidenceId: elsewhere.id })).rejects.toMatchObject(fields('evidenceId', DECISION_FIELDS_COPY.evidenceId));
    const mine = await addEvidence(fx, w.projectId, { kind: 'file' });
    expect((await confirm(w, v, 'reviewer', { evidenceId: mine.id })).value.confirmation?.evidenceId).toBe(mine.id);
  });
  it('is not found from another organisation, another project or another finding', async () => {
    const w = await openFinding();
    const v = await add(w, { status: 'done' });
    const other = await buildOrg();
    await expect(confirm(w, v, 'owner', {}, other)).rejects.toBeInstanceOf(NotFoundError);
    await expect(confirm({ ...w, projectId: (await addProject(fx)).id }, v)).rejects.toBeInstanceOf(NotFoundError);
    await expect(confirm({ ...w, findingId: (await openFinding()).findingId }, v)).rejects.toBeInstanceOf(NotFoundError);
    expect(await confirmations()).toEqual([]);
  });
  it('is taken after the finding is over, and refused in an archived project', async () => {
    const w = await openFinding();
    const v = await add(w, { status: 'done' });
    await answer(fx, w.projectId, 'Q-IP-21', { status: 'done' });
    await confirm(w, v, 'reviewer');
    const x = await openFinding();
    const y = await add(x, { status: 'done' });
    await testDb.project.update({ where: { id: x.projectId }, data: { archivedAt: new Date() } });
    await expect(confirm(x, y)).rejects.toMatchObject({ status: 409, code: 'project_archived' });
  });
  it('is refused for a record that closed an old finding by its answer: nobody did work there', async () => {
    const w = await openFinding();
    const row = await testDb.mitigationVersion.create({ data: {
      orgId: fx.org.id, findingId: w.findingId, mitigationId: randomUUID(), versionNumber: 1, ownerUserId: fx.members.owner.userId, dueDate: new Date('2026-12-01'), status: 'done', kind: 'decision_changed',
      closureDecisionVersionId: (await testDb.decisionVersion.findFirstOrThrow({ where: { projectId: w.projectId } })).id,
      enteredById: fx.members.owner.userId, enteredByRole: 'owner', findingSeq: 1, requestId: randomUUID(), requestDigest: 'f'.repeat(64),
    } });
    await expect(confirm(w, { mitigationId: row.mitigationId, versionNumber: 1 } as MitigationVersionView)).rejects.toMatchObject({ code: 'action_not_done' });
  });
});

