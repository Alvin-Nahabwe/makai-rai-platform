import { expect, test, type Page } from '@playwright/test';
import { failOnDialog } from './helpers/dialogs';
import { fillValid, openQuestion, questionPath, saveStatus, saveViaApi, waitForQuestionPage } from './helpers/session';
import { DECISION_FORM_COPY } from '../lib/decision/form/copy';
import { REASON_OPTIONAL } from '../lib/decision/copy';

/**
 * Task 6 of the skills redo: two of the owner's logic decisions on the question page (27 Nov 2026, "Take the recommendations").
 * - CV-JUMP: "hold the pre-reply rendering while the page moves on": after a clean Save that moves to the next question, the card
 *   does not change while the next page loads (nothing in it disappears, opens or moves). A save that stays still redraws (other specs).
 * - CV-STALEVIEW: "the view follows the newest version without moving focus": a version saved while the conflict view is open, and
 *   brought by the page's reload, is the one the view describes and acts on, and focus stays where the person put it.
 */
const Q = 'Q-PP-01';
const C = DECISION_FORM_COPY.conflict;
const conflictHeading = (page: Page) => page.getByRole('heading', { name: C.heading });

test.beforeEach(async ({ page }) => { failOnDialog(page); });

/**
 * Holds the page's own RSC request for `path` (a router.refresh or a router.push to it, not a link prefetch) until `release()`.
 * `match` picks the path: the question's own (a refresh) or the stage's "next" address (a move on).
 */
async function holdRsc(page: Page, match: (path: string) => boolean) {
  let seen = 0;
  let release!: () => void;
  const held = new Promise<void>((r) => { release = r; });
  await page.route('**/*', async (route) => {
    const req = route.request();
    const h = req.headers();
    const own = req.method() === 'GET' && h.rsc === '1' && h['next-router-prefetch'] === undefined && match(new URL(req.url()).pathname);
    if (!own) { await route.fallback(); return; }
    seen += 1;
    await held;
    await route.fallback();
  });
  return { count: () => seen, release: () => release() };
}

/**
 * The card as a person sees it, its save bar included, with only the save status line (`role="status"`: "Saving…", then "Saved…",
 * the one line meant to change) left out: its text, and how far below the card's top the fields end (the bottom of the
 * consequence line, the last thing above the bar). That distance changes when anything in the card appears, disappears or opens;
 * it is measured inside the card, so a scroll or the sticky bar's pinning does not move it.
 */
async function cardAsSeen(page: Page): Promise<{ text: string; height: number }> {
  return page.locator('section.decision-card').evaluate((card) => {
    const copy = card.cloneNode(true) as HTMLElement;
    copy.querySelectorAll('.save-status [role="status"]').forEach((s) => s.remove());
    const last = card.querySelector('[data-consequence]') ?? card.querySelector('fieldset');
    const height = Math.round((last?.getBoundingClientRect().bottom ?? 0) - card.getBoundingClientRect().top);
    return { text: (copy.textContent ?? '').replace(/\s+/g, ' ').trim(), height };
  });
}

/** Holds the decision POST's reply until `release()`, so the page can be read after the Save click and before the reply. */
async function holdSave(page: Page) {
  let release!: () => void;
  const held = new Promise<void>((r) => { release = r; });
  await page.route('**/decisions', async (route) => {
    if (route.request().method() !== 'POST') { await route.fallback(); return; }
    await held;
    await route.fallback();
  });
  return { release: () => release() };
}

test('CV-JUMP: after a clean Save that moves on, the card stays as it was after the Save click until the next page lands, and no "not saved" line comes back', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const projectId = await openQuestion(page, 'admin', Q, baseURL!);
  expect((await saveViaApi(baseURL!, 'admin', projectId, Q, { reason: 'Version 1' })).status).toBe(201);
  await page.reload(); await waitForQuestionPage(page);
  await fillValid(page, { status: 'Partly', reason: 'Changed my answer.' });
  // The draft is kept in this browser, so the unsaved line is on screen before the Save.
  await expect(page.locator('.save-status__unsaved-live')).toHaveText(DECISION_FORM_COPY.unsaved);
  const save = await holdSave(page);
  const move = await holdRsc(page, (p) => /\/stages\/[^/]+\/next$/.test(p));
  const reply = page.waitForResponse((r) => r.request().method() === 'POST' && /\/decisions$/.test(new URL(r.url()).pathname));
  await page.getByRole('button', { name: DECISION_FORM_COPY.save }).click();
  // The reading after the Save click, before the reply: what the reply must not change.
  await expect(page.locator('.save-status__unsaved-live')).toHaveText('');
  const afterClick = await cardAsSeen(page);
  save.release();
  expect((await reply).status()).toBe(201);
  await expect.poll(() => move.count(), { timeout: 15_000 }).toBeGreaterThan(0);
  // The reply has been handled (the save bar says the answer is saved) and the move is under way; two frames for any redraw it causes.
  await expect(saveStatus(page)).toContainText(/saved/i);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  // The owner's "Clear the false line" (27 Nov 2026): the draft was removed with the save, so the line saying it is kept is gone.
  await expect(page.locator('.save-status__unsaved-live')).toHaveText('');
  expect(await cardAsSeen(page)).toEqual(afterClick);
  move.release();
  await expect(page).toHaveURL(/\?saved=Q-PP-01$/, { timeout: 30_000 });
});

