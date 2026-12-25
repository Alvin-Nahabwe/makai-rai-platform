import { beforeEach, expect, it, vi } from 'vitest';
import type { OrgRole } from '@prisma/client';
import type { Identity } from '@/lib/auth/identity';
import { renderToStaticMarkup } from 'react-dom/server';
import { FindingPageView } from '@/components/findings/FindingPageView';
import { FindingsPageView } from '@/components/findings/FindingsPageView';
import { loadFindingPage, loadFindingsPage } from '@/lib/findings/pageData';
import { resetDb, testDb } from '../helpers/db';
import { useFixtureContent } from '../helpers/content';
import { addAcceptedRisk, addFinding, addProject, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

/** Step 0, R4: the role stored with an acceptance is shown; the role a member holds now reaches the acceptance form's preview only. */
let fx: OrgFixture;
beforeEach(async () => {
  await resetDb();
  await useFixtureContent('0.0.1-fixture');
  fx = await buildOrg();
});

it('R4: the finding page data gives every active member with the role that member holds now', async () => {
  const p = await addProject(fx);
  const f = await addFinding(fx, p.id, { stage: 'pre-processing', source: 'team', by: 'owner' });
  const data = await loadFindingPage(ctxFor(fx, 'owner'), { userId: fx.members.owner.userId } as Identity, { projectId: p.id, findingId: f.id });
  const held = new Map(data.members.map((m) => [m.userId, m.role]));
  const roles = Object.keys(fx.members) as OrgRole[];
  expect(held.size).toBe(roles.length);
  for (const role of roles) expect(held.get(fx.members[role].userId), role).toBe(role);
});

it.each(['the role changed', 'the member left'])('R4: a viewer reads the role stored at acceptance on the list, the header and the history after %s', async (what) => {
  const p = await addProject(fx);
  const f = await addFinding(fx, p.id, { stage: 'pre-processing', source: 'team', by: 'owner' });
  const kato = fx.members.admin;
  await addAcceptedRisk(fx, f.id, { acceptedBy: { kind: 'member', userId: kato.userId }, by: 'owner' });
  const where = { userId: kato.userId, orgId: fx.org.id };
  const { count } = what === 'the role changed'
    ? await testDb.membership.updateMany({ where, data: { role: 'reviewer' } }) : await testDb.membership.deleteMany({ where });
  expect(count).toBe(1);
  const viewer = { userId: fx.members.viewer.userId } as Identity;
  const clause = ', Admin in the organisation at the time';
  const list = renderToStaticMarkup(<FindingsPageView data={await loadFindingsPage(ctxFor(fx, 'viewer'), viewer, { projectId: p.id, stage: null, raise: null })} />);
  expect(list).toContain(`Closed by an accepted risk (${kato.name}${clause})</bdi>`);
  const page = renderToStaticMarkup(<FindingPageView data={await loadFindingPage(ctxFor(fx, 'viewer'), viewer, { projectId: p.id, findingId: f.id })} />);
  expect(page).toContain(`Closed by an accepted risk (<bdi>${kato.name}</bdi>${clause}), last recorded on `);
  expect(page).toMatch(new RegExp(`Risk accepted by <bdi>${kato.name}[^<]*</bdi>${clause}`));
  expect(list + page).not.toContain('Reviewer in the organisation');
});
