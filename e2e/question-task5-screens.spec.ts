import { expect, test, type Page, type Request } from '@playwright/test';
import { failOnDialog } from './helpers/dialogs';
import { discardMyVersion, draftKeys, saveStatus, fillValid, fixtureOrgId, openQuestion, saveViaApi, seatOf, waitForQuestionPage } from './helpers/session';
import { DECISION_FORM_COPY } from '../lib/decision/form/copy';
import { REASON_OPTIONAL } from '../lib/decision/copy';
import { UI_COPY } from '../lib/ui/copy';
import { draftKey, openDraftStore as openOldStore } from '../__tests__/fixtures/old-drafts/drafts-store-v0.11.0';

/**
 * Task 5 of the skills redo, in the browser: the conflict view's in-place Discard confirm and what Discard stops (owner, 27 Nov 2026;
 * ruling P75), the neutral line after "Edit my version" (ruling P77), focus after "Save my version", the stage list after Discard
 * (OOS-3), and a draft a v0.11.0 build kept restoring under this build (Review Focus 3), the reason box shown with its typed text.
 */
const Q = 'Q-PP-01';
const C = DECISION_FORM_COPY.conflict;
const conflictHeading = (page: Page) => page.getByRole('heading', { name: C.heading });
const reasonBox = (page: Page) => page.getByLabel(`${DECISION_FORM_COPY.fields.reason} ${REASON_OPTIONAL}`, { exact: true });
const corner = (page: Page) => page.locator('.decision-card__corner');

/**
 * Discard's own reload of the page's server data, settled: the RSC request its router.refresh() sends for this question's address
 * (link prefetches told apart), answered 200 and then closed. Armed just before Discard is pressed, it binds to the first such
 * request SENT after that point, so the conflict's own reload, sent earlier, can never satisfy it, even if that request's end
 * event comes late. The router reads the payload and then cancels the stream, so Chromium reports the request as aborted rather
 * than finished: either event counts, once that request has its 200 response. Its body cannot be read afterwards, so
 * `Response.finished()` and `body()` are not used.
 */
function discardReload(page: Page): Promise<void> {
  const path = new URL(page.url()).pathname;
  const isReload = (req: Request): boolean => {
    const h = req.headers();
    return req.method() === 'GET' && h.rsc === '1' && h['next-router-prefetch'] === undefined && new URL(req.url()).pathname === path;
  };
  return new Promise<void>((resolve, reject) => {
    let sent: Request | null = null;
    const ended = new Set<Request>();
    const stop = (): void => {
      clearTimeout(timer);
      page.off('request', onRequest); page.off('requestfinished', onEnd); page.off('requestfailed', onEnd);
    };
    const check = async (): Promise<void> => {
      if (sent === null || !ended.has(sent)) return;
      const status = (await sent.response())?.status();
      stop();
      if (status === 200) resolve(); else reject(new Error(`Discard's reload answered ${String(status)}, not 200`));
    };
    const onRequest = (req: Request): void => { if (sent === null && isReload(req)) { sent = req; void check(); } };
    const onEnd = (req: Request): void => { ended.add(req); void check(); };
    const timer = setTimeout(() => { stop(); reject(new Error('Discard sent no reload of this page that ended within 15 s')); }, 15_000);
    page.on('request', onRequest); page.on('requestfinished', onEnd); page.on('requestfailed', onEnd);
  });
}

/** Discard's reload has settled and two frames have been drawn after it: the page then shows what that data draws. */
async function reloadDrawn(page: Page, reload: Promise<void>): Promise<void> {
  await reload;
  await page.evaluate(() => new Promise<void>((done) => { requestAnimationFrame(() => requestAnimationFrame(() => done())); }));
}

test.beforeEach(async ({ page }) => { failOnDialog(page); });

