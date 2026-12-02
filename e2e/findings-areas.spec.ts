import 'dotenv/config';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { test, expect, type Browser, type Locator, type Page } from '@playwright/test';
import type { OrgRole } from '@prisma/client';
import { testDb } from '../__tests__/helpers/db';
import { addDecision, addFinding, addMitigationVersion, addProject, buildOrg, ctxFor, type OrgFixture } from '../__tests__/helpers/recordFixture';
import { saveDecision } from '../lib/data/decisions';
import { requestDigest } from '../lib/data/idempotency';
import { loadContent } from '../lib/content/loader';
import { FINDINGS_COPY } from '../lib/findings/copy';
import { STAGE_NAMES } from '../lib/findings/labels';
import type { SaveDecisionRequest } from '../types/api';
import { expectNoSeriousA11yViolations } from './helpers/a11y';
import { closeOpenedContexts } from './helpers/contexts';

test.afterEach(closeOpenedContexts);

/**
 * Area findings in the browser (findings release Task 7; design §7, AC 1, 2, 3, 6, 9, AC 13's payload rule, Review Focus 2 and 4).
 *
 * The server must run 0.0.3-fixture, the fixture content that uses area findings: run this file alone with `E2E_CONTENT=areas`
 * (playwright.config.ts serves `__tests__/fixtures/content/running-0.0.3`). Under any other content it is skipped with that
 * reason, because a run that mixes it with the other specs would serve them the wrong content. This process saves answers
 * through the same service the route calls (lib/data/decisions.ts), so it reads the same content as the server: the seam below.
 *
 * 0.0.3-fixture: Q-PP-04 (good practice), Q-PP-05 (must-have), Q-PP-06 (good practice) and Q-PP-11 (must-have) have primary
 * area PP-03; Q-PP-01 and Q-PP-07 PP-01; Q-PP-17 is a must-have checklist of PP-02. Earlier findings are shortfall rows raised
 * from 0.0.1-fixture versions, as a pilot project's are (PR-1).
 */
const AREAS = process.env.E2E_CONTENT === 'areas';
test.skip(!AREAS, 'needs E2E_CONTENT=areas (a server running 0.0.3-fixture); run this file alone with it set');
if (AREAS) {
  process.env.MAKRAI_TEST_SEAMS = '1';
  process.env.MAKRAI_CONTENT_ROOT = path.join(process.cwd(), '__tests__', 'fixtures', 'content', 'running-0.0.3');
}

const A = FINDINGS_COPY.areas;
const stage = 'pre-processing' as const;
const ROLES: readonly OrgRole[] = ['owner', 'assessor', 'reviewer'];
const sessions = new Map<OrgRole, string>();
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'findings-areas-e2e-'));
let fx: OrgFixture;
const content = () => loadContent('0.0.3-fixture' as never);
const gap = (q: string) => content().questions.get(q)?.gapSentence as string;
const areaName = (a: string) => content().areas.get(a)?.name as string;

async function signIn(browser: Browser, who: { email: string; password: string }, file: string): Promise<void> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto('/login');
  await page.fill('#email', who.email);
  await page.fill('#password', who.password);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((url) => url.pathname !== '/login');
  await context.storageState({ path: file });
  await context.close();
}
async function as(browser: Browser, role: OrgRole, width?: number): Promise<Page> {
  const context = await browser.newContext({ storageState: sessions.get(role), ...(width === undefined ? {} : { viewport: { width, height: 900 } }) });
  return context.newPage();
}

/** A save through the decisions service, as route 1 makes it, by the owner. */
async function decide(projectId: string, questionId: string, status: 'partly' | 'not_yet' | 'done', o: { options?: string[]; st?: 'pre-processing' | 'in-processing'; reason?: string } = {}) {
  const base = await testDb.decisionVersion.count({ where: { projectId, questionId } });
  const b: SaveDecisionRequest = {
    requestId: randomUUID(), stage: o.st ?? stage, questionId, baseVersionNumber: base === 0 ? null : base, status, scopeAnswer: null,
    optionsInPlace: o.options ?? [], reasonCode: status === 'not_yet' ? 'ny_planned_later' : null, reason: o.reason ?? 'Checked in the workshop.',
    decidedBy: { kind: 'member', userId: fx.members.owner.userId }, declaredDate: '2026-11-20', evidenceIds: [],
  };
  return saveDecision(ctxFor(fx, 'owner'), { userId: fx.members.owner.userId, role: 'owner' }, { ...b, projectId }, requestDigest({ path: { id: projectId }, body: b }));
}
const openArea = (projectId: string, area: string) => testDb.finding.findFirstOrThrow({ where: { projectId, source: 'area', riskArea: area }, orderBy: { raisedAt: 'desc' } });
const s14 = (projectId: string) => `/orgs/${fx.org.slug}/projects/${projectId}/findings`;
const s15 = (projectId: string, id: string) => `${s14(projectId)}/${id}`;
/**
 * Task 13 re-review m1: a focused outcome scrolled into view stops clear of the viewport's bottom edge, with its focus ring whole
 * and a visible gap under it (at least --space-6, 24 px), not flush with the edge. Polled: at 375 px the document scrolls smoothly.
 */
