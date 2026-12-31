import { randomUUID } from 'node:crypto';
import type { OrgRole } from '@prisma/client';
import { test, expect, type Page } from '@playwright/test';
import { DECIDE_COPY } from '../lib/findings/items/form/copy';
import { EXCEPTION_COPY as X } from '../lib/findings/exception/copy';
import { FINDING_ITEMS_COPY } from '../lib/findings/items/copy';
import { expectNoSeriousA11yViolations } from './helpers/a11y';
import { closeOpenedContexts } from './helpers/contexts';
import { org } from './helpers/s18';
import { actAsSeat, newProject, seatRequest, stageOf } from './helpers/session';

/**
 * Findings sorted by what is the matter, and the page of one finding with its forms, in the browser (FR-FND-01, FR-FND-05). The server must
 * run 0.0.8-fixture, in which every question has a type: run this file alone with `E2E_CONTENT=typed` (playwright.config.ts).
 */
test.skip(process.env.E2E_CONTENT !== 'typed', 'needs E2E_CONTENT=typed (a server running 0.0.8-fixture); run this file alone with it set');
test.afterEach(closeOpenedContexts);

const C = DECIDE_COPY;
const P = FINDING_ITEMS_COPY.page;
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
let n = 0;
const answer = (baseURL: string, projectId: string, questionId: string, base: number | null, over: Record<string, unknown> = {}) =>
  api(baseURL, 'owner', `/projects/${projectId}/decisions`, {
    stage: stageOf(questionId), questionId, contentSemver: '0.0.8-fixture', baseVersionNumber: base, status: 'not_yet', scopeAnswer: null, optionsInPlace: [], reasonCode: 'ny_planned_later',
    reason: `Answer ${(n += 1)}.`, decidedBy: { kind: 'outside_role', role: 'supervisor' }, declaredDate: '2026-10-12', evidenceIds: [], ...over,
  });
const listPath = (projectId: string) => `/orgs/${org.slug}/projects/${projectId}/findings`;
async function openFinding(page: Page, projectId: string, section: keyof typeof FINDING_ITEMS_COPY.sections): Promise<void> {
  await page.goto(listPath(projectId));
  await page.locator(`section[aria-labelledby="s-${section}"] .finding-row__title`).first().click();
  await expect(page.getByRole('heading', { level: 2, name: P.heading })).toBeVisible();
}
/** With PARTS_SHOTS set to a folder, pictures of the page at the two widths of the sketches. */
async function shoot(page: Page, name: string): Promise<void> {
  const dir = process.env.PARTS_SHOTS;
  if (!dir) return;
  const before = page.viewportSize()!;
  for (const width of [1280, 375]) { await page.setViewportSize({ width, height: width > 1000 ? 2400 : 900 }); await page.screenshot({ path: `${dir}/${name}-${width}.png`, fullPage: true }); }
  await page.setViewportSize(before);
}
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const fillDate = async (page: Page, legend: string, day: string, month: string, year: string) => {
  const g = page.getByRole('group', { name: legend });
  await g.getByLabel('Day').fill(day); await g.getByLabel('Month').fill(month); await g.getByLabel('Year').fill(year);
};

test('a risk is accepted for one of two questions, read by somebody else, and ended', async ({ page, baseURL }) => {
  const project = await newProject(baseURL!);
  await answer(baseURL!, project, 'Q-PO-08', null);
  await answer(baseURL!, project, 'Q-PO-09', null, { status: 'partly', reasonCode: null });
  await actAsSeat(page, 'owner');
  await openFinding(page, project, 'not_in_place');
  await shoot(page, 'finding-open');
  await page.getByRole('button', { name: C.open.accepted }).click();
  const form = page.getByRole('form', { name: C.heading.accepted });
  await expect(form).toBeVisible();
  await expect(form.getByRole('checkbox').first()).toBeFocused();
  await form.getByRole('button', { name: C.submit.accepted }).click();
  await expect(form.locator('.form-error')).toBeFocused();
  await shoot(page, 'accept-errors');
  await form.getByRole('checkbox').first().check();
  const about = await form.locator('.ui-checkbox-group label').first().innerText();
  await expect(form.getByText(C.barredNoStage)).toBeVisible();
  await form.getByLabel(C.inCharge).fill('Head of the district health office');
  await form.getByLabel(C.onBehalfOf).fill('The patients of the two clinics');
  await fillDate(page, C.acceptedOn, '2', '6', '2026');
  await form.getByLabel(C.decidedBy).selectOption({ index: 1 });
  await form.getByLabel(C.why.accepted).fill('The clinic checks a sample by hand each week.');
  await fillDate(page, C.lastDay, '30', '9', '2099');
  await form.getByLabel(C.referenceOthers).fill('Minute 14 of the district health office');
  await expect(form.getByText(C.will.accepted('30 Sep 2099', '1 Oct 2099'))).toBeVisible();
  await shoot(page, 'accept-form');
  await form.getByRole('button', { name: C.submit.accepted }).click();
  await expect(page.getByText(C.saved.accepted)).toBeFocused();
  const question = page.locator('.finding-question').filter({ hasText: about });
  await expect(question.getByText(FINDING_ITEMS_COPY.state.accepted('30 Sep 2099'))).toBeVisible();
  await expect(question.getByText('The patients of the two clinics')).toBeVisible();
  await shoot(page, 'finding-accepted');

  await actAsSeat(page, 'viewer');
  await page.reload();
  await expect(page.getByText(P.decide.onlyOwners)).toBeVisible();
  await expect(page.getByText('The clinic checks a sample by hand each week.').first()).toBeVisible();
  await expect(page.getByRole('button', { name: C.open.end })).toHaveCount(0);

  await actAsSeat(page, 'owner');
  await page.reload();
  await question.getByRole('button', { name: C.open.end }).click();
  await question.getByLabel(C.why.end).fill('We examine it now.');
  await shoot(page, 'end-form');
  await question.getByRole('button', { name: C.submit.end }).click();
  await expect(question.getByText(C.saved.end)).toBeFocused();
  await expect(question.getByText(P.settles.not_in_place)).toBeVisible();
});

