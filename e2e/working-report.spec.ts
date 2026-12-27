import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { expect, request as pwRequest, test } from '@playwright/test';
import type { OrgRole } from '@prisma/client';
import { org, seat, signIn } from './helpers/s18';
import { CONTROLS_AFTER_APPROVAL, WORKING_REPORT_PAGE } from '../lib/documents/copy';
import { PROJECT_COPY } from '../lib/project/copy';
import { pdfPageRuns } from '../__tests__/helpers/pdfText';
import { failOnDialog } from './helpers/dialogs';
import { expectNoSeriousA11yViolations } from './helpers/a11y';
import { RUNNING_SEMVER } from './helpers/runningContent';

/**
 * The working report page, `…/projects/<id>/report`. The fixture
 * organisation of e2e/fixtures/manifest.ts; the project, its answers and its open items are made through the real routes with each
 * seat's own session. The fixture content has no approved risk-area mapping, so no control is suggested.
 */
const W = PROJECT_COPY.workingReport;

async function api<T>(baseURL: string, role: OrgRole, path: string, data: Record<string, unknown>): Promise<T> {
  const ctx = await pwRequest.newContext({ baseURL, storageState: seat(role).storageStatePath });
  try {
    const res = await ctx.post(path, { data });
    if (!res.ok()) throw new Error(`${path} answered ${res.status()}: ${await res.text()}`);
    return (await res.json()) as T;
  } finally {
    await ctx.dispose();
  }
}

/** A project with one answer that is done and one that is not yet, so page 1 has an open item (the shortfall the second one raises). */
async function projectWithAnswers(baseURL: string): Promise<{ id: string; address: string }> {
  const p = await api<{ id: string }>(baseURL, 'owner', `/api/v1/orgs/${org.slug}/projects`, { requestId: randomUUID(), name: `Working report ${randomUUID().slice(0, 8)}`, aiSystemType: 'classification' });
  const decide = (questionId: string, status: string, reasonCode: string | null = null) => api(baseURL, 'assessor', `/api/v1/orgs/${org.slug}/projects/${p.id}/decisions`, {
    requestId: randomUUID(), stage: 'pre-processing', questionId, contentSemver: RUNNING_SEMVER, baseVersionNumber: null, status, scopeAnswer: null, optionsInPlace: [],
    reasonCode, reason: `End-to-end reason ${randomUUID()} for this decision.`, decidedBy: { kind: 'outside_role', role: 'principal_investigator' },
    declaredDate: '2026-10-30', evidenceIds: [],
  });
  await decide('Q-PP-12', 'done');
  await decide('Q-PP-01', 'not_yet', 'ny_planned_later');
  return { id: p.id, address: `/orgs/${org.slug}/projects/${p.id}/report` };
}

test('G1: a Viewer opens the working report and downloads the whole PDF', async ({ page, baseURL }) => {
  test.setTimeout(120_000);
  failOnDialog(page);
  const project = await projectWithAnswers(baseURL!);
  await signIn(page, 'viewer');
  await page.goto(project.address);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(PROJECT_COPY.titles.workingReport);
  await expect(page.getByRole('heading', { level: 2, name: WORKING_REPORT_PAGE.title })).toBeVisible();
  await expect(page.locator('[data-report-draft]')).toContainText(/^Draft · from answers as of /);
  const whole = page.getByRole('link', { name: W.downloadAll });
  const [download] = await Promise.all([page.waitForEvent('download'), whole.click()]);
  expect(download.suggestedFilename()).toMatch(/^working-report-draft-\d{4}-\d{2}-\d{2}-all\.pdf$/);
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const c of stream) chunks.push(c as Buffer);
  expect(Buffer.concat(chunks).subarray(0, 5).toString('latin1')).toBe('%PDF-');
  // One link per part the PDF holds, in its order: page 1, the two cards, and the plan of the one stage with answers.
  const parts = page.getByRole('list', { name: W.partsHeading }).getByRole('link');
  await expect(parts).toHaveCount(4);
  expect(await parts.evaluateAll((as) => as.map((a) => new URL((a as HTMLAnchorElement).href).searchParams.get('part'))))
    .toEqual(['summary', 'data_card', 'model_card', 'mitigation_plan:pre-processing']);
});