const ROOM_BELOW = 24;
async function expectRoomBelow(page: Page, line: Locator): Promise<void> {
  await expect.poll(async () => {
    const box = await line.boundingBox();
    return box === null ? -1 : (page.viewportSize()?.height ?? 0) - (box.y + box.height);
  }, { message: 'the gap under the focused line, in px' }).toBeGreaterThanOrEqual(ROOM_BELOW);
}
/** S-14's "Accept the risk" link (ruling T13-R2): the accept opener in the query, the section in the hash. */
const acceptAt = (projectId: string, id: string) => `${s15(projectId, id)}?accept=1#f-close`;

test.beforeAll(async ({ browser }) => {
  if (!AREAS) return;
  test.setTimeout(240_000);
  fx = await buildOrg({ label: 'areas', text: (field) => `Areas ${field}` });
  for (const role of ROLES) {
    const file = path.join(dir, `${role}.json`);
    await signIn(browser, fx.members[role], file);
    sessions.set(role, file);
  }
});
test.afterAll(() => { fs.rmSync(dir, { recursive: true, force: true }); });

test('AC 1: three Partly answers in one area show as one area finding with three lines; the stage heading counts one finding', async ({ browser }) => {
  const p = await addProject(fx, { name: 'AC 1 project' });
  for (const q of ['Q-PP-04', 'Q-PP-05', 'Q-PP-06']) await decide(p.id, q, 'partly');
  const page = await as(browser, 'owner');
  await page.goto(s14(p.id));
  await expect(page.getByRole('heading', { level: 2, name: /Pre-processing/ })).toContainText('1 finding');
  const area = page.locator('[data-area="PP-03"]');
  await expect(area).toHaveCount(1);
  await expect(area.getByRole('heading', { name: areaName('PP-03') })).toBeVisible();
  await expect(area.locator('[data-line]')).toHaveCount(3);
  for (const q of ['Q-PP-04', 'Q-PP-05', 'Q-PP-06']) await expect(area).toContainText(gap(q));
  await expect(area).toContainText(A.tierWord['must-have']);
  // Nothing on the page repeats a question's text back as a finding's name (feedback line 5).
  await expect(page.getByText(content().questions.get('Q-PP-04')?.text as string, { exact: true })).toHaveCount(0);
  await expectNoSeriousA11yViolations(page, 'S-14 with an area finding');
});

test('AC 2, Review Focus 4: all three Done puts the area under "close it"; a reviewer has no close; a stale line set is refused; the close closes it', async ({ browser }) => {
  const p = await addProject(fx, { name: 'AC 2 project' });
  for (const q of ['Q-PP-04', 'Q-PP-05', 'Q-PP-06']) await decide(p.id, q, 'partly');
  for (const q of ['Q-PP-04', 'Q-PP-05', 'Q-PP-06']) await decide(p.id, q, 'done');
  const label = FINDINGS_COPY.closeByDecision.ariaLabel(areaName('PP-03'));
  const reviewer = await as(browser, 'reviewer');
  await reviewer.goto(s14(p.id));
  await expect(reviewer.locator('#g-done')).toBeVisible();
  await expect(reviewer.getByRole('button', { name: label })).toHaveCount(0);

  const page = await as(browser, 'assessor');
  await page.goto(s14(p.id));
  const close = page.getByRole('button', { name: label });
  await expect(close).toBeVisible();
  // Another save after the page loaded makes the line set it holds stale.
  await decide(p.id, 'Q-PP-05', 'done', { reason: 'Checked again after the workshop.' });
  await close.click();
  await expect(page.locator('main').getByRole('alert')).toContainText(FINDINGS_COPY.failures.areaLinesStale);
  // Still open: nothing closes by itself (FR-FND-06).
  expect((await testDb.mitigationVersion.count({ where: { findingId: (await openArea(p.id, 'PP-03')).id } }))).toBe(0);
  await page.reload();
  await page.getByRole('button', { name: label }).click();
  await expect(page.locator('#g-done')).toHaveCount(0);
  await expect(page.locator('section[aria-labelledby="g-closed"]')).toContainText(areaName('PP-03'));
});

test('AC 3: an accepted area finding stays closed; a later Not yet in the area opens a new one that does not show the acceptance', async ({ browser }) => {
  const p = await addProject(fx, { name: 'AC 3 project' });
  await decide(p.id, 'Q-PP-04', 'partly');
  const first = await openArea(p.id, 'PP-03');
  const page = await as(browser, 'owner');
  await page.goto(s15(p.id, first.id));
  await page.getByLabel(FINDINGS_COPY.acceptRisk.acceptedBy).selectOption({ index: 1 });
  await page.getByLabel(FINDINGS_COPY.acceptRisk.reason).fill('Out of budget this year.');
  await page.getByRole('button', { name: FINDINGS_COPY.acceptRisk.submit }).click();
  // The acceptance is stored before the next save (the page's own status line is not waited on: the row is the fact).
  await expect.poll(() => testDb.acceptedRisk.count({ where: { findingId: first.id } })).toBe(1);
  await decide(p.id, 'Q-PP-11', 'not_yet');
  const second = await openArea(p.id, 'PP-03');
  expect(second.id).not.toBe(first.id);
  await page.goto(s15(p.id, second.id));
  await expect(page.locator('[data-line="Q-PP-11"]')).toContainText(gap('Q-PP-11'));
  await expect(page.getByText('Out of budget this year.')).toHaveCount(0);
});

