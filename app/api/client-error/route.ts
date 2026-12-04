import { NextRequest } from 'next/server';
import { assertSameOrigin } from '@/lib/http/sameOrigin';
import { toResponse } from '@/lib/http/toResponse';
import { clientErrorLine, type ClientErrorKind } from '@/lib/observability/appError';

/**
 * POST /api/client-error (D-430): the browser reports that a page threw, and the server prints one
 * APP_ERROR line (lib/observability/appError.ts) for the host's error watcher to count.
 *
 * Public: no session, so an error on a signed-out page is reported too. It stores nothing, and the line is
 * all it writes; `proxy.ts` rate-limits it to 20 a minute per address (lib/rate-limit.ts), and the
 * limiter's 429 is the answer past that, with no line. Many addresses are many budgets, so the route also
 * keeps a total of its own: at most MAX_LINES_PER_WINDOW printed lines in a 60-second window per process,
 * and 204 with nothing printed past it. A browser ignores the answer, and so does a flood.
 *
 * The line is printed with `console.info` (stdout, journal priority info), not `console.error`: the
 * `-p err` checks of runbook 8.4 and 9.2 and `makrai-rotate-secrets.sh` count error-priority lines and must
 * not see a report that anyone on the internet can send. The host's error watcher reads every priority.
 *
 * Same-origin (`assertSameOrigin`, 403). The body is at most 2048 bytes, counted on what is read, never on
 * `Content-Length` (413), and is read only up to the cap. It is `{ kind, name, digest?, path }`; anything else
 * is 400. The `digest` is accepted so that an older client is not refused, and is ignored: a client line always
 * prints `digest=none` (appError.ts). A refused request writes nothing: a flood of bad requests must not become
 * a flood of log lines. 204 on accept. No `GET`.
 */

const MAX_BODY_BYTES = 2048;
const WINDOW_MS = 60_000;
const MAX_LINES_PER_WINDOW = 120;
/** A fixed window, per process: the start of the current one, and the lines printed in it. */
let windowStart = 0;
let printedInWindow = 0;

/** True when a line may be printed now, and counts it. */
function takeLine(): boolean {
  const now = Date.now();
  if (now - windowStart >= WINDOW_MS) {
    windowStart = now;
    printedInWindow = 0;
  }
  if (printedInWindow >= MAX_LINES_PER_WINDOW) return false;
  printedInWindow += 1;
  return true;
}
const KINDS: readonly ClientErrorKind[] = ['error', 'unhandledrejection', 'boundary'];

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
  } catch (e) {
    return toResponse(e);
  }

  const raw = await readCapped(req);
  if (raw === null) return new Response(null, { status: 413 });

  const report = parseReport(raw);
  if (report === null) return new Response(null, { status: 400 });

  if (takeLine()) console.info(clientErrorLine(report));
  return new Response(null, { status: 204 });
}

/** The body as text, or null when it is longer than the cap. Stops reading at the cap. */
async function readCapped(req: Request): Promise<string | null> {
  const declared = Number(req.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) return null;
  if (req.body === null) return '';
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BODY_BYTES) return null;
      chunks.push(value);
    }
  } catch {
    // A body that cannot be read is no report.
    return '';
  } finally {
    reader.cancel().catch(() => {});
  }
  return Buffer.concat(chunks).toString('utf8');
}

function parseReport(raw: string): { kind: ClientErrorKind; name: string; path: string } | null {
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return null;
  const { kind, name, digest, path } = body as Record<string, unknown>;
  if (typeof kind !== 'string' || !KINDS.includes(kind as ClientErrorKind)) return null;
  if (typeof name !== 'string' || typeof path !== 'string') return null;
  // Accepted, never read: see the header.
  if (digest !== undefined && typeof digest !== 'string') return null;
  return { kind: kind as ClientErrorKind, name, path };
}
