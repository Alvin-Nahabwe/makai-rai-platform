import { expect, test, type Page } from '@playwright/test';
import { closeOpenedContexts } from './helpers/contexts';
import { failOnDialog } from './helpers/dialogs';
import { draftKeys, draftValues, fixtureOrgSlug, openQuestion, openQuestionIn, saveViaApi, seatOf, stagePath, waitForQuestionPage } from './helpers/session';
import { REASON_OPTIONAL } from '../lib/decision/copy';
import { DRAFTS_COPY } from '../lib/decision/drafts/copy';
import { DECISION_FORM_COPY } from '../lib/decision/form/copy';
import { DECISION_OUTCOME_COPY } from '../lib/decision/outcome/copy';
import { EVIDENCE_COPY } from '../lib/evidence/copy';
import { FINDINGS_COPY } from '../lib/findings/copy';
import { HOME_UNSAVED_COPY } from '../lib/home/unsaved/copy';
import { STAGE_LIST_COPY } from '../lib/question/list/copy';
import { UI_COPY } from '../lib/ui/copy';

/**
 * UX-26: what the answer form says about the copy of the text in this browser follows what the browser holds, and a reload
 * brings back everything that was typed: after a deletion in another tab, after a sign-out that was refused, in a browser
 * whose storage is full, and with a web address that was typed and not added.
 */
const Q = 'Q-PP-01';
const LINK = 'https://example.org/labelling-guide';
test.afterEach(closeOpenedContexts);
test.beforeEach(async ({ page }) => { failOnDialog(page); });

const form = (page: Page) => page.locator('[data-region="answer-form"]');
const line = (page: Page) => form(page).locator('.save-status');
const reason = (page: Page) => page.getByLabel(`${DECISION_FORM_COPY.fields.reason} ${REASON_OPTIONAL}`);
const save = (page: Page) => page.getByRole('button', { name: DECISION_FORM_COPY.save });
const address = (page: Page) => page.getByLabel(EVIDENCE_COPY.webAddress);
const linkName = (page: Page) => page.getByLabel(EVIDENCE_COPY.linkName);
async function typeReason(page: Page, text: string): Promise<void> {
  await page.getByRole('radio', { name: 'Done', exact: true }).check();
  await reason(page).fill(text);
  await expect(line(page)).toContainText(DECISION_FORM_COPY.unsaved);
}
async function reloaded(page: Page): Promise<void> {
  await page.reload();
  await waitForQuestionPage(page);
}
const stored = async (page: Page): Promise<string> => (await draftValues(page)).join();
const retry = (page: Page) => page.getByRole('button', { name: DECISION_FORM_COPY.retry, exact: true });
/** Every save fails as with a lost connection; gives the request ids that were sent. */
async function connectionLost(page: Page): Promise<string[]> {
  const ids: string[] = [];
  await page.route('**/decisions', (r) => { ids.push((r.request().postDataJSON() as { requestId: string }).requestId); return r.abort('failed'); });
  return ids;
}
async function saveUnanswered(page: Page): Promise<void> {
  await save(page).click();
  await expect(form(page).getByRole('alert')).toContainText(DECISION_OUTCOME_COPY.save.connection);
}
/** A promise to be opened later in the test. */
function gate(): { open: Promise<void>; release: () => void } {
  let release = (): void => {};
  const open = new Promise<void>((r) => { release = r; });
  return { open, release: () => release() };
}
/** Chooses a file whose upload does not end until `finish`, once the draft names it. */
async function slowUpload(page: Page): Promise<{ finish: () => Promise<void> }> {
  const upload = gate();
  await page.route('**/evidence', async (r) => { await upload.open; await r.continue(); });
  await page.locator('input[type="file"]').setInputFiles({ name: 'plan.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n') });
  await expect.poll(() => stored(page)).toContain('plan.pdf');
  return { finish: async () => {
    const done = page.waitForResponse('**/evidence');
    upload.release();
    expect((await done).status()).toBe(201);
  } };
}
/** Deletes the drafts on this page, by a sign-out that the network then refuses. */
async function deletedByRefusedSignOut(page: Page): Promise<void> {
  await page.route('**/api/auth/signout', (r) => r.abort('failed'));
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.getByRole('button', { name: DRAFTS_COPY.signOut.deleteAndSignOut }).click();
  await expect(form(page)).toContainText(DECISION_FORM_COPY.draftGone);
}
const deleteInAnotherTab = async (page: Page): Promise<void> => {
  const other = await page.context().newPage();
  await other.goto('/account');
  await other.locator('#drafts-on-this-device').getByRole('button', { name: DRAFTS_COPY.list.deleteAll }).click();
  await other.close();
};
/** Really full: chunks until the browser refuses, down to one character. */
async function fillStorage(page: Page): Promise<void> {
  await page.evaluate(() => {
    let i = 0;
    for (let size = 1 << 20; size >= 1; size = Math.floor(size / 2)) {
      try { for (;;) { localStorage.setItem(`fill-${i}`, 'x'.repeat(size)); i += 1; } } catch { /* full for this size */ }
    }
  });
}
/** The next save says that this page is of an earlier version of the questions, as after a release. */
async function outOfDateOnce(page: Page): Promise<void> {
  await page.route('**/decisions', (r) => r.continue({ postData: JSON.stringify({ ...r.request().postDataJSON(), contentSemver: '0.0.0-earlier' }) }), { times: 1 });
}

