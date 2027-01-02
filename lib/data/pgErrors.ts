import { Prisma } from '@prisma/client';

/**
 * Through @prisma/adapter-pg a database error carries the driver's own
 * description at `meta.driverAdapterError.cause`: the SQLSTATE in
 * `originalCode`, a violated unique index in `constraint.index`, and, for a
 * connection problem, a `kind`. A unique violation is `P2002` from the model
 * API and `P2010` from a raw query, and `meta.target` is absent in both, so
 * these functions read the cause and never `code` or `meta.target`.
 */
type AdapterCause = { originalCode?: unknown; constraint?: unknown; kind?: unknown };

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null;
}

function adapterCause(e: unknown): AdapterCause | null {
  if (!isObject(e) || !isObject(e.meta)) return null;
  const adapterError = e.meta.driverAdapterError;
  if (!isObject(adapterError) || !isObject(adapterError.cause)) return null;
  return adapterError.cause;
}

/**
 * The SQLSTATE, the server's message and the violated unique index (or null) a database error carries, or null when it
 * carries no adapter cause. For classifying a refusal against fixed patterns only: the message holds row ids and values, so
 * it is never logged or answered (NFR-PRIV-03).
 */
export function databaseErrorParts(e: unknown): { state: string; message: string; index: string | null } | null {
  const cause = adapterCause(e);
  if (cause === null || typeof cause.originalCode !== 'string') return null;
  const message = (cause as { originalMessage?: unknown }).originalMessage;
  const index = isObject(cause.constraint) && typeof cause.constraint.index === 'string' ? cause.constraint.index : null;
  return { state: cause.originalCode, message: typeof message === 'string' ? message : '', index };
}

/** SQLSTATE 23505, unique_violation. */
export function isUniqueViolation(e: unknown): boolean {
  return adapterCause(e)?.originalCode === '23505';
}

/**
 * SQLSTATE 40001, serialization_failure: at REPEATABLE READ, a row this transaction locks or updates was changed by a
 * transaction that committed after its snapshot. The work may be retried in a new transaction (a new snapshot).
 */
export function isSerializationFailure(e: unknown): boolean {
  return adapterCause(e)?.originalCode === '40001';
}

/** The name of the unique index a violation names, or null. */
export function uniqueViolationIndex(e: unknown): string | null {
  const cause = adapterCause(e);
  if (cause?.originalCode !== '23505' || !isObject(cause.constraint)) return null;
  const index = cause.constraint.index;
  return typeof index === 'string' ? index : null;
}

const UNAVAILABLE_CODES: ReadonlySet<string> = new Set(['P1001', 'P1002', 'P1008', 'P1017']);
const UNAVAILABLE_KINDS: ReadonlySet<string> = new Set([
  'DatabaseNotReachable', 'ConnectionClosed', 'SocketTimeout', 'TooManyConnections',
]);
/** The Node socket error codes of a connection that cannot be made or was lost. */
const NETWORK_CODES: ReadonlySet<string> = new Set([
  'ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'ENOTFOUND', 'EAI_AGAIN',
]);

function isUnavailableKind(kind: unknown): boolean {
  return typeof kind === 'string' && UNAVAILABLE_KINDS.has(kind);
}

function hasNetworkCode(v: unknown): boolean {
  return isObject(v) && typeof v.code === 'string' && NETWORK_CODES.has(v.code);
}

/** The fixed words `databaseLossCause` gives, for the log line of a 503. */
export const DATABASE_LOSS_CAUSES = ['server_stopping', 'connection_lost', 'no_free_connection'] as const;
export type DatabaseLossCause = (typeof DATABASE_LOSS_CAUSES)[number];

