import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { failOnDialog } from './helpers/dialogs';
import { discardMyVersion, draftKeys, draftValues, fillValid, fixtureOrgId, openQuestion, openQuestionIn, questionPath, saveViaApi, seatOf, signInAs, waitForQuestionPage } from './helpers/session';
import { DECISION_FORM_COPY } from '../lib/decision/form/copy';
import { REASON_OPTIONAL } from '../lib/decision/copy';
import { DECISION_OUTCOME_COPY } from '../lib/decision/outcome/copy';
import { DRAFTS_COPY } from '../lib/decision/drafts/copy';
import { EVIDENCE_COPY } from '../lib/evidence/copy';
import { closeOpenedContexts } from './helpers/contexts';
import { RUNNING_SEMVER } from './helpers/runningContent';

// Every context a test opened is closed after it (helpers/contexts.ts says why).
test.afterEach(closeOpenedContexts);

/**
 * Drafts across accounts and sign-out (UX-26, NFR-PRIV-06, M-41; preventive obligations B2 and B4). Q is a fixture id.
 *
 * The removal of other accounts' drafts at sign-in is ACC-b's call of `purgeOtherAccounts` (contract K0b rows). Until a
 * page or component under app/ or components/ calls it, the case that checks it is skipped with that reason; it runs by
 * itself once the call exists. S-21 is ACC-b's page: its case runs once `app/(authenticated)/account/page.tsx` exists.
 */
const Q = 'Q-PP-01';
const PURGE_AT_SIGN_IN = spawnSync('git', ['grep', '-l', '-E', '\\.purgeOtherAccounts\\(', '--', 'app', 'components']).stdout.toString().trim() !== '';
const S21_EXISTS = existsSync('app/(authenticated)/account/page.tsx');

/** The session ends without the sign-out control, as an idle expiry does: no client code runs, so drafts stay (R-53). */
async function signOutViaMenuKeepingDrafts(ctx: BrowserContext): Promise<void> {
  await ctx.clearCookies();
}

/** The label of Partly in the version of the questions that the next function brings: on the page once that version is. */
const LATER_PARTLY = 'Partly, as asked later';

/** From here on the page's refresh of its data brings another version of the questions, whose good practice is not the one of this version. */
async function refreshBringsOtherQuestions(page: Page, projectId: string): Promise<void> {
  await page.route((u) => u.pathname === questionPath(projectId, Q), async (r) => {
    const h = r.request().headers();
    if (h.rsc !== '1' || h['next-router-prefetch'] !== undefined) { await r.fallback(); return; }
    const response = await r.fetch();
    const body = (await response.text()).replaceAll(`"contentSemver":"${RUNNING_SEMVER}"`, '"contentSemver":"9.9.9"').replaceAll('"expectedPractice":', `"practiceSameAs":[],"answerLabels":{"partly":"${LATER_PARTLY}"},"expectedPractice":`);
    await r.fulfill({ response, body });
  });
}

test.beforeEach(async ({ page }) => { failOnDialog(page); });

test('UX-26 NFR-PRIV-06 B2: a second account on the same browser, on the same question, never reads the first account\'s draft', async ({ browser }) => {
  const ctx = await browser.newContext(); const page = await ctx.newPage();
  failOnDialog(page);
  await signInAs(page, 'assessor');
  const projectId = await openQuestionIn(page, Q);
  // The reason box appears once an answer is chosen (owner, 27 Nov 2026, "Show the box after a choice").
  await page.getByRole('radio', { name: 'Done', exact: true }).check();
  await page.getByLabel(`${DECISION_FORM_COPY.fields.reason} ${REASON_OPTIONAL}`).fill('Assessor draft');
  const assessorKey = `makrai.draft.v1:${seatOf('assessor').userId}:${fixtureOrgId()}:${projectId}:q:${Q}`;
  const stored = await page.evaluate((k) => localStorage.getItem(k), assessorKey);
  expect(stored).not.toBeNull();
  await signOutViaMenuKeepingDrafts(ctx);
  await signInAs(page, 'admin');
  // ACC-b's sign-in purge removes it (the next case); it is put back, so only the key can keep it out of the admin's form.
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [assessorKey, stored!] as const);
  await page.goto(questionPath(projectId, Q));
  await waitForQuestionPage(page);
  // Nothing of the assessor's draft reached the admin's form: no answer chosen and no restored text, so no reason box at all.
  await expect(page.locator('input[name="status"]:checked')).toHaveCount(0);
  await expect(page.getByLabel(`${DECISION_FORM_COPY.fields.reason} ${REASON_OPTIONAL}`)).toHaveCount(0);
  expect(await draftKeys(page, seatOf('assessor').userId)).toEqual([assessorKey]);   // still there, never read
  expect(await draftKeys(page, seatOf('admin').userId)).toEqual([]);
  await ctx.close();
});

