import { describe, expect, it } from 'vitest';
import { AreaLineRefusedError, classifyAreaWriteRefusal } from '@/lib/data/areaLineRefusal';
import { AREA_LINE_REFUSED_CAUSES, logRequestFailure } from '@/lib/http/supportReference';
import { toResponse } from '@/lib/http/toResponse';
import { captureLogs } from '../helpers/logCapture';

/**
 * Task 3 fix round 1 (sfh HIGH-1, ts M1, ts L2, ts L4): a database refusal of the area finding or its line is answered as the
 * named 500 `area_line_refused`, and its log line says which refusal it was in fixed words (SQLSTATE, constraint, branch),
 * never the database's message, which carries ids. The error shapes are the ones @prisma/adapter-pg produced for each
 * refusal against the test database (probed on fr-pg, 30 November).
 */
const ID = '8ca1e6f7-3a97-4ff7-aed4-697c8a397f8a';
const adapterError = (originalCode: string, originalMessage: string, index?: string) => ({
  name: 'PrismaClientKnownRequestError', code: originalCode === '23505' ? 'P2002' : 'P2039',
  meta: { driverAdapterError: { name: 'DriverAdapterError', cause: { originalCode, originalMessage, ...(index === undefined ? {} : { constraint: { index } }) } } },
});

describe('classifyAreaWriteRefusal', () => {
  it('names each finding_lines_check_refs refusal by its branch', () => {
    const cases: Array<[string, string, string]> = [
      ['23503', `finding_lines: area finding ${ID} not found`, '23503:finding_lines_check_refs:area_finding_not_found'],
      ['23514', `finding_lines: finding ${ID} is not an area finding`, '23514:finding_lines_check_refs:not_area_finding'],
      ['23514', `finding_lines: area finding ${ID} is of another project or stage`, '23514:finding_lines_check_refs:area_finding_scope'],
      ['23503', `finding_lines: decision version ${ID} not found`, '23503:finding_lines_check_refs:version_not_found'],
      ['23514', `finding_lines: decision version ${ID} is of another project, stage or question`, '23514:finding_lines_check_refs:version_scope'],
      ['23514', `finding_lines: decision version ${ID} is not a Partly or Not yet save`, '23514:finding_lines_check_refs:version_status'],
    ];
    for (const [state, message, cause] of cases) expect(classifyAreaWriteRefusal(adapterError(state, message)), message).toBe(cause);
  });

  it('names a CHECK, a foreign key and a unique index by the constraint, and a privilege refusal by its SQLSTATE', () => {
    expect(classifyAreaWriteRefusal(adapterError('23514', 'new row for relation "findings" violates check constraint "findings_area_check"')))
      .toBe('23514:findings_area_check');
    expect(classifyAreaWriteRefusal(adapterError('23503', 'insert or update on table "finding_lines" violates foreign key constraint "finding_lines_orgId_projectId_fkey"')))
      .toBe('23503:finding_lines_orgId_projectId_fkey');
    expect(classifyAreaWriteRefusal(adapterError('23505', 'duplicate key value violates unique constraint "finding_lines_orgId_areaFindingId_questionId_key"', 'finding_lines_orgId_areaFindingId_questionId_key')))
      .toBe('23505:finding_lines_orgId_areaFindingId_questionId_key');
    expect(classifyAreaWriteRefusal(adapterError('42501', 'new row violates row-level security policy for table "finding_lines"')))
      .toBe('42501:insufficient_privilege');
  });

  it('names a refusal it does not recognise by its SQLSTATE alone, and a P2003 with no adapter cause as a foreign key', () => {
    expect(classifyAreaWriteRefusal(adapterError('23514', 'new row for relation "findings" violates check constraint "made_up_check"'))).toBe('23514:unrecognised');
    expect(classifyAreaWriteRefusal({ name: 'PrismaClientKnownRequestError', code: 'P2003', meta: {} })).toBe('23503:unrecognised');
  });

  it('is null for anything that is not a refusal: a serialisation failure, a plain error, a non-object', () => {
    expect(classifyAreaWriteRefusal(adapterError('40001', 'could not serialize access'))).toBeNull();
    expect(classifyAreaWriteRefusal(new Error('boom'))).toBeNull();
    expect(classifyAreaWriteRefusal(null)).toBeNull();
  });

  it('only ever answers a cause the log allows, and never carries an id from the message', () => {
    const outputs = [
      adapterError('23503', `finding_lines: area finding ${ID} not found`),
      adapterError('23514', 'new row for relation "findings" violates check constraint "findings_area_check"'),
      adapterError('23514', `something else about ${ID}`),
      adapterError('42501', `denied ${ID}`),
    ].map(classifyAreaWriteRefusal);
    for (const o of outputs) {
      expect(AREA_LINE_REFUSED_CAUSES.has(o as string), String(o)).toBe(true);
      expect(o).not.toContain(ID);
    }
  });
});

describe('AreaLineRefusedError', () => {
  it('is a 500 area_line_refused with a sentence for the person, the fixed cause and the original error', () => {
    const original = adapterError('23514', `finding_lines: decision version ${ID} is not a Partly or Not yet save`);
    const e = new AreaLineRefusedError('23514:finding_lines_check_refs:version_status', original);
    expect(e).toMatchObject({ status: 500, code: 'area_line_refused', logCause: '23514:finding_lines_check_refs:version_status' });
    expect(e.cause).toBe(original);
    expect(e.message).not.toBe('area_line_refused');
    expect(e.message).toMatch(/reference/);
  });

  it('logs its cause on the one REQUEST_FAILED line, and the answer carries the sentence, not the code', async () => {
    const e = new AreaLineRefusedError('23505:finding_lines_orgId_areaFindingId_questionId_key', new Error(`duplicate ${ID}`));
    const { result, lines } = await captureLogs(async () => toResponse(e));
    const body = await result.json();
    expect(result.status).toBe(500);
    expect(body).toMatchObject({ code: 'area_line_refused', error: e.message });
    const logged = lines.map((l) => JSON.parse(l)).filter((l) => l.event === 'REQUEST_FAILED');
    expect(logged).toHaveLength(1);
    expect(logged[0]).toMatchObject({ code: 'area_line_refused', cause: '23505:finding_lines_orgId_areaFindingId_questionId_key', reference: body.reference });
    expect(lines.join('\n')).not.toContain(ID);
  });

  it('logRequestFailure keeps an area_line_refused cause only when it is one of the fixed causes', async () => {
    const { lines } = await captureLogs(async () => {
      logRequestFailure({ reference: 'abcd1234', status: 500, code: 'area_line_refused', cause: '23514:findings_area_check' });
      logRequestFailure({ reference: 'abcd1235', status: 500, code: 'area_line_refused', cause: `free text ${ID}` });
    });
    const [kept, dropped] = lines.map((l) => JSON.parse(l));
    expect(kept.cause).toBe('23514:findings_area_check');
    expect(dropped).not.toHaveProperty('cause');
  });
});
