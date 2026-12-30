import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { Browser } from '@playwright/test';
import type { SaveDecisionRequest } from '../types/api';
import type { CalendarDate, Stage } from '../types/record';
// The loopback guard: this file's config points the browser at makrai.org, which a Node-side request would really reach.
import { test, expect } from './helpers/loopbackOnly';
import { testDb } from '../__tests__/helpers/db';
import { addDecision, addFinding, addMitigationVersion, addProject, addStageReview, buildOrg } from '../__tests__/helpers/recordFixture';
import { answer, decide, gate, stageIs } from '../__tests__/helpers/itemSave';
import { sealFixture } from '../__tests__/helpers/sealFixture';
import { listedContents, runningContent } from '../lib/content/loader';
import { usesTypedFindings } from '../lib/content/typedFindings';
import { STAGE_TITLE } from '../lib/question/stageList';
import { closeOpenedContexts } from './helpers/contexts';
import { expectRendered, ICON_BYTES, ICON_PATH, measure } from './helpers/firstVisit';
import { letterFileBytes } from './helpers/letterFiles';
import { signInAndSave } from './helpers/session';

test.afterEach(closeOpenedContexts);

/**
 * NFR-PERF-02 for the pages people open: S-12 of every question of the running content, and S-11 of its three stages,
 * at most 300,000 bytes on a first visit, through the production nginx configuration
 * (playwright.perf-content.config.ts). Every question is measured, not the longest by some rule: which page is
 * heaviest depends on how its words compress. The three heaviest are measured four more times: with a saved answer,
 * which adds the answer's card; under a project whose name holds letters outside plain English; as a person who cannot
 * answer sees them, with such letters in a mitigation; and with "Not yet", the finding it raised and the note on a seal
 * that holds it, once for every version that asks the question, because an answer from an earlier version adds that
 * version's words. Where findings go by type, they are measured once more with every box filled in, with a problem that the
 * team accepted, and the question that takes a waiver with one.
 *
 * The figure is the page, its styles, scripts, fonts and images, headers included, in a browser with an empty cache. It
 * leaves out what the Next.js router fetches ahead for links (the requirement's own clause), so a browser's network
 * panel shows more. On a question page it also leaves out the font files that only some of what people type needs
 * (e2e/helpers/letterFiles.ts), and prints their bytes beside it. A browser that did not fetch the site icon has its
 * weight added, because a person's browser does.
 */
const BUDGET = 300_000;
const HEAVIEST = 3;
/** A full-HD window: the page fetches the boxes of a saved answer when they come near it, so a low window can leave them out of the count. */
const WINDOW = { width: 1920, height: 1080 };
/**
 * The stylesheets one question page fetches. Each costs a request and its headers. More means a new sheet was added
 * outside a styles entry, or an entry's file was split because a page imports one of its sheets alone
 * (__tests__/lint/kit-styles-entries.test.ts); fewer, that two were joined: set the new number.
 */
const QUESTION_STYLESHEETS = 9;
/** The visits whose page shows typed text with letters outside plain English: a project's name, a mitigation. */
const TYPED_LETTERS = ['other letters', 'read-only'];
/** What the first test measured, for the second one: a failed test ends its worker, so a variable would be lost. */
const MEASURED = 'test-results/question-page-transfer.json';

/**
 * Waits until pages load through nginx undisturbed. The config waits for the port, which Docker opens before nginx
 * listens; about a second later the container's network card gets its address, and Chromium drops or never finishes
 * what it is loading when the network changes. So the sign-in page has to load twice, three seconds apart.
 */
async function nginxSettled(browser: Browser, baseURL: string): Promise<void> {
  const context = await browser.newContext({ baseURL });
  try {
    const page = await context.newPage();
    await expect(async () => {
      await page.goto('/login', { timeout: 5_000 });
      await page.waitForTimeout(3_000);
      await page.goto('/login', { timeout: 5_000 });
    }).toPass({ timeout: 60_000 });
  } finally {
    await context.close();
  }
}