test('UX-26 NFR-PRIV-06: sign-in removes the first account\'s draft keys', async ({ browser }) => {
  test.skip(!PURGE_AT_SIGN_IN, 'ACC-b purgeOtherAccounts at sign-in: no page or component calls it yet (merges_after: ACC-b)');
  const ctx = await browser.newContext(); const page = await ctx.newPage();
  await signInAs(page, 'assessor');
  await openQuestionIn(page, Q);
  await page.getByRole('radio', { name: 'Done', exact: true }).check();   // the reason box appears once an answer is chosen
  await page.getByLabel(`${DECISION_FORM_COPY.fields.reason} ${REASON_OPTIONAL}`).fill('Assessor draft');
  await signOutViaMenuKeepingDrafts(ctx);
  await signInAs(page, 'admin');
  expect(await draftKeys(page, seatOf('assessor').userId)).toEqual([]);
  await ctx.close();
});

test('UX-26 M-41 B4: signing out with a draft warns, and Delete them and sign out leaves no draft key', async ({ page, baseURL }) => {
  await openQuestion(page, 'assessor', Q, baseURL!);
  await page.getByRole('radio', { name: 'Done', exact: true }).check();   // the reason box appears once an answer is chosen
  await page.getByLabel(`${DECISION_FORM_COPY.fields.reason} ${REASON_OPTIONAL}`).fill('x');
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByText(DRAFTS_COPY.signOut.warning(1))).toBeVisible();
  await expect(page.getByRole('alertdialog')).toBeFocused();
  await expect(page.getByRole('link', { name: 'Go to them' })).toHaveAttribute('href', '/account#drafts-on-this-device');
  await page.getByRole('button', { name: 'Delete them and sign out' }).click();
  await expect(page).toHaveURL(/\/login/);
  expect(await draftKeys(page)).toEqual([]);
});

test('M-41: with no draft, Sign out signs out at once', async ({ page, baseURL }) => {
  await openQuestion(page, 'viewer', Q, baseURL!);
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login/);
});

test('NFR-PRIV-06 B4: a draft older than 7 days is gone after reload', async ({ page, baseURL }) => {
  await page.clock.install();
  await openQuestion(page, 'assessor', Q, baseURL!);
  await page.getByRole('radio', { name: 'Done', exact: true }).check();   // the reason box appears once an answer is chosen
  await page.getByLabel(`${DECISION_FORM_COPY.fields.reason} ${REASON_OPTIONAL}`).fill('old');
  expect(await draftKeys(page)).toHaveLength(1);
  await page.clock.fastForward(8 * 24 * 60 * 60 * 1000);   // 8 days
  await page.reload();
  await expect(page.locator('#question-heading')).toBeVisible();
  await page.waitForFunction(() => document.querySelector('[data-region="answer-form"] form')?.getAttribute('data-ready') === 'true');
  expect(await draftKeys(page)).toEqual([]);
  // Nothing restored: no answer chosen and no text, so no reason box (it appears once an answer is chosen or text is restored).
  await expect(page.getByLabel(`${DECISION_FORM_COPY.fields.reason} ${REASON_OPTIONAL}`)).toHaveCount(0);
});

