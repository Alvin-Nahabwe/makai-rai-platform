import { randomUUID } from 'node:crypto';
import type { OrgRole } from '@prisma/client';
import { test, expect, type Page } from '@playwright/test';
import { testDb } from '../__tests__/helpers/db';
import { FORM_COPY } from '../lib/decision/form/page/copy';
import { EXCEPTION_COPY as X } from '../lib/findings/exception/copy';
import { EFFECTS_COPY } from '../lib/question/effects/copy';
import { LIMIT_COPY } from '../lib/question/limit/copy';
import { LIMIT_FORM_COPY as L } from '../lib/question/limit/form/copy';
import { STANDING_COPY } from '../lib/question/standing/copy';
import { expectNoSeriousA11yViolations } from './helpers/a11y';
import { closeOpenedContexts } from './helpers/contexts';
import { org } from './helpers/s18';
import { actAsSeat, expectMovedOn, goToParts, historyPath, newProject, openQuestion, questionPath, seatRequest, stageOf } from './helpers/session';

/**
 * The question form under content whose findings have types (FR-DEC-01, FR-FND-05), in the browser: the answer that a body waived it, an exception
 * beside an answer, and the question about a decision that stands. The server must run 0.0.8-fixture: run this file alone with `E2E_CONTENT=typed`.
 */
test.skip(process.env.E2E_CONTENT !== 'typed', 'needs E2E_CONTENT=typed (a server running 0.0.8-fixture); run this file alone with it set');
test.afterEach(closeOpenedContexts);

