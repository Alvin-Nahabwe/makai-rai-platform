import { randomUUID } from 'node:crypto';
import type { OrgRole } from '@prisma/client';
import { test, expect, type Page } from '@playwright/test';
import { ACTION_CARD_COPY as A, ACTION_CONFIRM_COPY as Y, ACTION_FORM_COPY as D } from '../lib/findings/action/copy';
import { FINDINGS_COPY } from '../lib/findings/copy';
import { REPORT_CARD_COPY as R, REPORT_FORM_COPY as O } from '../lib/findings/report/copy';
import { PROJECT_FORM_COPY } from '../lib/project/form/copy';
import { CONFIRM_COPY, DUE_COPY } from '../lib/question/confirm/copy';
import { SCOPE_COPY } from '../lib/question/scope/copy';
import { USE_COPY } from '../lib/question/use/copy';
import { expectNoSeriousA11yViolations } from './helpers/a11y';
import { closeOpenedContexts } from './helpers/contexts';
import { org } from './helpers/s18';
import { actAsSeat, newProject, questionPath, seatRequest, stageOf, stagePath, waitForQuestionPage } from './helpers/session';
import { DOCUMENTS_COPY } from '../lib/documents/copy';
import { STATUS_MARK_COPY } from '../lib/ui/copy';

/**
 * What a team is told to do next, under content whose findings have types, in the browser: what is due, what to confirm, what the project form
 * changes, which questions it keeps, a mitigation that somebody outside has to act on, its confirmation, and a report from outside (FR-FND-02, FR-FND-03, FR-FUP-01,
 * FR-PRJ-01, FR-PRJ-02). The server must run 0.0.8-fixture: run this file alone with `E2E_CONTENT=typed`.
 */
test.skip(process.env.E2E_CONTENT !== 'typed', 'needs E2E_CONTENT=typed (a server running 0.0.8-fixture); run this file alone with it set');
test.afterEach(closeOpenedContexts);