test('UX-26: S-21 shows Drafts on this device: 1 and Delete removes it', async ({ page, baseURL }) => {
  test.skip(!S21_EXISTS, 'ACC-b S-21: app/(authenticated)/account/page.tsx does not exist yet (merges_after: ACC-b)');
  await openQuestion(page, 'assessor', Q, baseURL!);
  await page.getByRole('radio', { name: 'Done', exact: true }).check();   // the reason box appears once an answer is chosen
  await page.getByLabel(`${DECISION_FORM_COPY.fields.reason} ${REASON_OPTIONAL}`).fill('kept');
  await page.goto('/account');
  await expect(page.locator('#drafts-on-this-device').getByRole('status')).toHaveText(DRAFTS_COPY.list.count(1));
  await page.locator('#drafts-on-this-device').getByRole('button', { name: DRAFTS_COPY.list.deleteAll }).click();
  await expect(page.locator('#drafts-on-this-device').getByRole('status')).toHaveText(DRAFTS_COPY.list.count(0));
  expect(await draftKeys(page)).toEqual([]);
});

test('a draft typed for an earlier version of the questions opens as an answer to today\'s: the option that is gone is named, and the save goes through', async ({ page, baseURL }) => {
  await openQuestion(page, 'admin', 'Q-PP-16', baseURL!);
  await page.getByRole('checkbox', { name: 'Outlier detection' }).check();
  await page.getByRole('radio', { name: 'Done', exact: true }).check();
  await page.getByLabel(`${DECISION_FORM_COPY.fields.reason} ${REASON_OPTIONAL}`).fill('Typed before the questions changed');
  await expect.poll(async () => (await draftValues(page)).join()).toContain('Typed before the questions changed');
  expect(JSON.parse((await draftValues(page))[0]).value.contentSemver).toBe(RUNNING_SEMVER);
  // As a page of an earlier version kept it: that version's number, and an option the question no longer has.
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => k.startsWith('makrai.draft.v1:') && k !== 'makrai.draft.v1:probe')!;
    const d = JSON.parse(localStorage.getItem(key)!);
    d.value.contentSemver = '0.0.0-earlier';
    d.value.optionsInPlace.push('An option of long ago');
    localStorage.setItem(key, JSON.stringify(d));
  });
  await page.reload();
  await waitForQuestionPage(page);
  const line = page.locator('[data-changed-under]');
  await expect(line).toContainText(DECISION_FORM_COPY.lostTicks(['An option of long ago']));
  await expect(page.getByRole('checkbox', { name: 'Outlier detection' })).toBeChecked();
  await expect(page.getByLabel(`${DECISION_FORM_COPY.fields.reason} ${REASON_OPTIONAL}`)).toHaveValue('Typed before the questions changed');
  // One more edit makes it a draft of today's version; what was lost is still said when the page is opened again.
  await page.getByLabel(`${DECISION_FORM_COPY.fields.reason} ${REASON_OPTIONAL}`).fill('Typed before the questions changed, and after');
  await expect.poll(async () => (await draftValues(page)).join()).toContain('and after');
  await page.reload();
  await waitForQuestionPage(page);
  await expect(line).toContainText(DECISION_FORM_COPY.lostTicks(['An option of long ago']));
  const reply = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().endsWith('/decisions'));
  await page.getByRole('button', { name: 'Save decision' }).click();
  const res = await reply;
  expect(res.status()).toBe(201);
  expect(res.request().postDataJSON()).toMatchObject({ contentSemver: RUNNING_SEMVER, optionsInPlace: ['Outlier detection'] });
  await expect(line).toHaveCount(0);
});