test.describe('the real content through nginx', () => {
  // Never by the project's name: were the project renamed, everything here would skip and the run stay green.
  test.skip(process.env.E2E_PERF_CONTENT !== '1', 'runs under playwright.perf-content.config.ts only (it sets E2E_PERF_CONTENT)');

  test.afterAll(async () => {
    await testDb.$disconnect();
  });

  test('NFR-PERF-02: every question page and stage page of the running content transfers at most 300 KB on first visit', async ({ browser }) => {
    test.setTimeout(400_000);
    const baseURL = test.info().project.use.baseURL!;
    const content = runningContent();
    const questions = [...content.questions.values()];
    const fx = await buildOrg({ label: 'question-pages',
      text: (field, seq) => (field === 'what' ? `Check the Luganda word ŋŋanda in every record. ${seq}` : `Fixture ${field} ${seq}`) });
    // One name for these projects: it is on the page, so a different one would change the bytes compared.
    const unanswered = await addProject(fx, { name: 'First visit' });
    const answered = await addProject(fx, { name: 'First visit' });
    const lettered = await addProject(fx, { name: 'Santé y’eŋŋanda' });
    const readOnly = await addProject(fx, { name: 'First visit' });
    const session = 'test-results/question-pages-owner.json';
    const viewerSession = 'test-results/question-pages-viewer.json';
    await nginxSettled(browser, baseURL);
    await signInAndSave(browser, baseURL, fx.members.owner, session, '10.47.0.5', /^\/(orgs\/[^/]+\/dashboard)?$/);
    await signInAndSave(browser, baseURL, fx.members.viewer, viewerSession, '10.47.0.6', /^\/(orgs\/[^/]+\/dashboard)?$/);

    const over: string[] = [];
    const otherSheets: string[] = [];
    const visit = async (projectId: string, stage: Stage, questionId: string | null, state: string, findingId?: string): Promise<number> => {
      const stagePath = `/orgs/${fx.org.slug}/projects/${projectId}/stages/${stage}`;
      const path = questionId === null ? stagePath : `${stagePath}/questions/${questionId}`;
      const heading = questionId === null ? STAGE_TITLE[stage] : content.questions.get(questionId)!.text;
      const shown = `${questionId ?? stage} (${state})`;
      const m = await measure(browser, baseURL, path, state === 'read-only' ? viewerSession : session, async (page) => {
        await expect(page.getByRole('heading', { level: 1 }), shown).toHaveText(heading);
        // The answer's card is what the answered visit is for: without it the figure is the lighter page's.
        if (state === 'answered' || findingId !== undefined) await expect(page.locator('.decision-card__saved'), shown).toBeVisible();
        if (findingId !== undefined) {
          await expect(page.locator(`.decision-card a[href$="/findings/${findingId}"]`), `${shown}: the link to its finding`).toBeVisible();
          await expect(page.locator('.seal-note'), `${shown}: the note on its seal`).toBeVisible();
        }
        if (state === 'read-only') await expect(page.locator('.still-open__what'), shown).toHaveText(/ŋŋanda/);
      }, WINDOW);
      expectRendered(m, path, path, shown, true);
      const letterBytes = questionId === null ? 0 : letterFileBytes(m.parts);
      const bytes = m.total - letterBytes + (m.iconFetched ? 0 : ICON_BYTES);
      const sheets = Object.keys(m.parts).filter((f) => f.endsWith('.css')).length;
      console.log(`page=${shown} bytes=${bytes} budget=${BUDGET} files=${Object.keys(m.parts).length} stylesheets=${sheets} document=${m.parts[path]} letter_files_not_counted=${letterBytes} icon=${m.parts[ICON_PATH] ?? 0}`);
      if (questionId !== null && sheets !== QUESTION_STYLESHEETS) otherSheets.push(`${shown} ${sheets}`);
      // They are left out for what people type. Where that is all plain, the page's own words fetched them, and every
      // visitor pays. Where it holds such letters, a visit without the files shows nothing about them.
      if (TYPED_LETTERS.includes(state)) expect.soft(letterBytes, `${shown}: the font files its typed text needs`).toBeGreaterThan(0);
      else expect.soft(letterBytes, `${shown}: font files that the page's own words need`).toBe(0);
      if (bytes > BUDGET) over.push(`${shown} ${bytes}`);
      return bytes;
    };

    const measured: { questionId: string; bytes: number }[] = [];
    for (const q of questions) measured.push({ questionId: q.id, bytes: await visit(unanswered.id, q.stage, q.id, 'no answer') });
    mkdirSync(dirname(MEASURED), { recursive: true });
    writeFileSync(MEASURED, JSON.stringify(measured));
    for (const stage of Object.keys(STAGE_TITLE) as Stage[]) await visit(unanswered.id, stage, null, 'no answer');

    const heaviest = [...measured].sort((a, b) => b.bytes - a.bytes).slice(0, HEAVIEST);
    for (const { questionId } of heaviest) await visit(lettered.id, content.questions.get(questionId)!.stage, questionId, 'other letters');

    const reason = 'We check the share of missing fields and the error rate each month. The data manager looks, and the study lead decides.';
    const { id: contentVersionId } = await testDb.frameworkVersion.findFirstOrThrow({ where: { semver: content.semver } });
    for (const { questionId } of heaviest) {
      const { stage } = content.questions.get(questionId)!;
      await addDecision(fx, answered.id, { stage, questionId, contentVersionId, status: 'done', by: 'owner', reason });
      await visit(answered.id, stage, questionId, 'answered');
    }
    // One project for each visit, because a stage has at most one open area finding for a risk area.
    for (const c of listedContents()) {
      const { id: version } = await testDb.frameworkVersion.findFirstOrThrow({ where: { semver: c.semver } });
      for (const { questionId } of heaviest.filter((x) => c.questions.has(x.questionId))) {
        const { stage, primaryArea } = c.questions.get(questionId)!;
        const { id: projectId } = await addProject(fx, { name: 'First visit' });
        const { id: decisionVersionId } = await addDecision(fx, projectId, { stage, questionId, contentVersionId: version, status: 'not_yet', by: 'owner', reason });
        // The finding that a save under this version raises: the area's, with a line for the question, or the question's own.
        const { id: findingId } = primaryArea === undefined
          ? await addFinding(fx, projectId, { stage, source: 'shortfall', questionId, decisionVersionId })
          : await testDb.finding.create({ data: {
            orgId: fx.org.id, projectId, stage, source: 'area', riskArea: primaryArea, title: null, description: null,
            raisedById: fx.members.owner.userId, requestId: randomUUID(), requestDigest: 'fixture',
          } });
        if (primaryArea !== undefined) await testDb.findingLine.create({ data: { orgId: fx.org.id, projectId, stage, areaFindingId: findingId, questionId, decisionVersionId } });
        await sealFixture(fx, (await addStageReview(fx, projectId, { stage })).id, { projectId });
        await visit(projectId, stage, questionId, `not yet, from ${c.semver}`, findingId);
      }
    }
    // Where findings go by type, a save fills boxes, and the page shows what the check found and what the team decided about it.
    if (usesTypedFindings(content)) {
      const typed = async (questionId: string, state: string, save: (projectId: string) => Promise<unknown>): Promise<void> => {
        const { id: projectId } = await addProject(fx, { name: 'First visit' });
        await stageIs(fx, projectId, 'development');
        await save(projectId);
        const { stage } = content.questions.get(questionId)!;
        await sealFixture(fx, (await addStageReview(fx, projectId, { stage })).id, { projectId });
        await visit(projectId, stage, questionId, state);
      };
      const boxes = (questionId: string, result: string): Partial<SaveDecisionRequest> => {
        const parts = (content.questions.get(questionId)!.answerParts ?? []).filter((x) => x.id !== 'missing' || result === 'too_little');
        const value = (id: string): string => (id === 'groups' ? 'Women under 25\t412\t0.81\nWomen of 25 and over\t655\t0.86\nMen\t498\t0.84' : reason);
        return { parts: { codes: Object.fromEntries(parts.filter((x) => x.type === 'choice').map((x) => [x.id, x.id === 'result' ? result : x.choices![0].code])),
          texts: Object.fromEntries(parts.filter((x) => x.type === 'text').map((x) => [x.id, value(x.id)])) } };
      };
      for (const { questionId } of heaviest) {
        const concern = (projectId: string) => answer(fx, projectId, questionId, { status: 'done', result: 'concern' }, { reason, extra: boxes(questionId, 'concern') });
        await typed(questionId, 'a problem, boxes filled', concern);
        await typed(questionId, 'a problem that was accepted', async (projectId) => { await concern(projectId); await decide(fx, projectId, questionId, 'accepted', { reason }); });
        await typed(questionId, 'too little information', (projectId) => answer(fx, projectId, questionId, { status: 'partly', result: 'too_little' }, { reason, extra: boxes(questionId, 'too_little') }));
        await typed(questionId, 'not examined', async (projectId) => { await answer(fx, projectId, questionId, { status: 'not_yet' }, { reason }); });
      }
      const waiver = [...content.questions.values()].find((q) => q.waived !== undefined)!;
      await typed(waiver.id, 'waived', async (projectId) => { await gate(fx, projectId, 'yes'); await answer(fx, projectId, waiver.id, { status: 'not_yet', waived: true }, { reason }); });
    }
    // What is still open on a question shows on its page only to a person who cannot answer.
    for (const { questionId } of heaviest) {
      const { stage } = content.questions.get(questionId)!;
      const finding = await addFinding(fx, readOnly.id, { stage, source: 'team', questionId });
      await addMitigationVersion(fx, finding.id, { status: 'planned', owner: 'assessor', dueDate: '2027-03-15' as CalendarDate });
      await visit(readOnly.id, stage, questionId, 'read-only');
    }
    // Both lists are read once every page is measured, so one new sheet cannot hide which pages are over.
    expect.soft(over, `pages over ${BUDGET} bytes`).toEqual([]);
    expect.soft(otherSheets, `question pages that did not fetch ${QUESTION_STYLESHEETS} stylesheets`).toEqual([]);
  });

  test('NFR-PERF-02: no question of the running content went unmeasured', () => {
    expect(existsSync(MEASURED), `${MEASURED}, which the first test writes`).toBe(true);
    const measured = JSON.parse(readFileSync(MEASURED, 'utf8')) as { questionId: string; bytes: number }[];
    expect(measured.filter((x) => x.bytes > 0).map((x) => x.questionId).sort()).toEqual([...runningContent().questions.keys()].sort());
  });
});
