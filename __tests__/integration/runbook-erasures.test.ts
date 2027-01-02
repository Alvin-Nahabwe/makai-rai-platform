import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { resetDb, testDb } from '../helpers/db';
import { useFixtureContent } from '../helpers/content';
import { addAcceptedRisk, addDecision, addEvidence, addFinding, addMitigationVersion, addProject, addSealRow, addStageReview, buildOrg, type OrgFixture } from '../helpers/recordFixture';

/**
 * FR-REV-08 and NFR-PRIV-07: the SQL of two runbooks, read out of them and run. deployment.md 12.6 lists and erases
 * every version of a text; backup-restore.md 4.4b repeats, after a restore, the erasures on a saved list. The shell
 * around the SQL (psql, the pipe, the files) is not run here; docs/runbooks/runs/ holds a run of each whole command.
 */

const DEPLOYMENT = readFileSync('docs/runbooks/deployment.md', 'utf8');
const RESTORE = readFileSync('docs/runbooks/backup-restore.md', 'utf8');

/** The one SQL statement in `text` that begins with `start` and ends at the first line ending in `end`. */
function sqlFrom(text: string, start: string, end = ';'): string {
  expect(text.split(start), `one statement beginning ${start}`).toHaveLength(2);
  const lines = text.slice(text.indexOf(start)).split('\n');
  const last = lines.findIndex((l) => l.endsWith(end));
  return lines.slice(0, last + 1).join('\n').replace(/;$/, '');
}
/** psql's `:'name'` and `:"name"`, filled in as psql fills them. */
function fill(sql: string, vars: Record<string, string>): string {
  const out = sql.replace(/:'(\w+)'/g, (_, k: string) => `'${vars[k]!.replace(/'/g, "''")}'`).replace(/:"(\w+)"/g, (_, k: string) => `"${vars[k]!}"`);
  expect(out).not.toMatch(/'undefined'|"undefined"/);
  return out;
}

const LIST_ANSWER = sqlFrom(DEPLOYMENT, 'select v."versionNumber", v."id" from decision_versions v');
const ERASE_ANSWER = sqlFrom(DEPLOYMENT, `select v."versionNumber", v."id", erase_text_field(`);
const LIST_FINDING = sqlFrom(DEPLOYMENT, 'select x.tbl, k.field, x.record, x.n, x.id');
const ERASE_RECORD = sqlFrom(DEPLOYMENT, `select v."id", erase_text_field(v."orgId", :'table'`);
const LISTED_TABLE = sqlFrom(RESTORE, 'create temp table listed (org text, tbl text');
const REPEAT = sqlFrom(RESTORE, 'do $$\ndeclare', '$$;');

type Listed = { org: string; tbl: string; row_id: string; field: string | null; code: string; ref: string; at: string };
/** 4.4b: the list, loaded into its table, and the repeat, in one transaction. */
const repeat = (list: Listed[]) => testDb.$transaction(async (tx) => {
  await tx.$executeRawUnsafe(`${LISTED_TABLE} on commit drop`);
  for (const l of list) await tx.$executeRaw`insert into listed values (${l.org}, ${l.tbl}, ${l.row_id}, ${l.field}, ${l.code}, ${l.ref}, ${l.at})`;
  await tx.$executeRawUnsafe(REPEAT);
});
const tombstones = () => testDb.tombstone.findMany({ orderBy: [{ targetTable: 'asc' }, { targetId: 'asc' }, { field: 'asc' }] });

let fx: OrgFixture;
let p: { id: string };
let contentVersionId: string;
const answer = () => addDecision(fx, p.id, { stage: 'pre-processing', questionId: 'Q-PP-01', contentVersionId, declaredDate: '2026-10-20' });
const reasonOf = async (id: string) => (await testDb.decisionVersion.findUniqueOrThrow({ where: { id } })).reason;
const line = (tbl: string, row_id: string, field: string | null, ref = 'INSTR-7'): Listed =>
  ({ org: fx.org.id, tbl, row_id, field, code: 'ER-1', ref, at: '2026-12-01 10:00:00+00' });