test('questions that change under an open answer: the form says so in the conflict view, above the fields and after a reload, until the save', async ({ page, baseURL }) => {
  const projectId = await openQuestion(page, 'admin', Q, baseURL!);
  const reason = page.getByLabel(`${DECISION_FORM_COPY.fields.reason} ${REASON_OPTIONAL}`);
  // The region the caution is put in stands empty from the start, so a screen reader hears the caution when it comes.
  const announced = page.locator('[role="status"][data-caution-status]');
  await expect(announced).toBeEmpty();
  await fillValid(page, { reason: 'Typed for the earlier question' });
  await refreshBringsOtherQuestions(page, projectId);
  expect((await saveViaApi(baseURL!, 'owner', projectId, Q, { reason: 'Owner saved first' })).status).toBe(201);
  await page.getByRole('button', { name: DECISION_FORM_COPY.save }).click();
  const line = page.locator('[data-changed-under]');
  const conflict = page.locator('[data-region="conflict"]');
  await expect(conflict.locator('[data-changed-under]')).toHaveText(DECISION_FORM_COPY.outdatedVersion, { timeout: 15_000 });
  await expect(line).toHaveCount(1);
  await conflict.getByRole('button', { name: DECISION_FORM_COPY.conflict.editMine }).click();
  await expect(announced).toHaveText(DECISION_FORM_COPY.outdated);
  await expect(line).toHaveCount(1);
  await expect(reason).toHaveValue('Typed for the earlier question');
  await reason.fill('Typed for the earlier question, and once more');
  await expect.poll(async () => (await draftValues(page)).join()).toContain('and once more');
  await page.reload();
  await waitForQuestionPage(page);
  await expect(reason).toHaveValue('Typed for the earlier question, and once more');
  await expect(line).toHaveText(DECISION_FORM_COPY.outdated);
  // It is the draft that says so: the draft of the page before the reload holds what changed.
  expect(JSON.parse((await draftValues(page))[0]).value.sinceTyped).toEqual({ outdated: true, lost: [] });
  // Over someone else's decision the date opens empty.
  await fillValid(page, { reason: 'Typed for the earlier question, and once more' });
  const reply = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().endsWith('/decisions'));
  await page.getByRole('button', { name: DECISION_FORM_COPY.save }).click();
  expect((await reply).status()).toBe(201);
  await expect(line).toHaveCount(0);
});

test('an answer nobody has changed is not called out of date when the questions change under the open form', async ({ page, baseURL }) => {
  const projectId = await openQuestion(page, 'admin', Q, baseURL!);
  const reason = page.getByLabel(`${DECISION_FORM_COPY.fields.reason} ${REASON_OPTIONAL}`);
  await fillValid(page, { reason: 'Mine, to be discarded' });
  await expect.poll(async () => (await draftValues(page)).join()).toContain('Mine, to be discarded');
  expect((await saveViaApi(baseURL!, 'owner', projectId, Q, { reason: 'Owner saved first' })).status).toBe(201);
  await page.reload();
  await waitForQuestionPage(page);
  // Discarding opens the saved answer in the form and refreshes the page.
  await refreshBringsOtherQuestions(page, projectId);
  await discardMyVersion(page);
  await expect(page.getByRole('radio', { name: LATER_PARTLY })).toBeVisible({ timeout: 15_000 });
  await expect(reason).toHaveValue('Owner saved first');
  await reason.fill('Owner saved first, and more');
  await expect.poll(async () => JSON.parse((await draftValues(page))[0] ?? '{}').value?.contentSemver).toBe('9.9.9');
  expect(JSON.parse((await draftValues(page))[0]).value).not.toHaveProperty('sinceTyped');
  await expect(page.locator('[data-changed-under]')).toHaveCount(0);
});

test('in a browser that keeps no draft, a page that is out of date says to copy the text before the reload', async ({ page, baseURL }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('Storage is blocked.', 'SecurityError'); } });
  });
  await openQuestion(page, 'admin', Q, baseURL!);
  await page.getByRole('radio', { name: 'Done', exact: true }).check();
  await page.route('**/decisions', (r) => r.continue({ postData: JSON.stringify({ ...r.request().postDataJSON(), contentSemver: '0.0.0-earlier' }) }), { times: 1 });
  await page.getByRole('button', { name: DECISION_FORM_COPY.save }).click();
  await expect(page.locator('[data-region="answer-form"]').getByText(DECISION_OUTCOME_COPY.outOfDateCopyFirst)).toBeVisible();
  await expect(page.locator('[data-error-summary] > p')).toHaveText('There is a problem with this decision.');
});

