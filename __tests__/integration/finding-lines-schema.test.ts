import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHash, randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { resetDb } from '../helpers/db';

/**
 * Design §6.1 (`Claude outputs/2026-11-29-findings-release-design.md`): an area finding is a `findings` row with
 * source 'area' (riskArea set; questionId, decisionVersionId, title and description NULL, `findings_area_check`), and
 * each question on it is a row of the append-only tenant table `finding_lines`. The BEFORE INSERT trigger
 * `finding_lines_check_refs()` refuses a line whose area finding is not an area finding of the line's project and
 * stage, or whose decision version is not of the line's project, stage and question.
 *
 * Writes go through makrai_app in an organisation's context unless a case says otherwise; the owner role (a
 * superuser: RLS does not apply, the triggers do) seeds the parents and probes the refusals that bind it too.
 */

const FV = 'fv_findings_lines';
const hex64 = (seed: string) => createHash('sha256').update(seed).digest('hex');

let owner: Client;
let app: Client;

type Org = { org: string; user: string; project: string; otherProject: string };
let A: Org;
let B: Org;

/** Runs `sql` as makrai_app in organisation `orgId` and commits, or rolls back and rethrows. */
async function asApp<T = Record<string, unknown>>(orgId: string, sql: string, params: unknown[] = []): Promise<T[]> {
  await app.query('BEGIN');
  try {
    await app.query(`SELECT set_config('app.current_org_id', $1, true)`, [orgId]);
    const rows = (await app.query(sql, params)).rows as T[];
    await app.query('COMMIT');
    return rows;
  } catch (e) {
    await app.query('ROLLBACK');
    throw e;
  }
}

async function buildOrg(label: string): Promise<Org> {
  const o: Org = { org: randomUUID(), user: randomUUID(), project: randomUUID(), otherProject: randomUUID() };
  await owner.query(`INSERT INTO users (id, email, name, "passwordHash", "updatedAt") VALUES ($1, $2, 'u', 'x', now())`, [o.user, `fl-${label}-${randomUUID()}@fixture.test`]);
  await owner.query(`INSERT INTO organizations (id, name, slug, "updatedAt") VALUES ($1, $2, $3, now())`, [o.org, `FL ${label}`, `fl-${label}-${randomUUID().slice(0, 8)}`]);
  for (const p of [o.project, o.otherProject]) {
    await owner.query(`INSERT INTO projects (id, "orgId", name, "createdById", "updatedAt") VALUES ($1, $2, 'p', $3, now())`, [p, o.org, o.user]);
  }
  return o;
}

/** A decision version, as makrai_app; returns its id. */
async function decision(o: Org, d: { project?: string; stage?: string; questionId: string; status?: string }): Promise<string> {
  const id = randomUUID();
  await asApp(o.org, `INSERT INTO decision_versions (id, "orgId", "projectId", stage, "questionId", "contentVersionId", "versionNumber", status, "enteredById", "enteredByRole", "requestId", "requestDigest")
    VALUES ($1, $2, $3, $4, $5, $6, 1, $7, $8, 'owner', $9, $10)`,
  [id, o.org, d.project ?? o.project, d.stage ?? 'pre-processing', d.questionId, FV, d.status ?? 'partly', o.user, randomUUID(), hex64(id)]);
  return id;
}

const AREA_FINDING_SQL = `INSERT INTO findings (id, "orgId", "projectId", stage, source, "questionId", "decisionVersionId", "riskArea", title, description, "raisedById", "requestId", "requestDigest")
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`;

/** An area finding (or, with overrides, a finding of another shape), as makrai_app; returns its id. */
async function finding(o: Org, f: { project?: string; stage?: string; source?: string; questionId?: string | null;
  decisionVersionId?: string | null; riskArea?: string | null; title?: string | null; description?: string | null } = {}): Promise<string> {
  const id = randomUUID();
  await asApp(o.org, AREA_FINDING_SQL, [id, o.org, f.project ?? o.project, f.stage ?? 'pre-processing', f.source ?? 'area',
    f.questionId ?? null, f.decisionVersionId ?? null, f.riskArea === undefined ? 'PP-A1' : f.riskArea, f.title ?? null, f.description ?? null,
    o.user, randomUUID(), hex64(id)]);
  return id;
}