test('AC 6: with an open earlier finding in the area, accepting the risk on the area finding is refused with the design\'s sentence', async ({ browser }) => {
  const p = await addProject(fx, { name: 'AC 6 project' });
  const v = await addDecision(fx, p.id, { stage, questionId: 'Q-PP-01', contentVersionId: 'fv_fixture_0_0_1', status: 'not_yet' });
  await addFinding(fx, p.id, { stage, source: 'shortfall', questionId: 'Q-PP-01', decisionVersionId: v.id });
  await decide(p.id, 'Q-PP-07', 'partly');
  const area = await openArea(p.id, 'PP-01');
  const page = await as(browser, 'owner');
  await page.goto(s14(p.id));
  // The earlier finding shows under its area heading, beside the area finding.
  await expect(page.locator('[data-area="PP-01"]')).toContainText(A.earlierFinding);
  await page.goto(s15(p.id, area.id));
  await page.getByLabel(FINDINGS_COPY.acceptRisk.acceptedBy).selectOption({ index: 1 });
  await page.getByLabel(FINDINGS_COPY.acceptRisk.reason).fill('Accepted for this release.');
  await page.getByRole('button', { name: FINDINGS_COPY.acceptRisk.submit }).click();
  await expect(page.locator('main').getByRole('alert')).toContainText(FINDINGS_COPY.failures.earlierFindingOpen);
  expect(await testDb.acceptedRisk.count({ where: { findingId: area.id } })).toBe(0);
  // Round 2, N2: the area finding links its earlier finding by the gap sentence, and that page's heading and tab say the same.
  const earlierLink = page.locator('section[aria-labelledby="f-earlier"] a').first();
  await expect(earlierLink).toHaveText(gap('Q-PP-01'));
  await earlierLink.click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(gap('Q-PP-01'));
  await expect(page).toHaveTitle(new RegExp(gap('Q-PP-01').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
});

test('AC 9: a concept-stage project shows only pre-processing as applying; a stage that does not apply but holds answers keeps its next link and says why its findings are there', async ({ browser }) => {
  const p = await addProject(fx, { name: 'AC 9 project' });
  await testDb.projectMetadata.create({ data: { orgId: fx.org.id, projectId: p.id, developmentStage: 'concept' } });
  await decide(p.id, 'Q-IP-01', 'partly', { st: 'in-processing' });
  const page = await as(browser, 'owner');
  await page.goto(`/orgs/${fx.org.slug}/projects/${p.id}`);
  const ip = page.locator('section#in-processing');
  await expect(ip.locator('.stage-line__not-applicable')).toBeVisible();
  await expect(ip.locator('a.stage-line__next-link')).toBeVisible();
  await expect(page.locator('section#pre-processing .stage-line__not-applicable')).toHaveCount(0);
  await page.goto(s14(p.id));
  await expect(page.getByText(A.stageNotApplying(STAGE_NAMES['in-processing']))).toBeVisible();
});

test('Review Focus 2: a checklist line on S-15 names the options still unticked, under its primary area only', async ({ browser }) => {
  const p = await addProject(fx, { name: 'RF 2 project' });
  await decide(p.id, 'Q-PP-17', 'partly', { options: ['Historical bias', 'Population bias'] });
  const area = await openArea(p.id, 'PP-02');
  expect(await testDb.finding.count({ where: { projectId: p.id, source: 'area' } })).toBe(1);
  const page = await as(browser, 'owner', 375);
  await page.goto(s15(p.id, area.id));
  const line = page.locator('[data-line="Q-PP-17"]');
  await expect(line).toContainText(A.unticked);
  await expect(line).toContainText('Labeling bias');
  await expect(line.getByText('Historical bias', { exact: true })).toHaveCount(0);
  await expectNoSeriousA11yViolations(page, 'S-15 with a checklist line at 375 px');
});

test('the question page shows the tier word, links to the area finding, and its HTML and RSC payload hold no gap sentence (AC 13)', async ({ browser }) => {
  const p = await addProject(fx, { name: 'Question page project' });
  await decide(p.id, 'Q-PP-01', 'partly');
  const area = await openArea(p.id, 'PP-01');
  const page = await as(browser, 'owner');
  const base = `/orgs/${fx.org.slug}/projects/${p.id}/stages/pre-processing/questions/Q-PP-01`;
  // Every gap sentence of the stage: the page holds the stage's question list, so none of them may ride along.
  const gaps = [...content().questions.values()].filter((q) => q.stage === 'pre-processing' && q.gapSentence !== undefined).map((q) => q.gapSentence as string);
  expect(gaps.length).toBeGreaterThan(10);
  expect(gap('Q-PP-01').split(' ')).toHaveLength(15);
  const practice = content().questions.get('Q-PP-01')?.expectedPractice as string;
  // The plain page and the "saved" arrival page (?saved= names the question just saved).
  for (const url of [base, `${base}?saved=Q-PP-01`]) {
    const res = await page.goto(url);
    expect(res?.status(), url).toBe(200);
    const html = (await res?.text()) ?? '';
    // A string the page is known to carry is found in the same text, so the negative below is not vacuous.
    expect(html, url).toContain(practice);
    // The HTML escapes quotes and ampersands, so each sentence is looked for in both forms.
    const escaped = (t: string) => t.replace(/&/g, '&amp;').replace(/'/g, '&#x27;').replace(/"/g, '&quot;');
    for (const g of gaps) { expect(html, `${url}: ${g}`).not.toContain(g); expect(html, `${url}: ${g}`).not.toContain(escaped(g)); }
    const rsc = await page.request.get(url, { headers: { RSC: '1' } });
    expect(rsc.status(), `${url} RSC`).toBe(200);
    expect(rsc.headers()['content-type'] ?? '', `${url} RSC`).toContain('text/x-component');
    const flight = await rsc.text();
    expect(flight, `${url} RSC`).toContain(practice);
    for (const g of gaps) expect(flight, `${url} RSC: ${g}`).not.toContain(g);
  }
  await page.goto(base);
  await expect(page.locator('[data-tier="must-have"]').first()).toHaveText(A.tierWord['must-have']);
  await expect(page.locator(`a[href$="/findings/${area.id}"]`).first()).toBeVisible();
});

test('AC 12 (screen): the add form lists only the area\'s controls, and "Use this control" opens it with that control chosen', async ({ browser }) => {
  const p = await addProject(fx, { name: 'AC 12 project' });
  await decide(p.id, 'Q-PP-05', 'partly');
  const area = await openArea(p.id, 'PP-03');
  const ids = [...(content().areas.get('PP-03')?.controls ?? [])];
  expect(ids.length).toBeGreaterThan(1);
  const page = await as(browser, 'assessor');
  await page.goto(s15(p.id, area.id));
  const chosen = ids[1];
  const name = content().controls.get(chosen)?.name as string;
  await page.getByRole('link', { name: A.namedAction(A.useControl, name) }).click();
  const select = page.locator('select[name="followsControl"]');
  await expect(select).toHaveValue(chosen);
  const offered = await select.locator('option').evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value).filter((v) => v !== ''));
  expect(offered).toEqual(ids);
});

/** Presses Tab until the focused element's accessible name (aria-label, label or text) is `name` (at most 120 presses). */
async function tabTo(page: Page, name: string): Promise<void> {
  for (let i = 0; i < 120; i++) {
    await page.keyboard.press('Tab');
    const hit = await page.evaluate((n) => {
      const el = document.activeElement as HTMLElement | null;
      if (!el) return false;
      const label = el.getAttribute('aria-label') ?? (el as HTMLInputElement).labels?.[0]?.textContent ?? el.textContent ?? '';
      return label.trim() === n;
    }, name);
    if (hit) return;
  }
  throw new Error(`tabTo: no element named "${name}" within 120 Tab presses`);
}
/** Whether focus is inside the open add-mitigation form: false when nothing (or the body) has focus. */
const focusInForm = (page: Page) => page.evaluate(() => {
  const a = document.activeElement;
  return a !== null && a !== document.body && a.closest('form.finding-form') !== null;
});
/** Counts the requests a page sends that are not plain reads (a POST, PUT, PATCH or DELETE): an opener must send none. */
function writes(page: Page): () => number {
  let n = 0;
  page.on('request', (r) => { if (r.method() !== 'GET' && r.method() !== 'HEAD' && !r.url().includes('/_next/')) n++; });
  return () => n;
}

test('keyboard (fix round 1, task ⚠️ 6; round 2 item 5): S-14 and S-15 main actions are reached by Tab, focus lands on the opened form or the status line, and no opener sends a request', async ({ browser }) => {
  const p = await addProject(fx, { name: 'Keyboard project' });
  await decide(p.id, 'Q-PP-05', 'partly');
  const area = await openArea(p.id, 'PP-03');
  const name = areaName('PP-03');
  const ids = [...(content().areas.get('PP-03')?.controls ?? [])];
  const page = await as(browser, 'owner');
  const sent = writes(page);
  // S-14: "Add a mitigation" for the area opens S-15 with the add form open and focus in it; arriving sends nothing.
  await page.goto(s14(p.id));
  await tabTo(page, A.namedAction(A.addMitigation, name));
  await page.keyboard.press('Enter');
  await page.waitForURL((u) => u.pathname.endsWith(area.id) && u.hash === '#f-mitigations');
  await expect.poll(() => focusInForm(page)).toBe(true);
  expect(sent()).toBe(0);
  // S-15: "Use this control" opens the form with that control chosen and focus in the form.
  await page.goto(s15(p.id, area.id));
  const chosen = ids[0];
  await tabTo(page, A.namedAction(A.useControl, content().controls.get(chosen)?.name as string));
  await page.keyboard.press('Enter');
  await expect(page.locator('select[name="followsControl"]')).toHaveValue(chosen);
  await expect.poll(() => focusInForm(page)).toBe(true);
  // A control the page will not use: the status line says which and why, and takes focus.
  await page.goto(`${s15(p.id, area.id)}?control=C-99#f-mitigations`);
  await expect(page.locator('#f-form-request')).toBeFocused();
  await expect(page.locator('#f-form-request')).toContainText(A.formRefused.not_offered);
  await expect(page.locator('#f-form-request bdi')).toHaveText('C-99');
  expect(sent()).toBe(0);
  // S-14: "Accept the risk" is reached by Tab, lands on S-15's accept form, and the risk is accepted from the keyboard.
  await page.goto(s14(p.id));
  await tabTo(page, A.namedAction(A.acceptRisk, name));
  await page.keyboard.press('Enter');
  // The link goes to ?accept=1#f-close; the page takes both out once it has honoured them (R3-1, T13-R2), so the path is waited on.
  await page.waitForURL((u) => u.pathname.endsWith(area.id) && u.search === '' && u.hash === '');
  // Round 3: focus lands on the accept form's first field, not only the address's hash.
  await expect(page.getByLabel(FINDINGS_COPY.acceptRisk.acceptedBy)).toBeFocused();
  await page.getByLabel(FINDINGS_COPY.acceptRisk.acceptedBy).selectOption({ index: 1 });
  await tabTo(page, FINDINGS_COPY.acceptRisk.reason);
  await page.keyboard.type('Accepted from the keyboard.');
  await tabTo(page, FINDINGS_COPY.acceptRisk.submit);
  await page.keyboard.press('Enter');
  await expect.poll(() => testDb.acceptedRisk.count({ where: { findingId: area.id } })).toBe(1);
});

test('round 2 N1: after an opener has opened the form, a save that closes the finding shows no refusal and takes no focus to one', async ({ browser }) => {
  const p = await addProject(fx, { name: 'Opener then close' });
  await decide(p.id, 'Q-PP-05', 'partly');
  const area = await openArea(p.id, 'PP-03');
  const page = await as(browser, 'owner');
  await page.goto(`${s15(p.id, area.id)}?add=1#f-mitigations`);
  await expect.poll(() => focusInForm(page)).toBe(true);
  await expect.poll(() => new URL(page.url()).search).toBe('');
  // Round 3: clearing the address leaves focus where it was, in the form.
  expect(await focusInForm(page)).toBe(true);
  const form = page.getByRole('region', { name: FINDINGS_COPY.finding.mitigations }).locator('form');
  await form.getByRole('radio', { name: 'Done', exact: true }).check();
  await form.getByLabel(FINDINGS_COPY.mitigationForm.assignedLabel).selectOption({ index: 1 });
  await form.getByLabel('Day').fill('1');
  await form.getByLabel('Month').fill('12');
  await form.getByLabel('Year').fill('2026');
  await form.getByLabel(FINDINGS_COPY.mitigationForm.what).fill('Checked the data against the people it serves.');
  await form.getByLabel(FINDINGS_COPY.mitigationForm.noArtefact).check();
  await form.getByLabel(FINDINGS_COPY.mitigationForm.noArtefactWhy).fill('The check was done in a meeting.');
  await form.getByRole('button', { name: FINDINGS_COPY.mitigationForm.save }).click();
  await expect.poll(async () => (await testDb.mitigationVersion.count({ where: { findingId: area.id } }))).toBe(1);
  // The save's refresh has rendered the closed finding (the state line), so a refusal would be on the page by now.
  await expect(page.locator('.finding-header')).toContainText(FINDINGS_COPY.labels.closedByMitigation);
  await expect(form).toHaveCount(0);
  await expect(page.locator('#f-form-request')).toHaveCount(0);
  expect(await page.evaluate(() => document.activeElement?.id ?? '')).not.toBe('f-form-request');
  // Round 3 (ruling X-4): the closing save lands focus on the mitigations heading.
  await expect(page.locator('#f-mitigations')).toBeFocused();
  // The cause: the opener is taken out of the address once honoured (the hash kept), so the refresh has none to refuse.
  expect(new URL(page.url()).search).toBe('');
  expect(new URL(page.url()).hash).toBe('#f-mitigations');
});

test('sfh H1 in the browser: a draft on this device and "Use this control" give the chosen control, said, with focus in the form', async ({ browser }) => {
  const p = await addProject(fx, { name: 'Draft project' });
  await decide(p.id, 'Q-PP-05', 'partly');
  const area = await openArea(p.id, 'PP-03');
  const ids = [...(content().areas.get('PP-03')?.controls ?? [])];
  const page = await as(browser, 'owner');
  await page.goto(`${s15(p.id, area.id)}?control=${ids[0]}#f-mitigations`);
  await page.locator('textarea[name="what"]').fill('Words kept in the draft.');
  // The draft is written on each change (UX-26); wait for it before leaving.
  await expect.poll(() => page.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith('makrai.draft.v1:') && k.includes(':m:')))).toBe(true);
  await page.goto(`${s15(p.id, area.id)}?control=${ids[1]}#f-mitigations`);
  await expect(page.locator('select[name="followsControl"]')).toHaveValue(ids[1]);
  await expect(page.locator('textarea[name="what"]')).toHaveValue('Words kept in the draft.');
  await expect(page.locator('.finding-control-notice')).toContainText(A.draftControlApplied);
  await expect(page.locator('.finding-control-notice bdi')).toHaveText(ids[1]);
  await expect.poll(() => focusInForm(page)).toBe(true);
});

