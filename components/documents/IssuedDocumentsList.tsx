import type { ReactElement } from 'react';
import type { DocumentStatus } from '@/lib/data/documentStatus';
import type { IssuedDocumentView } from '@/types/api';
import { DOCUMENTS_COPY, DOCUMENT_TITLES, formatUtcDay } from '@/lib/documents/copy';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import { formatSize } from '@/lib/format/size';
import { formatFingerprint } from '@/lib/seal/format';
import { TERM_FINGERPRINT } from '@/lib/vocabulary/terms';
import { Definition, Term } from '@/components/ui/Definition';
import { DocumentActions } from './DocumentActions';
import { NO_DOCUMENTS_LINE } from './GenerateDocumentForm';
import './Documents.css';

/**
 * The documents issued from one review, newest first (S-18, W-9; FR-DOC-04, M-35). Each item names the type, then a
 * description list of the seal it came from, the issue date, who issued it and the short fingerprint (a list of facts in
 * place of a line joined with " · "; the list of documents keeps its structure); the download shows its size (UX-20). The
 * first item's "Fingerprint" carries its definition (the list shows once, and only the issued notice above it can use the
 * word first). A document made from an older seal says "A newer seal exists", and one whose answers
 * have changed says that too, unless it is withdrawn; a withdrawn one says so with its reason; one
 * whose bytes the operator erased has no download. The reason is team text and is shown as text. "Copy as text" and
 * "Withdraw" come from DocumentActions.
 */
const L = DOCUMENTS_COPY.list;

/** What is out of date in a document, or that it cannot be told. */
const changesOf = (s: DocumentStatus | undefined): string[] => (s === undefined ? [] : s.answersChanged === null ? [L.answersUnknown]
  : [...(s.answersChanged ? [L.answersChanged] : []), ...(s.statesChanged === true ? [L.statesChanged] : [])]);

/** The day the questions were approved; where the seals differ, each day with its stages. */
function approvedOn({ approved }: DocumentStatus): string {
  const days = [...new Set(approved.map((a) => a.on))];
  if (days.length === 1) return formatUtcDay(days[0]);
  return days.map((on) => L.approvedOf(formatUtcDay(on), approved.filter((a) => a.on === on).map((a) => FINDINGS_COPY.stages[a.stage]).join(', '))).join('; ');
}

export function IssuedDocumentsList({ orgSlug, documents, statuses, latestSealNumber, canWithdraw }: {
  orgSlug: string; documents: IssuedDocumentView[]; statuses?: ReadonlyMap<string, DocumentStatus>; latestSealNumber: number | null; canWithdraw: boolean;
}): ReactElement {
  if (documents.length === 0) return <p className="documents-note">{NO_DOCUMENTS_LINE}</p>;
  return (
    <ul className="documents-issued">
      {documents.map((d, i) => {
        const home = d.seals[0];
        const status = statuses?.get(d.id);
        return (
          <li key={d.id}>
            <p className="documents-issued__title">{DOCUMENT_TITLES[d.documentType]}</p>
            <dl className="documents-issued__facts">
              <div><dt>{L.facts.seal}</dt><dd>{home.sealNumber}</dd></div>
              {status === undefined ? null : <div><dt>{L.facts.approved}</dt><dd>{approvedOn(status)}</dd></div>}
              <div><dt>{L.facts.issuedOn}</dt><dd>{formatUtcDay(d.issuedAt)}</dd></div>
              <div><dt>{L.facts.issuedBy}</dt><dd>{d.issuedBy.name}</dd></div>
              <div>
                <dt>{i === 0 ? <Term of={TERM_FINGERPRINT}>{L.facts.fingerprint}</Term> : L.facts.fingerprint}</dt>
                <dd>{formatFingerprint(d.sha256, 'short')}{i === 0 ? <Definition of={TERM_FINGERPRINT} /> : null}</dd>
              </div>
            </dl>
            {latestSealNumber !== null && home.sealNumber < latestSealNumber ? <p className="documents-issued__meta">{L.olderSeal}</p> : null}
            {d.withdrawn !== null ? null : changesOf(status).map((line) => <p key={line} className="documents-issued__meta">{line}</p>)}
            {d.withdrawn !== null ? <p className="documents-issued__meta">{L.withdrawn(formatUtcDay(d.withdrawn.on), d.withdrawn.reason)}</p> : null}
            {d.erased !== null
              ? <p className="documents-issued__meta">{L.erased(formatUtcDay(d.erased.erasedOn))}</p>
              : <p>{d.withdrawn === null ? L.issuedWord : ''}<a href={`/api/v1/orgs/${encodeURIComponent(orgSlug)}/documents/${encodeURIComponent(d.id)}/pdf`}>{DOCUMENTS_COPY.issued.download(formatSize(d.byteSize))}</a></p>}
            <DocumentActions orgSlug={orgSlug} document={d} canWithdraw={canWithdraw} />
          </li>
        );
      })}
    </ul>
  );
}