test('a browser that stops keeping the draft at the save: a page that is out of date says to copy the text first', async ({ page, baseURL }) => {
  await openQuestion(page, 'admin', Q, baseURL!);
  await page.getByRole('radio', { name: 'Done', exact: true }).check();
  await page.getByLabel(`${DECISION_FORM_COPY.fields.reason} ${REASON_OPTIONAL}`).fill('Kept until the storage filled');
  await expect.poll(async () => (await draftValues(page)).join()).toContain('Kept until the storage filled');
  await page.route('**/decisions', async (r) => {
    // Full from here on: the request is out, and its answer finds a browser that keeps nothing more.
    await page.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException('Full.', 'QuotaExceededError'); }; });
    await r.continue({ postData: JSON.stringify({ ...r.request().postDataJSON(), contentSemver: '0.0.0-earlier' }) });
  }, { times: 1 });
  await page.getByRole('button', { name: DECISION_FORM_COPY.save }).click();
  await expect(page.locator('[data-region="answer-form"]').getByText(DECISION_OUTCOME_COPY.outOfDateCopyFirst)).toBeVisible();
  await expect(page.locator('[data-error-summary] > p')).toHaveText('There is a problem with this decision.');
});

test('a page that is out of date, in a browser that stops keeping the text after the refusal: the summary then says to copy it first', async ({ page, baseURL }) => {
  await openQuestion(page, 'admin', Q, baseURL!);
  const form = page.locator('[data-region="answer-form"]');
  const reason = page.getByLabel(`${DECISION_FORM_COPY.fields.reason} ${REASON_OPTIONAL}`);
  await page.getByRole('radio', { name: 'Done', exact: true }).check();
  await reason.fill('Kept at the refusal');
  await page.route('**/decisions', (r) => r.continue({ postData: JSON.stringify({ ...r.request().postDataJSON(), contentSemver: '0.0.0-earlier' }) }), { times: 1 });
  await page.getByRole('button', { name: DECISION_FORM_COPY.save }).click();
  await expect(form.locator('[data-error-summary] > p')).toHaveText('There is a problem with this decision. Your text is kept.');
  await expect(form.getByText(DECISION_OUTCOME_COPY.outOfDateCopyFirst)).toHaveCount(0);
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException('Full.', 'QuotaExceededError'); }; });
  await reason.fill('Kept at the refusal, and typed after it');
  await expect(form.getByText(DECISION_OUTCOME_COPY.outOfDateCopyFirst)).toBeVisible();
  await expect(form.locator('[data-error-summary] > p')).toHaveText('There is a problem with this decision.');
});

test('in a browser that keeps no draft, the summary of a problem the form finds does not say the text is kept', async ({ page, baseURL }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('Storage is blocked.', 'SecurityError'); } });
  });
  await openQuestion(page, 'admin', Q, baseURL!);
  await page.getByRole('button', { name: DECISION_FORM_COPY.save }).click();
  await expect(page.locator('[data-error-summary] > p')).toHaveText(/^There (is a problem|are \d+ problems) with this decision\.$/);
});