/** A conflict over version 1: the owner saves version 2 while the page is open, and the person's Save is refused. */
async function conflict(page: Page, baseURL: string, reason = 'Mine'): Promise<string> {
  const projectId = await openQuestion(page, 'admin', Q, baseURL);
  expect((await saveViaApi(baseURL, 'admin', projectId, Q, { reason: 'Version 1' })).status).toBe(201);
  await page.reload(); await waitForQuestionPage(page);
  await fillValid(page, { reason });
  expect((await saveViaApi(baseURL, 'owner', projectId, Q, { baseVersionNumber: 1, reason: 'Owner saved first' })).status).toBe(201);
  await page.getByRole('button', { name: DECISION_FORM_COPY.save }).click();
  await expect(conflictHeading(page)).toBeFocused({ timeout: 15_000 });
  return projectId;
}

test('Discard asks first, in place: Cancel is focused and discards nothing; the confirm\'s own button discards, and the stage list stops saying the draft is kept', async ({ page, baseURL }) => {
  await conflict(page, baseURL!);
  const view = page.locator('[data-region="conflict"]');
  await expect(view).toContainText('It stays in the history whichever button you select.');
  const trigger = view.locator('.conflict-view__actions').getByRole('button', { name: C.discardMine, exact: true });
  await trigger.click();
  // The confirm takes the trigger's place (owner, 27 Nov 2026, "Hide it while confirming").
  await expect(trigger).toHaveCount(0);
  const confirm = view.getByRole('group', { name: C.discardObject });
  await expect(confirm).toContainText('Your version is deleted from this browser. This cannot be undone. The saved version stays as it is.');
  await expect(confirm.getByRole('button', { name: 'Cancel', exact: true })).toBeFocused();
  await confirm.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(confirm).toHaveCount(0);
  await expect(trigger).toBeFocused();
  expect(await draftKeys(page)).toHaveLength(1);
  // The stage list beside the card says the draft is kept, until Discard deletes it.
  await expect(page.getByText(/kept in this browser until/).filter({ visible: true })).not.toHaveCount(0);
  await discardMyVersion(page);
  await expect(conflictHeading(page)).toHaveCount(0);
  // Ruling P80: focus goes to the save bar, never the page body.
  await expect.soft.poll(() => page.evaluate(() => document.activeElement?.classList.contains('decision-save-bar') ?? false), { message: 'P80: focus on the save bar' }).toBe(true);
  expect(await draftKeys(page)).toHaveLength(0);
  // P80 (owner, 27 Nov 2026, "Announce your approved line"): the status area says what happened, in the confirm's words.
  await expect.soft(saveStatus(page), 'P80: the discard announced').toHaveText('Your version is deleted from this browser.');
  // OOS-3: the stage list no longer says the draft is kept.
  await expect.soft(page.getByText(/kept in this browser until/).filter({ visible: true }), 'OOS-3: no "kept in this browser" after Discard').toHaveCount(0);
});

