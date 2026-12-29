import { test, expect, type Page } from '@playwright/test';
import { DECISION_FORM_COPY } from '../lib/decision/form/copy';
import { expectNoSeriousA11yViolations } from './helpers/a11y';
import { closeOpenedContexts } from './helpers/contexts';
import { backToQuestion, draftValues, expectMovedOn, fillValid, newProject, openQuestion } from './helpers/session';

/**
 * The parts of an answer on the question page, in the browser (FR-DEC-01). The server must run 0.0.5-fixture: run this file alone with
 * `E2E_CONTENT=parts` (playwright.config.ts). Under any other content no question has parts, so it is skipped with that reason.
 *
 * 0.0.5-fixture: Q-IP-04 asks for the result, what was missing and the threshold; Q-PP-16, a checklist, for five parts; Q-PO-01 for
 * what is in place and the basis; Q-IP-05 for none.
 */
test.skip(process.env.E2E_CONTENT !== 'parts', 'needs E2E_CONTENT=parts (a server running 0.0.5-fixture); run this file alone with it set');
test.afterEach(closeOpenedContexts);

const C = DECISION_FORM_COPY.parts;
const RESULT = 'What did the comparison show?';
const MISSING = 'What was missing for a firm answer?';
const THRESHOLD = 'What size of difference would have concerned you?';
const CONCERN = 'A difference that concerns us';
const TOO_LITTLE = 'Too little information to say';
const parts = (page: Page) => page.locator('.answer-parts');
const box = (page: Page, name: string) => page.getByRole('textbox', { name });
const pick = (page: Page, name: string) => page.getByRole('radio', { name, exact: true });
const saveButton = (page: Page) => page.getByRole('button', { name: 'Save decision' });
/** The parts of each save the page sends; `null` for a save without the key. */
function sentParts(page: Page): unknown[] {
  const sent: unknown[] = [];
  page.on('request', (r) => {
    if (r.method() === 'POST' && /\/decisions$/.test(new URL(r.url()).pathname)) sent.push((r.postDataJSON() as { parts?: unknown }).parts ?? null);
  });
  return sent;
}
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test('the parts show under "Yes" and "Partly", keep what was typed under another answer, and are saved and shown again', async ({ page, baseURL }) => {
  const sent = sentParts(page);
  const project = await openQuestion(page, 'assessor', 'Q-IP-04', baseURL!);
  await expect(parts(page)).toHaveCount(0);
  for (const status of ['Done', 'Partly']) { await pick(page, status).check(); await expect(parts(page).getByRole('group', { name: RESULT })).toBeVisible(); }
  await expect(box(page, MISSING)).toHaveCount(0);

  await pick(page, TOO_LITTLE).check();
  await box(page, MISSING).fill('only 3 recordings');
  await box(page, THRESHOLD).fill('A gap of 5 percentage points');
  await pick(page, CONCERN).check();
  await expect(box(page, MISSING)).toHaveCount(0);
  await pick(page, TOO_LITTLE).check();
  await expect(box(page, MISSING)).toHaveValue('only 3 recordings');

  // Another answer hides them and does not lose them.
  await pick(page, 'Not yet').check();
  await expect(parts(page)).toHaveCount(0);
  await pick(page, 'Done').check();
  await expect(box(page, MISSING)).toHaveValue('only 3 recordings');

  await pick(page, CONCERN).check();
  await fillValid(page, { reason: 'Children were misheard twice as often as adults.' });
  await saveButton(page).click();
  await expectMovedOn(page, 'Q-IP-04');
  expect(sent).toEqual([{ codes: { result: 'concern' }, texts: { threshold: 'A gap of 5 percentage points' } }]);

  await backToQuestion(page, project, 'Q-IP-04');
  await expect(pick(page, CONCERN)).toBeChecked();
  await expect(box(page, THRESHOLD)).toHaveValue('A gap of 5 percentage points');
});

test('a reload brings the typed parts back from this browser', async ({ page, baseURL }) => {
  await openQuestion(page, 'assessor', 'Q-IP-04', baseURL!);
  await pick(page, 'Done').check();
  await pick(page, TOO_LITTLE).check();
  await box(page, MISSING).fill('only 3 recordings');
  await expect.poll(async () => (await draftValues(page)).join()).toContain('only 3 recordings');
  await page.reload();
  await expect(box(page, MISSING)).toHaveValue('only 3 recordings');
  await expect(pick(page, TOO_LITTLE)).toBeChecked();
});

