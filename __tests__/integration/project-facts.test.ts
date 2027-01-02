import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import type { OrgRole } from '@prisma/client';
import { idempotentWrite } from '@/lib/data/idempotency';
import { assertProjectWritable, assertProjectWritableAlone } from '@/lib/data/projectGuard';
import { withOrg } from '@/lib/data/tenant';
import { resetDb, testDb } from '../helpers/db';
import { addProject, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';
import { callRoute, sessionAs, type Method } from '../helpers/routeDriver';

/** What the project's form and its archive mark have said is kept, each with the person who said it (FR-PRJ-01, FR-PRJ-03). */
const PROJECTS = 'app/api/v1/orgs/[slug]/projects/route.ts';
const PROJECT = 'app/api/v1/orgs/[slug]/projects/[id]/route.ts';
const ARCHIVE = 'app/api/v1/orgs/[slug]/projects/[id]/archive/route.ts';
const UNARCHIVE = 'app/api/v1/orgs/[slug]/projects/[id]/unarchive/route.ts';
let fx: OrgFixture;
const send = (method: Method, file: string, role: OrgRole, id: string | undefined, body: Record<string, unknown> = {}) => {
  sessionAs(fx.members[role].userId);
  return callRoute(file, method, { slug: fx.org.slug, params: id === undefined ? undefined : { id }, body: { requestId: randomUUID(), ...body } });
};
const factsOf = async (projectId: string) => (await testDb.projectFact.findMany({ where: { projectId }, orderBy: [{ fact: 'asc' }, { number: 'asc' }] }))
  .map((f) => [f.fact, f.number, f.value, f.byId]);
const by = (role: OrgRole) => fx.members[role].userId;

beforeEach(async () => { await resetDb(); fx = await buildOrg(); });

describe('what a project has said about itself', () => {
  it('names the person who created the project, changed its form, archived it and brought it back', async () => {
    const res = await send('POST', PROJECTS, 'assessor', undefined, { name: 'Triage', developmentStage: 'concept', dataCollectionStarted: false });
    expect(res.status).toBe(201);
    const { id, metadata } = await res.json();
    expect(metadata).toMatchObject({ dataCollectionStarted: false });
    const created = [['data_collection_started', 1, 'false', by('assessor')], ['development_stage', 1, 'concept', by('assessor')]];
    expect(await factsOf(id)).toEqual(created);

    expect((await send('PATCH', PROJECT, 'admin', id, { developmentStage: 'testing', dataCollectionStarted: true, processesPersonalData: true })).status).toBe(200);
    // The same form saved again says nothing new.
    expect((await send('PATCH', PROJECT, 'owner', id, { developmentStage: 'testing', country: 'Uganda' })).status).toBe(200);
    expect((await send('PATCH', PROJECT, 'owner', id, { dataCollectionStarted: null })).status).toBe(200);
    expect((await send('POST', ARCHIVE, 'owner', id)).status).toBe(204);
    expect((await send('POST', UNARCHIVE, 'admin', id)).status).toBe(204);
    expect(await factsOf(id)).toEqual([
      ['archived', 1, 'true', by('owner')], ['archived', 2, 'false', by('admin')],
      created[0], ['data_collection_started', 2, 'true', by('admin')], ['data_collection_started', 3, null, by('owner')],
      created[1], ['development_stage', 2, 'testing', by('admin')],
      ['uses_personal_data', 1, 'true', by('admin')],
    ]);
  });

  it('takes only yes, no or nothing for the start of data collection', async () => {
    const res = await send('POST', PROJECTS, 'owner', undefined, { name: 'P', dataCollectionStarted: 'yes' });
    expect(res.status).toBe(422);
    expect(await res.json()).toMatchObject({ fields: [{ field: 'dataCollectionStarted', message: 'Choose Yes or No.' }] });
    expect(await testDb.project.count()).toBe(0);
  });

  it('keeps every change when several people save the form at once', async () => {
    const p = await addProject(fx);
    const stages = ['concept', 'development', 'testing', 'deployed', 'retired'] as const;
    // The route's own write, without the route: its test driver takes one call at a time.
    await Promise.all(stages.map((developmentStage) => idempotentWrite(ctxFor(fx, 'owner'), {
      table: 'request_receipts', route: 'form', requestId: randomUUID(), digest: 'd', actorUserId: by('owner'),
      write: async (tx) => {
        await assertProjectWritableAlone(tx, p.id);
        await tx.project.update({ where: { id: p.id }, data: { metadata: { upsert: { create: { developmentStage }, update: { developmentStage } } } } });
      },
      receipt: () => ({ rowId: null }), replay: async () => undefined,
    })));
    const rows = await factsOf(p.id);
    expect(rows.map((r) => r[1])).toEqual([1, 2, 3, 4, 5]);
    expect(rows.map((r) => r[2]).sort()).toEqual([...stages].sort());
  });

  it('waits for an answer or a decision that is being saved, so that one is judged by the stage it read', async () => {
    const p = await addProject(fx);
    const order: string[] = [];
    let release: () => void = () => {};
    let held: () => void = () => {};
    const isHeld = new Promise<void>((r) => { held = r; });
    const write = withOrg(ctxFor(fx, 'owner'), async (tx) => {
      await assertProjectWritable(tx, p.id);
      held();
      await new Promise<void>((r) => { release = r; });
      order.push('answer');
    });
    await isHeld;
    const form = send('PATCH', PROJECT, 'owner', p.id, { developmentStage: 'deployed' }).then((r) => { order.push('form'); return r; });
    await new Promise((r) => { setTimeout(r, 300); });
    release();
    await write;
    expect((await form).status).toBe(200);
    expect(order).toEqual(['answer', 'form']);
  });
});