const LINE_SQL = `INSERT INTO finding_lines (id, "orgId", "projectId", stage, "areaFindingId", "questionId", "decisionVersionId")
  VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`;

/** A line, as makrai_app in organisation `ctxOrg` (default: the line's own); returns its id. */
async function line(o: Org, l: { project?: string; stage?: string; areaFindingId: string; questionId: string; decisionVersionId: string; orgId?: string }, ctxOrg?: string): Promise<string> {
  const id = randomUUID();
  await asApp(ctxOrg ?? o.org, LINE_SQL, [id, l.orgId ?? o.org, l.project ?? o.project, l.stage ?? 'pre-processing', l.areaFindingId, l.questionId, l.decisionVersionId]);
  return id;
}

beforeAll(async () => {
  await resetDb();
  owner = new Client({ connectionString: process.env.DATABASE_URL, options: '' });
  app = new Client({ connectionString: process.env.APP_DATABASE_URL, options: '' });
  await Promise.all([owner.connect(), app.connect()]);
  await owner.query(`INSERT INTO framework_versions (id, semver, "contentHash", "publishedAt", status) VALUES ($1, '0.0.0-findings-lines', $2, now(), 'deprecated')
    ON CONFLICT (id) DO NOTHING`, [FV, hex64('fv')]);
  A = await buildOrg('a');
  B = await buildOrg('b');
});
afterAll(async () => {
  // framework_versions survives resetDb (reference data): remove this file's row, after the rows that reference it.
  await resetDb();
  await owner.query(`DELETE FROM framework_versions WHERE id = $1`, [FV]);
  await Promise.all([owner.end(), app.end()]);
});

describe('area findings in findings (design §6.1)', () => {
  it('inserts an area finding and a line, and the database sets linkedAt', async () => {
    const dv = await decision(A, { questionId: 'Q-PP-01' });
    const af = await finding(A);
    const id = randomUUID();
    // A client-sent linkedAt is overwritten by the database clock (record_set_db_time).
    await asApp(A.org, `INSERT INTO finding_lines (id, "orgId", "projectId", stage, "areaFindingId", "questionId", "decisionVersionId", "linkedAt")
      VALUES ($1, $2, $3, 'pre-processing', $4, 'Q-PP-01', $5, '2000-01-01T00:00:00Z')`, [id, A.org, A.project, af, dv]);
    const [row] = (await owner.query(`SELECT "linkedAt", now() - "linkedAt" < interval '1 minute' AS recent FROM finding_lines WHERE id = $1`, [id])).rows;
    expect(row.recent).toBe(true);
    const [f] = (await owner.query(`SELECT source, "riskArea" FROM findings WHERE id = $1`, [af])).rows;
    expect(f).toEqual({ source: 'area', riskArea: 'PP-A1' });
  });

  it('refuses an area finding with a questionId, a decision version, a title or a description, or without a riskArea', async () => {
    const dv = await decision(A, { questionId: 'Q-PP-09' });
    await expect(finding(A, { questionId: 'Q-PP-09' })).rejects.toThrow(/findings_area_check/);
    await expect(finding(A, { decisionVersionId: dv })).rejects.toThrow(/findings_area_check/);
    await expect(finding(A, { title: 't' })).rejects.toThrow(/findings_area_check/);
    await expect(finding(A, { description: 'd' })).rejects.toThrow(/findings_area_check/);
    await expect(finding(A, { riskArea: null })).rejects.toThrow(/findings_area_check/);
  });

  it('still accepts the two existing sources and refuses any other', async () => {
    const dv = await decision(A, { questionId: 'Q-PP-08' });
    await expect(finding(A, { source: 'shortfall', questionId: 'Q-PP-08', decisionVersionId: dv, riskArea: null })).resolves.toBeDefined();
    await expect(finding(A, { source: 'team', title: 't', riskArea: null })).resolves.toBeDefined();
    await expect(finding(A, { source: 'areas' })).rejects.toThrow(/findings_source_check/);
  });
});

