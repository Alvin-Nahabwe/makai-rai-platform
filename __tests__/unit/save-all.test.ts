import { afterEach, describe, expect, it, vi } from 'vitest';
import { openDraftStore, type DraftKey } from '@/lib/client/drafts';
import { rowResult, saveAll, type DeviceDraft, type SendResults } from '@/lib/question/saveAll';
import { SAVE_ALL_BOXES_FIRST, SAVE_ALL_OPEN_FIRST } from '@/lib/question/saveAll/copy';
import type { StageRow } from '@/lib/question/stageList';

/** "Save all n now" (UX-27): what each reply does to the row's line, to the draft in this browser and to the button. */
const REFUSED = 'The sentence the server sent.';
const value = { status: 'done', scopeAnswer: null, optionsInPlace: [], reasonCode: null, reason: 'Typed', decidedBy: { kind: 'member', userId: 'u' },
  date: { day: '12', month: '10', year: '2026' }, evidenceIds: [], notUploaded: [], href: '/x', whoWhenChanged: true, dateChanged: true, contentSemver: '2.0.0' } as DeviceDraft['value'];
const draft: DeviceDraft = { keptUntil: '2026-10-19', pressed: true, value, base: null, retry: { requestId: 'r-kept', sentBody: null } };
const at = { orgSlug: 'org', orgId: 'o', projectId: 'p', stage: 'pre-processing' as const, viewerId: 'u', contentSemver: '2.0.0', rows: [{ questionId: 'Q-PP-13', questionType: 'yesno' }] as unknown as StageRow[] };
const key: DraftKey = { userId: 'u', orgId: 'o', projectId: 'p', target: { kind: 'question', questionId: 'Q-PP-13' } };

async function send(reply: () => Promise<Response>, full = false) {
  const held = new Map<string, string>();
  let refuse = false;
  const store = openDraftStore({
    get length() { return held.size; }, key: (i) => [...held.keys()][i] ?? null, getItem: (k) => held.get(k) ?? null,
    setItem: (k, v) => { if (refuse) throw new Error('full'); held.set(k, v); }, removeItem: (k) => { held.delete(k); }, clear: () => { held.clear(); },
  })!;
  const now = new Date().toISOString();
  store.write(key, { baseVersionNumber: null, value, savedAt: now, savePressedAt: now, retry: draft.retry });
  refuse = full;
  const fetched = vi.fn(reply);
  vi.stubGlobal('fetch', fetched);
  let results: SendResults = new Map();
  const other = { ...draft };
  let listed: Map<string, DeviceDraft> | null = new Map([['Q-PP-13', draft], ['Q-PP-01', other]]);
  await saveAll({ at, pressed: [['Q-PP-13', draft]], store, results, onResults: (r) => { results = r; }, onDrafts: (change) => { listed = change(listed); } });
  expect(listed.get('Q-PP-01')).toBe(other);   // the drafts not sent stay as they were
  return { line: results.get('Q-PP-13'), listed: listed.get('Q-PP-13'), kept: store.read(key, new Date()), sent: fetched.mock.calls as unknown as Array<[string, RequestInit]> };
}
const json = (status: number, body: unknown) => async () => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const doesNotApply = json(409, { code: 'question_does_not_apply', error: REFUSED });
afterEach(() => { vi.unstubAllGlobals(); });

