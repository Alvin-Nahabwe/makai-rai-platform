import { EVIDENCE_COPY } from '@/lib/evidence/copy';

// The question page's form loads this file: nothing of the server's errors or their texts belongs here (lib/evidence/linkBody.ts has the server's check).

export const LINK_URL_MAX = 2048;
export const LINK_LABEL_MAX = 200;

/** M-11's web-address text, the one source (the server's field message and the browser's). */
export const LINK_URL_MESSAGE = EVIDENCE_COPY.link.address;

/** True when `s` parses as a URL whose scheme is http or https. The only links the platform stores or renders as anchors. */
export function isHttpUrl(s: string): boolean {
  try {
    const p = new URL(s).protocol;
    return p === 'http:' || p === 'https:';
  } catch {
    return false;
  }
}