test('by keyboard at 375 px: a text over the limit is refused at its box, nothing is saved by half, and the corrected answer goes', async ({ page, baseURL }) => {
  const sent = sentParts(page);
  await page.setViewportSize({ width: 375, height: 812 });
  const project = await newProject(baseURL!);
  await openQuestion(page, 'assessor', 'Q-IP-04', baseURL!, project);
  await pick(page, 'Done').focus();
  await page.keyboard.press('Space');
  // From the reason, the parts are next in order: the result's group, then the threshold.
  await page.locator('#decision-reason').focus();
  await page.keyboard.press('Tab');
  await expect(pick(page, 'No difference that concerns us')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(pick(page, CONCERN)).toBeChecked();
  await page.keyboard.press('ArrowDown');
  await expect(pick(page, TOO_LITTLE)).toBeChecked();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: C.clearOf(RESULT) })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(box(page, MISSING), 'the box that arrived is next').toBeFocused();
  await expect(parts(page).getByRole('status')).toHaveText(C.arrived(MISSING));
  await page.keyboard.press('Tab');
  await expect(box(page, THRESHOLD)).toBeFocused();
  await box(page, THRESHOLD).fill('x'.repeat(4001));
  await saveButton(page).focus();
  await page.keyboard.press('Enter');

  const summary = page.locator('[data-error-summary]');
  await expect(summary.locator('p').first()).toBeFocused();
  expect(sent, 'nothing was sent').toEqual([]);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(box(page, THRESHOLD)).toBeFocused();
  await expect(box(page, THRESHOLD)).toHaveAccessibleDescription(/The limit is 4,000\./);
  expect(await sideways(page), 'nothing scrolls sideways').toBeLessThanOrEqual(0);
  await box(page, THRESHOLD).fill('5 points');
  await saveButton(page).focus();
  await page.keyboard.press('Enter');
  await expectMovedOn(page, 'Q-IP-04');
  expect(sent).toEqual([{ codes: { result: 'too_little' }, texts: { threshold: '5 points' } }]);
});

test('clearing a choice empties it, keeps focus in its group, and saves without it', async ({ page, baseURL }) => {
  const sent = sentParts(page);
  await openQuestion(page, 'assessor', 'Q-PO-01', baseURL!);
  await pick(page, 'Done').check();
  await pick(page, 'Our own statement').check();
  await page.getByRole('button', { name: C.clearOf('What does this answer rest on?') }).click();
  await expect(pick(page, 'Our own statement')).toBeFocused();
  await expect(pick(page, 'Our own statement')).not.toBeChecked();
  await fillValid(page);
  await saveButton(page).click();
  await expectMovedOn(page, 'Q-PO-01');
  expect(sent).toEqual([{ codes: {}, texts: {} }]);
});

test('a checklist keeps its ticks and its parts apart', async ({ page, baseURL }) => {
  const project = await openQuestion(page, 'assessor', 'Q-PP-16', baseURL!);
  const sent = sentParts(page);
  await pick(page, 'Partly').check();
  await expect(parts(page), 'also with nothing ticked').toBeVisible();
  const ticks = page.locator('.decision-fields__checklist').getByRole('checkbox');
  await ticks.nth(0).check();
  await ticks.nth(1).check();
  await pick(page, CONCERN).check();
  await ticks.nth(1).uncheck();
  await expect(pick(page, CONCERN)).toBeChecked();
  await fillValid(page, { status: null });
  await saveButton(page).click();
  await expectMovedOn(page, 'Q-PP-16');
  expect(sent).toEqual([{ codes: { result: 'concern' }, texts: {} }]);
  await backToQuestion(page, project, 'Q-PP-16');
  await expect(ticks.nth(0)).toBeChecked();
  await expect(pick(page, CONCERN)).toBeChecked();
});

test('a question without parts sends no parts', async ({ page, baseURL }) => {
  const sent = sentParts(page);
  await openQuestion(page, 'assessor', 'Q-IP-05', baseURL!);
  await fillValid(page);
  await expect(parts(page)).toHaveCount(0);
  await saveButton(page).click();
  await expectMovedOn(page, 'Q-IP-05');
  expect(sent).toEqual([null]);
});

for (const scheme of ['light', 'dark'] as const) for (const width of [375, 1280]) {
  test(`no accessibility fault with every part shown, ${scheme}, ${width} px`, async ({ page, baseURL }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.setViewportSize({ width, height: 900 });
    await openQuestion(page, 'assessor', 'Q-PP-16', baseURL!);
    await pick(page, 'Done').check();
    await pick(page, TOO_LITTLE).check();
    await expect(box(page, MISSING)).toBeVisible();
    await expectNoSeriousA11yViolations(page, `S-12 with parts, ${scheme}, ${width}`);
    expect(await sideways(page)).toBeLessThanOrEqual(0);
    if (process.env.PARTS_SHOTS) await page.locator('[data-region="answer-form"]').screenshot({ path: `${process.env.PARTS_SHOTS}/checklist-${scheme}-${width}.png` });
  });
}