test('a draft deleted in another tab: the form stops saying that the text is kept, and keeps it again at the next edit', async ({ page, baseURL }) => {
  await openQuestion(page, 'assessor', Q, baseURL!);
  await typeReason(page, 'Typed in the first tab');
  // A refused save, whose summary says that the text is kept and that the page can be reloaded.
  await outOfDateOnce(page);
  await save(page).click();
  const summary = form(page).locator('[data-error-summary]');
  await expect(summary.locator('> p')).toHaveText('There is a problem with this decision. Your text is kept.');
  const other = await page.context().newPage();
  await other.goto('/account');
  await other.locator('#drafts-on-this-device').getByRole('button', { name: DRAFTS_COPY.list.deleteAll }).click();
  // This page takes no save, so the summary says to copy the text, and the line beside Save does not say to save it.
  await expect(summary).toContainText(DECISION_OUTCOME_COPY.outOfDateCopyFirst);
  await expect(line(page)).not.toContainText(DECISION_FORM_COPY.draftGone);
  await expect(line(page)).not.toContainText(DECISION_FORM_COPY.unsaved);
  await expect(form(page)).not.toContainText('Your text is kept');
  await expect(reason(page)).toHaveValue('Typed in the first tab');
  // The deletion stands until the person types again.
  expect(await draftKeys(page)).toEqual([]);
  await reason(page).fill('Typed in the first tab, and again');
  await expect(summary.locator('> p')).toHaveText('There is a problem with this decision. Your text is kept.');
  expect((await draftValues(page)).join()).toContain('and again');
  await other.close();
});

test('another tab typing in the same question: this tab stops saying that its own text is kept', async ({ page, baseURL }) => {
  await openQuestion(page, 'assessor', Q, baseURL!);
  await typeReason(page, 'From the first tab');
  const other = await page.context().newPage();
  await other.goto(page.url());
  await waitForQuestionPage(other);
  await expect(reason(other)).toHaveValue('From the first tab');
  await expect(line(page)).toContainText(DECISION_FORM_COPY.unsaved);   // opening the other tab took nothing away
  await reason(other).fill('From the second tab');
  await expect(line(page)).toContainText(DECISION_FORM_COPY.draftGone);
  await expect(line(other)).toContainText(DECISION_FORM_COPY.unsaved);
  await other.close();
});

test('"Delete them and sign out" when the sign-out is refused: the form and the list beside it stop saying that the answer is kept', async ({ page, baseURL }) => {
  await openQuestion(page, 'assessor', Q, baseURL!);
  await typeReason(page, 'Typed before the sign-out');
  await reloaded(page);   // the list reads the drafts when it opens
  const row = page.locator('.route-line').getByText(/changes kept in this browser until/);
  await expect(row).toHaveCount(1);
  await page.route('**/api/auth/signout', (r) => r.abort('failed'));
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.getByRole('button', { name: DRAFTS_COPY.signOut.deleteAndSignOut }).click();
  await expect(line(page)).toContainText(DECISION_FORM_COPY.draftGone);
  await expect(row).toHaveCount(0);
  await expect(reason(page)).toHaveValue('Typed before the sign-out');
});

test('a browser whose storage filled up: a kept answer comes back, and the form says when it can no longer keep it', async ({ page, baseURL }) => {
  await openQuestion(page, 'assessor', Q, baseURL!);
  await typeReason(page, 'Kept before the storage filled');
  await fillStorage(page);
  expect(await page.evaluate(() => { try { localStorage.setItem('makrai.draft.v1:probe', '1'); return 'kept'; } catch { return 'refused'; } })).toBe('refused');
  await reloaded(page);
  await expect(reason(page)).toHaveValue('Kept before the storage filled');
  await expect(line(page)).toContainText(DECISION_FORM_COPY.unsaved);
  await expect(line(page)).not.toContainText(DECISION_FORM_COPY.noStorage);
  // A longer answer does not fit any more.
  await reason(page).fill(`Kept before the storage filled${', and typed after it'.repeat(20)}`);
  await expect(line(page)).toContainText(DECISION_FORM_COPY.noStorage);
  await expect(line(page)).not.toContainText(DECISION_FORM_COPY.unsaved);
});

