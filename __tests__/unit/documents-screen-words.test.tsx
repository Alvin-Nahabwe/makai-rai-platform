import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { IssuedDocumentView } from '@/types/api';
import type { SendOutcome } from '@/lib/client/retrySafeWrite';
import { DOCUMENTS_COPY, MSG_ISSUE_NO_REPLY, MSG_PREVIEW_SERVER, MSG_SEAL_CHECK_FAILED, SEAL_CHECK_FAILED } from '@/lib/documents/copy';
import { generateReducer, isKnownFieldMessage, type GenerateState } from '@/lib/documents/generate';
import { GenerateDocumentForm, NeverSealed, TypedGroup, fromRecordLine, issuedMessage } from '@/components/documents/GenerateDocumentForm';
import { IssuedDocumentsList } from '@/components/documents/IssuedDocumentsList';
import { ReviewDocumentsList } from '@/components/documents/ReviewDocumentsList';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh() {} }) }));
const A = await import('@/components/documents/DocumentActions');

/**
 * The words of S-18, each pinned word for word ("Generate" retired; failures say "Preview not shown." or "Not issued.").
 */
const SHA = 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90';
const doc = (over: Partial<IssuedDocumentView> = {}): IssuedDocumentView => ({
  id: 'doc-1', projectId: 'p', reviewId: 'r', documentType: 'data_card', sha256: SHA, byteSize: 84000,
  issuedBy: { userId: 'u', name: 'Amina N.', formerMember: false }, issuedAt: '2026-11-03T10:42:07.000Z',
  seals: [{ sealId: 's', sealNumber: 1, reviewId: 'r', reviewName: 'Pre-processing review 1', fingerprint: SHA }], withdrawn: null, erased: null, ...over,
});
const seal = (n: number, over: Partial<{ latest: boolean; bytesMatch: boolean }> = {}) => ({
  sealId: `s${n}`, sealNumber: n, reviewId: 'r', reviewName: 'Pre-processing review 1', sealedAt: `2026-11-0${n}T09:00:00.000Z`, latest: false, bytesMatch: true, ...over,
});
const form = (over: { neverSealed?: Array<'pre-processing' | 'in-processing' | 'post-processing'>; seals?: ReturnType<typeof seal>[] } = {}) => ({
  orgSlug: 'o', projectId: 'p', reviewId: 'r', seals: over.seals ?? [seal(1, { latest: true })],
  documents: [{
    type: 'data_card' as const, title: 'Data card', help: 'Help.', neverSealedStages: over.neverSealed ?? [],
    typedFields: [{ fieldId: 'DC-25', label: 'Licence' }], draft: {}, fromRecord: { fields: 35, questions: 20, notRecorded: 12 },
  }],
});
const rejected = (status: number, code: string, fields?: Array<{ field: string; message: string }>): SendOutcome<unknown> =>
  ({ kind: 'rejected', status, body: { error: 'x', code, ...(fields === undefined ? {} : { fields }) } });
const start: GenerateState = { phase: 'editing', typed: {}, message: null, retry: false };
const previewing = generateReducer(start, { kind: 'send' });
const issuing = generateReducer(start, { kind: 'send', to: 'issuing' });
const after = (s: GenerateState, o: SendOutcome<unknown>) => generateReducer(s, { kind: 'outcome', outcome: o });