test('anti-goal 1: scrolled to the middle of the draft data card, the draft line is inside the viewport', async ({ page, baseURL }) => {
  test.setTimeout(120_000);
  const project = await projectWithAnswers(baseURL!);
  await signIn(page, 'viewer');
  await page.goto(project.address);
  const field = page.locator('#field-data_card-DC-17');
  await field.scrollIntoViewIfNeeded();
  await field.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  const banner = page.locator('[data-report-draft]');
  await expect(banner).toBeVisible();
  const box = await banner.boundingBox();
  const view = page.viewportSize();
  expect(box, 'the banner has a box').not.toBeNull();
  expect(view, 'the page has a viewport').not.toBeNull();
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.y + box!.height).toBeLessThanOrEqual(view!.height);
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(view!.width);
  // The field really is in the middle of the page, so the test has scrolled.
  expect(await page.evaluate(() => Math.max(window.scrollY, ...Array.from(document.querySelectorAll('*')).map((e) => e.scrollTop)))).toBeGreaterThan(300);
});

/**
 * SC 2.4.11 Focus Not Obscured: the draft line sticks to the top of the scroll area, so a link that is inside the window but
 * under the line counts as on screen and a focus move does not scroll to it. With the download links scrolled partly under the
 * line, Shift+Tab up through them must leave each focused link wholly below the line's foot.
 */
/** Larger text: html's size is fixed in app/globals.css, so a browser's text-size setting does not reach the page; a forced 24 px root stands in. */
const LARGER_TEXT = 'html { font-size: 24px !important; }';

for (const [width, height, larger] of [[375, 812, false], [1280, 900, false], [375, 812, true]] as const) {
  test(`SC 2.4.11: at ${width} px${larger ? ' with larger text' : ''}, Shift+Tab up through the download links leaves each one below the draft line`, async ({ page, baseURL }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width, height });
    const project = await projectWithAnswers(baseURL!);
    await signIn(page, 'viewer');
    if (larger) await page.addInitScript((css) => { document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = css; document.head.appendChild(s); }); }, LARGER_TEXT);
    await page.goto(project.address);
    // The line has measured itself (ReportDraftLine) before the walk starts.
    await expect.poll(() => page.evaluate(() => document.documentElement.style.getPropertyValue('--report-draft-h'))).not.toBe('');
    const links = page.locator('main a').filter({ hasText: /\(PDF\)$/ });
    const count = await links.count();
    expect(count, 'the page has download links').toBeGreaterThan(2);
    // The last link just below the line, the others above it under the line; focus on the control after the list, placed
    // without a scroll of its own, as when a person who has read on tabs back.
    await page.evaluate(() => {
      const pdf = [...document.querySelectorAll<HTMLElement>('main a')].filter((a) => /\(PDF\)$/.test((a.textContent ?? '').trim()));
      const last = pdf[pdf.length - 1];
      const line = document.querySelector('[data-report-draft]') as HTMLElement;
      const frame = document.querySelector('.page-frame') as HTMLElement | null;
      const scroller = frame !== null && getComputedStyle(frame).overflowY === 'auto' ? frame : (document.scrollingElement as HTMLElement);
      const top = scroller === frame ? frame.getBoundingClientRect().top : 0;
      // Instant: the document scrolls smoothly (app/globals.css), and a scroll still moving would be measured mid-way.
      scroller.scrollBy({ top: last.getBoundingClientRect().top - top - (line.offsetHeight + 8), behavior: 'instant' });
      const all = [...document.querySelectorAll<HTMLElement>('main a[href], main button')];
      all[all.indexOf(last) + 1].focus({ preventScroll: true });
    });
    const focused = () => page.evaluate(() => {
      const a = (document.activeElement as HTMLElement).getBoundingClientRect();
      return { name: (document.activeElement?.textContent ?? '').trim(), top: a.top, line: (document.querySelector('[data-report-draft]') as HTMLElement).getBoundingClientRect().bottom };
    });
    for (let i = 0; i < count; i++) {
      await page.keyboard.press('Shift+Tab');
      const f = await focused();
      expect(f.name).toMatch(/\(PDF\)$/);
      // Polled: below 1024 px the document scrolls smoothly (app/globals.css), so the focus scroll ends a moment after the key.
      await expect.poll(async () => { const now = await focused(); return now.top - now.line; }, { message: `"${f.name}" is wholly below the draft line` }).toBeGreaterThanOrEqual(0);
    }
  });
}