test('a full browser still warns before a sign-out deletes a kept answer', async ({ page, baseURL }) => {
  await openQuestion(page, 'assessor', Q, baseURL!);
  await typeReason(page, 'Kept');
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException('Full.', 'QuotaExceededError'); }; });
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByText(DRAFTS_COPY.signOut.warning(1))).toBeVisible();
  await page.getByRole('button', { name: DRAFTS_COPY.signOut.cancel }).click();
});

test('a web address typed and not added comes back after a reload, with its name and the answer, also from a page that is out of date', async ({ page, baseURL }) => {
  await openQuestion(page, 'assessor', Q, baseURL!);
  await typeReason(page, 'With a link to add');
  await outOfDateOnce(page);
  await save(page).click();
  const summary = form(page).locator('[data-error-summary] > p');
  await expect(summary).toHaveText('There is a problem with this decision. Your text is kept.');
  await page.getByRole('button', { name: EVIDENCE_COPY.addLinkToggle }).click();
  await address(page).fill(LINK);
  await linkName(page).fill('Labelling guide');
  // "Reload it" loses nothing now, so the summary may say that the text is kept.
  await expect(summary).toHaveText('There is a problem with this decision. Your text is kept.');
  await reloaded(page);
  await expect(reason(page)).toHaveValue('With a link to add');
  await expect(address(page)).toHaveValue(LINK);
  await expect(linkName(page)).toHaveValue('Labelling guide');
  // It is still not part of the answer: a save asks for it, and sends nothing.
  await save(page).click();
  await expect(form(page).locator('[data-error-summary]')).toContainText(EVIDENCE_COPY.link.typedNotAdded);
  await address(page).fill(''); await linkName(page).fill('');
  await expect.poll(async () => (await draftValues(page)).join()).not.toContain('labelling-guide');
  expect((await draftValues(page)).join()).toContain('With a link to add');
});

test('a web address as the only thing typed is kept too, asks no one to compare versions, and leaves nothing behind once it is cleared', async ({ page, baseURL }) => {
  const projectId = await openQuestion(page, 'assessor', Q, baseURL!);
  expect((await saveViaApi(baseURL!, 'admin', projectId, Q, { reason: 'Version one' })).status).toBe(201);
  await openQuestionIn(page, Q).catch(() => undefined);
  await page.goto(page.url().includes(projectId) ? page.url() : `${stagePath(projectId, 'pre-processing')}/questions/${Q}`);
  await waitForQuestionPage(page);
  expect(await draftKeys(page)).toEqual([]);   // opening the form writes nothing
  await page.getByRole('button', { name: EVIDENCE_COPY.addLinkToggle }).click();
  await address(page).fill(LINK);
  await expect(line(page)).toContainText(DECISION_FORM_COPY.unsaved);
  // Someone saves a newer answer meanwhile: the person changed nothing of the older one, so there is nothing to compare.
  expect((await saveViaApi(baseURL!, 'admin', projectId, Q, { reason: 'Version two', baseVersionNumber: 1 })).status).toBe(201);
  await reloaded(page);
  await expect(address(page)).toHaveValue(LINK);
  await expect(page.locator('[data-region="conflict"]')).toHaveCount(0);
  await expect(reason(page)).toHaveValue('Version two');
  await address(page).fill('');
  await expect.poll(() => draftKeys(page)).toEqual([]);
  await expect(line(page)).not.toContainText(DECISION_FORM_COPY.unsaved);
});

test('"Save all" with the drafts deleted in another tab while signed out: the row does not say that the text is kept', async ({ page, baseURL }) => {
  const projectId = await openQuestion(page, 'assessor', Q, baseURL!);
  await typeReason(page, 'Pressed and not saved');
  await page.route('**/decisions', (r) => r.abort('failed'));
  await save(page).click();
  await expect(form(page).getByRole('alert')).toContainText(DECISION_OUTCOME_COPY.save.connection);
  await page.unroute('**/decisions');
  await page.goto(stagePath(projectId, 'pre-processing'));
  await page.route('**/decisions', (r) => r.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ code: 'unauthenticated', error: 'Sign in.' }) }));
  await page.getByRole('button', { name: STAGE_LIST_COPY.saveAll(1) }).click();
  const list = page.locator('.route-line');
  await expect(list).toContainText(DECISION_OUTCOME_COPY.save.signedOut);
  const other = await page.context().newPage();
  await other.goto('/account');
  await other.locator('#drafts-on-this-device').getByRole('button', { name: DRAFTS_COPY.list.deleteAll }).click();
  await expect(list).toContainText(`Not saved this time. You have been signed out. ${STAGE_LIST_COPY.notKept}`);
  await expect(list).not.toContainText('kept in this browser');
  await other.close();
});

