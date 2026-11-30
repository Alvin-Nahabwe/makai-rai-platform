import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHash, randomUUID } from 'node:crypto';
import { Client } from 'pg';
import type { OrgContext } from '../../lib/data/tenant';
import { withOrg } from '../../lib/data/tenant';
import { projectHasRecords } from '../../lib/data/projects';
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

const ctx = (orgId: string) => ({ orgId, role: 'owner' }) as OrgContext;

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

describe('finding_lines integrity (finding_lines_check_refs)', () => {
  it('refuses a line whose finding is a shortfall', async () => {
    const dv = await decision(A, { questionId: 'Q-PP-10' });
    const shortfall = await finding(A, { source: 'shortfall', questionId: 'Q-PP-10', decisionVersionId: dv, riskArea: null });
    await expect(line(A, { areaFindingId: shortfall, questionId: 'Q-PP-10', decisionVersionId: dv })).rejects.toThrow(/is not an area finding/);
  });

  it('refuses a line whose area finding is of another project', async () => {
    const dv = await decision(A, { questionId: 'Q-PP-11' });
    const af = await finding(A, { project: A.otherProject });
    await expect(line(A, { areaFindingId: af, questionId: 'Q-PP-11', decisionVersionId: dv })).rejects.toThrow(/area finding .* is of another project or stage/);
  });

  it('refuses a line whose area finding is of another stage', async () => {
    const dv = await decision(A, { questionId: 'Q-PP-12' });
    const af = await finding(A, { stage: 'in-processing' });
    await expect(line(A, { areaFindingId: af, questionId: 'Q-PP-12', decisionVersionId: dv })).rejects.toThrow(/area finding .* is of another project or stage/);
  });

  it('refuses a line whose decision version is of another question', async () => {
    const dv = await decision(A, { questionId: 'Q-PP-13' });
    const af = await finding(A);
    await expect(line(A, { areaFindingId: af, questionId: 'Q-PP-14', decisionVersionId: dv })).rejects.toThrow(/decision version .* is of another project, stage or question/);
  });

  it('refuses a line whose decision version is of another project', async () => {
    const dv = await decision(A, { project: A.otherProject, questionId: 'Q-PP-15' });
    const af = await finding(A);
    await expect(line(A, { areaFindingId: af, questionId: 'Q-PP-15', decisionVersionId: dv })).rejects.toThrow(/decision version .* is of another project, stage or question/);
  });

  it('refuses a line whose decision version is of another stage', async () => {
    const dv = await decision(A, { stage: 'in-processing', questionId: 'Q-PP-16' });
    const af = await finding(A);
    await expect(line(A, { areaFindingId: af, questionId: 'Q-PP-16', decisionVersionId: dv })).rejects.toThrow(/decision version .* is of another project, stage or question/);
  });

  it('refuses a second line for the same question in one area finding', async () => {
    const dv = await decision(A, { questionId: 'Q-PP-17' });
    const af = await finding(A);
    await line(A, { areaFindingId: af, questionId: 'Q-PP-17', decisionVersionId: dv });
    await expect(line(A, { areaFindingId: af, questionId: 'Q-PP-17', decisionVersionId: dv })).rejects.toThrow(/finding_lines_orgId_areaFindingId_questionId_key/);
  });

  it('refuses, by the composite foreign key, a line of one organisation pointing at another organisation\'s area finding, even as the owner role', async () => {
    const dvA = await decision(A, { questionId: 'Q-PP-18' });
    const afB = await finding(B);
    await expect(owner.query(LINE_SQL, [randomUUID(), A.org, A.project, 'pre-processing', afB, 'Q-PP-18', dvA]))
      .rejects.toThrow(/finding_lines_orgId_areaFindingId_fkey/);
  });

  it('refuses, by row-level security, a makrai_app insert carrying another organisation', async () => {
    const dvB = await decision(B, { questionId: 'Q-PP-19' });
    const afB = await finding(B);
    await expect(line(B, { areaFindingId: afB, questionId: 'Q-PP-19', decisionVersionId: dvB }, A.org)).rejects.toThrow(/row-level security/);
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
  });

  it('a project with a line is a project with records (TABLES_WITH_RECORDS)', async () => {
    expect(await withOrg(ctx(A.org), (tx) => projectHasRecords(tx, A.project))).toBe(true);
  });
});
