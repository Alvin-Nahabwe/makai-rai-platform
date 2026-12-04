import fs from 'node:fs';
import { test, expect, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { MANIFEST_PATH, adminSeat, type FixtureManifest, type FixtureManifestUser } from './fixtures/manifest';
import { SHELL_COPY } from '../lib/shell/copy';
import { closeOpenedContexts } from './helpers/contexts';

// Every context a test opened is closed after it (helpers/contexts.ts says why).
test.afterEach(closeOpenedContexts);

/**
 * D-014, "Report a problem" in the signed-in shell, in a browser:
 *  - at 1280 px the rail's icon button (named "Report a problem") opens a modal dialog with the help address and Cancel focused; Open email links to the
 *    help address with the page's address, without its query, in the body; Escape closes it and focus is back on the trigger;
 *  - at 375 px the trigger is inside the Menu panel (a popover) and the dialog must open and STAY open (showModal() closes an
 *    open popover; a dialog rendered inside the panel would go with it); Escape closes it and focus lands on the Menu button,
 *    not on <body>, because the trigger is hidden again;
 *  - Copy address puts the address on the clipboard and says so (a Chromium case: it needs the clipboard permissions);
 *  - the platform administrator's pages have no trigger.
 * The seats come from the fixture manifest (the setup project signs them in); nothing here is created or changed.
 * The address is the one in data/help-contact.json, read from the same file the server reads.
 */

const R = SHELL_COPY.report;
const EMAIL = (JSON.parse(fs.readFileSync('data/help-contact.json', 'utf-8')) as { email: string }).email;

function assessorSeat(): { slug: string; seat: FixtureManifestUser } {
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf-8')) as FixtureManifest;
  const slug = manifest.orgs[0].slug;
  const seat = manifest.users.find((u) => u.orgSlug === slug && u.role === 'assessor' && u.index === 0);
  if (!seat) throw new Error(`report-problem.spec: no assessor seat for ${slug}`);
  return { slug, seat };
}

async function openAt(browser: Browser, width: number, height: number, permissions: string[] = []): Promise<{ context: BrowserContext; page: Page; slug: string }> {
  const { slug, seat } = assessorSeat();
  const context = await browser.newContext({ storageState: seat.storageStatePath, viewport: { width, height }, permissions });
  const page = await context.newPage();
  // A query and a fragment on the address: neither may reach the email's body.
  await page.goto(`/orgs/${slug}/projects?token=do-not-leak#section`);
  // React has attached to the rail: the trigger's press is then handled.
  await page.waitForFunction(() => {
    const el = document.querySelector('.shell-rail__signout');
    return el !== null && Object.keys(el).some((k) => k.startsWith('__reactFiber$'));
  });
  return { context, page, slug };
}

const dialogOf = (page: Page) => page.getByRole('dialog', { name: R.title });
const trigger = (page: Page) => page.getByRole('button', { name: R.trigger, exact: true });
const menuButton = (page: Page) => page.getByRole('button', { name: SHELL_COPY.menu, exact: true });

test.describe('Report a problem', () => {
  test('1280 px: the dialog shows the address with Cancel focused, links to the help address, and Escape returns focus to the trigger', async ({ browser }) => {
    const { page, slug } = await openAt(browser, 1280, 800);
    await trigger(page).click();
    const dialog = dialogOf(page);
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(EMAIL);
    await expect(dialog.getByRole('button', { name: R.cancel, exact: true })).toBeFocused();
    // The focus order is the dialog's reading order: Cancel, then Copy address, then Open email.
    await page.keyboard.press('Tab');
    await expect(dialog.getByRole('button', { name: R.copy, exact: true })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(dialog.getByRole('link', { name: R.open, exact: true })).toBeFocused();

    const href = await dialog.getByRole('link', { name: R.open, exact: true }).getAttribute('href');
    expect(href).not.toBeNull();
    expect(href!.startsWith(`mailto:${EMAIL}?subject=${encodeURIComponent(R.subject)}&body=`)).toBe(true);
    const body = decodeURIComponent(href!.split('&body=')[1]);
    const here = new URL(page.url());
    expect(body.startsWith(`${here.origin}/orgs/${slug}/projects\r\n`)).toBe(true);
    expect(body).not.toContain('do-not-leak');
    expect(body).not.toContain('section');

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(trigger(page)).toBeFocused();
  });

  test('1280 px: the tooltip shows on keyboard focus, Escape hides it with focus unmoved, and no dialog opens (WCAG 1.4.13)', async ({ browser }) => {
    const { page } = await openAt(browser, 1280, 800);
    const tip = page.locator('.shell-rail__report-tip');
    // Reach the trigger by keyboard, so it has focus-visible: from Sign out, one Tab.
    await page.locator('.shell-rail__signout').focus();
    await page.keyboard.press('Tab');
    await expect(trigger(page)).toBeFocused();
    await expect(tip).toBeVisible();
    await expect(tip).toHaveText(R.trigger);
    await page.keyboard.press('Escape');
    await expect(tip).toBeHidden();
    await expect(trigger(page)).toBeFocused();
    await expect(page.getByRole('dialog', { name: R.title, includeHidden: true })).toHaveCount(0);
    // Dismissed until the button has lost focus: leaving and coming back shows it again.
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(trigger(page)).toBeFocused();
    await expect(tip).toBeVisible();
  });

  test('1280 px: the pointer can move from the button onto the tooltip, and Escape hides it with the pointer unmoved', async ({ browser }) => {
    const { page } = await openAt(browser, 1280, 800);
    const tip = page.locator('.shell-rail__report-tip');
    await trigger(page).hover();
    await expect(tip).toBeVisible();
    const box = (await tip.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 5 });
    await expect(tip).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(tip).toBeHidden();
    await expect(page.getByRole('dialog', { name: R.title, includeHidden: true })).toHaveCount(0);
    // Off the button and back: it works again.
    await page.mouse.move(600, 400);
    await trigger(page).hover();
    await expect(tip).toBeVisible();
  });

  test('1280 px: Cancel closes it the same way, with focus back on the trigger', async ({ browser }) => {
    const { page } = await openAt(browser, 1280, 800);
    await trigger(page).click();
    await dialogOf(page).getByRole('button', { name: R.cancel, exact: true }).click();
    await expect(dialogOf(page)).toBeHidden();
    await expect(trigger(page)).toBeFocused();
  });

  test('375 px: the dialog opened from the Menu panel stays open, and Escape puts focus on the Menu button', async ({ browser }) => {
    const { page } = await openAt(browser, 375, 812);
    await menuButton(page).click();
    await trigger(page).click();
    const dialog = dialogOf(page);
    await expect(dialog).toBeVisible();
    // showModal() closes an open popover: a dialog inside the panel would have gone with it.
    await page.waitForTimeout(500);
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(EMAIL);
    await expect(dialog.getByRole('button', { name: R.cancel, exact: true })).toBeFocused();

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(menuButton(page)).toBeFocused();
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(false);
  });

  test('375 px: Cancel puts focus on the Menu button too', async ({ browser }) => {
    const { page } = await openAt(browser, 375, 812);
    await menuButton(page).click();
    await trigger(page).click();
    await dialogOf(page).getByRole('button', { name: R.cancel, exact: true }).click();
    await expect(dialogOf(page)).toBeHidden();
    await expect(menuButton(page)).toBeFocused();
  });

  test('1280 px: Copy address puts the address on the clipboard and says so', async ({ browser, browserName }) => {
    test.skip(browserName !== 'chromium', 'the clipboard permissions are Chromium\'s');
    const { page } = await openAt(browser, 1280, 800, ['clipboard-read', 'clipboard-write']);
    await trigger(page).click();
    const dialog = dialogOf(page);
    await dialog.getByRole('button', { name: R.copy, exact: true }).click();
    await expect(dialog.getByRole('status')).toHaveText(R.copied);
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(EMAIL);
  });

  test('1280 px: with no clipboard permission, Copy address says it did not work and the address stays visible', async ({ browser, browserName }) => {
    test.skip(browserName !== 'chromium', 'the clipboard permissions are Chromium\'s');
    const { page } = await openAt(browser, 1280, 800);
    // Refused outright, whatever the browser's own prompt would do.
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => Promise.reject(new DOMException('denied', 'NotAllowedError')) } });
    });
    await trigger(page).click();
    const dialog = dialogOf(page);
    await dialog.getByRole('button', { name: R.copy, exact: true }).click();
    await expect(dialog.getByRole('status')).toContainText(R.copyFailed);
    await expect(dialog).toContainText(EMAIL);
  });

  test('the platform administrator has no "Report a problem" anywhere on the page', async ({ browser }) => {
    const context = await browser.newContext({ storageState: adminSeat().storageStatePath, viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    await page.goto('/admin/accounts');
    await expect(page.locator('nav.shell-rail')).toBeAttached();
    await expect(page.getByRole('button', { name: R.trigger, includeHidden: true })).toHaveCount(0);
    await expect(page.getByText(R.trigger)).toHaveCount(0);
    await expect(page.getByRole('dialog', { name: R.title, includeHidden: true })).toHaveCount(0);
  });
});