test('a web address typed here does not take the place of an answer that another tab keeps', async ({ page, baseURL }) => {
  await openQuestion(page, 'assessor', Q, baseURL!);
  const other = await page.context().newPage();
  await other.goto(page.url());
  await waitForQuestionPage(other);
  await typeReason(other, 'A long answer in the other tab');
  await other.close();
  await page.getByRole('button', { name: EVIDENCE_COPY.addLinkToggle }).click();
  await address(page).fill(LINK);
  await expect(line(page)).toContainText(DECISION_FORM_COPY.draftGone);
  expect(await stored(page)).toContain('A long answer in the other tab');
  await address(page).fill('');
  await expect(line(page)).not.toContainText(DECISION_FORM_COPY.draftGone);
  expect(await stored(page)).toContain('A long answer in the other tab');
});

test('only a web address typed, deleted in another tab and then cleared: nothing says that text is kept', async ({ page, baseURL }) => {
  await openQuestion(page, 'assessor', Q, baseURL!);
  await page.getByRole('button', { name: EVIDENCE_COPY.addLinkToggle }).click();
  await address(page).fill(LINK);
  await expect(line(page)).toContainText(DECISION_FORM_COPY.unsaved);
  await deleteInAnotherTab(page);
  await expect(line(page)).toContainText(DECISION_FORM_COPY.draftGone);
  await address(page).fill('');
  await expect(line(page)).not.toContainText(DECISION_FORM_COPY.draftGone);
  await expect(line(page)).not.toContainText(DECISION_FORM_COPY.unsaved);
  expect(await draftKeys(page)).toEqual([]);
});

test('an answer deleted while it waits for the connection is not sent, nor kept again, when the connection returns', async ({ page, baseURL }) => {
  await openQuestion(page, 'assessor', Q, baseURL!);
  await typeReason(page, 'Deleted before the connection came back');
  const sent = await connectionLost(page);
  await saveUnanswered(page);
  expect(sent).toHaveLength(1);
  await deletedByRefusedSignOut(page);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await page.waitForTimeout(500);   // nothing may happen: there is no event to wait for
  expect(sent).toHaveLength(1);
  expect(await draftKeys(page)).toEqual([]);
  // The person can still send it.
  await retry(page).click();
  await expect.poll(() => sent.length).toBe(2);
  expect(sent[1]).toBe(sent[0]);
});

test('drafts deleted while a save is out, which then gets no reply: nothing is sent when the connection returns', async ({ page, baseURL }) => {
  await openQuestion(page, 'assessor', Q, baseURL!);
  await typeReason(page, 'Deleted while the save was out');
  const reply = gate(); let sent = 0;
  await page.route('**/decisions', async (r) => { sent += 1; await reply.open; await r.abort('failed'); });
  await save(page).click();
  await expect.poll(() => sent).toBe(1);
  await deletedByRefusedSignOut(page);
  reply.release();
  await expect(form(page).getByRole('alert')).toContainText(DECISION_OUTCOME_COPY.save.connection);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await page.waitForTimeout(500);   // nothing may happen: there is no event to wait for
  expect(sent).toBe(1);
  expect(await draftKeys(page)).toEqual([]);
});

test('drafts deleted after a save got no reply: a web address typed and cleared does not let the answer be sent by itself', async ({ page, baseURL }) => {
  await openQuestion(page, 'assessor', Q, baseURL!);
  await typeReason(page, 'Deleted after the save was lost');
  let sent = 0;
  await page.route('**/decisions', (r) => { sent += 1; return r.abort('failed'); });
  await save(page).click();
  await expect(form(page).getByRole('alert')).toContainText(DECISION_OUTCOME_COPY.save.connection);
  await deleteInAnotherTab(page);
  await expect(line(page)).toContainText(DECISION_FORM_COPY.draftGone);
  await page.getByRole('button', { name: EVIDENCE_COPY.addLinkToggle }).click();
  await address(page).fill('h');
  await expect.poll(() => stored(page)).toContain('typedLink');
  await address(page).fill('');
  await expect.poll(() => stored(page)).not.toContain('typedLink');
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await page.waitForTimeout(500);   // nothing may happen: there is no event to wait for
  expect(sent).toBe(1);
});