test('SC 2.4.11: the scroll padding follows the draft line\'s measured height, also when larger text makes it taller', async ({ page, baseURL }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 375, height: 812 });
  const project = await projectWithAnswers(baseURL!);
  await signIn(page, 'viewer');
  await page.goto(project.address);
  const read = () => page.evaluate(() => ({
    line: (document.querySelector('[data-report-draft]') as HTMLElement).offsetHeight,
    measured: document.documentElement.style.getPropertyValue('--report-draft-h'),
    padding: parseFloat(getComputedStyle(document.documentElement).scrollPaddingBlockStart),
  }));
  await expect.poll(async () => { const r = await read(); return r.measured === `${r.line}px`; }, { message: 'the line has measured itself' }).toBe(true);
  // Taller than the 5rem the padding falls back to before the line has measured itself, so only the measurement covers it.
  await page.addStyleTag({ content: LARGER_TEXT });
  await expect.poll(async () => { const r = await read(); return r.measured === `${r.line}px` && r.line > 90; }, { message: 'the measurement follows the taller line' }).toBe(true);
  const r = await read();
  expect(r.padding, 'the scroll padding clears the taller line').toBeGreaterThan(r.line);
});

/**
 * A link that straddles the scroll padding's edge, its top under the line and more than half of it below the padding: Firefox
 * counts it as on screen and does not scroll to it on focus, so the reveal on keyboard focus (ReportDraftLine) must.
 */
test('SC 2.4.11: Shift+Tab onto a link that straddles the scroll padding\'s edge brings it wholly below the draft line', async ({ page, baseURL }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 375, height: 812 });
  const project = await projectWithAnswers(baseURL!);
  await signIn(page, 'viewer');
  await page.goto(project.address);
  await expect.poll(() => page.evaluate(() => document.documentElement.style.getPropertyValue('--report-draft-h'))).not.toBe('');
  const pdf = page.locator('main a').filter({ hasText: /\(PDF\)$/ });
  const name = ((await pdf.first().textContent()) ?? '').trim();
  await page.evaluate(() => {
    const links = [...document.querySelectorAll<HTMLElement>('main a')].filter((a) => /\(PDF\)$/.test((a.textContent ?? '').trim()));
    const [first, next] = links;
    const scroller = document.scrollingElement as HTMLElement;
    const edge = parseFloat(getComputedStyle(scroller).scrollPaddingBlockStart);
    const r = first.getBoundingClientRect();
    // 40 % of the link above the padding's edge (under the line), 60 % below it.
    scroller.scrollBy({ top: r.top - (edge - 0.4 * r.height), behavior: 'instant' });
    next.focus({ preventScroll: true });
  });
  await page.keyboard.press('Shift+Tab');
  const focused = () => page.evaluate(() => ({
    name: (document.activeElement?.textContent ?? '').trim(),
    gap: (document.activeElement as HTMLElement).getBoundingClientRect().top - (document.querySelector('[data-report-draft]') as HTMLElement).getBoundingClientRect().bottom,
  }));
  expect((await focused()).name).toBe(name);
  await expect.poll(async () => (await focused()).gap, { message: `"${name}" is wholly below the draft line` }).toBeGreaterThanOrEqual(0);
});

/** The box that scrolls the report: the page frame from 1024 px, the document below it (shell.css). */
const scrollTopOf = (page: import('@playwright/test').Page) => page.evaluate(() => {
  const frame = document.querySelector('.page-frame') as HTMLElement | null;
  return (frame !== null && getComputedStyle(frame).overflowY === 'auto' ? frame : (document.scrollingElement as HTMLElement)).scrollTop;
});

/**
 * The reveal is for keyboard focus only. A mouse press on plain text focuses the page's main region (it takes focus for the skip
 * link, and holds the draft line), and must not move the page or break the selection the press starts.
 */
for (const [width, height] of [[375, 812], [1280, 900]] as const) {
  test(`SC 2.4.11: at ${width} px, a mouse press and drag on report text near the page's foot keeps the page still and selects the text`, async ({ page, baseURL }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width, height });
    const project = await projectWithAnswers(baseURL!);
    await signIn(page, 'viewer');
    await page.goto(project.address);
    await expect.poll(() => page.evaluate(() => document.documentElement.style.getPropertyValue('--report-draft-h'))).not.toBe('');
    // The page scrolled to its foot (the footer in view); the press lands on a line of plain text that is wholly on screen.
    const at = await page.evaluate(() => {
      const frame = document.querySelector('.page-frame') as HTMLElement | null;
      const scroller = frame !== null && getComputedStyle(frame).overflowY === 'auto' ? frame : (document.scrollingElement as HTMLElement);
      scroller.scrollTo({ top: scroller.scrollHeight, behavior: 'instant' });
      const line = (document.querySelector('[data-report-draft]') as HTMLElement).getBoundingClientRect();
      const texts = [...document.querySelectorAll<HTMLElement>('main p')].filter((p) => {
        const r = p.getBoundingClientRect();
        return p.closest('a, button, [data-report-draft]') === null && (p.textContent ?? '').trim().length > 12 && r.top > line.bottom + 8 && r.bottom < window.innerHeight - 8 && r.width > 120;
      });
      const p = texts[texts.length - 1];
      const r = p.getBoundingClientRect();
      return { x: r.left + 4, y: r.top + Math.min(r.height / 2, 10), text: (p.textContent ?? '').trim() };
    });
    const before = await scrollTopOf(page);
    await page.mouse.move(at.x, at.y);
    await page.mouse.down();
    await page.mouse.move(at.x + 100, at.y, { steps: 5 });
    await page.mouse.up();
    expect(await scrollTopOf(page), 'the press did not move the page').toBe(before);
    const selected = await page.evaluate(() => window.getSelection()?.toString() ?? '');
    expect(selected.length, 'the drag selected text').toBeGreaterThan(3);
    expect(at.text, 'the selection is the pressed text').toContain(selected.trim());
  });
}