test('P75: a file still uploading is named in the confirm and stopped by Discard', async ({ page, baseURL }) => {
  await conflict(page, baseURL!);
  // Back to the form to attach a file whose upload never finishes, then into the conflict again by a second refused save is not
  // needed: the view counts uploads the form holds. Edit my version, start the upload, then the next Save meets version 2 again.
  await page.getByRole('button', { name: C.editMine }).click();
  await page.route('**/evidence**', async (route) => { if (route.request().method() === 'POST') return; await route.fallback(); });
  await page.locator('input[type="file"]').setInputFiles({ name: 'held.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n') });
  await expect(page.getByText(/^Uploading held\.pdf/)).toBeVisible();
  const projectId = new URL(page.url()).pathname.split('/')[4];
  expect((await saveViaApi(baseURL!, 'owner', projectId, Q, { baseVersionNumber: 2, reason: 'Owner again' })).status).toBe(201);
  await page.getByRole('button', { name: DECISION_FORM_COPY.saveWithout(1) }).click();
  await expect(conflictHeading(page)).toBeVisible({ timeout: 15_000 });
  const view = page.locator('[data-region="conflict"]');
  await view.locator('.conflict-view__actions').getByRole('button', { name: C.discardMine, exact: true }).click();
  await expect(view.getByRole('group', { name: C.discardObject })).toContainText('The file still uploading stops.');
  // The conflict's own reload has landed (this browser keeps drafts, so the 409 reloads the page's data): the corner names version 3.
  await expect(corner(page)).toContainText(UI_COPY.saved.title(3), { timeout: 15_000 });
  // The held upload's request is aborted by Discard (fix round 1, tests C1): the browser reports it failed, as aborted.
  const failed = page.waitForEvent('requestfailed', { predicate: (r) => r.method() === 'POST' && /\/evidence/.test(r.url()), timeout: 10_000 });
  const reload = discardReload(page);
  await view.locator('.ui-confirm').getByRole('button', { name: C.discardMine, exact: true }).click();
  expect((await failed).failure()?.errorText ?? '').toMatch(/abort/i);
  await expect(page.getByText(/^Uploading held\.pdf/)).toHaveCount(0);
  // No draft comes back after the discard, including once Discard's reload of the page's data has landed and been drawn.
  await reloadDrawn(page, reload);
  expect(await draftKeys(page)).toHaveLength(0);
});

test('Discard in a browser that cannot keep drafts says the version is deleted from this page', async ({ page, baseURL }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('Storage is blocked.', 'SecurityError'); } });
  });
  await conflict(page, baseURL!);
  const view = page.locator('[data-region="conflict"]');
  await view.locator('.conflict-view__actions').getByRole('button', { name: C.discardMine, exact: true }).click();
  await expect(view.getByRole('group', { name: C.discardObject })).toContainText('Your version is deleted from this page. This cannot be undone. The saved version stays as it is.');
  await view.locator('.ui-confirm').getByRole('button', { name: C.discardMine, exact: true }).click();
  await expect(saveStatus(page)).toHaveText('Your version is deleted from this page.');
});

test('the neutral line goes once the person\'s version is saved, and after Discard', async ({ page, baseURL }) => {
  await conflict(page, baseURL!);
  await page.getByRole('button', { name: C.editMine }).click();
  const line = page.locator('.decision-card__not-mine');
  await expect(line).toBeVisible({ timeout: 15_000 });
  // Saved: the line goes (the page moves on after a clean save; back on the question, it is not drawn).
  await page.getByRole('button', { name: DECISION_FORM_COPY.save }).click();
  await page.waitForURL(/saved=/, { timeout: 15_000 });
  await expect(page.locator('.decision-card__not-mine')).toHaveCount(0);

  await conflict(page, baseURL!);
  await page.getByRole('button', { name: C.editMine }).click();
  await expect(line).toBeVisible({ timeout: 15_000 });
  // A second conflict then Discard: the form is the current version's, and no neutral line remains.
  const projectId = new URL(page.url()).pathname.split('/')[4];
  expect((await saveViaApi(baseURL!, 'owner', projectId, Q, { baseVersionNumber: 2, reason: 'Owner again' })).status).toBe(201);
  await page.getByRole('button', { name: DECISION_FORM_COPY.save }).click();
  await expect(conflictHeading(page)).toBeVisible({ timeout: 15_000 });
  // The conflict's own reload has landed: the corner names version 3. Then Discard, and its own reload.
  await expect(corner(page)).toContainText(UI_COPY.saved.title(3), { timeout: 15_000 });
  const reload = discardReload(page);
  await discardMyVersion(page);
  await expect(conflictHeading(page)).toHaveCount(0);
  // The line must not come back when Discard's reload lands and is drawn.
  await reloadDrawn(page, reload);
  await expect(page.locator('.decision-card__not-mine')).toHaveCount(0);
});