/**
 * Every refusal of finding_lines_check_refs() carries that constraint name, a SQLSTATE and its own message (review
 * sfh L3): a not-found parent is 23503, a parent of the wrong shape 23514.
 */
const refusal = (code: '23503' | '23514', message: RegExp) =>
  expect.objectContaining({ code, constraint: 'finding_lines_check_refs', message: expect.stringMatching(message) });

/** Runs `sql` as makrai_app with app.current_org_id set to `setting` (null: never set), and rolls back. */
async function asAppWithOrgSetting(setting: string | null, sql: string, params: unknown[]): Promise<void> {
  await app.query('BEGIN');
  try {
    if (setting !== null) await app.query(`SELECT set_config('app.current_org_id', $1, true)`, [setting]);
    await app.query(sql, params);
  } finally {
    await app.query('ROLLBACK');
  }
}

describe('finding_lines integrity (finding_lines_check_refs)', () => {
  it('refuses a line whose finding is a shortfall', async () => {
    const dv = await decision(A, { questionId: 'Q-PP-10' });
    const shortfall = await finding(A, { source: 'shortfall', questionId: 'Q-PP-10', decisionVersionId: dv, riskArea: null });
    await expect(line(A, { areaFindingId: shortfall, questionId: 'Q-PP-10', decisionVersionId: dv }))
      .rejects.toEqual(refusal('23514', /^finding_lines: finding .* is not an area finding$/));
  });

  it('refuses a line whose area finding is of another project', async () => {
    const dv = await decision(A, { questionId: 'Q-PP-11' });
    const af = await finding(A, { project: A.otherProject });
    await expect(line(A, { areaFindingId: af, questionId: 'Q-PP-11', decisionVersionId: dv }))
      .rejects.toEqual(refusal('23514', /^finding_lines: area finding .* is of another project or stage$/));
  });

  it('refuses a line whose area finding is of another stage', async () => {
    const dv = await decision(A, { questionId: 'Q-PP-12' });
    const af = await finding(A, { stage: 'in-processing' });
    await expect(line(A, { areaFindingId: af, questionId: 'Q-PP-12', decisionVersionId: dv }))
      .rejects.toEqual(refusal('23514', /^finding_lines: area finding .* is of another project or stage$/));
  });

  it('refuses a line whose decision version is of another question', async () => {
    const dv = await decision(A, { questionId: 'Q-PP-13' });
    const af = await finding(A);
    await expect(line(A, { areaFindingId: af, questionId: 'Q-PP-14', decisionVersionId: dv }))
      .rejects.toEqual(refusal('23514', /^finding_lines: decision version .* is of another project, stage or question$/));
  });

  it('refuses a line whose decision version is of another project', async () => {
    const dv = await decision(A, { project: A.otherProject, questionId: 'Q-PP-15' });
    const af = await finding(A);
    await expect(line(A, { areaFindingId: af, questionId: 'Q-PP-15', decisionVersionId: dv }))
      .rejects.toEqual(refusal('23514', /^finding_lines: decision version .* is of another project, stage or question$/));
  });

  it('refuses a line whose decision version is of another stage', async () => {
    const dv = await decision(A, { stage: 'in-processing', questionId: 'Q-PP-16' });
    const af = await finding(A);
    await expect(line(A, { areaFindingId: af, questionId: 'Q-PP-16', decisionVersionId: dv }))
      .rejects.toEqual(refusal('23514', /^finding_lines: decision version .* is of another project, stage or question$/));
  });

  it('refuses a line whose decision version is not a Partly or Not yet save, and accepts a Not yet save', async () => {
    const af = await finding(A);
    for (const status of ['done', 'not_applicable', 'withdrawn']) {
      const dv = await decision(A, { questionId: `Q-PP-S-${status}`, status });
      await expect(line(A, { areaFindingId: af, questionId: `Q-PP-S-${status}`, decisionVersionId: dv }), status)
        .rejects.toEqual(refusal('23514', /^finding_lines: decision version .* is not a Partly or Not yet save$/));
    }
    const notYet = await decision(A, { questionId: 'Q-PP-S-not_yet', status: 'not_yet' });
    await expect(line(A, { areaFindingId: af, questionId: 'Q-PP-S-not_yet', decisionVersionId: notYet })).resolves.toBeDefined();
  });

  it('refuses a second line for the same question in one area finding', async () => {
    const dv = await decision(A, { questionId: 'Q-PP-17' });
    const af = await finding(A);
    await line(A, { areaFindingId: af, questionId: 'Q-PP-17', decisionVersionId: dv });
    await expect(line(A, { areaFindingId: af, questionId: 'Q-PP-17', decisionVersionId: dv })).rejects.toThrow(/finding_lines_orgId_areaFindingId_questionId_key/);
  });

  it('refuses, as the owner role, a line pointing at another organisation\'s area finding (not found in the line\'s organisation)', async () => {
    const dvA = await decision(A, { questionId: 'Q-PP-18' });
    const afB = await finding(B);
    await expect(owner.query(LINE_SQL, [randomUUID(), A.org, A.project, 'pre-processing', afB, 'Q-PP-18', dvA]))
      .rejects.toEqual(refusal('23503', /^finding_lines: area finding .* not found$/));
  });

  it('refuses, as the owner role, a line pointing at another organisation\'s decision version', async () => {
    const afA = await finding(A);
    const dvB = await decision(B, { questionId: 'Q-PP-21' });
    await expect(owner.query(LINE_SQL, [randomUUID(), A.org, A.project, 'pre-processing', afA, 'Q-PP-21', dvB]))
      .rejects.toEqual(refusal('23503', /^finding_lines: decision version .* not found$/));
  });

  it('refuses a makrai_app line with its own area finding and another organisation\'s decision version', async () => {
    const afA = await finding(A);
    const dvB = await decision(B, { questionId: 'Q-PP-22' });
    await expect(line(A, { areaFindingId: afA, questionId: 'Q-PP-22', decisionVersionId: dvB }))
      .rejects.toEqual(refusal('23503', /^finding_lines: decision version .* not found$/));
  });

  it('refuses a makrai_app line whose area finding or decision version does not exist', async () => {
    const dv = await decision(A, { questionId: 'Q-PP-23' });
    const af = await finding(A);
    await expect(line(A, { areaFindingId: randomUUID(), questionId: 'Q-PP-23', decisionVersionId: dv }))
      .rejects.toEqual(refusal('23503', /^finding_lines: area finding .* not found$/));
    await expect(line(A, { areaFindingId: af, questionId: 'Q-PP-23', decisionVersionId: randomUUID() }))
      .rejects.toEqual(refusal('23503', /^finding_lines: decision version .* not found$/));
  });

  it('refuses, by row-level security, a makrai_app insert carrying another organisation', async () => {
    const dvB = await decision(B, { questionId: 'Q-PP-19' });
    const afB = await finding(B);
    await expect(line(B, { areaFindingId: afB, questionId: 'Q-PP-19', decisionVersionId: dvB }, A.org)).rejects.toThrow(/row-level security/);
  });

  it('refuses, by row-level security, a makrai_app insert with app.current_org_id unset or empty', async () => {
    const dv = await decision(A, { questionId: 'Q-PP-24' });
    const af = await finding(A);
    const params = [randomUUID(), A.org, A.project, 'pre-processing', af, 'Q-PP-24', dv];
    await expect(asAppWithOrgSetting(null, LINE_SQL, params)).rejects.toThrow(/row-level security/);
    await expect(asAppWithOrgSetting('', LINE_SQL, params)).rejects.toThrow(/row-level security/);
  });

  /**
   * Review Important 1 (race.cjs): a parent that is not yet committed when the trigger reads, and committed by the
   * end-of-statement foreign-key check, must not pass the trigger's checks. Session 1 holds an uncommitted shortfall
   * finding (or a decision version of another question). Session 3 holds an uncommitted valid line with id I, so
   * session 2's insert of line I on session 1's parent passes its BEFORE trigger and then waits on the primary key.
   * Session 1 commits and session 3 rolls back; session 2's statement then ends, and its foreign-key check sees the
   * now-committed parent. Before the fix that line was inserted on a shortfall finding. The trigger must refuse it:
   * not found, before the wait; or, if session 1 happened to commit first, as the wrong shape.
   */
  it('refuses a line on a parent another session has not yet committed, even when that session commits before the line\'s statement ends', async () => {
    const s1 = new Client({ connectionString: process.env.APP_DATABASE_URL, options: '' });
    const s2 = new Client({ connectionString: process.env.APP_DATABASE_URL, options: '' });
    const s3 = new Client({ connectionString: process.env.APP_DATABASE_URL, options: '' });
    await Promise.all([s1.connect(), s2.connect(), s3.connect()]);
    try {
      const dv = await decision(A, { questionId: 'Q-PP-25' });
      const af = await finding(A);
      const begin = async (c: Client) => { await c.query('BEGIN'); await c.query(`SELECT set_config('app.current_org_id', $1, true)`, [A.org]); };
      const cases: { label: string; parent: () => Promise<{ areaFindingId: string; decisionVersionId: string }> }[] = [
        { label: 'shortfall finding', parent: async () => {
          const x = randomUUID();
          await s1.query(AREA_FINDING_SQL, [x, A.org, A.project, 'pre-processing', 'shortfall', 'Q-PP-25', dv, null, null, null, A.user, randomUUID(), hex64(x)]);
          return { areaFindingId: x, decisionVersionId: dv };
        } },
        { label: 'decision version of another question', parent: async () => {
          const y = randomUUID();
          await s1.query(`INSERT INTO decision_versions (id, "orgId", "projectId", stage, "questionId", "contentVersionId", "versionNumber", status, "enteredById", "enteredByRole", "requestId", "requestDigest")
            VALUES ($1, $2, $3, 'pre-processing', 'Q-PP-OTHER', $4, 1, 'partly', $5, 'owner', $6, $7)`, [y, A.org, A.project, FV, A.user, randomUUID(), hex64(y)]);
          return { areaFindingId: af, decisionVersionId: y };
        } },
      ];
      for (const c of cases) {
        const lineId = randomUUID();
        await begin(s1);
        const ids = await c.parent();
        await begin(s3);
        await s3.query(LINE_SQL, [lineId, A.org, A.project, 'pre-processing', af, 'Q-PP-25', dv]);   // holds id I, uncommitted
        await begin(s2);
        const pending = s2.query(LINE_SQL, [lineId, A.org, A.project, 'pre-processing', ids.areaFindingId, 'Q-PP-25', ids.decisionVersionId])
          .then(() => ({ inserted: true }), (e: unknown) => e);
        await new Promise((r) => setTimeout(r, 300));
        await s1.query('COMMIT');
        await s3.query('ROLLBACK');
        const outcome = await pending;
        await s2.query('ROLLBACK');
        // Refused by the trigger either way: not found (23503) when session 2's trigger ran first, as intended; the
        // wrong shape (23514) if session 1 committed before it. Only an insert, or another error, fails the case.
        expect(outcome, c.label).toEqual(expect.objectContaining({ constraint: 'finding_lines_check_refs', code: expect.stringMatching(/^235(03|14)$/) }));
      }
    } finally {
      await Promise.allSettled([s1.query('ROLLBACK'), s2.query('ROLLBACK'), s3.query('ROLLBACK')]);
      await Promise.all([s1.end(), s2.end(), s3.end()]);
    }
  });
});