const M = FINDINGS_COPY.mitigationForm;
async function api<T>(baseURL: string, role: OrgRole, method: 'post' | 'patch', path: string, data: Record<string, unknown>): Promise<T> {
  const ctx = await seatRequest(baseURL, role);
  try {
    const res = await ctx[method](`/api/v1/orgs/${org.slug}${path}`, { data: { requestId: randomUUID(), ...data } });
    if (!res.ok()) throw new Error(`${path} answered ${res.status()}: ${await res.text()}`);
    return (await res.json()) as T;
  } finally {
    await ctx.dispose();
  }
}
const answer = (baseURL: string, projectId: string, questionId: string, over: Record<string, unknown> = {}) => api(baseURL, 'owner', 'post', `/projects/${projectId}/decisions`, {
  stage: stageOf(questionId), questionId, contentSemver: '0.0.8-fixture', baseVersionNumber: null, status: 'not_yet', scopeAnswer: null, optionsInPlace: [], reasonCode: 'ny_planned_later',
  reason: 'Answered before.', decidedBy: { kind: 'outside_role', role: 'supervisor' }, declaredDate: '2026-10-12', evidenceIds: [], ...over,
});
const base = (projectId: string) => `/orgs/${org.slug}/projects/${projectId}`;
const fillDate = async (page: Page, legend: string, day: string, month: string, year: string) => {
  const g = page.getByRole('group', { name: legend });
  await g.getByLabel('Day').fill(day); await g.getByLabel('Month').fill(month); await g.getByLabel('Year').fill(year);
};
/** No serious fault and nothing that scrolls sideways, wide and at the narrowest; with PARTS_SHOTS set to a folder, pictures as well. */
async function sound(page: Page, name: string): Promise<void> {
  const before = page.viewportSize()!;
  for (const width of [1280, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await expectNoSeriousA11yViolations(page, `${name} at ${width}`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${name}: sideways at ${width}`).toBeLessThanOrEqual(0);
  }
  const dir = process.env.PARTS_SHOTS;
  if (dir) for (const width of [1280, 375]) { await page.setViewportSize({ width, height: width === 1280 ? 2000 : 900 }); await page.screenshot({ path: `${dir}/${name}-${width}.png`, fullPage: true }); }
  await page.setViewportSize(before);
}

test('the project form says what the choice does, and the project, the stage and its end then say what is due and what to confirm', async ({ page, baseURL }) => {
  const project = await newProject(baseURL!, 'What is due');
  await api(baseURL!, 'owner', 'patch', `/projects/${project}`, { name: 'What is due', developmentStage: 'concept' });
  await answer(baseURL!, project, 'Q-PP-09');
  await answer(baseURL!, project, 'Q-PP-05', { status: 'done', reasonCode: null, reason: 'It was checked.', parts: { codes: {}, texts: {} } });
  await actAsSeat(page, 'owner');
  await page.goto(`${base(project)}/edit`);
  const told = page.getByTestId('form-preview');
  await expect(told).toBeEmpty();
  await page.getByLabel(PROJECT_FORM_COPY.labels.dataCollectionStarted).selectOption('true');
  await expect(told).toContainText(PROJECT_FORM_COPY.preview.opens(1));
  await sound(page, 'form-preview');
  await page.getByRole('button', { name: PROJECT_FORM_COPY.save }).click();
  await expect(page.getByText(DUE_COPY.ahead(1))).toBeVisible();
  await expect(page.getByText(/1 open finding/).first()).toBeVisible();
  await sound(page, 'project-due');

  await page.goto(stagePath(project, 'pre-processing'));
  await expect(page.getByRole('heading', { name: DUE_COPY.mustHaves })).toBeVisible();
  const fold = page.locator('[data-also-due]');
  await expect(fold.locator('a').first()).toBeHidden();
  await fold.locator('summary').press('Enter');
  await expect(fold.locator('a').first()).toBeVisible();
  await sound(page, 'stage-due');

  await page.goto(`${stagePath(project, 'pre-processing')}/end`);
  await expect(page.getByRole('heading', { name: CONFIRM_COPY.heading })).toBeVisible();
  await expect(page.getByText(CONFIRM_COPY.why.result)).toBeVisible();
  await sound(page, 'stage-end-confirm');
});

test('a project says that nobody uses the system: the questions that need a user do not have to be answered, until it is in use', async ({ page, baseURL }) => {
  test.setTimeout(120_000);
  const [NEEDS_USER, OTHER] = ['Q-PO-21', 'Q-PO-22'];
  const P = PROJECT_FORM_COPY.preview;
  const project = await newProject(baseURL!, 'Nobody uses it');
  await api(baseURL!, 'owner', 'patch', `/projects/${project}`, { name: 'Nobody uses it', developmentStage: 'testing' });
  await actAsSeat(page, 'owner');
  await page.goto(`${base(project)}/edit`);
  const use = page.getByLabel(PROJECT_FORM_COPY.labels.useOfSystem);
  const told = page.getByTestId('form-preview');
  await use.focus();
  await page.keyboard.press('N');
  await expect(use).toHaveValue('nobody');
  await expect(told).toHaveText(`${P.lead} ${P.noUse}`);
  await sound(page, 'form-use');
  await page.getByRole('button', { name: PROJECT_FORM_COPY.save }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Nobody uses it' })).toBeVisible();

  await page.goto(stagePath(project, 'post-processing'));
  const row = (id: string) => page.locator('li', { has: page.locator(`a[href$="/questions/${id}"]`) }).last();
  await expect(row(NEEDS_USER)).toContainText(STATUS_MARK_COPY.no_use);
  await expect(row(OTHER)).not.toContainText(STATUS_MARK_COPY.no_use);
  await sound(page, 'stage-no-use');

  // The page says so and still takes an answer, which then counts. Somebody who only reads is told nothing to do.
  await page.goto(questionPath(project, NEEDS_USER));
  await waitForQuestionPage(page);
  await expect(page.locator('[data-not-needed]')).toContainText(USE_COPY.notNeeded(true));
  await sound(page, 'question-not-needed');
  await actAsSeat(page, 'viewer');
  await page.goto(questionPath(project, NEEDS_USER));
  await expect(page.locator('[data-not-needed]')).toContainText(USE_COPY.notNeeded(false));
  await sound(page, 'question-not-needed-reader');
  await answer(baseURL!, project, NEEDS_USER);
  await page.reload();
  await expect(page.locator('[data-not-needed]')).toHaveCount(0);

  await actAsSeat(page, 'owner');
  const review = await api<{ id: string }>(baseURL!, 'owner', 'post', `/projects/${project}/reviews`, { stage: 'post-processing', preparedFor: null });
  await page.goto(`${base(project)}/reviews/${review.id}/seal`);
  await expect(page.getByText(/Questions that do not apply because the project form says that nobody has used the system and nobody will: [1-9]/)).toBeVisible();
  await sound(page, 'seal-no-use');

  // The answer "Not yet" above stays asked. The form lists it with a link, and not while another answer is chosen.
  await page.goto(`${base(project)}/edit`);
  const left = page.locator('#useOfSystem-not-yet');
  await expect(left).toContainText(P.notYet(1));
  await sound(page, 'form-use-left');
  // Side by side, a longer label or a hint in one column does not stretch the box in the other.
  await page.setViewportSize({ width: 1280, height: 900 });
  expect(await page.locator('.form-row').evaluateAll((rows) => rows
    .map((row) => [...row.querySelectorAll('input, select')].map((box) => Math.round(box.getBoundingClientRect().height)))
    .filter((heights) => Math.max(...heights) - Math.min(...heights) > 2))).toEqual([]);
  await use.selectOption('yes');
  await expect(left).toHaveCount(0);
  await use.selectOption('nobody');
  await left.getByRole('link').click();
  await waitForQuestionPage(page);
  expect(new URL(page.url()).pathname).toBe(questionPath(project, NEEDS_USER));

  await page.goto(`${base(project)}/edit`);
  await page.getByLabel(PROJECT_FORM_COPY.labels.developmentStage).selectOption('deployed');
  await expect(told).toContainText(`${P.askedAgain} ${P.forGood}`);
  await sound(page, 'form-use-deployed');
  await page.getByRole('button', { name: PROJECT_FORM_COPY.save }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Nobody uses it' })).toBeVisible();
  await page.goto(stagePath(project, 'post-processing'));
  await expect(page.getByText(STATUS_MARK_COPY.no_use)).toHaveCount(0);
});

test('while the project form says that personal data is used, a "No" to the question about it leaves the consent questions asked, sealed and printed', async ({ page, baseURL }) => {
  test.setTimeout(120_000);
  const GATE = 'Q-PP-GATE-SENSITIVE', CONSENT = 'Q-PP-13';
  // What the plan and the report say of the question while it is open. A question that does not apply is named without it.
  const OPEN = 'Not settled yet: what Q-PP-13 asks for';
  const project = await newProject(baseURL!, 'Form and answer differ');
  await api(baseURL!, 'owner', 'patch', `/projects/${project}`, { name: 'Form and answer differ', processesPersonalData: true, dataCollectionStarted: true });
  await actAsSeat(page, 'owner');
  await page.goto(questionPath(project, GATE));
  await waitForQuestionPage(page);
  await page.getByRole('radio', { name: 'No', exact: true }).check();
  await expect(page.getByText(SCOPE_COPY.savingNoAgainstForm)).toBeVisible();
  await sound(page, 'personal-data-no-against-form');
  await page.locator('[data-region="answer-form"]').getByRole('button', { name: /^Save/ }).first().click();
  await expect(page).toHaveURL(new RegExp(`/questions/${CONSENT}\\?`), { timeout: 30_000 });
  await waitForQuestionPage(page);
  await expect(page.getByText(SCOPE_COPY.askedAllTheSame)).toBeVisible();
  await expect(page.locator('[data-region="answer-form"]')).toBeVisible();
  await sound(page, 'consent-question-still-asked');

  await answer(baseURL!, project, CONSENT);
  await page.goto(base(project));
  await expect(page.getByText(SCOPE_COPY.stillAsked)).toBeVisible();
  await sound(page, 'project-still-asked');

  const review = await api<{ id: string }>(baseURL!, 'owner', 'post', `/projects/${project}/reviews`, { stage: 'pre-processing', preparedFor: null });
  await api(baseURL!, 'owner', 'post', `/projects/${project}/reviews/${review.id}/seals`, {});
  await page.goto(`${base(project)}/reviews/${review.id}/documents`);
  await page.getByRole('radio', { name: 'Mitigation plan' }).check();
  await page.getByRole('button', { name: DOCUMENTS_COPY.form.previewButton }).click();
  const preview = page.locator('.document-preview');
  await expect(preview).toContainText(`${OPEN} (${CONSENT})`);
  await page.goto(`${base(project)}/report`);
  await expect(page.locator('[data-open-item]').filter({ hasText: OPEN })).toHaveCount(1);
});

test('a mitigation that depends on somebody outside is planned, done, and confirmed by a second person', async ({ page, baseURL }) => {
  const project = await newProject(baseURL!, 'Held by others');
  await answer(baseURL!, project, 'Q-PO-08');
  await actAsSeat(page, 'owner');
  await page.goto(`${base(project)}/findings`);
  await page.locator('.finding-row__title').first().click();
  const region = page.getByRole('region', { name: FINDINGS_COPY.finding.mitigations });
  await region.getByRole('button', { name: FINDINGS_COPY.finding.addMitigation }).click();
  const form = region.locator('form');
  await form.getByLabel(M.assignedLabel).selectOption({ index: 1 });
  await fillDate(page, M.dueLegend, '31', '1', '2099');
  await form.getByLabel(M.what).fill('Ask the committee for its opinion.');
  await form.getByLabel(D.depends).check();
  await form.getByRole('button', { name: M.save }).click();
  await expect(form.getByLabel(D.heldBy)).toHaveAttribute('aria-invalid', 'true');
  await sound(page, 'mitigation-held-refused');
  await form.getByLabel(D.heldBy).fill('The ethics committee');
  await fillDate(page, D.askedOn, '1', '12', '2026');
  await form.getByRole('button', { name: M.save }).click();
  await expect(region).toContainText(`${A.depends} The ethics committee${A.asked('1 Dec 2026')}`);
  await region.getByRole('button', { name: FINDINGS_COPY.finding.updateMitigation }).click();
  await form.getByRole('radio', { name: 'Done' }).check();
  await form.getByLabel(M.noArtefact).check();
  await form.getByLabel(M.noArtefactWhy).fill('The opinion came by phone.');
  await form.getByRole('button', { name: M.save }).click();
  await expect(region).toContainText(A.notConfirmed);
  // Whoever marked it done is offered no confirmation.
  await expect(region.getByRole('button', { name: Y.open })).toHaveCount(0);

  const address = page.url();
  await actAsSeat(page, 'reviewer');
  await page.goto(address);
  await region.getByRole('button', { name: Y.open }).click();
  await expect(region.getByText(Y.lead)).toBeVisible();
  await sound(page, 'mitigation-confirm');
  await region.getByRole('button', { name: Y.submit, exact: true }).click();
  await expect(region.getByText(Y.saved)).toBeVisible();
  await expect(region).toContainText(A.confirmedBy);
  await sound(page, 'mitigation-confirmed');
});

test('a report from outside is raised with who reported it, and marked on the list', async ({ page, baseURL }) => {
  const project = await newProject(baseURL!, 'Reported from outside');
  await actAsSeat(page, 'reviewer');
  await page.goto(`${base(project)}/findings`);
  const form = page.locator('form').filter({ has: page.getByLabel(O.outside) });
  await form.getByLabel(FINDINGS_COPY.raise.title).fill('Wrong advice');
  await form.getByLabel(FINDINGS_COPY.raise.description).fill('It names the wrong dose.');
  await form.getByLabel(FINDINGS_COPY.raise.stage).selectOption('post-processing');
  await form.getByLabel(O.outside).check();
  await form.getByRole('button', { name: FINDINGS_COPY.raise.submit }).click();
  await expect(form.getByLabel(O.by)).toHaveAttribute('aria-invalid', 'true');
  await sound(page, 'report-refused');
  await form.getByLabel(O.by).fill('A nurse at the clinic');
  await form.getByLabel(O.how).fill('By phone');
  await form.getByRole('button', { name: FINDINGS_COPY.raise.submit }).click();
  await page.getByRole('link', { name: FINDINGS_COPY.raise.viewFinding }).click();
  await expect(page.getByText(R.by)).toBeVisible();
  await expect(page.getByText('A nurse at the clinic')).toBeVisible();
  await sound(page, 'report-page');
  await page.goto(`${base(project)}/findings`);
  await expect(page.getByText(R.onRow)).toBeVisible();
  await sound(page, 'report-list');
});