/** The driver's own errors, which carry no code: matched whole, so a sentence that only contains the words is not one. */
const DRIVER_MESSAGES: ReadonlyMap<string, DatabaseLossCause> = new Map([
  ['Connection terminated unexpectedly', 'connection_lost'],
  ['Client has encountered a connection error and is not queryable', 'connection_lost'],
  ['Connection terminated due to connection timeout', 'no_free_connection'],
  ['timeout exceeded when trying to connect', 'no_free_connection'],
]);
/** Prisma's P2028 also covers a transaction that ran past its own time limit, which is not an outage. */
const NO_TRANSACTION_STARTED = 'Unable to start a transaction in the given time';

/**
 * How a server that was there went away, or had no connection to give, or null. The server ends a connection with
 * SQLSTATE 57P01 or 57P02 when it stops, and refuses one with 57P03 while it starts; 08000 to 08007 are a broken connection
 * (08P01 is not: it says that a message broke the protocol, which is a fault). A server that dies without a word leaves only
 * the driver's own error.
 */
export function databaseLossCause(e: unknown): DatabaseLossCause | null {
  if (!(e instanceof Error)) return null;
  if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2028') {
    return e.message.includes(NO_TRANSACTION_STARTED) ? 'no_free_connection' : null;
  }
  const cause = adapterCause(e) ?? (e.name === 'DriverAdapterError' && isObject(e.cause) ? (e.cause as AdapterCause) : null);
  // Prisma's own code, and the adapter's kinds, for a connection that was closed or went silent under a query.
  if (cause?.kind === 'ConnectionClosed' || cause?.kind === 'SocketTimeout' || (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P1017')) return 'connection_lost';
  const state = cause?.originalCode;
  if (typeof state === 'string') {
    if (/^57P0[123]$/.test(state)) return 'server_stopping';
    if (/^080\d{2}$/.test(state)) return 'connection_lost';
  }
  return DRIVER_MESSAGES.get(e.message) ?? null;
}

/** The connection went while work was under way, so what the last statement did is not known. */
export function isConnectionLost(e: unknown): boolean {
  const cause = databaseLossCause(e);
  return cause === 'server_stopping' || cause === 'connection_lost';
}

/**
 * The database cannot be reached, or dropped the connection: the caller answers 503.
 *
 * Four shapes reach a caller, and each is read here:
 *  - a `PrismaClientKnownRequestError` with a connection code (P1001, P1002, P1008, P1017), or an
 *    adapter cause of an unreachable kind (the model API and raw queries), or the Node socket code
 *    itself as its own `code` with no adapter cause (CI run 41117906312: `prisma.user.findUnique()`
 *    on a refused connection threw `code: 'ECONNREFUSED'`, `meta: { modelName: 'User' }`);
 *  - a `DriverAdapterError` itself, which carries its kind at `cause.kind`, matched by name as
 *    `@prisma/driver-adapter-utils` does (it is not a direct dependency);
 *  - a raw Node socket error: a refused connection to a host that resolves to two addresses is an
 *    `AggregateError` with an own `code: 'ECONNREFUSED'` and the per-address errors in `errors`, so
 *    the own code decides, else every one of a non-empty `errors` must carry a network code;
 *  - a connection that was lost while in use, or a pool with none to give (`databaseLossCause`).
 *
 * Any Node socket error that reaches this function reads as an outage, not only the database's.
 */
export function isDatabaseUnavailable(e: unknown): boolean {
  if (databaseLossCause(e) !== null) return true;
  if (e instanceof Prisma.PrismaClientKnownRequestError) {
    return UNAVAILABLE_CODES.has(e.code) || NETWORK_CODES.has(e.code) || isUnavailableKind(adapterCause(e)?.kind);
  }
  if (!(e instanceof Error)) return false;
  if (e.name === 'DriverAdapterError' && isObject(e.cause) && isUnavailableKind(e.cause.kind)) return true;
  if (hasNetworkCode(e)) return true;
  const inner = (e as { errors?: unknown }).errors;
  // An empty `errors` must not read as "all of them are network errors".
  return Array.isArray(inner) && inner.length > 0 && inner.every(hasNetworkCode);
}
