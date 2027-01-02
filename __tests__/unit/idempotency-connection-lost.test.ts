import { Prisma } from '@prisma/client';
import { beforeEach, expect, it, vi } from 'vitest';

const withOrg = vi.hoisted(() => vi.fn());
vi.mock('@/lib/data/tenant', async (importOriginal) => ({ ...(await importOriginal<object>()), withOrg }));

import { idempotentWrite } from '@/lib/data/idempotency';

const REQUEST = '5b0a3c9e-0c0e-4a53-9a51-0d9b3b1f2c11';
const known = (code: string, message: string, originalCode?: string) => new Prisma.PrismaClientKnownRequestError(message, {
  code, clientVersion: 'test', meta: originalCode ? { driverAdapterError: { name: 'DriverAdapterError', cause: { originalCode, kind: 'postgres' } } } : {},
});
const write = () => idempotentWrite({ orgId: 'org_1' } as never, {
  table: 'decision_versions', requestId: REQUEST, digest: 'd', actorUserId: 'u', write: vi.fn(), replay: vi.fn(),
} as never);

beforeEach(() => withOrg.mockReset());

const adapterError = (kind: string) => Object.assign(new Error(kind), { name: 'DriverAdapterError', cause: { kind } });
const knownClosed = new Prisma.PrismaClientKnownRequestError('x', {
  code: 'P2010', clientVersion: 'test', meta: { driverAdapterError: { name: 'DriverAdapterError', cause: { kind: 'ConnectionClosed' } } },
});

it.each([known('P2010', 'x', '57P01'), new Error('Connection terminated unexpectedly'), known('P1017', 'Server has closed the connection.'), adapterError('ConnectionClosed'), adapterError('SocketTimeout'), knownClosed])(
  'looks the request up again when the connection went during the write, so a saved answer is not reported as failed: %s', async (lost) => {
    withOrg.mockRejectedValueOnce(lost).mockResolvedValueOnce({ replayed: true, value: 'saved' });
    await expect(write()).resolves.toEqual({ replayed: true, value: 'saved' });
  });

it('answers with the outage when the look-up finds nothing', async () => {
  const lost = known('P2010', 'x', '57P01');
  withOrg.mockRejectedValueOnce(lost).mockResolvedValueOnce(null);
  await expect(write()).rejects.toBe(lost);
});

it.each([known('P1001', "Can't reach database server"), known('P2028', 'Transaction API error: Unable to start a transaction in the given time.')])(
  'does not look again when no connection was ever made', async (e) => {
    withOrg.mockRejectedValueOnce(e);
    await expect(write()).rejects.toBe(e);
    expect(withOrg).toHaveBeenCalledTimes(1);
  });
