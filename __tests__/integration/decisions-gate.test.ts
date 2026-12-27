import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { OrgRole } from '@prisma/client';
import type { SaveDecisionBody } from '@/types/api';
import { assertProjectWritable } from '@/lib/data/projectGuard';
import { runningContent } from '@/lib/content/loader';
import { isSerializationFailure } from '@/lib/data/pgErrors';
import { findingDetail } from '@/lib/data/findings';
import { withOrg } from '@/lib/data/tenant';
import { rowMatches } from '@/lib/question/stageList';
import { loadStagePage } from '@/lib/question/stagePage';
import { resetDb, testDb } from '../helpers/db';
import { callRoute, sessionAs } from '../helpers/routeDriver';
import { useFixtureContent } from '../helpers/content';
import { addDecision, addProject, addStageReview, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

/**
 * The personal data question is enforced by the server: while its newest answer is "No", a save on a question it switches
 * off (Q-PP-13, Q-PP-14) is refused, and an answer to one is never stored after a "No" that was already committed.
 */

// Concurrent route calls need the identity step queued (the vitest limitation is stated at queuedIdentity).
vi.mock('@/lib/auth/identity', async (importOriginal) =>
  (await import('../helpers/authSession')).queuedIdentity(await importOriginal<typeof import('@/lib/auth/identity')>()));

// Holds one save between its checks and its insert: the evidence check runs after the personal data answer is read.
const pause = vi.hoisted(() => ({ next: null as null | (() => Promise<void>) }));
vi.mock('@/lib/data/evidenceGuard', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/data/evidenceGuard')>();
  return {
    ...real,
    assertEvidenceAttachable: async (...args: Parameters<typeof real.assertEvidenceAttachable>) => {
      const hook = pause.next;
      pause.next = null;
      if (hook) await hook();
      return real.assertEvidenceAttachable(...args);
    },
  };
});

const GATE = 'Q-PP-GATE-SENSITIVE';
const SWITCHED = ['Q-PP-13', 'Q-PP-14'] as const;
const REFUSAL = 'Not saved. Your team answered No to the personal data question, so this question does not apply.';
const SAVE = 'app/api/v1/orgs/[slug]/projects/[id]/decisions/route.ts';
const WITHDRAW = 'app/api/v1/orgs/[slug]/projects/[id]/questions/[questionId]/withdrawal/route.ts';
const FINDING = 'app/api/v1/orgs/[slug]/projects/[id]/findings/[findingId]';
const SEAL = 'app/api/v1/orgs/[slug]/projects/[id]/reviews/[reviewId]/seals/route.ts';

let fx: OrgFixture;
let project: { id: string };
let contentVersionId: string;

beforeEach(async () => {
  pause.next = null;
  await resetDb();
  contentVersionId = (await useFixtureContent('0.0.3-fixture')).contentVersionId;
  fx = await buildOrg();
  project = await addProject(fx);
  sessionAs(fx.members.owner.userId);
});

const body = (questionId: string, over: Partial<SaveDecisionBody> = {}): SaveDecisionBody => ({
  requestId: randomUUID(), stage: 'pre-processing', questionId, baseVersionNumber: null, contentSemver: runningContent().semver, status: 'done', scopeAnswer: null,
  optionsInPlace: [], reasonCode: null, reason: 'Fixture reason', decidedBy: { kind: 'outside_role', role: 'supervisor' },
  declaredDate: '2026-10-12', evidenceIds: [], ...over,
});
const gate = (scopeAnswer: 'yes' | 'no' | 'not_sure', baseVersionNumber: number | null = null) =>
  body(GATE, { status: null, scopeAnswer, baseVersionNumber });