/** Fills and saves the open add form as Done with no artefact, which closes a finding with no other open work. */
async function saveDone(page: Page): Promise<void> {
  const form = page.getByRole('region', { name: FINDINGS_COPY.finding.mitigations }).locator('form');
  await form.getByRole('radio', { name: 'Done', exact: true }).check();
  await form.getByLabel(FINDINGS_COPY.mitigationForm.assignedLabel).selectOption({ index: 1 });
  await form.getByLabel('Day').fill('1');
  await form.getByLabel('Month').fill('12');
  await form.getByLabel('Year').fill('2026');
  await form.getByLabel(FINDINGS_COPY.mitigationForm.what).fill('Checked the data against the people it serves.');
  await form.getByLabel(FINDINGS_COPY.mitigationForm.noArtefact).check();
  await form.getByLabel(FINDINGS_COPY.mitigationForm.noArtefactWhy).fill('The check was done in a meeting.');
  await form.getByRole('button', { name: FINDINGS_COPY.mitigationForm.save }).click();
}

test('round 3 R2-1: a second "Use this control" while the form is open moves focus into the new form; a closing save then lands on the mitigations heading', async ({ browser }) => {
  const p = await addProject(fx, { name: 'Two controls' });
  await decide(p.id, 'Q-PP-05', 'partly');
  const area = await openArea(p.id, 'PP-03');
  const ids = [...(content().areas.get('PP-03')?.controls ?? [])];
  const page = await as(browser, 'owner');
  await page.goto(`${s15(p.id, area.id)}?control=${ids[0]}#f-mitigations`);
  await expect.poll(() => focusInForm(page)).toBe(true);
  await expect.poll(() => new URL(page.url()).search).toBe('');
  // A client navigation (no reload): mark the window, then follow the second control's link.
  await page.evaluate(() => { (window as unknown as { __noReload: boolean }).__noReload = true; });
  await page.getByRole('link', { name: A.namedAction(A.useControl, content().controls.get(ids[1])?.name as string) }).click();
  await expect(page.locator('select[name="followsControl"]')).toHaveValue(ids[1]);
  await expect.poll(() => focusInForm(page)).toBe(true);
  expect(await page.evaluate(() => (window as unknown as { __noReload?: boolean }).__noReload)).toBe(true);
  await saveDone(page);
  await expect(page.locator('.finding-header')).toContainText(FINDINGS_COPY.labels.closedByMitigation);
  await expect(page.locator('#f-mitigations')).toBeFocused();
});