test('P80 / N-4: the status region is shown, empty, before the discard line is set in it, so it is spoken; N-3: the next edit clears it and the unsaved line shows', async ({ page, baseURL }) => {
  await conflict(page, baseURL!);
  const view = page.locator('[data-region="conflict"]');
  await view.locator('.conflict-view__actions').getByRole('button', { name: C.discardMine, exact: true }).click();
  // Record, per mutation callback (one per commit), when the status region becomes shown and when its words arrive.
  await page.evaluate(() => {
    const w = window as unknown as { __log: Array<{ batch: number; what: string }>; __batch: number };
    w.__log = []; w.__batch = 0;
    const region = () => document.querySelector('[data-region="answer-form"] .save-status [role="status"]');
    const shown = () => { const r = region(); return r !== null && r.closest('[hidden]') === null; };
    let wasShown = shown();
    new MutationObserver(() => {
      w.__batch += 1;
      if (!wasShown && shown()) { wasShown = true; w.__log.push({ batch: w.__batch, what: 'shown' }); }
      if ((region()?.textContent ?? '') !== '' && !w.__log.some((e) => e.what === 'text')) w.__log.push({ batch: w.__batch, what: 'text' });
    }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['hidden'] });
  });
  await view.locator('.ui-confirm').getByRole('button', { name: C.discardMine, exact: true }).click();
  await expect(saveStatus(page)).toHaveText('Your version is deleted from this browser.');
  const log = await page.evaluate(() => (window as unknown as { __log: Array<{ batch: number; what: string }> }).__log);
  const shownAt = log.find((e) => e.what === 'shown')?.batch ?? 0;
  const textAt = log.find((e) => e.what === 'text')?.batch ?? 0;
  expect(shownAt, `region shown before its words (log ${JSON.stringify(log)})`).toBeGreaterThan(0);
  expect(textAt, `words set in a later commit than the region was shown (log ${JSON.stringify(log)})`).toBeGreaterThan(shownAt);
  // N-3: the person carries on: the discard line goes on the next edit, and the unsaved line comes back.
  await reasonBox(page).fill('A new version after the discard');
  await expect(saveStatus(page)).toHaveText('');
  await expect(page.locator('.save-status__unsaved-live')).toHaveText(DECISION_FORM_COPY.unsaved);
});

test('the neutral line goes when "Save my version" succeeds, on the page where it was drawn (fix round 2, item 7)', async ({ page, baseURL }) => {
  await conflict(page, baseURL!);
  await page.getByRole('button', { name: C.editMine }).click();
  const line = page.locator('.decision-card__not-mine');
  await expect(line).toBeVisible({ timeout: 15_000 });
  const at = page.url();
  // A third version by the owner, so the next Save meets a conflict and "Save my version" is offered.
  const projectId = new URL(at).pathname.split('/')[4];
  expect((await saveViaApi(baseURL!, 'owner', projectId, Q, { baseVersionNumber: 2, reason: 'Owner again' })).status).toBe(201);
  await page.getByRole('button', { name: DECISION_FORM_COPY.save }).click();
  await expect(conflictHeading(page)).toBeVisible({ timeout: 15_000 });
  // "Save my version" is held while text is typed, so the save stays on this page when it succeeds.
  let release!: () => void;
  const held = new Promise<void>((r) => { release = r; });
  await page.route('**/decisions', async (route) => { if (route.request().method() === 'POST') await held; await route.fallback(); });
  await page.getByRole('button', { name: C.saveMine }).click();
  await reasonBox(page).fill('Mine, typed during the save');
  const reply = page.waitForResponse((r) => r.request().method() === 'POST' && /\/decisions$/.test(new URL(r.url()).pathname));
  release();
  expect((await reply).status()).toBe(201);
  // Wait on the outcome itself (the saved status line), not a fixed time; the page stays where it was.
  await expect(saveStatus(page)).toHaveText(/as version \d+/);
  expect(page.url()).toBe(at);
  await expect(page.locator('.decision-card__not-mine')).toHaveCount(0);
});

