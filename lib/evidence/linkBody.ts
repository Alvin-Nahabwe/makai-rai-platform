import { EVIDENCE_COPY } from '@/lib/evidence/copy';
import { isHttpUrl, LINK_LABEL_MAX, LINK_URL_MAX, LINK_URL_MESSAGE } from '@/lib/evidence/link';
import { ValidationFailed } from '@/lib/http/errors';
import type { CreateLinkEvidenceRequest } from '@/types/api';

/** Shape-checks the JSON body of a link evidence request. Throws ValidationFailed naming the first field that is wrong. */
export function parseLinkEvidenceBody(body: unknown): CreateLinkEvidenceRequest {
  const b = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
  if (typeof b.requestId !== 'string' || b.requestId.length === 0) {
    throw new ValidationFailed([{ field: 'requestId', message: EVIDENCE_COPY.link.requestIdMissing }]);
  }
  if (b.kind !== 'link') throw new ValidationFailed([{ field: 'kind', message: EVIDENCE_COPY.link.chooseKind }]);
  if (typeof b.url !== 'string' || b.url.length > LINK_URL_MAX || !isHttpUrl(b.url)) {
    throw new ValidationFailed([{ field: 'url', message: LINK_URL_MESSAGE }]);
  }
  let label: string | null = null;
  if (b.label !== null && b.label !== undefined) {
    if (typeof b.label !== 'string') throw new ValidationFailed([{ field: 'label', message: EVIDENCE_COPY.link.nameTooLong(LINK_LABEL_MAX) }]);
    const t = b.label.trim();
    if (t.length > LINK_LABEL_MAX) throw new ValidationFailed([{ field: 'label', message: EVIDENCE_COPY.link.nameTooLong(LINK_LABEL_MAX) }]);
    label = t === '' ? null : t;
  }
  return { requestId: b.requestId, kind: 'link', url: b.url, label };
}