const post = (b: unknown, p = project, slug = fx.org.slug) => callRoute(SAVE, 'POST', { slug, params: { id: p.id }, body: b });
const withdraw = (questionId: string, over: Record<string, unknown> = {}) => callRoute(WITHDRAW, 'POST', { slug: fx.org.slug, params: { id: project.id, questionId }, body: {
  requestId: randomUUID(), stage: 'pre-processing', baseVersionNumber: 1, withdrawalCode: 'entered_in_error', reason: 'Saved by mistake.', ...over,
} });
const versions = (questionId: string, p = project) => testDb.decisionVersion.findMany({ where: { projectId: p.id, questionId }, orderBy: { versionNumber: 'asc' } });
const saved = async (b: unknown) => { const r = await post(b); expect(r.status, JSON.stringify(await r.clone().json())).toBe(201); return r.json(); };
const refused = async (r: Response) => {
  expect(r.status).toBe(409);
  // The whole body: the code and the sentence, no row, name or id.
  expect(await r.json()).toEqual({ code: 'question_does_not_apply', error: REFUSAL });
};
const settled = async (p: Promise<unknown>, ms: number) => Promise.race([p.then(() => true), new Promise<false>((r) => setTimeout(() => r(false), ms))]);
function held() {
  let reached = () => {}; let release = () => {};
  const at = new Promise<void>((r) => { reached = r; });
  const go = new Promise<void>((r) => { release = r; });
  return { at, release: () => release(), hook: () => { reached(); return go; } };
}

const ANSWERS: ReadonlyArray<Partial<SaveDecisionBody>> = [
  { status: 'done' }, { status: 'partly' }, { status: 'not_yet', reasonCode: 'ny_planned_later' }, { status: 'not_applicable', reasonCode: 'na_other' },
];