test('round 3 R3-1: after arriving at #f-close and accepting the risk, a reopen leaves focus on "Reopened.", and the address drops the hash', async ({ browser }) => {
  const p = await addProject(fx, { name: 'Accept then reopen' });
  await decide(p.id, 'Q-PP-05', 'partly');
  const area = await openArea(p.id, 'PP-03');
  const page = await as(browser, 'owner');
  // S-14's "Accept the risk" lands here: focus starts in the accept form.
  await page.goto(acceptAt(p.id, area.id));
  await expect(page.getByLabel(FINDINGS_COPY.acceptRisk.acceptedBy)).toBeFocused();
  // Once honoured, the hash leaves the address, so a later render cannot act on it again. This is a full page load at the
  // hash, the case Next's router put the hash back for (see FocusAcceptOnArrival). Taking it out leaves focus in the form.
  await expect.poll(() => new URL(page.url()).hash).toBe('');
  await expect(page.getByLabel(FINDINGS_COPY.acceptRisk.acceptedBy)).toBeFocused();
  await page.getByLabel(FINDINGS_COPY.acceptRisk.acceptedBy).selectOption({ index: 1 });
  await page.getByLabel(FINDINGS_COPY.acceptRisk.reason).fill('Accepted, then reopened.');
  await page.getByRole('button', { name: FINDINGS_COPY.acceptRisk.submit }).click();
  await expect.poll(() => testDb.acceptedRisk.count({ where: { findingId: area.id } })).toBe(1);
  const ACT = FINDINGS_COPY.actions;
  await page.getByRole('button', { name: ACT.reopenTrigger }).click();
  await page.getByLabel(ACT.reason).fill('The budget came through.');
  await page.getByRole('button', { name: ACT.reopenSubmit }).click();
  const reopened = page.getByRole('status').filter({ hasText: ACT.reopenedDone });
  await expect(reopened).toBeVisible();
  // The finding is open again, so the accept form is back; focus stays on the outcome, not in that form (R3-1).
  await expect(page.getByLabel(FINDINGS_COPY.acceptRisk.acceptedBy)).toBeVisible();
  await expect(reopened).toBeFocused();
  // Task 13 fix wave, I-1: the refresh draws the accept form above the line, and the line is still on screen (WCAG 2.4.3).
  await expect(reopened).toBeInViewport({ ratio: 1 });
  await expectRoomBelow(page, reopened);
  // Neither refresh (after the accept, after the reopen) brought the hash back.
  expect(new URL(page.url()).hash).toBe('');
});