test('SC 2.4.11: a press near the top of a link partly under the draft line follows that link', async ({ page, baseURL }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 375, height: 812 });
  const project = await projectWithAnswers(baseURL!);
  await signIn(page, 'viewer');
  await page.goto(project.address);
  await expect.poll(() => page.evaluate(() => document.documentElement.style.getPropertyValue('--report-draft-h'))).not.toBe('');
  const link = page.locator('main a').filter({ hasText: /\(PDF\)$/ }).nth(1);
  const name = ((await link.textContent()) ?? '').trim();
  // The link's top 12 px under the line, the rest below it; a click is recorded and kept from starting the download.
  const at = await link.evaluate((a) => {
    const line = (document.querySelector('[data-report-draft]') as HTMLElement);
    (document.scrollingElement as HTMLElement).scrollBy({ top: a.getBoundingClientRect().top - (line.getBoundingClientRect().height - 12), behavior: 'instant' });
    document.addEventListener('click', (e) => { (window as unknown as { clicked: string }).clicked = ((e.target as Element).closest('a')?.textContent ?? '').trim(); e.preventDefault(); }, { capture: true, once: true });
    const r = a.getBoundingClientRect();
    return { x: r.left + Math.min(r.width / 2, 40), y: line.getBoundingClientRect().bottom + 2 };
  });
  await page.mouse.click(at.x, at.y);
  expect(await page.evaluate(() => (window as unknown as { clicked?: string }).clicked ?? ''), 'the press clicked the link it landed on').toBe(name);
});

test('anti-goal 1: a browser printout of the report carries the draft line on every page', async ({ page, baseURL }) => {
  test.setTimeout(120_000);
  const project = await projectWithAnswers(baseURL!);
  await signIn(page, 'viewer');
  await page.goto(project.address);
  const line = (await page.locator('[data-report-draft]').innerText()).replace(/\s+/g, ' ').trim();
  expect(line).toMatch(/^Draft · from answers as of /);
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ media: 'print', colorScheme });
    const pdf = await page.pdf({ format: 'A4' });
    const pages = pdfPageRuns(pdf).map((runs) => runs.join('').replace(/\s+/g, ' '));
    expect(pages.length, `the ${colorScheme} printout runs over several pages`).toBeGreaterThan(1);
    const squash = (s: string) => s.replace(/\s+/g, '');
    pages.forEach((text, i) => expect(squash(text), `${colorScheme} printed page ${i + 1} carries the draft line`).toContain(squash(line)));
    // Print is black on white whatever the theme (DESIGN.md): the computed colour of every heading level and of all the text is the print ink.
    for (const level of ['h1', 'h2', 'h3', 'h4']) {
      const colours = await page.locator(`.report ${level}`).evaluateAll((els) => els.map((e) => getComputedStyle(e).color));
      expect(colours.length, `the report has ${level} headings`).toBeGreaterThan(0);
      expect(new Set(colours), `${colorScheme} print ${level} colour`).toEqual(new Set(['rgb(0, 0, 0)']));
    }
    const textColours = await page.locator('.report').evaluate((root) => {
      const found = new Set<string>();
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n !== null; n = walker.nextNode()) {
        const el = n.parentElement;
        if (el !== null && (n.textContent ?? '').trim() !== '' && getComputedStyle(el).display !== 'none') found.add(getComputedStyle(el).color);
      }
      return Array.from(found);
    });
    expect(textColours, `${colorScheme} print text colours`).toEqual(['rgb(0, 0, 0)']);
  }
});