describe('an answer to a question the personal data answer switched off', () => {
  it('A0-1: while the answer is No, all four answers to both questions are refused and nothing is stored or raised', async () => {
    await saved(gate('no'));
    for (const id of SWITCHED) {
      for (const a of ANSWERS) await refused(await post(body(id, a)));
      expect(await versions(id)).toEqual([]);
    }
    expect(await testDb.finding.count({ where: { projectId: project.id } })).toBe(0);
  });

  it('A0-2: a save whose page was opened before the No, on an old or a stale base, gets the reason, not a conflict or an unchanged line', async () => {
    await saved(gate('yes'));
    await saved(body('Q-PP-13'));
    await saved(gate('no', 1));
    await refused(await post(body('Q-PP-13', { baseVersionNumber: 1, status: 'partly' })));   // the current base
    await refused(await post(body('Q-PP-13', { baseVersionNumber: 1 })));                      // the same answer again
    await refused(await post(body('Q-PP-13')));                                                // no base: a page opened before the first answer
    expect(await versions('Q-PP-13')).toHaveLength(1);
  });

  it.each([
    ['Yes', async () => { await saved(gate('yes')); }],
    ['Not sure', async () => { await saved(gate('not_sure')); }],
    ['no answer', async () => {}],
    ['a withdrawn No', async () => { await saved(gate('no')); expect((await withdraw(GATE)).status).toBe(201); }],
  ] as const)('A0-3: with %s, both questions take an answer; Partly raises one line and Done none', async (_name, start) => {
    await start();
    await saved(body('Q-PP-13', { status: 'partly' }));
    await saved(body('Q-PP-14'));
    const lines = await testDb.findingLine.findMany({ where: { projectId: project.id }, select: { questionId: true } });
    expect(lines).toEqual([{ questionId: 'Q-PP-13' }]);
  });

  it('A0-5: back at Yes, the question takes an answer again and none of the refused ones reappears', async () => {
    await saved(gate('no'));
    await refused(await post(body('Q-PP-13', { status: 'partly' })));
    await saved(gate('yes', 1));
    await saved(body('Q-PP-13', { status: 'not_yet', reasonCode: 'ny_planned_later' }));
    expect((await versions('Q-PP-13')).map((v) => [v.versionNumber, v.status])).toEqual([[1, 'not_yet']]);
    expect(await testDb.findingLine.count({ where: { projectId: project.id } })).toBe(1);
  });

  it('A0-4: a No refuses no other question, and the personal data answer itself can still be changed', async () => {
    await saved(gate('no'));
    for (const id of ['Q-PP-01', 'Q-PP-12', 'Q-PP-15']) await saved(body(id));
    await saved(gate('not_sure', 1));
  });

  it('A0-50: an answer and its open finding stored before the No stay as they are, and a new answer is refused', async () => {
    await saved(body('Q-PP-13', { status: 'partly' }));
    const before = await versions('Q-PP-13');
    await saved(gate('no'));
    await refused(await post(body('Q-PP-13', { baseVersionNumber: 1 })));
    expect(await versions('Q-PP-13')).toEqual(before);
    expect(await testDb.finding.count({ where: { projectId: project.id } })).toBe(1);
    expect(await testDb.findingEvent.count({ where: { finding: { projectId: project.id } } })).toBe(0);
    expect(await testDb.mitigationVersion.count({ where: { finding: { projectId: project.id } } })).toBe(0);
  });

  it.each([
    ['by decision', 'closed_mitigation', async (findingId: string) => {
      const [v] = await versions('Q-PP-13');
      return callRoute(`${FINDING}/close-by-decision/route.ts`, 'POST', { slug: fx.org.slug, params: { id: project.id, findingId }, body: { requestId: randomUUID(), lines: [{ questionId: 'Q-PP-13', decisionVersionId: v.id }] } });
    }],
    ['by a mitigation done with a note', 'closed_mitigation', async (findingId: string) =>
      callRoute(`${FINDING}/mitigations/route.ts`, 'POST', { slug: fx.org.slug, params: { id: project.id, findingId }, body: {
        requestId: randomUUID(), what: 'We removed the personal data.', followsControl: null, ownerUserId: fx.members.owner.userId, dueDate: '2026-12-31', status: 'done', closureNote: 'Removed and checked.', cancelReason: null, evidenceIds: [] } })],
  ] as const)('A0-50: after the No, the open finding can still be closed %s', async (_how, state, close) => {
    await saved(body('Q-PP-13', { status: 'partly' }));
    await saved(gate('no'));
    const f = await testDb.finding.findFirstOrThrow({ where: { projectId: project.id } });
    const r = await close(f.id);
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(201);
    expect((await findingDetail(ctxFor(fx, 'owner'), project.id, f.id)).state).toBe(state);
  });

  it('A0-64, security 1: the stored answer can be withdrawn, and a withdrawal that also carries an answer stores only the withdrawal', async () => {
    await saved(body('Q-PP-13', { status: 'not_yet', reasonCode: 'ny_planned_later' }));
    await saved(gate('no'));
    const lines = await testDb.findingLine.count({ where: { projectId: project.id } });
    const r = await withdraw('Q-PP-13', { status: 'done', scopeAnswer: null, reasonCode: null, optionsInPlace: ['a'], decidedBy: { kind: 'outside_role', role: 'supervisor' }, declaredDate: '2026-10-12' });
    expect(r.status).toBe(201);
    expect((await versions('Q-PP-13')).map((v) => [v.versionNumber, v.status, v.decidedByRole, v.optionsInPlace, v.withdrawalCode]))
      .toEqual([[1, 'not_yet', 'supervisor', [], null], [2, 'withdrawn', null, [], 'entered_in_error']]);
    expect(await testDb.findingLine.count({ where: { projectId: project.id } })).toBe(lines);
    // The question does not join the unanswered ones: its mark stays "does not apply".
    const stage = await loadStagePage(ctxFor(fx, 'owner'), fx.members.owner.userId, project.id, 'pre-processing');
    expect(stage!.marks['Q-PP-13']).toBe('does_not_apply');
    const unanswered = stage!.rows.filter((row) => rowMatches(row, 'no_decision', new Set())).map((row) => row.questionId);
    expect(unanswered).toContain('Q-PP-15');
    expect(unanswered).not.toContain('Q-PP-13');
    // With nothing left to withdraw the route stores nothing, an answer in the body included.
    expect((await withdraw('Q-PP-13', { baseVersionNumber: 2, status: 'done' })).status).toBe(422);
    expect(await versions('Q-PP-13')).toHaveLength(2);
  });

  it('A0-66: a repeat of a save that succeeded before the No answers the stored version; a new request is refused', async () => {
    const b = body('Q-PP-13');
    const first = await saved(b);
    await saved(gate('no'));
    const again = await post(b);
    expect(again.status).toBe(200);
    expect(await again.json()).toEqual(first);
    expect(await versions('Q-PP-13')).toHaveLength(1);
    await refused(await post({ ...b, requestId: randomUUID() }));
  });

  it('a question the content does not hold is still the request\'s own mistake (422), not a question that does not apply', async () => {
    await saved(gate('no'));
    const r = await post(body('Q-PP-99'));
    expect(r.status).toBe(422);
    expect((await r.json()).fields).toEqual([expect.objectContaining({ field: 'questionId' })]);
  });

  it('security 2: another project\'s No refuses nothing here, and another organisation\'s project is not found, whatever its answer', async () => {
    const other = await addProject(fx, { name: 'Other' });
    expect((await post(gate('no'), other)).status).toBe(201);
    await saved(body('Q-PP-13'));
    const theirs = await buildOrg();
    const hidden = await addProject(theirs);
    await addDecision(theirs, hidden.id, { stage: 'pre-processing', questionId: GATE, contentVersionId, scopeAnswer: 'no' });
    sessionAs(fx.members.owner.userId);
    const r = await post(body('Q-PP-13'), hidden);
    expect(r.status).toBe(404);
    expect((await r.json()).code).toBe('not_found');
  });
});

