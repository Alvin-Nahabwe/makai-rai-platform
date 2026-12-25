import { randomUUID } from 'node:crypto';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { OrgRole } from '@prisma/client';
import type { ScopeAnswer } from '@/types/record';
import type { ContentRef } from '@/types/api';
import type { Identity } from '@/lib/auth/identity';
import { can } from '@/lib/authz/policy';
import { runningContent } from '@/lib/content/loader';
import { requestDigest } from '@/lib/data/idempotency';
import { withdrawDecision } from '@/lib/data/decisions';
import { listProjectRows, loadProjectOverview } from '@/lib/data/projects';
import { NotFoundError } from '@/lib/data/tenant';
import { eatDate } from '@/lib/followup/overdue';
import { loadQuestionPanel } from '@/lib/question/panel';
import { ProjectsTable } from '@/components/project/ProjectsTable';
import { resetDb, testDb } from '../helpers/db';
import { useFixtureContent } from '../helpers/content';
import { addDecision, addProject, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

/**
 * Step 0 R7: what the two page loaders say about the project form's "Does the system use personal data?" and the personal
 * data question's answer, read through the tenant lane, and that the projects list reads no answer.
 */

// The model calls and raw SQL issued through a `withOrg` transaction while `count.on` (as render-reads.test.ts counts them).
const count = vi.hoisted(() => ({ on: false, statements: [] as string[] }));
vi.mock('@/lib/data/tenant', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/data/tenant')>();
  const note = (s: string) => { if (count.on) count.statements.push(s); };
  const wrap = <T extends object>(tx: T): T => new Proxy(tx, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver);
      if (typeof prop !== 'string') return value;
      if (/^\$(query|execute)Raw/.test(prop) && typeof value === 'function') {
        return (...args: unknown[]) => {
          note(prop.endsWith('Unsafe') ? String(args[0]) : (args[0] as readonly string[]).join('?'));
          return (value as (...a: unknown[]) => unknown).apply(target, args);
        };
      }
      if (value !== null && typeof value === 'object' && typeof (value as { findMany?: unknown }).findMany === 'function') {
        return new Proxy(value, {
          get(delegate, method, r) {
            const f = Reflect.get(delegate, method, r);
            return typeof f === 'function' ? (...args: unknown[]) => { note(`${prop}.${String(method)}`); return f.apply(delegate, args); } : f;
          },
        });
      }
      return value;
    },
  });
  return { ...real, withOrg: ((ctx, cb, options) => real.withOrg(ctx, (tx) => cb(wrap(tx)), options)) as typeof real.withOrg };
});
// Run once, just before the question page's loader reads the question's history: a save that lands between its two reads.
const between = vi.hoisted(() => ({ save: null as null | (() => Promise<unknown>) }));
vi.mock('@/lib/data/decisions', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/data/decisions')>();
  const decisionHistory: typeof real.decisionHistory = async (...args) => {
    const save = between.save;
    between.save = null;
    await save?.();
    return real.decisionHistory(...args);
  };
  return { ...real, decisionHistory };
});
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()), useRouter: () => ({ refresh() {} }), usePathname: () => '/x',
}));

const GATE = 'Q-PP-GATE-SENSITIVE';
const ROLES: readonly OrgRole[] = ['owner', 'admin', 'assessor', 'reviewer', 'viewer'];

let content: ContentRef;
let fx: OrgFixture;
let project: { id: string };

beforeEach(async () => {
  await resetDb();
  content = await useFixtureContent('0.0.1-fixture');
  fx = await buildOrg();
  project = await addProject(fx);
});

const identity = (role: OrgRole): Identity => ({
  userId: fx.members[role].userId, email: fx.members[role].email, name: fx.members[role].name, platformRole: 'assessor', mustChangePassword: false,
});
const form = (projectId: string, processesPersonalData: boolean | null) =>
  testDb.projectMetadata.create({ data: { orgId: fx.org.id, projectId, processesPersonalData } });
const answer = (projectId: string, scopeAnswer: ScopeAnswer) =>
  addDecision(fx, projectId, { stage: 'pre-processing', questionId: GATE, contentVersionId: content.contentVersionId, scopeAnswer });
const withdraw = (baseVersionNumber: number) => {
  const b = { requestId: randomUUID(), stage: 'pre-processing' as const, baseVersionNumber, withdrawalCode: 'entered_in_error' as const, reason: 'Saved by mistake.' };
  return withdrawDecision(ctxFor(fx, 'owner'), { userId: fx.members.owner.userId, role: 'owner' }, { ...b, projectId: project.id, questionId: GATE },
    requestDigest({ path: { id: project.id, questionId: GATE }, body: b }));
};
const overview = (role: OrgRole, projectId = project.id) =>
  loadProjectOverview(ctxFor(fx, role), { orgSlug: fx.org.slug, projectId, today: eatDate(new Date()) });
const panel = (role: OrgRole, questionId = GATE, projectId = project.id) =>
  loadQuestionPanel(ctxFor(fx, role), identity(role), { projectId, stage: 'pre-processing', questionId });
/** What both loaders say, the question page's loader on the personal data question. */
const said = async (role: OrgRole = 'viewer') => [(await overview(role))!.personalDataDiffers, (await panel(role)).personalDataDiffers];

async function statementsOf(f: () => Promise<unknown>): Promise<string[]> {
  count.statements = [];
  count.on = true;
  try {
    await f();
  } finally {
    count.on = false;
  }
  return count.statements;
}
const readsAnAnswer = (s: string) => s.startsWith('decisionVersion.') || /decision_versions/.test(s);

