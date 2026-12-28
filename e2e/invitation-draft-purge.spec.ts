import 'dotenv/config';
import { createHash, randomBytes } from 'node:crypto';
import { test, expect, type Browser, type Page } from '@playwright/test';
import { addProject, buildOrg, type OrgFixture } from '../__tests__/helpers/recordFixture';
import { testDb } from '../__tests__/helpers/db';
import { AUTH_COPY } from '../lib/auth/copy';
import { REASON_OPTIONAL } from '../lib/decision/copy';
import { DECISION_FORM_COPY } from '../lib/decision/form/copy';
import { INVITATION_COPY } from '../lib/invitations/copy';
import { closeOpenedContexts } from './helpers/contexts';
import { draftKeys, draftValues } from './helpers/session';

// Every context a test opened is closed after it (helpers/contexts.ts says why).
test.afterEach(closeOpenedContexts);

/**
 * NFR-PRIV-06, UX-26: on a shared computer, one person's session ends without a sign-out and the next person creates an
 * account from an invitation. S-04 signs them in, and the text the first person left goes, as it does at a sign-in on S-01.
 */
const SECRET = 'A reason the next person must not find';
const PASSWORD = 'Shared-computer-ok-1';
let seq = 0;

/** A page whose browser holds a draft that `fx`'s assessor typed on the real form, and whose session has ended without a sign-out. */
async function pageWithLeftDraft(browser: Browser, fx: OrgFixture): Promise<Page> {
  const { id } = await addProject(fx, { name: 'Shared computer' });
  const context = await browser.newContext({ extraHTTPHeaders: { 'x-forwarded-for': `10.73.0.${++seq}` } });
  const page = await context.newPage();
  await page.goto('/login');
  await page.fill('#email', fx.members.assessor.email);
  await page.fill('#password', fx.members.assessor.password);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((url) => url.pathname !== '/login');
  await page.goto(`/orgs/${fx.org.slug}/projects/${id}/stages/pre-processing/questions/Q-PP-01`);
  await page.waitForFunction(() => document.querySelector('[data-region="answer-form"] form')?.getAttribute('data-ready') === 'true');
  await page.getByRole('radio', { name: 'Done', exact: true }).check();
  await page.getByLabel(`${DECISION_FORM_COPY.fields.reason} ${REASON_OPTIONAL}`).fill(SECRET);
  await expect.poll(async () => (await draftValues(page)).join()).toContain(SECRET);
  // An idle sign-out runs no code of the page: the session's cookies go and the draft stays.
  await context.clearCookies();
  return page;
}

/** Creates an account from a new invitation to `fx`, up to the press of Create account; returns the address. */
async function createAccount(page: Page, fx: OrgFixture): Promise<string> {
  const raw = randomBytes(32).toString('hex');
  const email = `shared-${Date.now()}-${++seq}@fixture.test`;
  await testDb.invitation.create({ data: {
    orgId: fx.org.id, email, role: 'viewer', tokenHash: createHash('sha256').update(raw).digest('hex'),
    invitedById: fx.members.owner.userId, expiresAt: new Date(Date.now() + 7 * 24 * 3600 * 1000),
  } });
  await page.goto(`/invitations/${raw}`);
  await page.waitForLoadState('networkidle');
  await page.getByLabel(INVITATION_COPY.name).fill('Next Person');
  await page.locator('#new-password').fill(PASSWORD);
  await page.getByRole('button', { name: INVITATION_COPY.continue }).click();
  for (const box of await page.getByRole('checkbox').all()) await box.check();
  expect(await draftKeys(page, fx.members.assessor.userId), 'the text is still there before the account is created').toHaveLength(1);
  await page.getByRole('button', { name: INVITATION_COPY.createAccount }).click();
  return email;
}

test('NFR-PRIV-06 UX-26: an account created from an invitation removes the text another person left in this browser', async ({ browser }) => {
  test.setTimeout(120_000);
  const fx = await buildOrg({ label: 'e2einvpurge' });
  const page = await pageWithLeftDraft(browser, fx);
  await page.evaluate(() => localStorage.setItem('theme', 'dark'));
  await createAccount(page, fx);
  await page.waitForURL(`**/orgs/${fx.org.slug}/dashboard?welcome=1`);
  expect(await draftKeys(page)).toEqual([]);
  expect(await page.evaluate(() => JSON.stringify(Object.entries(localStorage)))).not.toContain(SECRET);
  expect(await page.evaluate(() => localStorage.getItem('theme')), 'the choice of light or dark stays').toBe('dark');
});

test('NFR-PRIV-06 UX-26: when the sign-in code cannot load after Create account the text stays, and S-01 asks about it', async ({ browser }) => {
  test.setTimeout(120_000);
  const fx = await buildOrg({ label: 'e2einvlate' });
  const page = await pageWithLeftDraft(browser, fx);
  await page.route('**/api/v1/invitations/*/register', async (route) => {
    const response = await route.fetch();
    await page.route((url) => url.pathname.startsWith('/_next/') && url.pathname.endsWith('.js'), (r) => r.abort());
    await route.fulfill({ response });
  });
  const email = await createAccount(page, fx);
  await expect(page.getByRole('alert').filter({ hasText: INVITATION_COPY.accountCreated })).toBeVisible();
  expect(await draftKeys(page, fx.members.assessor.userId), 'nobody is signed in, so nothing goes').toHaveLength(1);

  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await page.goto('/login');
  await page.fill('#email', email);
  await page.fill('#password', PASSWORD);
  await page.locator('button[type="submit"]').click();
  await expect(page.getByRole('heading', { level: 1, name: AUTH_COPY.otherTextTitle })).toBeVisible();
  await page.getByRole('button', { name: AUTH_COPY.removeAndContinue }).click();
  await page.waitForURL((url) => url.pathname !== '/login');
  expect(await draftKeys(page)).toEqual([]);
});
