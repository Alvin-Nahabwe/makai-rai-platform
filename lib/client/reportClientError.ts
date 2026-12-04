import { CLIENT_ERROR_PATH, type ClientErrorKind } from '@/lib/observability/appError';

/**
 * The browser's half of the error watch (D-430): when a page throws, tell POST /api/client-error that it did, so
 * the server prints one APP_ERROR line for the host's watcher to count (lib/observability/appError.ts).
 *
 * What leaves the browser is `{ kind, name, path }` and nothing more: the error's class name and
 * `location.pathname`. Never a digest (the server prints none on a client line), never the message or stack (they
 * can hold an email, a token or a record's text), and never the query or the fragment. The server masks the path
 * again.
 *
 * It sends when the error happens, not when the page is left: the alert's window is ten minutes, so a report
 * held back until the tab closes would arrive too late to count (so not `fetchLater()`). `navigator.sendBeacon`
 * queues the request and survives the page going away; `fetch` with `keepalive` does the same where the beacon
 * is missing or refuses (it returns false when the browser will not queue it).
 *
 * Telemetry must never be the second failure. It returns nothing and throws nothing: every step that can fail
 * is inside one `try`, a beacon that throws falls back to `fetch` like one that refuses, and the fallback's
 * rejected promise is caught. A report that cannot be sent is dropped:
 * there is nobody to tell, and a retry loop in a page that is already failing would only add to it.
 *
 * Caps, so one page in a render loop cannot flood the endpoint: at most 5 reports per page load, one per
 * distinct `kind|name|path`. A key is counted when it is tried, whether or not the send worked.
 */

const MAX_REPORTS = 5;
// The server rebuilds these from a fixed alphabet (appError.ts); the clamps keep a long value from pushing the
// body past the endpoint's 2048-byte cap, which would answer 413 and lose the report.
const MAX_NAME = 64;
const MAX_PATH = 200;

const reported = new Set<string>();

/** The error's class name, or 'Unknown' for anything that is not an object with a string name. Never throws. */
function nameOf(error: unknown): string {
  try {
    const name = typeof error === 'object' && error !== null ? (error as { name?: unknown }).name : undefined;
    return typeof name === 'string' && name !== '' ? name.slice(0, MAX_NAME) : 'Unknown';
  } catch {
    // A getter that throws must not hide the failure being reported behind a second one.
    return 'Unknown';
  }
}

function send(body: Blob): void {
  const beacon = typeof navigator !== 'undefined' ? navigator.sendBeacon : undefined;
  if (typeof beacon === 'function') {
    try {
      if (beacon.call(navigator, CLIENT_ERROR_PATH, body)) return;
    } catch {
      // A beacon that throws is a beacon that did not queue: fall through to fetch.
    }
  }
  fetch(CLIENT_ERROR_PATH, { method: 'POST', body, keepalive: true, priority: 'low' } as RequestInit).catch(() => {});
}

export function reportClientError(input: { kind: ClientErrorKind; error: unknown }): void {
  try {
    if (typeof window === 'undefined') return;
    const name = nameOf(input.error);
    const path = location.pathname.slice(0, MAX_PATH);

    const key = `${input.kind}|${name}|${path}`;
    if (reported.has(key) || reported.size >= MAX_REPORTS) return;
    reported.add(key);

    send(new Blob([JSON.stringify({ kind: input.kind, name, path })], { type: 'application/json' }));
  } catch {
    // Dropped on purpose; see the header.
  }
}

/**
 * An error a React error boundary caught. One that carries a `digest` is a server error: Next gives the boundary the
 * digest of a failure it already handed to `onRequestError`, which printed its own APP_ERROR line, so a second line
 * from the browser would count the same failure twice (and put the support reference in the log twice). A render
 * error that happened only in the browser has no digest and is reported, without one.
 */
export function reportBoundaryError(error: unknown): void {
  try {
    const digest = typeof error === 'object' && error !== null ? (error as { digest?: unknown }).digest : undefined;
    if (typeof digest === 'string' && digest !== '') return;
  } catch {
    // A getter that throws: treat it as a browser error with no digest, and report it.
  }
  reportClientError({ kind: 'boundary', error });
}

/** Clears the cap and the dedupe set. For tests only: a page load starts with both empty, so nothing else calls it. */
export function resetClientErrorReports(): void {
  reported.clear();
}