test('a form keeps its text when the question was answered again meanwhile, and then decides on the new answer', async ({ page, baseURL }) => {
  const project = await newProject(baseURL!);
  await answer(baseURL!, project, 'Q-IP-21', null);
  await actAsSeat(page, 'owner');
  await openFinding(page, project, 'not_in_place');
  await page.getByRole('button', { name: C.open.no_longer_applies }).click();
  const form = page.getByRole('form', { name: C.heading.no_longer_applies });
  await form.getByRole('radio', { name: C.stopped }).check();
  await form.getByLabel(C.decidedBy).selectOption({ index: 1 });
  await form.getByLabel(C.why.no_longer_applies).fill('We dropped this part of the system.');
  await answer(baseURL!, project, 'Q-IP-21', 1, { status: 'partly', reasonCode: null });
  await form.getByRole('button', { name: C.submit.no_longer_applies }).click();
  await expect(form.getByRole('group', { name: C.confirm.title }).getByRole('button', { name: C.cancel })).toBeFocused();
  await shoot(page, 'no-longer-confirm');
  await form.getByRole('button', { name: C.confirm.action }).click();
  await expect(form.getByRole('alert')).toContainText('your text is still here');
  await expect(page.locator('.finding-question')).toContainText('Partly');
  await expect(form.getByLabel(C.why.no_longer_applies)).toHaveValue('We dropped this part of the system.');
  await shoot(page, 'changed-meanwhile');
  await form.getByRole('button', { name: C.submit.no_longer_applies }).click();
  await form.getByRole('button', { name: C.confirm.action }).click();
  await expect(page.getByText(C.saved.no_longer_applies)).toBeFocused();
  await expect(page.locator('.finding-question')).toContainText(FINDING_ITEMS_COPY.state.ended);
  await shoot(page, 'finding-ended');
});

test('an exception and a decision not to examine are recorded by who may record them', async ({ page, baseURL }) => {
  const project = await newProject(baseURL!);
  await answer(baseURL!, project, 'Q-PP-21', null);
  await answer(baseURL!, project, 'Q-PP-09', null);
  await actAsSeat(page, 'assessor');
  await openFinding(page, project, 'required');
  await expect(page.getByRole('button', { name: C.open.no_longer_applies })).toHaveCount(0);
  await page.getByRole('button', { name: C.open.exception }).click();
  const form = page.getByRole('form', { name: C.heading.exception });
  await form.getByLabel(X.body).fill('The research ethics committee');
  await form.getByLabel(X.coverage).fill('Keeping the audio for five years');
  await form.getByRole('radio', { name: X.coversPart }).check();
  await fillDate(page, `${X.grantedOn} (required)`, '1', '2', '2026'); await fillDate(page, X.lastDay, '31', '12', '2099');
  await shoot(page, 'exception-form');
  await form.getByRole('button', { name: C.submit.exception }).click();
  await expect(page.getByText(C.saved.exception)).toBeFocused();
  await expect(page.getByText(P.decision.noRecord)).toBeVisible();
  await shoot(page, 'finding-exception');
  // Nobody has said that the system is not in use: the page says so in place of the button.
  await actAsSeat(page, 'owner');
  await openFinding(page, project, 'unknown');
  await expect(page.getByText(P.decide.notExaminingNoStage)).toBeVisible();
  await expect(page.getByRole('button', { name: C.open.not_examining })).toHaveCount(0);
  await shoot(page, 'finding-unknown');
});

for (const scheme of ['light', 'dark'] as const) {
  test(`the list and the page with an open form pass axe and do not scroll sideways, ${scheme}`, async ({ page, baseURL }) => {
    const project = await newProject(baseURL!);
    for (const q of ['Q-PO-08', 'Q-PP-21', 'Q-PP-09', 'Q-PP-15']) await answer(baseURL!, project, q, null);
    await answer(baseURL!, project, 'Q-PP-04', null, { status: 'done', reasonCode: null, parts: { codes: { result: 'concern' }, texts: {} } });
    await page.emulateMedia({ colorScheme: scheme });
    await actAsSeat(page, 'owner');
    for (const width of [1280, 320]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(listPath(project));
      await expect(page.locator('.finding-row').first()).toBeVisible();
      await expectNoSeriousA11yViolations(page, `findings by type, ${scheme}, ${width}`);
      expect(await sideways(page)).toBeLessThanOrEqual(0);
      await openFinding(page, project, 'not_in_place');
      await page.getByRole('button', { name: C.open.accepted }).click();
      await expect(page.getByRole('form', { name: C.heading.accepted })).toBeVisible();
      await expectNoSeriousA11yViolations(page, `a finding with the accept form, ${scheme}, ${width}`);
      expect(await sideways(page)).toBeLessThanOrEqual(0);
    }
    await page.goto(listPath(project));
    await shoot(page, `list-${scheme}`);
  });
}
