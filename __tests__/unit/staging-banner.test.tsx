import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { load } from 'js-yaml';

/**
 * A staging copy shows one notice on every page, so nobody takes its test data for real data. It shows only for the
 * exact value `staging` of MAKRAI_ENVIRONMENT. The component is a server component with no client JavaScript; the root
 * layout puts it straight after the offline notice, the frame's second box before the shell (shell.css).
 */

const headersMock = vi.hoisted(() => vi.fn());
const readSessionDeadlinesMock = vi.hoisted(() => vi.fn());
const tryResolveIdentityMock = vi.hoisted(() => vi.fn());

// next/font/local runs in Next's compiler; outside it the call has nothing to read.
vi.mock('next/font/local', () => ({ default: () => ({ className: 'font', variable: 'font-var' }) }));
vi.mock('next/headers', () => ({ headers: headersMock }));
vi.mock('next/navigation', () => ({ usePathname: () => '/', redirect: vi.fn() }));
vi.mock('next-auth/react', () => ({ signOut: vi.fn() }));
vi.mock('@/lib/auth/identity', () => ({
  requireIdentity: vi.fn(async () => ({ userId: 'user-1', email: 'a@example.test', name: 'A', platformRole: 'assessor', mustChangePassword: false })),
  identityPassesGates: vi.fn(async () => true),
  tryResolveIdentity: tryResolveIdentityMock,
}));
vi.mock('@/lib/auth/idleDeadline', () => ({ readSessionDeadlines: readSessionDeadlinesMock }));
vi.mock('@/lib/data/preauth', () => ({ membershipsForUser: vi.fn(async () => [{ orgId: 'org-a', org: { slug: 'a', name: 'A lab' } }]) }));
vi.mock('@/lib/authz/roleLabel', () => ({ orgRoleLabel: vi.fn(async () => null) }));
vi.mock('@/lib/data/identity', () => ({ identityDb: { user: { findUnique: vi.fn(async () => ({ lastActiveOrgId: 'org-a' })) } } }));
vi.mock('@/components/layout/AppShell', () => ({
  default: ({ children }: { children: ReactNode }) => <div className="shell"><main>{children}</main></div>,
}));

// An async server component that reads the database; this file looks at the frame, not at it.
vi.mock('@/components/legal/NewerLegalTextNotice', () => ({ NewerLegalTextNotice: () => null }));

import RootLayout from '@/app/layout';
import PublicLayout from '@/app/(public)/layout';
import GateLayout from '@/app/(gate)/layout';
import AuthenticatedLayout from '@/app/(authenticated)/layout';
import { StagingBanner } from '@/components/layout/StagingBanner';
import { STAGING_BANNER_TEXT } from '@/lib/staging/copy';

const TEXT = "Staging. This copy is for test data only. Do not enter other people's details or real project records.";
const ENV = process.env.MAKRAI_ENVIRONMENT;

beforeEach(() => {
  headersMock.mockResolvedValue(new Headers({ cookie: 'authjs.session-token=x' }));
  readSessionDeadlinesMock.mockResolvedValue({ secondsLeft: 600, absoluteSecondsLeft: 100000 });
  tryResolveIdentityMock.mockResolvedValue(null);
  delete process.env.MAKRAI_ENVIRONMENT;
});
afterEach(() => {
  if (ENV === undefined) delete process.env.MAKRAI_ENVIRONMENT;
  else process.env.MAKRAI_ENVIRONMENT = ENV;
});