describe('A0-65, security 1: a save that meets a change of the personal data answer', () => {
  it('a No waits for an answer already past its check, so that answer is received first', async () => {
    const h = held();
    pause.next = h.hook;
    const answer = post(body('Q-PP-13'));
    await h.at;
    const no = post(gate('no'));
    expect(await settled(no, 400), 'the No waits').toBe(false);
    h.release();
    expect([(await answer).status, (await no).status]).toEqual([201, 201]);
    const [[a], [n]] = [await versions('Q-PP-13'), await versions(GATE)];
    expect(a.receivedAt.getTime()).toBeLessThanOrEqual(n.receivedAt.getTime());
  });

  it('an answer waits for a No in flight, then is refused', async () => {
    const h = held();
    pause.next = h.hook;
    const no = post(gate('no'));
    await h.at;
    const answer = post(body('Q-PP-13'));
    expect(await settled(answer, 400), 'the answer waits').toBe(false);
    h.release();
    expect((await no).status).toBe(201);
    await refused(await answer);
    expect(await versions('Q-PP-13')).toEqual([]);
  });

  it('two answers to the personal data question at once: one is stored, the other is a conflict, neither hangs', async () => {
    const rs = await Promise.all([post(gate('no')), post(gate('yes'))]);
    expect(rs.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await versions(GATE)).toHaveLength(1);
  });

  it('two first answers to it that both wait for a write in flight: one is stored, the other is a conflict, and neither fails on a deadlock', async () => {
    // Were the row taken shared and then alone, both would share it here and then wait for each other.
    let release!: () => void;
    const hold = new Promise<void>((r) => { release = r; });
    let holding!: () => void;
    const held = new Promise<void>((r) => { holding = r; });
    const other = testDb.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM "projects" WHERE "id" = ${project.id} FOR SHARE`;
      holding();
      await hold;
    }, { timeout: 20_000 });
    await held;
    const both = Promise.all([post(gate('no')), post(gate('yes'))]);
    const waiting = async () => Number((await testDb.$queryRaw<{ n: bigint }[]>`
      SELECT count(DISTINCT l.pid) AS n FROM pg_locks l JOIN pg_stat_activity a ON a.pid = l.pid WHERE NOT l.granted AND a.datname = current_database()`)[0].n);
    try {
      await vi.waitFor(async () => expect(await waiting()).toBe(2), { timeout: 4_000, interval: 25 });
    } finally {
      release();
    }
    await other;
    expect((await both).map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await versions(GATE)).toHaveLength(1);
  });

  it('50 races, half with each request sent first, half beside two other saves: the answer is received before the No, or refused', async () => {
    const outcomes = { answerFirst: 0, refused: 0 };
    for (let i = 0; i < 50; i += 1) {
      const p = await addProject(fx);
      expect((await post(gate('yes'), p)).status).toBe(201);
      const later = (ms: number, f: () => Promise<Response>) => new Promise((r) => setTimeout(r, ms)).then(f);
      const gap = (i % 5) * 4;   // 0 to 16 ms between the two
      const noFirst = i % 2 === 0;
      const [no, answer, ...others] = await Promise.all([
        later(noFirst ? 0 : gap, () => post(gate('no', 1), p)),
        later(noFirst ? gap : 0, () => post(body('Q-PP-13', { status: 'partly' }), p)),
        // In half the runs two other saves hold the project row shared, which can keep the No waiting.
        ...(i % 4 < 2 ? [post(body('Q-PP-01', { status: 'partly' }), p), post(body('Q-PP-15', { status: 'partly' }), p)] : []),
      ]);
      expect([no.status, ...others.map((r) => r.status)], `race ${i}`).toEqual([201, ...others.map(() => 201)]);
      const stored = await versions('Q-PP-13', p);
      if (answer.status === 201) {
        const [, n] = await versions(GATE, p);
        expect(stored[0].receivedAt.getTime(), `race ${i}`).toBeLessThanOrEqual(n.receivedAt.getTime());
        outcomes.answerFirst += 1;
      } else {
        await refused(answer);
        expect(stored, `race ${i}`).toEqual([]);
        outcomes.refused += 1;
      }
    }
    console.info(`personal data answer, outcomes over 50 races: ${JSON.stringify(outcomes)}`);
    expect(outcomes.answerFirst).toBeGreaterThan(0);
    expect(outcomes.refused).toBeGreaterThan(0);
  }, 120_000);
});

describe('the personal data save beside a write that takes area and finding keys', () => {
  it('20 mitigations and 20 withdrawals of the answer beside 20 changes of the personal data answer: no deadlock, every write stored', async () => {
    for (let i = 0; i < 20; i += 1) {
      const p = await addProject(fx);
      project = p;
      await saved(gate('yes'));
      await saved(body('Q-PP-13', { status: 'partly' }));
      const f = await testDb.finding.findFirstOrThrow({ where: { projectId: p.id } });
      const wait = new Promise((r) => setTimeout(r, (i % 5) * 3));
      const rs = await Promise.all([
        callRoute(`${FINDING}/mitigations/route.ts`, 'POST', { slug: fx.org.slug, params: { id: p.id, findingId: f.id }, body: {
          requestId: randomUUID(), what: 'Plan the removal.', followsControl: null, ownerUserId: fx.members.owner.userId, dueDate: '2027-12-31', status: 'planned', closureNote: null, cancelReason: null, evidenceIds: [] } }),
        withdraw('Q-PP-13'), wait.then(() => post(gate('no', 1), p)),
      ]);
      expect(rs.map((r) => r.status), `run ${i}`).toEqual([201, 201, 201]);
    }
  }, 60_000);
});

describe('the exclusive lock beside a seal or a document in flight (REPEATABLE READ)', () => {
  const role: OrgRole = 'owner';
  /** What `assertProjectWritable` gives a REPEATABLE READ transaction whose snapshot is older than `during`'s commit. */
  async function afterSnapshot(during: () => Promise<unknown>): Promise<unknown> {
    try {
      return await withOrg(ctxFor(fx, role), async (tx) => {
        await tx.$queryRaw`SELECT count(*) FROM decision_versions`;   // the snapshot
        await during();
        await assertProjectWritable(tx, project.id);
        return 'locked';
      }, { isolationLevel: 'RepeatableRead' });
    } catch (e) {
      return isSerializationFailure(e) ? '40001' : e;
    }
  }

  it('a personal data save that commits after the snapshot does not fail its project lock; a changed project row (the control) does', async () => {
    expect(await afterSnapshot(async () => expect((await post(gate('no'))).status).toBe(201))).toBe('locked');
    expect(await afterSnapshot(() => testDb.project.update({ where: { id: project.id }, data: { name: 'Renamed' } }))).toBe('40001');
  });

  it('nor does one it had to wait for', async () => {
    const h = held();
    pause.next = h.hook;
    const no = post(gate('no'));
    await h.at;
    const reader = afterSnapshot(async () => {});
    expect(await settled(reader, 300), 'the reader waits').toBe(false);
    h.release();
    expect((await no).status).toBe(201);
    expect(await reader).toBe('locked');
  });

  it('20 seals beside 20 personal data saves all answer 201', async () => {
    for (let i = 0; i < 20; i += 1) {
      const p = await addProject(fx);
      const review = await addStageReview(fx, p.id, { stage: 'pre-processing' });
      const [seal, no] = await Promise.all([
        callRoute(SEAL, 'POST', { slug: fx.org.slug, params: { id: p.id, reviewId: review.id }, body: { requestId: randomUUID() } }),
        new Promise((r) => setTimeout(r, (i % 5) * 5)).then(() => post(gate('no'), p)),
      ]);
      expect([seal.status, no.status], `pair ${i}`).toEqual([201, 201]);
    }
  }, 60_000);
});