describe('finding_lines tenancy and append-only rules (design §3)', () => {
  let lineId: string;
  beforeAll(async () => {
    const dv = await decision(A, { questionId: 'Q-PP-20' });
    const af = await finding(A);
    lineId = await line(A, { areaFindingId: af, questionId: 'Q-PP-20', decisionVersionId: dv });
  });

  it('refuses UPDATE, DELETE and TRUNCATE for makrai_app and for the table owner', async () => {
    for (const sql of [`UPDATE finding_lines SET "questionId" = 'Q-X' WHERE id = '${lineId}'`, `DELETE FROM finding_lines WHERE id = '${lineId}'`, `TRUNCATE finding_lines`]) {
      await expect(asApp(A.org, sql), `app: ${sql}`).rejects.toThrow(/permission denied/);
      await expect(owner.query(sql), `owner: ${sql}`).rejects.toThrow(/^finding_lines is append-only: (UPDATE|DELETE|TRUNCATE) refused/);
    }
    expect((await owner.query(`SELECT count(*)::int AS n FROM finding_lines WHERE id = $1`, [lineId])).rows[0].n).toBe(1);
  });

  it('another organisation\'s session sees no line', async () => {
    const [{ n: ownerSees }] = (await owner.query(`SELECT count(*)::int AS n FROM finding_lines WHERE "orgId" = $1`, [A.org])).rows;
    expect(ownerSees).toBeGreaterThan(0);
    expect((await asApp<{ n: number }>(B.org, `SELECT count(*)::int AS n FROM finding_lines WHERE "orgId" = $1`, [A.org]))[0].n).toBe(0);
    expect((await asApp<{ n: number }>(A.org, `SELECT count(*)::int AS n FROM finding_lines WHERE "orgId" = $1`, [A.org]))[0].n).toBe(ownerSees);
  });

  it('is forced under org_isolation, makrai_app holds SELECT and INSERT only, and its triggers fire always', async () => {
    const [rel] = (await owner.query(`SELECT relrowsecurity, relforcerowsecurity FROM pg_class WHERE oid = 'finding_lines'::regclass`)).rows;
    expect(rel).toEqual({ relrowsecurity: true, relforcerowsecurity: true });
    const privs = (await owner.query(`SELECT p FROM unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) p
      WHERE has_table_privilege('makrai_app', 'finding_lines', p) ORDER BY 1`)).rows.map((r) => r.p);
    expect(privs).toEqual(['INSERT', 'SELECT']);
    for (const role of ['makrai_identity', 'makrai_operator_fn']) {
      expect((await owner.query(`SELECT has_table_privilege($1, 'finding_lines', 'SELECT') OR has_table_privilege($1, 'finding_lines', 'UPDATE') AS any`, [role])).rows[0].any).toBe(false);
    }
    const triggers = (await owner.query(`SELECT tgname AS name, tgenabled AS mode FROM pg_trigger WHERE tgrelid = 'finding_lines'::regclass AND NOT tgisinternal ORDER BY 1`)).rows;
    expect(triggers).toEqual([
      { name: 'finding_lines_check_refs', mode: 'A' }, { name: 'finding_lines_db_time', mode: 'A' },
      { name: 'finding_lines_refuse_row', mode: 'A' }, { name: 'finding_lines_refuse_truncate', mode: 'A' },
    ]);
    const [fn] = (await owner.query(`SELECT prosecdef FROM pg_proc WHERE proname = 'finding_lines_check_refs'`)).rows;
    expect(fn).toEqual({ prosecdef: false });   // SECURITY INVOKER: it reads under the writer's RLS
    // The three composite foreign keys, RESTRICT on delete and update. The trigger refuses a missing parent first, so
    // no insert reaches them; they are what holds if the trigger were ever dropped.
    const fks = (await owner.query(`SELECT conname AS name, confrelid::regclass::text AS parent, confdeltype AS del, confupdtype AS upd,
        (SELECT array_agg(a.attname::text ORDER BY k.ord) FROM unnest(conkey) WITH ORDINALITY k(attnum, ord)
          JOIN pg_attribute a ON a.attrelid = conrelid AND a.attnum = k.attnum) AS cols
      FROM pg_constraint WHERE conrelid = 'finding_lines'::regclass AND contype = 'f' ORDER BY 1`)).rows;
    expect(fks).toEqual([
      { name: 'finding_lines_orgId_areaFindingId_fkey', parent: 'findings', del: 'r', upd: 'r', cols: ['orgId', 'areaFindingId'] },
      { name: 'finding_lines_orgId_decisionVersionId_fkey', parent: 'decision_versions', del: 'r', upd: 'r', cols: ['orgId', 'decisionVersionId'] },
      { name: 'finding_lines_orgId_projectId_fkey', parent: 'projects', del: 'r', upd: 'r', cols: ['orgId', 'projectId'] },
    ]);
  });
});
