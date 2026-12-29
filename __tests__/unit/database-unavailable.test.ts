import { Prisma } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { isDatabaseUnavailable } from '@/lib/data/pgErrors';
import { toResponse } from '@/lib/http/toResponse';
import { captureLogs } from '../helpers/logCapture';

/**
 * NFR-AVL-04: a request that fails because the database is gone answers 503, so a person is told to try again. These
 * shapes were taken from a PostgreSQL 16 server through @prisma/adapter-pg 7.10.1 and pg 8.23.1: a backend ended by an
 * administrator, a server killed during a query, and a pool with no free connection.
 */
const known = (code: string, message: string, meta?: Record<string, unknown>) =>
  new Prisma.PrismaClientKnownRequestError(message, { code, clientVersion: 'test', meta });
const state = (originalCode: string) => known('P2010', `Raw query failed. Code: \`${originalCode}\`.`, {
  driverAdapterError: { name: 'DriverAdapterError', cause: { originalCode, kind: 'postgres', code: originalCode, severity: 'FATAL' } },
});

describe('isDatabaseUnavailable: a connection lost or refused while the server was in use', () => {
  it.each(['57P01', '57P02', '57P03', '08000', '08003', '08006'])('reads SQLSTATE %s as an outage', (code) => {
    expect(isDatabaseUnavailable(state(code))).toBe(true);
  });

  it('reads the same SQLSTATE on the adapter error itself', () => {
    const e = Object.assign(new Error('x'), { name: 'DriverAdapterError', cause: { originalCode: '57P01', kind: 'postgres' } });
    expect(isDatabaseUnavailable(e)).toBe(true);
  });

  it.each([
    'Connection terminated unexpectedly',
    'Connection terminated due to connection timeout',
    'Client has encountered a connection error and is not queryable',
    'timeout exceeded when trying to connect',
  ])('reads the driver\'s own error "%s" as an outage', (message) => {
    expect(isDatabaseUnavailable(new Error(message))).toBe(true);
  });

  it('reads a transaction that got no connection as an outage', () => {
    expect(isDatabaseUnavailable(known('P2028', 'Transaction API error: Unable to start a transaction in the given time.', {}))).toBe(true);
  });
});

describe('isDatabaseUnavailable: what is not an outage', () => {
  it('leaves a transaction that ran past its own time limit as a fault', () => {
    expect(isDatabaseUnavailable(known('P2028', 'Transaction API error: Transaction already closed: A query cannot be executed on an expired transaction.', { timeout: 1000, timeTaken: 2008 }))).toBe(false);
  });

  it.each(['23505', '40001', '57014', '42P01', '08P01'])('leaves SQLSTATE %s as a fault', (code) => {
    expect(isDatabaseUnavailable(state(code))).toBe(false);
  });

  it('does not take a sentence that only contains the words', () => {
    expect(isDatabaseUnavailable(new Error('The note said: Connection terminated unexpectedly'))).toBe(false);
  });
});

describe('the answer to a lost connection', () => {
  it.each([
    [state('57P01'), 'server_stopping'],
    [state('08006'), 'connection_lost'],
    [new Error('Connection terminated unexpectedly'), 'connection_lost'],
    [new Error('timeout exceeded when trying to connect'), 'no_free_connection'],
  ])('is 503, with a fixed word in the log line and no text of the error: %s', async (e, cause) => {
    const { result, lines } = await captureLogs(async () => toResponse(e));
    expect(result.status).toBe(503);
    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0])).toMatchObject({ event: 'REQUEST_FAILED', status: 503, code: 'database_unavailable', cause });
    expect(lines[0]).not.toContain(e.message);
  });
});
