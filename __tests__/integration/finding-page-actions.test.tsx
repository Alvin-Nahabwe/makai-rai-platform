import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { randomUUID } from 'node:crypto';
import type { OrgRole } from '@prisma/client';
import type { Identity } from '@/lib/auth/identity';
import { confirmAction } from '@/lib/data/actionConfirmations';
import { ACTION_CONFIRM_COPY as C } from '@/lib/findings/action/copy';
import { ACTION_CARD_COPY } from '@/lib/findings/action/copy';
import { loadFindingPage, type FindingPageData } from '@/lib/findings/pageData';
import { decode } from '@/__tests__/helpers/markup';
import { resetDb, testDb } from '../helpers/db';
import { useFixtureContent as publishFixtureContent } from '../helpers/content';
import { answer, stageIs } from '../helpers/itemSave';
import { addEvidence, addFinding, addMitigationVersion, addProject, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

vi.mock('next/navigation', async (original) => ({
  ...(await original<typeof import('next/navigation')>()), useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => '/x',
}));
const { FindingPageView } = await import('@/components/findings/FindingPageView');

/** What the page of a finding shows of a mitigation that waits on somebody, and of its confirmation; and whom it offers to confirm. */
let fx: OrgFixture;
let p: string;
let f: string;
beforeAll(async () => { await resetDb(); fx = await buildOrg(); });
beforeEach(async () => {
  await publishFixtureContent('0.0.8-fixture'); p = (await addProject(fx)).id; await stageIs(fx, p, 'testing');
  await answer(fx, p, 'Q-IP-21', { status: 'not_yet' });
  f = (await testDb.findingLine.findFirstOrThrow({ where: { projectId: p, questionId: 'Q-IP-21' } })).areaFindingId;
});
const id = (role: OrgRole) => fx.members[role].userId;
const identity = (role: OrgRole): Identity => ({ userId: id(role), email: fx.members[role].email, name: fx.members[role].name, platformRole: 'assessor', mustChangePassword: false });
const load = (role: OrgRole, findingId = f): Promise<FindingPageData> => loadFindingPage(ctxFor(fx, role), identity(role), { projectId: p, findingId });
const text = (d: FindingPageData): string => decode(renderToStaticMarkup(<FindingPageView data={d} />).replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').replace(/ ([.,:])/g, '$1');
const add = (over: Partial<Parameters<typeof addMitigationVersion>[2]> = {}) =>
  addMitigationVersion(fx, f, { status: 'done', owner: 'admin', by: 'admin', dueDate: '2027-01-01', ...over });
const confirm = (role: OrgRole, m: { mitigationId: string; versionNumber: number }, evidenceId: string | null = null) =>
  confirmAction(ctxFor(fx, role), { userId: id(role), role }, { requestId: randomUUID(), versionNumber: m.versionNumber, evidenceId, projectId: p, findingId: f, mitigationId: m.mitigationId }, randomUUID());
const ROLES: OrgRole[] = ['owner', 'admin', 'assessor', 'reviewer', 'viewer'];

describe('a mitigation that depends on somebody outside the team', () => {
  it('names the party and the day, or the party alone', async () => {
    await add({ status: 'planned', heldBy: 'The ethics committee', askedOn: '2026-12-04' });
    expect(text(await load('owner'))).toContain('Depends on: The ethics committee, asked on 4 Dec 2026');
    await add({ status: 'planned', heldBy: 'The hospital' });
    expect(text(await load('owner'))).toMatch(/Depends on: The hospital(?!, asked)/);
  });
});

describe('a name that was erased', () => {
  it('leaves a line that says so', async () => {
    await add({ status: 'planned' });
    const d = await load('owner');
    d.mitigations[0].current = { ...d.mitigations[0].current, heldBy: null, askedOn: null, erasedFields: ['heldBy'] };
    expect(text(d)).toContain(`Depends on: ${ACTION_CARD_COPY.dependsErased}`);
  });
});

describe('a mitigation that is done', () => {
  it('says that nobody confirmed it, then who did, in which role, and what they looked at', async () => {
    const e = await addEvidence(fx, p, { kind: 'file', fileName: 'letter.pdf' });
    const m = await add({ evidenceIds: [e.id] });
    expect(text(await load('viewer'))).toContain('Not confirmed by a second person.');
    await confirm('reviewer', m, e.id);
    const t = text(await load('viewer'));
    expect(t).toMatch(new RegExp(`Confirmed by ${fx.members.reviewer.name}, Reviewer in the organisation at the time, on \\d+ \\w+ \\d{4}\\. They looked at letter\\.pdf`));
    expect(t).not.toContain('Not confirmed');
    expect(t).toMatch(new RegExp(`${fx.members.reviewer.name} confirmed that a mitigation was done: \\S`));
  });
  it('says so of a record that is not among those of the version', async () => {
    const m = await add();
    const e = await addEvidence(fx, p, { kind: 'file' });
    await confirm('reviewer', m, e.id);
    expect(text(await load('viewer'))).toContain('They looked at another record of this project.');
  });
  it('keeps the confirmation of an earlier version in the history, and the new version starts without one', async () => {
    const m = await add();
    await confirm('reviewer', m);
    await add({ mitigationId: m.mitigationId, status: 'done' });
    const t = text(await load('viewer'));
    expect(t).toContain('Not confirmed by a second person.');
    expect(t.slice(t.indexOf('History:'))).toContain(`Confirmed by ${fx.members.reviewer.name}`);
  });
  it('says nothing of the kind of work that is not done', async () => {
    await add({ status: 'planned' });
    expect(text(await load('viewer'))).not.toContain('confirmed');
  });
  it('is quiet where findings have no types', async () => {
    await publishFixtureContent('0.0.3-fixture');
    const team = await addFinding(fx, p, { stage: 'in-processing', source: 'team', riskArea: null });
    await addMitigationVersion(fx, team.id, { status: 'done', owner: 'admin', by: 'admin', dueDate: '2027-01-01' });
    const d = await load('reviewer', team.id);
    expect(text(d)).not.toContain('confirmed');
    expect(d.mitigations[0].canConfirm).toBe(false);
  });
});

describe('the button', () => {
  // The page's offer is checked against the service itself, for everybody.
  const agree = async (m: { mitigationId: string; versionNumber: number }) => {
    const seen: Partial<Record<OrgRole, boolean>> = {};
    for (const role of ROLES) {
      const d = await load(role);
      seen[role] = d.mitigations.find((x) => x.current.mitigationId === m.mitigationId)!.canConfirm;
      expect(text(d).includes(C.open), role).toBe(seen[role]);
      if (!seen[role]) await expect(confirm(role, m), role).rejects.toThrow();
    }
    return seen;
  };
  it('is there for all who may confirm but whoever the work was assigned to or who marked it done', async () => {
    const m = await add({ owner: 'assessor', status: 'planned', by: 'owner' });
    const done = await add({ mitigationId: m.mitigationId, owner: 'admin', by: 'owner' });
    expect(await agree(done)).toEqual({ owner: false, admin: false, assessor: false, reviewer: true, viewer: false });
    await confirm('reviewer', done);
    expect((await load('reviewer')).mitigations[0].canConfirm).toBe(false);
  });
  it('is gone from an archived project and from work that is not done', async () => {
    const m = await add();
    expect((await load('reviewer')).mitigations[0].canConfirm).toBe(true);
    await testDb.project.update({ where: { id: p }, data: { archivedAt: new Date() } });
    expect((await load('reviewer')).mitigations[0].canConfirm).toBe(false);
    await testDb.project.update({ where: { id: p }, data: { archivedAt: null } });
    await add({ mitigationId: m.mitigationId, status: 'in_progress' });
    expect((await load('reviewer')).mitigations[0].canConfirm).toBe(false);
  });
});