test('drafts deleted while a pressed Save waits for a file: the answer is not sent when the file is in', async ({ page, baseURL }) => {
  await openQuestion(page, 'assessor', Q, baseURL!);
  await typeReason(page, 'Deleted while Save waited');
  const file = await slowUpload(page);
  let sent = 0;
  await page.route('**/decisions', (r) => { sent += 1; return r.continue(); });
  await save(page).click();
  await expect(form(page).locator('[data-upload-wait]')).toBeVisible();
  await deletedByRefusedSignOut(page);
  await expect(form(page).locator('[data-upload-wait]')).toHaveCount(0);
  await file.finish();
  await page.waitForTimeout(500);   // nothing may happen: there is no event to wait for
  expect(sent).toBe(0);
  expect(await draftKeys(page)).toEqual([]);
  await save(page).click();
  await expect.poll(() => sent).toBe(1);
});

test('drafts deleted while a save is out: the name typed for a link is not kept again after the save', async ({ page, baseURL }) => {
  await openQuestion(page, 'assessor', Q, baseURL!);
  await typeReason(page, 'Saved after the deletion');
  await page.getByRole('button', { name: EVIDENCE_COPY.addLinkToggle }).click();
  await linkName(page).fill('Private name');
  const reply = gate();
  await page.route('**/decisions', async (r) => { await reply.open; await r.continue(); });
  await save(page).click();
  await deletedByRefusedSignOut(page);
  reply.release();
  await expect(line(page).getByRole('status')).toContainText('Saved');
  await expect(linkName(page)).toHaveValue('Private name');
  expect(await draftKeys(page)).toEqual([]);
  await expect(line(page)).toContainText(DECISION_FORM_COPY.draftGone);
});

test('a file that finishes uploading after the drafts were deleted does not put the text back', async ({ page, baseURL }) => {
  await openQuestion(page, 'assessor', Q, baseURL!);
  await typeReason(page, 'Deleted while a file uploads');
  const file = await slowUpload(page);
  await deletedByRefusedSignOut(page);
  await file.finish();
  await expect(form(page).getByRole('button', { name: /Remove/ })).toHaveCount(1);
  expect(await draftKeys(page)).toEqual([]);
  await expect(line(page)).toContainText(DECISION_FORM_COPY.draftGone);
});

test('the connection returns while a web address waits in the box: the answer is not sent without it', async ({ page, baseURL }) => {
  await openQuestion(page, 'assessor', Q, baseURL!);
  await typeReason(page, 'Waits with a link');
  const sent = await connectionLost(page);
  await saveUnanswered(page);
  await page.getByRole('button', { name: EVIDENCE_COPY.addLinkToggle }).click();
  await address(page).fill(LINK);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await page.waitForTimeout(500);   // nothing may happen: there is no event to wait for
  expect(sent).toHaveLength(1);
  await expect(address(page)).toHaveValue(LINK);
  // While the box holds an address, the answer is not one that "Save all" may send; once it is empty, the press counts again.
  await address(page).fill('');
  await reloaded(page);
  await expect(retry(page)).toBeVisible();
  await retry(page).click();
  await expect.poll(() => sent.length).toBe(2);
  expect(sent[1]).toBe(sent[0]);
});

test('a pressed answer that the new questions changed is not one for "Save all" again after a web address was typed and cleared', async ({ page, baseURL }) => {
  await openQuestion(page, 'assessor', Q, baseURL!);
  await typeReason(page, 'Pressed under earlier questions');
  await connectionLost(page);
  await saveUnanswered(page);
  // As after a release: the draft names an earlier content version than the running one.
  await page.evaluate(() => {
    const k = Object.keys(localStorage).find((x) => x.startsWith('makrai.draft.v1:') && x.includes(':q:'))!;
    const d = JSON.parse(localStorage.getItem(k)!);
    localStorage.setItem(k, JSON.stringify({ ...d, value: { ...d.value, contentSemver: '0.0.0-earlier' } }));
  });
  await reloaded(page);
  await page.getByRole('button', { name: EVIDENCE_COPY.addLinkToggle }).click();
  await address(page).fill('h');
  await expect.poll(() => stored(page)).toContain('typedLink');
  await address(page).fill('');
  await expect.poll(() => stored(page)).not.toContain('typedLink');
  expect(JSON.parse((await draftValues(page))[0])).toMatchObject({ savePressedAt: null, value: { reason: 'Pressed under earlier questions' } });
});

