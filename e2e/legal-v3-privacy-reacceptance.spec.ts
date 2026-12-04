import 'dotenv/config';
import { test, expect, type Browser, type Page } from '@playwright/test';
import { testDb } from '../__tests__/helpers/db';
import { buildOrg, type FixtureAccount } from '../__tests__/helpers/recordFixture';
import { currentLegalText, legalTextVersion } from '../lib/legal/registry';
import { ACCEPT_LABEL } from '../components/legal/AcceptancesForm';
import { LEGAL_CHANGE_SUMMARIES, LEGAL_COPY } from '../lib/legal/copy';
import { LEGAL_KIND_NAMES } from '../lib/legal/kinds';
import { ACCEPTED_KINDS, CONSENT_TYPE_FOR } from '../types/legal';
import { closeOpenedContexts } from './helpers/contexts';

// Every context a test opened is closed after it (helpers/contexts.ts says why).
test.afterEach(closeOpenedContexts);

/**
 * D-431: version 3 of the privacy notice adds the usage-count purpose and is `acceptance: required`. An account that
 * accepted version 2 of all three texts is asked about the privacy notice alone, sees the approved summary of what
 * changed, ticks one box and continues. The terms and the consent to storage abroad stay at version 2 and are not asked again.
 * Each context signs in from its own client address, as legal-v2-reacceptance.spec.ts does.
 */
let ipSeq = 0;
const nextClientIp = () => `10.48.${Math.floor(++ipSeq / 250)}.${(ipSeq % 250) + 1}`;

async function signedIn(browser: Browser, account: Pick<FixtureAccount, 'email' | 'password'>): Promise<Page> {
  const page = await (await browser.newContext({ extraHTTPHeaders: { 'x-forwarded-for': nextClientIp() } })).newPage();
  await page.goto('/login');
  await page.waitForLoadState('networkidle');
  await expect(async () => {
    await page.fill('#email', account.email);
    await page.fill('#password', account.password);
    await page.waitForTimeout(300);
    await expect(page.locator('#email')).toHaveValue(account.email, { timeout: 100 });
    await expect(page.locator('#password')).toHaveValue(account.password, { timeout: 100 });
  }).toPass({ timeout: 20_000 });
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((url) => url.pathname !== '/login');
  return page;
}

/** The rows of a person who accepted version 2 of each accepted kind, as the registry holds it. */
async function acceptVersionTwo(userId: string): Promise<void> {
  await testDb.consentRecord.createMany({ data: ACCEPTED_KINDS.map((kind) => {
    const v2 = legalTextVersion(kind, '2');
    if (v2 === null) throw new Error(`no version 2 of ${kind} in the registry`);
    return { userId, consentType: CONSENT_TYPE_FOR[kind], version: v2.version, textHash: v2.sha256, granted: true as const };
  }) });
}

const countingRows = (userId: string, kinds: readonly (typeof ACCEPTED_KINDS)[number][]) => testDb.consentRecord.count({ where: {
  userId, granted: true, voidedAt: null,
  OR: kinds.map((k) => ({ consentType: CONSENT_TYPE_FOR[k], version: currentLegalText(k).version, textHash: currentLegalText(k).sha256 })),
} });

test.afterAll(async () => {
  await testDb.$disconnect();
});

test.describe('version 3 of the privacy notice', () => {
  test('D-431: an account that accepted version 2 is asked about the privacy notice only, sees what changed, accepts, and reaches Home', async ({ browser }) => {
    expect(currentLegalText('privacy').version, 'privacy version 3 is current').toBe('3');
    const fx = await buildOrg({ label: 'vthreeprivacy', acceptances: 'none' });
    const user = fx.members.assessor;
    await acceptVersionTwo(user.userId);
    const page = await signedIn(browser, user);
    await page.goto(`/orgs/${fx.org.slug}/dashboard`);
    await expect(page).toHaveURL(/\/acceptances$/);

    await expect(page.getByRole('heading', { level: 1 })).toHaveText(LEGAL_COPY.changes.heading);
    await expect(page.getByRole('checkbox')).toHaveCount(1);
    await expect(page.getByLabel(ACCEPT_LABEL.privacy, { exact: true })).not.toBeChecked();
    await expect(page.getByLabel(ACCEPT_LABEL.terms, { exact: true })).toHaveCount(0);
    await expect(page.getByLabel(ACCEPT_LABEL['cross-border-consent'], { exact: true })).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 2, name: LEGAL_COPY.changes.title(LEGAL_KIND_NAMES.privacy, '2', '3') })).toBeVisible();
    await expect(page.getByText(LEGAL_CHANGE_SUMMARIES.privacy['3'], { exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: new RegExp(`^${LEGAL_COPY.changes.readFull(LEGAL_KIND_NAMES.privacy)}`) })).toHaveAttribute('href', '/legal/privacy/3');
    // Version 2 rows of privacy no longer open the app; terms and consent still count.
    expect(await countingRows(user.userId, ['privacy'])).toBe(0);
    expect(await countingRows(user.userId, ['terms', 'cross-border-consent'])).toBe(2);

    await page.getByLabel(ACCEPT_LABEL.privacy, { exact: true }).check();
    await page.getByRole('button', { name: 'Accept and continue' }).click();
    await page.waitForURL((url) => url.pathname !== '/acceptances');
    expect(await countingRows(user.userId, ACCEPTED_KINDS)).toBe(3);
    // Consent records are append-only: the three version-2 rows stay, and one privacy row is added.
    expect(await testDb.consentRecord.count({ where: { userId: user.userId } })).toBe(4);
    const res = await page.goto(`/orgs/${fx.org.slug}/dashboard`);
    expect(res?.status()).toBe(200);
    await expect(page).toHaveURL(new RegExp(`/orgs/${fx.org.slug}/dashboard$`));
    await page.context().close();
  });

  test('D-431: the full privacy notice at /legal/privacy/3 holds the usage-count purpose and its lawful basis', async ({ browser }) => {
    const fx = await buildOrg({ label: 'vthreeread' });
    const page = await signedIn(browser, fx.members.viewer);
    const res = await page.goto('/legal/privacy/3');
    expect(res?.status()).toBe(200);
    await expect(page.getByText('MAK-AI counts how the platform is used from its own records (section 5).')).toBeVisible();
    await expect(page.getByText('Counting how far projects get, how long each stage takes, and which parts of the platform teams use, so MAK-AI can improve it.')).toBeVisible();
    await expect(page.getByText("Lawful basis: MAK-AI's legitimate interest (a reason the law accepts) in improving the platform.")).toBeVisible();
    await page.context().close();
  });
});
