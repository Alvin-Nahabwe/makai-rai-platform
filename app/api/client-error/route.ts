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
 * limiter's 429 is the answer past that, with no line.
 *
 * Same-origin (`assertSameOrigin`, 403). The body is at most 2048 bytes, counted on what is read, never on
 * `Content-Length` (413), and is read only up to the cap. It is `{ kind, name, digest?, path }`; anything else
 * is 400. A refused request writes nothing: a flood of bad requests must not become a flood of log lines.
 * 204 on accept. No `GET`.
 */

const MAX_BYTES = 2048;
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

  console.error(clientErrorLine(report));
  return new Response(null, { status: 204 });
}

/** The body as text, or null when it is longer than the cap. Stops reading at the cap. */
async function readCapped(req: Request): Promise<string | null> {
  const declared = Number(req.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > MAX_BYTES) return null;
  if (req.body === null) return '';
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BYTES) return null;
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

function parseReport(raw: string): { kind: ClientErrorKind; name: string; digest?: string; path: string } | null {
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
  if (digest !== undefined && typeof digest !== 'string') return null;
  return { kind: kind as ClientErrorKind, name, digest, path };
}