test('a name typed for a link, with no address, is still there after the answer is saved', async ({ page, baseURL }) => {
  await openQuestion(page, 'assessor', Q, baseURL!);
  await typeReason(page, 'Saved beside a half-typed link');
  await page.getByRole('button', { name: EVIDENCE_COPY.addLinkToggle }).click();
  await linkName(page).fill('Labelling guide');
  const url = page.url();
  await save(page).click();
  await expect(line(page).getByRole('status')).toContainText('Saved');
  expect(page.url()).toBe(url);
  await expect(linkName(page)).toHaveValue('Labelling guide');
  await expect(line(page)).toContainText(DECISION_FORM_COPY.unsaved);
  await reloaded(page);
  await expect(linkName(page)).toHaveValue('Labelling guide');
  await expect(reason(page)).toHaveValue('Saved beside a half-typed link');
  await expect(page.locator('[data-region="conflict"]')).toHaveCount(0);
});

test('a save that waited for a link and got no reply is sent again under the same request after a reload', async ({ page, baseURL }) => {
  await openQuestion(page, 'assessor', Q, baseURL!);
  await typeReason(page, 'Saved with the link');
  await page.getByRole('button', { name: EVIDENCE_COPY.addLinkToggle }).click();
  await address(page).fill(LINK);
  let go = (): void => {};
  const held = new Promise<void>((r) => { go = r; });
  await page.route('**/evidence', async (r) => { await held; await r.continue(); });
  const sent = await connectionLost(page);
  await page.getByRole('button', { name: EVIDENCE_COPY.addLink, exact: true }).click();
  await save(page).click();
  await expect(form(page).locator('[data-upload-wait]')).toBeVisible();
  go();
  await expect(form(page).getByRole('alert')).toContainText(DECISION_OUTCOME_COPY.save.connection);
  await reloaded(page);
  await retry(page).click();
  await expect.poll(() => sent.length).toBe(2);
  expect(sent[1]).toBe(sent[0]);
});

test('an answer typed in an earlier build over a kept web address comes back with it', async ({ page, baseURL }) => {
  await openQuestion(page, 'assessor', Q, baseURL!);
  await page.getByRole('button', { name: EVIDENCE_COPY.addLinkToggle }).click();
  await address(page).fill(LINK);
  await expect(line(page)).toContainText(DECISION_FORM_COPY.unsaved);
  // An earlier build writes the record's five fields anew and spreads the value it read.
  await page.evaluate(() => {
    const k = Object.keys(localStorage).find((x) => x.startsWith('makrai.draft.v1:') && x.includes(':q:'))!;
    const { baseVersionNumber, value, savedAt, savePressedAt, retry: id } = JSON.parse(localStorage.getItem(k)!);
    localStorage.setItem(k, JSON.stringify({ baseVersionNumber, value: { ...value, status: 'done', reason: 'Typed in the earlier build' }, savedAt, savePressedAt, retry: id }));
  });
  await reloaded(page);
  await expect(reason(page)).toHaveValue('Typed in the earlier build');
  await expect(address(page)).toHaveValue(LINK);
  await address(page).fill('');
  expect(await stored(page)).toContain('Typed in the earlier build');
});

test('out of date in a browser that keeps nothing: the form says to copy the text, and does not also say to save it', async ({ page, baseURL }) => {
  await openQuestion(page, 'assessor', Q, baseURL!);
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException('Full.', 'QuotaExceededError'); }; });
  await page.getByRole('radio', { name: 'Done', exact: true }).check();
  await reason(page).fill('Nowhere but here');
  await expect(line(page)).toContainText(DECISION_FORM_COPY.noStorage);
  await outOfDateOnce(page);
  await save(page).click();
  await expect(form(page).locator('[data-error-summary]')).toContainText(DECISION_OUTCOME_COPY.outOfDateCopyFirst);
  await expect(line(page)).not.toContainText(DECISION_FORM_COPY.noStorage);
});

test('the list of kept answers on the account page and the line on Home follow a deletion in another tab', async ({ page, baseURL }) => {
  await openQuestion(page, 'assessor', Q, baseURL!);
  await typeReason(page, 'Counted, then deleted');
  const home = await page.context().newPage();
  await home.goto('/');
  await expect(home.locator('.home-unsaved')).toHaveText(HOME_UNSAVED_COPY.unsaved(1));
  const account = await page.context().newPage();
  await account.goto('/account');
  const list = account.locator('#drafts-on-this-device');
  await expect(list.getByRole('listitem')).toHaveCount(1);
  await deleteInAnotherTab(page);
  await expect(list.getByRole('listitem')).toHaveCount(0);
  await expect(home.locator('.home-unsaved')).toHaveCount(0);
  await Promise.all([home.close(), account.close()]);
});

