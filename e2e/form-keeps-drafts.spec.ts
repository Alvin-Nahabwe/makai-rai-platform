import { expect, test, type Page } from '@playwright/test';
import { closeOpenedContexts } from './helpers/contexts';
import { failOnDialog } from './helpers/dialogs';
import { draftKeys, draftValues, openQuestion, openQuestionIn, saveViaApi, stagePath, waitForQuestionPage } from './helpers/session';
import { REASON_OPTIONAL } from '../lib/decision/copy';
import { DRAFTS_COPY } from '../lib/decision/drafts/copy';
import { DECISION_FORM_COPY } from '../lib/decision/form/copy';
import { DECISION_OUTCOME_COPY } from '../lib/decision/outcome/copy';
import { EVIDENCE_COPY } from '../lib/evidence/copy';
import { STAGE_LIST_COPY } from '../lib/question/list/copy';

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
  await expect(line(page)).toContainText(DECISION_FORM_COPY.draftGone);
  await expect(line(page)).not.toContainText(DECISION_FORM_COPY.unsaved);
  await expect(form(page)).not.toContainText('Your text is kept');
  await expect(summary).toContainText(DECISION_OUTCOME_COPY.outOfDateCopyFirst);
  await expect(reason(page)).toHaveValue('Typed in the first tab');
  // The deletion stands until the person types again.
  expect(await draftKeys(page)).toEqual([]);
  await reason(page).fill('Typed in the first tab, and again');
  await expect(line(page)).not.toContainText(DECISION_FORM_COPY.draftGone);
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
  // Really full: chunks until the browser refuses, down to one character.
  await page.evaluate(() => {
    let i = 0;
    for (let size = 1 << 20; size >= 1; size = Math.floor(size / 2)) {
      try { for (;;) { localStorage.setItem(`fill-${i}`, 'x'.repeat(size)); i += 1; } } catch { /* full for this size */ }
    }
  });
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
  await expect(list).toContainText(`Not saved. You have been signed out. ${STAGE_LIST_COPY.notKept}`);
  await expect(list).not.toContainText('kept in this browser');
  await other.close();
});