describe('StagingBanner', () => {
  it('the copy is the controller-fixed sentence', () => {
    expect(STAGING_BANNER_TEXT).toBe(TEXT);
  });

  it('staging: the exact text, in a role="note" element, one line with no heading, and no live region', () => {
    process.env.MAKRAI_ENVIRONMENT = 'staging';
    const html = renderToStaticMarkup(<StagingBanner />);
    expect(html).toMatch(/<div role="note" class="staging-notice">/);
    expect(html.replace(/<[^>]*>/g, '')).toBe(TEXT.replace(/'/g, '&#x27;'));
    expect(html).not.toMatch(/<h[1-6]|aria-live|role="(status|alert)"|<script/);
  });

  it.each([[undefined], [''], ['production'], ['Staging'], [' staging'], ['staging '], ['STAGING']])(
    'MAKRAI_ENVIRONMENT=%j: nothing',
    (value) => {
      if (value === undefined) delete process.env.MAKRAI_ENVIRONMENT;
      else process.env.MAKRAI_ENVIRONMENT = value;
      expect(StagingBanner()).toBeNull();
      expect(renderToStaticMarkup(<StagingBanner />)).toBe('');
    },
  );

  it('is a server component: no client directive, no hooks, no dynamic-rendering opt-in', () => {
    const src = readFileSync('components/layout/StagingBanner.tsx', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(src).not.toMatch(/use client/);
    expect(src).not.toMatch(/\buse[A-Z]\w*\(/);
    expect(src).not.toMatch(/connection\(|force-dynamic|unstable_noStore|headers\(|cookies\(/);
  });
});

describe('the root layout around each route group', () => {
  const render = (children: ReactNode) => renderToStaticMarkup(<RootLayout>{children}</RootLayout>);
  const page = <p id="the-page">A page</p>;
  const pages: Array<[string, () => Promise<ReactNode>]> = [
    ['(public)', async () => PublicLayout({ children: page })],
    ['(gate), signed out', async () => GateLayout({ children: page })],
    ['(authenticated)', async () => AuthenticatedLayout({ children: page })],
  ];

  it.each(pages)('%s on staging: the notice is in the frame, after the offline region and before the page', async (_name, build) => {
    process.env.MAKRAI_ENVIRONMENT = 'staging';
    const html = render(await build());
    expect(html).toContain(`<div role="status" class="offline-banner-region"></div><div role="note" class="staging-notice">`);
    expect(html.indexOf('role="note"')).toBeLessThan(html.indexOf('the-page'));
    expect(html.indexOf('role="note"')).toBeGreaterThan(html.indexOf('class="page-frame"'));
    expect(html.indexOf('role="note"')).toBeLessThan(html.indexOf('<footer'));
    expect([...html.matchAll(/role="note"/g)]).toHaveLength(1);
    // The skip link stays first in the body, and the notice sits outside <main>.
    expect(html.indexOf('class="skip-link"')).toBeLessThan(html.indexOf('role="note"'));
  });

  it.each(pages)('%s in production (variable unset): no box and no markup is added before the page', async (_name, build) => {
    const html = render(await build());
    expect(html).not.toContain('role="note"');
    expect(html).not.toContain(TEXT);
    // The frame's first box is still the offline region, directly after the frame opens: the staging element adds nothing.
    expect(html).toMatch(/<div class="page-frame"><div role="status" class="offline-banner-region"><\/div>(?!<div role="note")/);
  });

  it('the pinned root-layout shape: OfflineBanner, then StagingBanner, then children, then the one Footer, in the frame', () => {
    const layout = readFileSync('app/layout.tsx', 'utf8');
    expect(layout).toMatch(/<div className="page-frame">\s*<OfflineBanner \/>\s*<StagingBanner \/>\s*\{children\}\s*<Footer \/>\s*<\/div>/);
  });
});

describe('the frame has a row for the notice', () => {
  const css = readFileSync('components/layout/shell.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

  it('from 1024 px the frame reserves three rows before the shell: the offline region, the idle warning, the staging notice', () => {
    expect(css).toMatch(/grid-template-rows: repeat\(3, auto\) \[shell-start\] 1fr \[footer-start\] auto \[shell-end\];/);
    expect(css).not.toMatch(/repeat\(2, auto\)/);
  });

  it('every direct child of the frame, the notice included, spans both columns (before its own rule below narrows the notice)', () => {
    expect(css).toMatch(/\.page-frame:has\(> \.shell\) > \* \{\s*grid-column: 1 \/ -1;\s*\}/);
  });

  // The rules that put the notice in the content column beside the rail (a notice above the rail pushed the rail's foot
  // out of the first view by the notice's height). They must never match a production page, where no notice renders.
  const WIDE = '@media screen and (min-width: 1024px) {';
  const blockAt = (source: string, open: number): [number, number] => {
    let depth = 0;
    for (let i = source.indexOf('{', open); i < source.length; i += 1) {
      if (source[i] === '{') depth += 1;
      if (source[i] === '}' && (depth -= 1) === 0) return [open, i + 1];
    }
    throw new Error('unbalanced braces in shell.css');
  };
  const wideBlocks: Array<[number, number]> = [];
  for (let at = css.indexOf(WIDE); at >= 0; at = css.indexOf(WIDE, at + 1)) wideBlocks.push(blockAt(css, at));
  const outsideWide = wideBlocks.reduceRight((rest, [from, to]) => rest.slice(0, from) + rest.slice(to), css);
  const insideWide = wideBlocks.map(([from, to]) => css.slice(from, to)).join('\n');
  const selectorsOf = (source: string): string[] =>
    [...source.matchAll(/([^{}]+)\{[^{}]*\}/g)].map((m) => m[1].trim()).filter((sel) => !sel.startsWith('@media'));
  // The two forms that tie a rule to a notice that is a direct child of the frame.
  const ON_FRAME = /\.page-frame(:has\(> \.shell\))?:has\(> \.staging-notice\)/g;
  const IS_FRAME_CHILD = /\.page-frame:has\(> \.shell\) > \.staging-notice/g;

  it('the notice rules are keyed to the notice\'s own class, never to role="note", and sit only inside the 1024 px screen query', () => {
    expect(wideBlocks.length).toBeGreaterThan(0);
    expect(css).not.toMatch(/\[role=["']?note/);
    expect(outsideWide).not.toContain('staging-notice');
    expect(selectorsOf(insideWide).filter((sel) => sel.includes('staging-notice')).length).toBeGreaterThanOrEqual(4);
  });

  it('every notice selector requires the notice as a direct child of the frame, so a page without the notice matches none', () => {
    const selectors = selectorsOf(insideWide).filter((sel) => sel.includes('staging-notice'));
    expect(selectors.length).toBeGreaterThanOrEqual(4);
    for (const sel of selectors) {
      expect(sel, sel).toMatch(/^\.page-frame/);
      const residue = sel.replace(ON_FRAME, '').replace(IS_FRAME_CHILD, '');
      expect(residue, `${sel}: .staging-notice appears outside a direct-child test on the frame`).not.toContain('staging-notice');
      expect(sel.length).toBeGreaterThan(residue.length); // at least one direct-child test was found and removed
    }
  });

  it('the component\'s root element carries the class beside role="note"', () => {
    expect(readFileSync('components/layout/StagingBanner.tsx', 'utf8')).toMatch(/<div role="note" className="staging-notice">/);
  });
});

describe('docker-compose.prod.yml', () => {
  it('passes MAKRAI_ENVIRONMENT to the web service, empty when the host sets nothing', () => {
    const compose = load(readFileSync('docker/docker-compose.prod.yml', 'utf8')) as { services: Record<string, { environment?: Record<string, string> }> };
    expect(compose.services.nextjs.environment?.MAKRAI_ENVIRONMENT).toBe('${MAKRAI_ENVIRONMENT:-}');
    for (const [name, service] of Object.entries(compose.services)) {
      if (name !== 'nextjs') expect(service.environment ?? {}, name).not.toHaveProperty('MAKRAI_ENVIRONMENT');
    }
  });
});
