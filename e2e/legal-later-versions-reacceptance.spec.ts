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
 * Version 3 of the terms and version 4 of the privacy notice are `acceptance: required`. An account that accepted version 2
 * of all three texts, as every account of v0.13.1 did, is asked about those two alone, sees the summary of each version
 * since its own that has one, ticks two boxes and continues. The consent to storage abroad stays at version 2 and is not asked again.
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

test.describe('version 3 of the terms and version 4 of the privacy notice', () => {
  test('FR-ACC-04: an account that accepted version 2 is asked about the terms and the privacy notice only, sees what changed since, accepts, and reaches Home', async ({ browser }) => {
    expect(ACCEPTED_KINDS.map((k) => `${k} ${currentLegalText(k).version}`)).toEqual(['terms 3', 'privacy 4', 'cross-border-consent 2']);
    const fx = await buildOrg({ label: 'vlaterlegal', acceptances: 'none' });
    const user = fx.members.assessor;
    await acceptVersionTwo(user.userId);
    const page = await signedIn(browser, user);
    await page.goto(`/orgs/${fx.org.slug}/dashboard`);
    await expect(page).toHaveURL(/\/acceptances$/);

    await expect(page.getByRole('heading', { level: 1 })).toHaveText(LEGAL_COPY.changes.heading);
    await expect(page.getByRole('checkbox')).toHaveCount(2);
    await expect(page.getByLabel(ACCEPT_LABEL['cross-border-consent'], { exact: true })).toHaveCount(0);
    for (const [kind, version, since] of [['terms', '3', []], ['privacy', '4', ['3']]] as const) {
      await expect(page.getByLabel(ACCEPT_LABEL[kind], { exact: true })).not.toBeChecked();
      await expect(page.getByRole('heading', { level: 2, name: LEGAL_COPY.changes.title(LEGAL_KIND_NAMES[kind], '2', version) })).toBeVisible();
      for (const v of since) await expect(page.getByText(LEGAL_CHANGE_SUMMARIES[kind][v], { exact: true })).toBeVisible();
      await expect(page.getByRole('link', { name: new RegExp(`^${LEGAL_COPY.changes.readFull(LEGAL_KIND_NAMES[kind])}`) })).toHaveAttribute('href', `/legal/${kind}/${version}`);
    }
    // Version 2 rows of the two no longer open the app; the consent still counts.
    expect(await countingRows(user.userId, ['terms', 'privacy'])).toBe(0);
    expect(await countingRows(user.userId, ['cross-border-consent'])).toBe(1);

    for (const kind of ['terms', 'privacy'] as const) await page.getByLabel(ACCEPT_LABEL[kind], { exact: true }).check();
    await page.getByRole('button', { name: 'Accept and continue' }).click();
    await page.waitForURL((url) => url.pathname !== '/acceptances');
    expect(await countingRows(user.userId, ACCEPTED_KINDS)).toBe(3);
    // Consent records are append-only: the three version-2 rows stay, and two rows are added.
    expect(await testDb.consentRecord.count({ where: { userId: user.userId } })).toBe(5);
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

  test('FR-ACC-02: the current terms and notice say what may be entered about groups, each at its own address', async ({ browser }) => {
    const fx = await buildOrg({ label: 'vlaterread' });
    const page = await signedIn(browser, fx.members.viewer);
    for (const [address, sentence] of [
      ['/legal/terms/3', 'You may type or attach results for groups of people where the platform asks for them'],
      ['/legal/privacy/4', 'The platform asks teams not to give results for groups of fewer than 10. It does not stop them.'],
    ] as const) {
      expect((await page.goto(address))?.status(), address).toBe(200);
      await expect(page.getByText(sentence), address).toBeVisible();
    }
    await page.context().close();
  });
});