test('round 3 R3-1: arriving at #f-close on a finding already closed by acceptance takes no focus, and a reopen leaves focus on "Reopened."', async ({ browser }) => {
  const p = await addProject(fx, { name: 'Closed, then reopened' });
  await decide(p.id, 'Q-PP-05', 'partly');
  const area = await openArea(p.id, 'PP-03');
  const page = await as(browser, 'owner');
  await page.goto(s15(p.id, area.id));
  await page.getByLabel(FINDINGS_COPY.acceptRisk.acceptedBy).selectOption({ index: 1 });
  await page.getByLabel(FINDINGS_COPY.acceptRisk.reason).fill('Accepted before the link was opened.');
  await page.getByRole('button', { name: FINDINGS_COPY.acceptRisk.submit }).click();
  await expect.poll(() => testDb.acceptedRisk.count({ where: { findingId: area.id } })).toBe(1);
  // A kept or pasted link to #f-close, opened once the finding is closed: a full page load, from another page (from S-15
  // itself the browser would only move to the fragment).
  await page.goto(s14(p.id));
  await page.goto(acceptAt(p.id, area.id));
  const ACT = FINDINGS_COPY.actions;
  await expect(page.getByRole('button', { name: ACT.reopenTrigger })).toBeVisible();
  // There is no accept form to start in, so nothing takes focus; the hash still leaves the address on this arrival.
  await expect.poll(() => new URL(page.url()).hash).toBe('');
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
  await page.getByRole('button', { name: ACT.reopenTrigger }).click();
  await page.getByLabel(ACT.reason).fill('The budget came through.');
  await page.getByRole('button', { name: ACT.reopenSubmit }).click();
  const reopened = page.getByRole('status').filter({ hasText: ACT.reopenedDone });
  await expect(reopened).toBeVisible();
  // The accept form is back, and the arrival is long over: focus stays on the outcome.
  await expect(page.getByLabel(FINDINGS_COPY.acceptRisk.acceptedBy)).toBeVisible();
  await expect(reopened).toBeFocused();
  await expect(reopened).toBeInViewport({ ratio: 1 });
  await expectRoomBelow(page, reopened);
  expect(new URL(page.url()).hash).toBe('');
});

