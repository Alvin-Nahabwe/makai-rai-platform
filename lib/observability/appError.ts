import { redactPathForLog } from '@/lib/redact-path';

/**
 * The APP_ERROR line (D-430): one line per application error, which the host's error watcher counts.
 *
 *   APP_ERROR kind=server route=<routePath> type=<routeType> digest=none name=<name>
 *   APP_ERROR kind=client route=<masked path> name=<name> digest=none
 *
 * The digest field is always `none`, on both lines. A server error's digest is the support reference the error
 * page shows the person (NFR-OBS-05), and Next prints it once, in its own log line; a second line holding it
 * would break the rule that one reference appears in one line (e2e/db-outage.spec.ts). The browser reporter
 * sends no digest (lib/client/reportClientError.ts, reportBoundaryError), and the endpoint ignores one a sender
 * supplies: a client line is an unauthenticated report, so a digest on it could only be a value the sender chose.
 * A client line's `route` and `name` are likewise what the sender sent, after masking and the fixed alphabet.
 *
 * A line names where an error happened and what class it was, so an operator can tell a new fault from
 * an old one. It never holds an error message, a stack, an email, an id, an organisation slug, an
 * invitation token, a query string or a fragment: every field is rebuilt from a fixed alphabet here, not
 * passed through.
 *
 * No Node imports: the browser reporter reads `CLIENT_ERROR_PATH` from this module.
 */

/** The public endpoint the browser reporter posts to (app/api/client-error/route.ts). */
export const CLIENT_ERROR_PATH = '/api/client-error';

/** Where in the browser the error was caught. */
export type ClientErrorKind = 'error' | 'unhandledrejection' | 'boundary';

const NAME_SHAPE = /^[A-Za-z][A-Za-z0-9_.]{0,63}$/;
const ROUTE_TYPES: readonly string[] = ['render', 'route', 'action', 'proxy'];
const NOT_ROUTE_CHAR = /[^A-Za-z0-9/_[\].-]/g;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PLAIN_SEGMENT = /^[A-Za-z0-9_.-]{1,40}$/;
const MAX_PATH = 200;

function safeName(name: unknown): string {
  return typeof name === 'string' && NAME_SHAPE.test(name) ? name : 'Unknown';
}

/**
 * `err.name` read with a guard: an error whose getter throws must not stop the line, or the failure being
 * reported would hide behind a second one. The digest is deliberately not read (see the header).
 */
function nameOf(err: unknown): unknown {
  try {
    return err instanceof Error ? err.name : undefined;
  } catch {
    return undefined;
  }
}

/**
 * The server's line, from what Next hands `onRequestError`: the error and the context's `routePath`
 * (`/orgs/[slug]/dashboard`, the route's pattern, so it holds no real slug) and `routeType`.
 */
export function serverErrorLine(err: unknown, ctx: { routePath?: string; routeType?: string }): string {
  const route = (typeof ctx.routePath === 'string' ? ctx.routePath : '').replace(NOT_ROUTE_CHAR, '').slice(0, MAX_PATH) || 'unknown';
  const type = typeof ctx.routeType === 'string' && ROUTE_TYPES.includes(ctx.routeType) ? ctx.routeType : 'unknown';
  return `APP_ERROR kind=server route=${route} type=${type} digest=none name=${safeName(nameOf(err))}`;
}

/**
 * A browser path with what identifies a person or a record taken out, in this order: the query and
 * fragment, an invitation token, a UUID (`:id`), the organisation slug (`:org`), and any other segment that
 * is not a short plain word (`:x`, which is where an email-like segment goes). Cut at 200 characters. A
 * value that is not a path (no leading slash) is `/:x`. Empty segments are kept, so a trailing slash is.
 */
export function maskClientPath(pathname: string): string {
  const bare = pathname.split(/[?#]/, 1)[0];
  if (!bare.startsWith('/')) return '/:x';
  const segments = redactPathForLog(bare).split('/');
  let afterOrgs = false;
  const masked = segments.map((seg) => {
    const wasOrgs = afterOrgs;
    afterOrgs = seg === 'orgs';
    if (seg === '' || seg === '[token]') return seg;
    if (wasOrgs) return ':org';
    if (UUID.test(seg)) return ':id';
    return PLAIN_SEGMENT.test(seg) ? seg : ':x';
  });
  return masked.join('/').slice(0, MAX_PATH);
}

/** The line for a report the browser sent. The path is masked again here: the endpoint never trusts the sender to have. */
export function clientErrorLine(input: { name: string; path: string }): string {
  return `APP_ERROR kind=client route=${maskClientPath(input.path)} name=${safeName(input.name)} digest=none`;
}