test('the summary says the text is kept only when this browser holds it, what is typed in the link boxes included', async ({ page, baseURL }) => {
  await openQuestion(page, 'admin', Q, baseURL!);
  const line = page.locator('[data-error-summary] > p');
  const save = page.getByRole('button', { name: DECISION_FORM_COPY.save });
  // Nothing typed: nothing to keep.
  await save.click();
  await expect(line).toHaveText(/^There (is a problem|are \d+ problems) with this decision\.$/);
  // An address that was typed and not added is in the draft too.
  await page.getByRole('radio', { name: 'Done', exact: true }).check();
  await page.getByRole('button', { name: EVIDENCE_COPY.addLinkToggle }).click();
  await page.getByLabel(EVIDENCE_COPY.webAddress).fill('https://example.org/typed-not-added');
  await save.click();
  await expect(page.locator('[data-error-summary]')).toContainText(EVIDENCE_COPY.link.typedNotAdded);
  await expect(line).toHaveText('There is a problem with this decision. Your text is kept.');
  expect((await draftValues(page)).join()).toContain('typed-not-added');
  // The answer is kept, and the form finds a problem in it.
  await page.getByLabel(EVIDENCE_COPY.webAddress).fill('');
  await page.getByLabel(`${DECISION_FORM_COPY.fields.reason} ${REASON_OPTIONAL}`).fill('a'.repeat(4001));
  await save.click();
  await expect(line).toHaveText('There is a problem with this decision. Your text is kept.');
  // It holds after the refusal too, for a label alone as for an address, and a cleared box leaves nothing in the draft.
  for (const [box, text] of [[EVIDENCE_COPY.linkName, 'A label'], [EVIDENCE_COPY.webAddress, 'https://example.org/typed-after']]) {
    await page.getByLabel(box).fill(text);
    await expect.poll(async () => (await draftValues(page)).join()).toContain(text);
    await expect(line).toHaveText('There is a problem with this decision. Your text is kept.');
    await page.getByLabel(box).fill('');
    await expect.poll(async () => (await draftValues(page)).join()).not.toContain(text);
    await expect(line).toHaveText('There is a problem with this decision. Your text is kept.');
  }
});

test('text typed while an answer is being saved is kept, and no longer asks to check the answer just saved', async ({ page, baseURL }) => {
  await openQuestion(page, 'admin', 'Q-PP-16', baseURL!);
  const reason = page.getByLabel(`${DECISION_FORM_COPY.fields.reason} ${REASON_OPTIONAL}`);
  await page.getByRole('radio', { name: 'Done', exact: true }).check();
  await reason.fill('Checked');
  await expect.poll(async () => (await draftValues(page)).join()).toContain('Checked');
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => k.startsWith('makrai.draft.v1:') && k !== 'makrai.draft.v1:probe')!;
    const d = JSON.parse(localStorage.getItem(key)!);
    d.value.contentSemver = '0.0.0-earlier';
    d.value.optionsInPlace.push('An option of long ago');
    localStorage.setItem(key, JSON.stringify(d));
  });
  await page.reload();
  await waitForQuestionPage(page);
  const line = page.locator('[data-changed-under]');
  await expect(line).toHaveCount(1);
  await page.route('**/decisions', async (r) => {
    if (r.request().method() === 'POST') await reason.fill('Checked, and typed during the save');
    await r.continue();
  });
  const reply = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().endsWith('/decisions'));
  await page.getByRole('button', { name: DECISION_FORM_COPY.save }).click();
  expect((await reply).status()).toBe(201);
  await expect(reason).toHaveValue('Checked, and typed during the save');
  await expect(line).toHaveCount(0);
  await page.reload();
  await waitForQuestionPage(page);
  await expect(reason).toHaveValue('Checked, and typed during the save');
  await expect(line).toHaveCount(0);
});

test('a save from a page whose questions are no longer the running ones is refused with what to do, and the answer is kept', async ({ page, baseURL }) => {
  await openQuestion(page, 'admin', 'Q-PP-16', baseURL!);
  await page.getByRole('radio', { name: 'Done', exact: true }).check();
  await page.getByLabel(`${DECISION_FORM_COPY.fields.reason} ${REASON_OPTIONAL}`).fill('Typed on a page left open');
  // The request as a page opened before the release would send it.
  await page.route('**/decisions', (r) => r.continue({ postData: JSON.stringify({ ...r.request().postDataJSON(), contentSemver: '0.0.0-earlier' }) }), { times: 1 });
  await page.getByRole('button', { name: 'Save decision' }).click();
  await expect(page.locator('[data-region="answer-form"]').getByText('This page is out of date. Reload it and try again.')).toBeVisible();
  await page.reload();
  await waitForQuestionPage(page);
  await expect(page.getByLabel(`${DECISION_FORM_COPY.fields.reason} ${REASON_OPTIONAL}`)).toHaveValue('Typed on a page left open');
  const reply = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().endsWith('/decisions'));
  await page.getByRole('button', { name: 'Save decision' }).click();
  expect((await reply).status()).toBe(201);
});