// Task 13 fix wave, I-1 (screen and react reviews; 13b's A1): the refresh after a reopen draws the open finding's accept form
// above the status line, which held focus off screen. At both widths, by mouse and by keyboard, "Reopened." keeps focus and
// stays wholly in view.
for (const [width, via] of [[1280, 'mouse'], [1280, 'keyboard'], [375, 'mouse'], [375, 'keyboard']] as const) {
  test(`I-1: after a reopen by ${via} at ${width} px, the focused "Reopened." is in view`, async ({ browser }) => {
    const p = await addProject(fx, { name: `Reopen in view ${width} ${via}` });
    await decide(p.id, 'Q-PP-05', 'partly');
    const area = await openArea(p.id, 'PP-03');
    const page = await as(browser, 'owner', width);
    await page.goto(s15(p.id, area.id));
    await page.getByLabel(FINDINGS_COPY.acceptRisk.acceptedBy).selectOption({ index: 1 });
    await page.getByLabel(FINDINGS_COPY.acceptRisk.reason).fill('Accepted, then reopened.');
    await page.getByRole('button', { name: FINDINGS_COPY.acceptRisk.submit }).click();
    await expect.poll(() => testDb.acceptedRisk.count({ where: { findingId: area.id } })).toBe(1);
    const ACT = FINDINGS_COPY.actions;
    const trigger = page.getByRole('button', { name: ACT.reopenTrigger });
    const submit = page.getByRole('button', { name: ACT.reopenSubmit });
    if (via === 'mouse') {
      await trigger.click();
      await page.getByLabel(ACT.reason).fill('The budget came through.');
      await submit.click();
    } else {
      await trigger.focus();
      await page.keyboard.press('Enter');
      await expect(page.getByLabel(ACT.reason)).toBeFocused();
      await page.keyboard.type('The budget came through.');
      await submit.focus();
      await page.keyboard.press('Enter');
    }
    const reopened = page.getByRole('status').filter({ hasText: ACT.reopenedDone });
    await expect(page.getByLabel(FINDINGS_COPY.acceptRisk.acceptedBy)).toBeVisible();
    await expect(reopened).toBeFocused();
    await expect(reopened).toBeInViewport({ ratio: 1 });
    await expectRoomBelow(page, reopened);
  });
}

// Task 13 re-review m3 (sfh review M7): an add form whose chosen control the finding stopped offering while it was open lists only
// that control. Setting it to none must keep the picker drawn and focused (`controlPickerKept`, set during render in MitigationForm),
// not unmount the select under focus. The finding stops offering controls when its one covered line closes, and another form's
// save refreshes the page under the open add form.
test('sfh M7: an add form whose chosen control is no longer offered keeps its picker, focused, when set to none', async ({ browser }) => {
  const p = await addProject(fx, { name: 'Picker kept' });
  await decide(p.id, 'Q-PP-02', 'partly');   // 0.0.3-fixture: carries noControlCovers; primary area PP-01
  await decide(p.id, 'Q-PP-07', 'partly');   // PP-01, covered: the area's controls are offered
  const area = await openArea(p.id, 'PP-01');
  const other = await addMitigationVersion(fx, area.id, { status: 'planned', owner: 'owner', dueDate: '2027-03-20' });
  const page = await as(browser, 'owner');
  const [chosen] = content().areas.get('PP-01')?.controls ?? [];
  await page.goto(`${s15(p.id, area.id)}?control=${chosen}#f-mitigations`);
  const addPicker = page.locator('select[name="followsControl"]');
  await expect(addPicker).toHaveValue(chosen);
  const pickerId = await addPicker.getAttribute('id');
  const picker = page.locator(`[id="${pickerId}"]`);
  // The covered line closes: only the flagged line is open, so the finding offers no control now.
  await decide(p.id, 'Q-PP-07', 'done');
  const card = page.locator(`[data-mitigation-id="${other.mitigationId}"]`);
  await card.getByRole('button', { name: FINDINGS_COPY.finding.updateMitigation }).click();
  await card.getByRole('radio', { name: 'In progress' }).check();
  await card.getByRole('button', { name: FINDINGS_COPY.mitigationForm.save }).click();
  await expect.poll(() => testDb.mitigationVersion.count({ where: { mitigationId: other.mitigationId } })).toBe(2);
  // After the refresh the add form's list is its own choice alone, shown as no longer offered.
  await expect(picker.locator('option:checked')).toHaveText(FINDINGS_COPY.finding.namedId(FINDINGS_COPY.mitigation.noLongerSuggested(content().controls.get(chosen)?.name ?? null), chosen));
  await picker.focus();
  await picker.selectOption('');
  await expect(picker).toBeVisible();
  await expect(picker).toHaveValue('');
  await expect(picker).toBeFocused();
});

