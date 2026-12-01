import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { OrgRole } from '@prisma/client';
import type { SaveDecisionRequest } from '@/types/api';
import { requestDigest } from '@/lib/data/idempotency';
import { saveDecision } from '@/lib/data/decisions';
import { resetDb, testDb } from '../helpers/db';
import { useFixtureContent } from '../helpers/content';
import { addProject, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

/**
 * NFR-PERF-04 (SRS line 3207), FIX-14, beside the protected count in save-statements.test.ts: the statements a save sends
 * under content that uses area findings. Counted the same way, at the `pg` client, so BEGIN and COMMIT count too.
 */

/** Every statement sent through any `pg` client while `on`, with its text. */
const sent = { on: false, statements: [] as string[] };
const realQuery = pg.Client.prototype.query;

beforeEach(() => {
  sent.on = false;
  vi.spyOn(pg.Client.prototype, 'query').mockImplementation(function (this: pg.Client, ...args: unknown[]) {
    if (sent.on) {
      const first = args[0] as string | { text?: string };
      sent.statements.push(typeof first === 'string' ? first : String(first?.text ?? ''));
    }
    return (realQuery as (...a: unknown[]) => unknown).apply(this, args);
  } as typeof pg.Client.prototype.query);
});
afterEach(() => {
  sent.on = false;
  vi.restoreAllMocks();
});

async function statementsOf<T>(f: () => Promise<T>): Promise<{ value: T; statements: string[] }> {
  sent.statements = [];
  sent.on = true;
  try {
    return { value: await f(), statements: sent.statements };
  } finally {
    sent.on = false;
  }
}

/** `<verb> <table>` of a statement, as save-statements.test.ts reads it, plus the area key and its isolation check. */
function shape(sql: string): string {
  const s = sql.replace(/\s+/g, ' ').trim();
  const table = (re: RegExp) => (re.exec(s)?.[1] ?? '?').replace(/"public"\./, '').replace(/"/g, '');
  if (/^(BEGIN|COMMIT|ROLLBACK)/i.test(s)) return s.split(' ')[0].toUpperCase();
  if (/^INSERT/i.test(s)) return `INSERT ${table(/^INSERT INTO ((?:"public"\.)?"[^"]+")/i)}`;
  if (/^SELECT set_config/i.test(s)) return 'SET org';
  if (/^SELECT clock_timestamp/i.test(s)) return 'SELECT clock';
  if (/^SELECT current_setting\('transaction_isolation'\)/i.test(s)) return 'SELECT isolation';
  if (/^SELECT pg_advisory_xact_lock\(hashtextextended\('area:'/i.test(s)) return 'LOCK area';
  if (/^SELECT/i.test(s)) return `SELECT ${table(/ FROM ((?:"public"\.)?"[^"]+")/i)}`;
  return s.slice(0, 40);
}

let fx: OrgFixture;
let project: { id: string };

beforeEach(async () => {
  await resetDb();
  await useFixtureContent('0.0.1-fixture');
  fx = await buildOrg();
  project = await addProject(fx);
});

const body = (over: Partial<SaveDecisionRequest> = {}): SaveDecisionRequest => ({
  requestId: randomUUID(), stage: 'pre-processing', questionId: 'Q-PP-01', baseVersionNumber: null, status: 'done', scopeAnswer: null,
  optionsInPlace: [], reasonCode: null, reason: 'Fixture reason', decidedBy: { kind: 'member', userId: fx.members.owner.userId },
  declaredDate: '2026-10-12', evidenceIds: [], ...over,
});
const save = (role: OrgRole, b: SaveDecisionRequest) => saveDecision(ctxFor(fx, role), { userId: fx.members[role].userId, role },
  { ...b, projectId: project.id }, requestDigest({ path: { id: project.id }, body: b }));

/**
 * Findings release Task 13a (ruling on Task 4's fix round): the same count under content that uses area findings
 * (0.0.3-fixture, shaped as 5.3.0: every non-gate question has a primary area). A Partly save of Q-PP-04 is the first into
 * its primary area PP-03 here, so it opens the area finding and adds the first line. Beside the 13 statements above it
 * looks up the open areas holding the question's lines (T4-R8), takes its primary area's key under the READ COMMITTED check
 * (T3-R4) and writes the area finding, its line and their events. Pinned so a change to that path is seen, not found late
 * as a slower save.
 */
describe('NFR-PERF-04 FIX-14: the statements of a save under area findings', () => {
  beforeEach(async () => {
    await useFixtureContent('0.0.3-fixture');
  });

  it('NFR-PERF-04 FIX-14: a Partly save that opens an area finding sends a pinned list of statements', async () => {
    // Not the project's first save: a Done on another area's question first, so the count is a working session's, not a cold one's.
    await save('owner', body({ questionId: 'Q-PP-01' }));
    const { value: out, statements } = await statementsOf(() => save('assessor', body({ questionId: 'Q-PP-04', status: 'partly' })));
    expect(out.replayed).toBe(false);
    expect(await testDb.findingLine.count({ where: { decisionVersionId: out.value.id } })).toBe(1);
    // 26 statements: the 13 of a save with no area work, in the same order, and 13 more for the area (measured on this path).
    expect(statements.map(shape)).toEqual([
      'BEGIN', 'SET org',
      'SELECT decision_versions', 'SELECT projects', 'SELECT framework_versions', 'SELECT clock',
      'SELECT memberships', 'SELECT organisation_events', 'SELECT decision_versions',
      'INSERT decision_versions',
      'SELECT findings',                    // the open areas holding the question's lines (T4-R8)
      'SELECT isolation', 'LOCK area',      // the primary area's key, under the READ COMMITTED check (T3-R4)
      'SELECT decision_versions', 'SELECT framework_versions',   // the saved version and its content, for the area line
      'SELECT isolation', 'LOCK area',      // the primary area's key again, as the line is raised (Task 4: a Partly save keys it twice)
      'SELECT findings',                    // the findings to lock, by id (none exist yet, so no finding lock follows)
      'SELECT findings', 'SELECT findings', 'SELECT findings',   // design §6.3: the question's earlier findings, the area findings holding it, the area's open one
      'INSERT findings', 'INSERT finding_lines',
      'SELECT users', 'SELECT decision_versions',
      'COMMIT',
    ]);
    expect(statements).toHaveLength(26);
  });
});