beforeEach(async () => {
  await resetDb();
  ({ contentVersionId } = await useFixtureContent('0.0.1-fixture'));
  fx = await buildOrg();
  p = await addProject(fx);
});

describe('deployment.md 12.6, every version of a text', () => {
  it('FR-REV-08 D-580: the answer list names each version that holds text, and nothing of the text; the erase empties them all', async () => {
    const [a, b] = [await answer(), await answer()];
    const other = await addDecision(fx, p.id, { stage: 'pre-processing', questionId: 'Q-PP-02', contentVersionId, declaredDate: '2026-10-20' });
    const kept = await reasonOf(other.id);
    const elsewhere = await addDecision(fx, (await addProject(fx)).id, { stage: 'pre-processing', questionId: 'Q-PP-01', contentVersionId, declaredDate: '2026-10-20' });
    const keptElsewhere = await reasonOf(elsewhere.id); // the same question in another project of the organisation
    const vars = { org: fx.org.id, project: p.id, question: 'Q-PP-01', field: 'reason', code: 'ER-1', ref: "O'Hara $7" };
    expect(await testDb.$queryRawUnsafe(fill(LIST_ANSWER, vars))).toEqual([{ versionNumber: 1, id: a.id }, { versionNumber: 2, id: b.id }]);
    await testDb.$executeRawUnsafe(fill(ERASE_ANSWER, vars));
    expect([await reasonOf(a.id), await reasonOf(b.id)].filter(Boolean)).toEqual([]);
    expect(await testDb.$queryRawUnsafe(fill(LIST_ANSWER, vars))).toEqual([]);
    expect(await reasonOf(other.id)).toBe(kept);
    expect(await reasonOf(elsewhere.id)).toBe(keptElsewhere);
    expect((await tombstones()).map((t) => [t.targetTable, t.field, t.erasureCode, t.instructionReference]))
      .toEqual([1, 2].map(() => ['decision_versions', 'reason', 'ER-1', "O'Hara $7"]));
  });

  it('FR-REV-08: the same two commands erase the texts of an answer\'s parts in every version, and leave its reason and its codes', async () => {
    const [a, b, none] = [await answer(), await answer(), await answer()];
    // As the application writes them. The table refuses a change, so the rows are written again with their parts.
    const withParts = async (row: { id: string }, text: string | null) => {
      const { id: _id, partCodes: _c, ...rest } = await testDb.decisionVersion.findUniqueOrThrow({ where: { id: row.id } });
      return (await testDb.decisionVersion.create({ data: { ...rest, versionNumber: rest.versionNumber + 10, requestId: randomUUID(), partCodes: { result: 'concern' }, partTexts: text, partTextsSalt: undefined } as never })).id;
    };
    const ids = [await withParts(a, '{"threshold":"made-up words"}'), await withParts(b, '{"missing":"more made-up words"}'), await withParts(none, null)];
    const vars = { org: fx.org.id, project: p.id, question: 'Q-PP-01', field: 'partTexts', code: 'ER-1', ref: 'INSTR-7' };
    const reasons = await Promise.all(ids.map(reasonOf));
    expect(reasons.every((r) => r !== null && r !== '')).toBe(true);
    expect((await testDb.$queryRawUnsafe<{ id: string }[]>(fill(LIST_ANSWER, vars))).map((x) => x.id)).toEqual(ids.slice(0, 2));
    await testDb.$executeRawUnsafe(fill(ERASE_ANSWER, vars));
    expect(await testDb.$queryRawUnsafe(fill(LIST_ANSWER, vars))).toEqual([]);
    for (const [i, id] of ids.entries()) expect(await testDb.decisionVersion.findUniqueOrThrow({ where: { id } })).toMatchObject({ partCodes: { result: 'concern' }, partTexts: null, reason: reasons[i] });
    expect((await tombstones()).map((t) => [t.targetId, t.field]).sort()).toEqual(ids.slice(0, 2).map((id) => [id, 'partTexts']).sort());
  });

  it('FR-REV-08: one version that cannot be erased leaves every version as it was', async () => {
    const [a, b] = [await answer(), await answer()];
    // A text with no salt has no fingerprint to keep, so the function refuses the row.
    const { id: _id, partCodes: _c, ...rest } = await testDb.decisionVersion.findUniqueOrThrow({ where: { id: b.id } });
    const broken = await testDb.decisionVersion.create({ data: { ...rest, versionNumber: 9, requestId: randomUUID(), reasonSalt: null } as never });
    const vars = { org: fx.org.id, project: p.id, question: 'Q-PP-01', field: 'reason', code: 'ER-1', ref: 'INSTR-7' };
    await expect(testDb.$executeRawUnsafe(fill(ERASE_ANSWER, vars))).rejects.toThrow(/salt/);
    expect(await Promise.all([a.id, b.id, broken.id].map(reasonOf))).not.toContain(null);
    expect(await tombstones()).toEqual([]);
  });

  it('FR-REV-08: a version saved while the others are being erased keeps its text, and the second list names it', async () => {
    const a = await answer();
    const vars = { org: fx.org.id, project: p.id, question: 'Q-PP-01', field: 'reason', code: 'ER-1', ref: 'INSTR-7' };
    const late = await testDb.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(fill(ERASE_ANSWER, vars));
      return answer(); // on another connection, committed before the erasure is
    }, { timeout: 20_000 });
    expect(await reasonOf(a.id)).toBeNull();
    expect((await testDb.$queryRawUnsafe<{ id: string }[]>(fill(LIST_ANSWER, vars))).map((x) => x.id)).toEqual([late.id]);
  });

  it('FR-REV-08 D-580: the finding list names every text on the finding by id; one field of one mitigation is erased in all its versions and nowhere else', async () => {
    const f = await addFinding(fx, p.id, { stage: 'pre-processing', source: 'team' });
    const m = { status: 'planned' as const, owner: 'assessor' as const, dueDate: '2027-01-10' as const };
    const m1 = await addMitigationVersion(fx, f.id, m);
    const m2 = await addMitigationVersion(fx, f.id, { ...m, mitigationId: m1.mitigationId });
    const separate = await addMitigationVersion(fx, f.id, m);
    const risk = await addAcceptedRisk(fx, f.id, {});
    const vars = { org: fx.org.id, finding: f.id, table: 'mitigation_versions', field: 'what', record: m1.mitigationId, code: 'ER-1', ref: 'INSTR-7' };
    const list = async () => testDb.$queryRawUnsafe<Record<string, unknown>[]>(fill(LIST_FINDING, vars));
    const before = await list();
    for (const row of before) expect(Object.keys(row).sort()).toEqual(['field', 'id', 'n', 'record', 'tbl']);
    const named = (rows: Record<string, unknown>[]) => rows.map((x) => `${x.tbl}.${x.field} ${x.id}`);
    expect(named(before)).toEqual(expect.arrayContaining([`findings.title ${f.id}`, `findings.description ${f.id}`, `accepted_risks.reason ${risk.id}`,
      ...[m1, m2, separate].map((x) => `mitigation_versions.what ${x.id}`)]));
    await testDb.$executeRawUnsafe(fill(ERASE_RECORD, vars));
    const gone = [m1, m2].map((x) => `mitigation_versions.what ${x.id}`);
    expect(named(await list())).toEqual(named(before).filter((x) => !gone.includes(x)));
    expect((await tombstones()).map((t) => t.targetId).sort()).toEqual([m1.id, m2.id].sort());
  });

  it('FR-REV-08: the finding list names the texts of the decisions on its items and on its question, and of a report from outside', async () => {
    const [who, stage] = [fx.members.owner.userId, 'pre-processing' as const];
    const run = async (table: string, row: Record<string, unknown>) => {
      const all: Record<string, unknown> = { id: randomUUID(), orgId: fx.org.id, projectId: p.id, stage, requestId: randomUUID(), requestDigest: 'd', ...row };
      if (table === 'finding_lines') { delete all.requestId; delete all.requestDigest; }
      const values = Object.entries(all).map(([k, v]) => (k === 'requestId' ? `'${String(v)}'::uuid` : typeof v === 'number' ? String(v) : `'${String(v)}'`));
      await testDb.$executeRawUnsafe(`INSERT INTO ${table} (${Object.keys(all).map((k) => `"${k}"`).join(', ')}) VALUES (${values.join(', ')})`);
      return all.id as string;
    };
    const itemOf = async (questionId: string) => {
      const dv = await addDecision(fx, p.id, { stage, questionId, contentVersionId, status: 'partly' });
      const f = await run('findings', { source: 'item', type: 'unknown', riskArea: questionId, raisedById: who });
      return { f, dv: dv.id, line: await run('finding_lines', { areaFindingId: f, questionId, decisionVersionId: dv.id, type: 'unknown', kind: 'examination', number: 1 }) };
    };
    const decided = (row: Record<string, unknown>) => run('item_decisions', { texts: '{"reason":"made-up words"}', enteredById: who, enteredByRole: 'owner', ...row });
    const [a, b] = [await itemOf('Q-PP-01'), await itemOf('Q-PP-02')];
    const onItem = await decided({ kind: 'not_examining', itemId: a.line, questionId: 'Q-PP-01', answerVersionId: a.dv });
    const onQuestion = await decided({ kind: 'cannot_establish', questionId: 'Q-PP-01', answerVersionId: a.dv, lookAgainOn: '2027-06-01' });
    const elsewhere = await decided({ kind: 'not_examining', itemId: b.line, questionId: 'Q-PP-02', answerVersionId: b.dv });
    const list = async (finding: string) => (await testDb.$queryRawUnsafe<Record<string, unknown>[]>(fill(LIST_FINDING, { org: fx.org.id, finding }))).map((x) => `${x.tbl}.${x.field} ${x.record} ${x.id}`);
    expect((await list(a.f)).sort()).toEqual([onItem, onQuestion].map((id) => `item_decisions.texts ${id} ${id}`).sort());
    expect(await testDb.$queryRawUnsafe(fill(sqlFrom(DEPLOYMENT, 'select d."kind", d."id" from item_decisions d'), { org: fx.org.id, project: p.id, question: 'Q-PP-01' })))
      .toEqual([{ kind: 'cannot_establish', id: onQuestion }, { kind: 'not_examining', id: onItem }]);
    await testDb.$executeRawUnsafe(fill(ERASE_RECORD, { org: fx.org.id, table: 'item_decisions', field: 'texts', record: onItem, code: 'ER-1', ref: 'INSTR-7' }));
    expect(await list(a.f)).toEqual([`item_decisions.texts ${onQuestion} ${onQuestion}`]);
    expect(await list(b.f)).toEqual([`item_decisions.texts ${elsewhere} ${elsewhere}`]);

    const team = await run('findings', { source: 'team', title: 't', raisedById: who, reportedBy: 'A made-up clinic', reportedHow: 'by phone', reportedOn: '2026-12-01' });
    const accepted = await decided({ kind: 'accepted', findingId: team, bearer: 'project', lastDay: '2027-06-30', endsAt: '2027-06-30T21:00:00Z' });
    const named = await decided({ kind: 'accepted', findingId: team, questionId: 'Q-PP-01', bearer: 'project', lastDay: '2027-06-30', endsAt: '2027-06-30T21:00:00Z' });
    expect(await testDb.$queryRawUnsafe(fill(sqlFrom(DEPLOYMENT, 'select d."kind", d."id" from item_decisions d'), { org: fx.org.id, project: p.id, question: 'Q-PP-01' })))
      .toEqual([{ kind: 'accepted', id: named }, { kind: 'cannot_establish', id: onQuestion }]);
    expect((await list(team)).sort()).toEqual([`findings.reportedBy ${team} ${team}`, `findings.reportedHow ${team} ${team}`, `findings.title ${team} ${team}`, `item_decisions.texts ${team} ${accepted}`, `item_decisions.texts ${team} ${named}`].sort());
  });

  it('FR-REV-08: the question list names the texts of every decision about one question, also with no answer and no finding, and the single call erases one', async () => {
    const listQuestion = sqlFrom(DEPLOYMENT, 'select d."kind", d."id" from item_decisions d');
    const who = fx.members.owner.userId;
    const record = async (projectId: string, questionId: string, number: number, texts: string | null) => {
      const id = randomUUID();
      await testDb.$executeRaw`INSERT INTO item_decisions ("id", "orgId", "projectId", "stage", "questionId", "number", "kind", "lookAgainOn", "texts", "enteredById", "enteredByRole", "requestId", "requestDigest")
        VALUES (${id}, ${fx.org.id}, ${projectId}, 'pre-processing', ${questionId}, ${number}, 'cannot_establish', '2027-06-01', ${texts}, ${who}, 'owner', ${randomUUID()}::uuid, 'd')`;
      return id;
    };
    const words = '{"reason":"made-up words"}';
    const [first, second] = [await record(p.id, 'Q-PP-01', 1, words), await record(p.id, 'Q-PP-01', 2, words)];
    await record(p.id, 'Q-PP-02', 1, words);
    await record((await addProject(fx)).id, 'Q-PP-01', 1, words);
    const vars = { org: fx.org.id, project: p.id, question: 'Q-PP-01' };
    // The lists of the answer have nothing to show: the question has no answer and no finding.
    for (const field of ['reason', 'partTexts']) expect(await testDb.$queryRawUnsafe(fill(LIST_ANSWER, { ...vars, field }))).toEqual([]);
    const list = () => testDb.$queryRawUnsafe(fill(listQuestion, vars));
    expect(await list()).toEqual([first, second].map((id) => ({ kind: 'cannot_establish', id })));
    await testDb.$executeRaw`SELECT erase_text_field(${fx.org.id}, 'item_decisions', ${first}, 'texts', 'ER-1', 'INSTR-7')`;
    expect(await list()).toEqual([{ kind: 'cannot_establish', id: second }]);
  });

  it('FR-REV-08 FR-EVD-05: the project list names the evidence and the reviews that hold text, by day, and nothing of the text', async () => {
    const listProject = sqlFrom(DEPLOYMENT, `select x.tbl, k.field, to_char(x.made at time zone 'UTC'`);
    const file = await addEvidence(fx, p.id, { kind: 'file', fileName: 'made-up name.pdf' });
    const link = await addEvidence(fx, p.id, { kind: 'link', url: 'https://example.org/made-up', label: 'made-up label' });
    const review = await addStageReview(fx, p.id, { stage: 'pre-processing', preparedFor: 'A made-up committee' });
    await addStageReview(fx, p.id, { stage: 'in-processing' });
    const other = await addProject(fx);
    await addEvidence(fx, other.id, { kind: 'file', fileName: 'elsewhere.pdf' });
    // A file of v0.5.0 names an assessment and no project.
    const oldFile = async (projectId: string, filename: string) => {
      const version = await testDb.frameworkVersion.findFirstOrThrow();
      const assessment = await testDb.assessment.create({ data: { orgId: fx.org.id, projectId, userId: fx.members.owner.userId, frameworkVersionId: version.id, engineState: {} } });
      return testDb.evidence.create({ data: { orgId: fx.org.id, assessmentId: assessment.id, frameworkVersionId: version.id, questionId: 'Q-PP-01', filename, mimeType: 'application/pdf', byteSize: 1, sha256: '0'.repeat(64) } });
    };
    const old = await oldFile(p.id, 'an old made-up name.pdf');
    await oldFile(other.id, 'old and elsewhere.pdf');
    await addStageReview(fx, other.id, { stage: 'pre-processing', preparedFor: 'A committee elsewhere' });
    const list = async () => (await testDb.$queryRawUnsafe<{ tbl: string; field: string; made: string; id: string }[]>(fill(listProject, { org: fx.org.id, project: p.id })));
    const rows = await list();
    expect(rows.every((r) => /^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(r.made))).toBe(true);
    expect(rows.every((r) => Object.keys(r).sort().join() === 'field,id,made,tbl')).toBe(true);
    expect(rows.map((r) => `${r.tbl}.${r.field} ${r.id}`).sort())
      .toEqual([`evidence.fileName ${file.id}`, `evidence.fileName ${old.id}`, `evidence.label ${link.id}`, `evidence.url ${link.id}`, `stage_reviews.preparedFor ${review.id}`].sort());
    for (const r of rows) await testDb.$executeRaw`SELECT erase_text_field(${fx.org.id}, ${r.tbl}, ${r.id}, ${r.field}, 'ER-1', 'INSTR-7')`;
    expect(await list()).toEqual([]);
  });
});