describe('R7: the loaders compare the form with the personal data question', () => {
  it.each([
    [true, 'no', true], [false, 'yes', true], [true, 'yes', false], [false, 'no', false],
    [true, 'not_sure', false], [false, 'not_sure', false], [null, 'yes', false], [null, 'no', false],
  ] as const)('A0-32 to A0-38: the form %s and the answer %s: differ is %s on both pages', async (value, scopeAnswer, expected) => {
    await form(project.id, value);
    await answer(project.id, scopeAnswer);
    expect(await said()).toEqual([expected, expected]);
  });

  it('A0-34: a form answer with no answer to the question, and a project with no form details at all, differ from nothing', async () => {
    expect(await said()).toEqual([false, false]);
    await form(project.id, true);
    expect(await said()).toEqual([false, false]);
    const bare = await addProject(fx);
    await answer(bare.id, 'no');
    expect((await overview('viewer', bare.id))!.personalDataDiffers).toBe(false);
    expect((await panel('viewer', GATE, bare.id)).personalDataDiffers).toBe(false);
  });

  it('A0-34: the current answer is the one compared: a newer answer replaces the older one', async () => {
    await form(project.id, true);
    await answer(project.id, 'no');
    await answer(project.id, 'yes');
    expect(await said()).toEqual([false, false]);
    await answer(project.id, 'no');
    expect(await said()).toEqual([true, true]);
  });

  it.each([['no', 'yes', false], ['yes', 'no', true]] as const)(
    'an answer of %s replaced by %s between the question page\'s two reads: the form is compared with the answer the page shows', async (first, second, expected) => {
      await form(project.id, true);
      await answer(project.id, first);
      between.save = () => answer(project.id, second);
      const data = await panel('viewer');
      expect(data.current?.scopeAnswer).toBe(second);
      expect(data.personalDataDiffers).toBe(expected);
    });

  it('A0-34: a withdrawn answer holds no scope answer in its row, and neither page says the two differ', async () => {
    await form(project.id, true);
    await answer(project.id, 'no');
    expect(await said()).toEqual([true, true]);
    await withdraw(1);
    const current = await testDb.decisionVersion.findFirstOrThrow({ where: { projectId: project.id, questionId: GATE }, orderBy: { versionNumber: 'desc' } });
    expect([current.versionNumber, current.status, current.scopeAnswer]).toEqual([2, 'withdrawn', null]);
    expect(await said()).toEqual([false, false]);
  });

  it('R7: each role that can open the two pages is told the same, and every role can open both', async () => {
    await form(project.id, false);
    await answer(project.id, 'yes');
    for (const role of ROLES) {
      expect([can(role, 'project:read'), can(role, 'record:read')], role).toEqual([true, true]);
      expect(await said(role), role).toEqual([true, true]);
    }
  });

  it('R7: only the personal data question\'s own panel says they differ, over every other question of the running content', async () => {
    await form(project.id, true);
    await answer(project.id, 'no');
    const others = [...runningContent().questions.values()].filter((q) => q.id !== GATE);
    expect(others.length).toBeGreaterThan(0);
    const saying: string[] = [];
    for (const q of others) {
      const d = await loadQuestionPanel(ctxFor(fx, 'assessor'), identity('assessor'), { projectId: project.id, stage: q.stage, questionId: q.id });
      if (d.personalDataDiffers) saying.push(q.id);
    }
    expect(saying).toEqual([]);
  }, 120_000);

  it('NFR-SEC-02 R7: another organisation is told nothing: the project overview is null and the panel is not found', async () => {
    await form(project.id, true);
    await answer(project.id, 'no');
    const other = await buildOrg({ label: 'b' });
    expect(await loadProjectOverview(ctxFor(other, 'owner'), { orgSlug: other.org.slug, projectId: project.id, today: eatDate(new Date()) })).toBeNull();
    await expect(loadQuestionPanel(ctxFor(other, 'owner'), identity('owner'), { projectId: project.id, stage: 'pre-processing', questionId: GATE }))
      .rejects.toBeInstanceOf(NotFoundError);
  });

  it('R7: reading the two pages writes nothing', async () => {
    await form(project.id, true);
    await answer(project.id, 'no');
    const versions = () => testDb.decisionVersion.findMany({ where: { projectId: project.id }, orderBy: { versionNumber: 'asc' } });
    const before = [await versions(), await testDb.projectMetadata.findMany({ where: { projectId: project.id } }), await testDb.finding.count()];
    const statements = await statementsOf(() => said('owner'));
    expect(statements.filter(readsAnAnswer).length).toBeGreaterThan(0);
    expect(statements.filter((s) => /\.(create|createMany|update|updateMany|upsert|delete|deleteMany)$/.test(s) || /^\s*(INSERT|UPDATE|DELETE)\b/i.test(s))).toEqual([]);
    expect([await versions(), await testDb.projectMetadata.findMany({ where: { projectId: project.id } }), await testDb.finding.count()]).toEqual(before);
  });

  it('R7: the projects list reads no answer and draws no marker for a project whose two answers differ', async () => {
    await form(project.id, true);
    await answer(project.id, 'no');
    let rows: Awaited<ReturnType<typeof listProjectRows>> | undefined;
    const statements = await statementsOf(async () => { rows = await listProjectRows(ctxFor(fx, 'owner')); });
    expect(statements).toContain('project.findMany');
    expect(statements.filter(readsAnAnswer)).toEqual([]);
    expect(rows!.active.map((r) => Object.keys(r).sort())).toEqual([['descriptiveLine', 'id', 'name']]);
    const html = renderToStaticMarkup(createElement(ProjectsTable, {
      orgSlug: fx.org.slug, rows: rows!.active.map((r) => ({ ...r, archived: false })), canUnarchive: true, canCreate: true, target: 'project',
    }));
    expect(html).toContain('Uses personal data');
    expect(html).not.toContain('data-personal-data-differs');
    expect(html).not.toContain('Two answers about personal data differ');
  });
});