test('anti-goal 3: with fixture content, no control is suggested on page 1', async ({ page, baseURL }) => {
  test.setTimeout(120_000);
  const project = await projectWithAnswers(baseURL!);
  await signIn(page, 'viewer');
  await page.goto(project.address);
  const summary = page.locator('#report-summary');
  // Not vacuous: page 1 does list an open item, so a suggested control would have a place to appear.
  await expect(summary.getByRole('heading', { level: 3, name: WORKING_REPORT_PAGE.nextSteps })).toBeVisible();
  expect(await summary.locator('[data-open-item]').count(), 'page 1 lists at least one open item').toBeGreaterThan(0);
  // The rendered text: the sentence holds two closed definitions, whose words are in the page but not shown.
  await expect(summary).toContainText(CONTROLS_AFTER_APPROVAL, { useInnerText: true });
  await expect(summary.getByText(WORKING_REPORT_PAGE.controls, { exact: true })).toHaveCount(0);
  await expect(summary.locator('[data-control]')).toHaveCount(0);
  await expect(summary.getByText(WORKING_REPORT_PAGE.hasNotebook)).toHaveCount(0);
});

test('anti-goal 4: the page holds no control a role can see and not use (links only, no button or field)', async ({ page, baseURL }) => {
  test.setTimeout(120_000);
  const project = await projectWithAnswers(baseURL!);
  for (const role of ['viewer', 'owner'] as const) {
    await signIn(page, role);
    await page.goto(project.address);
    await expect(page.locator('[data-report-draft]')).toBeVisible();
    await expectNoSeriousA11yViolations(page, `working report, ${role}`);
    // A term tip's (i) is usable by every role (it only opens the term's definition), so it
    // is the one button allowed; every other button, and every textbox, is still 0.
    await expect(page.locator('main').getByRole('button').and(page.locator(':not(.ui-term-tip__button)'))).toHaveCount(0);
    const tips = page.locator('main').getByRole('button').and(page.locator('.ui-term-tip__button'));
    for (const target of await tips.evaluateAll((bs) => bs.map((b) => b.getAttribute('popovertarget')))) expect(target, 'a term tip opens its popover').toBeTruthy();
    await expect(page.locator('main').getByRole('textbox')).toHaveCount(0);
    // Every download link answers 200 for that role, so none is shown and then refused.
    const hrefs = await page.locator('main a[href*="/working-report"]').evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).href));
    expect(hrefs.length).toBeGreaterThan(1);
    for (const href of hrefs) expect((await page.request.get(href)).status(), `${role}: ${href}`).toBe(200);
  }
});

test('a project id that is not a project is the 404, for the page and for a person of another organisation', async ({ page, baseURL }) => {
  test.setTimeout(120_000);
  const project = await projectWithAnswers(baseURL!);
  await signIn(page, 'viewer');
  for (const bad of [`/orgs/${org.slug}/projects/not-a-uuid/report`, `/orgs/${org.slug}/projects/${randomUUID()}/report`, `/orgs/no-such-org/projects/${project.id}/report`]) {
    const res = await page.goto(bad);
    expect([bad, res?.status()]).toEqual([bad, 404]);
  }
});

test('the rail shows Working report inside a project and nowhere else', async ({ page, baseURL }) => {
  test.setTimeout(120_000);
  const project = await projectWithAnswers(baseURL!);
  await signIn(page, 'viewer');
  const inRail = page.locator('nav.shell-rail .shell-project').getByRole('link', { name: W.railLink, exact: true });
  for (const inside of [`/orgs/${org.slug}/projects/${project.id}`, project.address, `/orgs/${org.slug}/projects/${project.id}/stages/pre-processing`]) {
    await page.goto(inside);
    await expect(inRail, inside).toHaveCount(1);
  }
  await expect(inRail).toHaveAttribute('href', project.address);
  // The link to the page you are on says so; on the project's other pages it does not.
  await page.goto(project.address);
  await expect(inRail).toHaveAttribute('aria-current', 'page');
  await page.goto(`/orgs/${org.slug}/projects/${project.id}`);
  await expect(inRail).not.toHaveAttribute('aria-current', /.*/);
  for (const outside of [`/orgs/${org.slug}/dashboard`, `/orgs/${org.slug}/projects`, '/account']) {
    await page.goto(outside);
    await expect(page.getByRole('link', { name: W.railLink, exact: true }), outside).toHaveCount(0);
  }
  // Leaving the project by a soft navigation takes the entry with the block.
  await page.goto(project.address);
  await expect(inRail).toHaveCount(1);
  await page.locator('nav.shell-rail').getByRole('link', { name: 'Projects', exact: true }).click();
  await expect(page).toHaveURL(`/orgs/${org.slug}/projects`);
  await expect(page.getByRole('link', { name: W.railLink, exact: true })).toHaveCount(0);
});