describe('backup-restore.md 4.4b, the erasures repeated after a restore', () => {
  it('FR-REV-08 NFR-PRIV-07 D-581: a text, a file and a typed field that the backup still holds are erased with the listed code and reference, once', async () => {
    const a = await answer();
    const kept = await answer();
    const ev = await addEvidence(fx, p.id, { kind: 'file', bytes: Buffer.from('%PDF-1.4 made up') });
    const review = await addStageReview(fx, p.id, { stage: 'pre-processing' });
    const seal = await addSealRow(fx, review.id);
    const doc = await testDb.issuedDocument.create({ data: {
      orgId: fx.org.id, projectId: p.id, stageReviewId: review.id, sealId: seal.id, documentType: 'data_card', templateVersion: '1',
      typedFields: [{ fieldId: 'DC-05', value: 'made-up words', salt: randomBytes(16).toString('hex') }], pdf: Uint8Array.from(Buffer.from('%PDF-1.4 x')),
      plainText: 'made-up words', sha256: '0'.repeat(64), byteSize: 10, issuedById: fx.members.owner.userId, issuedAt: new Date(Math.floor(Date.now() / 1000) * 1000 - 60_000),
      requestId: randomUUID(), requestDigest: '1'.repeat(64),
    } });
    const list = [line('decision_versions', a.id, 'reason'), line('evidence', ev.id, null, 'INSTR-8'), line('issued_documents', doc.id, 'typedFields.DC-05'),
      line('decision_versions', randomUUID(), 'reason'), // written after the backup: not in it
      line('decision_versions', a.id, 'reason'), { ...line('targetTable', 'targetId', 'field'), org: 'orgId' }]; // the owner's copy: a line and a header again
    await repeat(list);
    expect(await reasonOf(a.id)).toBeFalsy();
    expect(await reasonOf(kept.id)).toBeTruthy();
    expect(await testDb.evidenceBlob.count({ where: { evidenceId: ev.id } })).toBe(0);
    const after = await testDb.issuedDocument.findUniqueOrThrow({ where: { id: doc.id } });
    expect([after.pdf, after.plainText, JSON.stringify(after.typedFields).includes('made-up')]).toEqual([null, null, false]);
    const rows = await tombstones();
    expect(rows.map((t) => [t.targetTable, t.targetId, t.field, t.erasureCode, t.instructionReference])).toEqual([
      ['decision_versions', a.id, 'reason', 'ER-1', 'INSTR-7'], ['evidence', ev.id, null, 'ER-1', 'INSTR-8'],
      ['issued_documents', doc.id, 'typedFields.DC-05', 'ER-1', 'INSTR-7']]);
    await repeat(list); // a second run repeats nothing
    expect(await tombstones()).toEqual(rows);
  });

  it('FR-REV-08 D-581: one line that cannot be repeated stops the whole step, and nothing is erased', async () => {
    const a = await answer();
    const text = await reasonOf(a.id);
    await expect(repeat([line('decision_versions', a.id, 'reason'), { ...line('decision_versions', a.id, 'optionsInPlace'), at: '2026-12-02 10:00:00+00' }])).rejects.toThrow(/not an erasable field/);
    expect(await reasonOf(a.id)).toBe(text);
    expect(await tombstones()).toEqual([]);
  });
});