test('CV-STALEVIEW: a version saved while the conflict view is open becomes the one it describes, and focus stays on the button the person is on', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const projectId = await openQuestion(page, 'admin', Q, baseURL!);
  expect((await saveViaApi(baseURL!, 'admin', projectId, Q, { reason: 'Version 1' })).status).toBe(201);
  await page.reload(); await waitForQuestionPage(page);
  await fillValid(page, { reason: 'Mine' });
  expect((await saveViaApi(baseURL!, 'owner', projectId, Q, { baseVersionNumber: 1, reason: 'Owner saved first' })).status).toBe(201);
  const path = new URL(questionPath(projectId, Q), baseURL).pathname;
  const refresh = await holdRsc(page, (p) => p === path);
  await page.getByRole('button', { name: DECISION_FORM_COPY.save }).click();
  await expect(conflictHeading(page)).toBeFocused({ timeout: 15_000 });
  const view = page.locator('[data-region="conflict"]');
  await expect(view.getByRole('heading', { name: C.saved(2) })).toBeVisible();
  // The person moves to "Save my version"; meanwhile a third version is saved, and the page's reload brings it.
  const saveMine = view.getByRole('button', { name: C.saveMine, exact: true });
  await saveMine.focus();
  // Ruling P89: the view's sentence is a polite live region from the start, so its change is announced; no new words, no focus move.
  const sentence = view.locator('[data-conflict-sentence][aria-live="polite"]');
  await expect(sentence).toHaveAttribute('aria-atomic', 'true');
  await expect(sentence).toContainText(/Fixture a owner 0 saved a newer version at /);
  await expect.poll(() => refresh.count(), { timeout: 15_000 }).toBeGreaterThan(0);
  // Version 3 by another person, so the sentence the view and the save bar's M-10 line say changes.
  expect((await saveViaApi(baseURL!, 'assessor', projectId, Q, { baseVersionNumber: 2, reason: 'Assessor saved again' })).status).toBe(201);
  refresh.release();
  await expect(view.getByRole('heading', { name: C.saved(3) })).toBeVisible({ timeout: 15_000 });
  await expect(view).toContainText('Assessor saved again');
  await expect(sentence).toContainText(/Fixture a assessor 0 saved a newer version at /);
  await expect(saveMine).toBeFocused();
  // Tests I-3: the save bar's M-10 line (hidden while the view is open) names the same newer version as the view.
  await expect(page.locator('[data-region="answer-form"] .save-status [role="alert"]')).toContainText(/Fixture a assessor 0 saved a newer version at /);
  // "Save my version" saves over the version the view describes: version 4, not a second conflict.
  const reply = page.waitForResponse((r) => r.request().method() === 'POST' && /\/decisions$/.test(new URL(r.url()).pathname));
  await saveMine.click();
  const res = await reply;
  expect(res.status()).toBe(201);
  expect(((await res.json()) as { versionNumber: number }).versionNumber).toBe(4);
});

