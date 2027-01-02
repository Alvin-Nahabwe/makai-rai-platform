import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import type { OrgRole } from '@prisma/client';
import { test, expect, type Locator, type Page } from '@playwright/test';
import { testDb } from '../__tests__/helpers/db';
import { sealStageReview } from '../lib/data/seals';
import { DOCUMENTS_COPY } from '../lib/documents/copy';
import { PART_ROWS_COPY } from '../lib/question/parts/copy';
import { DECISION_FORM_COPY } from '../lib/decision/form/copy';
import { QUESTION_COPY } from '../lib/question/copy';
import { expectNoSeriousA11yViolations } from './helpers/a11y';
import { closeOpenedContexts } from './helpers/contexts';
import { org, seat, signIn } from './helpers/s18';
import { actAsSeat, backToQuestion, draftValues, expectMovedOn, fillValid, goToParts, historyPath, newProject, openQuestion, questionPath, seatRequest, stagePath } from './helpers/session';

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
  await goToParts(page);
  await expect(pick(page, CONCERN)).toBeChecked();
  await expect(box(page, THRESHOLD)).toHaveValue('A gap of 5 percentage points');
});

test('the boxes of a saved answer are fetched at the first scroll, before they are on the screen', async ({ page, baseURL }) => {
  const project = await openQuestion(page, 'assessor', 'Q-PP-16', baseURL!);
  await pick(page, 'Partly').check();
  await pick(page, CONCERN).check();
  await fillValid(page, { status: null });
  await saveButton(page).click();
  await expectMovedOn(page, 'Q-PP-16');
  // The next page opens for a person who has not pressed anything: Playwright's own checks of a page would count as a press.
  await page.addInitScript(() => { Object.defineProperty(navigator, 'userActivation', { value: { hasBeenActive: false } }); });
  await backToQuestion(page, project, 'Q-PP-16');
  const waiting = page.locator('.answer-parts__waiting');
  await expect(waiting).toHaveCount(1);
  await expect(waiting).not.toBeInViewport();
  // A file fetched in this moment would have come by now.
  await page.waitForLoadState('networkidle');
  await expect(waiting, 'not fetched while nobody scrolls').toHaveCount(1);
  await page.mouse.move(640, 400);
  await page.mouse.wheel(0, 20);
  await expect(parts(page).getByRole('group', { name: RESULT })).toHaveCount(1);
  await expect(parts(page).first(), 'there before the person is').not.toBeInViewport();
  await expect(pick(page, CONCERN)).toBeChecked();
});