// Ruling T13-R2 (react review M-2, reproduced on the production build): a full load at S-14's accept link, then a return to the
// same finding by client navigation within the route cache's stale time. Next kept the first load's address, hash included, as the
// cached address of the bare path and pushed `#f-close` again, so the arrival fired twice. The return must not put the hash back in
// the address or move focus into the accept form.
test('T13-R2: after a full load at S-14\'s accept link, going back to S-14 and opening the finding again takes no focus and leaves no hash', async ({ browser }) => {
  const p = await addProject(fx, { name: 'Return after f-close' });
  await decide(p.id, 'Q-PP-05', 'partly');
  const area = await openArea(p.id, 'PP-03');
  const page = await as(browser, 'owner');
  // S-14's own link, opened as a full page load (a new tab, or a kept link).
  await page.goto(s14(p.id));
  const link = await page.locator('[data-area="PP-03"]').getByRole('link', { name: A.namedAction(A.acceptRisk, areaName('PP-03')) }).getAttribute('href');
  await page.goto(link as string);
  await expect(page.getByLabel(FINDINGS_COPY.acceptRisk.acceptedBy)).toBeFocused();
  await expect.poll(() => new URL(page.url()).hash).toBe('');
  expect(new URL(page.url()).search).toBe('');
  await page.getByRole('link', { name: FINDINGS_COPY.finding.backToFindings }).click();
  await page.waitForURL((u) => u.pathname === s14(p.id));
  await page.locator('[data-area="PP-03"] .finding-area__name a').click();
  await page.waitForURL((u) => u.pathname === s15(p.id, area.id));
  await expect(page.getByLabel(FINDINGS_COPY.acceptRisk.acceptedBy)).toBeVisible();
  // Give a late effect or scroll the time it would take to act, then read the address and the focus.
  await page.waitForTimeout(500);
  expect(new URL(page.url()).hash).toBe('');
  await expect(page.getByLabel(FINDINGS_COPY.acceptRisk.acceptedBy)).not.toBeFocused();
});

test('T9-R3: an area finding whose open lines no control covers shows no controls on S-15 or S-14, and gains them with a covered line', async ({ browser }) => {
  const p = await addProject(fx, { name: 'No control covers' });
  await decide(p.id, 'Q-PP-02', 'partly');   // 0.0.3-fixture: Q-PP-02 carries noControlCovers; its primary area is PP-01
  const area = await openArea(p.id, 'PP-01');
  const page = await as(browser, 'owner', 375);
  await page.goto(s15(p.id, area.id));
  await expect(page.locator('[data-line="Q-PP-02"]')).toContainText(A.noControlCovers);
  await expect(page.locator('#f-ways')).toHaveCount(0);
  await expect(page.getByRole('link', { name: new RegExp(`^${A.useControl}`) })).toHaveCount(0);
  await expectNoSeriousA11yViolations(page, 'S-15 with only a line no control covers, at 375 px');
  // The owner's answers of 1 Dec 2026 ("Hide them in the form too"; "Point to writing one"): "Use this control" for one of the
  // area's controls is refused in words that point to writing one, and the add form has no control picker.
  const pp01 = [...(content().areas.get('PP-01')?.controls ?? [])];
  await page.goto(`${s15(p.id, area.id)}?control=${pp01[0]}#f-mitigations`);
  await expect(page.locator('#f-form-request')).toBeFocused();
  await expect(page.locator('#f-form-request')).toContainText(A.formRefused.none_covered);
  await expect(page.locator('#f-form-request bdi')).toHaveText(pp01[0]);
  // The accept-risk form shares the class, so the add form is looked for inside the mitigations section.
  const mitigations = page.locator('section[aria-labelledby="f-mitigations"]');
  await expect(mitigations.locator('form')).toHaveCount(0);
  await mitigations.getByRole('button', { name: A.addMitigation, exact: true }).click();
  await expect(mitigations.locator('textarea[name="what"]')).toBeVisible();
  await expect(page.locator('select[name="followsControl"]')).toHaveCount(0);
  await expectNoSeriousA11yViolations(page, 'S-15 add form with no control offered, at 375 px');
  await page.goto(s14(p.id));
  await expect(page.locator('[data-area="PP-01"] .finding-area__ways')).toHaveCount(0);
  await decide(p.id, 'Q-PP-07', 'partly');
  await page.goto(s15(p.id, area.id));
  await expect(page.locator('#f-ways')).toHaveCount(1);
  // With a covered open line the area's controls are offered again, and "Use this control" opens the form with the control chosen.
  await page.goto(`${s15(p.id, area.id)}?control=${pp01[0]}#f-mitigations`);
  await expect(page.locator('select[name="followsControl"]')).toHaveValue(pp01[0]);
  await page.goto(s15(p.id, area.id));
  await page.goto(s14(p.id));
  await expect(page.locator('[data-area="PP-01"] .finding-area__ways a')).toHaveAttribute('href', `${s15(p.id, area.id)}#f-ways`);
});