const WAIVED = 'No, a body waived it';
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
const answer = (baseURL: string, projectId: string, questionId: string, over: Record<string, unknown> = {}) => api(baseURL, 'owner', `/projects/${projectId}/decisions`, {
  stage: stageOf(questionId), questionId, contentSemver: '0.0.8-fixture', baseVersionNumber: null, status: 'not_yet', scopeAnswer: null, optionsInPlace: [], reasonCode: 'ny_planned_later',
  reason: 'Answered before.', decidedBy: { kind: 'outside_role', role: 'supervisor' }, declaredDate: '2026-10-12', evidenceIds: [], ...over,
});
const form = (page: Page) => page.locator('[data-region="answer-form"]');
const saveButton = (page: Page) => page.getByRole('button', { name: 'Save decision' });
const fillDate = async (page: Page, legend: string, day: string, month: string, year: string) => {
  const g = page.getByRole('group', { name: legend });
  await g.getByLabel('Day').fill(day); await g.getByLabel('Month').fill(month); await g.getByLabel('Year').fill(year);
};
/** With PARTS_SHOTS set to a folder, pictures of the form at the two widths of the sketches. */
async function shoot(page: Page, name: string): Promise<void> {
  const dir = process.env.PARTS_SHOTS;
  if (!dir) return;
  const before = page.viewportSize()!;
  for (const width of [1280, 375]) { await page.setViewportSize({ width, height: 5000 }); await form(page).screenshot({ path: `${dir}/${name}-${width}.png` }); }
  await page.setViewportSize(before);
}
/** No serious fault, and nothing that scrolls sideways, at a wide window and at the narrowest one. */
async function sound(page: Page, state: string): Promise<void> {
  const before = page.viewportSize()!;
  for (const width of [1280, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await expectNoSeriousA11yViolations(page, `${state} at ${width}`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `sideways at ${width}`).toBeLessThanOrEqual(0);
  }
  await page.setViewportSize(before);
}
async function fillBoxes(page: Page, covers: string = X.coversAll): Promise<void> {
  await page.getByLabel(X.body).fill('The research ethics committee');
  await page.getByLabel(X.coverage).fill('The recordings of 2024');
  await page.getByRole('group', { name: X.covers }).getByRole('radio', { name: covers, exact: true }).check();
  await fillDate(page, X.grantedOn, '1', '2', '2026'); await fillDate(page, X.lastDay, '31', '12', '2099');
}

test('a waiver is an answer of its own: refused until its boxes are filled, then saved and read by its own words', async ({ page, baseURL }) => {
  const project = await openQuestion(page, 'assessor', 'Q-PP-13', baseURL!);
  await expect(page.locator('[data-consequence]')).toContainText(EFFECTS_COPY.notChosen);
  await page.getByRole('radio', { name: WAIVED }).check();
  await expect(page.getByRole('group', { name: X.headingWaiver })).toBeVisible();
  await expect(page.getByLabel(/Main reason/)).toHaveCount(0);
  await shoot(page, 'form-waiver');
  await page.locator('#decision-reason').fill('The letter names the recordings of 2024.');
  await saveButton(page).click();
  // Each line of the summary leads to its box.
  const links = page.locator('[data-error-summary] a');
  await expect(links).toHaveCount(5);
  for (const i of [0, 1, 2, 3, 4]) { await links.nth(i).click(); expect(await page.evaluate(() => document.activeElement?.closest('[aria-labelledby="decision-exception-heading"]') !== null), `line ${i}`).toBe(true); }
  await shoot(page, 'form-waiver-refused');
  await sound(page, 'the waiver, refused');
  await fillBoxes(page);
  await expect(page.locator('[data-exception-will]')).toHaveText(X.willAll('31 Dec 2099', '1 Jan 2100'));
  await shoot(page, 'form-waiver-filled');
  await saveButton(page).click();
  await expectMovedOn(page, 'Q-PP-13');
  await expect(page.getByText(WAIVED, { exact: false }).first()).toBeVisible();
  await page.goto(historyPath(project, 'Q-PP-13'));
  await expect(page.locator('[data-version-number="1"]')).toContainText(WAIVED);
  // The saved waiver opens with its boxes as they were filled in.
  await page.goto(questionPath(project, 'Q-PP-13'));
  await goToParts(page);
  await expect(page.getByRole('radio', { name: WAIVED })).toBeChecked();
  await expect(page.getByLabel(X.coverage)).toHaveValue('The recordings of 2024');
});

test('an exception beside "Partly": opened, removed and opened by keyboard, with the letter from the answer\'s evidence', async ({ page, baseURL }) => {
  await openQuestion(page, 'assessor', 'Q-PP-14', baseURL!);
  await page.getByRole('radio', { name: 'Partly', exact: true }).check();
  const opener = page.getByRole('button', { name: X.open });
  await opener.focus(); await page.keyboard.press('Enter');
  await expect(page.getByLabel(X.body)).toBeFocused();
  await expect(page.getByText(X.noRecords)).toBeVisible();
  await page.getByRole('button', { name: X.remove }).click();
  await expect(opener).toBeFocused();
  await opener.click();
  await page.locator('#decision-reason').fill('Two of three clinics.');
  await fillBoxes(page, X.coversPart);
  await page.locator('input[type="file"]').setInputFiles({ name: 'letter.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF') });
  await page.getByLabel(X.letter).selectOption({ label: 'letter.pdf' });
  await shoot(page, 'form-exception-partly');
  await sound(page, 'an exception');
  const sent = page.waitForRequest((r) => r.method() === 'POST' && /\/decisions$/.test(new URL(r.url()).pathname));
  await saveButton(page).click();
  const body = (await sent).postDataJSON() as { evidenceIds: string[]; exception: Record<string, unknown> };
  expect(body.exception).toMatchObject({ body: 'The research ethics committee', covers: 'part', decidedOn: '2026-02-01', lastDay: '2099-12-31', evidenceId: body.evidenceIds[0] });
  await expectMovedOn(page, 'Q-PP-14');
});