describe('Save all', () => {
  it.each([['another version', '1.0.0'], ['no version, from an older build', undefined]])('a draft of %s is not sent: its row says to open the question', async (_, contentSemver) => {
    const fetched = vi.fn();
    vi.stubGlobal('fetch', fetched);
    let results: SendResults = new Map();
    const old: DeviceDraft = { ...draft, value: { ...value, contentSemver } };
    await saveAll({ at, pressed: [['Q-PP-13', old]], store: null, results, onResults: (r) => { results = r; }, onDrafts: () => { throw new Error('the draft stays as it is'); } });
    expect(fetched).not.toHaveBeenCalled();
    expect(results.get('Q-PP-13')).toEqual({ id: 'OPEN_FIRST', text: 'Not saved this time. The questions may have changed after you wrote this. Open the question, check your answer and save it there.' });
  });

  it('a question that does not apply: the row shows the server\'s sentence, the draft stays and is no longer offered to send', async () => {
    const r = await send(doesNotApply);
    expect(r.sent).toHaveLength(1);
    expect(r.sent[0][0]).toBe('/api/v1/orgs/org/projects/p/decisions');
    expect(r.line).toEqual({ id: 'DOES_NOT_APPLY', text: REFUSED });
    expect(r.listed).toEqual({ ...draft, pressed: false });
    expect(r.kept).toMatchObject({ savePressedAt: null, value: { reason: 'Typed' } });
  });

  it('the same, in a browser that then refuses to keep the draft: the row says so and stops saying it is kept', async () => {
    const r = await send(doesNotApply, true);
    expect(r.line).toEqual({ id: 'DOES_NOT_APPLY', text: `${REFUSED} This browser no longer keeps your answer.` });
    expect(r.listed).toBeUndefined();
    expect(r.kept).toBeNull();
  });

  it('a stage page opened before the questions changed: the server refuses the save, and the row says what to do', async () => {
    const r = await send(json(422, { code: 'validation_failed', error: 'x', fields: [{ field: 'contentSemver', message: 'This page is out of date. Reload it and try again.' }] }));
    expect(r.line).toEqual({ id: 'OPEN_FIRST', text: SAVE_ALL_OPEN_FIRST });
    expect(r.kept?.value).toMatchObject({ reason: 'Typed' });
  });

  it.each(['standing', 'exception.lastDay', 'exception'])('a box that only the question\'s page has (%s): the row says to open the question, and the answer is kept', async (field) => {
    const r = await send(json(422, { code: 'validation_failed', error: 'x', fields: [{ field, message: 'Choose one.' }] }));
    expect(r.line).toEqual({ id: 'OPEN_FIRST', text: SAVE_ALL_BOXES_FIRST });
    expect(r.kept?.value).toMatchObject({ reason: 'Typed' });
    expect(rowResult(r.line, false)).toBe('Not saved this time. This browser no longer keeps your answer.');
  });

  it('a refusal of another field is not taken for a page that is out of date', async () => {
    const r = await send(json(422, { code: 'validation_failed', error: 'x', fields: [{ field: 'reason', message: 'Write a reason.' }] }));
    expect(r.line?.id).not.toBe('OPEN_FIRST');
    expect(r.line?.text).not.toContain(SAVE_ALL_OPEN_FIRST);
  });

  it('a saved answer leaves neither the row nor this browser with a draft', async () => {
    const r = await send(json(201, { id: 'dv1', versionNumber: 1, receivedAt: '2026-10-15T07:42:00.000Z', decidedBy: null, enteredBy: { userId: 'u', name: 'A', formerMember: false } }));
    expect(r.line?.id).toBe('M-03');
    expect(r.listed).toBeUndefined();
    expect(r.kept).toBeNull();
  });

  it('a reply that says neither saved nor refused for good leaves the draft pressed, to be sent again', async () => {
    const r = await send(json(500, { code: 'internal_error', error: 'x' }));
    expect(r.line?.id).toBe('M-07');
    expect(r.listed).toBe(draft);
    expect(r.kept?.savePressedAt).not.toBeNull();
  });
});

describe('a row\'s "Save all" line once this browser no longer holds its answer', () => {
  const GONE = 'This browser no longer keeps your answer.';
  it.each([
    ['M-05', 'We could not confirm that this was saved.'], ['M-06', 'We could not confirm that this was saved.'], ['M-07', 'We could not confirm that this was saved.'],
    ['M-08', 'Not saved this time. You have been signed out.'], ['M-10', 'Not saved this time.'], ['M-11', 'Not saved this time.'], ['OPEN_FIRST', 'Not saved this time.'],
  ])('%s says so, and nothing about a kept text or a next step with it', (id, first) => {
    expect(rowResult({ id, text: 'Your text is kept in this browser.' }, false)).toBe(`${first} ${GONE}`);
    expect(rowResult({ id, text: 'Your text is kept in this browser.' }, true)).toBe('Your text is kept in this browser.');
  });
  it('a refusal that says nothing of the text keeps its sentence', () => {
    expect(rowResult({ id: 'M-12', text: 'Not saved. This project is archived.' }, false)).toBe(`Not saved. This project is archived. ${GONE}`);
  });
  it('a saved answer, and one whose line already says so, stay as they are', () => {
    expect(rowResult({ id: 'M-03', text: 'Saved.' }, false)).toBe('Saved.');
    expect(rowResult({ id: 'DOES_NOT_APPLY', text: `No. ${GONE}` }, false)).toBe(`No. ${GONE}`);
    expect(rowResult(undefined, false)).toBeNull();
  });
});
