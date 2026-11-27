import { expect, test, type Page } from '@playwright/test';
import { failOnDialog } from './helpers/dialogs';
import { fillValid, openQuestion, questionPath, saveStatus, saveViaApi, waitForQuestionPage } from './helpers/session';
import { DECISION_FORM_COPY } from '../lib/decision/form/copy';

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
 * The card as a person sees it, without its save bar (whose status line is meant to change): its text, and how far below the card's
 * top the fields end (the bottom of the consequence line, the last thing above the bar). That distance changes when anything in the
 * card appears, disappears or opens; it is measured inside the card, so a scroll or the sticky bar's pinning does not move it.
 */
async function cardAsSeen(page: Page): Promise<{ text: string; height: number }> {
  return page.locator('section.decision-card').evaluate((card) => {
    const copy = card.cloneNode(true) as HTMLElement;
    copy.querySelectorAll('.decision-save-bar').forEach((b) => b.remove());
    const last = card.querySelector('[data-consequence]') ?? card.querySelector('fieldset');
    const height = Math.round((last?.getBoundingClientRect().bottom ?? 0) - card.getBoundingClientRect().top);
    return { text: (copy.textContent ?? '').replace(/\s+/g, ' ').trim(), height };
  });
}

test('CV-JUMP: after a clean Save that moves on, the card stays as it was until the next page lands', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const projectId = await openQuestion(page, 'admin', Q, baseURL!);
  expect((await saveViaApi(baseURL!, 'admin', projectId, Q, { reason: 'Version 1' })).status).toBe(201);
  await page.reload(); await waitForQuestionPage(page);
  await fillValid(page, { status: 'Partly', reason: 'Changed my answer.' });
  const before = await cardAsSeen(page);
  const move = await holdRsc(page, (p) => /\/stages\/[^/]+\/next$/.test(p));
  const reply = page.waitForResponse((r) => r.request().method() === 'POST' && /\/decisions$/.test(new URL(r.url()).pathname));
  await page.getByRole('button', { name: DECISION_FORM_COPY.save }).click();
  expect((await reply).status()).toBe(201);
  await expect.poll(() => move.count(), { timeout: 15_000 }).toBeGreaterThan(0);
  // The reply has been handled (the save bar says the answer is saved) and the move is under way; two frames for any redraw it causes.
  await expect(saveStatus(page)).toContainText(/saved/i);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  expect(await cardAsSeen(page)).toEqual(before);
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
  await expect.poll(() => refresh.count(), { timeout: 15_000 }).toBeGreaterThan(0);
  expect((await saveViaApi(baseURL!, 'owner', projectId, Q, { baseVersionNumber: 2, reason: 'Owner saved again' })).status).toBe(201);
  refresh.release();
  await expect(view.getByRole('heading', { name: C.saved(3) })).toBeVisible({ timeout: 15_000 });
  await expect(view).toContainText('Owner saved again');
  await expect(saveMine).toBeFocused();
  // "Save my version" saves over the version the view describes: version 4, not a second conflict.
  const reply = page.waitForResponse((r) => r.request().method() === 'POST' && /\/decisions$/.test(new URL(r.url()).pathname));
  await saveMine.click();
  const res = await reply;
  expect(res.status()).toBe(201);
  expect(((await res.json()) as { versionNumber: number }).versionNumber).toBe(4);
});