test('an accepted problem: a new check asks whether it is worse, says what each reply does, and "no" leaves it accepted', async ({ page, baseURL }) => {
  const project = await newProject(baseURL!);
  const parts = { codes: { result: 'concern' }, texts: {} };
  await answer(baseURL!, project, 'Q-PP-18', { status: 'done', reasonCode: null, parts });
  const item = await testDb.findingLine.findFirstOrThrow({ where: { projectId: project, questionId: 'Q-PP-18' }, select: { id: true } });
  await api(baseURL!, 'owner', `/projects/${project}/item-decisions`, {
    kind: 'accepted', items: [{ itemId: item.id, answerNumber: 1 }], reason: 'We check by hand.', decidedBy: { kind: 'outside_role', role: 'supervisor' }, bearer: 'other_people', inCharge: 'The head of the clinic',
    onBehalfOf: 'The clinic', decidedOn: '2026-02-01', lastDay: '2099-06-01', reference: 'Minute 7', evidenceId: null,
  });
  await actAsSeat(page, 'assessor');
  await page.goto(questionPath(project, 'Q-PP-18'));
  await goToParts(page);
  const ask = page.getByRole('group', { name: STANDING_COPY.legend.worse });
  await expect(ask).toBeVisible();
  await expect(form(page)).toContainText('We check by hand.');
  await expect(page.locator('[data-region="beside"]')).toContainText('Accepted as a risk until 1 Jun 2099.');
  if (process.env.PARTS_SHOTS) for (const width of [1280, 375]) { await page.setViewportSize({ width, height: 3000 }); await page.screenshot({ path: `${process.env.PARTS_SHOTS}/page-standing-${width}.png`, fullPage: true }); }
  await shoot(page, 'form-standing');
  await sound(page, 'the question about a decision');
  await page.locator('#decision-reason').fill('Checked again with the same groups.');
  await page.getByRole('button', { name: 'Today', exact: true }).click();
  await saveButton(page).click();
  await page.locator('[data-error-summary] a').click();
  await expect(ask.getByRole('radio').first()).toBeFocused();
  await ask.getByRole('radio', { name: STANDING_COPY.no, exact: true }).check();
  await saveButton(page).click();
  await expectMovedOn(page, 'Q-PP-18', 'Supervisor');
});

test('nobody can find it out any more: recorded apart from the answer, read by a viewer, changed and ended', async ({ page, baseURL }) => {
  const project = await openQuestion(page, 'owner', 'Q-PP-02', baseURL!);
  const region = page.locator('[data-region="limit"]');
  await region.getByRole('button', { name: LIMIT_COPY.record }).click();
  const f = page.getByRole('form', { name: L.heading });
  await expect(f.getByLabel(L.leavesOpen)).toBeFocused();
  await f.getByRole('button', { name: L.submit }).click();
  await sound(page, 'the record, refused');
  await f.getByLabel(L.leavesOpen).fill('Nobody knows who labelled the images.');
  await f.getByLabel(/Who decided/).selectOption({ index: 1 });
  await f.getByLabel(L.reason).fill('The hospital has closed.');
  await fillDate(page, L.lookAgainOn, '1', '6', '2099');
  const shot = process.env.PARTS_SHOTS;
  if (shot) for (const width of [1280, 375]) { await page.setViewportSize({ width, height: 3000 }); await region.screenshot({ path: `${shot}/limit-form-${width}.png` }); }
  await f.getByRole('button', { name: L.submit }).click();
  await expect(region.getByText(L.saved)).toBeVisible();
  await expect(region.getByRole('button', { name: LIMIT_COPY.change })).toBeVisible();
  await expect(region).toContainText('Nobody knows who labelled the images.');
  // The record has come with the page's refresh, and the line that says it was saved is still there.
  await expect(region.getByText(L.saved)).toBeVisible();
  await sound(page, 'the record that stands');
  if (shot) for (const width of [1280, 375]) { await page.setViewportSize({ width, height: 3000 }); await page.screenshot({ path: `${shot}/page-limit-${width}.png`, fullPage: true }); }

  await actAsSeat(page, 'viewer');
  await page.goto(questionPath(project, 'Q-PP-02'));
  await expect(region).toContainText('The hospital has closed.');
  await expect(region.getByRole('button')).toHaveCount(0);

  await actAsSeat(page, 'owner');
  await page.goto(questionPath(project, 'Q-PP-02'));
  await region.getByRole('button', { name: LIMIT_COPY.change }).click();
  await page.getByRole('form', { name: L.headingChange }).getByRole('button', { name: L.end }).click();
  const e = page.getByRole('form', { name: L.headingEnd });
  await e.getByLabel(L.endWhy).fill('We found the list.');
  await e.getByRole('button', { name: L.end }).click();
  await expect(region.getByText(L.ended)).toBeVisible();
  await expect(region.getByRole('button', { name: LIMIT_COPY.record })).toBeVisible();
});

test('a person who may not say that a question does not apply is told whom to ask', async ({ page, baseURL }) => {
  const project = await newProject(baseURL!);
  await answer(baseURL!, project, 'Q-PP-14');
  await actAsSeat(page, 'assessor');
  await page.goto(questionPath(project, 'Q-PP-14'));
  await expect(page.getByText(FORM_COPY.notForYou)).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Not applicable' })).toHaveCount(0);
});