test('a reload brings the typed parts back from this browser', async ({ page, baseURL }) => {
  await openQuestion(page, 'assessor', 'Q-IP-04', baseURL!);
  await pick(page, 'Done').check();
  await pick(page, TOO_LITTLE).check();
  await box(page, MISSING).fill('only 3 recordings');
  await expect.poll(async () => (await draftValues(page)).join()).toContain('only 3 recordings');
  await page.reload();
  await goToParts(page);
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
  await goToParts(page);
  const said = page.locator('[data-changed-under]');
  await expect(said).toContainText(`The choice under "${RESULT}" was taken out when the question changed.`);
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
  await goToParts(page);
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
/** A "Yes" to Q-IP-04 given while 0.0.3-fixture ran, which asked for no parts. Made here, because one server runs one version. */
async function answeredBefore(projectId: string): Promise<{ orgId: string; userId: string }> {
  const orgId = (await testDb.organization.findUniqueOrThrow({ where: { slug: org.slug }, select: { id: true } })).id;
  const userId = (await testDb.user.findUniqueOrThrow({ where: { email: seat('owner').email }, select: { id: true } })).id;
  await testDb.decisionVersion.create({ data: {
    orgId, projectId, stage: 'in-processing', questionId: 'Q-IP-04', contentVersionId: 'fv_fixture_0_0_3', versionNumber: 1, baseVersionNumber: null, status: 'done', scopeAnswer: null,
    optionsInPlace: [], reasonCode: null, reason: 'Measured in December.', decidedByUserId: userId, declaredOn: new Date('2026-12-01T00:00:00Z'), declaredPrecision: 'day',
    enteredById: userId, enteredByRole: 'owner', requestId: randomUUID(), requestDigest: 'ab'.repeat(32),
  } });
  return { orgId, userId };
}
/**
 * A stage review sealed while 0.0.3-fixture ran, whose questions have no parts: the answer and the seal are made here, by the
 * application's own seal function on that version's content, because one server runs one version.
 */
async function sealedBefore(baseURL: string, projectId: string): Promise<string> {
  const { orgId, userId } = await answeredBefore(projectId);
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
  await goToParts(page);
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

const wide = [[1280, 'light'], [375, 'dark']] as const;
/** One reading place at both widths, one of them in the dark theme: no accessibility fault and nothing to scroll sideways, with its pictures. */
async function lookAt(page: Page, what: Locator, name: string): Promise<void> {
  const before = page.viewportSize()!;
  for (const [width, colorScheme] of wide) {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ colorScheme });
    await expect(what).toBeVisible();
    await expectNoSeriousA11yViolations(page, `${name}, ${colorScheme}, ${width}`);
    expect(await sideways(page), `${name} at ${width}`).toBeLessThanOrEqual(0);
  }
  await page.emulateMedia({ colorScheme: 'light' });
  await page.setViewportSize(before);
  await shoot(page, what, name);
}
const RESULT_LABEL = 'What the comparison showed';

test('an answer from before the parts is marked until it is saved again, and its history adds nothing to it', async ({ page, baseURL }) => {
  test.setTimeout(150_000);
  const project = await newProject(baseURL!);
  await answeredBefore(project);
  const stage = page.locator('main');
  const report = `/orgs/${org.slug}/projects/${project}/report`;

  await actAsSeat(page, 'viewer');
  await page.goto(questionPath(project, 'Q-IP-04'));
  await expect(page.locator('[data-new-parts]')).toContainText(QUESTION_COPY.newParts.reader);
  await expect(stage).not.toContainText(RESULT_LABEL);

  await openQuestion(page, 'owner', 'Q-IP-04', baseURL!, project);
  await expect(page.locator('[data-new-parts]')).toContainText(QUESTION_COPY.newParts.writer);
  await lookAt(page, page.locator('.question-frame, main').first(), 'old-answer');
  await page.goto(stagePath(project, 'in-processing'));
  const row = page.getByRole('listitem').filter({ hasText: 'Q-IP-04' }).first();
  await expect(row).toContainText('result not recorded');
  await shoot(page, row, 'stage-row');
  await page.goto(report);
  await expect(stage).toContainText(`${RESULT_LABEL}: Not recorded`);

  await page.goto(questionPath(project, 'Q-IP-04'));
  await goToParts(page);
  await pick(page, CONCERN).check();
  await box(page, THRESHOLD).fill('A gap of 5 percentage points');
  await saveButton(page).click();
  await expectMovedOn(page, 'Q-IP-04');
  await page.goto(questionPath(project, 'Q-IP-04'));
  await expect(page.locator('[data-new-parts]')).toHaveCount(0);
  await page.goto(stagePath(project, 'in-processing'));
  await expect(page.getByRole('listitem').filter({ hasText: 'Q-IP-04' }).first()).not.toContainText('result not recorded');

  await page.goto(historyPath(project, 'Q-IP-04'));
  const [two, one] = [2, 1].map((n) => page.locator(`[data-version-number="${n}"]`));
  await expect(two).toContainText('A gap of 5 percentage points');
  await expect(two).toContainText(CONCERN);
  await expect(one).toContainText('Measured in December.');
  for (const s of [RESULT_LABEL, 'Not recorded']) await expect(one).not.toContainText(s);
  await lookAt(page, stage, 'history');

  await page.goto(report);
  await expect(stage).toContainText(`${RESULT_LABEL}: The team saw a difference that concerns it.`);
  await lookAt(page, page.locator('#report-summary'), 'report');
  const { id } = await api<{ id: string }>(baseURL!, 'admin', `/projects/${project}/reviews`, { stage: 'in-processing', preparedFor: null });
  await page.goto(`/orgs/${org.slug}/projects/${project}/reviews/${id}/seal`);
  await expect(stage).toContainText('Answers that report a problem: 1');
  await expect(stage).toContainText('Results not recorded: 0');

  await actAsSeat(page, 'viewer');
  await page.goto(questionPath(project, 'Q-IP-04'));
  const card = page.locator('.answer-rows');
  await expect(card).toContainText(CONCERN);
  await expect(card).toContainText('A gap of 5 percentage points');
  await lookAt(page, page.locator('.reading-decision').first(), 'reading');
});

test('the groups are typed in rows, and a document prints neither the number nor the figure of a small one', async ({ page, baseURL }) => {
  const [Q, C] = ['Q-PP-18', DECISION_FORM_COPY.groups];
  const project = await openQuestion(page, 'owner', Q, baseURL!);
  await fillValid(page, { reason: 'Compared by sex and by refugee status.' });
  const row = (n: number) => page.getByRole('group', { name: C.row(n), exact: true });
  const fill = async (n: number, group: string, cases: string, figure: string) => {
    await row(n).getByLabel(C.group, { exact: true }).fill(group);
    await row(n).getByLabel(C.cases).fill(cases);
    await row(n).getByLabel(C.figure).fill(figure);
  };
  await fill(1, 'Women', 'about 100', 'sensitivity 0.81');
  await page.getByRole('button', { name: C.add }).press('Enter');
  await expect(row(2).getByLabel(C.group, { exact: true })).toBeFocused();
  await fill(2, 'Refugees', '7', 'sensitivity 0.42');
  await expect(row(2).getByText(C.small('Refugees'))).toBeVisible();
  await lookAt(page, page.locator('.group-rows'), 'groups');
  await saveButton(page).click();
  await expect(page.locator('.group-rows .ui-field__error')).toContainText('about 100');
  await expect(row(1).getByLabel(C.cases)).toHaveAttribute('aria-invalid', 'true');
  await lookAt(page, page.locator('.group-rows'), 'groups-error');
  await row(1).getByLabel(C.cases).fill('1,204');
  await saveButton(page).click();
  await expectMovedOn(page, Q);
  await page.goto(questionPath(project, Q));
  await goToParts(page);
  await expect(row(1).getByLabel(C.cases)).toHaveValue('1204');
  await expect(row(2).getByLabel(C.figure)).toHaveValue('sensitivity 0.42');
  await page.goto(historyPath(project, Q));
  await expect(page.locator('[data-version-number="1"]')).toContainText('Refugees (7 cases): sensitivity 0.42');
  await lookAt(page, page.locator('[data-version-number="1"]'), 'groups-history');
  const report = await page.request.get(`/orgs/${org.slug}/projects/${project}/report`).then((r) => r.text());
  expect(report).toContain('Women (1204 cases): sensitivity 0.81');
  expect(report).toContain('Refugees (fewer than 10 cases): figure not printed');
  expect(report).not.toContain('0.42');
});

test("the ticks of a list are read back in the reader's card and in the history, and two sets of them are told apart", async ({ page, baseURL }) => {
  const Q = 'Q-PP-17';
  const project = await openQuestion(page, 'assessor', Q, baseURL!);
  const names = await page.locator('input[id^="decision-option-"]').evaluateAll((all) => all.map((e) => (e.closest('label') ?? document.querySelector(`label[for="${e.id}"]`))!.textContent!.trim()));
  await fillValid(page, { reason: 'Looked at two of them.' });
  await page.locator('#decision-option-1').check();
  await api(baseURL!, 'owner', `/projects/${project}/decisions`, {
    stage: 'pre-processing', questionId: Q, baseVersionNumber: null, contentSemver: '0.0.5-fixture', status: 'done', scopeAnswer: null, optionsInPlace: [names[0]], reasonCode: null, reason: 'Looked at one.',
    decidedBy: { kind: 'outside_role', role: 'supervisor' }, declaredDate: '2026-12-01', evidenceIds: [], parts: { codes: {}, texts: {} },
  });
  await saveButton(page).click();
  const view = page.locator('[data-region="conflict"]');
  await expect(view.locator('[data-differs]').filter({ hasText: PART_ROWS_COPY.ticked })).toHaveText([new RegExp(names[0]), new RegExp(names[1])]);
  await lookAt(page, view, 'conflict-ticks');
  await page.goto(historyPath(project, Q));
  await expect(page.locator('[data-version-number="1"]')).toContainText(`${PART_ROWS_COPY.ticked}${names[0]}`);
  await actAsSeat(page, 'viewer');
  await page.goto(questionPath(project, Q));
  await expect(page.locator('.answer-rows')).toContainText(names[0]);
  await lookAt(page, page.locator('.reading-decision').first(), 'reading-ticks');
});

/** The assessor's answer with parts, refused because the owner saved first. */
async function conflict(page: Page, baseURL: string, before?: () => Promise<void>): Promise<string> {
  const project = await openQuestion(page, 'assessor', 'Q-IP-04', baseURL);
  await fillValid(page, { reason: 'Compared by sex and age.' });
  await pick(page, TOO_LITTLE).check();
  await box(page, MISSING).fill('Only 9 people were over 60.');
  await api(baseURL, 'owner', `/projects/${project}/decisions`, {
    stage: 'in-processing', questionId: 'Q-IP-04', baseVersionNumber: null, contentSemver: '0.0.5-fixture', status: 'done', scopeAnswer: null, optionsInPlace: [], reasonCode: null, reason: 'Compared by sex.',
    decidedBy: { kind: 'outside_role', role: 'supervisor' }, declaredDate: '2026-12-01', evidenceIds: [], parts: { codes: { result: 'concern' }, texts: { threshold: 'A gap of 5 percentage points' } },
  });
  await before?.();
  await saveButton(page).click();
  await expect(page.getByRole('heading', { name: DECISION_FORM_COPY.conflict.heading })).toBeFocused();
  return project;
}

test('a conflict shows the parts of both versions and marks the lines that differ', async ({ page, baseURL }) => {
  await conflict(page, baseURL!);
  const view = page.locator('[data-region="conflict"]');
  for (const s of [CONCERN, 'A gap of 5 percentage points', TOO_LITTLE, 'Only 9 people were over 60.', 'Not recorded']) await expect(view).toContainText(s);
  await expect(view.locator('[data-differs]').filter({ hasText: RESULT_LABEL })).toHaveCount(2);
  await expect(view.locator('[data-differs]').filter({ hasText: 'Evidence' })).toHaveCount(0);
  await lookAt(page, view, 'conflict');
  await page.getByRole('button', { name: DECISION_FORM_COPY.conflict.saveMine }).click();
  await expectMovedOn(page, 'Q-IP-04');
});

test('a conflict whose view cannot be loaded says so, and the person goes on with their answer', async ({ page, baseURL }) => {
  await conflict(page, baseURL!, async () => { await page.route('**/_next/static/chunks/**', (r) => r.abort()); });
  const view = page.locator('[data-region="conflict"]');
  await expect(view).toContainText('could not be shown side by side');
  await expect(view.getByRole('link', { name: DECISION_FORM_COPY.conflict.notShownHistory })).toHaveAttribute('href', /\/questions\/Q-IP-04\/history$/);
  await lookAt(page, view, 'conflict-not-shown');
  await page.unroute('**/_next/static/chunks/**');
  await page.getByRole('button', { name: DECISION_FORM_COPY.conflict.editMine }).click();
  await expect(box(page, MISSING)).toHaveValue('Only 9 people were over 60.');
  await saveButton(page).click();
  await expectMovedOn(page, 'Q-IP-04');
});

test('a table pasted from a spreadsheet fills the rows, and Enter in a row saves nothing', async ({ page, context, baseURL }) => {
  const [Q, C] = ['Q-PP-18', DECISION_FORM_COPY.groups];
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const project = await openQuestion(page, 'owner', Q, baseURL!);
  await fillValid(page, { reason: 'Compared by sex and by refugee status.' });
  const row = (n: number) => page.getByRole('group', { name: C.row(n), exact: true });
  await row(1).getByLabel(C.group, { exact: true }).focus();
  await page.evaluate(() => navigator.clipboard.writeText('Women\t412\t0.91\nMen\t530\t0.88\nRefugees\t7\t0.42\n'));
  await page.keyboard.press('ControlOrMeta+V');
  await expect(row(3).getByLabel(C.group, { exact: true })).toBeFocused();
  await expect(row(2).getByLabel(C.cases)).toHaveValue('530');
  await expect(row(3).getByLabel(C.figure)).toHaveValue('0.42');
  await expect(row(3).getByText(C.small('Refugees'))).toBeVisible();
  await expect(page.getByRole('group', { name: C.row(4), exact: true })).toHaveCount(0);
  // A single value goes into its box.
  await page.evaluate(() => navigator.clipboard.writeText('0.90'));
  await row(1).getByLabel(C.figure).fill('');
  await page.keyboard.press('ControlOrMeta+V');
  await expect(row(1).getByLabel(C.figure)).toHaveValue('0.90');
  await page.keyboard.press('Enter');
  await expect(row(2).getByLabel(C.group, { exact: true })).toBeFocused();
  await row(3).getByLabel(C.figure).press('Enter');
  await expect(page.getByRole('button', { name: C.add })).toBeFocused();
  const history = await page.request.get(historyPath(project, Q)).then((r) => r.text());
  expect(history).not.toContain('data-decision-version');
  await saveButton(page).click();
  await expectMovedOn(page, Q);
});

test('boxes that cannot be loaded say so, the answer can be saved without them, and trying again brings them', async ({ page, baseURL }) => {
  const C = DECISION_FORM_COPY.parts;
  const project = await openQuestion(page, 'owner', 'Q-IP-04', baseURL!);
  // First held back, then refused.
  let refuse = (): void => {};
  const held = new Promise<void>((done) => { refuse = done; });
  await page.route('**/_next/static/chunks/**', async (r) => { await held; await r.abort(); });
  await fillValid(page, { reason: 'Compared by sex.' });
  const boxes = page.locator('.answer-parts');
  await expect(boxes).toHaveText(C.loading);
  await lookAt(page, boxes, 'boxes-loading');
  refuse();
  await expect(boxes).toContainText(C.notLoaded);
  await expect(page.locator('#decision-reason')).toHaveValue('Compared by sex.');
  await lookAt(page, boxes, 'boxes-not-loaded');
  await page.unroute('**/_next/static/chunks/**');
  await boxes.getByRole('button', { name: C.tryAgain }).click();
  await expect(page.getByRole('heading', { name: C.heading })).toBeVisible();
  await saveButton(page).click();
  await expectMovedOn(page, 'Q-IP-04');

  await page.goto(questionPath(project, 'Q-PO-01'));
  await page.route('**/_next/static/chunks/**', (r) => r.abort());
  await fillValid(page, { reason: 'Checked each month.' });
  await expect(page.locator('.answer-parts')).toContainText(C.notLoaded);
  await saveButton(page).click();
  await expect(page.locator('body')).toContainText('Saved');
  await page.unroute('**/_next/static/chunks/**');
  await page.goto(historyPath(project, 'Q-PO-01'));
  await expect(page.locator('[data-version-number="1"]')).toContainText('Checked each month.');
});