describe('S-18 words (plan 1A Task 18c (c))', () => {
  it('the page, the form and the preview', () => {
    expect(DOCUMENTS_COPY.page.heading).toBe('Documents');
    expect(DOCUMENTS_COPY.page.chooseHeading).toBe('Choose a document');
    expect(DOCUMENTS_COPY.page.issuedHeading).toBe('Issued documents');
    expect(MSG_SEAL_CHECK_FAILED).toBe('A seal needed here failed its check against the record, so it cannot be used. Contact MAK-AI through Help and contact.');
    expect(renderToStaticMarkup(<NeverSealed orgSlug="o" projectId="p" reviewId="r" />)).toContain('This review has not been sealed. Documents are made from a sealed review.');
    const html = renderToStaticMarkup(<GenerateDocumentForm {...form()} />);
    expect(html).toMatch(/<legend[^>]*>Choose a document<\/legend>/);
    expect(html).toContain('Data card: fields to type in');
    expect(html).toContain('Type these for this document only. They are not part of the sealed record. When you issue the document, the platform keeps what you typed and fills it in next time. If you leave a field empty, the document prints what the record or the project details hold for it, or &quot;Not recorded&quot;.');
    expect(html).toContain('>Make it from seal<');
    expect(html).toMatch(/>Preview document</);
    expect(html).not.toMatch(/Generat/);
    expect(issuedMessage({ sha256: SHA, byteSize: 1 })).toBe('Issued. Fingerprint a1b2 c3d4 ... 8f90.');
    expect(DOCUMENTS_COPY.issued.another).toBe('Create another document');
    expect(DOCUMENTS_COPY.preview.heading('Data card')).toBe('Preview: Data card');
    expect(DOCUMENTS_COPY.preview.nothingSaved).toBe('Nothing is saved until you select Issue this document.');
  });

  it('a box in whose field an answer prints with its groups says what to type, and no other box does', () => {
    const base = form();
    const html = renderToStaticMarkup(<GenerateDocumentForm {...base} documents={[{ ...base.documents[0], typedFields: [{ fieldId: 'MC-19', label: 'Performance for each group', groupsPrint: true }, { fieldId: 'MC-08', label: 'Licence' }] }]} />);
    expect(html).toContain('<p id="typed-hint-MC-19" class="ui-field__hint">If the team answered a question on this, the answer also prints here, with any groups it listed. Preview the document to read it, and type only what it leaves out. Do not type a figure for a group unless the group has 10 cases or more.</p><input');
    expect(html).toMatch(/<input[^>]*id="typed-MC-19"[^>]*aria-describedby="typed-mark-data_card typed-hint-MC-19"/);
    expect(html).toMatch(/<input[^>]*id="typed-MC-08"[^>]*aria-describedby="typed-mark-data_card"/);
    expect(html.split('typed-hint-').length - 1).toBe(2);
    // A refusal is heard before the hint.
    const refused = renderToStaticMarkup(<TypedGroup doc={{ type: 'model_card', title: 'Model card', typedFields: [{ fieldId: 'MC-19', label: 'Performance for each group', groupsPrint: true }] }} values={{}} set={() => {}} hidden={false} refused={new Map([['MC-19', 'Too long.']])} />);
    expect(refused).toContain('aria-describedby="typed-mark-model_card typed-error-MC-19 typed-hint-MC-19"');
  });

  it('a seal that cannot be used is explained beside the list of seals, and the list points to the words', () => {
    const said = (bytesMatch: boolean) => renderToStaticMarkup(<GenerateDocumentForm {...form({ seals: [seal(2, { latest: true }), seal(1, { bytesMatch })] })} />);
    expect(said(false)).toContain('Seal 1 failed its check against the record, so it cannot be used. Contact MAK-AI through Help and contact.');
    expect(DOCUMENTS_COPY.form.sealsUnusable([1, 2, 4])).toMatch(/^Seals 1, 2 and 4 failed their check against the record, so they cannot be used\./);
    const three = renderToStaticMarkup(<GenerateDocumentForm {...form({ seals: [seal(3, { bytesMatch: false }), seal(2, { latest: true }), seal(1, { bytesMatch: false })] })} />);
    expect(three).toContain('Seals 1 and 3 failed');
    // Not the sentence for a document that needs the bad seal: another one is chosen here.
    expect(said(false)).not.toContain(MSG_SEAL_CHECK_FAILED);
    expect(said(false)).toMatch(/<select[^>]*aria-describedby="document-seal-damaged"/);
    // Not in the muted style of a hint: it asks for something to be done.
    expect(said(false)).toMatch(/<p class="ui-field__error" id="document-seal-damaged"><svg/);
    expect(said(true)).not.toContain('document-seal-damaged');
  });

  it('the seal options, the unsealed stages by name, and the plural at one', () => {
    const html = renderToStaticMarkup(<GenerateDocumentForm {...form({ seals: [seal(1, { bytesMatch: false }), seal(2, { latest: true })] })} />);
    expect(html).toMatch(/<option[^>]*disabled[^>]*>Seal 1, 1 Nov 2026: cannot be used<\/option>/);
    expect(html).toMatch(/<option[^>]*>Seal 2, 2 Nov 2026 \(latest\)<\/option>/);
    expect(SEAL_CHECK_FAILED).toBe('Cannot be used');
    expect(renderToStaticMarkup(<GenerateDocumentForm {...form({ neverSealed: ['in-processing'] })} />))
      .toContain('Part of this document comes from the In-processing stage, which has not been sealed. Those fields will read &quot;Not recorded: this stage had no seal when the document was issued&quot;.');
    expect(renderToStaticMarkup(<GenerateDocumentForm {...form({ neverSealed: ['in-processing', 'post-processing'] })} />))
      .toContain('Part of this document comes from the In-processing and Post-processing stages, which have not been sealed. Those fields will read &quot;Not recorded: this stage had no seal when the document was issued&quot;.');
    expect(fromRecordLine({ fields: 1, questions: 1, notRecorded: 1 })).toBe('1 field from 1 question\u00a0· 1 field with something not recorded, going by the newest seal that can be used and what was typed last time');
    expect(fromRecordLine({ fields: 10, questions: 0, notRecorded: 2 })).toBe('10 fields\u00a0· 2 fields with something not recorded, going by the newest seal that can be used and what was typed last time');
  });

  it('the status lines and the refusals of the two phases', () => {
    expect(previewing.message).toBe('Making the preview...');
    expect(issuing.message).toBe('Issuing the document...');
    expect(generateReducer(previewing, { kind: 'slow' }).message).toBe('Still making the preview.');
    expect(generateReducer(issuing, { kind: 'slow' }).message).toBe('Still issuing the document.');
    expect(after(previewing, { kind: 'not_saved', reason: 'network' }).message).toBe('Preview not shown. We did not get a usable reply. Making a preview does not issue anything.');
    expect(after(previewing, rejected(500, 'internal_error')).message).toBe('Preview not shown. The server had a problem. Try again.');
    expect(MSG_PREVIEW_SERVER).toBe('Preview not shown. The server had a problem. Try again.');
    expect(after(previewing, rejected(409, 'project_archived')).message).toBe('Preview not shown. This project is archived. Owners and Admins can unarchive it.');
    expect(after(issuing, rejected(409, 'project_archived')).message).toBe('Not issued. This project is archived. Owners and Admins can unarchive it.');
    expect(after(issuing, rejected(403, 'forbidden')).message).toBe('This request to issue was refused. Your role in this organisation no longer allows this. Ask an Owner or Admin. If you selected Issue this document before that, the document may already be issued: open this page in a new tab and look under Issued documents.');
    expect(after(previewing, rejected(401, 'unauthenticated')).message).toBe('Preview not shown. You are signed out. Sign in again in a new tab. If you selected Issue this document before that, open this page in the new tab and look under Issued documents: the document may already be issued. Unless you find it there, come back here and try again.');
    expect(after(issuing, rejected(409, 'x')).message).toBe('This request to issue was refused. If you selected Issue this document before that, the document may already be issued: open this page in a new tab and look under Issued documents. Unless you find it there, try again.');
    expect(after(previewing, { kind: 'rejected', status: 429, body: { error: 'x', code: 'rate_limited', retryAfterSeconds: 60 } }).message).toBe('Preview not shown. Too many attempts. Try again in 1 minute.');
    expect(after(previewing, { kind: 'rejected', status: 429, body: { error: 'x', code: 'rate_limited', retryAfterSeconds: 120 } }).message).toBe('Preview not shown. Too many attempts. Try again in 2 minutes.');
    expect(after(issuing, { kind: 'not_saved', reason: 'network' }).message).toBe(MSG_ISSUE_NO_REPLY);
  });

  it('a server field message the screen knows is shown; one it does not know never is', () => {
    expect(after(previewing, rejected(422, 'validation', [{ field: 'typedFields.DC-25', message: 'Use at most 2000 characters.' }]))).toMatchObject({
      message: 'Preview not shown. Use at most 2000 characters.', refused: [{ fieldId: 'DC-25', message: 'Use at most 2000 characters.' }],
    });
    expect(after(previewing, rejected(422, 'validation', [{ field: 'sealId', message: MSG_SEAL_CHECK_FAILED }])).message).toBe(`Preview not shown. ${MSG_SEAL_CHECK_FAILED}`);
    const unknown = after(issuing, rejected(422, 'validation', [{ field: 'requestId', message: 'requestId must be a UUID (8-4-4-4-12 hexadecimal).' }]));
    expect(unknown.message).toBe('Not issued. Reload the page and try again.');
    const raw = after(previewing, rejected(422, 'validation', [{ field: 'typedFields.DC-25', message: '<b>raw</b>' }]));
    expect(raw.message).toBe('Preview not shown. Reload the page and try again.');
    expect(raw.refused).toBeUndefined();
    expect(DOCUMENTS_COPY.fieldMessages.chooseEthics).toBe('Choose Approval granted, Submitted or Not required.');
  });

  it('the issued list and the S-16 slot', () => {
    const html = renderToStaticMarkup(<IssuedDocumentsList orgSlug="o" documents={[doc()]} latestSealNumber={2} canWithdraw />);
    const F = DOCUMENTS_COPY.list.facts;
    expect(html).toContain('<p class="documents-issued__title">Data card</p>');
    for (const [term, value] of [[F.seal, '1'], [F.issuedOn, '3 Nov 2026'], [F.issuedBy, 'Amina N.']]) expect(html).toContain(`<dt>${term}</dt><dd>${value}</dd>`);
    expect(html).toMatch(new RegExp(`<dt><span data-term="fingerprint">${F.fingerprint}</span></dt><dd>a1b2 c3d4 \\.\\.\\. 8f90<span class="ui-definition" data-definition="fingerprint">`));
    expect(html).not.toContain(' · ');
    expect(html).toContain('Made from an older seal. A newer seal exists.');
    expect(renderToStaticMarkup(<IssuedDocumentsList orgSlug="o" documents={[doc({ erased: { erasedOn: '2026-11-04' } })]} latestSealNumber={1} canWithdraw />)).toContain('File erased on 4 Nov 2026');
    expect(renderToStaticMarkup(<ReviewDocumentsList orgSlug="o" projectId="p" reviewId="r" documents={[doc()]} />))
      .toContain('Data card\u00a0· from seal 1\u00a0· issued 3 Nov 2026\u00a0· Fingerprint a1b2 c3d4 ... 8f90\u00a0· Issued');
  });

  it('copy and withdraw', () => {
    expect(A.withdrawText('data_card', '2026-11-04')).toBe('Withdraw this data card? It will be marked Withdrawn in the list, with your reason. Withdrawing does not delete the PDF: anyone who can download it now still can.');
    expect([A.COPY_LOST, A.COPY_SIGNED_OUT, A.COPY_ERASED, A.COPY_TOO_MANY, A.COPY_OTHER]).toEqual([
      'Not copied. Connection lost.', 'Not copied. You are signed out. Sign in again, then come back.', "Not copied. This document's text was erased.",
      'Not copied. Too many requests. Wait a minute, then try again.', 'Not copied. Reload the page and try again.',
    ]);
    expect([A.WITHDRAW_TAKEN, A.WITHDRAW_SIGNED_OUT, A.WITHDRAW_EARLIER, A.WITHDRAW_UNCONFIRMED, A.WITHDRAW_FORBIDDEN, A.WITHDRAW_ARCHIVED]).toEqual([
      'This document was already withdrawn. The reason shown is the one recorded.', 'Not withdrawn. You are signed out. Sign in again, then come back.',
      'Withdrawn. Your earlier request may have done it. The reason shown is the one recorded.', 'Not confirmed. It may already have been withdrawn. Reload the page to see. You may have to sign in again first.',
      'Not withdrawn. Your role in this organisation no longer allows this. Ask an Owner or Admin.', 'Not withdrawn. This project is archived. Owners and Admins can unarchive it.',
    ]);
    expect(A.WITHDRAW_LOST).toBe(DOCUMENTS_COPY.actions.withdrawLost);
  });
});

it('every message with which the server refuses a box is shown at that box', () => {
  // `unreadable` is about the request as a whole, and names no box.
  const messages = Object.entries(DOCUMENTS_COPY.fieldMessages).filter(([name]) => name !== 'unreadable').map(([name, m]) => [name, typeof m === 'function' ? m(200) : m] as const);
  expect(messages.length).toBeGreaterThan(5);
  expect(messages.filter(([, m]) => !isKnownFieldMessage(m))).toEqual([]);
});