test('the mitigation form: a full browser gives back what it kept, and a deletion in another tab is said', async ({ page, baseURL }) => {
  const projectId = await openQuestion(page, 'assessor', Q, baseURL!);
  const base = `/orgs/${fixtureOrgSlug()}/projects/${projectId}/findings`;
  const raised = await page.request.post(`/api/v1${base}`, { data: {
    requestId: crypto.randomUUID(), stage: 'pre-processing', title: 'Labels disagree', description: 'Two annotators label the same record differently.',
    riskArea: null, questionId: null, decisionVersionId: null,
  } });
  expect(raised.status()).toBe(201);
  await page.goto(`${base}/${((await raised.json()) as { id: string }).id}`);
  const MF = FINDINGS_COPY.mitigationForm;
  await page.getByRole('button', { name: FINDINGS_COPY.finding.addMitigation }).click();
  const mitigation = page.locator('form.finding-form', { has: page.getByRole('heading', { name: MF.addHeading }) });
  await mitigation.getByLabel(MF.what).fill('Relabel the disputed records.');
  await expect(mitigation).toContainText(MF.unsaved(false));
  await fillStorage(page);
  await page.reload();
  await expect(mitigation.getByLabel(MF.what)).toHaveValue('Relabel the disputed records.');
  await deleteInAnotherTab(page);
  await expect(mitigation).toContainText(DECISION_FORM_COPY.draftGone);
  await expect(mitigation).not.toContainText(MF.unsaved(false));
  await expect(mitigation.getByLabel(MF.what)).toHaveValue('Relabel the disputed records.');
  // A failure's line does not go on saying that the text is kept.
  await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('fill-')) localStorage.removeItem(k); });
  await mitigation.getByLabel(MF.assignedLabel).selectOption({ index: 1 });
  await mitigation.getByLabel(UI_COPY.date.day).fill('15'); await mitigation.getByLabel(UI_COPY.date.month).fill('3'); await mitigation.getByLabel(UI_COPY.date.year).fill('2027');
  await page.route('**/mitigations', (r) => r.abort('failed'));
  await mitigation.getByRole('button', { name: MF.save }).click();
  await expect(mitigation.getByRole('alert')).toContainText(FINDINGS_COPY.failures.keptInBrowser);
  await deleteInAnotherTab(page);
  await expect(mitigation).toContainText(DECISION_FORM_COPY.draftGone);
  await expect(mitigation.getByRole('alert')).toContainText(FINDINGS_COPY.failures.keptInForm);
  await expect(mitigation).not.toContainText(FINDINGS_COPY.failures.keptInBrowser);
  // An upload that ends does not write the text back; the next edit does.
  await mitigation.getByLabel(MF.what).fill('Relabel the disputed records first.');
  await mitigation.getByRole('radio', { name: 'Done', exact: true }).check();
  const file = await slowUpload(page);
  await deleteInAnotherTab(page);
  await expect(mitigation).toContainText(DECISION_FORM_COPY.draftGone);
  await file.finish();
  await expect(mitigation.getByRole('button', { name: /Remove/ })).toHaveCount(1);
  expect(await draftKeys(page)).toEqual([]);
  await mitigation.getByLabel(MF.what).fill('Relabel them all.');
  await expect.poll(() => stored(page)).toContain('Relabel them all.');
  await expect(mitigation).not.toContainText(DECISION_FORM_COPY.draftGone);
});

/** A finding with one mitigation, saved through the API; `next` saves that one's next version and `add` a second one the same way. */
async function savedMitigation(page: Page, baseURL: string): Promise<{ href: string; next: (change: object) => Promise<void>; add: (change: object) => Promise<void> }> {
  const projectId = await openQuestion(page, 'assessor', Q, baseURL);
  const base = `/orgs/${fixtureOrgSlug()}/projects/${projectId}/findings`;
  const raised = await page.request.post(`/api/v1${base}`, { data: {
    requestId: crypto.randomUUID(), stage: 'pre-processing', title: 'Labels disagree', description: 'Two annotators label the same record differently.',
    riskArea: null, questionId: null, decisionVersionId: null,
  } });
  const findingId = ((await raised.json()) as { id: string }).id;
  const version = { what: 'Relabel.', ownerUserId: seatOf('assessor').userId, dueDate: '2027-03-15', status: 'planned', followsControl: null, closureNote: null, cancelReason: null, evidenceIds: [] };
  const first = await page.request.post(`/api/v1${base}/${findingId}/mitigations`, { data: { ...version, requestId: crypto.randomUUID() } });
  expect(first.status(), await first.text()).toBe(201);
  const { mitigationId } = (await first.json()) as { mitigationId: string };
  const api = `/api/v1${base}/${findingId}/mitigations`;
  const send = async (url: string, data: object): Promise<void> => {
    const res = await page.request.post(url, { data: { ...version, ...data, requestId: crypto.randomUUID() } });
    expect(res.status(), await res.text()).toBe(201);
  };
  return {
    href: `${base}/${findingId}`, add: (change) => send(api, change),
    next: (change) => send(`${api}/${mitigationId}`, { baseVersionNumber: 1, changeNote: null, ...change }),
  };
}