test('CV-STALEVIEW (ruling P89, re-review 1): the same person saving again within the minute still announces the newer version, once, with focus left where it is', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const projectId = await openQuestion(page, 'admin', Q, baseURL!);
  expect((await saveViaApi(baseURL!, 'admin', projectId, Q, { reason: 'Version 1' })).status).toBe(201);
  await page.reload(); await waitForQuestionPage(page);
  await fillValid(page, { reason: 'Mine' });
  expect((await saveViaApi(baseURL!, 'owner', projectId, Q, { baseVersionNumber: 1, reason: 'Owner saved first' })).status).toBe(201);
  const path = new URL(questionPath(projectId, Q), baseURL).pathname;
  const refresh = await holdRsc(page, (p) => p === path);
  await page.getByRole('button', { name: DECISION_FORM_COPY.save }).click();
  await expect(conflictHeading(page)).toBeFocused({ timeout: 15_000 });
  const view = page.locator('[data-region="conflict"]');
  const saveMine = view.getByRole('button', { name: C.saveMine, exact: true });
  await saveMine.focus();
  const said = view.locator('[data-conflict-sentence][aria-live="polite"] > p');
  await expect(said).toContainText(/Fixture a owner 0 saved a newer version at /);
  // The sentence as it was announced for version 2. The region announces what is added to it, so a version change must put a new
  // sentence in; the same words written into the same node (the same saver, the same minute) would announce nothing.
  const mark = () => said.evaluate((el) => { (window as unknown as { said?: Element }).said = el; });
  const sameNode = () => page.evaluate(() => document.querySelector('[data-conflict-sentence] > p') === (window as unknown as { said?: Element }).said);
  await mark();
  await expect.poll(() => refresh.count(), { timeout: 15_000 }).toBeGreaterThan(0);
  // Version 3 by the same person as version 2: the sentence names the same saver, and within the minute the same time.
  expect((await saveViaApi(baseURL!, 'owner', projectId, Q, { baseVersionNumber: 2, reason: 'Owner saved again' })).status).toBe(201);
  refresh.release();
  await expect(view.getByRole('heading', { name: C.saved(3) })).toBeVisible({ timeout: 15_000 });
  await expect(said).toContainText(/Fixture a owner 0 saved a newer version at /);
  expect(await sameNode()).toBe(false);
  // The view did not reopen: its heading did not take focus back.
  await expect(saveMine).toBeFocused();
  // Once per version: a redraw of the open view with no new version (Discard's confirm opening and closing) keeps the sentence.
  await mark();
  await view.locator('.conflict-view__actions').getByRole('button', { name: C.discardMine, exact: true }).click();
  await expect(view.locator('.ui-confirm')).toBeVisible();
  // Cancel, the confirm's first button.
  await view.locator('.ui-confirm__actions button').first().click();
  await expect(view.locator('.ui-confirm')).toHaveCount(0);
  expect(await sameNode()).toBe(true);
});

test('CV-STALEVIEW (tests I-3): with Discard\'s confirm open when a newer version arrives, the confirm stays open with focus where it was, and Discard loads the newer version', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const projectId = await openQuestion(page, 'admin', Q, baseURL!);
  expect((await saveViaApi(baseURL!, 'admin', projectId, Q, { reason: 'Version 1' })).status).toBe(201);
  await page.reload(); await waitForQuestionPage(page);
  await fillValid(page, { reason: 'Mine' });
  expect((await saveViaApi(baseURL!, 'owner', projectId, Q, { baseVersionNumber: 1, reason: 'Owner saved first' })).status).toBe(201);
  const path = new URL(questionPath(projectId, Q), baseURL).pathname;
  const refresh = await holdRsc(page, (p) => p === path);
  await page.getByRole('button', { name: DECISION_FORM_COPY.save }).click();
  await expect(conflictHeading(page)).toBeFocused({ timeout: 15_000 });
  const view = page.locator('[data-region="conflict"]');
  await view.locator('.conflict-view__actions').getByRole('button', { name: C.discardMine, exact: true }).click();
  const confirm = view.locator('.ui-confirm');
  await expect(confirm).toBeVisible();
  const focusedLabel = await page.evaluate(() => document.activeElement?.textContent ?? '');
  await expect.poll(() => refresh.count(), { timeout: 15_000 }).toBeGreaterThan(0);
  expect((await saveViaApi(baseURL!, 'assessor', projectId, Q, { baseVersionNumber: 2, reason: 'Assessor saved again' })).status).toBe(201);
  refresh.release();
  await expect(view.getByRole('heading', { name: C.saved(3) })).toBeVisible({ timeout: 15_000 });
  await expect(confirm).toBeVisible();
  expect(await page.evaluate(() => document.activeElement?.textContent ?? '')).toBe(focusedLabel);
  await confirm.getByRole('button', { name: C.discardMine, exact: true }).click();
  // The form is drawn from version 3, the one the view described when Discard was confirmed.
  await expect(view).toHaveCount(0);
  await expect(page.getByLabel(`${DECISION_FORM_COPY.fields.reason} ${REASON_OPTIONAL}`, { exact: true })).toHaveValue('Assessor saved again');
});