test('reasonOpen: a restored draft\'s text cleared with no answer chosen leaves the box on the page (react M-8)', async ({ page, baseURL }) => {
  await openQuestion(page, 'admin', Q, baseURL!);
  await page.getByRole('radio', { name: 'Done', exact: true }).check();
  await reasonBox(page).fill('Typed');
  // The answer is unpicked by the draft itself: put back a draft holding the text and no status, as an earlier build could keep.
  await page.evaluate(() => {
    for (const k of Object.keys(localStorage)) {
      if (!k.startsWith('makrai.draft.v1:')) continue;
      const d = JSON.parse(localStorage.getItem(k)!); d.value.status = null; localStorage.setItem(k, JSON.stringify(d));
    }
  });
  await page.reload(); await waitForQuestionPage(page);
  await expect(page.locator('input[name="status"]:checked')).toHaveCount(0);
  await reasonBox(page).fill('');
  await expect(reasonBox(page)).toBeVisible();
  await expect(reasonBox(page)).toBeFocused();
});

test('after "Edit my version", once the reload lands: a neutral ink line names the current version and who saved it, and no green saved mark shows, at 1280 and 375', async ({ page, baseURL }) => {
  for (const width of [1280, 375]) {
    await page.setViewportSize({ width, height: 900 });
    await conflict(page, baseURL!);
    await page.getByRole('button', { name: C.editMine }).click();
    const line = page.locator('.decision-card__not-mine');
    await expect(line).toBeVisible({ timeout: 15_000 });
    await expect(line).toHaveText(/^Version 2 is the current decision, saved by .+\. Your version is not saved yet\.$/);
    await expect(page.getByText(UI_COPY.saved.title(2)).filter({ visible: true })).toHaveCount(0);
    await expect(page.locator('.decision-card__saved').filter({ visible: true })).toHaveCount(0);
    // Ink, not the saved green.
    const colours = await line.evaluate((el) => ({ line: getComputedStyle(el).color, ink: getComputedStyle(document.body).color }));
    expect(colours.line).toBe(colours.ink);
    await expect(reasonBox(page)).toHaveValue('Mine');
  }
});

test('after "Save my version" focus stays in the form (the save bar), never the page body', async ({ page, baseURL }) => {
  await conflict(page, baseURL!);
  // The save is held, so the view has gone and its answer has not come: the moment focus fell to the page body before (P:132).
  let release!: () => void;
  const held = new Promise<void>((r) => { release = r; });
  await page.route('**/decisions', async (route) => { if (route.request().method() === 'POST') await held; await route.fallback(); });
  await page.getByRole('button', { name: C.saveMine }).click();
  await expect(conflictHeading(page)).toHaveCount(0);
  await expect(page.locator('.decision-save-bar')).toBeFocused();
  release();
});

test('Task 2 M-2: focus inside the open More menu when a save\'s reply hides it moves to the save bar, never the page body', async ({ page, baseURL }) => {
  const projectId = await openQuestion(page, 'admin', Q, baseURL!);
  expect((await saveViaApi(baseURL!, 'admin', projectId, Q, { reason: 'Version 1' })).status).toBe(201);
  await page.reload(); await waitForQuestionPage(page);
  await fillValid(page, { reason: 'Version 2' });
  // The save is held, then its reply lands while the page's reload is held: the card is behind version 2 and hides More.
  let release!: () => void;
  const held = new Promise<void>((r) => { release = r; });
  await page.route('**/decisions', async (route) => { if (route.request().method() === 'POST') await held; await route.fallback(); });
  const path = new URL(page.url()).pathname;
  await page.route('**/*', async (route) => {
    const r = route.request(); const h = r.headers();
    if (r.method() === 'GET' && h.rsc === '1' && h['next-router-prefetch'] === undefined && new URL(r.url()).pathname === path) return;
    await route.fallback();
  });
  // The save is started without focusing Save (as Enter in a field does, review N-1): the after-reply focus rule then has nothing to
  // catch, so only the form's own More-menu rule keeps focus off the page body.
  await page.locator('form[data-region-form="answer-form"]').evaluate((f) => (f as HTMLFormElement).requestSubmit());
  // Text typed while the save is out keeps the page here after the reply (a save that stays), rather than moving on.
  await reasonBox(page).fill('Version 2, typed during the save');
  await page.locator('details.more-menu > summary').click();
  await page.locator('details.more-menu > summary').focus();
  release();
  await expect(page.locator('details.more-menu > summary').filter({ visible: true })).toHaveCount(0, { timeout: 15_000 });
  // Focus is on the save bar, not on the hidden menu nor the page body.
  await expect(page.locator('.decision-save-bar')).toBeFocused();
});