test('the mitigation form when a newer version meets a deleted draft: the comparison says that the text is not kept, and "Discard my version" takes the line away', async ({ page, baseURL }) => {
  const saved = await savedMitigation(page, baseURL!);
  await page.goto(saved.href);
  const MF = FINDINGS_COPY.mitigationForm;
  await page.getByRole('button', { name: FINDINGS_COPY.finding.updateMitigation }).click();
  await page.locator('form.finding-form').getByLabel(MF.what).fill('Relabel in two rounds.');
  await expect.poll(() => stored(page)).toContain('two rounds');
  await saved.next({ what: 'Relabel by hand.' });
  await page.reload();
  const discard = page.getByRole('button', { name: MF.discardMine });
  await expect(discard).toBeVisible();
  await deleteInAnotherTab(page);
  await expect(page.locator('main')).toContainText(DECISION_FORM_COPY.draftGone);
  await discard.click();
  await expect(page.getByLabel(MF.what)).toHaveValue('Relabel by hand.');
  await expect(page.locator('main')).not.toContainText(DECISION_FORM_COPY.draftGone);
});

test('the mitigation form keeps a link that was added, shows it after a reload, and saves it with one added later', async ({ page, baseURL }) => {
  // The first mitigation is still planned, so the finding stays open and the done one can be updated.
  const saved = await savedMitigation(page, baseURL!);
  await saved.add({ what: 'Check a sample.', status: 'done', closureNote: 'Checked by two people.' });
  await page.goto(saved.href);
  const MF = FINDINGS_COPY.mitigationForm;
  const update = page.locator('li', { hasText: 'Checked by two people.' }).getByRole('button', { name: FINDINGS_COPY.finding.updateMitigation });
  const mitigation = page.locator('form.finding-form', { has: page.getByLabel(MF.what) });
  const addLink = async (url: string): Promise<void> => {
    await mitigation.getByRole('button', { name: EVIDENCE_COPY.addLinkToggle }).click();
    await mitigation.getByLabel(EVIDENCE_COPY.webAddress).fill(url);
    await mitigation.getByRole('button', { name: EVIDENCE_COPY.addLink, exact: true }).click();
    await expect(mitigation.getByRole('link', { name: url })).toBeVisible();
  };
  await update.click();
  // With nothing changed no draft is written, so a lost reply does not say that the text is kept in the browser.
  await page.route('**/mitigations/*', (r) => r.abort('failed'), { times: 1 });
  await mitigation.getByRole('button', { name: MF.save }).click();
  await expect(mitigation.getByRole('alert')).toContainText(FINDINGS_COPY.failures.keptInForm);
  expect(await draftKeys(page)).toEqual([]);
  await page.reload();
  await update.click();
  // The link is the only change.
  await addLink('https://example.org/first');
  await expect(mitigation).toContainText(MF.unsaved(false));
  await page.reload();
  await expect(mitigation.getByRole('link', { name: 'https://example.org/first' })).toBeVisible();
  await addLink('https://example.org/second');
  const sent = page.waitForRequest((r) => r.method() === 'POST' && r.url().includes('/mitigations/'));
  await mitigation.getByRole('button', { name: MF.save }).click();
  expect(((await sent).postDataJSON() as { evidenceIds: string[] }).evidenceIds).toHaveLength(2);
});

test('the mitigation form in a browser that filled up: a failed save does not say that the text is kept', async ({ page, baseURL }) => {
  const saved = await savedMitigation(page, baseURL!);
  await page.goto(saved.href);
  const MF = FINDINGS_COPY.mitigationForm;
  await page.getByRole('button', { name: FINDINGS_COPY.finding.updateMitigation }).click();
  const mitigation = page.locator('form.finding-form', { has: page.getByLabel(MF.what) });
  await mitigation.getByLabel(MF.what).fill('Relabel in two rounds.');
  await expect(mitigation).toContainText(MF.unsaved(false));
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException('Full.', 'QuotaExceededError'); }; });
  await page.route('**/mitigations/*', (r) => r.abort('failed'));
  await mitigation.getByRole('button', { name: MF.save }).click();
  await expect(mitigation).toContainText(MF.cannotKeep);
  await expect(mitigation.getByRole('alert')).toContainText(FINDINGS_COPY.failures.keptInForm);
  await expect(mitigation).not.toContainText(FINDINGS_COPY.failures.keptInBrowser);
});
