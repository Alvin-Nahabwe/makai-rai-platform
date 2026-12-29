import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import type { OrgRole } from '@prisma/client';
import { test, expect, type Locator, type Page } from '@playwright/test';
import { testDb } from '../__tests__/helpers/db';
import { sealStageReview } from '../lib/data/seals';
import { DOCUMENTS_COPY } from '../lib/documents/copy';
import { DECISION_FORM_COPY } from '../lib/decision/form/copy';
import { expectNoSeriousA11yViolations } from './helpers/a11y';
import { closeOpenedContexts } from './helpers/contexts';
import { org, seat, signIn } from './helpers/s18';
import { backToQuestion, draftValues, expectMovedOn, fillValid, newProject, openQuestion, seatRequest } from './helpers/session';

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
/** With PARTS_SHOTS set to a folder, pictures of one part of the page at the two widths of the sketches, in a window tall enough for all of it. */
async function shoot(page: Page, what: Locator, name: string): Promise<void> {
  const dir = process.env.PARTS_SHOTS;
  if (!dir) return;
  const before = page.viewportSize()!;
  for (const width of [1280, 375]) { await page.setViewportSize({ width, height: 5000 }); await what.screenshot({ path: `${dir}/${name}-${width}.png` }); }
  await page.setViewportSize(before);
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
  await shoot(page, page.locator('[data-region="answer-form"]'), 'form-concern');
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

test('a draft typed under other questions says what they no longer ask for, keeps it to copy, and saves the rest', async ({ page, baseURL }) => {
  const sent = sentParts(page);
  await openQuestion(page, 'assessor', 'Q-IP-04', baseURL!);
  await pick(page, 'Done').check();
  await pick(page, CONCERN).check();
  await box(page, THRESHOLD).fill('A gap of 5 percentage points');
  await fillValid(page, { reason: 'Compared by age group.' });
  await expect.poll(async () => JSON.stringify(await draftValues(page))).toContain('A gap of 5 percentage points');
  // As another version of the question would have left it: a result with another code, and a box this version does not have.
  await page.evaluate(() => {
    for (const key of Object.keys(localStorage).filter((k) => k.startsWith('makrai.draft.v1:'))) {
      const d = JSON.parse(localStorage.getItem(key)!);
      d.value = { ...d.value, contentSemver: '0.0.7-fixture', parts: { codes: { result: 'gap' }, texts: { ...d.value.parts.texts, in_place: 'Checked each month\nby the clinical lead' } } };
      localStorage.setItem(key, JSON.stringify(d));
    }
  });
  await page.reload();
  const said = page.locator('[data-changed-under]');
  await expect(said).toContainText(`The choice under “${RESULT}” was taken out when the question changed.`);
  await expect(said).toContainText('A box that was filled in is no longer in the question, so its text is not part of this answer.');
  const gone = page.getByRole('group', { name: RESULT }).getByText('The earlier choice was taken out when the question changed. Choose the one that fits now.');
  await expect(gone).toBeVisible();
  await expect(said).toContainText('by the clinical lead');
  await expect(box(page, THRESHOLD)).toHaveValue('A gap of 5 percentage points');
  await expect(pick(page, CONCERN)).not.toBeChecked();
  await shoot(page, page.locator('[data-region="answer-form"]'), 'form-changed-since');
  expect(await sideways(page)).toBe(0);
  await pick(page, CONCERN).check();
  await expect(gone).toHaveCount(0);
  await expect(said).not.toContainText('The choice under');
  await saveButton(page).click();
  await expectMovedOn(page, 'Q-IP-04');
  expect(sent).toEqual([{ codes: { result: 'concern' }, texts: { threshold: 'A gap of 5 percentage points' } }]);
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
  await expect(page.getByRole('status').filter({ hasText: C.arrived(MISSING) })).toHaveCount(1);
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

/** Posts as this seat, in its own session. */
async function api<T>(baseURL: string, role: OrgRole, path: string, data: Record<string, unknown>): Promise<T> {
  const ctx = await seatRequest(baseURL, role);
  try {
    const res = await ctx.post(`/api/v1/orgs/${org.slug}${path}`, { data: { requestId: randomUUID(), ...data } });
    if (!res.ok()) throw new Error(`${path} answered ${res.status()}: ${await res.text()}`);
    return (await res.json()) as T;
  } finally {
    await ctx.dispose();
  }
}
/**
 * A stage review sealed while 0.0.3-fixture ran, whose questions have no parts: the answer and the seal are made here, by the
 * application's own seal function on that version's content, because one server runs one version.
 */
async function sealedBefore(baseURL: string, projectId: string): Promise<string> {
  const orgId = (await testDb.organization.findUniqueOrThrow({ where: { slug: org.slug }, select: { id: true } })).id;
  const owner = seat('owner');
  const userId = (await testDb.user.findUniqueOrThrow({ where: { email: owner.email }, select: { id: true } })).id;
  await testDb.decisionVersion.create({ data: {
    orgId, projectId, stage: 'in-processing', questionId: 'Q-IP-04', contentVersionId: 'fv_fixture_0_0_3', versionNumber: 1, baseVersionNumber: null, status: 'done', scopeAnswer: null,
    optionsInPlace: [], reasonCode: null, reason: 'Measured in December.', decidedByUserId: userId, declaredOn: new Date('2026-12-01T00:00:00Z'), declaredPrecision: 'day',
    enteredById: userId, enteredByRole: 'owner', requestId: randomUUID(), requestDigest: 'ab'.repeat(32),
  } });
  const { id } = await api<{ id: string }>(baseURL, 'admin', `/projects/${projectId}/reviews`, { stage: 'in-processing', preparedFor: null });
  const env = { seams: process.env.MAKRAI_TEST_SEAMS, root: process.env.MAKRAI_CONTENT_ROOT };
  process.env.MAKRAI_TEST_SEAMS = '1';
  process.env.MAKRAI_CONTENT_ROOT = join(process.cwd(), '__tests__', 'fixtures', 'content', 'running-0.0.3');
  try {
    await sealStageReview({ orgId, userId, role: 'owner' } as never, { userId, role: 'owner' }, { requestId: randomUUID(), projectId, reviewId: id }, 'cd'.repeat(32));
  } finally {
    if (env.seams === undefined) delete process.env.MAKRAI_TEST_SEAMS; else process.env.MAKRAI_TEST_SEAMS = env.seams;
    if (env.root === undefined) delete process.env.MAKRAI_CONTENT_ROOT; else process.env.MAKRAI_CONTENT_ROOT = env.root;
  }
  return id;
}

test('a card made from an answer with parts prints them, and the form changes its boxes with the seal that is chosen', async ({ page, baseURL }) => {
  test.setTimeout(120_000);
  const project = await newProject(baseURL!);
  const review = await sealedBefore(baseURL!, project);
  await openQuestion(page, 'owner', 'Q-IP-04', baseURL!, project);
  await pick(page, 'Done').check();
  await pick(page, CONCERN).check();
  await box(page, THRESHOLD).fill('A gap of 5 percentage points');
  await fillValid(page, { reason: 'Measured again.' });
  await saveButton(page).click();
  await expectMovedOn(page, 'Q-IP-04');
  await api(baseURL!, 'owner', `/projects/${project}/reviews/${review}/seals`, {});

  await signIn(page, 'owner');
  const documents = `/orgs/${org.slug}/projects/${project}/reviews/${review}/documents`;
  const seal = page.getByLabel(DOCUMENTS_COPY.form.sealLabel);
  const choose = async (n: number) => { await page.goto(documents); await page.getByRole('radio', { name: 'Model card' }).check(); await seal.selectOption({ index: 2 - n }); };
  const preview = async (): Promise<string> => { await page.getByRole('button', { name: 'Preview document' }).click(); return (await page.locator('.document-preview').innerText()).replace(/\s+/g, ' '); };

  await choose(2);
  await expect(page.getByRole('textbox', { name: 'Licence' })).toHaveCount(0);
  await box(page, 'Where the model can be used').fill('Mulago only');
  await seal.selectOption({ index: 1 });
  await expect(box(page, 'Where the model can be used')).toHaveCount(0);
  await expect(page.locator('.documents-summary')).toContainText('going by seal 1');
  await box(page, 'Licence').fill('CC BY 4.0');
  const older = await preview();
  expect(older).toContain('CC BY 4.0');
  for (const s of ['Mulago only', 'What the comparison showed']) expect(older).not.toContain(s);

  await page.getByRole('button', { name: DOCUMENTS_COPY.preview.back }).click();
  await seal.selectOption({ index: 0 });
  await expect(box(page, 'Where the model can be used')).toHaveValue('Mulago only');
  const newer = await preview();
  for (const s of ['Mulago only', 'What the comparison showed: The team saw a difference that concerns it.', 'What would have concerned the team: A gap of 5 percentage points',
    'This version does not ask which groups were compared.']) expect(newer).toContain(s);
  expect(newer).not.toContain('CC BY 4.0');
  await expectNoSeriousA11yViolations(page, 'the preview of a card with parts');
  await shoot(page, page.locator('.document-preview'), 'card');
});
