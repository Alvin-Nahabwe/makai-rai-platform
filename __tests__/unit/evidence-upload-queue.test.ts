import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { appendOnce, attachedItems, largeFileNote, notUploadedLine, statusLine, uploadState, type UploadItem } from '@/lib/evidence/uploadQueue';
import type { EvidenceItemView } from '@/types/api';

const item = (o: Partial<UploadItem> = {}): UploadItem => ({
  key: 'k1', fileName: 'costing.xlsx', size: 2_400_000, retry: { requestId: null, sentBody: null }, state: 'uploading', loaded: 0,
  failure: null, item: null, ...o,
});
const view = (id: string): EvidenceItemView => ({
  id, kind: 'file', fileName: `${id}.pdf`, mimeType: 'application/pdf', byteSize: 10, sha256: 'a'.repeat(64), url: null, label: null,
  uploadedBy: null, uploadedAt: '2026-11-02T08:00:00.000Z', erased: null,
});

describe('upload states', () => {
  it('M-13 M-14 M-15 M-16 M-17 M-19: each upload state shows its message', () => {
    expect(statusLine(item({ state: 'uploading', loaded: 800_000, size: 2_400_000 })).text).toBe('Uploading costing.xlsx: 0.8 of 2.4 MB.');
    expect(statusLine(item({ state: 'uploaded', size: 412_000 })).text).toBe('Uploaded costing.xlsx (412 KB).');
    expect(statusLine(item({ state: 'failed', failure: 'too_large' })).text).toBe('Not uploaded. costing.xlsx is larger than 10 MB. Add a link to where it is kept instead.');
    expect(statusLine(item({ state: 'failed', failure: 'wrong_type' })).text).toBe('Not uploaded. costing.xlsx was not recognised as a PDF, PNG, JPEG, Word (.docx), Excel (.xlsx), PowerPoint (.pptx) or ZIP file. A Word, Excel or PowerPoint file locked with a password is not recognised.');
    expect(statusLine(item({ state: 'failed', failure: 'cut_off' }))).toMatchObject({ text: 'We could not confirm that this file was uploaded. Select Retry upload. It will not be added twice.', retry: true });
    expect(statusLine(item({ state: 'failed', failure: 'rate_limited' }))).toMatchObject({ text: 'Not uploaded. You can add 10 files or links a minute. Wait a minute, then retry.', retry: true });
    expect(statusLine(item({ state: 'failed', failure: 'storage_full' })).text).toBe("Not uploaded. This file would go over your organisation's storage limit, or over your own limit for 24 hours. Add a link instead.");
    expect(statusLine(item({ state: 'failed', failure: 'archived' })).text).toBe('Not uploaded. This project is archived. An Owner or Admin can unarchive it.');
  });
  it('NFR-SEC-11 E14: a status line returns the name apart from the words around it, so the view can put it in bdi', () => {
    expect(statusLine(item({ state: 'uploading', loaded: 800_000 }))).toEqual({
      before: 'Uploading ', name: 'costing.xlsx', after: ': 0.8 of 2.4 MB.', text: 'Uploading costing.xlsx: 0.8 of 2.4 MB.', retry: false,
    });
    expect(statusLine(item({ state: 'failed', failure: 'cut_off' }))).toMatchObject({ before: 'We could not confirm that this file was uploaded. Select Retry upload. It will not be added twice.', name: '', after: '' });
    expect(notUploadedLine('invoice\u202Efdp.pdf')).toEqual({
      before: '', name: 'invoicefdp.pdf', after: ' was not uploaded before the page closed. Choose the file again.',
      text: 'invoicefdp.pdf was not uploaded before the page closed. Choose the file again.',
    });
  });
  it('M-08 M-09 (contract: use the messages verbatim): a refusal for a signed-out session or a changed role shows its message', () => {
    expect(statusLine(item({ state: 'failed', failure: 'signed_out' })).text).toBe('Not uploaded. You have been signed out. Sign in again, then add the file again.');
    expect(statusLine(item({ state: 'failed', failure: 'role_changed' })).text).toBe('Not uploaded. Your account cannot do this now. Your role may have changed, or you may have a new password to set, or terms or privacy texts to read and accept. Copy anything you typed, then reload the page to see. If none of these applies, ask an Owner or Admin.');
  });
  it('RE-3 NFR-SEC-11: uploadState reports names without bidi controls', () => {
    expect(uploadState([item({ fileName: 'a\u202Eb.pdf', state: 'uploading' }), item({ fileName: 'c\u2066d.pdf', state: 'failed', failure: 'cut_off' })]))
      .toEqual({ uploading: ['ab.pdf'], failed: ['cd.pdf'] });
  });
  it('CR-5: the upload queue and the shared copy import no server module', () => {
    for (const f of ['lib/evidence/uploadQueue.ts', 'lib/evidence/copy.ts']) expect(readFileSync(f, 'utf8'), f).not.toMatch(/storageCap|@\/lib\/data|@\/lib\/http|node:/);
  });
  it('NFR-SEC-11: a status line names the file without bidi controls', () => {
    expect(statusLine(item({ fileName: 'invoice\u202Efdp.exe.pdf', state: 'uploaded', size: 1000 })).text).toBe('Uploaded invoicefdp.exe.pdf (1 KB).');
  });
  it('M-18: a file that did not finish before the page closed is named after reload', () => {
    expect(notUploadedLine('costing.xlsx').text).toBe('costing.xlsx was not uploaded before the page closed. Choose the file again.');
  });
  it('NFR-PERF-06: a file over 2 MB gets its size and the link suggestion; a smaller one none', () => {
    expect(largeFileNote(2_400_000)).toBe('This file is large (2.4 MB) and may upload slowly. You can add a link to it instead.');
    expect(largeFileNote(2_000_000)).toBeNull();
  });
  it('UX-30 (helper): uploading and failed names are reported for the Save-wait rule', () => {
    expect(uploadState([item({ state: 'uploading' }), item({ fileName: 'b.pdf', state: 'failed', failure: 'cut_off' }), item({ fileName: 'c.pdf', state: 'uploaded' })]))
      .toEqual({ uploading: ['costing.xlsx'], failed: ['b.pdf'] });
  });
  it('UX-30 W-4: the attached items are the carried ones not removed, then the finished uploads in order', () => {
    const items = attachedItems([view('c1')], [item({ state: 'uploaded', item: view('u1') }), item({ state: 'uploading' }), item({ state: 'failed', failure: 'cut_off' }), item({ state: 'uploaded', item: view('u2') })]);
    expect(items.map((i) => i.id)).toEqual(['c1', 'u1', 'u2']);
  });

  it('CR-1 FR-DEC-07: appending a replayed link outcome adds the item once, in the order first seen', () => {
    const a = view('l1');
    const b = view('l2');
    expect(appendOnce(appendOnce([], a), a)).toEqual([a]);
    expect(appendOnce(appendOnce(appendOnce([], a), b), a).map((i) => i.id)).toEqual(['l1', 'l2']);
  });
});
