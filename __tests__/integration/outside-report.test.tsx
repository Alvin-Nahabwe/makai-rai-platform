import { randomUUID } from 'node:crypto';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { OrgRole } from '@prisma/client';
import type { Identity } from '@/lib/auth/identity';
import { decode } from '@/__tests__/helpers/markup';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import { loadFindingPage, loadFindingsPage } from '@/lib/findings/pageData';
import { REPORT_CARD_COPY as R, REPORT_FIELDS_COPY as E } from '@/lib/findings/report/copy';
import { resetDb, testDb } from '../helpers/db';
import { useFixtureContent as publishFixtureContent } from '../helpers/content';
import { withTriggersDisabled } from '../helpers/triggers';
import { callRoute, sessionAs } from '../helpers/routeDriver';
import { addProject, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

vi.mock('next/navigation', async (original) => ({
  ...(await original<typeof import('next/navigation')>()), useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => '/x',
}));
const { FindingsPageView } = await import('@/components/findings/FindingsPageView');
const { FindingPageView } = await import('@/components/findings/FindingPageView');

/** A finding that somebody outside the team reported (FR-FND-02): stored, checked, and named on its page; never on a finding that the platform raised. */
const ROUTE = 'app/api/v1/orgs/[slug]/projects/[id]/findings/route.ts';
let fx: OrgFixture;
let p: string;
beforeAll(async () => { await resetDb(); fx = await buildOrg(); });
beforeEach(async () => { await publishFixtureContent('0.0.8-fixture'); p = (await addProject(fx)).id; sessionAs(fx.members.owner.userId); });

const identity = (role: OrgRole): Identity => ({ userId: fx.members[role].userId, email: fx.members[role].email, name: fx.members[role].name, platformRole: 'assessor', mustChangePassword: false });
const BODY = { stage: 'post-processing', title: 'Wrong advice', description: 'It names the wrong dose.', riskArea: null, questionId: null, decisionVersionId: null };
const raise = async (reported?: unknown, requestId: string = randomUUID()) => {
  const r = await callRoute(ROUTE, 'POST', { slug: fx.org.slug, params: { id: p }, body: { requestId, ...BODY, ...(reported !== undefined && { reported }) } });
  return { status: r.status, body: await r.json() as { id: string; code?: string; fields?: Array<{ field: string; message: string }> } };
};
const pageText = async (findingId: string, role: OrgRole = 'viewer') =>
  decode(renderToStaticMarkup(<FindingPageView data={await loadFindingPage(ctxFor(fx, role), identity(role), { projectId: p, findingId })} />).replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ');

describe('raising a finding that was reported from outside', () => {
  it('stores who, how and the day, and the page names them to every reader', async () => {
    const { status, body } = await raise({ by: ' A nurse at the clinic ', how: 'By phone', on: '2026-12-04' });
    expect(status).toBe(201);
    expect(await testDb.finding.findUniqueOrThrow({ where: { id: body.id }, select: { source: true, reportedBy: true, reportedHow: true, reportedOn: true } }))
      .toEqual({ source: 'team', reportedBy: 'A nurse at the clinic', reportedHow: 'By phone', reportedOn: new Date('2026-12-04T00:00:00.000Z') });
    const t = await pageText(body.id);
    for (const s of [`${R.by} A nurse at the clinic`, `${R.how} By phone`, R.on('4 Dec 2026')]) expect(t).toContain(s);
  });

  it('marks the finding on the list, also when the role was erased, and no other', async () => {
    const [mine, theirs, erased] = [(await raise()).body.id, (await raise({ by: 'A nurse', how: null, on: '2026-12-04' })).body.id, (await raise({ by: 'A parent', how: null, on: null })).body.id];
    await testDb.$executeRaw`INSERT INTO tombstones (id, "orgId", "targetTable", "targetId", field, digest, "erasureCode", "instructionReference") VALUES (gen_random_uuid()::text, ${fx.org.id}, 'findings', ${erased}, 'reportedBy', ${'b'.repeat(64)}, 'ER', 'I')`;
    await withTriggersDisabled('findings', () => testDb.finding.update({ where: { id: erased }, data: { reportedBy: null } }));
    const list = await loadFindingsPage(ctxFor(fx, 'viewer'), identity('viewer'), { projectId: p, stage: null, raise: null });
    const rows = list.stages.flatMap((s) => [...s.noMitigation, ...s.overdue, ...s.other]);
    expect(Object.fromEntries(rows.map((r) => [r.id, r.fromOutside === true]))).toEqual({ [mine]: false, [theirs]: true, [erased]: true });
    const t = decode(renderToStaticMarkup(<FindingsPageView data={list} />).replace(/<[^>]*>/g, ' '));
    expect(t.split(R.onRow)).toHaveLength(3);
  });

  it('takes who alone, and a finding of the team itself says nothing of a report', async () => {
    const alone = await pageText((await raise({ by: 'A nurse', how: null, on: null })).body.id);
    expect(alone).toContain(`${R.by} A nurse`);
    expect(alone).not.toContain(R.how);
    expect(await pageText((await raise()).body.id)).not.toContain(R.by);
  });

  it('refuses each wrong part beside its box, and stores nothing', async () => {
    const cases: Array<[unknown, Array<{ field: string; message: string }>]> = [
      [{ by: '', how: null, on: null }, [{ field: 'reportedBy', message: E.reportedBy }]],
      ['a nurse', [{ field: 'reportedBy', message: E.reportedBy }]],
      [null, [{ field: 'reportedBy', message: E.reportedBy }]],
      [{ by: 'x'.repeat(201), how: 'y'.repeat(201), on: null }, [{ field: 'reportedBy', message: FINDINGS_COPY.tooLong(201, 200) }, { field: 'reportedHow', message: FINDINGS_COPY.tooLong(201, 200) }]],
      [{ by: 'A nurse', how: 'By phone\u0000', on: null }, [{ field: 'reportedHow', message: expect.any(String) as unknown as string }]],
      [{ by: 'A nurse', how: null, on: '2026-02-30' }, [{ field: 'reportedOn', message: E.reportedOn }]],
      [{ by: 'A nurse', how: null, on: '2099-01-01' }, [{ field: 'reportedOn', message: E.reportedOnLater }]],
    ];
    for (const [reported, fields] of cases) {
      const r = await raise(reported);
      expect({ status: r.status, fields: r.body.fields }, JSON.stringify(reported)).toEqual({ status: 422, fields });
    }
    expect(await testDb.finding.count({ where: { projectId: p } })).toBe(0);
  });

  it('answers a repeat of the request with the same finding, and refuses the id with another report', async () => {
    const id = randomUUID();
    const first = await raise({ by: 'A nurse', how: null, on: '2026-12-04' }, id);
    const again = await raise({ by: 'A nurse', how: null, on: '2026-12-04' }, id);
    expect([again.status, again.body.id]).toEqual([200, first.body.id]);
    expect((await raise({ by: 'A doctor', how: null, on: '2026-12-04' }, id)).status).toBe(409);
  });
});

describe('where the boxes are offered', () => {
  it('under content whose findings have types, and not before', async () => {
    const asks = async () => (await loadFindingsPage(ctxFor(fx, 'owner'), identity('owner'), { projectId: p, stage: null, raise: null })).raise!.asksReport;
    expect(await asks()).toBe(true);
    await publishFixtureContent('0.0.3-fixture');
    expect(await asks()).toBe(false);
    const { status, body } = await raise({ by: 'A doctor', how: null, on: null });
    expect([status, body.code]).toEqual([409, 'not_offered']);
    expect((await raise(undefined)).status).toBe(201);
  });
});

describe('a text of the report that was erased', () => {
  it('leaves a line that says so', async () => {
    const { body } = await raise({ by: 'A nurse', how: 'By phone', on: '2026-12-04' });
    const d = await loadFindingPage(ctxFor(fx, 'viewer'), identity('viewer'), { projectId: p, findingId: body.id });
    const t = decode(renderToStaticMarkup(<FindingPageView data={{ ...d, detail: { ...d.detail, reported: { by: null, how: null, on: '2026-12-04', erasedFields: ['reportedBy', 'reportedHow'] } } }} />).replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ');
    expect(t).toContain(`${R.by} ${R.byErased}`);
    expect(t).toContain(`${R.how} ${R.howErased}`);
  });
});