test('SC 2.4.11 at 375 px: no control of the answer form that takes keyboard focus is wholly covered by the fixed save bar', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openQuestion(page, 'admin', Q, baseURL!);
  await page.locator('#decision-status-not_yet').check();
  await page.getByRole('button', { name: 'Change', exact: true }).click();
  await page.locator('#decision-status-done').focus();
  const covered: string[] = [];
  let visited = 0;
  // Not a vacuous pass: the bar is fixed at this width, and Tab reaches several of the form's own controls.
  expect(await page.locator('.decision-save-bar').evaluate((b) => getComputedStyle(b).position)).toBe('fixed');
  for (let i = 0; i < 40; i += 1) {
    await page.keyboard.press('Tab');
    const m = await page.evaluate(() => {
      const a = document.activeElement as HTMLElement | null;
      const bar = document.querySelector('.decision-save-bar') as HTMLElement | null;
      if (a === null || bar === null || a.closest('.decision-save-bar') !== null || a.closest('[data-region="answer-form"]') === null) return null;
      const r = a.getBoundingClientRect(); const b = bar.getBoundingClientRect();
      const wholly = r.top >= b.top && r.bottom <= b.bottom && r.left >= b.left && r.right <= b.right && getComputedStyle(bar).position === 'fixed';
      return { name: `${a.tagName}#${a.id}:${(a.textContent ?? '').trim().slice(0, 30)}`, wholly };
    });
    if (m !== null) visited += 1;
    if (m?.wholly) covered.push(m.name);
  }
  expect(visited, 'form controls reached by Tab').toBeGreaterThanOrEqual(5);
  expect(covered).toEqual([]);
});

test('Review Focus 3: a draft a v0.11.0 build kept restores under this build, the reason box shown with its text although no answer is chosen', async ({ page, baseURL }) => {
  const projectId = await openQuestion(page, 'admin', Q, baseURL!);
  const key = { userId: seatOf('admin').userId, orgId: fixtureOrgId(), projectId, target: { kind: 'question' as const, questionId: Q } };
  // The v0.11.0 store writes into a memory storage; its raw entry is put into this browser as that build would have left it.
  const mem = new Map<string, string>();
  const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); }, removeItem: (k: string) => { mem.delete(k); }, key: (i: number) => [...mem.keys()][i] ?? null, get length() { return mem.size; }, clear: () => mem.clear() } as Storage;
  const old = openOldStore(storage)!;
  const value = { status: null, scopeAnswer: null, optionsInPlace: [], reasonCode: null, reason: 'Typed under v0.11.0', decidedBy: null, date: { day: '', month: '', year: '' }, evidenceIds: [], notUploaded: [], href: '', whoWhenChanged: false };
  expect(old.write(key, { baseVersionNumber: null, value, savedAt: new Date().toISOString(), savePressedAt: null, retry: { requestId: null, sentBody: null } })).toBe(true);
  const raw = mem.get(draftKey(key))!;
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [draftKey(key), raw]);
  await page.reload(); await waitForQuestionPage(page);
  await expect(reasonBox(page)).toHaveValue('Typed under v0.11.0');
  await expect(page.locator('input[name="status"]:checked')).toHaveCount(0);
});
