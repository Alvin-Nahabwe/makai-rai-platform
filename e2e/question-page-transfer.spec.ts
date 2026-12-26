import 'dotenv/config';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { Stage } from '../types/record';
// The loopback guard: this file's config points the browser at makrai.org, which a Node-side request would really reach.
import { test, expect } from './helpers/loopbackOnly';
import { testDb } from '../__tests__/helpers/db';
import { addDecision, addProject, buildOrg } from '../__tests__/helpers/recordFixture';
import { runningContent } from '../lib/content/loader';
import { STAGE_TITLE } from '../lib/question/stageList';
import { closeOpenedContexts } from './helpers/contexts';
import { expectRendered, ICON_BYTES, ICON_PATH, measure } from './helpers/firstVisit';
import { signInAndSave } from './helpers/session';

test.afterEach(closeOpenedContexts);

/**
 * NFR-PERF-02 for the pages people open: S-12 of every question of the running content, and S-11 of its three stages,
 * at most 300,000 bytes on a first visit, through the production nginx configuration
 * (playwright.perf-content.config.ts). Every question is measured, not the longest by some rule: which page is
 * heaviest depends on how its words compress. The three heaviest are measured again with a saved answer, which adds the
 * answer's card.
 *
 * The figure is the page, its styles, scripts, fonts and images, headers included, in a browser with an empty cache. It
 * leaves out what the Next.js router fetches ahead for links (the requirement's own clause), so a browser's network
 * panel shows more. A browser that did not fetch the site icon has its weight added, because a person's browser does.
 */
const BUDGET = 300_000;
const HEAVIEST = 3;
/**
 * The stylesheets one question page fetches. Each costs a request and its headers. More means a new sheet was added
 * outside a styles entry, or an entry's file was split because a page imports one of its sheets alone
 * (__tests__/lint/kit-styles-entries.test.ts); fewer, that two were joined: set the new number.
 */
const QUESTION_STYLESHEETS = 11;
/** What the first test measured, for the second one: a failed test ends its worker, so a variable would be lost. */
const MEASURED = 'test-results/question-page-transfer.json';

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
    const fx = await buildOrg({ label: 'question-pages' });
    // One name for both projects: it is on the page, so a different one would change the bytes compared.
    const unanswered = await addProject(fx, { name: 'First visit' });
    const answered = await addProject(fx, { name: 'First visit' });
    const session = 'test-results/question-pages-owner.json';
    await signInAndSave(browser, baseURL, fx.members.owner, session, '10.47.0.5', /^\/(orgs\/[^/]+\/dashboard)?$/);

    const over: string[] = [];
    const visit = async (projectId: string, stage: Stage, questionId: string | null, state: string): Promise<number> => {
      const stagePath = `/orgs/${fx.org.slug}/projects/${projectId}/stages/${stage}`;
      const path = questionId === null ? stagePath : `${stagePath}/questions/${questionId}`;
      const heading = questionId === null ? STAGE_TITLE[stage] : content.questions.get(questionId)!.text;
      const shown = `${questionId ?? stage} (${state})`;
      const m = await measure(browser, baseURL, path, session, async (page) => {
        await expect(page.getByRole('heading', { level: 1 }), shown).toHaveText(heading);
      });
      expectRendered(m, path, path, shown, true);
      const bytes = m.total + (m.iconFetched ? 0 : ICON_BYTES);
      const sheets = Object.keys(m.parts).filter((f) => f.endsWith('.css')).length;
      console.log(`page=${shown} bytes=${bytes} budget=${BUDGET} files=${Object.keys(m.parts).length} stylesheets=${sheets} document=${m.parts[path]} icon=${m.parts[ICON_PATH] ?? 0}`);
      if (questionId !== null) expect(sheets, `${shown}: stylesheets fetched`).toBe(QUESTION_STYLESHEETS);
      if (bytes > BUDGET) over.push(`${shown} ${bytes}`);
      return bytes;
    };

    const measured: { questionId: string; bytes: number }[] = [];
    for (const q of questions) measured.push({ questionId: q.id, bytes: await visit(unanswered.id, q.stage, q.id, 'no answer') });
    mkdirSync(dirname(MEASURED), { recursive: true });
    writeFileSync(MEASURED, JSON.stringify(measured));
    for (const stage of Object.keys(STAGE_TITLE) as Stage[]) await visit(unanswered.id, stage, null, 'no answer');

    const { id: contentVersionId } = await testDb.frameworkVersion.findFirstOrThrow({ where: { semver: content.semver } });
    for (const { questionId } of [...measured].sort((a, b) => b.bytes - a.bytes).slice(0, HEAVIEST)) {
      const { stage } = content.questions.get(questionId)!;
      await addDecision(fx, answered.id, { stage, questionId, contentVersionId, status: 'done', by: 'owner',
        reason: 'We check the share of missing fields and the error rate each month. The data manager looks, and the study lead decides.' });
      await visit(answered.id, stage, questionId, 'answered');
    }
    expect(over, `pages over ${BUDGET} bytes`).toEqual([]);
  });

  test('NFR-PERF-02: no question of the running content went unmeasured', () => {
    expect(existsSync(MEASURED), `${MEASURED}, which the first test writes`).toBe(true);
    const measured = JSON.parse(readFileSync(MEASURED, 'utf8')) as { questionId: string; bytes: number }[];
    expect(measured.filter((x) => x.bytes > 0).map((x) => x.questionId).sort()).toEqual([...runningContent().questions.keys()].sort());
  });
});
